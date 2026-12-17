#!/usr/bin/env node
// Landshop automation engine worker.
//   --self-test   run built-in checks, no database or network
//   --engine      process new events, advance journeys, queue messages
//   --dispatch    send queued messages through the providers
//   --test-sends  send ONLY queued test messages to the owner's test list
//   --check       check provider credentials and record connection status
// Safety: production sends need LANDSHOP_COMM_LIVE_ENABLED=true, the rotation
// confirmation, the per-channel _LIVE flag, the channel switch in the database,
// an approved template and the customer's consent. Journeys run in TEST mode
// (nothing reaches real customers) unless LANDSHOP_AUTOMATION_LIVE=true AND the
// workflow was activated live with every business rule confirmed.
// Logs never contain names, emails, phone numbers or message content.
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { advance, triggerMatches, enrollmentKey, cancelReason, waitSatisfied, applyQuietHours, capDeferral, consentBlock, unconfirmedRules, messageKey, resolveProduct } from '../packages/shared/comm/engine-core.mjs';
import { renderEmail, renderShortText, valuesFor, SITE } from '../packages/shared/comm/email-render.mjs';
import { variablesIn } from '../packages/shared/comm/variables.mjs';
import { providers } from './lib/comm-providers.mjs';

const env = process.env;
const args = new Set(process.argv.slice(2));
const log = (...m) => console.log('[engine]', ...m);
const short = (id) => String(id || '').slice(0, 8);
const CHANNELS = ['email', 'whatsapp', 'sms'];

if (args.has('--self-test')) {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['--test', new URL('../packages/shared/comm/comm.test.mjs', import.meta.url).pathname], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

function db() {
  const url = env.LANDSHOP_SUPABASE_URL?.trim();
  const key = env.LANDSHOP_SUPABASE_SECRET_KEY?.trim() || env.LANDSHOP_SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) { log('Database credentials are not configured; nothing to do.'); process.exit(0); }
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)) throw new Error('Untrusted database endpoint');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
const must = (r, what) => { if (r.error) throw new Error(what + ' failed: ' + (r.error.code || r.error.message)); return r.data; };

// ------------------------------------------------------------------ engine
async function loadSettings(sb) {
  const rows = must(await sb.from('landshop_comm_settings').select('key,value'), 'settings');
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const aliases = Object.fromEntries(must(await sb.from('landshop_comm_product_aliases').select('alias,product'), 'aliases').map((a) => [a.alias, a.product]));
  const products = must(await sb.from('landshop_comm_products').select('key').eq('active', true), 'products').map((p) => p.key);
  return { quiet: s.quiet_hours || {}, caps: s.frequency_caps || {}, tests: s.test_recipients || { email: [], phone: [] }, abandonHours: Number(s.abandon_after_hours?.hours) || 24, inactiveDays: Number(s.inactive_after_days?.days) || 30, aliases, products };
}

async function record(sb, { contact, user, event, product, sourceType, sourceId, stage, meta }) {
  const r = await sb.rpc('landshop_comm_record', { p_contact: contact, p_user: user, p_event: event, p_product: product, p_source: sourceType, p_source_id: sourceId, p_stage: stage || null, p_meta: meta || {}, p_task: null, p_role: null });
  if (r.error) throw new Error('record event failed: ' + r.error.code);
  return r.data;
}

