-- Landshop communication & behavioural automation engine: Phase 1 foundation.
-- Owner approved the architecture map on 17 Dec 2026 (Phase 1 only).
--
-- ADDITIVE ONLY. This migration sends nothing, switches nothing on and changes
-- no existing behaviour:
--  * all three channels stay disabled in landshop_comm_channels,
--  * existing triggers, rules, templates and the dispatcher keep working as before,
--  * new tables are empty except for the product catalogue and proposed default
--    settings (quiet hours / frequency caps), which the owner can change in the
--    Automation Centre.
--
-- It extends the existing landshop_comm_* and automation_* tables instead of
-- duplicating them, and adds only what is missing:
--   landshop_comm_products / _product_aliases  product catalogue + resolver
--   landshop_customer_events                    behavioural events (anonymous or identified)
--   landshop_customer_interests                 one row per customer per product
--   landshop_comm_consents                      append-only consent ledger
--   landshop_comm_suppressions                  suppression list
--   landshop_comm_messages                      unified conversation log (inbox)
--   landshop_comm_assignments                   customer -> adviser
--   landshop_comm_links / _link_clicks          tracked links
--   landshop_comm_webhook_receipts              idempotent webhook receipts
--   landshop_comm_template_versions             template history
--   landshop_automation_triggers                event -> workflow index
--   landshop_comm_settings                      engine settings

-- ---------------------------------------------------------------------------
-- 0. Generic audit trigger (rows keyed by id or key)
-- ---------------------------------------------------------------------------
create or replace function public.landshop_comm_audit_row()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_row jsonb;
begin
 v_row:=case when TG_OP='DELETE' then to_jsonb(OLD) else to_jsonb(NEW) end;
 if auth.uid() is not null then
  insert into public.audit_events(actor_id,event_type,metadata)
  values(auth.uid(),'communication.'||lower(TG_OP),
   jsonb_build_object('entity',TG_TABLE_NAME,'record_id',coalesce(v_row->>'id',v_row->>'key')));
 end if;
 return case when TG_OP='DELETE' then OLD else NEW end;
end;$$;
revoke all on function public.landshop_comm_audit_row() from public,anon,authenticated;

-- ---------------------------------------------------------------------------
-- 1. Product catalogue and resolver
-- ---------------------------------------------------------------------------
create table if not exists public.landshop_comm_products(
 key text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
 label text not null check (char_length(label) between 2 and 60),
 description text check (description is null or char_length(description)<=400),
 sort_order integer not null default 100,
 active boolean not null default true,
 updated_at timestamptz not null default now()
);
insert into public.landshop_comm_products(key,label,description,sort_order) values
 ('develop','Develop','Land and house subscriptions (Develop land, Develop house).',10),
 ('incubate','Incubate','Incubate investment subscriptions.',20),
 ('grow','Grow','Grow journey. Mapping to forms awaits owner confirmation.',30),
 ('mortgage','Mortgage','Beta Mortgage and Mortgage Xtra.',40),
 ('property','Property and projects','Property, estate and project enquiries and inspections.',50),
 ('general','General enquiries','Anything not tied to one product.',60)
on conflict(key) do nothing;

-- Maps raw values seen in the system (application kinds, form slugs, contact
-- topics, page sections) to a product. Editable by management.
create table if not exists public.landshop_comm_product_aliases(
 alias text primary key check (alias = lower(btrim(alias)) and char_length(alias) between 2 and 80),
 product text not null references public.landshop_comm_products(key) on update cascade,
 note text check (note is null or char_length(note)<=200),
 updated_at timestamptz not null default now()
);
insert into public.landshop_comm_product_aliases(alias,product,note) values
 ('develop','develop',null),('develop_land','develop','application kind'),('develop_house','develop','application kind'),
 ('develop-land','develop','form slug'),('develop-house','develop','form slug'),
 ('incubate','incubate',null),('incubate-investment','incubate','form slug'),
 ('grow','grow',null),
 ('mortgage','mortgage',null),('beta_mortgage','mortgage','application kind'),('mortgage_xtra','mortgage','application kind'),
 ('beta-mortgage','mortgage','form slug'),('mortgage-xtra','mortgage','form slug'),('mortgage guidance','mortgage','contact topic'),
 ('mortgage-xtra-inspection','mortgage','form slug'),
 ('inspection','property','application kind'),('develop-inspection','property','form slug'),
 ('property','property',null),('projects','property',null),('estates','property',null),
 ('other','general','contact topic'),('general','general',null)
on conflict(alias) do nothing;

create or replace function public.landshop_comm_resolve_product(p_value text)
returns text language sql stable security definer set search_path='' as $$
 select coalesce(
  (select a.product from public.landshop_comm_product_aliases a where a.alias=lower(btrim(p_value))),
  (select p.key from public.landshop_comm_products p where p.key=lower(btrim(p_value))));
