-- Reconciled 2026-12-17 from live supabase_migrations.schema_migrations (applied live, file was missing from repo).
-- Content copied verbatim from the live record. Do not edit; live already ran it.

create or replace function public.landshop_management_customer_activity(p_limit integer default 100)
returns table(activity_type text,record_id uuid,customer_id uuid,stage text,happened_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.landshop_is_management(auth.uid()) then
  raise exception 'Verified Landshop management required';
 end if;
 if p_limit not between 1 and 500 then raise exception 'Limit must be 1 to 500';end if;
 return query
 select v.activity_type,v.record_id,v.customer_id,v.stage,v.happened_at
 from (
  select 'application'::text as activity_type,a.id as record_id,a.applicant_id as customer_id,a.status as stage,a.created_at as happened_at from public.applications a
  union all
  select 'kyc_submission'::text,k.id,k.applicant_id,k.status,k.created_at from public.kyc_submissions k
  union all
  select 'support_ticket'::text,t.id,t.requester_id,t.status,t.created_at from public.support_tickets t
  union all
  select 'website_enquiry'::text,e.id,null::uuid,e.status,e.created_at from public.contact_enquiries e
 ) v order by v.happened_at desc,v.record_id limit p_limit;
end $$;
revoke all on function public.landshop_management_customer_activity(integer) from public,anon;
grant execute on function public.landshop_management_customer_activity(integer) to authenticated;
