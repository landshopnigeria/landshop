-- Landshop platform foundation (Phase 2-9 database layer), 17 Dec 2026.
-- Owner directive: permanent LSP referral identity, customer portal, Customer 360,
-- application workflow, investments, documents, notifications, permissions, audit.
-- NOT APPLIED until the owner approves. Test in a rolled-back transaction first.
-- Money and legal rules stay OFF: reward rules start inactive and no projection
-- assumptions are seeded; both need an authorised person to approve them.

-- =====================================================================
-- 1. PERMISSIONS
-- =====================================================================
create table if not exists public.landshop_permissions(
 key text primary key check(key ~ '^[a-z_]+\.[a-z_]+$'),
 label text not null,
 sensitive boolean not null default false
);
create table if not exists public.landshop_role_permissions(
 role text not null,
 permission text not null references public.landshop_permissions(key) on delete cascade,
 primary key(role,permission)
);
create table if not exists public.landshop_user_permissions(
 user_id uuid not null references auth.users(id) on delete restrict,
 permission text not null references public.landshop_permissions(key) on delete cascade,
 granted boolean not null default true,
 reason text not null check(length(btrim(reason)) between 5 and 500),
 granted_by uuid not null references auth.users(id),
 expires_at timestamptz,
 created_at timestamptz not null default now(),
 primary key(user_id,permission)
);
create index if not exists landshop_user_permissions_granted_by_idx on public.landshop_user_permissions(granted_by);

insert into public.landshop_permissions(key,label,sensitive) values
 ('customers.view','View customers',false),
 ('customers.view_sensitive','View personal and identity details',true),
 ('customers.edit','Correct customer details',true),
 ('customers.suspend','Suspend or reactivate accounts',true),
 ('kyc.view','View KYC submissions and documents',true),
 ('kyc.decide','Approve or reject KYC',true),
 ('applications.view','View applications',false),
 ('applications.decide','Approve, reject or request information',true),
 ('applications.assign','Assign applications to reviewers',false),
 ('referrals.view','View the referral network',false),
 ('referrals.reassign','Reassign a referral upline',true),
 ('rewards.manage','Configure and approve referral rewards',true),
 ('investments.view','View investments and payments',false),
 ('investments.manage','Create investments, schedules and projects',true),
 ('payments.record','Record and reverse investment payments',true),
 ('projections.manage','Approve projection assumptions',true),
 ('documents.review','Review customer documents',true),
 ('exports.run','Export records',true),
 ('exports.sensitive','Include personal details in exports',true),
 ('support.manage','Manage support requests',false),
 ('audit.view','View audit history',false),
 ('settings.permissions','Grant permissions and bind reserved accounts',true),
 ('studio.edit','Edit website content (Studio)',false),
 ('studio.publish','Publish website content (Studio)',true)
on conflict(key) do update set label=excluded.label,sensitive=excluded.sensitive;

-- Owner, CEO, founder, admin and technology officer: everything.
insert into public.landshop_role_permissions(role,permission)
select r.role,p.key from (values('owner'),('ceo'),('founder'),('admin'),('technology_officer')) r(role)
cross join public.landshop_permissions p
on conflict do nothing;
insert into public.landshop_role_permissions(role,permission) values
 ('technology_consultant','customers.view'),('technology_consultant','applications.view'),('technology_consultant','referrals.view'),('technology_consultant','audit.view'),
 ('operations','customers.view'),('operations','kyc.view'),('operations','kyc.decide'),('operations','applications.view'),('operations','applications.decide'),('operations','applications.assign'),('operations','documents.review'),('operations','investments.view'),('operations','referrals.view'),
 ('legal','customers.view'),('legal','customers.view_sensitive'),('legal','kyc.view'),('legal','kyc.decide'),('legal','applications.view'),('legal','documents.review'),
 ('finance','customers.view'),('finance','investments.view'),('finance','payments.record'),('finance','applications.view'),('finance','rewards.manage'),
 ('head_finance','customers.view'),('head_finance','investments.view'),('head_finance','investments.manage'),('head_finance','payments.record'),('head_finance','applications.view'),('head_finance','rewards.manage'),('head_finance','exports.run'),
 ('customer_service_manager','customers.view'),('customer_service_manager','support.manage'),('customer_service_manager','applications.view'),('customer_service_manager','referrals.view'),
 ('executive','customers.view'),('executive','applications.view'),('executive','investments.view'),('executive','referrals.view'),('executive','audit.view'),
 ('social_media_manager','studio.edit'),('marketing','studio.edit')
on conflict do nothing;

-- One authorisation question for the whole platform. Owners always pass; other
-- roles also need the existing management gate or approved staff identity.
create or replace function public.landshop_has_permission(p_user uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_user is not null
 and not exists(select 1 from public.landshop_account_controls c where c.user_id=p_user and c.state<>'active')
 and coalesce(
  (select g.granted from public.landshop_user_permissions g
    where g.user_id=p_user and g.permission=p_permission and (g.expires_at is null or g.expires_at>now())),
  exists(select 1 from public.organization_members m
    join public.organizations o on o.id=m.organization_id
    join public.landshop_role_permissions rp on rp.role=m.role and rp.permission=p_permission
    where m.user_id=p_user and m.status='active' and o.kind='landshop'
      and (m.role='owner' or public.landshop_is_management(p_user)
        or exists(select 1 from public.landshop_staff_profiles s where s.user_id=p_user and s.kyc_state='approved' and s.employment_state='active')))
 )
$$;
revoke all on function public.landshop_has_permission(uuid,text) from public,anon;
grant execute on function public.landshop_has_permission(uuid,text) to authenticated;

create or replace function public.landshop_my_permissions()
returns text[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(p.key order by p.key),'{}') from public.landshop_permissions p
 where public.landshop_has_permission((select auth.uid()),p.key)
$$;
revoke all on function public.landshop_my_permissions() from public,anon;
grant execute on function public.landshop_my_permissions() to authenticated;

alter table public.landshop_permissions enable row level security;
alter table public.landshop_role_permissions enable row level security;
alter table public.landshop_user_permissions enable row level security;
revoke all on public.landshop_permissions,public.landshop_role_permissions,public.landshop_user_permissions from anon,authenticated;
grant select on public.landshop_permissions,public.landshop_role_permissions,public.landshop_user_permissions to authenticated;
create policy landshop_permissions_read on public.landshop_permissions for select to authenticated using(true);
create policy landshop_role_permissions_read on public.landshop_role_permissions for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'settings.permissions')));
create policy landshop_user_permissions_read on public.landshop_user_permissions for select to authenticated
 using(user_id=(select auth.uid()) or (select public.landshop_has_permission((select auth.uid()),'settings.permissions')));

create or replace function public.landshop_admin_set_permission(p_user uuid,p_permission text,p_granted boolean,p_reason text,p_expires timestamptz default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=(select auth.uid());
begin
 if not public.landshop_has_permission(v_actor,'settings.permissions') then raise exception 'Permission required: settings.permissions' using errcode='42501'; end if;
 if p_user=v_actor then raise exception 'You cannot change your own permissions'; end if;
 if not exists(select 1 from public.landshop_permissions where key=p_permission) then raise exception 'Unknown permission'; end if;
 if length(btrim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'A reason of 5 to 500 characters is required'; end if;
 if p_granted is null then
  delete from public.landshop_user_permissions where user_id=p_user and permission=p_permission;
 else
  insert into public.landshop_user_permissions(user_id,permission,granted,reason,granted_by,expires_at)
  values(p_user,p_permission,p_granted,btrim(p_reason),v_actor,p_expires)
  on conflict(user_id,permission) do update set granted=excluded.granted,reason=excluded.reason,granted_by=excluded.granted_by,expires_at=excluded.expires_at,created_at=now();
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(v_actor,'permission.changed',
  jsonb_build_object('user_id',p_user,'permission',p_permission,'granted',p_granted,'expires_at',p_expires,'reason',btrim(p_reason)));
 return true;
end $$;
revoke all on function public.landshop_admin_set_permission(uuid,text,boolean,text,timestamptz) from public,anon;
grant execute on function public.landshop_admin_set_permission(uuid,text,boolean,text,timestamptz) to authenticated;

-- Replace hard-coded role lists (they skipped the management/identity checks).
drop policy if exists application_staff_review on public.applications;
create policy application_staff_review on public.applications for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'applications.view')));
drop policy if exists kyc_authorized_reviewer_read on public.kyc_submissions;
create policy kyc_authorized_reviewer_read on public.kyc_submissions for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'kyc.view')));
drop policy if exists kyc_doc_reviewer_read on public.kyc_documents;
create policy kyc_doc_reviewer_read on public.kyc_documents for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'kyc.view')));
drop policy if exists landshop_kyc_reviewer_read on storage.objects;
create policy landshop_kyc_reviewer_read on storage.objects for select to authenticated
 using(bucket_id='landshop-kyc' and (select public.landshop_has_permission((select auth.uid()),'kyc.view')));

revoke execute on function public.landshop_assert_account_access() from anon;

-- =====================================================================
-- 2. CUSTOMER PROFILE AND ADDRESSES
-- =====================================================================
alter table public.profiles add column if not exists date_of_birth date;
alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists nationality text;
alter table public.profiles add column if not exists photo_path text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
alter table public.profiles add column if not exists deactivated_at timestamptz;
do $$ begin
 alter table public.profiles add constraint profiles_gender_allowed check(gender is null or gender in ('female','male','prefer_not_to_say'));
exception when duplicate_object then null; end $$;
do $$ begin
 alter table public.profiles add constraint profiles_dob_sane check(date_of_birth is null or date_of_birth between date '1900-01-01' and (current_date - interval '16 years')::date);
exception when duplicate_object then null; end $$;

create table if not exists public.customer_addresses(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 country text not null default 'Nigeria' check(length(country) between 2 and 80),
 state text check(state is null or length(state)<=80),
 lga text check(lga is null or length(lga)<=80),
 town text check(town is null or length(town)<=120),
 village text check(village is null or length(village)<=120),
 street text check(street is null or length(street)<=300),
 is_current boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index if not exists customer_addresses_one_current on public.customer_addresses(user_id) where is_current;
create index if not exists customer_addresses_state_idx on public.customer_addresses(state,lga);
alter table public.customer_addresses enable row level security;
revoke all on public.customer_addresses from anon,authenticated;
grant select on public.customer_addresses to authenticated;
create policy customer_addresses_own on public.customer_addresses for select to authenticated using(user_id=(select auth.uid()));
create policy customer_addresses_staff on public.customer_addresses for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'customers.view_sensitive')));
create policy landshop_active_account_required on public.customer_addresses as restrictive for all to authenticated
 using((select public.landshop_my_account_state())='active') with check((select public.landshop_my_account_state())='active');

-- Customers update their own details only through this validated function.
create or replace function public.landshop_update_my_profile(
 p_full_name text,p_phone text,p_date_of_birth date,p_gender text,p_nationality text,
 p_country text,p_state text,p_lga text,p_town text,p_village text,p_street text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid()); v_old jsonb;
begin
 if v_user is null or public.landshop_my_account_state()<>'active' then raise exception 'Active account required'; end if;
 if length(btrim(coalesce(p_full_name,''))) not between 2 and 160 then raise exception 'Enter your full name'; end if;
 if p_phone is not null and btrim(p_phone)<>'' and btrim(p_phone) !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Enter a valid phone number'; end if;
 select to_jsonb(p) into v_old from public.profiles p where id=v_user;
 update public.profiles set full_name=btrim(p_full_name),phone=nullif(btrim(coalesce(p_phone,'')),''),
  date_of_birth=p_date_of_birth,gender=nullif(p_gender,''),nationality=nullif(btrim(coalesce(p_nationality,'')),''),updated_at=now()
 where id=v_user;
 update public.customer_addresses set is_current=false,updated_at=now() where user_id=v_user and is_current
  and (coalesce(country,'') ,coalesce(state,''),coalesce(lga,''),coalesce(town,''),coalesce(village,''),coalesce(street,''))
   is distinct from (coalesce(btrim(p_country),'Nigeria'),coalesce(btrim(p_state),''),coalesce(btrim(p_lga),''),coalesce(btrim(p_town),''),coalesce(btrim(p_village),''),coalesce(btrim(p_street),''));
 if not exists(select 1 from public.customer_addresses where user_id=v_user and is_current) then
  insert into public.customer_addresses(user_id,country,state,lga,town,village,street)
  values(v_user,coalesce(nullif(btrim(p_country),''),'Nigeria'),nullif(btrim(p_state),''),nullif(btrim(p_lga),''),nullif(btrim(p_town),''),nullif(btrim(p_village),''),nullif(btrim(p_street),''));
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'customer.profile_updated',jsonb_build_object('before',v_old));
 return true;
end $$;
revoke all on function public.landshop_update_my_profile(text,text,date,text,text,text,text,text,text,text,text) from public,anon;
grant execute on function public.landshop_update_my_profile(text,text,date,text,text,text,text,text,text,text,text) to authenticated;

