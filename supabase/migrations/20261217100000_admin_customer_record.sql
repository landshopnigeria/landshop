-- Owner request 17 Dec 2026: the admin must capture and connect everything a customer sends
-- (account, profile, every application answer, documents, KYC, payments, referrals, enquiries,
-- inspections, support, newsletter, surveys, messages) in one customer record, plus one list of
-- everything received. Read-only functions for management, and management read access to the
-- application documents bucket so staff can open uploaded files. Additive only.

-- 1. One full customer record as JSON.
create or replace function public.landshop_admin_customer_record(p_customer uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 v_email text;
 v_out jsonb;
begin
 if not public.landshop_is_management((select auth.uid())) then
  raise exception 'Management access required' using errcode='42501';
 end if;
 select lower(u.email::text) into v_email from auth.users u where u.id=p_customer;
 select jsonb_build_object(
  'account',(select jsonb_build_object('id',u.id,'email',u.email,'phone',u.phone,'created_at',u.created_at,
     'last_sign_in_at',u.last_sign_in_at,'email_confirmed_at',u.email_confirmed_at,
     'metadata',coalesce(u.raw_user_meta_data,'{}'::jsonb))
    from auth.users u where u.id=p_customer),
  'profile',(select to_jsonb(p) from public.profiles p where p.id=p_customer),
  'account_control',(select to_jsonb(c) from public.landshop_account_controls c where c.user_id=p_customer),
  'realtor',(select to_jsonb(r) from public.landshop_realtor_registrations r where r.user_id=p_customer),
  'applications',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'kind',a.kind,'status',a.status,
     'answers',a.answers,'created_at',a.created_at,
     'documents',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'type',d.document_type,'path',d.object_path,'created_at',d.created_at) order by d.created_at)
        from public.application_documents d where d.application_id=a.id),'[]'::jsonb),
     'events',coalesce((select jsonb_agg(jsonb_build_object('action',e.action,'at',e.created_at) order by e.created_at)
        from public.application_events e where e.application_id=a.id),'[]'::jsonb)) order by a.created_at desc)
    from public.applications a where a.applicant_id=p_customer),'[]'::jsonb),
  'kyc',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'kind',s.kind,'status',s.status,'metadata',s.metadata,
     'created_at',s.created_at,'reviewed_at',s.reviewed_at,
     'documents',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'type',d.document_type,'created_at',d.created_at) order by d.created_at)
        from public.kyc_documents d where d.submission_id=s.id),'[]'::jsonb),
     'decisions',coalesce((select jsonb_agg(jsonb_build_object('from',k.old_status,'to',k.new_status,'reason',k.decision_reason,'at',k.decided_at) order by k.decided_at)
        from public.kyc_decisions k where k.submission_id=s.id),'[]'::jsonb)) order by s.created_at desc)
    from public.kyc_submissions s where s.applicant_id=p_customer),'[]'::jsonb),
  'payments',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'reference',i.reference,'provider',i.provider,
     'amount_kobo',i.amount_kobo,'currency',i.currency,'purpose',i.purpose,'purpose_reference',i.purpose_reference,
     'status',i.status,'verified_at',i.verified_at,'created_at',i.created_at,
     'events',coalesce((select jsonb_agg(jsonb_build_object('type',e.event_type,'status',e.gateway_status,'amount_kobo',e.amount_kobo,'at',e.received_at) order by e.received_at)
        from public.landshop_payment_events e where e.payment_intent_id=i.id),'[]'::jsonb)) order by i.created_at desc)
    from public.landshop_payment_intents i where i.customer_id=p_customer),'[]'::jsonb),
  'referral',jsonb_build_object(
    'code',(select c.code from public.referral_codes c where c.user_id=p_customer),
    'wallet',(select to_jsonb(w) - 'user_id' from public.referral_wallets w where w.user_id=p_customer),
    'referred_by',(select jsonb_build_object('id',e.referrer_id,'name',p.full_name,'code',e.source_code,'at',e.created_at)
       from public.referral_edges e left join public.profiles p on p.id=e.referrer_id where e.referee_id=p_customer limit 1),
    'referees',coalesce((select jsonb_agg(jsonb_build_object('id',e.referee_id,'name',p.full_name,'at',e.created_at) order by e.created_at desc)
       from public.referral_edges e left join public.profiles p on p.id=e.referee_id where e.referrer_id=p_customer),'[]'::jsonb),
    'rewards',coalesce((select jsonb_agg(jsonb_build_object('amount_kobo',r.amount_kobo,'direction',r.direction,'status',r.status,
       'description',r.description,'created_at',r.created_at,'approved_at',r.approved_at) order by r.created_at desc)
       from public.referral_reward_events r where r.user_id=p_customer),'[]'::jsonb)),
  'enquiries',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'topic',q.topic,'department',q.department,'message',q.message,
     'phone',q.phone,'status',q.status,'created_at',q.created_at) order by q.created_at desc)
    from public.contact_enquiries q where v_email is not null and lower(q.email)=v_email),'[]'::jsonb),
  'inspections',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'property',pr.title,'type',r.inspection_type,
     'date',r.preferred_date,'time',r.preferred_time,'attendees',r.attendees,'message',r.message,'phone',r.phone,
     'whatsapp',r.whatsapp,'status',r.status,'staff_note',r.staff_note,'created_at',r.created_at) order by r.created_at desc)
    from public.property_inspection_requests r left join public.properties pr on pr.id=r.property_id
    where r.customer_user_id=p_customer or (v_email is not null and lower(r.email)=v_email)),'[]'::jsonb),
  'support',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'number',t.ticket_number,'subject',t.subject,'category',t.category,
     'description',t.description,'status',t.status,'priority',t.priority,'created_at',t.created_at) order by t.created_at desc)
    from public.support_tickets t where t.requester_id=p_customer),'[]'::jsonb),
  'newsletter',(select jsonb_build_object('status',n.status,'source',n.source,'since',n.created_at)
    from public.landshop_newsletter_subscribers n where v_email is not null and lower(n.email)=v_email limit 1),
  'surveys',coalesce((select jsonb_agg(jsonb_build_object('survey',s.title,'answers',r.answers,'created_at',r.created_at) order by r.created_at desc)
    from public.landshop_survey_responses r left join public.landshop_client_surveys s on s.id=r.survey_id where r.user_id=p_customer),'[]'::jsonb),
  'saved_properties',coalesce((select jsonb_agg(jsonb_build_object('property',pr.title,'at',s.created_at) order by s.created_at desc)
    from public.property_saved_listings s left join public.properties pr on pr.id=s.property_id where s.user_id=p_customer),'[]'::jsonb),
  'comments',coalesce((select jsonb_agg(jsonb_build_object('article',c.article_slug,'body',c.body,'status',c.status,'created_at',c.created_at) order by c.created_at desc)
    from public.article_comments c where c.author_id=p_customer),'[]'::jsonb),
  'messages',coalesce((select jsonb_agg(jsonb_build_object('event',e.event_type,'product',e.product,'stage',e.stage,'at',e.occurred_at) order by e.occurred_at desc)
    from public.landshop_comm_events e where e.customer_user_id=p_customer),'[]'::jsonb)
 ) into v_out;
 return v_out;
