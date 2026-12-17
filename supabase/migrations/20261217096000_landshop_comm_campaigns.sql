-- Campaigns: one message to a chosen segment (product interest, journey stage,
-- recent activity), scheduled, consent-checked and capped. Requires 20261217070000
-- and 20261217080000. Not applied until the owner approves.
--
-- Safety: a campaign is created in test mode. In test mode it queues only to the
-- owner's test recipient list. Live campaigns still pass every dispatcher check:
-- channel switched on, template approved, consent, opt-in and suppression.

create table if not exists public.landshop_comm_campaigns(
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(btrim(name)) between 3 and 120),
 template_id text not null references public.landshop_comm_templates(id) on update cascade,
 channels text[] not null default array['email']::text[]
  check (cardinality(channels) between 1 and 3 and channels <@ array['email','whatsapp','sms']::text[]),
 purpose text not null default 'marketing' check (purpose in ('marketing','transactional')),
 audience jsonb not null default '{}'::jsonb check (jsonb_typeof(audience)='object' and pg_column_size(audience)<=4096),
 mode text not null default 'test' check (mode in ('test','live')),
 state text not null default 'draft' check (state in ('draft','scheduled','sending','sent','cancelled')),
 scheduled_at timestamptz,
 counts jsonb not null default '{}'::jsonb,
 created_by uuid references auth.users(id) on delete set null,
 launched_by uuid references auth.users(id) on delete set null,
 launched_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.landshop_comm_campaigns enable row level security;
revoke all on public.landshop_comm_campaigns from public,anon,authenticated;
grant select,insert,update on public.landshop_comm_campaigns to authenticated;
drop policy if exists landshop_active_account_required on public.landshop_comm_campaigns;
create policy landshop_active_account_required on public.landshop_comm_campaigns as restrictive for all to authenticated
 using ((select public.landshop_my_account_state())='active') with check ((select public.landshop_my_account_state())='active');
drop policy if exists landshop_comm_campaigns_management on public.landshop_comm_campaigns;
create policy landshop_comm_campaigns_management on public.landshop_comm_campaigns for all to authenticated
 using (public.landshop_is_management((select auth.uid())))
 with check (public.landshop_is_management((select auth.uid())) and state in ('draft','cancelled') and mode in ('test','live'));
drop trigger if exists landshop_comm_campaigns_audit on public.landshop_comm_campaigns;
create trigger landshop_comm_campaigns_audit after insert or update or delete on public.landshop_comm_campaigns
 for each row execute function public.landshop_comm_audit_row();

alter table public.landshop_comm_outbox add column if not exists campaign_id uuid references public.landshop_comm_campaigns(id) on delete set null;
create index if not exists landshop_comm_outbox_campaign_idx on public.landshop_comm_outbox(campaign_id) where campaign_id is not null;
alter table public.landshop_comm_outbox drop constraint if exists landshop_comm_outbox_source_ck;
alter table public.landshop_comm_outbox add constraint landshop_comm_outbox_source_ck
 check (rule_id is not null or run_id is not null or campaign_id is not null or is_test);

-- The contacts a segment matches. Shared by the count preview and the launch.
create or replace function public.landshop_comm_campaign_contacts(p_audience jsonb,p_purpose text)
returns table(contact_id uuid,customer_user_id uuid,product text)
language sql stable security definer set search_path='' as $$
 with a as (
  select coalesce(array(select jsonb_array_elements_text(p_audience->'products')),'{}') products,
         coalesce(array(select jsonb_array_elements_text(p_audience->'stages')),'{}') stages,
         coalesce((p_audience->>'min_score')::int,0) min_score,
         nullif(p_audience->>'active_within_days','')::int active_days,
         coalesce((p_audience->>'exclude_recent_days')::int,3) quiet_days,
         coalesce((p_audience->>'include_without_interest')::boolean,false) no_interest
 )
 select distinct on (c.id) c.id,c.customer_user_id,i.product
 from public.landshop_comm_contacts c
 cross join a
 left join public.landshop_customer_interests i
   on (i.contact_id=c.id or (c.customer_user_id is not null and i.customer_user_id=c.customer_user_id))
  and (cardinality(a.products)=0 or i.product=any(a.products))
 where c.status='active' and c.source<>'test_send' and c.email not like 'unknown+%'
  and (p_purpose='transactional' or c.marketing_consent)
  and (i.id is not null or (a.no_interest and cardinality(a.products)=0 and cardinality(a.stages)=0))
  and (cardinality(a.stages)=0 or i.stage=any(a.stages))
  and (i.id is null or i.score>=a.min_score)
  and (a.active_days is null or i.last_seen_at>=now()-make_interval(days=>a.active_days))
  and not exists (select 1 from public.landshop_comm_outbox o where o.contact_id=c.id and o.purpose='marketing'
   and not o.is_test and o.status in ('queued','retry','leased','accepted','delivered') and o.created_at>=now()-make_interval(days=>a.quiet_days))
 order by c.id,i.score desc nulls last
 limit 20000;