/** Turn quiet signals into events: abandoned drafts, first product interest, inactivity. */
async function scanSignals(sb, cfg) {
  let made = 0;
  const idle = new Date(Date.now() - cfg.abandonHours * 3600e3).toISOString();
  const drafts = must(await sb.from('applications').select('id,applicant_id,kind,updated_at').eq('status', 'draft').lt('updated_at', idle).limit(200), 'drafts');
  for (const a of drafts) {
    const { data: contact } = await sb.from('landshop_comm_contacts').select('id').eq('customer_user_id', a.applicant_id).maybeSingle();
    const id = await record(sb, { contact: contact?.id || null, user: a.applicant_id, event: 'application_abandoned', product: a.kind, sourceType: 'applications', sourceId: a.id, stage: 'draft', meta: { kind: a.kind, plan: a.kind } });
    if (id) made++;
  }
  const since = new Date(Date.now() - 2 * 86400e3).toISOString();
  const interests = must(await sb.from('landshop_customer_interests').select('id,customer_user_id,contact_id,product,stage').gte('first_seen_at', since).limit(500), 'interests');
  for (const i of interests) {
    let contact = i.contact_id;
    if (!contact && i.customer_user_id) contact = (await sb.from('landshop_comm_contacts').select('id').eq('customer_user_id', i.customer_user_id).maybeSingle()).data?.id || null;
    const id = await record(sb, { contact, user: i.customer_user_id, event: 'product_interest', product: i.product, sourceType: 'customer_interests', sourceId: i.id, stage: i.stage, meta: { product_name: i.product } });
    if (id) made++;
  }
  const stale = new Date(Date.now() - cfg.inactiveDays * 86400e3).toISOString();
  const quiet = must(await sb.from('landshop_customer_interests').select('id,customer_user_id,contact_id,product,stage').lt('last_seen_at', stale).in('stage', ['explored', 'engaged', 'started']).limit(200), 'inactive');
  for (const i of quiet) {
    await sb.from('landshop_customer_interests').update({ stage: 'stalled', stage_changed_at: new Date().toISOString() }).eq('id', i.id);
    let contact = i.contact_id;
    if (!contact && i.customer_user_id) contact = (await sb.from('landshop_comm_contacts').select('id').eq('customer_user_id', i.customer_user_id).maybeSingle()).data?.id || null;
    const id = await record(sb, { contact, user: i.customer_user_id, event: 'customer_inactive', product: i.product, sourceType: 'interest_inactive_' + new Date().toISOString().slice(0, 7), sourceId: i.id, stage: 'stalled', meta: { product_name: i.product } });
    if (id) made++;
  }
  log('signals recorded:', made);
}

const STAGE_FROM_EVENT = { application_started: 'started', application_received: 'submitted', inspection_requested: 'submitted', contact_submitted: 'engaged', application_approved: 'converted', payment_verified: 'converted', application_declined: 'closed' };
const ORDER = ['explored', 'engaged', 'started', 'submitted', 'stalled', 'converted', 'closed'];
async function updateInterest(sb, contactId, userId, product, stage) {
  if (!product || !stage || (!contactId && !userId)) return;
  const col = userId ? 'customer_user_id' : 'contact_id';
  const { data: row } = await sb.from('landshop_customer_interests').select('id,stage').eq(col, userId || contactId).eq('product', product).maybeSingle();
  if (!row) {
    await sb.from('landshop_customer_interests').insert({ customer_user_id: userId || null, contact_id: contactId || null, product, stage, score: 30, signals: 1, last_event: 'engine' });
    return;
  }
  const forward = stage === 'converted' || stage === 'closed' || (ORDER.indexOf(stage) > ORDER.indexOf(row.stage) && !['converted', 'closed'].includes(row.stage)) || (row.stage === 'stalled' && ['started', 'submitted'].includes(stage));
  if (forward && row.stage !== stage) await sb.from('landshop_customer_interests').update({ stage, stage_changed_at: new Date().toISOString(), last_seen_at: new Date().toISOString() }).eq('id', row.id);
}

async function runEvent(sb, runId, nodeId, type, details) {
  await sb.from('automation_run_events').insert({ run_id: runId, node_id: nodeId || 'engine', event_type: type, details: details || {} });
}