-- Admin correction of customer details (audited, permission-controlled).
create or replace function public.landshop_admin_update_customer(
 p_customer uuid,p_full_name text,p_phone text,p_date_of_birth date,p_gender text,p_nationality text,
 p_country text,p_state text,p_lga text,p_town text,p_village text,p_street text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=(select auth.uid()); v_old jsonb;
begin
 if not public.landshop_has_permission(v_actor,'customers.edit') then raise exception 'Permission required: customers.edit' using errcode='42501'; end if;
 if length(btrim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'Give a reason of at least 10 characters'; end if;
 if length(btrim(coalesce(p_full_name,''))) not between 2 and 160 then raise exception 'Full name is required'; end if;
 select to_jsonb(p) into v_old from public.profiles p where id=p_customer;
 if v_old is null then raise exception 'Customer not found'; end if;
 update public.profiles set full_name=btrim(p_full_name),phone=nullif(btrim(coalesce(p_phone,'')),''),date_of_birth=p_date_of_birth,
  gender=nullif(p_gender,''),nationality=nullif(btrim(coalesce(p_nationality,'')),''),updated_at=now() where id=p_customer;
 update public.customer_addresses set is_current=false,updated_at=now() where user_id=p_customer and is_current;
 insert into public.customer_addresses(user_id,country,state,lga,town,village,street)
 values(p_customer,coalesce(nullif(btrim(p_country),''),'Nigeria'),nullif(btrim(p_state),''),nullif(btrim(p_lga),''),nullif(btrim(p_town),''),nullif(btrim(p_village),''),nullif(btrim(p_street),''));
 insert into public.audit_events(actor_id,event_type,metadata) values(v_actor,'admin.customer_corrected',
  jsonb_build_object('customer_id',p_customer,'before',v_old,'reason',btrim(p_reason)));
 return true;
end $$;
revoke all on function public.landshop_admin_update_customer(uuid,text,text,date,text,text,text,text,text,text,text,text,text) from public,anon;
grant execute on function public.landshop_admin_update_customer(uuid,text,text,date,text,text,text,text,text,text,text,text,text) to authenticated;

-- =====================================================================
-- 3. PERMANENT LSP REFERRAL IDENTITY
-- =====================================================================
-- Numbers come from a single locked counter row, so they are gapless and
-- concurrency-safe (a sequence skips numbers when a sign-up fails).
create table if not exists public.referral_counter(
 id smallint primary key default 1 check(id=1),
 last_number bigint not null check(last_number>=0)
);
create table if not exists public.referral_accounts(
 number bigint primary key check(number>0),
 code text generated always as ('LSP'||lpad(number::text,2,'0')) stored unique,
 customer_ref text generated always as ('LSC'||lpad(number::text,6,'0')) stored unique,
 user_id uuid unique references auth.users(id) on delete restrict,
 kind text not null check(kind in ('root','founder','customer')),
 display_name text check(display_name is null or length(display_name)<=160),
 parent_number bigint references public.referral_accounts(number) on delete restrict,
 status text not null default 'active' check(status in ('active','reserved','suspended','vacant')),
 legacy_code text unique,
 issued_at timestamptz not null default now(),
 vacated_at timestamptz,
 check((number=1)=(parent_number is null)),
 check(parent_number is distinct from number),
 check(kind<>'root' or number=1),
 check(kind<>'founder' or number=2)
);
create index if not exists referral_accounts_parent_idx on public.referral_accounts(parent_number,number);

create table if not exists public.referral_parent_history(
 id bigint generated always as identity primary key,
 child_number bigint not null references public.referral_accounts(number) on delete restrict,
 old_parent bigint references public.referral_accounts(number) on delete restrict,
 new_parent bigint not null references public.referral_accounts(number) on delete restrict,
 reason text not null,
 actor_id uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create index if not exists referral_parent_history_child_idx on public.referral_parent_history(child_number,created_at desc);
create index if not exists referral_parent_history_actor_idx on public.referral_parent_history(actor_id);

-- Guard: numbers, codes and holders are permanent; parents change only through
-- the audited functions below (they set landshop.referral_change for one statement).
create or replace function landshop_internal.guard_referral_account()
returns trigger language plpgsql security definer set search_path='' as $$
declare cycle_found boolean;
begin
 if TG_OP='DELETE' then raise exception 'Referral numbers are permanent and cannot be deleted'; end if;
 if TG_OP='UPDATE' then
  if new.number<>old.number or new.kind<>old.kind or new.issued_at<>old.issued_at or new.legacy_code is distinct from old.legacy_code then
   raise exception 'Referral numbers are permanent';
  end if;
  if old.user_id is not null and new.user_id is distinct from old.user_id then
   raise exception 'A referral number stays with its holder for life';
  end if;
  if (new.parent_number is distinct from old.parent_number or (old.user_id is null and new.user_id is not null))
     and coalesce(current_setting('landshop.referral_change',true),'')<>'on' then
   raise exception 'Upline changes go through an audited admin reassignment';
  end if;
 end if;
 if new.parent_number is not null then
  with recursive up(n,depth) as (
   select new.parent_number,1
   union all
   select a.parent_number,up.depth+1 from public.referral_accounts a join up on a.number=up.n
   where a.parent_number is not null and up.depth<10000
  ) select exists(select 1 from up where n=new.number) into cycle_found;
  if cycle_found then raise exception 'Referral cycle is not allowed'; end if;
 end if;
 return new;
end $$;
drop trigger if exists guard_referral_account on public.referral_accounts;
create trigger guard_referral_account before insert or update or delete on public.referral_accounts
 for each row execute function landshop_internal.guard_referral_account();

create or replace function landshop_internal.block_history_changes()
returns trigger language plpgsql set search_path='' as $$
begin raise exception '% records are permanent', TG_TABLE_NAME; end $$;
drop trigger if exists referral_parent_history_permanent on public.referral_parent_history;
create trigger referral_parent_history_permanent before update or delete on public.referral_parent_history
 for each row execute function landshop_internal.block_history_changes();

create or replace function landshop_internal.next_referral_number()
returns bigint language plpgsql security definer set search_path='' as $$
declare v bigint;
begin
 update public.referral_counter set last_number=last_number+1 where id=1 returning last_number into v;
 if v is null then raise exception 'Referral counter is not initialised'; end if;
 return v;
end $$;
revoke all on function landshop_internal.next_referral_number() from public,anon,authenticated;

-- Seed the root and founder, then move the three existing customers in sign-up order.
-- Their old LANDSHOPnn codes stay valid as permanent aliases.
insert into public.referral_counter(id,last_number) values(1,2) on conflict(id) do nothing;
insert into public.referral_accounts(number,kind,display_name,parent_number,status)
values(1,'root','Landshop Nigeria',null,'active') on conflict(number) do nothing;
insert into public.referral_accounts(number,kind,display_name,parent_number,status)
values(2,'founder','Prince David, Founder / CEO',1,'reserved') on conflict(number) do nothing;
do $$
declare r record; v bigint;
begin
 for r in select c.user_id,c.code from public.referral_codes c join auth.users u on u.id=c.user_id order by u.created_at,c.numeric_code loop
  if not exists(select 1 from public.referral_accounts where user_id=r.user_id) then
   v:=landshop_internal.next_referral_number();
   insert into public.referral_accounts(number,user_id,kind,parent_number,status,legacy_code,issued_at)
   select v,r.user_id,'customer',1,'active',r.code,u.created_at from auth.users u where u.id=r.user_id;
   insert into public.referral_parent_history(child_number,old_parent,new_parent,reason,actor_id)
   values(v,null,1,'Migrated from '||r.code||' to the permanent LSP scheme',null);
  end if;
 end loop;
end $$;
-- Existing user-to-user edges (none on 17 Dec) become LSP parents.
do $$ begin
 perform set_config('landshop.referral_change','on',true);
 update public.referral_accounts child set parent_number=parent.number
 from public.referral_edges e join public.referral_accounts parent on parent.user_id=e.referrer_id
 where child.user_id=e.referee_id and child.parent_number=1;
 perform set_config('landshop.referral_change','',true);
end $$;

-- The old table becomes a compatibility view so existing readers keep working.
alter table public.referral_codes rename to referral_codes_legacy_20261217;
alter table public.referral_codes_legacy_20261217 drop constraint if exists referral_codes_user_id_fkey;
alter table public.referral_codes_legacy_20261217 add constraint referral_codes_legacy_user_fk foreign key(user_id) references auth.users(id) on delete restrict;
revoke all on public.referral_codes_legacy_20261217 from anon,authenticated;
create view public.referral_codes with (security_invoker=on) as
 select user_id,number as numeric_code,code,customer_ref,legacy_code from public.referral_accounts where user_id is not null;
grant select on public.referral_codes to authenticated;

alter table public.referral_accounts enable row level security;
alter table public.referral_counter enable row level security;
alter table public.referral_parent_history enable row level security;
revoke all on public.referral_accounts,public.referral_counter,public.referral_parent_history from anon,authenticated;
grant select on public.referral_accounts,public.referral_parent_history to authenticated;
create policy referral_accounts_own on public.referral_accounts for select to authenticated using(user_id=(select auth.uid()));
create policy referral_accounts_staff on public.referral_accounts for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'referrals.view')));
create policy referral_parent_history_staff on public.referral_parent_history for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'referrals.view')));
create policy landshop_active_account_required on public.referral_accounts as restrictive for all to authenticated
 using((select public.landshop_my_account_state())='active') with check((select public.landshop_my_account_state())='active');

-- Deleting a person must never erase their number, rewards or wallet.
alter table public.referral_edges drop constraint if exists referral_edges_referee_id_fkey;
alter table public.referral_edges add constraint referral_edges_referee_id_fkey foreign key(referee_id) references auth.users(id) on delete restrict;
alter table public.referral_reward_events drop constraint if exists referral_reward_events_user_id_fkey;
alter table public.referral_reward_events add constraint referral_reward_events_user_id_fkey foreign key(user_id) references auth.users(id) on delete restrict;
alter table public.referral_wallets drop constraint if exists referral_wallets_user_id_fkey;
alter table public.referral_wallets add constraint referral_wallets_user_id_fkey foreign key(user_id) references auth.users(id) on delete restrict;
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles add constraint profiles_id_fkey foreign key(id) references auth.users(id) on delete restrict;

-- Edges stay immutable except inside an audited reassignment.
create or replace function public.prevent_referral_reparenting()
returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(current_setting('landshop.referral_change',true),'')='on' then
  if TG_OP='DELETE' then return old; end if; return new;
 end if;
 raise exception 'Permanent upline cannot be changed';
end $$;
revoke all on function public.prevent_referral_reparenting() from public,anon,authenticated;

-- Resolve LSP or legacy LANDSHOP codes (case-insensitive) to an active number.
create or replace function landshop_internal.resolve_referral_code(p_code text)
returns bigint language sql stable security definer set search_path='' as $$
 select a.number from public.referral_accounts a
 where a.status in ('active','reserved')
   and (a.code=upper(btrim(coalesce(p_code,''))) or a.legacy_code=upper(btrim(coalesce(p_code,''))))
 limit 1
$$;
revoke all on function landshop_internal.resolve_referral_code(text) from public,anon,authenticated;

-- Public, minimal check used by the sign-up page to show who invited the visitor.
create or replace function public.landshop_referral_invite_preview(p_code text)
returns table(code text,first_name text) language sql stable security definer set search_path='' as $$
 select a.code, case when a.kind='root' then 'Landshop Nigeria' when a.kind='founder' then 'Landshop Founder'
   else split_part(coalesce(nullif(btrim(p.full_name),''),'A Landshop member'),' ',1) end
 from public.referral_accounts a left join public.profiles p on p.id=a.user_id
 where a.number=landshop_internal.resolve_referral_code(p_code) and upper(btrim(coalesce(p_code,''))) ~ '^(LSP[0-9]{2,12}|LANDSHOP[0-9]{2,12})$'
$$;
revoke all on function public.landshop_referral_invite_preview(text) from public;
grant execute on function public.landshop_referral_invite_preview(text) to anon,authenticated;

-- New customer sign-up: permanent number, wallet, parent (referrer or LSP01).
create or replace function landshop_internal.landshop_new_customer_referral()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_number bigint; v_parent bigint; v_parent_user uuid; v_code text;
begin
 -- Staff never receive customer referral identities.
 if coalesce(new.raw_user_meta_data->>'staff_signup','false')='true' then return new; end if;
 if exists(select 1 from public.referral_accounts where user_id=new.id) then return new; end if;
 v_code:=upper(btrim(coalesce(new.raw_user_meta_data->>'referral_code','')));
 if v_code ~ '^(LSP[0-9]{2,12}|LANDSHOP[0-9]{2,12})$' then v_parent:=landshop_internal.resolve_referral_code(v_code); end if;
 v_parent:=coalesce(v_parent,1);
 v_number:=landshop_internal.next_referral_number();
 insert into public.referral_accounts(number,user_id,kind,parent_number,status) values(v_number,new.id,'customer',v_parent,'active');
 insert into public.referral_parent_history(child_number,old_parent,new_parent,reason,actor_id)
 values(v_number,null,v_parent,case when v_parent=1 then 'Registered without a referral link' else 'Registered with referral link '||v_code end,new.id);
 insert into public.referral_wallets(user_id) values(new.id) on conflict(user_id) do nothing;
 select user_id into v_parent_user from public.referral_accounts where number=v_parent;
 if v_parent_user is not null and v_parent_user<>new.id then
  insert into public.referral_edges(referee_id,referrer_id,source_code)
  values(new.id,v_parent_user,(select code from public.referral_accounts where number=v_parent)) on conflict(referee_id) do nothing;
 end if;
 return new;
end $$;

-- A customer who signed up without a link may claim one inviter within 48 hours, once.
create or replace function public.landshop_claim_signup_referral(p_code text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); joined timestamptz; v_mine public.referral_accounts; v_parent bigint; v_parent_user uuid;
begin
 if me is null then raise exception 'Authentication required'; end if;
 select created_at into joined from auth.users where id=me;
 if joined is null or joined<now()-interval '48 hours' then return false; end if;
 if upper(btrim(coalesce(p_code,''))) !~ '^(LSP[0-9]{2,12}|LANDSHOP[0-9]{2,12})$' then return false; end if;
 select * into v_mine from public.referral_accounts where user_id=me for update;
 if not found or v_mine.parent_number<>1 then return false; end if;
 if exists(select 1 from public.referral_parent_history where child_number=v_mine.number and reason like 'Claimed%') then return false; end if;
 v_parent:=landshop_internal.resolve_referral_code(p_code);
 if v_parent is null or v_parent=v_mine.number or v_parent=1 then return false; end if;
 perform set_config('landshop.referral_change','on',true);
 update public.referral_accounts set parent_number=v_parent where number=v_mine.number;
 perform set_config('landshop.referral_change','',true);
 insert into public.referral_parent_history(child_number,old_parent,new_parent,reason,actor_id)
 values(v_mine.number,1,v_parent,'Claimed invitation code within 48 hours of sign-up',me);
 select user_id into v_parent_user from public.referral_accounts where number=v_parent;
 if v_parent_user is not null then
  insert into public.referral_edges(referee_id,referrer_id,source_code)
  values(me,v_parent_user,(select code from public.referral_accounts where number=v_parent)) on conflict(referee_id) do nothing;
 end if;
 return true;
end $$;
revoke all on function public.landshop_claim_signup_referral(text) from public,anon;
grant execute on function public.landshop_claim_signup_referral(text) to authenticated;

