-- Customer corrections (owner request 17 Dec 2026, 07:39).
-- Customers sometimes make mistakes when they register (for example a misspelt name). Instead of
-- deleting the registration, the command centre can reopen it for the customer: the customer gets
-- an email and a dashboard notice, corrects the details themselves, and the change is audited.
--   * profile corrections: unlock name and date of birth (locked once KYC is approved)
--   * application corrections: send the application back to the customer as an editable draft
-- Admins can also resend the request, cancel it, or correct details directly (existing
-- landshop_admin_update_customer). Removing a customer stays reversible (archive via
-- landshop_command_account_state); nothing here hard-deletes customer data.
-- Not destructive: adds one table and new functions, and replaces landshop_update_my_profile and
-- landshop_internal.notify_customer_from_event with supersets of their earlier behaviour.

create table if not exists public.landshop_correction_requests(
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references auth.users(id) on delete restrict,
 scope text not null check(scope in ('profile','application')),
 application_id uuid references public.applications(id) on delete restrict,
 fields text[] not null default '{}',
 message text not null check(length(btrim(message)) between 10 and 1000),
 status text not null default 'open' check(status in ('open','completed','cancelled')),
 expires_at timestamptz not null,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 completed_at timestamptz,
 cancelled_by uuid references auth.users(id),
 cancel_reason text check(cancel_reason is null or length(cancel_reason)<=500),
 previous_status text,
 check((scope='application')=(application_id is not null)),
 check(cardinality(fields)<=20)
);
create index if not exists correction_requests_customer_idx on public.landshop_correction_requests(customer_id,created_at desc);
create unique index if not exists correction_requests_one_open on public.landshop_correction_requests(customer_id,scope,coalesce(application_id,'00000000-0000-0000-0000-000000000000'::uuid)) where status='open';
alter table public.landshop_correction_requests enable row level security;
revoke all on public.landshop_correction_requests from anon,authenticated;
grant select on public.landshop_correction_requests to authenticated;
create policy correction_requests_own on public.landshop_correction_requests for select to authenticated using(customer_id=(select auth.uid()));
create policy correction_requests_staff on public.landshop_correction_requests for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'customers.view')));

-- One row per email sent (first send and every resend), so each gets its own message event.
create table if not exists public.landshop_correction_sends(
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.landshop_correction_requests(id) on delete restrict,
 sent_by uuid not null references auth.users(id),
 sent_at timestamptz not null default now()
);
create index if not exists correction_sends_request_idx on public.landshop_correction_sends(request_id,sent_at desc);
alter table public.landshop_correction_sends enable row level security;
revoke all on public.landshop_correction_sends from anon,authenticated;
grant select on public.landshop_correction_sends to authenticated;
create policy correction_sends_staff on public.landshop_correction_sends for select to authenticated
 using((select public.landshop_has_permission((select auth.uid()),'customers.view')));

create or replace function landshop_internal.correction_path(r public.landshop_correction_requests)
returns text language sql stable set search_path='' as $$
 select case when r.scope='profile' then '/dashboard#account' else '/dashboard#applications' end
$$;
revoke all on function landshop_internal.correction_path(public.landshop_correction_requests) from public,anon,authenticated;

-- Records the email + dashboard notice for a request. A messaging problem never blocks the request.
create or replace function landshop_internal.correction_send(p_request uuid,p_by uuid)
returns void language plpgsql security definer set search_path='' as $$
declare r public.landshop_correction_requests; v_send uuid; v_contact uuid; v_ref text;
begin
 select * into r from public.landshop_correction_requests where id=p_request;
 insert into public.landshop_correction_sends(request_id,sent_by) values(r.id,p_by) returning id into v_send;
 begin
  select reference into v_ref from public.applications where id=r.application_id;
  v_contact:=public.landshop_comm_user_contact(r.customer_id,'customer_correction',r.id,null);
  perform public.landshop_comm_record(v_contact,r.customer_id,'correction_requested',null,'landshop_correction_sends',v_send,'correction',
   jsonb_build_object('full_name',coalesce((select full_name from public.profiles where id=r.customer_id),''),
    'scope',r.scope,'application_ref',coalesce(v_ref,''),'message',left(r.message,1000),
    'fields',array_to_string(r.fields,', '),'path',landshop_internal.correction_path(r),
    'correction_url','https://app.landshopnigeria.com'||landshop_internal.correction_path(r),
    'expires',to_char(r.expires_at at time zone 'Africa/Lagos','DD Mon YYYY')),null,null);
 exception when others then null;
 end;