$$;
revoke all on function public.landshop_comm_resolve_product(text) from public,anon;
grant execute on function public.landshop_comm_resolve_product(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Extend existing tables
-- ---------------------------------------------------------------------------
-- 2a. Channels: non-secret configuration and connection status. Secrets never
-- live in the database; they stay in server-side settings.
alter table public.landshop_comm_channels
 add column if not exists config jsonb not null default '{}'::jsonb,
 add column if not exists connection_status text not null default 'not_configured',
 add column if not exists last_checked_at timestamptz,
 add column if not exists last_check_message text;
do $$ begin
 alter table public.landshop_comm_channels add constraint landshop_comm_channels_status_ck
  check (connection_status in ('not_configured','configured','verified','error'));
 alter table public.landshop_comm_channels add constraint landshop_comm_channels_config_ck
  check (jsonb_typeof(config)='object' and pg_column_size(config)<=4096
   and not (config::text ~* '(token|secret|password|api_?key|private)'));
 alter table public.landshop_comm_channels add constraint landshop_comm_channels_msg_ck
  check (last_check_message is null or char_length(last_check_message)<=240);
exception when duplicate_object then null; end $$;

-- 2b. Contacts: link to the customer account, timezone, assignment, activity.
alter table public.landshop_comm_contacts
 add column if not exists customer_user_id uuid references auth.users(id) on delete set null,
 add column if not exists timezone text not null default 'Africa/Lagos',
 add column if not exists preferred_channel text,
 add column if not exists whatsapp_phone text,
 add column if not exists assigned_to uuid references auth.users(id) on delete set null,
 add column if not exists last_inbound_at timestamptz,
 add column if not exists last_outbound_at timestamptz,
 add column if not exists unsubscribed_at timestamptz;
do $$ begin
 alter table public.landshop_comm_contacts add constraint landshop_comm_contacts_tz_ck
  check (char_length(timezone) between 3 and 64 and timezone ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+)*$');
 alter table public.landshop_comm_contacts add constraint landshop_comm_contacts_pref_ck
  check (preferred_channel is null or preferred_channel in ('email','whatsapp','sms'));
 alter table public.landshop_comm_contacts add constraint landshop_comm_contacts_wa_ck
  check (whatsapp_phone is null or whatsapp_phone ~ '^[1-9][0-9]{7,14}$');
exception when duplicate_object then null; end $$;
create unique index if not exists landshop_comm_contacts_customer_uidx
 on public.landshop_comm_contacts(customer_user_id) where customer_user_id is not null;
create index if not exists landshop_comm_contacts_assigned_idx
 on public.landshop_comm_contacts(assigned_to) where assigned_to is not null;

-- Backfill the account link for contacts whose email matches a Supabase account.
update public.landshop_comm_contacts c set customer_user_id=u.id
from auth.users u
where c.customer_user_id is null and lower(btrim(u.email))=c.email
 and not exists(select 1 from public.landshop_comm_contacts x where x.customer_user_id=u.id);

-- 2c. Templates: email design blocks, preview text, WhatsApp approval, versioning.
alter table public.landshop_comm_templates
 add column if not exists preview_text text,
 add column if not exists email_design jsonb not null default '{}'::jsonb,
 add column if not exists product text references public.landshop_comm_products(key) on update cascade,
 add column if not exists category text not null default 'transactional',
 add column if not exists channels text[] not null default array['email','whatsapp','sms']::text[],
 add column if not exists whatsapp_template_name text,
 add column if not exists whatsapp_language text not null default 'en',
 add column if not exists whatsapp_approval text not null default 'not_submitted',
 add column if not exists version integer not null default 1,
 add column if not exists archived_at timestamptz;
do $$ begin
 alter table public.landshop_comm_templates add constraint landshop_comm_templates_preview_ck
  check (preview_text is null or char_length(preview_text)<=200);
 alter table public.landshop_comm_templates add constraint landshop_comm_templates_design_ck
  check (jsonb_typeof(email_design)='object' and pg_column_size(email_design)<=32768);
 alter table public.landshop_comm_templates add constraint landshop_comm_templates_category_ck
  check (category in ('transactional','marketing'));
 alter table public.landshop_comm_templates add constraint landshop_comm_templates_channels_ck
  check (channels <@ array['email','whatsapp','sms']::text[] and cardinality(channels)>=1);
 alter table public.landshop_comm_templates add constraint landshop_comm_templates_wa_name_ck
  check (whatsapp_template_name is null or whatsapp_template_name ~ '^[a-z0-9_]{3,120}$');
 alter table public.landshop_comm_templates add constraint landshop_comm_templates_wa_lang_ck
  check (whatsapp_language ~ '^[a-z]{2}(_[A-Z]{2})?$');
 alter table public.landshop_comm_templates add constraint landshop_comm_templates_wa_approval_ck
  check (whatsapp_approval in ('not_submitted','pending','approved','rejected','paused','disabled'));
 alter table public.landshop_comm_templates add constraint landshop_comm_templates_sms_len_ck
  check (char_length(sms)<=918);
exception when duplicate_object then null; end $$;

create table if not exists public.landshop_comm_template_versions(
 id uuid primary key default gen_random_uuid(),
 template_id text not null references public.landshop_comm_templates(id) on delete cascade on update cascade,
 version integer not null check (version>=1),
 snapshot jsonb not null check (pg_column_size(snapshot)<=65536),
 edited_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(template_id,version)
);
create or replace function public.landshop_comm_template_version()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (to_jsonb(NEW)-'edited_at'-'edited_by'-'version'-'change_note')
    is distinct from (to_jsonb(OLD)-'edited_at'-'edited_by'-'version'-'change_note') then
  insert into public.landshop_comm_template_versions(template_id,version,snapshot,edited_by)
  values(OLD.id,OLD.version,to_jsonb(OLD),OLD.edited_by)
  on conflict(template_id,version) do nothing;
  NEW.version:=OLD.version+1;
  NEW.edited_at:=now();
  NEW.edited_by:=coalesce(auth.uid(),NEW.edited_by);
 end if;
 return NEW;
end;$$;
revoke all on function public.landshop_comm_template_version() from public,anon,authenticated;
drop trigger if exists landshop_comm_template_version on public.landshop_comm_templates;
create trigger landshop_comm_template_version before update on public.landshop_comm_templates
 for each row execute function public.landshop_comm_template_version();

-- 2d. Outbox: workflow-originated messages, rendered snapshot, idempotency,
-- separate timestamps for each fact (accepted, delivered, read, clicked, replied).
-- rule_id becomes optional because workflow sends have no delivery rule. The
-- existing claim function still inner-joins rules, so workflow rows are not
-- dispatched until Phase 3 replaces it.
alter table public.landshop_comm_outbox alter column rule_id drop not null;
alter table public.landshop_comm_outbox
 add column if not exists run_id uuid references public.automation_runs(id) on delete set null,
 add column if not exists node_id text,
 add column if not exists idempotency_key text,
 add column if not exists recipient text,
 add column if not exists rendered jsonb,
 add column if not exists sent_at timestamptz,
 add column if not exists read_at timestamptz,
 add column if not exists first_clicked_at timestamptz,
 add column if not exists replied_at timestamptz,
 add column if not exists failed_at timestamptz,
 add column if not exists failure_reason text,
 add column if not exists cancelled_reason text,
 add column if not exists is_test boolean not null default false;
do $$ begin
 alter table public.landshop_comm_outbox add constraint landshop_comm_outbox_source_ck
  check (rule_id is not null or run_id is not null or is_test);
 alter table public.landshop_comm_outbox add constraint landshop_comm_outbox_idem_ck
  check (idempotency_key is null or char_length(idempotency_key) between 8 and 200);
 alter table public.landshop_comm_outbox add constraint landshop_comm_outbox_node_ck
  check (node_id is null or node_id ~ '^[A-Za-z0-9_-]{1,40}$');
 alter table public.landshop_comm_outbox add constraint landshop_comm_outbox_recipient_ck
  check (recipient is null or char_length(recipient)<=254);
 alter table public.landshop_comm_outbox add constraint landshop_comm_outbox_rendered_ck
  check (rendered is null or (jsonb_typeof(rendered)='object' and pg_column_size(rendered)<=65536));
 alter table public.landshop_comm_outbox add constraint landshop_comm_outbox_reason_ck
  check ((failure_reason is null or char_length(failure_reason)<=240)
   and (cancelled_reason is null or char_length(cancelled_reason)<=120));
exception when duplicate_object then null; end $$;
create unique index if not exists landshop_comm_outbox_idem_uidx
 on public.landshop_comm_outbox(idempotency_key) where idempotency_key is not null;
create index if not exists landshop_comm_outbox_run_idx
 on public.landshop_comm_outbox(run_id) where run_id is not null;
create index if not exists landshop_comm_outbox_recent_idx
 on public.landshop_comm_outbox(created_at desc);

-- 2e. Delivery events: allow every distinct fact, keep a small safe payload.
alter table public.landshop_comm_delivery_events drop constraint if exists landshop_comm_delivery_events_event_name_check;
alter table public.landshop_comm_delivery_events add constraint landshop_comm_delivery_events_event_name_check
 check (event_name in ('queued','sent','accepted','delivered','read','opened','clicked','replied',
  'bounced','complained','unsubscribed','failed','retry','cancelled','suppressed','unknown'));
alter table public.landshop_comm_delivery_events
 add column if not exists detail jsonb;
do $$ begin
 alter table public.landshop_comm_delivery_events add constraint landshop_comm_delivery_events_detail_ck
  check (detail is null or (jsonb_typeof(detail)='object' and pg_column_size(detail)<=2048));
exception when duplicate_object then null; end $$;
create index if not exists landshop_comm_delivery_events_time_idx
 on public.landshop_comm_delivery_events(occurred_at desc);

-- 2f. Workflows and runs.
alter table public.automation_workflows
 add column if not exists category text not null default 'journey',
 add column if not exists product text references public.landshop_comm_products(key) on update cascade,
 add column if not exists entry_limit text not null default 'once_per_product',
 add column if not exists settings jsonb not null default '{}'::jsonb,
 add column if not exists responsible_role text,
 add column if not exists activated_at timestamptz,
 add column if not exists paused_at timestamptz,
 add column if not exists duplicated_from uuid references public.automation_workflows(id) on delete set null;
do $$ begin
 alter table public.automation_workflows add constraint automation_workflows_category_ck
  check (category in ('journey','transactional','marketing','servicing'));
 alter table public.automation_workflows add constraint automation_workflows_entry_ck
  check (entry_limit in ('once','once_per_product','every_time'));
 alter table public.automation_workflows add constraint automation_workflows_settings_ck
  check (jsonb_typeof(settings)='object' and pg_column_size(settings)<=8192);
exception when duplicate_object then null; end $$;

alter table public.automation_runs
 add column if not exists mode text not null default 'rehearsal',
 add column if not exists contact_id uuid references public.landshop_comm_contacts(id) on delete set null,
 add column if not exists customer_user_id uuid references auth.users(id) on delete set null,
 add column if not exists product text references public.landshop_comm_products(key) on update cascade,
 add column if not exists trigger_event_id uuid references public.landshop_comm_events(id) on delete set null,
 add column if not exists current_node text,
 add column if not exists waiting_until timestamptz,
 add column if not exists cancel_reason text,
 add column if not exists enrollment_key text,
 add column if not exists updated_at timestamptz not null default now();
do $$ begin
 alter table public.automation_runs add constraint automation_runs_mode_ck
  check (mode in ('rehearsal','test','live'));
 alter table public.automation_runs add constraint automation_runs_cancel_ck
  check (cancel_reason is null or char_length(cancel_reason)<=120);
exception when duplicate_object then null; end $$;
create unique index if not exists automation_runs_enrollment_uidx
 on public.automation_runs(enrollment_key) where enrollment_key is not null;
create index if not exists automation_runs_contact_idx
 on public.automation_runs(contact_id,started_at desc) where contact_id is not null;
create index if not exists automation_runs_waiting_idx
 on public.automation_runs(waiting_until) where status='waiting';
create index if not exists automation_runs_trigger_event_idx
 on public.automation_runs(trigger_event_id) where trigger_event_id is not null;

-- ---------------------------------------------------------------------------
-- 3. New tables
-- ---------------------------------------------------------------------------
-- 3a. Workflow trigger index (maintained when a workflow is activated).
create table if not exists public.landshop_automation_triggers(
 id uuid primary key default gen_random_uuid(),
 workflow_id uuid not null references public.automation_workflows(id) on delete cascade,
 node_id text not null check (node_id ~ '^[A-Za-z0-9_-]{1,40}$'),
 event_type text not null check (event_type ~ '^[a-z][a-z0-9_.]{2,79}$'),
 product text references public.landshop_comm_products(key) on update cascade,
 conditions jsonb not null default '{}'::jsonb check (jsonb_typeof(conditions)='object' and pg_column_size(conditions)<=4096),
 enabled boolean not null default false,
 created_at timestamptz not null default now(),
 unique(workflow_id,node_id)
);
create index if not exists landshop_automation_triggers_match_idx
 on public.landshop_automation_triggers(event_type,product) where enabled;

-- 3b. Behavioural events. Anonymous rows carry only a random session id.
create table if not exists public.landshop_customer_events(
 id bigint generated always as identity primary key,
 session_id text not null check (session_id ~ '^[A-Za-z0-9_-]{16,64}$'),
 customer_user_id uuid references auth.users(id) on delete set null,
 contact_id uuid references public.landshop_comm_contacts(id) on delete set null,
 event_name text not null check (event_name ~ '^[a-z][a-z0-9_]{2,40}$'),
 product text references public.landshop_comm_products(key) on update cascade,
 app text not null default 'website' check (app in ('website','portal','dashboard','server')),
 page_path text check (page_path is null or (char_length(page_path)<=300 and page_path ~ '^/')),
 referrer_host text check (referrer_host is null or referrer_host ~ '^[a-z0-9.-]{1,120}$'),
 properties jsonb not null default '{}'::jsonb check (jsonb_typeof(properties)='object' and pg_column_size(properties)<=2048),
 occurred_at timestamptz not null default now(),
 received_at timestamptz not null default now()
);
create index if not exists landshop_customer_events_session_idx on public.landshop_customer_events(session_id,occurred_at desc);
create index if not exists landshop_customer_events_user_idx on public.landshop_customer_events(customer_user_id,occurred_at desc) where customer_user_id is not null;
create index if not exists landshop_customer_events_contact_idx on public.landshop_customer_events(contact_id,occurred_at desc) where contact_id is not null;
create index if not exists landshop_customer_events_name_idx on public.landshop_customer_events(event_name,occurred_at desc);
create index if not exists landshop_customer_events_product_idx on public.landshop_customer_events(product,occurred_at desc) where product is not null;

-- 3c. Product interest: one row per identified customer per product.
create table if not exists public.landshop_customer_interests(
 id uuid primary key default gen_random_uuid(),
 customer_user_id uuid references auth.users(id) on delete cascade,
 contact_id uuid references public.landshop_comm_contacts(id) on delete cascade,
 product text not null references public.landshop_comm_products(key) on update cascade,
 stage text not null default 'explored'
  check (stage in ('explored','engaged','started','submitted','stalled','converted','closed')),
 score integer not null default 0 check (score between 0 and 100),
 signals integer not null default 0 check (signals>=0),
 last_event text,
 first_seen_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 stage_changed_at timestamptz not null default now(),
 check (customer_user_id is not null or contact_id is not null)
);
create unique index if not exists landshop_customer_interests_user_uidx
 on public.landshop_customer_interests(customer_user_id,product) where customer_user_id is not null;
create unique index if not exists landshop_customer_interests_contact_uidx
 on public.landshop_customer_interests(contact_id,product) where contact_id is not null and customer_user_id is null;
create index if not exists landshop_customer_interests_stage_idx
 on public.landshop_customer_interests(product,stage,last_seen_at desc);

-- 3d. Consent ledger (append-only). Applying a row updates the contact flags.
create table if not exists public.landshop_comm_consents(
 id uuid primary key default gen_random_uuid(),
 contact_id uuid not null references public.landshop_comm_contacts(id) on delete cascade,
 channel text not null check (channel in ('email','whatsapp','sms','all')),
 purpose text not null check (purpose in ('marketing','transactional')),
 action text not null check (action in ('granted','withdrawn')),
 source text not null check (char_length(source) between 3 and 80),
 evidence text not null check (char_length(btrim(evidence)) between 12 and 500),
 actor_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists landshop_comm_consents_contact_idx on public.landshop_comm_consents(contact_id,created_at desc);

create or replace function public.landshop_comm_apply_consent()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_on boolean:=NEW.action='granted';
begin
 if NEW.purpose='marketing' then
  update public.landshop_comm_contacts c set
   marketing_consent=case when NEW.channel in ('email','all') then v_on else c.marketing_consent end,
   whatsapp_opt_in=case when NEW.channel in ('whatsapp','all') then v_on else c.whatsapp_opt_in end,
   sms_opt_in=case when NEW.channel in ('sms','all') then v_on else c.sms_opt_in end,
   consent_at=case when v_on then NEW.created_at else c.consent_at end,
   consent_evidence=case when v_on then left(NEW.evidence,500) else c.consent_evidence end,
   unsubscribed_at=case when not v_on and NEW.channel in ('email','all') then NEW.created_at
                        when v_on and NEW.channel in ('email','all') then null else c.unsubscribed_at end,
   updated_at=now()
  where c.id=NEW.contact_id;
 elsif NEW.channel in ('whatsapp','sms') then
  -- Transactional permission for WhatsApp/SMS (e.g. account and application notices).
  update public.landshop_comm_contacts c set
   whatsapp_opt_in=case when NEW.channel='whatsapp' then v_on else c.whatsapp_opt_in end,
   sms_opt_in=case when NEW.channel='sms' then v_on else c.sms_opt_in end,
   consent_at=case when v_on then NEW.created_at else c.consent_at end,
   consent_evidence=case when v_on then left(NEW.evidence,500) else c.consent_evidence end,
   updated_at=now()
  where c.id=NEW.contact_id;
 end if;
 return NEW;
end;$$;
create or replace function public.landshop_comm_append_only()
returns trigger language plpgsql set search_path='' as $$
begin raise exception '% is append-only',TG_TABLE_NAME using errcode='42501'; end;$$;
revoke all on function public.landshop_comm_apply_consent() from public,anon,authenticated;
revoke all on function public.landshop_comm_append_only() from public,anon,authenticated;
drop trigger if exists landshop_comm_apply_consent on public.landshop_comm_consents;
create trigger landshop_comm_apply_consent after insert on public.landshop_comm_consents
 for each row execute function public.landshop_comm_apply_consent();
drop trigger if exists landshop_comm_consents_append_only on public.landshop_comm_consents;
create trigger landshop_comm_consents_append_only before update on public.landshop_comm_consents
 for each row execute function public.landshop_comm_append_only();

-- 3e. Suppression list.
create table if not exists public.landshop_comm_suppressions(
 id uuid primary key default gen_random_uuid(),
 channel text not null check (channel in ('email','whatsapp','sms')),
 address text not null check (char_length(address) between 5 and 254),
 scope text not null default 'marketing' check (scope in ('marketing','all')),
 reason text not null check (reason in ('unsubscribed','stop_keyword','hard_bounce','complaint','invalid','manual')),
 source text check (source is null or char_length(source)<=80),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 lifted_at timestamptz,
 lifted_by uuid references auth.users(id) on delete set null,
 check ((channel='email' and address=lower(btrim(address)) and address like '%@%')
     or (channel in ('whatsapp','sms') and address ~ '^[1-9][0-9]{7,14}$'))
);
create unique index if not exists landshop_comm_suppressions_active_uidx
 on public.landshop_comm_suppressions(channel,address,scope) where lifted_at is null;

create or replace function public.landshop_comm_is_suppressed(p_channel text,p_address text,p_purpose text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.landshop_comm_suppressions s
  where s.channel=p_channel and s.lifted_at is null
   and s.address=case when p_channel='email' then lower(btrim(p_address)) else regexp_replace(coalesce(p_address,''),'[^0-9]','','g') end
   and (s.scope='all' or p_purpose='marketing'));
$$;
revoke all on function public.landshop_comm_is_suppressed(text,text,text) from public,anon,authenticated;
grant execute on function public.landshop_comm_is_suppressed(text,text,text) to service_role;

-- 3f. Unified conversation log (inbox): inbound replies, outbound copies,
-- manual calls and internal notes.
create table if not exists public.landshop_comm_messages(
 id uuid primary key default gen_random_uuid(),
 contact_id uuid not null references public.landshop_comm_contacts(id) on delete cascade,
 channel text not null check (channel in ('email','whatsapp','sms','call','note')),
 direction text not null check (direction in ('inbound','outbound','internal')),
 outbox_id uuid references public.landshop_comm_outbox(id) on delete set null,
 provider_message_id text check (provider_message_id is null or char_length(provider_message_id)<=180),
 in_reply_to uuid references public.landshop_comm_messages(id) on delete set null,
 body text not null default '' check (char_length(body)<=4096),
 attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments)='array' and pg_column_size(attachments)<=4096),
 call_outcome text check (call_outcome is null or call_outcome in ('answered','no_answer','busy','voicemail','wrong_number','callback_requested')),
 call_duration_seconds integer check (call_duration_seconds is null or call_duration_seconds between 0 and 86400),
 status text not null default 'recorded' check (status in ('recorded','queued','sending','sent','delivered','read','failed')),
 author_id uuid references auth.users(id) on delete set null,
 handled_at timestamptz,
 occurred_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 check (channel<>'call' or direction='outbound' or direction='inbound'),
 check (direction<>'internal' or channel='note')
);
create unique index if not exists landshop_comm_messages_provider_uidx
 on public.landshop_comm_messages(channel,provider_message_id) where provider_message_id is not null;
