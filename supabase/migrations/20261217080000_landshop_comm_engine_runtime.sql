-- Landshop communication engine: runtime functions (Phase 3-5).
-- Depends on 20261217070000_landshop_comm_engine_foundation.sql.
-- Sends nothing by itself. The existing claim function (v1) is left untouched so
-- the current dispatcher keeps working; the new worker uses v2.

-- 1. Applications get an updated_at so abandoned drafts can be detected.
alter table public.applications add column if not exists updated_at timestamptz not null default now();
update public.applications set updated_at=created_at where updated_at>created_at and status='draft';
create or replace function public.landshop_touch_updated_at()
returns trigger language plpgsql set search_path='' as $$
begin NEW.updated_at:=now(); return NEW; end;$$;
revoke all on function public.landshop_touch_updated_at() from public,anon,authenticated;
drop trigger if exists landshop_applications_touch on public.applications;
create trigger landshop_applications_touch before update on public.applications
 for each row when (OLD.* is distinct from NEW.*) execute function public.landshop_touch_updated_at();
create index if not exists applications_draft_idle_idx on public.applications(updated_at) where status='draft';

-- 2. Engine bookkeeping on events and runs.
alter table public.landshop_comm_events add column if not exists engine_processed_at timestamptz;
create index if not exists landshop_comm_events_unprocessed_idx
 on public.landshop_comm_events(occurred_at) where engine_processed_at is null;
-- Existing history is not replayed into new workflows.
update public.landshop_comm_events set engine_processed_at=now() where engine_processed_at is null;
alter table public.automation_runs add column if not exists trigger_node text;

-- 3. Outbox claim v2: delivery rules, workflow steps and test sends.
-- p_test=true claims ONLY test sends to approved test recipients (worker must also
-- hold provider credentials); p_test=false claims production rows and requires the
-- channel switch to be on, as before.
create or replace function public.landshop_comm_claim_outbox_v2(p_channels text[],p_limit integer default 10,p_test boolean default false)
returns setof public.landshop_comm_outbox language plpgsql security definer set search_path='' as $$
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role'
 then raise exception 'Service-role authorization required' using errcode='42501'; end if;
 if p_limit not between 1 and 30 or p_channels is null or not (p_channels <@ array['email','whatsapp','sms']::text[])
 then raise exception 'Invalid dispatcher scope'; end if;
 return query
 with selected as (
  select o.id
  from public.landshop_comm_outbox o
  join public.landshop_comm_contacts c on c.id=o.contact_id and c.status='active'
  join public.landshop_comm_templates t on t.id=o.template_id
  join public.landshop_comm_channels h on h.channel=o.channel
  left join public.landshop_comm_delivery_rules r on r.id=o.rule_id
  left join public.automation_runs ar on ar.id=o.run_id
  left join public.automation_workflows w on w.id=ar.workflow_id
  where o.status in ('queued','retry') and o.available_at<=now() and o.attempts<5
    and o.channel=any(p_channels) and o.is_test=p_test
    and (p_test or (h.enabled and t.state='approved'))
    and (
      (o.rule_id is not null and r.enabled)
      or (o.run_id is not null and ar.status not in ('cancelled','failed') and w.state='active' and (ar.mode='live' or p_test))
      or (p_test and o.rule_id is null and o.run_id is null)
    )
    and (o.purpose='transactional' or c.marketing_consent or p_test)
    and (o.channel<>'whatsapp' or ((c.whatsapp_opt_in or p_test) and (r.whatsapp_template_name is not null
         or (t.whatsapp_template_name is not null and (t.whatsapp_approval='approved' or p_test)))))
    and (o.channel<>'sms' or c.sms_opt_in or p_test)
    and not public.landshop_comm_is_suppressed(o.channel,
         case when o.channel='email' then c.email else coalesce(c.whatsapp_phone,c.phone,'') end, o.purpose)
  order by o.available_at,o.created_at
  for update of o skip locked limit p_limit
 )
 update public.landshop_comm_outbox o
 set status='leased',lease_token=gen_random_uuid(),lease_expires_at=now()+interval '5 minutes',attempts=o.attempts+1,updated_at=now()
 from selected s where o.id=s.id
 returning o.*;
