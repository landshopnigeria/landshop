-- Reconciled 2026-12-17 from live supabase_migrations.schema_migrations (applied live, file was missing from repo).
-- Content copied verbatim from the live record. Do not edit; live already ran it.

create or replace function public.landshop_staff_review_submission(
 p_submission uuid,p_decision text,p_comment text
)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_report public.landshop_staff_submissions%rowtype;v_role text;v_management boolean;
begin
 if v_actor is null then raise exception 'Authentication required';end if;
 v_management:=public.landshop_is_management(v_actor);
 if not v_management and not public.landshop_staff_can_work(v_actor) then
  raise exception 'Authorized active Landshop staff required';
 end if;
 if p_decision not in ('reviewed','returned') or length(btrim(coalesce(p_comment,''))) not between 10 and 2000 then
  raise exception 'Valid decision and review note required';
 end if;
 select * into v_report from public.landshop_staff_submissions where id=p_submission for update;
 if not found then raise exception 'Report not found';end if;
 if v_report.status not in ('submitted','returned') then raise exception 'Report is not awaiting review';end if;
 if v_report.staff_id=v_actor then raise exception 'Self-review is prohibited';end if;
 select m.role into v_role from public.organization_members m
 where m.organization_id=v_report.organization_id and m.user_id=v_actor and m.status='active'
 limit 1;
 if v_role is null or (v_role<>v_report.recipient_role and not v_management) then
  raise exception 'Report is outside your authorized scope';
 end if;
 update public.landshop_staff_submissions set status=p_decision,reviewed_by=v_actor,reviewed_at=now()
 where id=p_submission;
 insert into public.audit_events(actor_id,event_type,metadata)
 values(v_actor,'staff.report_'||p_decision,jsonb_build_object('report_id',p_submission,'staff_id',v_report.staff_id,'comment',left(btrim(p_comment),2000)));
 return true;
end $$;
revoke all on function public.landshop_staff_review_submission(uuid,text,text) from public,anon;
grant execute on function public.landshop_staff_review_submission(uuid,text,text) to authenticated;