create index if not exists landshop_comm_messages_contact_idx on public.landshop_comm_messages(contact_id,occurred_at desc);
create index if not exists landshop_comm_messages_unhandled_idx
 on public.landshop_comm_messages(occurred_at desc) where direction='inbound' and handled_at is null;

create or replace function public.landshop_comm_on_message()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if NEW.direction='inbound' then
  update public.landshop_comm_contacts set last_inbound_at=greatest(coalesce(last_inbound_at,NEW.occurred_at),NEW.occurred_at),updated_at=now()
  where id=NEW.contact_id;
  if NEW.outbox_id is not null then
   update public.landshop_comm_outbox set replied_at=coalesce(replied_at,NEW.occurred_at),updated_at=now() where id=NEW.outbox_id;
  end if;
 elsif NEW.direction='outbound' then
  update public.landshop_comm_contacts set last_outbound_at=greatest(coalesce(last_outbound_at,NEW.occurred_at),NEW.occurred_at),updated_at=now()
  where id=NEW.contact_id;
 end if;
 return NEW;
end;$$;
revoke all on function public.landshop_comm_on_message() from public,anon,authenticated;
drop trigger if exists landshop_comm_on_message on public.landshop_comm_messages;
create trigger landshop_comm_on_message after insert on public.landshop_comm_messages
 for each row execute function public.landshop_comm_on_message();