$$;
revoke all on function public.landshop_comm_campaign_contacts(jsonb,text) from public,anon,authenticated;
grant execute on function public.landshop_comm_campaign_contacts(jsonb,text) to service_role;

-- Counts only (never names or addresses), for the audience preview.
create or replace function public.landshop_comm_campaign_audience(p_audience jsonb,p_purpose text default 'marketing')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;
begin
 perform public.landshop_automation_require_management();
 select jsonb_build_object(
  'total',count(*),
  'email',count(*) filter (where not public.landshop_comm_is_suppressed('email',c.email,p_purpose)),
  'whatsapp',count(*) filter (where c.whatsapp_opt_in and coalesce(c.whatsapp_phone,c.phone) is not null and not public.landshop_comm_is_suppressed('whatsapp',coalesce(c.whatsapp_phone,c.phone),p_purpose)),
  'sms',count(*) filter (where c.sms_opt_in and c.phone is not null and not public.landshop_comm_is_suppressed('sms',c.phone,p_purpose)),
  'by_product',(select coalesce(jsonb_object_agg(coalesce(p,'none'),n),'{}') from (select x.product p,count(*) n from public.landshop_comm_campaign_contacts(p_audience,p_purpose) x group by 1) s))
 into v
 from public.landshop_comm_campaign_contacts(p_audience,p_purpose) x
 join public.landshop_comm_contacts c on c.id=x.contact_id;
 return v;
end;$$;
revoke all on function public.landshop_comm_campaign_audience(jsonb,text) from public,anon;
grant execute on function public.landshop_comm_campaign_audience(jsonb,text) to authenticated;

-- Launch: queue one message per contact and channel (idempotent), at the scheduled time.
create or replace function public.landshop_comm_campaign_launch(p_campaign uuid,p_when timestamptz default now())
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_user uuid:=public.landshop_automation_require_management(); k public.landshop_comm_campaigns;
 v_tests jsonb; v_rows integer:=0; v_contacts integer:=0; v_ch text; r record; v_event uuid; v_addr text; v_test_contact uuid;
begin
 select * into k from public.landshop_comm_campaigns where id=p_campaign for update;
 if not found then raise exception 'Campaign not found'; end if;
 if k.state not in ('draft','scheduled') then raise exception 'This campaign has already been launched or cancelled'; end if;
 if p_when<now()-interval '5 minutes' or p_when>now()+interval '60 days' then raise exception 'Choose a time between now and 60 days ahead'; end if;
 if not exists(select 1 from public.landshop_comm_templates t where t.id=k.template_id and t.state='approved' and t.channels && k.channels)
  and k.mode='live' then raise exception 'Approve the template (with a version for the chosen channels) before a live campaign'; end if;

 if k.mode='test' then
  select value into v_tests from public.landshop_comm_settings where key='test_recipients';
  foreach v_ch in array k.channels loop
   for v_addr in select jsonb_array_elements_text(case when v_ch='email' then coalesce(v_tests->'email','[]') else coalesce(v_tests->'phone','[]') end) loop
    insert into public.landshop_comm_contacts(email,full_name,phone,source,status,whatsapp_opt_in,sms_opt_in,marketing_consent,consent_at,consent_evidence)
    values(case when v_ch='email' then v_addr else 'test+'||v_addr||'@landshopnigeria.com' end,'Test Recipient',case when v_ch='email' then null else v_addr end,
     'test_send','active',v_ch='whatsapp',v_ch='sms',true,now(),'Owner-approved test recipient list entry')
    on conflict(email) do update set updated_at=now() returning id into v_test_contact;
    insert into public.landshop_comm_events(contact_id,event_type,product,source_type,source_id,metadata,engine_processed_at)
    values(v_test_contact,'campaign_send',null,'campaign',md5(p_campaign::text||v_test_contact::text||v_ch)::uuid,
     jsonb_build_object('campaign',k.name,'plan','Test plan','property','Test property','application_ref','LS-TEST-0001'),now())
    on conflict(source_type,source_id,event_type) do update set occurred_at=now() returning id into v_event;
    insert into public.landshop_comm_outbox(event_id,contact_id,channel,template_id,purpose,is_test,campaign_id,available_at,idempotency_key)
    values(v_event,v_test_contact,v_ch,k.template_id,k.purpose,true,p_campaign,p_when,'campaign:'||p_campaign::text||':'||v_test_contact::text||':'||v_ch)
    on conflict do nothing;
    get diagnostics v_contacts=row_count; v_rows:=v_rows+v_contacts;
   end loop;
  end loop;
 else
  for r in select x.contact_id,x.customer_user_id,x.product from public.landshop_comm_campaign_contacts(k.audience,k.purpose) x loop
   insert into public.landshop_comm_events(contact_id,customer_user_id,event_type,product,source_type,source_id,metadata,engine_processed_at)
   values(r.contact_id,r.customer_user_id,'campaign_send',r.product,'campaign',md5(p_campaign::text||r.contact_id::text)::uuid,jsonb_build_object('campaign',k.name),now())
   on conflict(source_type,source_id,event_type) do nothing returning id into v_event;
   if v_event is null then continue; end if;
   v_contacts:=v_contacts+1;
   foreach v_ch in array k.channels loop
    insert into public.landshop_comm_outbox(event_id,contact_id,channel,template_id,purpose,is_test,campaign_id,available_at,idempotency_key)
    values(v_event,r.contact_id,v_ch,k.template_id,k.purpose,false,p_campaign,p_when,'campaign:'||p_campaign::text||':'||r.contact_id::text||':'||v_ch)
    on conflict do nothing;
    v_rows:=v_rows+1;
   end loop;
  end loop;
 end if;
 update public.landshop_comm_campaigns set state=case when p_when>now()+interval '1 minute' then 'scheduled' else 'sending' end,
  scheduled_at=p_when,launched_by=v_user,launched_at=now(),updated_at=now(),
  counts=jsonb_build_object('queued',v_rows,'contacts',case when k.mode='test' then null else v_contacts end)
 where id=p_campaign returning * into k;
 insert into public.audit_events(actor_id,event_type,metadata)
 values(v_user,'communication.campaign_launch',jsonb_build_object('campaign',p_campaign,'mode',k.mode,'queued',v_rows));
 return k.counts||jsonb_build_object('state',k.state);