end;$$;
revoke all on function public.landshop_comm_claim_outbox_v2(text[],integer,boolean) from public,anon,authenticated;
grant execute on function public.landshop_comm_claim_outbox_v2(text[],integer,boolean) to service_role;

-- Record the outcome with a delivery event so every attempt is auditable.
create or replace function public.landshop_comm_resolve_outbox_v2(p_id uuid,p_lease uuid,p_status text,p_message_id text default null,
 p_error text default null,p_delay_seconds integer default null,p_rendered jsonb default null,p_recipient text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_ok boolean;
begin
 if current_setting('request.jwt.claim.role',true) is distinct from 'service_role'
 then raise exception 'Service-role authorization required' using errcode='42501'; end if;
 v_ok:=public.landshop_comm_resolve_outbox(p_id,p_lease,p_status,p_message_id,p_error,p_delay_seconds);
 if v_ok then
  update public.landshop_comm_outbox set
   rendered=coalesce(p_rendered,rendered), recipient=coalesce(left(p_recipient,254),recipient),
   sent_at=case when p_status='accepted' then now() else sent_at end,
   failed_at=case when p_status='failed' then now() else failed_at end,
   failure_reason=case when p_status in ('failed','retry','uncertain','suppressed') then left(p_error,240) else failure_reason end
  where id=p_id;
  insert into public.landshop_comm_delivery_events(outbox_id,event_name,provider_event_id,detail)
  values(p_id,case p_status when 'accepted' then 'accepted' when 'retry' then 'retry' when 'failed' then 'failed'
   when 'suppressed' then 'suppressed' else 'unknown' end,
   'attempt:'||(select attempts from public.landshop_comm_outbox where id=p_id),
   case when p_error is not null then jsonb_build_object('reason',left(p_error,200)) end)
  on conflict do nothing;
 end if;
 return v_ok;
end;$$;
revoke all on function public.landshop_comm_resolve_outbox_v2(uuid,uuid,text,text,text,integer,jsonb,text) from public,anon,authenticated;
grant execute on function public.landshop_comm_resolve_outbox_v2(uuid,uuid,text,text,text,integer,jsonb,text) to service_role;
grant execute on function public.landshop_comm_record(uuid,uuid,text,text,text,uuid,text,jsonb,text,text) to service_role;
grant execute on function public.landshop_comm_is_suppressed(text,text,text) to service_role;
grant execute on function public.landshop_comm_resolve_product(text) to service_role;

-- 4. Workflow management (admin). Activation validates nothing about message
-- content (the builder does that) but always refuses live mode while any
-- business rule in the workflow is unconfirmed.
create or replace function public.landshop_automation_require_management()
returns uuid language plpgsql stable security definer set search_path='' as $$
declare v uuid:=auth.uid();
begin
 if v is null or not public.landshop_is_management(v) then raise exception 'Management access required' using errcode='42501'; end if;
 return v;
end;$$;
revoke all on function public.landshop_automation_require_management() from public,anon;
grant execute on function public.landshop_automation_require_management() to authenticated;

create or replace function public.landshop_automation_set_state(p_workflow uuid,p_state text,p_live boolean default false)
returns public.automation_workflows language plpgsql security definer set search_path='' as $$
declare v_user uuid:=public.landshop_automation_require_management(); v public.automation_workflows; v_rules jsonb; v_unconfirmed integer;
begin
 if p_state not in ('active','paused','draft','archived') then raise exception 'Invalid state'; end if;
 select * into v from public.automation_workflows where id=p_workflow for update;
 if not found then raise exception 'Workflow not found'; end if;
 if p_state='active' then
  if jsonb_array_length(coalesce(v.draft_graph->'nodes','[]'::jsonb))=0 then raise exception 'The workflow has no steps'; end if;
  v_rules:=coalesce(v.settings->'rules','{}'::jsonb);
  select count(*) into v_unconfirmed from jsonb_each(v_rules) r where coalesce((r.value->>'confirmed')::boolean,false)=false;
  if p_live and v_unconfirmed>0 then
   raise exception '% business rule(s) in this workflow are not confirmed yet. Confirm them before live use.',v_unconfirmed;
  end if;
  update public.automation_workflows set state='active',active_graph=draft_graph,version=version+1,
   settings=jsonb_set(coalesce(settings,'{}'::jsonb),'{live}',to_jsonb(p_live)),
   activated_at=now(),paused_at=null,approved_by=v_user,approved_at=now(),edited_by=v_user,updated_at=now()
  where id=p_workflow returning * into v;
  delete from public.landshop_automation_triggers where workflow_id=p_workflow;
  insert into public.landshop_automation_triggers(workflow_id,node_id,event_type,product,conditions,enabled)
  select p_workflow,n->>'id',n->'config'->>'event',nullif(n->'config'->>'product',''),coalesce(n->'config'->'conditions','{}'::jsonb),true
  from jsonb_array_elements(v.active_graph->'nodes') n
  where n->>'type'='trigger' and coalesce(n->'config'->>'event','')<>'';
 else
  update public.automation_workflows set state=p_state,paused_at=case when p_state='paused' then now() else paused_at end,
   edited_by=v_user,updated_at=now() where id=p_workflow returning * into v;
  update public.landshop_automation_triggers set enabled=false where workflow_id=p_workflow;
 end if;
 insert into public.audit_events(actor_id,event_type,metadata)
 values(v_user,'automation.state',jsonb_build_object('workflow',p_workflow,'state',p_state,'live',p_live));
 return v;
end;$$;
revoke all on function public.landshop_automation_set_state(uuid,text,boolean) from public,anon;
grant execute on function public.landshop_automation_set_state(uuid,text,boolean) to authenticated;

create or replace function public.landshop_automation_save_workflow(p_workflow uuid,p_name text,p_description text,p_graph jsonb,
 p_settings jsonb,p_category text,p_product text,p_entry_limit text,p_responsible_role text)
returns public.automation_workflows language plpgsql security definer set search_path='' as $$
declare v_user uuid:=public.landshop_automation_require_management(); v public.automation_workflows;
begin
 if pg_column_size(p_graph)>65536 or jsonb_typeof(p_graph->'nodes')<>'array' or jsonb_typeof(p_graph->'edges')<>'array'
 then raise exception 'Invalid workflow graph'; end if;
 if jsonb_array_length(p_graph->'nodes')>120 then raise exception 'A workflow can have at most 120 steps'; end if;
 update public.automation_workflows set name=left(btrim(p_name),120),description=left(p_description,600),draft_graph=p_graph,
  settings=coalesce(p_settings,'{}'::jsonb),category=p_category,product=nullif(p_product,''),entry_limit=p_entry_limit,
  responsible_role=nullif(left(p_responsible_role,60),''),edited_by=v_user,updated_at=now(),
  state=case when state='active' then 'active' else 'draft' end
 where id=p_workflow returning * into v;
 if not found then raise exception 'Workflow not found'; end if;
 return v;
end;$$;
revoke all on function public.landshop_automation_save_workflow(uuid,text,text,jsonb,jsonb,text,text,text,text) from public,anon;
grant execute on function public.landshop_automation_save_workflow(uuid,text,text,jsonb,jsonb,text,text,text,text) to authenticated;

create or replace function public.landshop_automation_new_workflow(p_name text,p_category text default 'journey',p_product text default null,p_copy_from uuid default null)
returns public.automation_workflows language plpgsql security definer set search_path='' as $$
declare v_user uuid:=public.landshop_automation_require_management(); v public.automation_workflows; src public.automation_workflows; v_slug text;
begin
 v_slug:=left(regexp_replace(lower(btrim(p_name)),'[^a-z0-9]+','-','g'),60)||'-'||substr(md5(gen_random_uuid()::text),1,6);
 if p_copy_from is not null then select * into src from public.automation_workflows where id=p_copy_from; end if;
 insert into public.automation_workflows(slug,name,description,draft_graph,settings,category,product,entry_limit,responsible_role,edited_by,duplicated_from,state)
 values(v_slug,left(btrim(p_name),120),src.description,coalesce(src.draft_graph,'{"nodes":[],"edges":[]}'::jsonb),
  coalesce(src.settings,'{}'::jsonb)-'live',coalesce(src.category,p_category),coalesce(src.product,nullif(p_product,'')),
  coalesce(src.entry_limit,'once_per_product'),src.responsible_role,v_user,p_copy_from,'draft')
 returning * into v;
 return v;
end;$$;
revoke all on function public.landshop_automation_new_workflow(text,text,text,uuid) from public,anon;
grant execute on function public.landshop_automation_new_workflow(text,text,text,uuid) to authenticated;

-- Staff move a customer's journey forward (e.g. "inspection done", "equity paid").
create or replace function public.landshop_automation_signal(p_run uuid,p_signal text,p_note text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=public.landshop_automation_require_management(); r public.automation_runs; v uuid;
begin
 if p_signal !~ '^[a-z][a-z0-9_]{2,40}$' then raise exception 'Invalid signal'; end if;
 select * into r from public.automation_runs where id=p_run;
 if not found then raise exception 'Journey not found'; end if;
 v:=public.landshop_comm_record(r.contact_id,r.customer_user_id,'journey_signal',r.product,'automation_signal',gen_random_uuid(),p_signal,
  jsonb_build_object('signal',p_signal,'run_id',p_run::text,'note',left(coalesce(p_note,''),200),'by',v_user::text));
 insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'automation.signal',jsonb_build_object('run',p_run,'signal',p_signal));
 return v;
end;$$;
revoke all on function public.landshop_automation_signal(uuid,text,text) from public,anon;
grant execute on function public.landshop_automation_signal(uuid,text,text) to authenticated;

create or replace function public.landshop_automation_cancel_run(p_run uuid,p_reason text default 'cancelled_by_staff')
returns boolean language plpgsql security definer set search_path='' as $$
declare v_user uuid:=public.landshop_automation_require_management();
begin
 update public.automation_runs set status='cancelled',cancel_reason=left(p_reason,120),completed_at=now(),updated_at=now()
 where id=p_run and status in ('queued','running','waiting');
 update public.landshop_comm_outbox set status='cancelled',cancelled_reason='journey_cancelled',updated_at=now()
 where run_id=p_run and status in ('queued','retry');
 insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'automation.cancel',jsonb_build_object('run',p_run));
 return found;