async function executeActions(sb, cfg, run, workflow, actions, event) {
  const live = run.mode === 'live';
  const rules = workflow.settings?.rules || {};
  const contact = run.contact_id ? must(await sb.from('landshop_comm_contacts').select('id,email,phone,whatsapp_phone,status,marketing_consent,whatsapp_opt_in,sms_opt_in,timezone').eq('id', run.contact_id).maybeSingle(), 'contact') : null;
  for (const a of actions) {
    if (a.kind === 'send') {
      const missing = unconfirmedRules(a.rules, rules);
      if (live && missing.length) { await runEvent(sb, run.id, a.node, 'send_blocked', { reason: 'business_rule_unconfirmed', rules: missing }); continue; }
      const tpl = must(await sb.from('landshop_comm_templates').select('id,state,channels,category,whatsapp_template_name,whatsapp_approval').eq('id', a.template).maybeSingle(), 'template');
      if (!tpl) { await runEvent(sb, run.id, a.node, 'send_blocked', { reason: 'template_missing', template: a.template }); continue; }
      const recent = must(await sb.from('landshop_comm_outbox').select('created_at,purpose').eq('contact_id', run.contact_id).in('status', ['queued', 'retry', 'leased', 'accepted', 'delivered']).gte('created_at', new Date(Date.now() - 7 * 86400e3).toISOString()), 'recent').map((r) => ({ at: r.created_at, purpose: r.purpose }));
      let queued = 0;
      for (const channel of a.channels) {
        if (a.mode === 'first_available' && queued) break;
        if (!(tpl.channels || CHANNELS).includes(channel)) { await runEvent(sb, run.id, a.node, 'send_skipped', { channel, reason: 'template_has_no_' + channel + '_version' }); continue; }
        const address = channel === 'email' ? contact?.email : (contact?.whatsapp_phone || contact?.phone);
        const sup = address ? (await sb.rpc('landshop_comm_is_suppressed', { p_channel: channel, p_address: address, p_purpose: a.purpose })).data === true : false;
        const block = consentBlock(contact, channel, a.purpose, { suppressed: sup });
        if (block) { await runEvent(sb, run.id, a.node, 'send_skipped', { channel, reason: block }); continue; }
        const isTestRecipient = channel === 'email' ? (cfg.tests.email || []).includes(String(address).toLowerCase()) : (cfg.tests.phone || []).includes(String(address).replace(/\D/g, ''));
        if (!live && !isTestRecipient) { await runEvent(sb, run.id, a.node, 'simulated_send', { channel, template: a.template, note: 'Test mode: would send to this customer' }); queued++; continue; }
        let at = applyQuietHours(new Date(), { timezone: contact.timezone, quiet: cfg.quiet, kind: a.purpose === 'marketing' ? 'marketing' : (a.reminder ? 'reminder' : 'transactional') });
        const cap = capDeferral(recent, a.purpose, cfg.caps, at);
        if (cap) at = applyQuietHours(cap, { timezone: contact.timezone, quiet: cfg.quiet, kind: 'marketing' });
        const ins = await sb.from('landshop_comm_outbox').insert({
          event_id: run.trigger_event_id || event?.id, contact_id: run.contact_id, run_id: run.id, node_id: a.node, channel, template_id: a.template,
          purpose: a.purpose, available_at: at.toISOString(), idempotency_key: messageKey(run.id, a.node, channel), is_test: !live,
        });
        if (ins.error && ins.error.code !== '23505') throw new Error('queue message failed: ' + ins.error.code);
        recent.push({ at: at.toISOString(), purpose: a.purpose });
        await runEvent(sb, run.id, a.node, ins.error ? 'duplicate_prevented' : 'message_queued', { channel, template: a.template, available_at: at.toISOString(), test: !live });
        queued++;
      }
    } else if (a.kind === 'task') {
      const ev = run.trigger_event_id || event?.id;
      if (ev) await sb.from('landshop_comm_tasks').upsert({ event_id: ev, task_type: String(a.task_type + ':' + a.node).slice(0, 60), assigned_role: a.role, notes: String(a.note || '').slice(0, 300), status: 'review_required' }, { onConflict: 'event_id,task_type', ignoreDuplicates: true });
      await runEvent(sb, run.id, a.node, 'task_created', { task_type: a.task_type, role: a.role });
    } else if (a.kind === 'stage' || a.kind === 'goal') {
      await updateInterest(sb, run.contact_id, run.customer_user_id, run.product, a.stage);
      await runEvent(sb, run.id, a.node, a.kind === 'goal' ? 'goal_reached' : 'stage_set', { stage: a.stage });
    }
  }
}