-- 3g. Adviser assignments (history kept; one active per contact and product).
create table if not exists public.landshop_comm_assignments(
 id uuid primary key default gen_random_uuid(),
 contact_id uuid not null references public.landshop_comm_contacts(id) on delete cascade,
 assignee_id uuid not null references auth.users(id) on delete cascade,
 product text references public.landshop_comm_products(key) on update cascade,
 note text check (note is null or char_length(note)<=300),
 assigned_by uuid references auth.users(id) on delete set null,
 assigned_at timestamptz not null default now(),
 ended_at timestamptz
);
create unique index if not exists landshop_comm_assignments_active_uidx
 on public.landshop_comm_assignments(contact_id,coalesce(product,'*')) where ended_at is null;
create index if not exists landshop_comm_assignments_assignee_idx
 on public.landshop_comm_assignments(assignee_id) where ended_at is null;

-- 3h. Tracked links and clicks. Clicks from link scanners are flagged, not hidden.
create table if not exists public.landshop_comm_links(
 id uuid primary key default gen_random_uuid(),
 outbox_id uuid not null references public.landshop_comm_outbox(id) on delete cascade,
 token text not null unique check (token ~ '^[A-Za-z0-9_-]{16,64}$'),
 target_url text not null check (char_length(target_url)<=1000 and target_url ~ '^https://([a-z0-9-]+[.])*landshopnigeria[.]com(/|$)'),
 label text check (label is null or char_length(label)<=80),
 created_at timestamptz not null default now()
);
create index if not exists landshop_comm_links_outbox_idx on public.landshop_comm_links(outbox_id);
create table if not exists public.landshop_comm_link_clicks(
 id bigint generated always as identity primary key,
 link_id uuid not null references public.landshop_comm_links(id) on delete cascade,
 clicked_at timestamptz not null default now(),
 user_agent_family text check (user_agent_family is null or char_length(user_agent_family)<=60),
 suspected_bot boolean not null default false
);
create index if not exists landshop_comm_link_clicks_link_idx on public.landshop_comm_link_clicks(link_id,clicked_at);

