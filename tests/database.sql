-- Disposable CI database only. Minimum interface provided by Supabase Auth.
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as
$$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
insert into auth.users values
 ('00000000-0000-0000-0000-000000000001',now()),
 ('00000000-0000-0000-0000-000000000002',now()),
 ('00000000-0000-0000-0000-000000000003',null);
\ir ../supabase/migrations/202612270001_bru.sql
\ir ../supabase/migrations/20261228105737_driver_codes.sql
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$
declare
  s jsonb:='{"drive":{"version":1,"p":[0,0]},"cash":100,"completed":10,"career":{"xp":99999},"history":[]}';
  t uuid; r jsonb;
begin
  assert not has_function_privilege('anon','public.bru_driver(text,jsonb)','execute');
  assert not has_schema_privilege('authenticated','bru_private','usage');
  r:=public.bru_driver('write',jsonb_build_object('revision',0,'save',s));
  assert r->>'revision'='1';
  assert public.bru_driver('read')->'save'=s;
  assert public.bru_driver('write','{"revision":0}')->>'conflict'='true';
  perform public.bru_driver('visibility','{"listed":true}');
  assert public.bru_driver('global')='[]'::jsonb;
  t:=(public.bru_driver('issue')->>'ticket')::uuid;
  perform set_config('test.ticket',t::text,false);
  begin
    perform public.bru_driver('visit',jsonb_build_object('ticket',t,'step',5,'x',376,'z',255));
    assert false;
  exception when raise_exception then null; end;
  perform public.bru_driver('visit',jsonb_build_object('ticket',t,'step',1,'x',83,'z',176));
  begin
    perform public.bru_driver('visit',jsonb_build_object('ticket',t,'step',2,'x',123,'z',102));
    assert false;
  exception when raise_exception then null; end;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
  assert public.bru_driver('read')->>'revision'='0';
  begin
    perform public.bru_driver('visit',jsonb_build_object('ticket',t,'step',2,'x',123,'z',102));
    assert false;
  exception when no_data_found then null; end;
end $$;
reset role;
update bru_private.challenges set picked=now()-interval '30 seconds';
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$
declare t uuid; payload jsonb;
begin
  -- Test harness supplies the ticket via a setting below.
  t:=current_setting('test.ticket')::uuid;
  perform public.bru_driver('visit',jsonb_build_object('ticket',t,'step',2,'x',123,'z',102));
  perform public.bru_driver('visit',jsonb_build_object('ticket',t,'step',3,'x',187,'z',154));
  perform public.bru_driver('visit',jsonb_build_object('ticket',t,'step',4,'x',262,'z',254));
  payload:=jsonb_build_object('ticket',t,'step',5,'x',377,'z',255);
  assert public.bru_driver('visit',payload)->>'points'='100';
  begin
    perform public.bru_driver('visit',payload);
    assert false;
  exception when no_data_found then null; end;
  assert public.bru_driver('season')#>>'{0,points}'='100';
end $$;
reset role;
update bru_private.challenges set finished=now()-interval '1 month';
set role authenticated;
do $$
begin
  assert public.bru_driver('season')='[]'::jsonb;
  assert public.bru_driver('global')#>>'{0,points}'='100';
  perform public.bru_driver('visibility','{"listed":false}');
  assert public.bru_driver('global')='[]'::jsonb;
  perform public.bru_driver('erase');
  assert public.bru_driver('read')->>'revision'='0';
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
  begin
    perform public.bru_driver('read');
    assert false;
  exception when raise_exception then null; end;
end $$;