async function step(sb, cfg, run, workflow, ctx, resume) {
  const graph = workflow.active_graph || workflow.draft_graph;
  // Conditions may check consent flags; load them (never names or addresses) once.
  if (!ctx.contact && run.contact_id) {
    const c = await sb.from('landshop_comm_contacts').select('marketing_consent,whatsapp_opt_in,sms_opt_in,status,timezone').eq('id', run.contact_id).maybeSingle();
    ctx = { ...ctx, contact: c.data || {} };
  }
  const { actions, state } = advance(run, graph, ctx, new Date(), resume);
  await executeActions(sb, cfg, run, workflow, actions, ctx.event);
  const patch = { status: state.status, current_node: state.current_node, waiting_until: state.waiting_until, context: state.context, updated_at: new Date().toISOString(), error_code: state.error || null };
  if (state.status === 'completed' || state.status === 'failed') patch.completed_at = new Date().toISOString();
  must(await sb.from('automation_runs').update(patch).eq('id', run.id), 'update run');
  if (state.status === 'failed') await runEvent(sb, run.id, state.current_node, 'failed', { error: state.error });
}

async function processEvents(sb, cfg) {
  const events = must(await sb.from('landshop_comm_events').select('id,contact_id,customer_user_id,event_type,product,source_type,source_id,stage,metadata,occurred_at').is('engine_processed_at', null).order('occurred_at').limit(200), 'events');
  if (!events.length) { log('no new events'); return; }
  const flows = must(await sb.from('automation_workflows').select('id,slug,name,state,category,product,entry_limit,settings,active_graph,draft_graph').eq('state', 'active'), 'workflows');
  const byId = new Map(flows.map((w) => [w.id, w]));
  const triggers = must(await sb.from('landshop_automation_triggers').select('workflow_id,node_id,event_type,product,conditions').eq('enabled', true), 'triggers');
  const liveAllowed = env.LANDSHOP_AUTOMATION_LIVE === 'true';
  let enrolled = 0, resumed = 0, cancelled = 0;
  for (const raw of events) {
    const event = { ...raw, product_key: resolveProduct(raw.product || raw.metadata?.kind, cfg.aliases, cfg.products) };
    await updateInterest(sb, event.contact_id, event.customer_user_id, event.product_key, STAGE_FROM_EVENT[event.event_type]);
    if (event.contact_id) {
      const open = must(await sb.from('automation_runs').select('*').eq('contact_id', event.contact_id).in('status', ['queued', 'running', 'waiting']), 'open runs');
      for (const run of open) {
        const wf = byId.get(run.workflow_id) || must(await sb.from('automation_workflows').select('id,category,settings,active_graph,draft_graph,state').eq('id', run.workflow_id).maybeSingle(), 'wf');
        const reason = wf && cancelReason(wf, run, event);
        if (reason) {
          await sb.from('automation_runs').update({ status: 'cancelled', cancel_reason: reason, completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', run.id);
          await sb.from('landshop_comm_outbox').update({ status: 'cancelled', cancelled_reason: reason.slice(0, 120), updated_at: new Date().toISOString() }).eq('run_id', run.id).in('status', ['queued', 'retry']);
          await runEvent(sb, run.id, run.current_node, 'cancelled', { reason });
          cancelled++; continue;
        }
        if (wf && waitSatisfied(run, event)) { await step(sb, cfg, run, wf, { event, run }, { kind: 'event', event }); resumed++; }
      }
    }
    for (const t of triggers) {
      const wf = byId.get(t.workflow_id);
      if (!wf || !event.contact_id) continue;
      if (!triggerMatches({ event: t.event_type, product: t.product, conditions: t.conditions }, event)) continue;
      const product = event.product_key || wf.product || null;
      const key = enrollmentKey(wf, event.contact_id, product, event);
      const mode = liveAllowed && wf.settings?.live === true ? 'live' : 'test';
      const ins = await sb.from('automation_runs').insert({ workflow_id: wf.id, version: 1, status: 'running', mode, contact_id: event.contact_id, customer_user_id: event.customer_user_id, product, trigger_event_id: event.id, trigger_node: t.node_id, enrollment_key: key, context: {} }).select('*').single();
      if (ins.error) { if (ins.error.code !== '23505') throw new Error('enrol failed: ' + ins.error.code); continue; }
      await runEvent(sb, ins.data.id, t.node_id, 'enrolled', { event: event.event_type, mode });
      await step(sb, cfg, ins.data, wf, { event, run: ins.data, interest: { stage: STAGE_FROM_EVENT[event.event_type] } }, { kind: 'start' });
      enrolled++;
    }
    must(await sb.from('landshop_comm_events').update({ engine_processed_at: new Date().toISOString() }).eq('id', raw.id), 'mark event');
  }
  log(`events=${events.length} enrolled=${enrolled} resumed=${resumed} cancelled=${cancelled}`);
}

async function advanceDue(sb, cfg) {
  const due = must(await sb.from('automation_runs').select('*').eq('status', 'waiting').lte('waiting_until', new Date().toISOString()).limit(200), 'due runs');
  for (const run of due) {
    const wf = must(await sb.from('automation_workflows').select('id,state,category,settings,active_graph,draft_graph').eq('id', run.workflow_id).maybeSingle(), 'wf');
    if (!wf || wf.state !== 'active') continue; // paused workflows hold their journeys
    const ev = run.trigger_event_id ? (await sb.from('landshop_comm_events').select('*').eq('id', run.trigger_event_id).maybeSingle()).data : null;
    const interest = run.contact_id && run.product ? (await sb.from('landshop_customer_interests').select('stage,score').eq(run.customer_user_id ? 'customer_user_id' : 'contact_id', run.customer_user_id || run.contact_id).eq('product', run.product).maybeSingle()).data : null;
    await step(sb, cfg, run, wf, { event: ev, run, interest }, { kind: 'due' });
  }
  log('due journeys advanced:', due.length);
}

// ------------------------------------------------------------------ dispatch
function linkify(html, outboxId, links) {
  // Rewrite Landshop links to tracked redirects (one token per distinct URL).
  return html.replace(/href="(https:\/\/([a-z0-9-]+\.)*landshopnigeria\.com[^"]*)"/g, (m, url) => {
    if (url.includes('/unsubscribe')) return m;
    const target = url.replace(/&amp;/g, '&');
    let l = links.find((x) => x.target_url === target);
    if (!l) { l = { outbox_id: outboxId, token: randomBytes(18).toString('base64url'), target_url: target }; links.push(l); }
    return `href="${SITE}/r/${l.token}"`;
  });
}