-- 3i. Webhook receipts: one row per provider event, so retries are idempotent.
-- Stores a hash of the payload, never the payload itself.
create table if not exists public.landshop_comm_webhook_receipts(
 id uuid primary key default gen_random_uuid(),
 provider text not null check (provider in ('postmark','meta_cloud','termii','other')),
 provider_event_id text not null check (char_length(provider_event_id) between 1 and 200),
 event_type text check (event_type is null or char_length(event_type)<=60),
 signature_valid boolean not null,
 payload_sha256 text check (payload_sha256 is null or payload_sha256 ~ '^[a-f0-9]{64}$'),
 outcome text not null default 'received' check (outcome in ('received','processed','ignored','rejected','error')),
 error text check (error is null or char_length(error)<=240),
 received_at timestamptz not null default now(),
 processed_at timestamptz,
 unique(provider,provider_event_id)
);
create index if not exists landshop_comm_webhook_receipts_time_idx on public.landshop_comm_webhook_receipts(received_at desc);

-- 3j. Engine settings (proposed defaults; owner adjusts in the Automation Centre).
create table if not exists public.landshop_comm_settings(
 key text primary key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
 value jsonb not null check (pg_column_size(value)<=8192),
 description text check (description is null or char_length(description)<=300),
 updated_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now()
);
insert into public.landshop_comm_settings(key,value,description) values
 ('quiet_hours','{"start":"20:00","end":"08:00","timezone":"Africa/Lagos","applies_to":["marketing","reminder"]}',
  'Proposed default: no promotional or reminder messages between 8 pm and 8 am customer time. Transactional notices are not held.'),
 ('frequency_caps','{"marketing_per_day":1,"marketing_per_week":3,"all_per_day":4}',
  'Proposed default caps per customer across all channels and products.'),
 ('test_recipients','{"email":[],"phone":[]}',
  'Only these addresses and numbers can receive test sends. Empty until the owner adds them.'),
 ('reply_pauses_marketing','{"enabled":true,"days":14}',
  'When a customer replies, promotional follow-ups pause and the conversation goes to customer service.'),
 ('event_retention','{"raw_event_months":13}',
  'Raw behavioural events are kept 13 months, then only aggregates remain.'),
 ('abandon_after_hours','{"hours":24}',
  'An application draft untouched for this long counts as abandoned and can start a reminder journey.'),
 ('inactive_after_days','{"days":30}',
  'A customer interest with no activity for this long is marked stalled and can start a re-engagement journey.')