-- Is p_subject inside p_viewer's line (an upline or a downline)?
create or replace function public.landshop_referral_related(p_viewer uuid,p_subject uuid)
returns boolean language sql stable security definer set search_path='' as $$
 with recursive v as (select number from public.referral_accounts where user_id=p_viewer),
 s as (select number from public.referral_accounts where user_id=p_subject),
 up(n,d) as (select parent_number,1 from public.referral_accounts where number=(select number from v)
   union all select a.parent_number,up.d+1 from public.referral_accounts a join up on a.number=up.n where a.parent_number is not null and up.d<200),
 down(n,d) as (select number,1 from public.referral_accounts where parent_number=(select number from v)
   union all select a.number,down.d+1 from public.referral_accounts a join down on a.parent_number=down.n where down.d<200)
 select p_viewer is not null and p_subject is not null and p_viewer<>p_subject and (
  exists(select 1 from up where n=(select number from s)) or exists(select 1 from down where n=(select number from s)))
$$;
revoke all on function public.landshop_referral_related(uuid,uuid) from public,anon;
grant execute on function public.landshop_referral_related(uuid,uuid) to authenticated;

-- Storage-safe wrapper: never casts a non-uuid folder name.
create or replace function public.landshop_referral_related_path(p_viewer uuid,p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select case when split_part(coalesce(p_path,''),'/',1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then public.landshop_referral_related(p_viewer,split_part(p_path,'/',1)::uuid) else false end
$$;
revoke all on function public.landshop_referral_related_path(uuid,text) from public,anon;
grant execute on function public.landshop_referral_related_path(uuid,text) to authenticated;

-- What a customer may see about another member: name, photo path, code, dates, status.
create or replace function landshop_internal.referral_member_card(p_number bigint)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'number',a.number,'code',a.code,'kind',a.kind,
  'name',case when a.kind='root' then 'Landshop Nigeria' when a.user_id is null then coalesce(a.display_name,'Reserved') else coalesce(nullif(btrim(p.full_name),''),'Landshop member') end,
  'photo_path',p.photo_path,'joined_at',coalesce(u.created_at,a.issued_at),
  'status',case when a.status<>'active' then a.status when p.kyc_status='approved' then 'active' when u.email_confirmed_at is null then 'pending_email' else 'pending_kyc' end,
  'direct_count',(select count(*) from public.referral_accounts c where c.parent_number=a.number))
 from public.referral_accounts a left join public.profiles p on p.id=a.user_id left join auth.users u on u.id=a.user_id
 where a.number=p_number
$$;
revoke all on function landshop_internal.referral_member_card(bigint) from public,anon,authenticated;

create or replace function public.landshop_my_referral_identity()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); a public.referral_accounts;
begin
 if me is null then raise exception 'Authentication required'; end if;
 select * into a from public.referral_accounts where user_id=me;
 if not found then return null; end if;
 return jsonb_build_object('number',a.number,'code',a.code,'customer_ref',a.customer_ref,'legacy_code',a.legacy_code,
  'issued_at',a.issued_at,'status',a.status,'upline',landshop_internal.referral_member_card(a.parent_number));
end $$;
revoke all on function public.landshop_my_referral_identity() from public,anon;
grant execute on function public.landshop_my_referral_identity() to authenticated;

create or replace function public.landshop_my_referral_upline(p_levels integer default 12)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_number bigint; result jsonb;
begin
 if me is null then raise exception 'Authentication required'; end if;
 if p_levels not between 1 and 50 then raise exception 'Levels must be 1 to 50'; end if;
 select number into v_number from public.referral_accounts where user_id=me;
 if v_number is null then return '[]'::jsonb; end if;
 with recursive up(n,lvl) as (
  select parent_number,1 from public.referral_accounts where number=v_number and parent_number is not null
  union all select a.parent_number,up.lvl+1 from public.referral_accounts a join up on a.number=up.n where a.parent_number is not null and up.lvl<p_levels
 ) select coalesce(jsonb_agg(landshop_internal.referral_member_card(n)||jsonb_build_object('level',lvl) order by lvl),'[]'::jsonb) into result from up;
 return result;
end $$;
revoke all on function public.landshop_my_referral_upline(integer) from public,anon;
grant execute on function public.landshop_my_referral_upline(integer) to authenticated;

-- Paged children of the customer or of anyone below them. Never other branches.
create or replace function public.landshop_my_referral_children(p_parent bigint default null,p_after bigint default null,p_limit integer default 25)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_mine bigint; v_parent bigint; allowed boolean; result jsonb;
begin
 if me is null then raise exception 'Authentication required'; end if;
 if p_limit not between 1 and 100 then raise exception 'Limit must be 1 to 100'; end if;
 select number into v_mine from public.referral_accounts where user_id=me;
 if v_mine is null then return jsonb_build_object('rows','[]'::jsonb,'has_more',false); end if;
 v_parent:=coalesce(p_parent,v_mine);
 if v_parent<>v_mine then
  with recursive up(n,d) as (select parent_number,1 from public.referral_accounts where number=v_parent
   union all select a.parent_number,up.d+1 from public.referral_accounts a join up on a.number=up.n where a.parent_number is not null and up.d<200)
  select exists(select 1 from up where n=v_mine) into allowed;
  if not allowed then raise exception 'That branch is outside your network' using errcode='42501'; end if;
 end if;
 with page as (
  select number from public.referral_accounts where parent_number=v_parent and (p_after is null or number>p_after)
  order by number limit p_limit+1)
 select jsonb_build_object(
  'rows',coalesce((select jsonb_agg(landshop_internal.referral_member_card(number) order by number) from (select number from page order by number limit p_limit) x),'[]'::jsonb),
  'has_more',(select count(*)>p_limit from page)) into result;
 return result;
end $$;
revoke all on function public.landshop_my_referral_children(bigint,bigint,integer) from public,anon;
grant execute on function public.landshop_my_referral_children(bigint,bigint,integer) to authenticated;

create or replace function public.landshop_my_referral_stats()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_mine bigint; result jsonb;
begin
 if me is null then raise exception 'Authentication required'; end if;
 select number into v_mine from public.referral_accounts where user_id=me;
 if v_mine is null then return null; end if;
 with recursive net(n,d) as (
  select number,1 from public.referral_accounts where parent_number=v_mine
  union all select a.number,net.d+1 from public.referral_accounts a join net on a.parent_number=net.n where net.d<200
 ), people as (select a.number,a.user_id,net.d,p.kyc_status,u.email_confirmed_at from net join public.referral_accounts a on a.number=net.n
   left join public.profiles p on p.id=a.user_id left join auth.users u on u.id=a.user_id)
 select jsonb_build_object(
  'direct',(select count(*) from people where d=1),
  'network',(select count(*) from people),
  'levels',(select coalesce(max(d),0) from people),
  'active',(select count(*) from people where kyc_status='approved'),
  'pending',(select count(*) from people where coalesce(kyc_status,'not_started')<>'approved'),
  'approved_applications',(select count(*) from public.applications ap join people on people.user_id=ap.applicant_id where ap.status in ('approved','completed')),
  'eligible_rewards_kobo',(select coalesce(sum(amount_kobo),0) from public.referral_reward_events where user_id=me and direction='credit' and status in ('pending','approved')),
  'paid_rewards_kobo',(select coalesce(sum(amount_kobo),0) from public.referral_reward_events where user_id=me and direction='credit' and status='paid')
 ) into result;
 return result;
end $$;
revoke all on function public.landshop_my_referral_stats() from public,anon;
grant execute on function public.landshop_my_referral_stats() to authenticated;

-- Admin: browse any branch with contact details only for sensitive permission.
create or replace function public.landshop_admin_referral_children(p_parent bigint default 1,p_after bigint default null,p_search text default '',p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); sens boolean; result jsonb;
begin
 if not public.landshop_has_permission(me,'referrals.view') then raise exception 'Permission required: referrals.view' using errcode='42501'; end if;
 if p_limit not between 1 and 200 or length(coalesce(p_search,''))>120 then raise exception 'Invalid request'; end if;
 sens:=public.landshop_has_permission(me,'customers.view_sensitive');
 with page as (
  select a.number from public.referral_accounts a left join public.profiles p on p.id=a.user_id left join auth.users u on u.id=a.user_id
  where (p_after is null or a.number>p_after)
   and (case when coalesce(p_search,'')='' then a.parent_number is not distinct from p_parent
        else (a.code ilike '%'||p_search||'%' or a.customer_ref ilike '%'||p_search||'%' or coalesce(a.legacy_code,'') ilike '%'||p_search||'%' or p.full_name ilike '%'||p_search||'%' or u.email ilike '%'||p_search||'%') end)
  order by a.number limit p_limit+1)
 select jsonb_build_object('rows',coalesce((select jsonb_agg(
   landshop_internal.referral_member_card(a.number)||jsonb_build_object('user_id',a.user_id,'customer_ref',a.customer_ref,'legacy_code',a.legacy_code,'parent_number',a.parent_number,
    'email',case when sens then u.email else null end,'phone',case when sens then p.phone else null end) order by a.number)
   from (select number from page order by number limit p_limit) x join public.referral_accounts a on a.number=x.number
   left join public.profiles p on p.id=a.user_id left join auth.users u on u.id=a.user_id),'[]'::jsonb),
  'has_more',(select count(*)>p_limit from page)) into result;
 return result;
end $$;
revoke all on function public.landshop_admin_referral_children(bigint,bigint,text,integer) from public,anon;
grant execute on function public.landshop_admin_referral_children(bigint,bigint,text,integer) to authenticated;

create or replace function public.landshop_admin_referral_reassign(p_child bigint,p_new_parent bigint,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_old bigint; v_child_user uuid; v_parent_user uuid;
begin
 if not public.landshop_has_permission(me,'referrals.reassign') then raise exception 'Permission required: referrals.reassign' using errcode='42501'; end if;
 if length(btrim(coalesce(p_reason,''))) not between 15 and 500 then raise exception 'Give a reason of at least 15 characters'; end if;
 if p_child in (1,2) then raise exception 'LSP01 and LSP02 have fixed positions'; end if;
 select parent_number,user_id into v_old,v_child_user from public.referral_accounts where number=p_child for update;
 if not found then raise exception 'Referral number not found'; end if;
 if v_old=p_new_parent then raise exception 'That is already the upline'; end if;
 if not exists(select 1 from public.referral_accounts where number=p_new_parent) then raise exception 'New upline not found'; end if;
 perform set_config('landshop.referral_change','on',true);
 update public.referral_accounts set parent_number=p_new_parent where number=p_child; -- cycle check runs in the trigger
 select user_id into v_parent_user from public.referral_accounts where number=p_new_parent;
 if v_child_user is not null then
  delete from public.referral_edges where referee_id=v_child_user;
  if v_parent_user is not null then
   insert into public.referral_edges(referee_id,referrer_id,source_code) values(v_child_user,v_parent_user,(select code from public.referral_accounts where number=p_new_parent));
  end if;
 end if;
 perform set_config('landshop.referral_change','',true);
 insert into public.referral_parent_history(child_number,old_parent,new_parent,reason,actor_id) values(p_child,v_old,p_new_parent,btrim(p_reason),me);
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'referral.reassigned',jsonb_build_object('child',p_child,'from',v_old,'to',p_new_parent,'reason',btrim(p_reason)));
 return true;
end $$;
revoke all on function public.landshop_admin_referral_reassign(bigint,bigint,text) from public,anon;
grant execute on function public.landshop_admin_referral_reassign(bigint,bigint,text) to authenticated;

-- Bind LSP02 to the founder's account, once. Only an account that does not yet hold a
-- customer number can be bound, because numbers stay with their holder for life.
create or replace function public.landshop_admin_bind_founder(p_user uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_old text;
begin
 if not public.landshop_has_permission(me,'settings.permissions') then raise exception 'Permission required: settings.permissions' using errcode='42501'; end if;
 if length(btrim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'Give a reason of at least 10 characters'; end if;
 if exists(select 1 from public.referral_accounts where number=2 and user_id is not null) then raise exception 'LSP02 is already bound'; end if;
 if not exists(select 1 from auth.users where id=p_user) then raise exception 'Account not found'; end if;
 select code into v_old from public.referral_accounts where user_id=p_user;
 if v_old is not null then
  raise exception 'This account already holds %. Numbers are permanent, so bind LSP02 to the founder''s staff/owner account instead.',v_old;
 end if;
 perform set_config('landshop.referral_change','on',true);
 update public.referral_accounts set user_id=p_user,status='active',display_name=null where number=2;
 perform set_config('landshop.referral_change','',true);
 insert into public.referral_wallets(user_id) values(p_user) on conflict(user_id) do nothing;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'referral.founder_bound',jsonb_build_object('user_id',p_user,'reason',btrim(p_reason)));
 return true;
end $$;
revoke all on function public.landshop_admin_bind_founder(uuid,text) from public,anon;
grant execute on function public.landshop_admin_bind_founder(uuid,text) to authenticated;

-- =====================================================================
-- 4. REWARD RULES (configurable, all OFF until approved)
-- =====================================================================
create table if not exists public.referral_reward_rules(
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 3 and 120),
 trigger_event text not null check(trigger_event in ('kyc_approved','application_approved','payment_verified')),
 level integer not null check(level between 1 and 20),
 amount_kobo bigint check(amount_kobo is null or amount_kobo>0),
 percent numeric(6,3) check(percent is null or (percent>0 and percent<=100)),
 active boolean not null default false,
 approved_by uuid references auth.users(id),
 approved_at timestamptz,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 check((amount_kobo is null)<>(percent is null)),
 check(not active or approved_by is not null)
);
create index if not exists referral_reward_rules_event_idx on public.referral_reward_rules(trigger_event,level) where active;
alter table public.referral_reward_rules enable row level security;
revoke all on public.referral_reward_rules from anon,authenticated;
grant select on public.referral_reward_rules to authenticated;
create policy referral_reward_rules_read on public.referral_reward_rules for select to authenticated using(true);

alter table public.referral_reward_events add column if not exists rule_id uuid references public.referral_reward_rules(id);
alter table public.referral_reward_events add column if not exists subject_ref text;
alter table public.referral_reward_events add column if not exists decided_by uuid references auth.users(id);
alter table public.referral_reward_events add column if not exists decision_note text;
create unique index if not exists referral_reward_events_rule_subject on public.referral_reward_events(rule_id,subject_ref,user_id) where rule_id is not null;