end $$;
revoke all on function landshop_internal.correction_send(uuid,uuid) from public,anon,authenticated;

-- Admin: reopen a registration (profile) or an application for the customer to correct.
create or replace function public.landshop_admin_request_correction(p_customer uuid,p_scope text,p_application uuid,p_fields text[],p_message text,p_days integer default 14)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); v_id uuid; v_app public.applications;
begin
 if not public.landshop_has_permission(me,'customers.edit') then raise exception 'Permission required: customers.edit' using errcode='42501'; end if;
 if p_scope not in ('profile','application') then raise exception 'Choose what to reopen'; end if;
 if length(btrim(coalesce(p_message,''))) not between 10 and 1000 then raise exception 'Tell the customer what to correct (at least 10 characters)'; end if;
 if coalesce(p_days,0) not between 1 and 60 then raise exception 'Choose between 1 and 60 days'; end if;
 if not exists(select 1 from auth.users where id=p_customer and deleted_at is null) then raise exception 'Customer not found'; end if;
 if exists(select 1 from public.landshop_account_controls where user_id=p_customer and state<>'active') then raise exception 'Restore the customer''s account before asking for corrections'; end if;
 if p_scope='application' then
  if not public.landshop_has_permission(me,'applications.decide') then raise exception 'Permission required: applications.decide' using errcode='42501'; end if;
  select * into v_app from public.applications where id=p_application and applicant_id=p_customer for update;
  if v_app.id is null then raise exception 'Application not found for this customer'; end if;
  if v_app.status in ('draft','cancelled','withdrawn','completed') then raise exception 'This application cannot be reopened (status: %)',v_app.status; end if;
 end if;
 update public.landshop_correction_requests set status='cancelled',cancelled_by=me,cancel_reason='Replaced by a new request'
  where customer_id=p_customer and scope=p_scope and status='open' and application_id is not distinct from (case when p_scope='application' then p_application end);
 insert into public.landshop_correction_requests(customer_id,scope,application_id,fields,message,expires_at,created_by,previous_status)
 values(p_customer,p_scope,case when p_scope='application' then p_application end,
  coalesce((select array_agg(distinct left(btrim(f),60)) from unnest(coalesce(p_fields,'{}')) f where btrim(f)<>''),'{}'),
  btrim(p_message),now()+make_interval(days=>p_days),me,v_app.status)
 returning id into v_id;
 if p_scope='application' then
  -- The customer's own draft rules then let them edit and resubmit it in the portal form.
  perform set_config('landshop.status_reason','Reopened for customer correction: '||left(btrim(p_message),400),true);
  update public.applications set status='draft',answers=answers||jsonb_build_object('correction_request',v_id) where id=p_application;
  perform set_config('landshop.status_reason','',true);
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'admin.correction_requested',
  jsonb_build_object('customer_id',p_customer,'request_id',v_id,'scope',p_scope,'application_id',p_application,'fields',p_fields));
 perform landshop_internal.correction_send(v_id,me);
 return v_id;
end $$;
revoke all on function public.landshop_admin_request_correction(uuid,text,uuid,text[],text,integer) from public,anon;
grant execute on function public.landshop_admin_request_correction(uuid,text,uuid,text[],text,integer) to authenticated;