end;$$;
revoke all on function public.landshop_automation_cancel_run(uuid,text) from public,anon;
grant execute on function public.landshop_automation_cancel_run(uuid,text) to authenticated;

-- 5. Test sends: only to addresses on the owner's test list.
create or replace function public.landshop_comm_queue_test_send(p_template text,p_channel text,p_recipient text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=public.landshop_automation_require_management(); v_list jsonb; v_contact uuid; v_event uuid; v_out uuid; v_addr text;
begin
 if p_channel not in ('email','whatsapp','sms') then raise exception 'Invalid channel'; end if;
 select value into v_list from public.landshop_comm_settings where key='test_recipients';
 if p_channel='email' then
  v_addr:=lower(btrim(p_recipient));
  if not coalesce(v_list->'email','[]'::jsonb) ? v_addr then raise exception 'Add % to the test recipients list first',v_addr; end if;
 else
  v_addr:=regexp_replace(coalesce(p_recipient,''),'[^0-9]','','g');
  if not coalesce(v_list->'phone','[]'::jsonb) ? v_addr then raise exception 'Add % to the test recipients list first',v_addr; end if;
 end if;
 if not exists(select 1 from public.landshop_comm_templates where id=p_template) then raise exception 'Template not found'; end if;
 -- Test contacts are separate records, clearly labelled, never real customers.
 insert into public.landshop_comm_contacts(email,full_name,phone,source,status,whatsapp_opt_in,sms_opt_in,consent_at,consent_evidence)
 values(case when p_channel='email' then v_addr else 'test+'||v_addr||'@landshopnigeria.com' end,'Test Recipient',
  case when p_channel='email' then null else v_addr end,'test_send','active',p_channel='whatsapp',p_channel='sms',now(),
  'Owner-approved test recipient list entry')
 on conflict(email) do update set phone=coalesce(excluded.phone,public.landshop_comm_contacts.phone),updated_at=now()
 returning id into v_contact;
 v_event:=public.landshop_comm_record(v_contact,null,'test_send',null,'test_send',gen_random_uuid(),'test',
  jsonb_build_object('application_ref','LS-TEST-0001','plan','Test plan','property','Test property','payment_amount','₦0.00 (test)',
   'payment_ref','TEST-REF','due_date','31 Jan 2027','inspection_date','20 Dec 2026','inspection_time','11:00','reward_amount','₦0.00 (test)','referee_name','A test customer'));
 insert into public.landshop_comm_outbox(event_id,contact_id,channel,template_id,purpose,is_test,recipient,idempotency_key)
 values(v_event,v_contact,p_channel,p_template,'transactional',true,v_addr,'test:'||v_event::text||':'||p_channel)
 returning id into v_out;
 insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'communication.test_send',jsonb_build_object('outbox',v_out,'template',p_template,'channel',p_channel));
 return v_out;