create or replace function public.landshop_admin_save_reward_rule(p_id uuid,p_name text,p_event text,p_level integer,p_amount_kobo bigint,p_percent numeric,p_active boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_id uuid;
begin
 if not public.landshop_has_permission(me,'rewards.manage') then raise exception 'Permission required: rewards.manage' using errcode='42501'; end if;
 if p_id is null then
  insert into public.referral_reward_rules(name,trigger_event,level,amount_kobo,percent,active,approved_by,approved_at,created_by)
  values(btrim(p_name),p_event,p_level,p_amount_kobo,p_percent,coalesce(p_active,false),case when p_active then me end,case when p_active then now() end,me) returning id into v_id;
 else
  update public.referral_reward_rules set name=btrim(p_name),trigger_event=p_event,level=p_level,amount_kobo=p_amount_kobo,percent=p_percent,
   active=coalesce(p_active,false),approved_by=case when p_active then me end,approved_at=case when p_active then now() end where id=p_id returning id into v_id;
  if v_id is null then raise exception 'Rule not found'; end if;
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'rewards.rule_saved',jsonb_build_object('rule_id',v_id,'active',p_active,'event',p_event,'level',p_level,'amount_kobo',p_amount_kobo,'percent',p_percent));
 return v_id;
end $$;
revoke all on function public.landshop_admin_save_reward_rule(uuid,text,text,integer,bigint,numeric,boolean) from public,anon;
grant execute on function public.landshop_admin_save_reward_rule(uuid,text,text,integer,bigint,numeric,boolean) to authenticated;

-- Issues pending rewards up the line for active rules. Idempotent per rule+subject.
create or replace function landshop_internal.issue_referral_rewards(p_event text,p_subject_user uuid,p_subject_ref text,p_base_kobo bigint)
returns integer language plpgsql security definer set search_path='' as $$
declare r record; v_n bigint; v_level integer; v_holder uuid; v_amount bigint; issued integer:=0;
begin
 for r in select * from public.referral_reward_rules where active and trigger_event=p_event loop
  select number into v_n from public.referral_accounts where user_id=p_subject_user;
  v_level:=0;
  while v_n is not null and v_level<r.level loop
   select parent_number into v_n from public.referral_accounts where number=v_n;
   v_level:=v_level+1;
  end loop;
  if v_n is null or v_level<>r.level then continue; end if;
  select user_id into v_holder from public.referral_accounts where number=v_n and status='active';
  if v_holder is null then continue; end if;
  v_amount:=coalesce(r.amount_kobo,floor(coalesce(p_base_kobo,0)*r.percent/100)::bigint);
  if v_amount<=0 then continue; end if;
  insert into public.referral_reward_events(user_id,referral_referee_id,amount_kobo,direction,status,description,rule_id,subject_ref)
  values(v_holder,p_subject_user,v_amount,'credit','pending',r.name,r.id,p_subject_ref)
  on conflict do nothing;
  if found then
   insert into public.referral_wallets(user_id,pending_kobo) values(v_holder,v_amount)
   on conflict(user_id) do update set pending_kobo=public.referral_wallets.pending_kobo+excluded.pending_kobo,updated_at=now();
   issued:=issued+1;
  end if;
 end loop;
 return issued;
end $$;
revoke all on function landshop_internal.issue_referral_rewards(text,uuid,text,bigint) from public,anon,authenticated;

create or replace function public.landshop_admin_reward_decision(p_reward uuid,p_decision text,p_note text)
returns text language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v public.referral_reward_events;
begin
 if not public.landshop_has_permission(me,'rewards.manage') then raise exception 'Permission required: rewards.manage' using errcode='42501'; end if;
 if p_decision not in ('approved','rejected','paid') then raise exception 'Unknown decision'; end if;
 if length(btrim(coalesce(p_note,''))) not between 5 and 500 then raise exception 'Add a note'; end if;
 select * into v from public.referral_reward_events where id=p_reward for update;
 if not found or v.direction<>'credit' then raise exception 'Reward not found'; end if;
 if v.user_id=me then raise exception 'You cannot decide your own reward'; end if;
 if (v.status='pending' and p_decision not in ('approved','rejected')) or (v.status='approved' and p_decision<>'paid') or v.status in ('rejected','paid') then
  raise exception 'Cannot move a % reward to %',v.status,p_decision; end if;
 update public.referral_reward_events set status=p_decision,decided_by=me,decision_note=btrim(p_note),
  approved_at=case when p_decision='approved' then now() else approved_at end where id=p_reward;
 if p_decision='approved' then
  update public.referral_wallets set pending_kobo=greatest(pending_kobo-v.amount_kobo,0),available_kobo=available_kobo+v.amount_kobo,lifetime_earned_kobo=lifetime_earned_kobo+v.amount_kobo,updated_at=now() where user_id=v.user_id;
 elsif p_decision='rejected' then
  update public.referral_wallets set pending_kobo=greatest(pending_kobo-v.amount_kobo,0),updated_at=now() where user_id=v.user_id;
 else
  update public.referral_wallets set available_kobo=greatest(available_kobo-v.amount_kobo,0),lifetime_paid_kobo=lifetime_paid_kobo+v.amount_kobo,updated_at=now() where user_id=v.user_id;
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'rewards.decision',jsonb_build_object('reward_id',p_reward,'from',v.status,'to',p_decision,'note',btrim(p_note)));
 return p_decision;
end $$;
revoke all on function public.landshop_admin_reward_decision(uuid,text,text) from public,anon;
grant execute on function public.landshop_admin_reward_decision(uuid,text,text) to authenticated;

-- =====================================================================
-- 5. APPLICATION WORKFLOW
-- =====================================================================
alter table public.applications drop constraint if exists applications_status_check;
alter table public.applications add constraint applications_status_check
 check(status in ('draft','submitted','review','info_required','approved','rejected','withdrawn','cancelled','completed'));
alter table public.applications add column if not exists updated_at timestamptz not null default now();
alter table public.applications add column if not exists assigned_reviewer uuid references auth.users(id);
alter table public.applications add column if not exists reference text generated always as ('LS-'||upper(left(id::text,8))) stored;
alter table public.applications add column if not exists decision_reason text;
create index if not exists applications_status_idx on public.applications(status,created_at desc);
create index if not exists applications_reviewer_idx on public.applications(assigned_reviewer) where assigned_reviewer is not null;
create index if not exists applications_applicant_idx on public.applications(applicant_id,created_at desc);

create table if not exists public.application_status_history(
 id bigint generated always as identity primary key,
 application_id uuid not null references public.applications(id) on delete restrict,
 old_status text,
 new_status text not null,
 actor_id uuid references auth.users(id),
 reason text,
 created_at timestamptz not null default now()
);
create index if not exists application_status_history_app_idx on public.application_status_history(application_id,created_at);
create index if not exists application_status_history_actor_idx on public.application_status_history(actor_id);
alter table public.application_status_history enable row level security;
revoke all on public.application_status_history from anon,authenticated;
grant select on public.application_status_history to authenticated;
create policy application_status_history_own on public.application_status_history for select to authenticated
 using(exists(select 1 from public.applications a where a.id=application_id and a.applicant_id=(select auth.uid())));
create policy application_status_history_staff on public.application_status_history for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'applications.view')));
drop trigger if exists application_status_history_permanent on public.application_status_history;
create trigger application_status_history_permanent before update or delete on public.application_status_history
 for each row execute function landshop_internal.block_history_changes();

create or replace function landshop_internal.track_application_status()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='INSERT' then
  insert into public.application_status_history(application_id,old_status,new_status,actor_id) values(new.id,null,new.status,(select auth.uid()));
 elsif new.status is distinct from old.status then
  new.updated_at:=now();
  insert into public.application_status_history(application_id,old_status,new_status,actor_id,reason)
  values(new.id,old.status,new.status,(select auth.uid()),nullif(current_setting('landshop.status_reason',true),''));
  if new.status='approved' then
   perform landshop_internal.issue_referral_rewards('application_approved',new.applicant_id,'application:'||new.id::text,null);
  end if;
 else
  new.updated_at:=now();
 end if;
 return new;
end $$;
drop trigger if exists track_application_status_ins on public.applications;
create trigger track_application_status_ins after insert on public.applications for each row execute function landshop_internal.track_application_status();
drop trigger if exists track_application_status_upd on public.applications;
create trigger track_application_status_upd before update on public.applications for each row execute function landshop_internal.track_application_status();

-- Existing applications get a starting history row.
insert into public.application_status_history(application_id,old_status,new_status,actor_id,reason,created_at)
select a.id,null,a.status,a.applicant_id,'History started 17 Dec 2026',a.created_at from public.applications a
where not exists(select 1 from public.application_status_history h where h.application_id=a.id);

create or replace function public.landshop_admin_application_decision(p_id uuid,p_decision text,p_note text default null)
returns text language plpgsql security definer set search_path='' as $$
declare v_app public.applications; v_status text; v_contact uuid; me uuid:=(select auth.uid());
begin
 if not public.landshop_has_permission(me,'applications.decide') then raise exception 'Permission required: applications.decide' using errcode='42501'; end if;
 if p_decision not in ('review','info_needed','approved','rejected','cancelled','completed') then raise exception 'Unknown decision' using errcode='22023'; end if;
 if p_decision in ('info_needed','rejected','cancelled') and length(btrim(coalesce(p_note,'')))<10 then raise exception 'Give the customer a reason of at least 10 characters'; end if;
 select * into v_app from public.applications where id=p_id for update;
 if not found then raise exception 'Application not found' using errcode='P0002'; end if;
 if v_app.applicant_id=me then raise exception 'You cannot decide your own application'; end if;
 if v_app.status in ('draft','withdrawn','cancelled') then raise exception 'Only submitted applications can be decided' using errcode='22023'; end if;
 if p_decision='completed' and v_app.status<>'approved' then raise exception 'Only approved applications can be completed'; end if;
 v_status:=case p_decision when 'info_needed' then 'info_required' else p_decision end;
 perform set_config('landshop.status_reason',left(coalesce(btrim(p_note),''),1000),true);
 if v_app.status is distinct from v_status then
  update public.applications set status=v_status,decision_reason=case when p_decision in ('info_needed','rejected','cancelled') then btrim(p_note) else decision_reason end where id=p_id;
 end if;
 perform set_config('landshop.status_reason','',true);
 if p_decision='info_needed' then
  v_contact:=public.landshop_comm_user_contact(v_app.applicant_id,'applications',v_app.id,v_app.kind);
  perform public.landshop_comm_record(v_contact,v_app.applicant_id,'application_info_needed',v_app.kind,'applications',v_app.id,'info_required',
   jsonb_build_object('plan',public.landshop_comm_plan_label(v_app.kind),'application_ref','LS-'||upper(left(v_app.id::text,8)),'note',left(btrim(p_note),500)));
 end if;
 insert into public.audit_events(actor_id,event_type,metadata)
 values(me,'application_decision',jsonb_build_object('application_id',p_id,'decision',p_decision,'from',v_app.status,'note',left(coalesce(p_note,''),500)));
 return v_status;
end $$;
revoke all on function public.landshop_admin_application_decision(uuid,text,text) from public,anon;
grant execute on function public.landshop_admin_application_decision(uuid,text,text) to authenticated;

create or replace function public.landshop_admin_assign_application(p_id uuid,p_reviewer uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid());
begin
 if not public.landshop_has_permission(me,'applications.assign') then raise exception 'Permission required: applications.assign' using errcode='42501'; end if;
 if p_reviewer is not null and not public.landshop_has_permission(p_reviewer,'applications.decide') then raise exception 'That person cannot review applications'; end if;
 update public.applications set assigned_reviewer=p_reviewer,updated_at=now() where id=p_id;
 if not found then raise exception 'Application not found'; end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'application.assigned',jsonb_build_object('application_id',p_id,'reviewer',p_reviewer));
 return true;
end $$;
revoke all on function public.landshop_admin_assign_application(uuid,uuid) from public,anon;
grant execute on function public.landshop_admin_assign_application(uuid,uuid) to authenticated;

create or replace function public.landshop_admin_reviewers()
returns table(user_id uuid,full_name text) language sql stable security definer set search_path='' as $$
 select m.user_id,coalesce(p.full_name,s.username,'Team member') from public.organization_members m
 join public.organizations o on o.id=m.organization_id and o.kind='landshop'
 left join public.profiles p on p.id=m.user_id left join public.landshop_staff_profiles s on s.user_id=m.user_id
 where m.status='active' and public.landshop_has_permission((select auth.uid()),'applications.assign') and public.landshop_has_permission(m.user_id,'applications.decide')
 order by 2
$$;
revoke all on function public.landshop_admin_reviewers() from public,anon;
grant execute on function public.landshop_admin_reviewers() to authenticated;

-- Customer actions: cancel, or answer an information request and resubmit.
create or replace function public.landshop_cancel_my_application(p_id uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid());
begin
 if me is null then raise exception 'Authentication required'; end if;
 perform set_config('landshop.status_reason',left(coalesce(btrim(p_reason),'Cancelled by customer'),500),true);
 update public.applications set status='cancelled' where id=p_id and applicant_id=me and status in ('draft','submitted','info_required');
 if not found then raise exception 'This application can no longer be cancelled'; end if;
 perform set_config('landshop.status_reason','',true);
 return true;
end $$;
revoke all on function public.landshop_cancel_my_application(uuid,text) from public,anon;
grant execute on function public.landshop_cancel_my_application(uuid,text) to authenticated;

create or replace function public.landshop_respond_my_application(p_id uuid,p_answers jsonb,p_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid());
begin
 if me is null then raise exception 'Authentication required'; end if;
 if p_answers is not null and (jsonb_typeof(p_answers)<>'object' or pg_column_size(p_answers)>32768) then raise exception 'Invalid answers'; end if;
 if length(btrim(coalesce(p_note,''))) not between 5 and 2000 then raise exception 'Tell us what you changed (5 to 2000 characters)'; end if;
 perform set_config('landshop.status_reason','Customer response: '||left(btrim(p_note),900),true);
 update public.applications set answers=answers||coalesce(p_answers,'{}'::jsonb)||jsonb_build_object('customer_response',left(btrim(p_note),2000)),status='submitted'
 where id=p_id and applicant_id=me and status='info_required';
 if not found then raise exception 'No information request is open on this application'; end if;
 perform set_config('landshop.status_reason','',true);
 return true;