async function dispatch(sb, { test }) {
  if (!test && (env.LANDSHOP_COMM_LIVE_ENABLED !== 'true' || env.LANDSHOP_COMM_ROTATION_CONFIRMED !== 'true')) { log('Production sending is OFF (LANDSHOP_COMM_LIVE_ENABLED / rotation confirmation not set).'); return; }
  if (test && env.LANDSHOP_COMM_TEST_ENABLED !== 'true') { log('Test sending is OFF (LANDSHOP_COMM_TEST_ENABLED not set).'); return; }
  const allowed = CHANNELS.filter((c) => providers[c].configured() && (test || env['LANDSHOP_COMM_' + c.toUpperCase() + '_LIVE'] === 'true'));
  if (!allowed.length) { log('No channel has provider credentials' + (test ? '' : ' and a live flag') + '.'); return; }
  const leases = must(await sb.rpc('landshop_comm_claim_outbox_v2', { p_channels: allowed, p_limit: Math.min(20, Number(env.LANDSHOP_COMM_BATCH_SIZE) || 10), p_test: test }), 'claim');
  log(`leased ${leases.length} message(s) (${test ? 'test' : 'production'}; ${allowed.join(',')})`);
  const settings = Object.fromEntries(must(await sb.from('landshop_comm_settings').select('key,value'), 'settings').map((r) => [r.key, r.value]));
  for (const o of leases) {
    let result = { status: 'suppressed', error: 'Preflight did not pass' }, rendered = null, recipient = null;
    try {
      const [contact, template, event, rule] = await Promise.all([
        sb.from('landshop_comm_contacts').select('id,email,full_name,phone,whatsapp_phone,status,marketing_consent,whatsapp_opt_in,sms_opt_in,unsubscribe_token').eq('id', o.contact_id).single().then((r) => must(r, 'contact')),
        sb.from('landshop_comm_templates').select('*').eq('id', o.template_id).single().then((r) => must(r, 'template')),
        sb.from('landshop_comm_events').select('metadata').eq('id', o.event_id).maybeSingle().then((r) => must(r, 'event')),
        o.rule_id ? sb.from('landshop_comm_delivery_rules').select('whatsapp_template_name,whatsapp_language').eq('id', o.rule_id).maybeSingle().then((r) => must(r, 'rule')) : Promise.resolve(null),
      ]);
      if (test) {
        const list = settings.test_recipients || {};
        const addr = o.channel === 'email' ? contact.email : String(contact.whatsapp_phone || contact.phone || '').replace(/\D/g, '');
        if (!(o.channel === 'email' ? list.email || [] : list.phone || []).includes(addr)) throw new Error('not_on_test_list');
      }
      const values = valuesFor({ contact, metadata: event?.metadata || {}, extra: { unsubscribe_link: `${SITE}/unsubscribe/${contact.unsubscribe_token}` } });
      if (o.channel === 'email') {
        recipient = contact.email;
        const msg = renderEmail(template, values, { purpose: o.purpose });
        const links = [];
        const html = linkify(msg.html, o.id, links);
        if (links.length) must(await sb.from('landshop_comm_links').insert(links), 'links');
        rendered = { subject: msg.subject, preview: msg.preview, text: msg.text.slice(0, 6000) };
        result = await providers.email.send({ to: recipient, subject: (test ? '[TEST] ' : '') + msg.subject, html, text: msg.text, purpose: o.purpose, metadata: { outbox: o.id }, unsubscribeUrl: `${SITE}/api/comm/unsubscribe?token=${contact.unsubscribe_token}&channel=email` });
      } else if (o.channel === 'whatsapp') {
        recipient = contact.whatsapp_phone || contact.phone;
        const name = rule?.whatsapp_template_name || template.whatsapp_template_name;
        const params = variablesIn(template.whatsapp).map((k) => values[k] ?? '');
        if (params.some((p) => p === '')) throw new Error('missing_whatsapp_value');
        rendered = { text: renderShortText(template, 'whatsapp', values).slice(0, 4000), meta_template: name };
        result = await providers.whatsapp.sendTemplate({ to: recipient, templateName: name, language: rule?.whatsapp_language || template.whatsapp_language, params });
      } else {
        recipient = contact.phone;
        const text = renderShortText(template, 'sms', values);
        rendered = { text };
        result = await providers.sms.send({ to: recipient, text: (test ? '[TEST] ' : '') + text });
      }
    } catch (e) {
      result = { status: 'failed', error: 'Preflight refused: ' + String(e.message || e).replace(/[^a-z0-9_ :.-]/gi, '').slice(0, 120) };
    }
    const ok = must(await sb.rpc('landshop_comm_resolve_outbox_v2', { p_id: o.id, p_lease: o.lease_token, p_status: result.status, p_message_id: result.id || null, p_error: result.error || null, p_delay_seconds: result.delay || null, p_rendered: rendered, p_recipient: recipient }), 'resolve');
    if (ok !== true) throw new Error('Could not record the outcome; stopping to avoid a duplicate send');
    if (result.status === 'accepted') {
      await sb.from('landshop_comm_messages').insert({ contact_id: o.contact_id, channel: o.channel, direction: 'outbound', outbox_id: o.id, provider_message_id: result.id, body: String(rendered?.text || rendered?.subject || '').slice(0, 4000), status: 'sent' });
    }
    log(`message ${short(o.id)} ${o.channel}: ${result.status}`);
  }
  // Staff replies from the inbox (WhatsApp within the 24-hour window, SMS, email).
  if (!test) await dispatchReplies(sb, allowed);
  // Campaigns with nothing left to send are marked sent (ignored before the campaigns migration).
  const settled = await sb.rpc('landshop_comm_campaign_settle');
  if (!settled.error && settled.data) log(`campaigns settled: ${settled.data}`);
}