create or replace function public.landshop_admin_resend_correction(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); r public.landshop_correction_requests;
begin
 if not public.landshop_has_permission(me,'customers.edit') then raise exception 'Permission required: customers.edit' using errcode='42501'; end if;
 select * into r from public.landshop_correction_requests where id=p_id for update;
 if r.id is null or r.status<>'open' then raise exception 'Only an open request can be resent'; end if;
 if exists(select 1 from public.landshop_correction_sends where request_id=p_id and sent_at>now()-interval '10 minutes') then raise exception 'It was sent less than 10 minutes ago. Please wait before resending.'; end if;
 if r.expires_at<now()+interval '3 days' then update public.landshop_correction_requests set expires_at=now()+interval '7 days' where id=p_id; end if;
 perform landshop_internal.correction_send(p_id,me);
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'admin.correction_resent',jsonb_build_object('customer_id',r.customer_id,'request_id',p_id));
 return true;
end $$;
revoke all on function public.landshop_admin_resend_correction(uuid) from public,anon;
grant execute on function public.landshop_admin_resend_correction(uuid) to authenticated;

-- Cancelling an application correction puts the application back where it was, if untouched.
create or replace function public.landshop_admin_cancel_correction(p_id uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=(select auth.uid()); r public.landshop_correction_requests;
begin
 if not public.landshop_has_permission(me,'customers.edit') then raise exception 'Permission required: customers.edit' using errcode='42501'; end if;
 select * into r from public.landshop_correction_requests where id=p_id for update;
 if r.id is null or r.status<>'open' then raise exception 'Only an open request can be cancelled'; end if;
 update public.landshop_correction_requests set status='cancelled',cancelled_by=me,cancel_reason=left(nullif(btrim(coalesce(p_reason,'')),''),500) where id=p_id;
 if r.scope='application' and r.previous_status is not null then
  perform set_config('landshop.status_reason','Correction request cancelled',true);
  update public.applications set status=r.previous_status,answers=answers-'correction_request' where id=r.application_id and status='draft';
  perform set_config('landshop.status_reason','',true);
 end if;
 insert into public.audit_events(actor_id,event_type,metadata) values(me,'admin.correction_cancelled',jsonb_build_object('customer_id',r.customer_id,'request_id',p_id,'reason',p_reason));
 return true;
end $$;
revoke all on function public.landshop_admin_cancel_correction(uuid,text) from public,anon;
grant execute on function public.landshop_admin_cancel_correction(uuid,text) to authenticated;

create or replace function public.landshop_admin_customer_corrections(p_customer uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.landshop_has_permission((select auth.uid()),'customers.view') then raise exception 'Permission required: customers.view' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'scope',r.scope,'application_id',r.application_id,
   'application_ref',(select reference from public.applications a where a.id=r.application_id),'fields',r.fields,'message',r.message,
   'status',case when r.status='open' and r.expires_at<now() then 'expired' else r.status end,'expires_at',r.expires_at,'created_at',r.created_at,
   'completed_at',r.completed_at,'cancel_reason',r.cancel_reason,'by',(select full_name from public.profiles p where p.id=r.created_by),
   'sends',(select count(*) from public.landshop_correction_sends s where s.request_id=r.id),
   'last_sent',(select max(sent_at) from public.landshop_correction_sends s where s.request_id=r.id)) order by r.created_at desc),'[]'::jsonb)
  from public.landshop_correction_requests r where r.customer_id=p_customer);
end $$;
revoke all on function public.landshop_admin_customer_corrections(uuid) from public,anon;
grant execute on function public.landshop_admin_customer_corrections(uuid) to authenticated;

-- Customer: open requests addressed to me.
create or replace function public.landshop_my_corrections()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'scope',r.scope,'application_id',r.application_id,
  'application_ref',(select reference from public.applications a where a.id=r.application_id),
  'application_kind',(select kind from public.applications a where a.id=r.application_id),
  'fields',r.fields,'message',r.message,'expires_at',r.expires_at) order by r.created_at desc),'[]'::jsonb)
 from public.landshop_correction_requests r where r.customer_id=(select auth.uid()) and r.status='open' and r.expires_at>now()
