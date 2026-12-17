-- Reconciled 2026-12-17 from live supabase_migrations.schema_migrations (applied live, file was missing from repo).
-- Content copied verbatim from the live record. Do not edit; live already ran it.

create or replace function public.landshop_staff_onboard(p_username text,p_age integer,p_gender text,p_requested_role text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_org uuid; v_state text; v_role text;
begin
 if v_user is null or not exists(select 1 from auth.users where id=v_user and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<now()))
 then raise exception 'Verified email required'; end if;
 if p_username !~ '^[a-zA-Z][a-zA-Z0-9_.]{2,29}$' or p_age not between 18 and 120
 or p_gender not in ('female','male','non_binary','prefer_not_to_say')
 or p_requested_role not in ('owner','ceo','founder','admin','executive','operations','head_finance','hr_officer','technology_officer','technology_consultant','social_media_manager','customer_service_manager','department_manager','sales','legal','marketing','staff','youth_corps','intern')
 then raise exception 'Invalid registration fields'; end if;
 select id into v_org from public.organizations where kind='landshop';
 if v_org is null then raise exception 'Landshop organization not configured'; end if;
 select status into v_state from public.organization_members where organization_id=v_org and user_id=v_user for update;
 if v_state in ('suspended','revoked') then raise exception 'Account suspended or revoked; contact HR'; end if;
 insert into public.landshop_staff_profiles(user_id,organization_id,username,age_at_registration,gender,requested_role,employment_state,joined_at)
 values(v_user,v_org,lower(p_username),p_age,p_gender,p_requested_role,'active',now())
 on conflict(user_id) do update set
 employment_state=case when public.landshop_staff_profiles.employment_state='pending' then 'active' else public.landshop_staff_profiles.employment_state end,
 joined_at=coalesce(public.landshop_staff_profiles.joined_at,now()),
 updated_at=now();
 if exists(select 1 from public.landshop_staff_profiles where user_id=v_user and employment_state in ('suspended','ended'))
 then raise exception 'Account not eligible for automatic activation'; end if;
 -- A requested role is never used as authorization. Existing approved roles are preserved.
 if v_state is null then
  insert into public.organization_members(organization_id,user_id,role,status)
  values(v_org,v_user,'staff','active');
 elsif v_state='invited' then
  update public.organization_members set status='active'
  where organization_id=v_org and user_id=v_user and role='staff';
 end if;
 insert into public.audit_events(actor_id,event_type,metadata)
 values(v_user,'staff.basic_access_activated',jsonb_build_object('requested_role',p_requested_role,'effective_access','staff','verified_email',true));
 return true;
end $$;
revoke all on function public.landshop_staff_onboard(text,integer,text,text) from public,anon;
grant execute on function public.landshop_staff_onboard(text,integer,text,text) to authenticated;

create or replace function public.landshop_staff_can_work(p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.landshop_is_staff(p_user)
 and exists(select 1 from public.landshop_staff_profiles p where p.user_id=p_user and p.employment_state='active')
 and exists(select 1 from auth.users u where u.id=p_user and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<now()))
 and exists(select 1 from public.organization_members m where m.user_id=p_user and m.status='active' and (m.role in ('staff','intern','youth_corps') or exists(select 1 from public.landshop_staff_profiles p where p.user_id=p_user and p.kyc_state='approved')))
$$;

create table if not exists public.landshop_staff_submissions(
 id uuid primary key default gen_random_uuid(),
 staff_id uuid not null references auth.users(id),
 organization_id uuid not null references public.organizations(id),
 recipient_role text not null check(recipient_role in ('hr','hr_officer','department_manager','operations','admin','owner','ceo','head_finance','customer_service_manager','social_media_manager')),
 period text not null check(period in ('daily','monthly')),
 report_date date not null,
 title text not null check(length(title) between 5 and 180),
 details text not null check(length(details) between 15 and 6000),
 status text not null default 'submitted' check(status in ('submitted','reviewed','returned')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id)
);
create index if not exists ls_staff_submissions_owner_period_idx on public.landshop_staff_submissions(staff_id,period,report_date desc);
create index if not exists ls_staff_submissions_recipient_idx on public.landshop_staff_submissions(recipient_role,created_at desc);
alter table public.landshop_staff_submissions enable row level security;
revoke all on public.landshop_staff_submissions from anon,authenticated;
grant select on public.landshop_staff_submissions to authenticated;
create policy ls_submission_self_read on public.landshop_staff_submissions for select to authenticated using(staff_id=(select auth.uid()));
create policy ls_submission_management_read on public.landshop_staff_submissions for select to authenticated using(public.landshop_is_management((select auth.uid())));
create policy ls_submission_recipient_read on public.landshop_staff_submissions for select to authenticated using (
 exists(select 1 from public.organization_members m where m.user_id=(select auth.uid()) and m.organization_id=landshop_staff_submissions.organization_id and m.status='active' and m.role=landshop_staff_submissions.recipient_role)
 and public.landshop_staff_can_work((select auth.uid()))
);
create or replace function public.landshop_staff_submit_report(p_recipient_role text,p_period text,p_title text,p_details text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid();v_org uuid;v_id uuid;
begin
 if v_user is null or not public.landshop_staff_can_work(v_user) then raise exception 'Verified active staff required';end if;
 if p_recipient_role not in ('hr','hr_officer','department_manager','operations','admin','owner','ceo','head_finance','customer_service_manager','social_media_manager')
 or p_period not in ('daily','monthly') or length(btrim(coalesce(p_title,''))) not between 5 and 180
 or length(btrim(coalesce(p_details,''))) not between 15 and 6000
 then raise exception 'Valid recipient, reporting period, title and details required';end if;
 select m.organization_id into v_org from public.organization_members m join public.organizations o on o.id=m.organization_id
 where m.user_id=v_user and m.status='active' and o.kind='landshop' limit 1;
 if v_org is null then raise exception 'Landshop membership required';end if;
 insert into public.landshop_staff_submissions(staff_id,organization_id,recipient_role,period,report_date,title,details)
 values(v_user,v_org,p_recipient_role,p_period,(now() at time zone 'Africa/Lagos')::date,btrim(p_title),btrim(p_details)) returning id into v_id;
 insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'staff.report_routed',jsonb_build_object('report_id',v_id,'recipient_role',p_recipient_role,'period',p_period));
 return v_id;
end $$;
revoke all on function public.landshop_staff_submit_report(text,text,text,text) from public,anon;
grant execute on function public.landshop_staff_submit_report(text,text,text,text) to authenticated;