end $$;
revoke all on function public.landshop_respond_my_application(uuid,jsonb,text) from public,anon;
grant execute on function public.landshop_respond_my_application(uuid,jsonb,text) to authenticated;

-- =====================================================================
-- 6. PROJECTS, INVESTMENTS, PAYMENTS, ALLOCATIONS, PROJECTIONS
-- =====================================================================
create table if not exists public.projects(
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name text not null check(length(name) between 2 and 160),
 estate_id uuid references public.estates(id),
 state text, location text,
 status text not null default 'planning' check(status in ('planning','active','paused','completed')),
 summary text check(summary is null or length(summary)<=4000),
 starts_on date, completes_on date,
 is_public boolean not null default false,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists projects_estate_idx on public.projects(estate_id);
create index if not exists projects_created_by_idx on public.projects(created_by);
create table if not exists public.project_milestones(
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 title text not null check(length(title) between 2 and 200),
 detail text check(detail is null or length(detail)<=2000),
 due_on date, completed_on date,
 status text not null default 'planned' check(status in ('planned','in_progress','done','delayed')),
 sort integer not null default 0,
 is_public boolean not null default false,
 created_at timestamptz not null default now()
);
create index if not exists project_milestones_project_idx on public.project_milestones(project_id,sort);

create table if not exists public.investments(
 id uuid primary key default gen_random_uuid(),
 reference text not null unique default ('INV-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 customer_id uuid not null references auth.users(id) on delete restrict,
 application_id uuid references public.applications(id) on delete restrict,
 project_id uuid references public.projects(id) on delete restrict,
 property_id uuid references public.properties(id) on delete restrict,
 name text not null check(length(name) between 2 and 200),
 category text not null check(category in ('land','house','incubate','mortgage','thrift','other')),
 start_date date not null,
 principal_kobo bigint not null check(principal_kobo>0),
 payment_plan text not null check(payment_plan in ('outright','instalment','mortgage')),
 status text not null default 'active' check(status in ('pending','active','completed','defaulted','cancelled')),
 contract_terms text check(contract_terms is null or length(contract_terms)<=4000),
 documented_guarantee text check(documented_guarantee is null or length(documented_guarantee)<=2000),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists investments_customer_idx on public.investments(customer_id,created_at desc);
create index if not exists investments_application_idx on public.investments(application_id);
create index if not exists investments_project_idx on public.investments(project_id);
create index if not exists investments_property_idx on public.investments(property_id);
create index if not exists investments_created_by_idx on public.investments(created_by);

create table if not exists public.investment_instalments(
 id uuid primary key default gen_random_uuid(),
 investment_id uuid not null references public.investments(id) on delete restrict,
 sequence integer not null check(sequence>0),
 due_date date not null,
 amount_kobo bigint not null check(amount_kobo>0),
 paid_kobo bigint not null default 0 check(paid_kobo>=0),
 status text not null default 'due' check(status in ('due','partial','paid','waived')),
 unique(investment_id,sequence)
);
create table if not exists public.investment_payments(
 id uuid primary key default gen_random_uuid(),
 investment_id uuid not null references public.investments(id) on delete restrict,
 amount_kobo bigint not null check(amount_kobo>0),
 paid_at timestamptz not null,
 method text not null check(method in ('paystack','bank_transfer','cash','cheque','other')),
 reference text not null check(length(reference) between 3 and 120),
 payment_intent_id uuid unique references public.landshop_payment_intents(id),
 note text check(note is null or length(note)<=1000),
 recorded_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 reversed_at timestamptz,
 reversed_by uuid references auth.users(id),
 reversal_reason text,
 unique(investment_id,reference)
);
create index if not exists investment_payments_inv_idx on public.investment_payments(investment_id,paid_at desc);
create index if not exists investment_payments_recorded_by_idx on public.investment_payments(recorded_by);
create index if not exists investment_payments_reversed_by_idx on public.investment_payments(reversed_by);
create table if not exists public.investment_documents(
 id uuid primary key default gen_random_uuid(),
 investment_id uuid not null references public.investments(id) on delete restrict,
 title text not null check(length(title) between 2 and 160),
 document_type text not null check(document_type in ('contract','allocation_letter','receipt','survey_plan','deed','other')),
 object_path text not null unique,
 uploaded_by uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create index if not exists investment_documents_inv_idx on public.investment_documents(investment_id);
create index if not exists investment_documents_uploaded_by_idx on public.investment_documents(uploaded_by);
alter table public.allocation_cases add column if not exists investment_id uuid references public.investments(id);
create index if not exists allocation_cases_investment_idx on public.allocation_cases(investment_id);

create table if not exists public.projection_assumption_sets(
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 3 and 160),
 category text not null check(category in ('land','house','incubate','mortgage','thrift','other')),
 annual_appreciation_pct numeric(6,3) check(annual_appreciation_pct is null or annual_appreciation_pct between -50 and 100),
 annual_income_yield_pct numeric(6,3) check(annual_income_yield_pct is null or annual_income_yield_pct between 0 and 100),
 source text not null check(length(source) between 5 and 1000),
 risk_disclosure text not null check(length(risk_disclosure) between 20 and 4000),
 effective_from date not null,
 effective_to date,
 status text not null default 'draft' check(status in ('draft','approved','retired')),
 approved_by uuid references auth.users(id),
 approved_at timestamptz,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 check(status<>'approved' or approved_by is not null)
);
create unique index if not exists projection_one_approved_per_category on public.projection_assumption_sets(category) where status='approved';

do $$ declare t text; begin
 foreach t in array array['projects','project_milestones','investments','investment_instalments','investment_payments','investment_documents','projection_assumption_sets'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy landshop_active_account_required on public.%I as restrictive for all to authenticated using((select public.landshop_my_account_state())=''active'') with check((select public.landshop_my_account_state())=''active'')',t);
 end loop;
end $$;
grant select on public.projects,public.project_milestones to anon;
create policy projects_public on public.projects for select to anon,authenticated using(is_public);
create policy projects_staff on public.projects for select to authenticated using((select public.landshop_has_permission((select auth.uid()),'investments.view')));
create policy projects_investor on public.projects for select to authenticated using(exists(select 1 from public.investments i where i.project_id=projects.id and i.customer_id=(select auth.uid())));
create policy milestones_public on public.project_milestones for select to anon,authenticated using(is_public and exists(select 1 from public.projects p where p.id=project_id and p.is_public));
create policy milestones_staff on public.project_milestones for select to authenticated using((select public.landshop_has_permission((select auth.uid()),'investments.view')));
create policy milestones_investor on public.project_milestones for select to authenticated using(exists(select 1 from public.investments i where i.project_id=project_milestones.project_id and i.customer_id=(select auth.uid())));
create policy investments_own on public.investments for select to authenticated using(customer_id=(select auth.uid()));
create policy investments_staff on public.investments for select to authenticated using((select public.landshop_has_permission((select auth.uid()),'investments.view')));
create policy instalments_own on public.investment_instalments for select to authenticated using(exists(select 1 from public.investments i where i.id=investment_id and i.customer_id=(select auth.uid())));
create policy instalments_staff on public.investment_instalments for select to authenticated using((select public.landshop_has_permission((select auth.uid()),'investments.view')));
create policy inv_payments_own on public.investment_payments for select to authenticated using(exists(select 1 from public.investments i where i.id=investment_id and i.customer_id=(select auth.uid())));
create policy inv_payments_staff on public.investment_payments for select to authenticated using((select public.landshop_has_permission((select auth.uid()),'investments.view')));
create policy inv_docs_own on public.investment_documents for select to authenticated using(exists(select 1 from public.investments i where i.id=investment_id and i.customer_id=(select auth.uid())));
create policy inv_docs_staff on public.investment_documents for select to authenticated using((select public.landshop_has_permission((select auth.uid()),'investments.view')));
create policy projections_approved on public.projection_assumption_sets for select to authenticated using(status='approved' or (select public.landshop_has_permission((select auth.uid()),'projections.manage')));

drop trigger if exists investment_payments_permanent_delete on public.investment_payments;
create trigger investment_payments_permanent_delete before delete on public.investment_payments for each row execute function landshop_internal.block_history_changes();

-- Customer portfolio with live totals.
create or replace function public.landshop_my_investments()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',i.id,'reference',i.reference,'name',i.name,'category',i.category,'start_date',i.start_date,'principal_kobo',i.principal_kobo,
  'payment_plan',i.payment_plan,'status',i.status,'contract_terms',i.contract_terms,'documented_guarantee',i.documented_guarantee,
  'project',case when pr.id is null then null else jsonb_build_object('name',pr.name,'status',pr.status,'location',pr.location) end,
  'property',case when pp.id is null then null else jsonb_build_object('title',pp.title,'type',pp.property_type) end,
  'paid_kobo',(select coalesce(sum(amount_kobo),0) from public.investment_payments x where x.investment_id=i.id and x.reversed_at is null),
  'next_due',(select jsonb_build_object('due_date',due_date,'amount_kobo',amount_kobo-paid_kobo) from public.investment_instalments s where s.investment_id=i.id and s.status in ('due','partial') order by sequence limit 1),
  'overdue_kobo',(select coalesce(sum(amount_kobo-paid_kobo),0) from public.investment_instalments s where s.investment_id=i.id and s.status in ('due','partial') and s.due_date<current_date),
  'milestones',(select coalesce(jsonb_agg(jsonb_build_object('title',m.title,'status',m.status,'due_on',m.due_on,'completed_on',m.completed_on) order by m.sort),'[]'::jsonb) from public.project_milestones m where m.project_id=i.project_id),
  'allocation',(select jsonb_build_object('reference',c.reference,'status',c.status,'peg',c.peg_identifier) from public.allocation_cases c where c.investment_id=i.id order by c.created_at desc limit 1)
 ) order by i.start_date desc),'[]'::jsonb)
 from public.investments i left join public.projects pr on pr.id=i.project_id left join public.properties pp on pp.id=i.property_id
 where i.customer_id=(select auth.uid())
$$;
revoke all on function public.landshop_my_investments() from public,anon;
grant execute on function public.landshop_my_investments() to authenticated;

create or replace function public.landshop_admin_save_project(p_id uuid,p_slug text,p_name text,p_status text,p_state text,p_location text,p_summary text,p_starts date,p_completes date,p_public boolean,p_estate uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v uuid;
begin
 if not public.landshop_has_permission(me,'investments.manage') then raise exception 'Permission required: investments.manage' using errcode='42501'; end if;
 if p_id is null then
  insert into public.projects(slug,name,status,state,location,summary,starts_on,completes_on,is_public,estate_id,created_by)
  values(lower(btrim(p_slug)),btrim(p_name),p_status,nullif(btrim(p_state),''),nullif(btrim(p_location),''),nullif(btrim(p_summary),''),p_starts,p_completes,coalesce(p_public,false),p_estate,me) returning id into v;
 else
  update public.projects set slug=lower(btrim(p_slug)),name=btrim(p_name),status=p_status,state=nullif(btrim(p_state),''),location=nullif(btrim(p_location),''),
   summary=nullif(btrim(p_summary),''),starts_on=p_starts,completes_on=p_completes,is_public=coalesce(p_public,false),estate_id=p_estate,updated_at=now() where id=p_id returning id into v;
  if v is null then raise exception 'Project not found'; end if;
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'project.saved',jsonb_build_object('project_id',v,'name',p_name,'status',p_status));
 return v;
end $$;
revoke all on function public.landshop_admin_save_project(uuid,text,text,text,text,text,text,date,date,boolean,uuid) from public,anon;
grant execute on function public.landshop_admin_save_project(uuid,text,text,text,text,text,text,date,date,boolean,uuid) to authenticated;

create or replace function public.landshop_admin_save_milestone(p_id uuid,p_project uuid,p_title text,p_detail text,p_due date,p_completed date,p_status text,p_sort integer,p_public boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v uuid;
begin
 if not public.landshop_has_permission(me,'investments.manage') then raise exception 'Permission required: investments.manage' using errcode='42501'; end if;
 if p_id is null then
  insert into public.project_milestones(project_id,title,detail,due_on,completed_on,status,sort,is_public) values(p_project,btrim(p_title),nullif(btrim(p_detail),''),p_due,p_completed,p_status,coalesce(p_sort,0),coalesce(p_public,false)) returning id into v;
 else
  update public.project_milestones set title=btrim(p_title),detail=nullif(btrim(p_detail),''),due_on=p_due,completed_on=p_completed,status=p_status,sort=coalesce(p_sort,0),is_public=coalesce(p_public,false) where id=p_id returning id into v;
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'project.milestone_saved',jsonb_build_object('milestone_id',v,'project_id',p_project,'status',p_status));
 return v;
end $$;
revoke all on function public.landshop_admin_save_milestone(uuid,uuid,text,text,date,date,text,integer,boolean) from public,anon;
grant execute on function public.landshop_admin_save_milestone(uuid,uuid,text,text,date,date,text,integer,boolean) to authenticated;

-- Creates an investment and (for instalment plans) an equal monthly schedule; the last
-- instalment absorbs any remainder so the schedule sums to the principal exactly.
create or replace function public.landshop_admin_create_investment(
 p_customer uuid,p_application uuid,p_project uuid,p_property uuid,p_name text,p_category text,p_start date,
 p_principal_kobo bigint,p_plan text,p_instalments integer,p_first_due date,p_terms text,p_guarantee text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v uuid; each_kobo bigint; i integer;
begin
 if not public.landshop_has_permission(me,'investments.manage') then raise exception 'Permission required: investments.manage' using errcode='42501'; end if;
 if p_customer=me then raise exception 'You cannot record your own investment'; end if;
 if not exists(select 1 from public.referral_accounts where user_id=p_customer) and not exists(select 1 from public.profiles where id=p_customer) then raise exception 'Customer not found'; end if;
 if p_application is not null and not exists(select 1 from public.applications where id=p_application and applicant_id=p_customer and status in ('approved','completed')) then
  raise exception 'Link an approved application belonging to this customer'; end if;
 if p_plan='instalment' and (p_instalments is null or p_instalments not between 2 and 360 or p_first_due is null) then raise exception 'Instalment plans need 2 to 360 instalments and a first due date'; end if;
 insert into public.investments(customer_id,application_id,project_id,property_id,name,category,start_date,principal_kobo,payment_plan,contract_terms,documented_guarantee,created_by)
 values(p_customer,p_application,p_project,p_property,btrim(p_name),p_category,p_start,p_principal_kobo,p_plan,nullif(btrim(coalesce(p_terms,'')),''),nullif(btrim(coalesce(p_guarantee,'')),''),me) returning id into v;
 if p_plan='instalment' then
  each_kobo:=p_principal_kobo/p_instalments;
  for i in 1..p_instalments loop
   insert into public.investment_instalments(investment_id,sequence,due_date,amount_kobo)
   values(v,i,(p_first_due+((i-1)||' months')::interval)::date,case when i=p_instalments then p_principal_kobo-each_kobo*(p_instalments-1) else each_kobo end);
  end loop;
 else
  insert into public.investment_instalments(investment_id,sequence,due_date,amount_kobo) values(v,1,coalesce(p_first_due,p_start),p_principal_kobo);
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'investment.created',jsonb_build_object('investment_id',v,'customer_id',p_customer,'principal_kobo',p_principal_kobo,'plan',p_plan));
 return v;
end $$;
revoke all on function public.landshop_admin_create_investment(uuid,uuid,uuid,uuid,text,text,date,bigint,text,integer,date,text,text) from public,anon;
grant execute on function public.landshop_admin_create_investment(uuid,uuid,uuid,uuid,text,text,date,bigint,text,integer,date,text,text) to authenticated;

-- Re-applies all non-reversed payments to instalments in order (keeps totals exact).
create or replace function landshop_internal.reapply_investment_payments(p_investment uuid)
returns void language plpgsql security definer set search_path='' as $$
declare remaining bigint; s record; take bigint;
begin
 select coalesce(sum(amount_kobo),0) into remaining from public.investment_payments where investment_id=p_investment and reversed_at is null;
 for s in select * from public.investment_instalments where investment_id=p_investment and status<>'waived' order by sequence for update loop
  take:=least(remaining,s.amount_kobo); remaining:=remaining-take;
  update public.investment_instalments set paid_kobo=take,status=case when take=0 then 'due' when take<s.amount_kobo then 'partial' else 'paid' end where id=s.id;
 end loop;
 update public.investments set status=case
   when status in ('cancelled','defaulted') then status
   when not exists(select 1 from public.investment_instalments where investment_id=p_investment and status in ('due','partial')) then 'completed'
   else 'active' end,updated_at=now() where id=p_investment;
end $$;
revoke all on function landshop_internal.reapply_investment_payments(uuid) from public,anon,authenticated;

create or replace function public.landshop_admin_record_payment(p_investment uuid,p_amount_kobo bigint,p_paid_at timestamptz,p_method text,p_reference text,p_intent uuid,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v uuid; inv public.investments;
begin
 if not public.landshop_has_permission(me,'payments.record') then raise exception 'Permission required: payments.record' using errcode='42501'; end if;
 select * into inv from public.investments where id=p_investment for update;
 if not found then raise exception 'Investment not found'; end if;
 if inv.customer_id=me then raise exception 'You cannot record your own payment'; end if;
 if p_intent is not null and not exists(select 1 from public.landshop_payment_intents where id=p_intent and customer_id=inv.customer_id and verified_at is not null) then
  raise exception 'Linked gateway payment must be verified and belong to this customer'; end if;
 insert into public.investment_payments(investment_id,amount_kobo,paid_at,method,reference,payment_intent_id,note,recorded_by)
 values(p_investment,p_amount_kobo,coalesce(p_paid_at,now()),p_method,btrim(p_reference),p_intent,nullif(btrim(coalesce(p_note,'')),''),me) returning id into v;
 perform landshop_internal.reapply_investment_payments(p_investment);
 perform landshop_internal.issue_referral_rewards('payment_verified',inv.customer_id,'payment:'||v::text,p_amount_kobo);
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'investment.payment_recorded',jsonb_build_object('payment_id',v,'investment_id',p_investment,'amount_kobo',p_amount_kobo,'method',p_method,'reference',p_reference));
 begin
  perform public.landshop_comm_record(public.landshop_comm_user_contact(inv.customer_id,'investments',inv.id,inv.category),inv.customer_id,'payment_confirmed',inv.category,'investments',inv.id,'paid',
   jsonb_build_object('investment',inv.name,'amount',to_char(p_amount_kobo/100.0,'FM999,999,999,990.00'),'reference',btrim(p_reference)),null,null);
 exception when others then null; -- messaging must never block a financial record
 end;
 return v;
end $$;
revoke all on function public.landshop_admin_record_payment(uuid,bigint,timestamptz,text,text,uuid,text) from public,anon;
grant execute on function public.landshop_admin_record_payment(uuid,bigint,timestamptz,text,text,uuid,text) to authenticated;

create or replace function public.landshop_admin_reverse_payment(p_payment uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v public.investment_payments;
begin
 if not public.landshop_has_permission(me,'payments.record') then raise exception 'Permission required: payments.record' using errcode='42501'; end if;
 if length(btrim(coalesce(p_reason,''))) not between 15 and 500 then raise exception 'Give a reason of at least 15 characters'; end if;
 select * into v from public.investment_payments where id=p_payment for update;
 if not found or v.reversed_at is not null then raise exception 'Payment not found or already reversed'; end if;
 update public.investment_payments set reversed_at=now(),reversed_by=me,reversal_reason=btrim(p_reason) where id=p_payment;
 perform landshop_internal.reapply_investment_payments(v.investment_id);
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'investment.payment_reversed',jsonb_build_object('payment_id',p_payment,'investment_id',v.investment_id,'reason',btrim(p_reason)));
 return true;
end $$;
revoke all on function public.landshop_admin_reverse_payment(uuid,text) from public,anon;
grant execute on function public.landshop_admin_reverse_payment(uuid,text) to authenticated;

create or replace function public.landshop_admin_set_investment_status(p_investment uuid,p_status text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_old text;
begin
 if not public.landshop_has_permission(me,'investments.manage') then raise exception 'Permission required: investments.manage' using errcode='42501'; end if;
 if p_status not in ('pending','active','completed','defaulted','cancelled') or length(btrim(coalesce(p_reason,'')))<10 then raise exception 'Valid status and reason required'; end if;
 select status into v_old from public.investments where id=p_investment for update;
 if not found then raise exception 'Investment not found'; end if;
 update public.investments set status=p_status,updated_at=now() where id=p_investment;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'investment.status_changed',jsonb_build_object('investment_id',p_investment,'from',v_old,'to',p_status,'reason',btrim(p_reason)));
 return true;
end $$;
revoke all on function public.landshop_admin_set_investment_status(uuid,text,text) from public,anon;
grant execute on function public.landshop_admin_set_investment_status(uuid,text,text) to authenticated;

create or replace function public.landshop_admin_attach_investment_document(p_investment uuid,p_title text,p_type text,p_path text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v uuid;
begin
 if not public.landshop_has_permission(me,'investments.manage') then raise exception 'Permission required: investments.manage' using errcode='42501'; end if;
 if not exists(select 1 from storage.objects where bucket_id='landshop-investment-documents' and name=p_path) then raise exception 'Upload the file first'; end if;
 if split_part(p_path,'/',1)<>p_investment::text then raise exception 'File must be stored under the investment folder'; end if;
 insert into public.investment_documents(investment_id,title,document_type,object_path,uploaded_by) values(p_investment,btrim(p_title),p_type,p_path,me) returning id into v;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'investment.document_attached',jsonb_build_object('investment_id',p_investment,'document_id',v,'type',p_type));
 return v;
end $$;
revoke all on function public.landshop_admin_attach_investment_document(uuid,text,text,text) from public,anon;
grant execute on function public.landshop_admin_attach_investment_document(uuid,text,text,text) to authenticated;

create or replace function public.landshop_admin_save_assumptions(p_id uuid,p_name text,p_category text,p_appreciation numeric,p_yield numeric,p_source text,p_risk text,p_from date,p_to date)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v uuid;
begin
 if not public.landshop_has_permission(me,'projections.manage') then raise exception 'Permission required: projections.manage' using errcode='42501'; end if;
 if p_id is null then
  insert into public.projection_assumption_sets(name,category,annual_appreciation_pct,annual_income_yield_pct,source,risk_disclosure,effective_from,effective_to,created_by)
  values(btrim(p_name),p_category,p_appreciation,p_yield,btrim(p_source),btrim(p_risk),p_from,p_to,me) returning id into v;
 else
  update public.projection_assumption_sets set name=btrim(p_name),category=p_category,annual_appreciation_pct=p_appreciation,annual_income_yield_pct=p_yield,
   source=btrim(p_source),risk_disclosure=btrim(p_risk),effective_from=p_from,effective_to=p_to where id=p_id and status='draft' returning id into v;
  if v is null then raise exception 'Only draft assumption sets can be edited'; end if;
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'projections.saved',jsonb_build_object('set_id',v,'category',p_category,'appreciation',p_appreciation,'yield',p_yield));
 return v;