end;$$;
revoke all on function public.landshop_comm_campaign_launch(uuid,timestamptz) from public,anon;
grant execute on function public.landshop_comm_campaign_launch(uuid,timestamptz) to authenticated;

create or replace function public.landshop_comm_campaign_cancel(p_campaign uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare v_user uuid:=public.landshop_automation_require_management(); n integer;
begin
 update public.landshop_comm_outbox set status='cancelled',cancelled_reason='campaign_cancelled',updated_at=now()
 where campaign_id=p_campaign and status in ('queued','retry');
 get diagnostics n=row_count;
 update public.landshop_comm_campaigns set state='cancelled',updated_at=now() where id=p_campaign and state in ('draft','scheduled','sending');
 insert into public.audit_events(actor_id,event_type,metadata) values(v_user,'communication.campaign_cancel',jsonb_build_object('campaign',p_campaign,'cancelled',n));
 return n;
end;$$;
revoke all on function public.landshop_comm_campaign_cancel(uuid) from public,anon;
grant execute on function public.landshop_comm_campaign_cancel(uuid) to authenticated;

-- The dispatcher also sends campaign rows (live campaigns only outside test runs).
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
  left join public.landshop_comm_campaigns k on k.id=o.campaign_id
  where o.status in ('queued','retry') and o.available_at<=now() and o.attempts<5
    and o.channel=any(p_channels) and o.is_test=p_test
    and (p_test or (h.enabled and t.state='approved'))
    and (
      (o.rule_id is not null and r.enabled)
      or (o.run_id is not null and ar.status not in ('cancelled','failed') and w.state='active' and (ar.mode='live' or p_test))
      or (o.campaign_id is not null and k.state in ('scheduled','sending') and (k.mode='live' or p_test))
      or (p_test and o.rule_id is null and o.run_id is null and o.campaign_id is null)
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

-- Mark campaigns sent once nothing is left to send.
create or replace function public.landshop_comm_campaign_settle()
returns integer language sql security definer set search_path='' as $$
 with done as (
  update public.landshop_comm_campaigns k set state='sent',updated_at=now(),
   counts=k.counts||(select jsonb_build_object('accepted',count(*) filter (where o.status in ('accepted','delivered')),
     'delivered',count(*) filter (where o.status='delivered' or o.delivered_at is not null),'failed',count(*) filter (where o.status in ('failed','uncertain')),
     'skipped',count(*) filter (where o.status in ('suppressed','cancelled'))) from public.landshop_comm_outbox o where o.campaign_id=k.id)
  where k.state in ('scheduled','sending') and k.scheduled_at<=now()
   and not exists(select 1 from public.landshop_comm_outbox o where o.campaign_id=k.id and o.status in ('queued','retry','leased'))
  returning 1)
 select count(*)::int from done;
$$;
revoke all on function public.landshop_comm_campaign_settle() from public,anon,authenticated;
grant execute on function public.landshop_comm_campaign_settle() to service_role;