reset role;
\ir ../supabase/migrations/202612280001_presence.sql
do $$
begin
  assert not has_schema_privilege('anon','bru_private','usage');
  assert not has_function_privilege('authenticated','public.bru_ping(integer)','execute');
  assert not has_function_privilege('anon','bru_private.driver(text,jsonb)','execute');
  assert not exists (select 1 from pg_proc where pronamespace='public'::regnamespace
                     and proname in ('bru_driver','bru_ping') and prosecdef);
  assert not has_table_privilege('anon','bru_private.presence','select');
  assert not has_table_privilege('anon','bru_private.presence','insert');
  assert not has_table_privilege('authenticated','bru_private.live_sessions','select');
  assert not has_table_privilege('anon','bru_private.live_sessions','select');
end $$;
set role anon;
do $$
begin
  perform public.bru_ping(321);
  assert false;
exception when insufficient_privilege then null;
end $$;
reset request.jwt.claim.sub;
do $$
begin
  perform public.bru_ping(321);
  perform public.bru_ping(321);
  perform public.bru_ping(65535);
  begin
    perform public.bru_ping(65536);
    assert false;
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
update bru_private.presence set seen_at=now()-interval '91 seconds' where slot=321;
do $$
begin
  assert (select count(*) from bru_private.presence)=2;
  assert (select estimated_visible_sessions from bru_private.live_sessions)=1;
  perform public.bru_ping(321);
  assert (select estimated_visible_sessions from bru_private.live_sessions)=2;
end $$;

-- Exercise the published credential boundary without a mail service.
do $$
begin
  assert not has_function_privilege('anon','bru_private.game(uuid,text,jsonb)','execute');
  assert not has_function_privilege('authenticated','bru_private.game(uuid,text,jsonb)','execute');
  assert not has_function_privilege('authenticated','public.bru_code_driver(text,text,jsonb)','execute');
  assert not has_table_privilege('anon','bru_private.drivers','select');
end $$;
set role anon;
do $$
declare
  a jsonb:=public.bru_code_driver('register','','{}');
  b jsonb:=public.bru_code_driver('register','','{}');
  first_token text:=a->>'session';
  token text;
  ticket uuid;
  s jsonb:='{"drive":{"version":1,"p":[0,0]},"cash":456,"completed":1,"career":{"xp":9000},"history":[]}';
begin
  assert length(a->>'code')=32 and a->>'code'<>b->>'code';
  assert public.bru_code_driver('read',a->>'code','{}')->>'expired'='true';
  assert public.bru_code_driver('login',first_token,'{}')->>'expired'='true';
  assert public.bru_code_driver('write',first_token,jsonb_build_object('revision',0,'save',s))->>'revision'='1';
  assert public.bru_code_driver('read',b->>'session','{}')->>'revision'='0';
  token:=public.bru_code_driver('login',a->>'code','{}')->>'session';
  assert public.bru_code_driver('read',first_token,'{}')->>'expired'='true';
  assert public.bru_code_driver('read',token,'{}')->'save'=s;
  assert public.bru_code_driver('write',token,'{"revision":0}')->>'conflict'='true';
  perform public.bru_code_driver('visibility',token,'{"listed":true}');
  assert public.bru_code_driver('global',token,'{}')='[]'::jsonb;
  ticket:=(public.bru_code_driver('issue',token,'{}')->>'ticket')::uuid;
  assert ticket is not null;
  perform public.bru_code_driver('logout',token,'{}');
  assert public.bru_code_driver('read',token,'{}')->>'expired'='true';
  token:=public.bru_code_driver('login',a->>'code','{}')->>'session';
  perform public.bru_code_driver('erase',token,'{}');
  assert public.bru_code_driver('login',a->>'code','{}')->>'expired'='true';
  perform set_config('test.expired',b->>'session',false);
end $$;
reset role;
update bru_private.drivers set session_until=now()-interval '1 minute' where code_hash is not null;
set role anon;
do $$
begin
  assert public.bru_code_driver('read',current_setting('test.expired'),'{}')->>'expired'='true';
end $$;
reset role;
delete from auth.users where id='00000000-0000-0000-0000-000000000001';
do $$
begin
  assert not exists(select 1 from bru_private.drivers where owner='00000000-0000-0000-0000-000000000001');
end $$;
