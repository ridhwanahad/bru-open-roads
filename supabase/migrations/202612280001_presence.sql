-- Apply only to the dedicated BRU project, after the driver migration.
begin;
-- Each consenting tab picks a random slot. Up to 65,536 rows even under
-- repeated calls. No link to auth.users, saved careers, or player coordinates.
create unlogged table bru_private.presence (
  slot integer primary key check (slot between 0 and 65535),
  seen_at timestamptz not null
);
alter table bru_private.presence enable row level security;
revoke all on bru_private.presence from public, anon, authenticated;

create function bru_private.ping(slot_id integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null then
    raise exception 'Anonymous reports only' using errcode='42501';
  end if;
  if slot_id is null or slot_id not between 0 and 65535 then
    raise exception 'Invalid slot' using errcode='22023';
  end if;
  insert into bru_private.presence as current_slot (slot,seen_at)
  values (slot_id,statement_timestamp())
  on conflict (slot) do update set seen_at=excluded.seen_at
    where current_slot.seen_at <= excluded.seen_at - interval '15 seconds';
end $$;
revoke all on function bru_private.ping(integer) from public, anon, authenticated;
grant execute on function bru_private.ping(integer) to anon;

create function public.bru_ping(slot_id integer)
returns void language sql security invoker set search_path=''
begin atomic
  select bru_private.ping(slot_id);
end;
revoke all on function public.bru_ping(integer) from public, anon, authenticated;
grant execute on function public.bru_ping(integer) to anon;

-- Accessible via Supabase SQL Editor by the project owner only.
create view bru_private.live_sessions with (security_invoker=true) as
select count(*) as estimated_visible_sessions, statement_timestamp() as checked_at
from bru_private.presence where seen_at > statement_timestamp()-interval '90 seconds';
revoke all on bru_private.live_sessions from public, anon, authenticated;
commit;