end $$;
revoke all on function public.landshop_admin_save_assumptions(uuid,text,text,numeric,numeric,text,text,date,date) from public,anon;
grant execute on function public.landshop_admin_save_assumptions(uuid,text,text,numeric,numeric,text,text,date,date) to authenticated;

-- A second authorised person approves (the author cannot approve their own set).
create or replace function public.landshop_admin_decide_assumptions(p_id uuid,p_decision text)
returns text language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v public.projection_assumption_sets;
begin
 if not public.landshop_has_permission(me,'projections.manage') then raise exception 'Permission required: projections.manage' using errcode='42501'; end if;
 select * into v from public.projection_assumption_sets where id=p_id for update;
 if not found then raise exception 'Assumption set not found'; end if;
 if p_decision='approved' then
  if v.created_by=me then raise exception 'Another authorised person must approve these assumptions'; end if;
  update public.projection_assumption_sets set status='retired',effective_to=coalesce(effective_to,current_date) where category=v.category and status='approved';
  update public.projection_assumption_sets set status='approved',approved_by=me,approved_at=now() where id=p_id;
 elsif p_decision='retired' then
  update public.projection_assumption_sets set status='retired',effective_to=coalesce(effective_to,current_date) where id=p_id;
 else raise exception 'Unknown decision'; end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'projections.'||p_decision,jsonb_build_object('set_id',p_id,'category',v.category));
 return p_decision;
end $$;
revoke all on function public.landshop_admin_decide_assumptions(uuid,text) from public,anon;
grant execute on function public.landshop_admin_decide_assumptions(uuid,text) to authenticated;

-- =====================================================================
-- 7. CUSTOMER DOCUMENTS (private, up to 50 MB)
-- =====================================================================
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('landshop-customer-files','landshop-customer-files',false,52428800,array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']),
 ('landshop-investment-documents','landshop-investment-documents',false,52428800,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
update storage.buckets set file_size_limit=52428800 where id in ('landshop-kyc','landshop-applications');

create table if not exists public.customer_documents(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 document_type text not null check(document_type in ('passport_photo','government_id','proof_of_address','signature','contract','receipt','other')),
 object_path text not null unique,
 file_name text not null check(length(file_name) between 1 and 200),
 mime_type text not null,
 size_bytes bigint not null check(size_bytes between 1 and 52428800),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 status text not null default 'submitted' check(status in ('submitted','verified','rejected','replaced')),
 replaced_by uuid references public.customer_documents(id),
 review_note text,
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);
create unique index if not exists customer_documents_no_duplicates on public.customer_documents(user_id,sha256) where status<>'replaced';
create index if not exists customer_documents_user_idx on public.customer_documents(user_id,document_type,created_at desc);
create index if not exists customer_documents_review_idx on public.customer_documents(status,created_at) where status='submitted';
create index if not exists customer_documents_reviewed_by_idx on public.customer_documents(reviewed_by);
create index if not exists customer_documents_replaced_by_idx on public.customer_documents(replaced_by);
alter table public.customer_documents enable row level security;
revoke all on public.customer_documents from anon,authenticated;
grant select on public.customer_documents to authenticated;
create policy customer_documents_own on public.customer_documents for select to authenticated using(user_id=(select auth.uid()));
create policy customer_documents_staff on public.customer_documents for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'documents.review')) or (select public.landshop_has_permission((select auth.uid()),'customers.view_sensitive')));
create policy landshop_active_account_required on public.customer_documents as restrictive for all to authenticated
 using((select public.landshop_my_account_state())='active') with check((select public.landshop_my_account_state())='active');

-- Storage: {user_id}/documents/... and {user_id}/avatar/... ; no update or delete by customers.
create policy customer_files_own_insert on storage.objects for insert to authenticated
 with check(bucket_id='landshop-customer-files' and (storage.foldername(name))[1]=(select auth.uid())::text
  and (storage.foldername(name))[2] in ('documents','avatar') and (select public.landshop_my_account_state())='active');
