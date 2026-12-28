-- BRU only. Existing verified email owners retain their Auth deletion cascade.
begin;
alter table bru_private.drivers
  add column email_owner uuid unique references auth.users(id) on delete cascade,
  add column code_hash bytea unique,
  add column session_hash bytea unique,
  add column session_until timestamptz,
  add column joined timestamptz not null default now();
update bru_private.drivers set email_owner=owner;
alter table bru_private.drivers
  drop constraint drivers_owner_fkey,
  add constraint one_identity check (
    (email_owner is not null and email_owner=owner and code_hash is null and session_hash is null)
    or (email_owner is null and code_hash is not null)
  );
create index code_registrations on bru_private.drivers(joined) where code_hash is not null;

-- Shared game operations from the first migration. Only the two private
-- identity checks below can supply an owner. No client may execute this helper.
create function bru_private.game(me uuid, action text, payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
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
  if payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>262144
    then raise exception 'Invalid payload'; end if;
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
revoke all on function bru_private.game(uuid,text,jsonb) from public,anon,authenticated;

create or replace function bru_private.driver(action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  if me is null or not exists(select 1 from auth.users where id=me and email_confirmed_at is not null)
    then raise exception 'Verified driver required'; end if;
  insert into bru_private.drivers(owner,email_owner) values(me,me) on conflict do nothing;
  perform 1 from bru_private.drivers where email_owner=me for update;
  if not found then raise exception 'Verified driver required'; end if;
  return bru_private.game(me,action,payload);
end $$;

-- Server-generated, high-entropy bearer codes only. A new login replaces
-- the previous session. No raw code or session token is stored in the table.
create function bru_private.code_driver(action text, credential text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  me uuid;
  code text;
  token text;
  digest bytea;
begin
  if auth.uid() is not null then raise exception 'Use a driver session'; end if;
  if action='register' then
    -- Serialize registrations, with a rolling limit to protect the free tier.
    perform pg_advisory_xact_lock(192035,1);
    if (select count(*) from bru_private.drivers where code_hash is not null
      and joined>now()-interval '1 hour')>=120 then
      return '{"limited":true}'::jsonb;
    end if;
    code:=replace(gen_random_uuid()::text,'-','');
    me:=gen_random_uuid();
    insert into bru_private.drivers(owner,code_hash)
      values(me,sha256(convert_to(code,'UTF8')));
  else
    if credential is null or length(credential)>48 then return '{"expired":true}'::jsonb; end if;
    digest:=sha256(convert_to(credential,'UTF8'));
    if action='login' then
      select owner into me from bru_private.drivers where code_hash=digest for update;
    else
      select owner into me from bru_private.drivers where session_hash=digest
        and code_hash is not null and session_until>clock_timestamp() for update;
    end if;
    if me is null then return '{"expired":true}'::jsonb; end if;
  end if;
  if action in ('register','login') then
    token:='s_'||gen_random_uuid()::text;
    update bru_private.drivers set session_hash=sha256(convert_to(token,'UTF8')),
      session_until=now()+interval '12 hours' where owner=me;
    return jsonb_build_object('session',token,'code',code);
  elsif action='logout' then
    update bru_private.drivers set session_hash=null,session_until=null where owner=me;
    return '{}'::jsonb;
  end if;
  return bru_private.game(me,action,payload);
end $$;
revoke all on function bru_private.code_driver(text,text,jsonb) from public,anon,authenticated;
grant execute on function bru_private.code_driver(text,text,jsonb) to anon;

create function public.bru_code_driver(action text, credential text, payload jsonb)
returns jsonb language sql security invoker set search_path=''
return bru_private.code_driver(action,credential,payload);
revoke all on function public.bru_code_driver(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.bru_code_driver(text,text,jsonb) to anon;
commit;
