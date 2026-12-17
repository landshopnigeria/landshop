do $$ begin create role service_role; exception when others then null; end $$;
do $$ begin create role anon; exception when others then null; end $$; do $$ begin create role authenticated; exception when others then null; end $$;
create schema auth;create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create schema storage;create table storage.objects(id serial,bucket_id text,name text);alter table storage.objects enable row level security;
create table public.audit_events(id bigserial primary key,actor_id uuid,event_type text,metadata jsonb,created_at timestamptz default now());
create function public.landshop_is_management(p_user uuid) returns boolean language sql stable as $$ select p_user='00000000-0000-0000-0000-000000000001'::uuid $$;
insert into auth.users values('00000000-0000-0000-0000-000000000001','owner@example.com'),('00000000-0000-0000-0000-000000000002','editor@example.com'),('00000000-0000-0000-0000-000000000003','scoped@example.com');
grant usage on schema public,auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;grant insert on public.audit_events to authenticated;grant usage on sequence public.audit_events_id_seq to authenticated;
