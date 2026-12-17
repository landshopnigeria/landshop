-- Owner request (16 Dec 2026): automate every customer message that should be
-- automated, using the existing Landshop email templates.
--
-- Additive only. Nothing here sends a message by itself:
--  * business events are recorded in landshop_comm_events (as before),
--  * matching rules queue rows in landshop_comm_outbox ONLY while the email
--    channel is switched on in landshop_comm_channels (left OFF here; the owner
--    turns it on from Admin > Automatic messages),
--  * the GitHub dispatcher sends ONLY when the production variables
--    LANDSHOP_COMM_LIVE_ENABLED / LANDSHOP_COMM_EMAIL_LIVE are true.
--
-- New automated journeys:
--  account_created            -> A01 welcome (new customer account)
--  application_received       -> per product (C01, B01, I01, T01) when an application is SUBMITTED
--  application_in_review      -> C20
--  application_info_needed    -> C12
--  application_approved       -> C02
--  application_declined       -> C13
--  inspection_confirmed       -> C03
--  payment_verified           -> C21
--  referral_joined            -> R01 (to the referrer)
--  referral_reward_approved   -> R02
--  referral_reward_paid       -> R03
--  contact_submitted          -> T00 (existing rule, email now enabled)
--  inspection_requested       -> T01 (existing rule, email now enabled)

