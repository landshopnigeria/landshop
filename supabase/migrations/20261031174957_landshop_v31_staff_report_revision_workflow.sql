-- Reconciled 2026-12-17 from live supabase_migrations.schema_migrations (applied live, file was missing from repo).
-- Content copied verbatim from the live record. Do not edit; live already ran it.

create or replace function public.landshop_staff_revise_report(p_submission uuid,p_title text,p_details text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid();v_previous_status text;
begin
 if v_user is null or not public.landshop_staff_can_work(v_user) then raise exception 'Verified active staff required';end if;
 if length(btrim(coalesce(p_title,''))) not between 5 and 180 or length(btrim(coalesce(p_details,''))) not between 15 and 6000 then raise exception 'Report title and details are invalid';end if;
 select status into v_previous_status from public.landshop_staff_submissions where id=p_submission and staff_id=v_user for update;
 if not found or v_previous_status<>'returned' then raise exception 'Only your returned reports can be revised';end if;
 update public.landshop_staff_submissions set title=btrim(p_title),details=btrim(p_details),status='submitted',reviewed_at=null,reviewed_by=null where id=p_submission and staff_id=v_user;
 insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'staff.report_resubmitted',jsonb_build_object('report_id',p_submission));
 return true;
end $$;
revoke all on function public.landshop_staff_revise_report(uuid,text,text) from public,anon;
grant execute on function public.landshop_staff_revise_report(uuid,text,text) to authenticated;