end;$$;
revoke all on function public.landshop_comm_queue_test_send(text,text,text) from public,anon;
grant execute on function public.landshop_comm_queue_test_send(text,text,text) to authenticated;

-- 6. Inbox: one row per contact with their latest conversation activity.
create or replace function public.landshop_comm_inbox(p_filter text default 'all',p_search text default null,p_limit integer default 100)
returns table(contact_id uuid,full_name text,email text,phone text,customer_user_id uuid,product_interest text,assigned_to uuid,
 last_message_at timestamptz,last_message text,last_channel text,last_direction text,unhandled integer,stage text)
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.landshop_automation_require_management();
 return query
 with last as (
  select distinct on (m.contact_id) m.contact_id,m.occurred_at,m.body,m.channel,m.direction
  from public.landshop_comm_messages m order by m.contact_id,m.occurred_at desc
 ), open as (
  select m.contact_id,count(*)::integer n from public.landshop_comm_messages m where m.direction='inbound' and m.handled_at is null group by 1
 ), interest as (
  select distinct on (coalesce(i.contact_id,c2.id)) coalesce(i.contact_id,c2.id) cid,i.product,i.stage
  from public.landshop_customer_interests i left join public.landshop_comm_contacts c2 on c2.customer_user_id=i.customer_user_id
  order by coalesce(i.contact_id,c2.id),i.last_seen_at desc
 )
 select c.id,c.full_name,c.email,c.phone,c.customer_user_id,coalesce(it.product,c.product_interest),c.assigned_to,
  l.occurred_at,left(l.body,160),l.channel,l.direction,coalesce(o.n,0),it.stage
 from public.landshop_comm_contacts c
 left join last l on l.contact_id=c.id left join open o on o.contact_id=c.id left join interest it on it.cid=c.id
 where c.status<>'archived' and c.source<>'test_send'
  and (p_filter='all' or (p_filter='unhandled' and coalesce(o.n,0)>0) or (p_filter='mine' and c.assigned_to=auth.uid()) or (p_filter='conversations' and l.contact_id is not null))
  and (p_search is null or c.full_name ilike '%'||p_search||'%' or c.email ilike '%'||p_search||'%' or c.phone ilike '%'||p_search||'%')
 order by l.occurred_at desc nulls last,c.updated_at desc
 limit least(greatest(p_limit,1),500);