-- 1. Contact record for a signed-in customer (email from Supabase Auth).
create or replace function public.landshop_comm_user_contact(p_user uuid,p_source text,p_ref uuid,p_product text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_email text; v_name text; v_phone text; v_id uuid;
begin
 if p_user is null then return null; end if;
 select lower(nullif(btrim(u.email),'')) into v_email from auth.users u where u.id=p_user;
 if v_email is null or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then return null; end if;
 select nullif(btrim(p.full_name),''),nullif(btrim(p.phone),'') into v_name,v_phone from public.profiles p where p.id=p_user;
 insert into public.landshop_comm_contacts(email,full_name,phone,product_interest,source,source_ref)
 values(v_email,v_name,v_phone,p_product,p_source,p_ref)
 on conflict(email) do update set
  full_name=coalesce(nullif(public.landshop_comm_contacts.full_name,''),excluded.full_name),
  phone=coalesce(nullif(public.landshop_comm_contacts.phone,''),excluded.phone),
  product_interest=coalesce(excluded.product_interest,public.landshop_comm_contacts.product_interest),
  updated_at=now()
 returning id into v_id;
 return v_id;
end;$$;
revoke all on function public.landshop_comm_user_contact(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.landshop_comm_user_contact(uuid,text,uuid,text) to service_role;

-- 2. Record one automated event (idempotent per source + event type).
create or replace function public.landshop_comm_record(p_contact uuid,p_user uuid,p_event text,p_product text,
 p_source text,p_source_id uuid,p_stage text,p_meta jsonb,p_task text default null,p_role text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_event uuid;
begin
 insert into public.landshop_comm_events(contact_id,customer_user_id,event_type,product,source_type,source_id,stage,metadata)
 values(p_contact,p_user,p_event,p_product,p_source,p_source_id,p_stage,coalesce(p_meta,'{}'::jsonb))
 on conflict(source_type,source_id,event_type) do nothing
 returning id into v_event;
 if v_event is not null and p_task is not null then
  insert into public.landshop_comm_tasks(event_id,task_type,assigned_role)
  values(v_event,p_task,p_role) on conflict(event_id,task_type) do nothing;
 end if;
 return v_event;
end;$$;
revoke all on function public.landshop_comm_record(uuid,uuid,text,text,text,uuid,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.landshop_comm_record(uuid,uuid,text,text,text,uuid,text,jsonb,text,text) to service_role;

create or replace function public.landshop_comm_plan_label(p_kind text)
returns text language sql immutable set search_path='' as $$
 select case p_kind
  when 'develop_land' then 'Develop Land' when 'develop_house' then 'Develop House'
  when 'beta_mortgage' then 'Beta Mortgage' when 'mortgage_xtra' then 'Mortgage Xtra'
  when 'inspection' then 'Property Inspection' when 'incubate' then 'Incubate'
  when 'thrift' then 'Thrift' else 'Landshop' end $$;

-- 3. Applications: message on submission and on every review decision.
create or replace function public.landshop_comm_on_application()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_contact uuid; v_event text; v_meta jsonb; v_task text; v_role text;
begin
 if TG_OP='UPDATE' and NEW.status is not distinct from OLD.status then return NEW; end if;
 v_event:=case NEW.status
  when 'submitted' then 'application_received'
  when 'review' then 'application_in_review'
  when 'approved' then 'application_approved'
  when 'rejected' then 'application_declined'
  else null end;
 if v_event is null then return NEW; end if;
 if v_event='application_received' then v_task:='application_review';v_role:='sales'; end if;
 v_contact:=public.landshop_comm_user_contact(NEW.applicant_id,'applications',NEW.id,NEW.kind);
 v_meta:=jsonb_build_object(
  'plan',public.landshop_comm_plan_label(NEW.kind),
  'application_ref','LS-'||upper(left(NEW.id::text,8)),
  'property',left(coalesce(nullif(btrim(NEW.answers->>'property_choice'),''),nullif(btrim(NEW.answers->>'estate_name'),''),
     nullif(btrim(NEW.answers->>'property_location'),''),'your chosen Landshop property'),160));
 perform public.landshop_comm_record(v_contact,NEW.applicant_id,v_event,NEW.kind,'applications',NEW.id,NEW.status,v_meta,v_task,v_role);
 return NEW;
end;$$;
revoke all on function public.landshop_comm_on_application() from public,anon,authenticated;

-- The old capture trigger fired on every draft insert; drafts now save on each
-- step, so the "received" message waits for the real submission instead.
drop trigger if exists landshop_comm_capture_application on public.applications;
drop trigger if exists landshop_comm_application_messages on public.applications;
create trigger landshop_comm_application_messages after insert or update of status on public.applications
 for each row execute function public.landshop_comm_on_application();

-- 4. New customer account -> welcome.
create or replace function public.landshop_comm_on_profile()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_contact uuid;
begin
 v_contact:=public.landshop_comm_user_contact(NEW.id,'profiles',NEW.id,null);
 perform public.landshop_comm_record(v_contact,NEW.id,'account_created',null,'profiles',NEW.id,'active','{}'::jsonb);
 return NEW;
end;$$;
revoke all on function public.landshop_comm_on_profile() from public,anon,authenticated;
drop trigger if exists landshop_comm_account_messages on public.profiles;
create trigger landshop_comm_account_messages after insert on public.profiles
 for each row execute function public.landshop_comm_on_profile();

-- 5. Inspection confirmed and payment verified: event details for the templates.
-- Outbox rows are created when the event row is inserted, so inspection details
-- must exist before that: fill the metadata in a BEFORE INSERT trigger on events.
create or replace function public.landshop_comm_event_details()
returns trigger language plpgsql security definer set search_path='' as $$
declare r record; v_title text;
begin
 if NEW.metadata is not null and NEW.metadata<>'{}'::jsonb then return NEW; end if;
 if NEW.event_type='inspection_confirmed' and NEW.source_type='property_inspection_requests' then
  select i.preferred_date,i.preferred_time,i.property_id into r from public.property_inspection_requests i where i.id=NEW.source_id;
  select title into v_title from public.properties where id=r.property_id;
  NEW.metadata:=jsonb_build_object(
   'property',left(coalesce(v_title,'your selected Landshop property'),160),
   'inspection_date',coalesce(to_char(r.preferred_date::date,'FMDay, DD FMMonth YYYY'),'the agreed date'),
   'inspection_time',coalesce(nullif(btrim(r.preferred_time::text),''),'the agreed time'));
 elsif NEW.event_type='payment_verified' and NEW.source_type='landshop_payment_intents' then
  select p.amount_kobo,p.reference,p.currency into r from public.landshop_payment_intents p where p.id=NEW.source_id;
  NEW.metadata:=jsonb_build_object(
   'payment_amount',case when coalesce(r.currency,'NGN')='NGN' then '₦' else r.currency||' ' end||to_char(coalesce(r.amount_kobo,0)/100.0,'FM999,999,999,990.00'),
   'payment_ref',coalesce(r.reference,'LS-'||upper(left(NEW.source_id::text,8))));
 end if;
 return NEW;
end;$$;
revoke all on function public.landshop_comm_event_details() from public,anon,authenticated;
drop trigger if exists landshop_comm_event_details on public.landshop_comm_events;
create trigger landshop_comm_event_details before insert on public.landshop_comm_events
 for each row execute function public.landshop_comm_event_details();

-- 6. Referral programme.
create or replace function public.landshop_comm_on_referral()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_contact uuid; v_name text;
begin
 select split_part(coalesce(nullif(btrim(full_name),''),'A new member'),' ',1) into v_name from public.profiles where id=NEW.referee_id;
 v_contact:=public.landshop_comm_user_contact(NEW.referrer_id,'referral_edges',NEW.referee_id,null);
 perform public.landshop_comm_record(v_contact,NEW.referrer_id,'referral_joined',null,'referral_edges',NEW.referee_id,'joined',
  jsonb_build_object('referee_name',left(coalesce(v_name,'A new member'),60)));
 return NEW;
end;$$;
revoke all on function public.landshop_comm_on_referral() from public,anon,authenticated;
drop trigger if exists landshop_comm_referral_messages on public.referral_edges;
create trigger landshop_comm_referral_messages after insert on public.referral_edges
 for each row execute function public.landshop_comm_on_referral();

create or replace function public.landshop_comm_on_reward()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_contact uuid; v_event text;
begin
 if NEW.direction<>'credit' then return NEW; end if;
 if TG_OP='UPDATE' and NEW.status is not distinct from OLD.status then return NEW; end if;
 v_event:=case NEW.status when 'approved' then 'referral_reward_approved' when 'paid' then 'referral_reward_paid' else null end;
 if v_event is null then return NEW; end if;
 v_contact:=public.landshop_comm_user_contact(NEW.user_id,'referral_reward_events',NEW.id,null);
 perform public.landshop_comm_record(v_contact,NEW.user_id,v_event,null,'referral_reward_events',NEW.id,NEW.status,
  jsonb_build_object('reward_amount','₦'||to_char(NEW.amount_kobo/100.0,'FM999,999,999,990.00')));
 return NEW;
end;$$;
revoke all on function public.landshop_comm_on_reward() from public,anon,authenticated;
drop trigger if exists landshop_comm_reward_messages on public.referral_reward_events;
create trigger landshop_comm_reward_messages after insert or update of status on public.referral_reward_events
 for each row execute function public.landshop_comm_on_reward();

-- 7. Management decision on an application (admin dashboard buttons).
create or replace function public.landshop_admin_application_decision(p_id uuid,p_decision text,p_note text default null)
returns text language plpgsql security definer set search_path='' as $$
declare v_app public.applications; v_status text; v_contact uuid;
begin
 if not public.landshop_is_management((select auth.uid())) then raise exception 'Management access required' using errcode='42501'; end if;
 if p_decision not in ('review','info_needed','approved','rejected') then raise exception 'Unknown decision' using errcode='22023'; end if;
 select * into v_app from public.applications where id=p_id for update;
 if not found then raise exception 'Application not found' using errcode='P0002'; end if;
 if v_app.status in ('draft','withdrawn') then raise exception 'Only submitted applications can be decided' using errcode='22023'; end if;
 v_status:=case p_decision when 'info_needed' then 'review' else p_decision end;
 if v_app.status is distinct from v_status then
  update public.applications set status=v_status where id=p_id;
 end if;
 if p_decision='info_needed' then
  v_contact:=public.landshop_comm_user_contact(v_app.applicant_id,'applications',v_app.id,v_app.kind);
  perform public.landshop_comm_record(v_contact,v_app.applicant_id,'application_info_needed',v_app.kind,'applications',v_app.id,'review',
   jsonb_build_object('plan',public.landshop_comm_plan_label(v_app.kind),'application_ref','LS-'||upper(left(v_app.id::text,8))));
 end if;
 insert into public.audit_events(actor_id,event_type,metadata)
 values((select auth.uid()),'application_decision',jsonb_build_object('application_id',p_id,'decision',p_decision,'from',v_app.status,'note',left(coalesce(p_note,''),500)));
 return v_status;
end;$$;
revoke all on function public.landshop_admin_application_decision(uuid,text,text) from public,anon;
grant execute on function public.landshop_admin_application_decision(uuid,text,text) to authenticated;

-- Management can see who customers are (name, email, sign-up) for the CRM list.
create or replace function public.landshop_admin_customers(p_search text default null,p_limit integer default 200)
returns table(id uuid,full_name text,email text,phone text,username text,kyc_status text,created_at timestamptz,
 last_sign_in_at timestamptz,applications bigint,submitted bigint,referrals bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.landshop_is_management((select auth.uid())) then raise exception 'Management access required' using errcode='42501'; end if;
 return query
 select p.id,p.full_name,u.email::text,p.phone,p.display_username,p.kyc_status,p.created_at,u.last_sign_in_at,
  (select count(*) from public.applications a where a.applicant_id=p.id),
  (select count(*) from public.applications a where a.applicant_id=p.id and a.status<>'draft'),
  (select count(*) from public.referral_edges r where r.referrer_id=p.id)
 from public.profiles p left join auth.users u on u.id=p.id
 where p_search is null or p_search='' or p.full_name ilike '%'||p_search||'%' or u.email ilike '%'||p_search||'%' or p.phone ilike '%'||p_search||'%'
 order by p.created_at desc
 limit least(greatest(coalesce(p_limit,200),1),1000);
end;$$;
revoke all on function public.landshop_admin_customers(text,integer) from public,anon;
grant execute on function public.landshop_admin_customers(text,integer) to authenticated;

-- 8. Templates: approve the owner's existing ones in use, add the missing journeys.
update public.landshop_comm_templates set state='approved',change_note='Approved for automatic sending (owner request 16 Dec 2026)',edited_at=now()
 where id in ('C01','C02','C03','C12','C13','B01','I01') and state='draft';

insert into public.landshop_comm_templates(id,subject,headline,body,sms,state,change_note,edited_at) values
('A01','Welcome to Landshop, {{first_name}}','Welcome to Landshop.',
 'Your Landshop account is ready. From your secure dashboard you can follow your applications, see your investment, update your details and share your referral link.'||chr(10)||chr(10)||'If you did not create this account, please reply to this email or contact care@landshopnigeria.com.',
 'Welcome to Landshop, {{first_name}}. Your account is ready at portal.landshopnigeria.com','approved','Automatic welcome for new accounts (16 Dec 2026)',now()),
('C20','Your Landshop application {{application_ref}} is under review','Your application is being reviewed.',
 'Our team has started reviewing your {{plan}} application {{application_ref}}.'||chr(10)||chr(10)||'We will contact you if anything else is needed. You can follow the progress in your secure account at any time.',
 'Landshop: your {{plan}} application {{application_ref}} is under review.','approved','Automatic status update (16 Dec 2026)',now()),
('C21','Payment received: {{payment_amount}}','Payment received. Thank you.',
 'We have verified your payment of {{payment_amount}} (reference {{payment_ref}}).'||chr(10)||chr(10)||'Your receipt and updated balance are available in your secure account.',
 'Landshop: payment of {{payment_amount}} received. Ref {{payment_ref}}.','approved','Automatic payment confirmation (16 Dec 2026)',now()),
('R01','{{referee_name}} joined Landshop with your link','Your referral has joined.',
 '{{referee_name}} has created a Landshop account using your referral link.'||chr(10)||chr(10)||'You will see any reward in the Referral and Earnings sections of your dashboard once their purchase is confirmed.',
 'Landshop: {{referee_name}} joined with your referral link.','approved','Automatic referral notice (16 Dec 2026)',now()),
('R02','Your referral reward of {{reward_amount}} is approved','A reward is on its way.',
 'Good news. A referral reward of {{reward_amount}} has been approved for your account.'||chr(10)||chr(10)||'You can see it in the Earnings section of your dashboard.',
 'Landshop: referral reward of {{reward_amount}} approved.','approved','Automatic referral reward notice (16 Dec 2026)',now()),
('R03','Your referral reward of {{reward_amount}} has been paid','Your reward has been paid.',
 'We have paid your referral reward of {{reward_amount}}.'||chr(10)||chr(10)||'Thank you for recommending Landshop. Your payment history is in the Earnings section of your dashboard.',
 'Landshop: referral reward of {{reward_amount}} paid.','approved','Automatic referral payout notice (16 Dec 2026)',now())
on conflict(id) do nothing;

-- 9. Email rules (enabled). Each event matches exactly one email rule.
insert into public.landshop_comm_delivery_rules(event_type,product,template_id,channel,purpose,enabled) values
 ('account_created',null,'A01','email','transactional',true),
 ('application_received','develop_land','C01','email','transactional',true),
 ('application_received','develop_house','C01','email','transactional',true),
 ('application_received','mortgage_xtra','C01','email','transactional',true),
 ('application_received','thrift','C01','email','transactional',true),
 ('application_received','beta_mortgage','B01','email','transactional',true),
 ('application_received','incubate','I01','email','transactional',true),
 ('application_received','inspection','T01','email','transactional',true),
 ('application_in_review',null,'C20','email','transactional',true),
 ('application_info_needed',null,'C12','email','transactional',true),
 ('application_approved',null,'C02','email','transactional',true),
 ('application_declined',null,'C13','email','transactional',true),
 ('inspection_confirmed',null,'C03','email','transactional',true),
 ('payment_verified',null,'C21','email','transactional',true),
 ('referral_joined',null,'R01','email','transactional',true),
 ('referral_reward_approved',null,'R02','email','transactional',true),
 ('referral_reward_paid',null,'R03','email','transactional',true)
on conflict do nothing;
update public.landshop_comm_delivery_rules set enabled=true,updated_at=now()
 where channel='email' and event_type in ('contact_submitted','inspection_requested');

-- The dispatcher reads event details (plan, reference, amounts) to fill templates.
comment on column public.landshop_comm_events.metadata is
 'Template values for automatic messages (plan, application_ref, property, payment_amount, reward_amount ...). Never secrets.';