on conflict(key) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Behavioural tracking entry point (anonymous or signed-in callers).
-- Identity is NEVER taken from the client: a row is linked to a customer only
-- when the caller is signed in. Properties are minimised: at most 12 short
-- keys, no values that look like an email address or phone number.
-- ---------------------------------------------------------------------------
-- Called only by the apps' own servers (service role) after they verify the signed-in
-- user from the session cookie; p_user is that verified id, or null for anonymous visitors.
create or replace function public.landshop_track_event(
 p_session text,p_event text,p_product text default null,p_app text default 'website',
 p_path text default null,p_referrer_host text default null,p_properties jsonb default '{}'::jsonb,p_user uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 v_user uuid:=p_user;
 v_contact uuid;
 v_product text;
 v_props jsonb:='{}'::jsonb;
 v_key text; v_val jsonb; v_text text; v_n integer:=0;
 v_weight integer; v_stage text;
begin
 if p_session is null or p_session !~ '^[A-Za-z0-9_-]{16,64}$' then return false; end if;
 if p_event is null or p_event not in (
  'page_view','product_view','scroll_depth','time_on_page','cta_click','calculator_used','calculator_result',
  'form_started','form_step','form_abandoned','form_submitted','application_started','application_step_saved',
  'application_submitted','inspection_requested','enquiry_submitted','newsletter_subscribed','account_created',
  'signed_in','portal_view','dashboard_view','referral_link_copied','referral_qr_downloaded','kyc_uploaded',
  'payment_started','video_played','search_used') then return false; end if;
 if coalesce(p_app,'website') not in ('website','portal','dashboard') then return false; end if;
 -- Rate limit: 120 events per session per minute; extra events are dropped.
 if (select count(*) from public.landshop_customer_events e
     where e.session_id=p_session and e.received_at>now()-interval '1 minute')>=120 then return false; end if;

 if p_properties is not null and jsonb_typeof(p_properties)='object' then
  for v_key,v_val in select * from jsonb_each(p_properties) loop
   exit when v_n>=12;
   continue when v_key !~ '^[a-z][a-z0-9_]{1,30}$';
   if jsonb_typeof(v_val)='number' then v_props:=v_props||jsonb_build_object(v_key,v_val); v_n:=v_n+1;
   elsif jsonb_typeof(v_val)='boolean' then v_props:=v_props||jsonb_build_object(v_key,v_val); v_n:=v_n+1;
   elsif jsonb_typeof(v_val)='string' then
    v_text:=left(btrim(v_val#>>'{}'),120);
    continue when v_text ~ '@' or v_text ~ '[0-9][0-9 ()+-]{8,}[0-9]';
    v_props:=v_props||jsonb_build_object(v_key,v_text); v_n:=v_n+1;
   end if;
  end loop;
 end if;

 v_product:=case when p_product is null then null else public.landshop_comm_resolve_product(left(p_product,80)) end;
 if v_user is not null then
  select c.id into v_contact from public.landshop_comm_contacts c where c.customer_user_id=v_user;
 end if;

 insert into public.landshop_customer_events(session_id,customer_user_id,contact_id,event_name,product,app,page_path,referrer_host,properties)
 values(p_session,v_user,v_contact,p_event,v_product,coalesce(p_app,'website'),
  case when p_path ~ '^/' then left(split_part(split_part(p_path,'?',1),'#',1),300) end,
  case when lower(p_referrer_host) ~ '^[a-z0-9.-]{1,120}$' then lower(p_referrer_host) end,
  v_props);

 -- Interest records exist only for identified customers.
 if v_user is not null and v_product is not null then
  v_weight:=case p_event when 'product_view' then 5 when 'cta_click' then 8 when 'calculator_used' then 10
   when 'calculator_result' then 12 when 'form_started' then 15 when 'application_started' then 20
   when 'application_step_saved' then 10 when 'form_submitted' then 25 when 'application_submitted' then 30
   when 'inspection_requested' then 25 when 'enquiry_submitted' then 20 else 2 end;
  v_stage:=case when p_event in ('application_submitted','form_submitted','inspection_requested','enquiry_submitted') then 'submitted'
   when p_event in ('application_started','application_step_saved','form_started') then 'started'
   when p_event in ('calculator_used','calculator_result','cta_click') then 'engaged'
   else 'explored' end;
  insert into public.landshop_customer_interests(customer_user_id,contact_id,product,stage,score,signals,last_event)
  values(v_user,v_contact,v_product,v_stage,least(100,v_weight),1,p_event)
  on conflict(customer_user_id,product) where customer_user_id is not null do update set
   score=least(100,public.landshop_customer_interests.score+v_weight),
   signals=public.landshop_customer_interests.signals+1,
   last_event=excluded.last_event,
   last_seen_at=now(),
   contact_id=coalesce(public.landshop_customer_interests.contact_id,excluded.contact_id),
   -- Stages only move forward here; stalled/converted/closed are set by the engine.
   stage=case
    when public.landshop_customer_interests.stage in ('converted','closed') then public.landshop_customer_interests.stage
    when array_position(array['explored','engaged','started','submitted'],excluded.stage)
       > coalesce(array_position(array['explored','engaged','started','submitted'],public.landshop_customer_interests.stage),0)
     then excluded.stage
    when public.landshop_customer_interests.stage='stalled' and excluded.stage in ('started','submitted') then excluded.stage
    else public.landshop_customer_interests.stage end,
   stage_changed_at=case when public.landshop_customer_interests.stage is distinct from excluded.stage
    and public.landshop_customer_interests.stage not in ('converted','closed') then now()
    else public.landshop_customer_interests.stage_changed_at end;
 end if;
 return true;
end;$$;
revoke all on function public.landshop_track_event(text,text,text,text,text,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.landshop_track_event(text,text,text,text,text,text,jsonb,uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Row level security and grants
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
 foreach t in array array['landshop_comm_products','landshop_comm_product_aliases','landshop_comm_template_versions',
  'landshop_automation_triggers','landshop_customer_events','landshop_customer_interests','landshop_comm_consents',
  'landshop_comm_suppressions','landshop_comm_messages','landshop_comm_assignments','landshop_comm_links',
  'landshop_comm_link_clicks','landshop_comm_webhook_receipts','landshop_comm_settings'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('drop policy if exists landshop_active_account_required on public.%I',t);
  execute format('create policy landshop_active_account_required on public.%I as restrictive for all to authenticated
   using ((select public.landshop_my_account_state())=''active'') with check ((select public.landshop_my_account_state())=''active'')',t);
  execute format('drop policy if exists %I on public.%I',t||'_management_read',t);
  execute format('create policy %I on public.%I for select to authenticated using (public.landshop_is_management((select auth.uid())))',t||'_management_read',t);
  execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;

-- Management may edit these (audited). Events, interests, receipts, clicks and
-- versions are written only by server functions / the service role.
do $$
declare t text;
begin
 foreach t in array array['landshop_comm_products','landshop_comm_product_aliases','landshop_automation_triggers',
  'landshop_comm_suppressions','landshop_comm_messages','landshop_comm_assignments','landshop_comm_settings'] loop
  execute format('drop policy if exists %I on public.%I',t||'_management_insert',t);
  execute format('create policy %I on public.%I for insert to authenticated with check (public.landshop_is_management((select auth.uid())))',t||'_management_insert',t);
  execute format('drop policy if exists %I on public.%I',t||'_management_update',t);
  execute format('create policy %I on public.%I for update to authenticated using (public.landshop_is_management((select auth.uid()))) with check (public.landshop_is_management((select auth.uid())))',t||'_management_update',t);
  execute format('grant insert,update on public.%I to authenticated',t);
  execute format('drop trigger if exists landshop_comm_audit_row on public.%I',t);
  execute format('create trigger landshop_comm_audit_row after insert or update or delete on public.%I for each row execute function public.landshop_comm_audit_row()',t);
 end loop;
end $$;

-- Consent ledger: management may record consent (with evidence); never edit.
drop policy if exists landshop_comm_consents_management_insert on public.landshop_comm_consents;
create policy landshop_comm_consents_management_insert on public.landshop_comm_consents for insert to authenticated
 with check (public.landshop_is_management((select auth.uid())) and actor_id=(select auth.uid()));
grant insert on public.landshop_comm_consents to authenticated;
drop trigger if exists landshop_comm_audit_row on public.landshop_comm_consents;
create trigger landshop_comm_audit_row after insert on public.landshop_comm_consents
 for each row execute function public.landshop_comm_audit_row();

-- Messages: staff may only author as themselves; inbound rows come from webhooks.
drop policy if exists landshop_comm_messages_management_insert on public.landshop_comm_messages;
create policy landshop_comm_messages_management_insert on public.landshop_comm_messages for insert to authenticated
 with check (public.landshop_is_management((select auth.uid())) and author_id=(select auth.uid()) and direction in ('outbound','internal')
  and (channel in ('call','note') or status='queued'));

-- Customers can see their own product interests (for a future dashboard view).
drop policy if exists landshop_customer_interests_own_read on public.landshop_customer_interests;
create policy landshop_customer_interests_own_read on public.landshop_customer_interests for select to authenticated
 using (customer_user_id=(select auth.uid()));

-- Audit settings changes to channels as well (existing table had no audit trigger).
drop trigger if exists landshop_comm_audit_row on public.landshop_comm_channels;
create trigger landshop_comm_audit_row after update on public.landshop_comm_channels
 for each row execute function public.landshop_comm_audit_row();