$$;
revoke all on function public.landshop_my_corrections() from public,anon;
grant execute on function public.landshop_my_corrections() to authenticated;

-- Submitting a reopened application completes its correction request.
create or replace function landshop_internal.complete_application_correction()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status='draft' and new.status='submitted' then
  update public.landshop_correction_requests set status='completed',completed_at=now()
   where application_id=new.id and status='open';
  if found then
   insert into public.audit_events(actor_id,event_type,metadata) values(new.applicant_id,'customer.correction_completed',
    jsonb_build_object('customer_id',new.applicant_id,'application_id',new.id,'scope','application'));
  end if;
 end if;
 return new;
end $$;
revoke all on function landshop_internal.complete_application_correction() from public,anon,authenticated;
drop trigger if exists complete_application_correction on public.applications;
create trigger complete_application_correction after update of status on public.applications for each row execute function landshop_internal.complete_application_correction();

-- Profile update: name and date of birth lock once identity (KYC) is approved, unless the
-- command centre has opened a profile correction. Everything else behaves as before.
create or replace function public.landshop_update_my_profile(
 p_full_name text,p_phone text,p_date_of_birth date,p_gender text,p_nationality text,
 p_country text,p_state text,p_lga text,p_town text,p_village text,p_street text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid()); v_old jsonb; v_req uuid; v_locked boolean;
begin
 if v_user is null or public.landshop_my_account_state()<>'active' then raise exception 'Active account required'; end if;
 if length(btrim(coalesce(p_full_name,''))) not between 2 and 160 then raise exception 'Enter your full name'; end if;
 if p_phone is not null and btrim(p_phone)<>'' and btrim(p_phone) !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Enter a valid phone number'; end if;
 select to_jsonb(p) into v_old from public.profiles p where id=v_user;
 select id into v_req from public.landshop_correction_requests where customer_id=v_user and scope='profile' and status='open' and expires_at>now() limit 1;
 v_locked:=coalesce(v_old->>'kyc_status','')='approved' and v_req is null;
 if v_locked and (btrim(p_full_name) is distinct from btrim(coalesce(v_old->>'full_name','')) or p_date_of_birth is distinct from (v_old->>'date_of_birth')::date) then
  raise exception 'Your name and date of birth are locked after identity verification. Contact Landshop support to correct them.';
 end if;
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
 insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'customer.profile_updated',jsonb_build_object('before',v_old,'correction_request',v_req));
 if v_req is not null then
  update public.landshop_correction_requests set status='completed',completed_at=now() where id=v_req;
  insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'customer.correction_completed',jsonb_build_object('customer_id',v_user,'request_id',v_req,'scope','profile'));
 end if;
 return true;
end $$;
revoke all on function public.landshop_update_my_profile(text,text,date,text,text,text,text,text,text,text,text) from public,anon;
grant execute on function public.landshop_update_my_profile(text,text,date,text,text,text,text,text,text,text,text) to authenticated;

-- Dashboard notice for correction requests (same as before plus one row).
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
  ('reward_approved','Reward approved','A referral reward was approved.','/dashboard/earnings'),
  ('correction_requested','Please check and correct your details',coalesce(new.metadata->>'message',''),coalesce(new.metadata->>'path','/dashboard#account'))
 ) m(e,t,b,l) where m.e=new.event_type;
 if v_title is null then return new; end if;
 -- A resend creates a new notice; earlier unread notices for the same request stay.
 insert into public.customer_notifications(user_id,kind,title,body,link,source_event_id)
 values(new.customer_user_id,new.event_type,v_title,left(v_body,600),v_link,new.id) on conflict(source_event_id) do nothing;
 return new;
end $$;