end;$$;
revoke all on function public.landshop_admin_customer_record(uuid) from public,anon;
grant execute on function public.landshop_admin_customer_record(uuid) to authenticated;

-- 2. Everything received, newest first, across every customer-facing form.
create or replace function public.landshop_admin_intake(p_limit integer default 300)
returns table(kind text,item_id uuid,received_at timestamptz,customer_id uuid,name text,email text,summary text,status text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.landshop_is_management((select auth.uid())) then
  raise exception 'Management access required' using errcode='42501';
 end if;
 return query
 select * from (
  select 'account'::text,p.id,p.created_at,p.id,p.full_name,u.email::text,'New account'||coalesce(' @'||p.display_username,''),coalesce(p.kyc_status,'')
   from public.profiles p left join auth.users u on u.id=p.id
  union all
  select 'application',a.id,a.created_at,a.applicant_id,p.full_name,u.email::text,replace(a.kind,'_',' ')||' application',a.status
   from public.applications a left join public.profiles p on p.id=a.applicant_id left join auth.users u on u.id=a.applicant_id
  union all
  select 'kyc',s.id,s.created_at,s.applicant_id,p.full_name,u.email::text,'ID check ('||s.kind||')',s.status
   from public.kyc_submissions s left join public.profiles p on p.id=s.applicant_id left join auth.users u on u.id=s.applicant_id
  union all
  select 'enquiry',q.id,q.created_at,(select u.id from auth.users u where lower(u.email)=lower(q.email) limit 1),q.full_name,q.email,
   coalesce(q.topic,'Enquiry')||': '||left(q.message,140),q.status
   from public.contact_enquiries q
  union all
  select 'inspection',r.id,r.created_at,coalesce(r.customer_user_id,(select u.id from auth.users u where lower(u.email)=lower(r.email) limit 1)),
   r.full_name,r.email,'Inspection '||coalesce(r.inspection_type,'')||' for '||coalesce(pr.title,'a property')||coalesce(' on '||r.preferred_date::text,''),r.status
   from public.property_inspection_requests r left join public.properties pr on pr.id=r.property_id
  union all
  select 'support',t.id,t.created_at,t.requester_id,p.full_name,u.email::text,coalesce(t.ticket_number||' ','')||t.subject,t.status
   from public.support_tickets t left join public.profiles p on p.id=t.requester_id left join auth.users u on u.id=t.requester_id
  union all
  select 'payment',i.id,i.created_at,i.customer_id,p.full_name,u.email::text,
   'Payment '||i.currency||' '||to_char(i.amount_kobo/100.0,'FM999,999,999,990.00')||coalesce(' for '||i.purpose,''),i.status
   from public.landshop_payment_intents i left join public.profiles p on p.id=i.customer_id left join auth.users u on u.id=i.customer_id
  union all
  select 'newsletter',n.id,n.created_at,(select u.id from auth.users u where lower(u.email)=lower(n.email) limit 1),null,n.email,'Newsletter sign-up'||coalesce(' ('||n.source||')',''),n.status
   from public.landshop_newsletter_subscribers n
  union all
  select 'survey',r.id,r.created_at,r.user_id,p.full_name,u.email::text,'Survey answer: '||coalesce(s.title,''),''
   from public.landshop_survey_responses r left join public.landshop_client_surveys s on s.id=r.survey_id
   left join public.profiles p on p.id=r.user_id left join auth.users u on u.id=r.user_id
  union all
  select 'comment',c.id,c.created_at,c.author_id,p.full_name,u.email::text,'Comment on '||c.article_slug||': '||left(c.body,120),c.status
   from public.article_comments c left join public.profiles p on p.id=c.author_id left join auth.users u on u.id=c.author_id
 ) x
 order by 3 desc
 limit least(greatest(coalesce(p_limit,300),1),2000);
end;$$;
revoke all on function public.landshop_admin_intake(integer) from public,anon;
grant execute on function public.landshop_admin_intake(integer) to authenticated;

-- 3. Management may open documents customers uploaded with their applications.
drop policy if exists application_media_management_select on storage.objects;
create policy application_media_management_select on storage.objects for select to authenticated
 using (bucket_id='landshop-applications' and (select public.landshop_is_management((select auth.uid()))));

-- 4. The storage path of one application document, for management only (used to sign a short link).
create or replace function public.landshop_admin_application_document_path(p_document uuid)
returns text language plpgsql stable security definer set search_path='' as $$
begin
 if not public.landshop_is_management((select auth.uid())) then
  raise exception 'Management access required' using errcode='42501';
 end if;
 return (select d.object_path from public.application_documents d where d.id=p_document);
end;$$;
revoke all on function public.landshop_admin_application_document_path(uuid) from public,anon;
grant execute on function public.landshop_admin_application_document_path(uuid) to authenticated;