create policy customer_files_own_read on storage.objects for select to authenticated
 using(bucket_id='landshop-customer-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy customer_files_staff_read on storage.objects for select to authenticated
 using(bucket_id='landshop-customer-files' and ((select public.landshop_has_permission((select auth.uid()),'documents.review')) or (select public.landshop_has_permission((select auth.uid()),'customers.view_sensitive'))));
create policy customer_files_network_avatar on storage.objects for select to authenticated
 using(bucket_id='landshop-customer-files' and (storage.foldername(name))[2]='avatar'
  and public.landshop_referral_related_path((select auth.uid()),name));
create policy investment_documents_staff on storage.objects for all to authenticated
 using(bucket_id='landshop-investment-documents' and (select public.landshop_has_permission((select auth.uid()),'investments.manage')))
 with check(bucket_id='landshop-investment-documents' and (select public.landshop_has_permission((select auth.uid()),'investments.manage')));
create policy investment_documents_owner_read on storage.objects for select to authenticated
 using(bucket_id='landshop-investment-documents' and exists(select 1 from public.investments i where i.id::text=(storage.foldername(name))[1] and i.customer_id=(select auth.uid())));

create or replace function public.landshop_register_my_document(p_type text,p_path text,p_name text,p_mime text,p_size bigint,p_sha256 text,p_replaces uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v uuid; v_old public.customer_documents;
begin
 if me is null or public.landshop_my_account_state()<>'active' then raise exception 'Active account required'; end if;
 if split_part(p_path,'/',1)<>me::text or split_part(p_path,'/',2) not in ('documents','avatar') then raise exception 'Invalid file location'; end if;
 if not exists(select 1 from storage.objects where bucket_id='landshop-customer-files' and name=p_path) then raise exception 'Upload did not complete. Try again.'; end if;
 if exists(select 1 from public.customer_documents where user_id=me and sha256=lower(p_sha256) and status<>'replaced') then raise exception 'You already uploaded this exact file'; end if;
 if p_replaces is not null then
  select * into v_old from public.customer_documents where id=p_replaces and user_id=me for update;
  if not found or v_old.status='replaced' then raise exception 'The document you are replacing was not found'; end if;
  if v_old.status='verified' then raise exception 'A verified document can only be replaced by Landshop support'; end if;
 end if;
 insert into public.customer_documents(user_id,document_type,object_path,file_name,mime_type,size_bytes,sha256)
 values(me,p_type,p_path,left(p_name,200),p_mime,p_size,lower(p_sha256)) returning id into v;
 if p_replaces is not null then update public.customer_documents set status='replaced',replaced_by=v where id=p_replaces; end if;
 if p_type='passport_photo' or split_part(p_path,'/',2)='avatar' then update public.profiles set photo_path=p_path,updated_at=now() where id=me; end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'customer.document_uploaded',jsonb_build_object('document_id',v,'type',p_type,'replaces',p_replaces,'size',p_size));
 return v;
end $$;
revoke all on function public.landshop_register_my_document(text,text,text,text,bigint,text,uuid) from public,anon;
grant execute on function public.landshop_register_my_document(text,text,text,text,bigint,text,uuid) to authenticated;

create or replace function public.landshop_admin_document_decision(p_document uuid,p_decision text,p_note text)
returns text language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v public.customer_documents;
begin
 if not public.landshop_has_permission(me,'documents.review') then raise exception 'Permission required: documents.review' using errcode='42501'; end if;
 if p_decision not in ('verified','rejected') then raise exception 'Unknown decision'; end if;
 if p_decision='rejected' and length(btrim(coalesce(p_note,'')))<10 then raise exception 'Tell the customer why (10+ characters)'; end if;
 select * into v from public.customer_documents where id=p_document for update;
 if not found or v.status<>'submitted' then raise exception 'Document is not awaiting review'; end if;
 if v.user_id=me then raise exception 'You cannot review your own document'; end if;
 update public.customer_documents set status=p_decision,review_note=nullif(btrim(coalesce(p_note,'')),''),reviewed_by=me,reviewed_at=now() where id=p_document;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'customer.document_'||p_decision,jsonb_build_object('document_id',p_document,'customer_id',v.user_id,'note',p_note));
 return p_decision;
end $$;
revoke all on function public.landshop_admin_document_decision(uuid,text,text) from public,anon;
grant execute on function public.landshop_admin_document_decision(uuid,text,text) to authenticated;

-- KYC decisions use the permission model too (was a hard-coded role list).
create or replace function public.landshop_kyc_decide(p_submission_id uuid,p_decision text,p_reason text)
returns table(submission_id uuid,outcome text) language plpgsql security definer set search_path='' as $$
declare
  v_reviewer uuid := auth.uid(); v_applicant uuid; v_status text; v_kind text;
  v_reason text := btrim(coalesce(p_reason,''));
begin
  if v_reviewer is null then raise exception 'Authentication required'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  if char_length(v_reason) < 15 or char_length(v_reason) > 1500 then raise exception 'Decision reason must contain 15 to 1500 characters'; end if;
  if not public.landshop_has_permission(v_reviewer,'kyc.decide') then raise exception 'Reviewer not authorized'; end if;
  select s.applicant_id,s.status,s.kind into v_applicant,v_status,v_kind from public.kyc_submissions s where s.id=p_submission_id for update;
  if not found then raise exception 'KYC application not found'; end if;
  if v_reviewer = v_applicant then raise exception 'Reviewers cannot decide their own KYC'; end if;
  if v_status not in ('submitted','review') then raise exception 'Application cannot be decided in its current state'; end if;
  if p_decision='approved' then
    if exists (
      select 1 from unnest(case when v_kind='company'
        then array['government_id','portrait','utility_bill','cac_certificate']::text[]
        else array['government_id','portrait','utility_bill']::text[] end) required
      where not exists (
        select 1 from public.kyc_documents d join storage.objects obj on obj.bucket_id='landshop-kyc' and obj.name=d.object_path
        where d.submission_id=p_submission_id and d.applicant_id=v_applicant and d.document_type=required)
    ) then raise exception 'Missing required KYC documents'; end if;
    if exists(
      select 1 from public.kyc_documents d where d.submission_id=p_submission_id
      and not exists(select 1 from public.audit_events a where a.actor_id=v_reviewer and a.event_type='kyc.document_access' and a.metadata->>'document_id'=d.id::text)
    ) then raise exception 'Reviewer must request access to all submitted KYC documents'; end if;
  end if;
  update public.kyc_submissions set status=p_decision,reviewed_by=v_reviewer,reviewed_at=now() where id=p_submission_id;
  insert into public.profiles(id,kyc_status) values(v_applicant,p_decision) on conflict(id) do update set kyc_status=excluded.kyc_status,updated_at=now();
  insert into public.kyc_decisions(submission_id,applicant_id,reviewer_id,old_status,new_status,decision_reason)
  values(p_submission_id,v_applicant,v_reviewer,v_status,p_decision,v_reason);
  insert into public.audit_events(actor_id,event_type,metadata) values(v_reviewer,'kyc.decision',
    jsonb_build_object('submission_id',p_submission_id,'applicant_id',v_applicant,'old_status',v_status,'outcome',p_decision));
  begin
   perform public.landshop_comm_record(public.landshop_comm_user_contact(v_applicant,'kyc_submissions',p_submission_id,null),v_applicant,
    case when p_decision='approved' then 'kyc_approved' else 'kyc_rejected' end,null,'kyc_submissions',p_submission_id,p_decision,
    jsonb_build_object('reason',case when p_decision='rejected' then left(v_reason,500) else null end),null,null);
  exception when others then null;
  end;
  if p_decision='approved' then
   perform landshop_internal.issue_referral_rewards('kyc_approved',v_applicant,'kyc:'||v_applicant::text,null);
  end if;
  return query select p_submission_id,p_decision;
end $$;
revoke all on function public.landshop_kyc_decide(uuid,text,text) from public,anon;
grant execute on function public.landshop_kyc_decide(uuid,text,text) to authenticated;

-- =====================================================================
-- 8. IN-APP NOTIFICATIONS (fed by the existing communication event stream)
-- =====================================================================
create table if not exists public.customer_notifications(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 kind text not null,
 title text not null,
 body text,
 link text,
 source_event_id uuid unique references public.landshop_comm_events(id),
 created_at timestamptz not null default now(),
 read_at timestamptz
);
create index if not exists customer_notifications_user_idx on public.customer_notifications(user_id,created_at desc);
create index if not exists customer_notifications_unread_idx on public.customer_notifications(user_id) where read_at is null;
alter table public.customer_notifications enable row level security;
revoke all on public.customer_notifications from anon,authenticated;
grant select on public.customer_notifications to authenticated;
create policy customer_notifications_own on public.customer_notifications for select to authenticated using(user_id=(select auth.uid()));
create policy landshop_active_account_required on public.customer_notifications as restrictive for all to authenticated
 using((select public.landshop_my_account_state())='active') with check((select public.landshop_my_account_state())='active');

create or replace function landshop_internal.notify_customer_from_event()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_title text; v_body text; v_link text;
begin
 if new.customer_user_id is null then return new; end if;
 select t,b,l into v_title,v_body,v_link from (values
  ('application_received','Application received','We have received your application '||coalesce(new.metadata->>'application_ref',''),'/dashboard/applications'),
  ('application_in_review','Application under review','Your application '||coalesce(new.metadata->>'application_ref','')||' is being reviewed.','/dashboard/applications'),
  ('application_info_needed','More information needed','Please update application '||coalesce(new.metadata->>'application_ref','')||'. '||coalesce(new.metadata->>'note',''),'/dashboard/applications'),
  ('application_approved','Application approved','Application '||coalesce(new.metadata->>'application_ref','')||' was approved.','/dashboard/applications'),
  ('application_declined','Application decision','Application '||coalesce(new.metadata->>'application_ref','')||' was not approved. See details.','/dashboard/applications'),
  ('kyc_approved','Identity verified','Your KYC verification was approved.','/dashboard/kyc'),
  ('kyc_rejected','Verification needs attention','Your KYC submission was not approved. '||coalesce(new.metadata->>'reason',''),'/dashboard/kyc'),
  ('referral_joined','New referral','Someone joined Landshop with your referral link.','/dashboard/referrals'),
  ('payment_confirmed','Payment recorded','A payment of NGN '||coalesce(new.metadata->>'amount','')||' was recorded on '||coalesce(new.metadata->>'investment','your investment')||'.','/dashboard/transactions'),
  ('reward_approved','Reward approved','A referral reward was approved.','/dashboard/earnings')
 ) m(e,t,b,l) where m.e=new.event_type;
 if v_title is null then return new; end if;
 insert into public.customer_notifications(user_id,kind,title,body,link,source_event_id)
 values(new.customer_user_id,new.event_type,v_title,left(v_body,600),v_link,new.id) on conflict(source_event_id) do nothing;
 return new;
end $$;
drop trigger if exists landshop_notify_customer on public.landshop_comm_events;
create trigger landshop_notify_customer after insert on public.landshop_comm_events for each row execute function landshop_internal.notify_customer_from_event();

create or replace function public.landshop_mark_notifications_read(p_ids uuid[])
returns integer language sql security definer set search_path='' as $$
 with u as (update public.customer_notifications set read_at=now() where user_id=(select auth.uid()) and read_at is null and (p_ids is null or id=any(p_ids)) returning 1)
 select count(*)::integer from u
$$;
revoke all on function public.landshop_mark_notifications_read(uuid[]) from public,anon;
grant execute on function public.landshop_mark_notifications_read(uuid[]) to authenticated;

-- =====================================================================
-- 9. AUDIT: permanent records and row-change history
-- =====================================================================
drop trigger if exists audit_events_permanent on public.audit_events;
create trigger audit_events_permanent before update or delete on public.audit_events for each row execute function landshop_internal.block_history_changes();
drop trigger if exists kyc_decisions_permanent on public.kyc_decisions;
create trigger kyc_decisions_permanent before update or delete on public.kyc_decisions for each row execute function landshop_internal.block_history_changes();
drop trigger if exists referral_reward_events_no_delete on public.referral_reward_events;
create trigger referral_reward_events_no_delete before delete on public.referral_reward_events for each row execute function landshop_internal.block_history_changes();

create or replace function landshop_internal.audit_row_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_events(actor_id,event_type,metadata)
 values((select auth.uid()),'row.'||lower(TG_OP)||'.'||TG_TABLE_NAME,
  jsonb_build_object('table',TG_TABLE_NAME,'old',case when TG_OP<>'INSERT' then to_jsonb(old) end,'new',case when TG_OP<>'DELETE' then to_jsonb(new) end));
 return coalesce(new,old);
end $$;
do $$ declare t text; begin
 foreach t in array array['investments','investment_instalments','projects','referral_reward_rules','projection_assumption_sets','landshop_role_permissions','customer_addresses'] loop
  execute format('drop trigger if exists audit_row_change on public.%I',t);
  execute format('create trigger audit_row_change after insert or update or delete on public.%I for each row execute function landshop_internal.audit_row_change()',t);
 end loop;
end $$;

-- =====================================================================
-- 10. ADMIN READ MODELS: overview, Customer 360 search and record
-- =====================================================================
create or replace function public.landshop_admin_platform_overview()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(select auth.uid());
begin
 if not public.landshop_has_permission(me,'customers.view') then raise exception 'Permission required: customers.view' using errcode='42501'; end if;
 return jsonb_build_object(
  'customers',(select count(*) from public.referral_accounts where kind<>'root' and user_id is not null),
  'new_7d',(select count(*) from auth.users u join public.referral_accounts a on a.user_id=u.id where u.created_at>now()-interval '7 days'),
  'new_30d',(select count(*) from auth.users u join public.referral_accounts a on a.user_id=u.id where u.created_at>now()-interval '30 days'),
  'email_verified',(select count(*) from auth.users u join public.referral_accounts a on a.user_id=u.id where u.email_confirmed_at is not null),
  'kyc_pending',(select count(*) from public.kyc_submissions where status in ('submitted','review')),
  'kyc_approved',(select count(*) from public.profiles p join public.referral_accounts a on a.user_id=p.id where p.kyc_status='approved'),
  'kyc_rejected',(select count(*) from public.profiles p join public.referral_accounts a on a.user_id=p.id where p.kyc_status='rejected'),
  'applications',(select jsonb_object_agg(status,n) from (select status,count(*) n from public.applications group by status) s),
  'investments_active',(select count(*) from public.investments where status='active'),
  'investments_total_kobo',(select coalesce(sum(principal_kobo),0) from public.investments where status not in ('cancelled')),
  'payments_received_kobo',(select coalesce(sum(amount_kobo),0) from public.investment_payments where reversed_at is null),
  'outstanding_kobo',(select coalesce(sum(amount_kobo-paid_kobo),0) from public.investment_instalments where status in ('due','partial')),
  'overdue_kobo',(select coalesce(sum(amount_kobo-paid_kobo),0) from public.investment_instalments where status in ('due','partial') and due_date<current_date),
  'properties_allocated',(select count(*) from public.allocation_cases where status in ('approved','allocated','completed')),
  'projects',(select count(*) from public.projects),
  'referral_links',(select count(*) from public.referral_accounts where kind='customer' and parent_number<>1),
  'referral_depth',(with recursive d(n,l) as (select number,0 from public.referral_accounts where number=1 union all select a.number,d.l+1 from public.referral_accounts a join d on a.parent_number=d.n where d.l<500) select coalesce(max(l),0) from d),
  'documents_pending',(select count(*) from public.customer_documents where status='submitted'),
  'support_open',(select count(*) from public.support_tickets where status not in ('resolved','closed')),
  'enquiries_open',(select count(*) from public.contact_enquiries where status in ('new','assigned','in_progress')),
  'rewards_pending',(select count(*) from public.referral_reward_events where status='pending'),
  'recent_registrations',(select coalesce(jsonb_agg(r order by r->>'joined_at' desc),'[]'::jsonb) from (
    select jsonb_build_object('user_id',u.id,'name',coalesce(p.full_name,'New customer'),'code',a.code,'joined_at',u.created_at,'kyc',p.kyc_status) r
    from auth.users u join public.referral_accounts a on a.user_id=u.id left join public.profiles p on p.id=u.id order by u.created_at desc limit 8) x)
 );