async function dispatchReplies(sb, allowed) {
  const queued = must(await sb.from('landshop_comm_messages').select('id,contact_id,channel,body').eq('direction', 'outbound').eq('status', 'queued').in('channel', allowed).limit(20), 'replies');
  for (const m of queued) {
    const claim = await sb.from('landshop_comm_messages').update({ status: 'sending' }).eq('id', m.id).eq('status', 'queued').select('id');
    if (!claim.data?.length) continue;
    const c = must(await sb.from('landshop_comm_contacts').select('email,phone,whatsapp_phone,last_inbound_at,status').eq('id', m.contact_id).single(), 'contact');
    let r;
    if (c.status !== 'active') r = { status: 'failed', error: 'contact not active' };
    else if (m.channel === 'whatsapp') {
      const open = c.last_inbound_at && Date.now() - new Date(c.last_inbound_at).getTime() < 24 * 3600e3;
      r = open ? await providers.whatsapp.sendText({ to: c.whatsapp_phone || c.phone, text: m.body }) : { status: 'failed', error: 'Outside the WhatsApp 24-hour reply window; use an approved template' };
    } else if (m.channel === 'sms') r = await providers.sms.send({ to: c.phone, text: m.body });
    else r = await providers.email.send({ to: c.email, subject: 'A message from Landshop', html: renderEmail({ subject: 'A message from Landshop', headline: 'A message from Landshop', body: m.body.replace(/\{\{/g, '{ {') }, valuesFor({ contact: c })).html, text: m.body, purpose: 'transactional' });
    await sb.from('landshop_comm_messages').update({ status: r.status === 'accepted' ? 'sent' : 'failed', provider_message_id: r.id || null }).eq('id', m.id);
    log(`reply ${short(m.id)} ${m.channel}: ${r.status}`);
  }
}

async function check(sb) {
  for (const c of CHANNELS) {
    let r;
    try { r = await providers[c].check(); } catch { r = { status: 'error', message: 'Provider check failed to connect' }; }
    await sb.from('landshop_comm_channels').update({ connection_status: r.status === 'verified' ? 'verified' : r.status === 'not_configured' ? 'not_configured' : 'error', last_checked_at: new Date().toISOString(), last_check_message: r.message.slice(0, 240) }).eq('channel', c);
    log(`${c}: ${r.status}`);
  }
}

const sb = db();
if (args.has('--check')) await check(sb);
if (args.has('--engine')) { const cfg = await loadSettings(sb); await scanSignals(sb, cfg); await processEvents(sb, cfg); await advanceDue(sb, cfg); }
if (args.has('--test-sends')) await dispatch(sb, { test: true });
if (args.has('--dispatch')) await dispatch(sb, { test: false });
