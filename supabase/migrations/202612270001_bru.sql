-- Only for the new BRU project. Never run in a shared application database.
begin;
create schema bru_private;
revoke all on schema bru_private from public, anon, authenticated;
create table bru_private.drivers (
  owner uuid primary key references auth.users(id) on delete cascade,
  driver_id uuid not null unique default gen_random_uuid(),
  listed boolean not null default false,
  revision integer not null default 0,
  updated timestamptz,
  snapshot jsonb
);
create table bru_private.challenges (
  ticket uuid primary key default gen_random_uuid(),
  owner uuid not null references bru_private.drivers(owner) on delete cascade,
  issued timestamptz not null default now(),
  picked timestamptz,
  stage integer not null default 0,
  finished timestamptz
);
create unique index one_live_trip on bru_private.challenges(owner) where finished is null;
create index ranking_month on bru_private.challenges(finished,owner);
alter table bru_private.drivers enable row level security;
alter table bru_private.challenges enable row level security;
revoke all on all tables in schema bru_private from public,anon,authenticated;

-- No direct client access to tables. Derive ownership exclusively from Auth.
create function bru_private.driver(action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  d bru_private.drivers;
  trip bru_private.challenges;
  snap jsonb:=payload->'save';
  x double precision; z double precision; result jsonb;
  -- Fixed Bandar challenge along the existing OSM route. Times are conservative
  -- lower bounds since pickup, with allowances for the marker radius.
  xs float8[]:=array[83.3,122.88,187,261.65,376.67];
  zs float8[]:=array[176.07,101.96,153.6,254.23,255.23];
  seconds integer[]:=array[0,2,5,9,13];
  i int;
begin
  if me is null or not exists(select 1 from auth.users where id=me and email_confirmed_at is not null)
    then raise exception 'Verified driver required'; end if;
  if payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>262144
    then raise exception 'Invalid payload'; end if;
  insert into bru_private.drivers(owner) values(me) on conflict do nothing;
  select * into strict d from bru_private.drivers where owner=me for update;
  case action
  when 'read' then
    return jsonb_build_object('id',d.driver_id,'listed',d.listed,'revision',d.revision,'updated',d.updated,'save',d.snapshot);
  when 'write' then
    if (payload->>'revision')::integer is distinct from d.revision then
      return jsonb_build_object('conflict',true);
    end if;
    if (jsonb_typeof(snap)='object' and snap#>>'{drive,version}'='1'
      and jsonb_typeof(snap->'cash')='number' and (snap->>'cash')::numeric>=0
      and jsonb_typeof(snap->'completed')='number' and (snap->>'completed')::numeric>=0
      and jsonb_typeof(snap->'history')='array' and jsonb_typeof(snap#>'{career,xp}')='number'
      and jsonb_typeof(snap#>'{drive,p}')='array' and jsonb_array_length(snap#>'{drive,p}')=2
      and not snap ?| array['email','access_token','refresh_token']) is not true
      then raise exception 'Invalid checkpoint'; end if;
    update bru_private.drivers set snapshot=snap,revision=revision+1,updated=now()
      where owner=me returning * into d;
    return jsonb_build_object('revision',d.revision,'updated',d.updated);
  when 'visibility' then
    update bru_private.drivers set listed=(payload->'listed'='true'::jsonb) where owner=me;
    delete from bru_private.challenges where owner=me and finished is null;
  when 'issue' then
    if not d.listed then raise exception 'Consent needed'; end if;
    if exists(select 1 from bru_private.challenges where owner=me and issued>now()-interval '20 seconds')
      then raise exception 'Try again later'; end if;
    delete from bru_private.challenges where owner=me and finished is null;
    insert into bru_private.challenges(owner) values(me) returning * into trip;
    return jsonb_build_object('ticket',trip.ticket,'from',0,'to',1,'service','Ride');
  when 'visit' then
    select * into strict trip from bru_private.challenges
      where owner=me and ticket=(payload->>'ticket')::uuid and finished is null
      and issued>now()-interval '30 minutes' for update;
    i:=trip.stage+1;
    x:=(payload->>'x')::float8;z:=(payload->>'z')::float8;
    if not d.listed or i>5 or (payload->>'step')::int is distinct from i
      or x is null or z is null or (x-xs[i])^2+(z-zs[i])^2>(case when i in(1,5) then 144 else 484 end)
      or (i>1 and extract(epoch from now()-trip.picked)<seconds[i])
      then raise exception 'Invalid checkpoint order, location or time'; end if;
    update bru_private.challenges set stage=i,picked=coalesce(picked,now()),
      finished=case when i=5 then now() end where ticket=trip.ticket;
    return jsonb_build_object('step',i,'points',case when i=5 then 100 else 0 end);
  when 'global','season' then
    select coalesce(jsonb_agg(jsonb_build_object('id',board.driver_id,'points',board.points)
        order by board.points desc,board.last_trip,board.driver_id),'[]'::jsonb)
      into result from (
        select a.driver_id,count(*)*100 points,max(b.finished) last_trip
        from bru_private.drivers a join bru_private.challenges b on a.owner=b.owner
        where a.listed and b.finished is not null and (action='global' or
          b.finished>=date_trunc('month',now(),'UTC'))
        group by a.driver_id order by points desc,last_trip,a.driver_id limit 50
      ) board;
    return result;
  when 'erase' then
    delete from bru_private.drivers where owner=me;
  else raise exception 'Invalid action';
  end case;
  return '{}'::jsonb;
end $$;
revoke all on function bru_private.driver(text,jsonb) from public,anon,authenticated;
grant execute on function bru_private.driver(text,jsonb) to authenticated;

-- Resolve the private function at definition time. Callers need no schema usage.
create function public.bru_driver(action text, payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path=''
return bru_private.driver(action,payload);
revoke all on function public.bru_driver(text,jsonb) from public,anon,authenticated;
grant execute on function public.bru_driver(text,jsonb) to authenticated;
commit;
