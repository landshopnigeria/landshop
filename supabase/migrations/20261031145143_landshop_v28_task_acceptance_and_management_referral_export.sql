-- Reconciled 2026-12-17 from live supabase_migrations.schema_migrations (applied live, file was missing from repo).
-- Content copied verbatim from the live record. Do not edit; live already ran it.

create or replace function public.landshop_staff_task_action(p_task uuid,p_action text,p_note text default '')
returns boolean language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid();v_task public.staff_tasks%rowtype;
begin
 if v_user is null or not public.landshop_staff_can_work(v_user) then raise exception 'Verified active staff required';end if;
 perform pg_advisory_xact_lock(hashtext('ls_task:'||v_user::text));
 select * into v_task from public.staff_tasks where id=p_task for update;
 if not found or v_task.assignee_id<>v_user then raise exception 'Not your assigned task';end if;
 if p_action not in ('accept','view','start','pause','submit','blocked') then raise exception 'Unknown action';end if;
 if p_action='accept' then
   if v_task.status not in ('assigned','returned') then raise exception 'Task is not awaiting acceptance';end if;
   if exists(select 1 from public.landshop_task_events where task_id=p_task and actor_id=v_user and event_type='accept')
      and v_task.status='assigned' then raise exception 'Task already accepted';end if;
   update public.staff_tasks set viewed_at=coalesce(viewed_at,now()) where id=p_task;
 elsif p_action='view' then
   update public.staff_tasks set viewed_at=coalesce(viewed_at,now()) where id=p_task;
 elsif p_action='start' then
   if v_task.status not in ('assigned','in_progress','returned','blocked') then raise exception 'Task is not startable';end if;
   if exists(select 1 from public.landshop_task_work_sessions where staff_id=v_user and ended_at is null)
     then raise exception 'Finish or pause the currently active work session first';end if;
   insert into public.landshop_task_work_sessions(task_id,staff_id) values(p_task,v_user);
   update public.staff_tasks set status='in_progress',viewed_at=coalesce(viewed_at,now()),started_at=coalesce(started_at,now()) where id=p_task;
 elsif p_action='pause' then
   update public.landshop_task_work_sessions set ended_at=now() where staff_id=v_user and task_id=p_task and ended_at is null;
 elsif p_action='blocked' then
   if length(btrim(coalesce(p_note,'')))<10 then raise exception 'Describe the blocker';end if;
   update public.landshop_task_work_sessions set ended_at=now() where staff_id=v_user and task_id=p_task and ended_at is null;
   update public.staff_tasks set status='blocked',assignee_report=left(p_note,5000) where id=p_task;
 elsif p_action='submit' then
   if v_task.status not in ('assigned','in_progress','returned','blocked') or length(btrim(coalesce(p_note,'')))<15 then raise exception 'A 15-character completion report is required';end if;
   update public.landshop_task_work_sessions set ended_at=now() where staff_id=v_user and task_id=p_task and ended_at is null;
   update public.staff_tasks set status='submitted',submitted_at=now(),assignee_report=left(p_note,5000) where id=p_task;
 end if;
 insert into public.landshop_task_events(task_id,actor_id,event_type,note) values(p_task,v_user,p_action,left(coalesce(p_note,''),5000));
 insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'staff.task_'||p_action,jsonb_build_object('task_id',p_task));
 return true;
end $$;
revoke all on function public.landshop_staff_task_action(uuid,text,text) from public,anon;
grant execute on function public.landshop_staff_task_action(uuid,text,text) to authenticated;

create or replace function public.landshop_management_referral_export(p_root uuid default null,p_depth integer default 8)
returns table(referrer_id uuid,referee_id uuid,source_code text,joined_at timestamptz,depth integer)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.landshop_is_management(auth.uid()) then raise exception 'Command Center access required';end if;
 if p_depth not between 1 and 20 then raise exception 'Depth must be between 1 and 20';end if;
 return query
 with recursive tree(referrer_id,referee_id,source_code,joined_at,depth,path) as (
   select r.referrer_id,r.referee_id,r.source_code,r.created_at,1,array[r.referrer_id,r.referee_id]
   from public.referral_edges r
   where (p_root is null or r.referrer_id=p_root)
   union all
   select r.referrer_id,r.referee_id,r.source_code,r.created_at,t.depth+1,t.path||r.referee_id
   from public.referral_edges r join tree t on r.referrer_id=t.referee_id
   where p_root is not null and t.depth<p_depth and not r.referee_id=any(t.path)
 ) select t.referrer_id,t.referee_id,t.source_code,t.joined_at,t.depth from tree t order by t.depth,t.joined_at limit 10000;
end $$;
revoke all on function public.landshop_management_referral_export(uuid,integer) from public,anon;
grant execute on function public.landshop_management_referral_export(uuid,integer) to authenticated;