end;$$;
revoke all on function public.landshop_comm_inbox(text,text,integer) from public,anon;
grant execute on function public.landshop_comm_inbox(text,text,integer) to authenticated;

-- 7. Analytics from stored provider events only. Test sends are excluded.
-- Delivery, open (estimate), read, click, reply and conversion are separate.
create or replace function public.landshop_comm_analytics(p_from timestamptz,p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
 perform public.landshop_automation_require_management();
 with o as (
  select x.*,e.product ev_product,coalesce(public.landshop_comm_resolve_product(e.product),'general') product_key,
   exists(select 1 from public.landshop_comm_delivery_events d where d.outbox_id=x.id and d.event_name='opened') opened,
   (x.read_at is not null or exists(select 1 from public.landshop_comm_delivery_events d where d.outbox_id=x.id and d.event_name='read')) was_read,
   (x.first_clicked_at is not null or exists(select 1 from public.landshop_comm_delivery_events d where d.outbox_id=x.id and d.event_name='clicked')) clicked,
   (x.replied_at is not null) replied
  from public.landshop_comm_outbox x join public.landshop_comm_events e on e.id=x.event_id
  where not x.is_test and x.created_at>=p_from and x.created_at<p_to
 ), agg as (
  select channel,product_key,template_id,
   count(*) total,
   count(*) filter (where status in ('queued','retry','leased')) pending,
   count(*) filter (where status in ('accepted','delivered')) sent,
   count(*) filter (where status='delivered' or delivered_at is not null) delivered,
   count(*) filter (where status in ('failed','uncertain')) failed,
   count(*) filter (where status in ('suppressed','cancelled')) skipped,
   count(*) filter (where opened) opened, count(*) filter (where was_read) read,
   count(*) filter (where clicked) clicked, count(*) filter (where replied) replied
  from o group by 1,2,3
 )
 select jsonb_build_object(
  'by_channel',(select coalesce(jsonb_agg(t),'[]') from (select channel,sum(total)::int total,sum(pending)::int pending,sum(sent)::int sent,sum(delivered)::int delivered,sum(failed)::int failed,sum(skipped)::int skipped,sum(opened)::int opened,sum(read)::int read,sum(clicked)::int clicked,sum(replied)::int replied from agg group by 1 order by 1) t),
  'by_product',(select coalesce(jsonb_agg(t),'[]') from (select product_key product,sum(total)::int total,sum(sent)::int sent,sum(delivered)::int delivered,sum(failed)::int failed,sum(clicked)::int clicked,sum(replied)::int replied from agg group by 1 order by 2 desc) t),
  'by_template',(select coalesce(jsonb_agg(t),'[]') from (select a.template_id,max(tp.subject) subject,sum(total)::int total,sum(sent)::int sent,sum(delivered)::int delivered,sum(opened)::int opened,sum(read)::int read,sum(clicked)::int clicked,sum(replied)::int replied,sum(failed)::int failed from agg a left join public.landshop_comm_templates tp on tp.id=a.template_id group by 1 order by sum(clicked)+sum(replied) desc, sum(total) desc limit 50) t),
  'daily',(select coalesce(jsonb_agg(t order by day),'[]') from (select date_trunc('day',created_at at time zone 'Africa/Lagos')::date day,channel,count(*) filter (where status in ('accepted','delivered'))::int sent,count(*) filter (where status in ('failed','uncertain'))::int failed from o group by 1,2) t),
  'applications_generated',(select count(*)::int from public.landshop_comm_events ev where ev.event_type='application_received' and ev.occurred_at>=p_from and ev.occurred_at<p_to
     and exists(select 1 from public.landshop_comm_outbox x2 where x2.contact_id=ev.contact_id and not x2.is_test and x2.status in ('accepted','delivered') and x2.sent_at between ev.occurred_at-interval '14 days' and ev.occurred_at)),
  'applications_total',(select count(*)::int from public.landshop_comm_events ev where ev.event_type='application_received' and ev.occurred_at>=p_from and ev.occurred_at<p_to),
  'conversions',(select count(*)::int from public.landshop_customer_interests i where i.stage='converted' and i.stage_changed_at>=p_from and i.stage_changed_at<p_to),
  'unsubscribes',(select count(*)::int from public.landshop_comm_consents k where k.action='withdrawn' and k.created_at>=p_from and k.created_at<p_to)
    + (select count(*)::int from public.landshop_comm_suppressions s where s.reason in ('unsubscribed','stop_keyword') and s.created_at>=p_from and s.created_at<p_to),
  'funnel',(select coalesce(jsonb_agg(t),'[]') from (select product,stage,count(*)::int n from public.landshop_customer_interests group by 1,2) t),
  'interest_trend',(select coalesce(jsonb_agg(t order by day),'[]') from (select date_trunc('week',e.occurred_at at time zone 'Africa/Lagos')::date day,e.product,count(distinct e.session_id)::int sessions from public.landshop_customer_events e where e.product is not null and e.occurred_at>=p_from and e.occurred_at<p_to group by 1,2) t),
  'failed_runs',(select count(*)::int from public.automation_runs r where r.status='failed' and r.mode<>'rehearsal' and r.started_at>=p_from and r.started_at<p_to),
  'replies_inbound',(select count(*)::int from public.landshop_comm_messages m where m.direction='inbound' and m.occurred_at>=p_from and m.occurred_at<p_to),
  'tracked_sessions',(select count(distinct session_id)::int from public.landshop_customer_events e where e.occurred_at>=p_from and e.occurred_at<p_to)
 ) into v;
 return v;
end;$$;
revoke all on function public.landshop_comm_analytics(timestamptz,timestamptz) from public,anon;
grant execute on function public.landshop_comm_analytics(timestamptz,timestamptz) to authenticated;

-- 8. Unsubscribe by token (link in marketing emails). Called only by the website server (service role).
alter table public.landshop_comm_contacts add column if not exists unsubscribe_token uuid not null default gen_random_uuid();
create unique index if not exists landshop_comm_contacts_unsub_uidx on public.landshop_comm_contacts(unsubscribe_token);
create or replace function public.landshop_comm_unsubscribe(p_token uuid,p_channel text default 'all')
returns boolean language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 if p_channel not in ('email','whatsapp','sms','all') then return false; end if;
 select id into v from public.landshop_comm_contacts where unsubscribe_token=p_token;
 if v is null then return false; end if;
 insert into public.landshop_comm_consents(contact_id,channel,purpose,action,source,evidence)
 values(v,p_channel,'marketing','withdrawn','unsubscribe_link','Customer used the unsubscribe link in a Landshop message');
 insert into public.landshop_comm_events(contact_id,event_type,source_type,source_id,metadata)
 values(v,'opted_out','unsubscribe',gen_random_uuid(),jsonb_build_object('channel',p_channel));
 return true;
end;$$;
revoke all on function public.landshop_comm_unsubscribe(uuid,text) from public;
grant execute on function public.landshop_comm_unsubscribe(uuid,text) to service_role;

-- 9. Tracked link redirect: returns the target and records the click. Website server only (service role).
create or replace function public.landshop_comm_click(p_token text,p_ua_family text default null,p_bot boolean default false)
returns text language plpgsql security definer set search_path='' as $$
declare l public.landshop_comm_links;
begin
 if p_token !~ '^[A-Za-z0-9_-]{16,64}$' then return null; end if;
 select * into l from public.landshop_comm_links where token=p_token;
 if not found then return null; end if;
 insert into public.landshop_comm_link_clicks(link_id,user_agent_family,suspected_bot) values(l.id,left(p_ua_family,60),coalesce(p_bot,false));
 if not coalesce(p_bot,false) then
  update public.landshop_comm_outbox set first_clicked_at=coalesce(first_clicked_at,now()),updated_at=now() where id=l.outbox_id;
  insert into public.landshop_comm_delivery_events(outbox_id,event_name,provider_event_id) values(l.outbox_id,'clicked','link:'||l.id::text)
  on conflict do nothing;
 end if;
 return l.target_url;
end;$$;
revoke all on function public.landshop_comm_click(text,text,boolean) from public;
grant execute on function public.landshop_comm_click(text,text,boolean) to service_role;