end $$;
revoke all on function public.landshop_admin_platform_overview() from public,anon;
grant execute on function public.landshop_admin_platform_overview() to authenticated;

create or replace function public.landshop_admin_customer_search(
 p_search text default '',p_kyc text default null,p_app_status text default null,p_invest_status text default null,
 p_state text default null,p_from date default null,p_to date default null,p_limit integer default 50,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); sens boolean; result jsonb;
begin
 if not public.landshop_has_permission(me,'customers.view') then raise exception 'Permission required: customers.view' using errcode='42501'; end if;
 if p_limit not between 1 and 500 or p_offset<0 or length(coalesce(p_search,''))>160 then raise exception 'Invalid search'; end if;
 sens:=public.landshop_has_permission(me,'customers.view_sensitive');
 with base as (
  select u.id,u.email,u.created_at,u.last_sign_in_at,u.email_confirmed_at,p.full_name,p.phone,p.kyc_status,p.photo_path,a.code,a.customer_ref,a.legacy_code,a.parent_number,
   coalesce(c.state,'active') account_state,ad.state addr_state,ad.lga addr_lga,
   (select status from public.applications ap where ap.applicant_id=u.id order by ap.created_at desc limit 1) latest_app,
   (select count(*) from public.applications ap where ap.applicant_id=u.id and ap.status<>'draft') app_count,
   (select coalesce(sum(principal_kobo),0) from public.investments i where i.customer_id=u.id and i.status<>'cancelled') invested_kobo,
   (select string_agg(distinct i.status,',') from public.investments i where i.customer_id=u.id) invest_statuses,
   (select count(*) from public.referral_accounts d where d.parent_number=a.number) direct_referrals
  from auth.users u join public.referral_accounts a on a.user_id=u.id
  left join public.profiles p on p.id=u.id left join public.landshop_account_controls c on c.user_id=u.id
  left join public.customer_addresses ad on ad.user_id=u.id and ad.is_current
  where u.deleted_at is null
   and (coalesce(p_search,'')='' or p.full_name ilike '%'||p_search||'%' or u.email ilike '%'||p_search||'%' or p.phone ilike '%'||p_search||'%'
        or a.code ilike '%'||p_search||'%' or a.customer_ref ilike '%'||p_search||'%' or coalesce(a.legacy_code,'') ilike '%'||p_search||'%')
   and (p_kyc is null or p.kyc_status=p_kyc)
   and (p_state is null or ad.state ilike p_state)
   and (p_from is null or u.created_at>=p_from) and (p_to is null or u.created_at<p_to+1)
 ), filtered as (
  select * from base where (p_app_status is null or latest_app=p_app_status)
   and (p_invest_status is null or (p_invest_status='none' and invest_statuses is null) or invest_statuses like '%'||p_invest_status||'%')
 )
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(jsonb_build_object(
   'user_id',f.id,'name',f.full_name,'email',case when sens then f.email else regexp_replace(f.email,'^(.).*(@.*)$','\1***\2') end,
   'phone',case when sens then f.phone when f.phone is null then null else '***'||right(f.phone,3) end,
   'code',f.code,'customer_ref',f.customer_ref,'legacy_code',f.legacy_code,'joined_at',f.created_at,'last_login',f.last_sign_in_at,'email_verified',f.email_confirmed_at is not null,
   'kyc',f.kyc_status,'account_state',f.account_state,'state',f.addr_state,'lga',f.addr_lga,'latest_application',f.latest_app,'applications',f.app_count,
   'invested_kobo',f.invested_kobo,'investment_status',f.invest_statuses,'direct_referrals',f.direct_referrals,'photo_path',f.photo_path) order by f.created_at desc)
   from (select * from filtered order by created_at desc limit p_limit offset p_offset) f),'[]'::jsonb)) into result;
 return result;
end $$;
revoke all on function public.landshop_admin_customer_search(text,text,text,text,text,date,date,integer,integer) from public,anon;
grant execute on function public.landshop_admin_customer_search(text,text,text,text,text,date,date,integer,integer) to authenticated;

create or replace function public.landshop_admin_customer_360(p_customer uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); sens boolean; inv boolean; a public.referral_accounts; result jsonb;
begin
 if not public.landshop_has_permission(me,'customers.view') then raise exception 'Permission required: customers.view' using errcode='42501'; end if;
 sens:=public.landshop_has_permission(me,'customers.view_sensitive');
 inv:=public.landshop_has_permission(me,'investments.view');
 select * into a from public.referral_accounts where user_id=p_customer;
 select jsonb_build_object(
  'user_id',u.id,'email',case when sens then u.email else regexp_replace(u.email,'^(.).*(@.*)$','\1***\2') end,
  'joined_at',u.created_at,'last_login',u.last_sign_in_at,'email_verified_at',u.email_confirmed_at,
  'account_state',coalesce((select state from public.landshop_account_controls where user_id=u.id),'active'),
  'profile',jsonb_build_object('full_name',p.full_name,'phone',case when sens then p.phone end,'date_of_birth',case when sens then p.date_of_birth end,
    'gender',p.gender,'nationality',p.nationality,'photo_path',p.photo_path,'kyc_status',p.kyc_status,'username',p.display_username),
  'address',case when sens then (select to_jsonb(x)-'user_id' from public.customer_addresses x where x.user_id=u.id and x.is_current) end,
  'address_history',case when sens then (select coalesce(jsonb_agg(to_jsonb(x)-'user_id' order by x.created_at desc),'[]'::jsonb) from public.customer_addresses x where x.user_id=u.id) end,
  'referral',case when a.number is null then null else jsonb_build_object('number',a.number,'code',a.code,'customer_ref',a.customer_ref,'legacy_code',a.legacy_code,'status',a.status,'issued_at',a.issued_at,
    'upline',landshop_internal.referral_member_card(a.parent_number),'direct_count',(select count(*) from public.referral_accounts d where d.parent_number=a.number),
    'history',(select coalesce(jsonb_agg(jsonb_build_object('old',ho.code,'new',hn.code,'reason',h.reason,'at',h.created_at) order by h.created_at),'[]'::jsonb)
      from public.referral_parent_history h left join public.referral_accounts ho on ho.number=h.old_parent left join public.referral_accounts hn on hn.number=h.new_parent where h.child_number=a.number)) end,
  'kyc',(select coalesce(jsonb_agg(jsonb_build_object('id',k.id,'kind',k.kind,'status',k.status,'submitted_at',k.created_at,'reviewed_at',k.reviewed_at,
     'reviewer',(select full_name from public.profiles rp where rp.id=k.reviewed_by),
     'reason',(select decision_reason from public.kyc_decisions d where d.submission_id=k.id order by decided_at desc limit 1),
     'id_type',case when sens then k.metadata->>'id_type' end,'id_number',case when sens then k.metadata->>'id_number' end,
     'documents',(select coalesce(jsonb_agg(jsonb_build_object('id',kd.id,'type',kd.document_type,'at',kd.created_at)),'[]'::jsonb) from public.kyc_documents kd where kd.submission_id=k.id)) order by k.created_at desc),'[]'::jsonb)
     from public.kyc_submissions k where k.applicant_id=u.id),
  'documents',(select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'type',d.document_type,'name',d.file_name,'status',d.status,'size',d.size_bytes,'at',d.created_at,'note',d.review_note) order by d.created_at desc),'[]'::jsonb)
     from public.customer_documents d where d.user_id=u.id),
  'applications',(select coalesce(jsonb_agg(jsonb_build_object('id',ap.id,'reference',ap.reference,'kind',ap.kind,'status',ap.status,'created_at',ap.created_at,'updated_at',ap.updated_at,
     'reviewer',(select full_name from public.profiles rp where rp.id=ap.assigned_reviewer)) order by ap.created_at desc),'[]'::jsonb) from public.applications ap where ap.applicant_id=u.id),
  'investments',case when inv then (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'reference',i.reference,'name',i.name,'category',i.category,'status',i.status,'principal_kobo',i.principal_kobo,
     'paid_kobo',(select coalesce(sum(amount_kobo),0) from public.investment_payments x where x.investment_id=i.id and x.reversed_at is null),'start_date',i.start_date) order by i.start_date desc),'[]'::jsonb)
     from public.investments i where i.customer_id=u.id) end,
  'payments',case when inv then (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'investment',i.reference,'amount_kobo',x.amount_kobo,'paid_at',x.paid_at,'method',x.method,'reference',x.reference,'reversed',x.reversed_at is not null) order by x.paid_at desc),'[]'::jsonb)
     from public.investment_payments x join public.investments i on i.id=x.investment_id where i.customer_id=u.id) end,
  'gateway_payments',case when inv then (select coalesce(jsonb_agg(jsonb_build_object('reference',g.reference,'amount_kobo',g.amount_kobo,'status',g.status,'purpose',g.purpose,'verified_at',g.verified_at) order by g.created_at desc),'[]'::jsonb) from public.landshop_payment_intents g where g.customer_id=u.id) end,
  'allocations',(select coalesce(jsonb_agg(jsonb_build_object('reference',c.reference,'status',c.status,'type',c.allocation_type,'peg',c.peg_identifier,'approved_at',c.approved_at)),'[]'::jsonb) from public.allocation_cases c where c.applicant_id=u.id),
  'rewards',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'amount_kobo',r.amount_kobo,'status',r.status,'direction',r.direction,'description',r.description,'at',r.created_at) order by r.created_at desc),'[]'::jsonb) from public.referral_reward_events r where r.user_id=u.id),
  'wallet',(select to_jsonb(w)-'user_id' from public.referral_wallets w where w.user_id=u.id),
  'support',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'number',t.ticket_number,'subject',t.subject,'status',t.status,'at',t.created_at) order by t.created_at desc),'[]'::jsonb) from public.support_tickets t where t.requester_id=u.id),
  'activity',(select coalesce(jsonb_agg(jsonb_build_object('type',e.event_type,'at',e.created_at,'actor',(select full_name from public.profiles ap2 where ap2.id=e.actor_id)) order by e.created_at desc),'[]'::jsonb)
     from (select * from public.audit_events e where e.actor_id=u.id or e.metadata->>'customer_id'=u.id::text or e.metadata->>'applicant_id'=u.id::text or e.metadata->>'user_id'=u.id::text order by e.created_at desc limit 60) e),
  'can',jsonb_build_object('sensitive',sens,'edit',public.landshop_has_permission(me,'customers.edit'),'suspend',public.landshop_has_permission(me,'customers.suspend'),
    'kyc',public.landshop_has_permission(me,'kyc.decide'),'applications',public.landshop_has_permission(me,'applications.decide'),'reassign',public.landshop_has_permission(me,'referrals.reassign'),
    'investments',public.landshop_has_permission(me,'investments.manage'),'payments',public.landshop_has_permission(me,'payments.record'),'documents',public.landshop_has_permission(me,'documents.review'))
 ) into result
 from auth.users u left join public.profiles p on p.id=u.id where u.id=p_customer;
 if result is null then raise exception 'Customer not found'; end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'admin.customer_viewed',jsonb_build_object('customer_id',p_customer,'sensitive',sens));
 return result;
end $$;
revoke all on function public.landshop_admin_customer_360(uuid) from public,anon;
grant execute on function public.landshop_admin_customer_360(uuid) to authenticated;

-- Applications queue with filters for the admin engine.
create or replace function public.landshop_admin_application_queue(p_status text default null,p_kind text default null,p_assigned uuid default null,p_search text default '',p_limit integer default 50,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(select auth.uid());
begin
 if not public.landshop_has_permission(me,'applications.view') then raise exception 'Permission required: applications.view' using errcode='42501'; end if;
 return (with f as (
  select ap.*,p.full_name,a.code from public.applications ap left join public.profiles p on p.id=ap.applicant_id left join public.referral_accounts a on a.user_id=ap.applicant_id
  where ap.status<>'draft' and (p_status is null or ap.status=p_status) and (p_kind is null or ap.kind=p_kind) and (p_assigned is null or ap.assigned_reviewer=p_assigned)
   and (coalesce(p_search,'')='' or ap.reference ilike '%'||p_search||'%' or p.full_name ilike '%'||p_search||'%' or a.code ilike '%'||p_search||'%'))
  select jsonb_build_object('total',(select count(*) from f),'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'reference',reference,'kind',kind,'status',status,'customer',full_name,'customer_id',applicant_id,'code',code,
    'created_at',created_at,'updated_at',updated_at,'reviewer',(select full_name from public.profiles r where r.id=assigned_reviewer),'reviewer_id',assigned_reviewer) order by created_at desc)
   from (select * from f order by created_at desc limit p_limit offset p_offset) x),'[]'::jsonb)));
end $$;
revoke all on function public.landshop_admin_application_queue(text,text,uuid,text,integer,integer) from public,anon;
grant execute on function public.landshop_admin_application_queue(text,text,uuid,text,integer,integer) to authenticated;

-- Export log so every export is accountable.
create or replace function public.landshop_admin_log_export(p_dataset text,p_format text,p_rows integer,p_sensitive boolean,p_filters jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid());
begin
 if not public.landshop_has_permission(me,'exports.run') then raise exception 'Permission required: exports.run' using errcode='42501'; end if;
 if p_sensitive and not public.landshop_has_permission(me,'exports.sensitive') then raise exception 'Permission required: exports.sensitive' using errcode='42501'; end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'admin.export',jsonb_build_object('dataset',p_dataset,'format',p_format,'rows',p_rows,'sensitive',p_sensitive,'filters',p_filters));
 return true;
end $$;
revoke all on function public.landshop_admin_log_export(text,text,integer,boolean,jsonb) from public,anon;
grant execute on function public.landshop_admin_log_export(text,text,integer,boolean,jsonb) to authenticated;
