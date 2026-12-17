// Landshop automation engine: pure decision logic (no database, no network).
// The worker (scripts/landshop-automation-engine.mjs) loads data, calls these
// functions and writes the results. The admin builder uses the same validation,
// so a workflow that saves cleanly is a workflow the engine can run.

export const NODE_TYPES = {
  trigger: { label: 'Trigger', outputs: ['next'] },
  condition: { label: 'Condition', outputs: ['yes', 'no'] },
  delay: { label: 'Delay', outputs: ['next'] },
  send: { label: 'Send message', outputs: ['next'] },
  task: { label: 'Staff task', outputs: ['next'] },
  wait: { label: 'Wait for event', outputs: ['event', 'timeout'] },
  stage: { label: 'Set journey stage', outputs: ['next'] },
  goal: { label: 'Goal reached', outputs: [] },
  end: { label: 'End', outputs: [] },
};
// Older studio drafts used these names; read them as the new types.
const LEGACY = { notification: 'send', approval: 'task' };

export const CHANNELS = ['email', 'whatsapp', 'sms'];
export const EVENT_TYPES = [
  'account_created', 'contact_submitted', 'inspection_requested', 'inspection_confirmed',
  'application_started', 'application_received', 'application_abandoned', 'application_in_review',
  'application_info_needed', 'application_approved', 'application_declined', 'payment_verified',
  'referral_joined', 'referral_reward_approved', 'referral_reward_paid', 'product_interest',
  'customer_inactive', 'customer_replied', 'opted_out', 'journey_signal', 'newsletter_subscribed',
  'staff_invitation', 'correction_requested',
  // From the platform thread (migration 20261217120000, not applied yet).
  'kyc_approved', 'kyc_rejected', 'payment_confirmed', 'reward_approved',
];
export const STAGES = ['explored', 'engaged', 'started', 'submitted', 'stalled', 'converted', 'closed'];
const UNIT_MS = { minutes: 60e3, hours: 3600e3, days: 86400e3 };

export function normaliseGraph(graph) {
  const g = graph && typeof graph === 'object' ? graph : {};
  const nodes = (Array.isArray(g.nodes) ? g.nodes : []).map((n) => ({
    id: String(n.id), type: LEGACY[n.type] || n.type, label: String(n.label || ''),
    x: Number(n.x) || 0, y: Number(n.y) || 0, config: n.config && typeof n.config === 'object' ? n.config : {},
  }));
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (Array.isArray(g.edges) ? g.edges : [])
    .filter((e) => ids.has(String(e.from)) && ids.has(String(e.to)))
    .map((e) => ({ from: String(e.from), to: String(e.to), label: e.label ? String(e.label) : 'next' }));
  return { nodes, edges };
}

export function durationMs(d) {
  if (!d) return 0;
  const amount = Number(d.amount);
  const unit = UNIT_MS[d.unit];
  if (!Number.isFinite(amount) || amount < 0 || !unit) return NaN;
  return amount * unit;
}

/** Problems that block saving/activation. Returns an array of plain-English strings. */
/** @param {any} input @param {{templates?: Set<string>|null}} [opts] @returns {string[]} */
export function validateGraph(input, { templates = null } = {}) {
  const g = normaliseGraph(input);
  const issues = [];
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  if (byId.size !== g.nodes.length) issues.push('Two steps share the same id.');
  const triggers = g.nodes.filter((n) => n.type === 'trigger');
  if (!triggers.length) issues.push('Add a trigger so the workflow knows when to start.');
  for (const n of g.nodes) {
    const name = n.label || n.type;
    if (!NODE_TYPES[n.type]) { issues.push(`"${name}" has an unknown step type (${n.type}).`); continue; }
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(n.id)) issues.push(`"${name}" has an invalid id.`);
    const out = g.edges.filter((e) => e.from === n.id);
    const allowed = NODE_TYPES[n.type].outputs;
    for (const e of out) if (!allowed.includes(e.label) && !(allowed.length === 1 && e.label === 'next'))
      issues.push(`"${name}" has a "${e.label}" connection, but only ${allowed.join(' / ') || 'no'} connections are allowed.`);
    if (allowed.length > 1) {
      for (const label of allowed) if (out.filter((e) => e.label === label).length > 1) issues.push(`"${name}" has more than one "${label}" path.`);
    } else if (allowed.length === 1 && out.length > 1) issues.push(`"${name}" has more than one next step. Use a condition to branch.`);
    if (allowed.length && !out.length) issues.push(`"${name}" has no next step. Connect it or end the path with an End step.`);
    if (n.type !== 'trigger' && !g.edges.some((e) => e.to === n.id)) issues.push(`"${name}" is not connected to anything before it.`);
    const c = n.config;
    if (n.type === 'trigger' && !EVENT_TYPES.includes(c.event)) issues.push(`Trigger "${name}" needs an event.`);
    if (n.type === 'delay' && !(durationMs(c) > 0)) issues.push(`Delay "${name}" needs a length.`);
    if (n.type === 'wait') {
      if (!c.event && !c.signal) issues.push(`Wait "${name}" needs an event or a staff signal to wait for.`);
      if (!(durationMs(c.timeout) > 0)) issues.push(`Wait "${name}" needs a time limit.`);
    }
    if (n.type === 'send') {
      if (!c.template) issues.push(`Send "${name}" needs a template.`);
      else if (templates && !templates.has(c.template)) issues.push(`Send "${name}" uses template ${c.template}, which does not exist.`);
      const ch = Array.isArray(c.channels) ? c.channels : [];
      if (!ch.length || ch.some((x) => !CHANNELS.includes(x))) issues.push(`Send "${name}" needs at least one channel.`);
      if (!['transactional', 'marketing'].includes(c.purpose)) issues.push(`Send "${name}" must be marked transactional or marketing.`);
    }
    if (n.type === 'task' && !c.task_type) issues.push(`Task "${name}" needs a task type.`);
    if (n.type === 'stage' && !STAGES.includes(c.stage)) issues.push(`Stage "${name}" needs a journey stage.`);
    if (n.type === 'condition' && !c.field) issues.push(`Condition "${name}" needs a field to check.`);
  }
  // Cycles are allowed only through a wait or delay (e.g. reapplication loops).
  const visiting = new Set(), done = new Set();
  const dfs = (id, sinceWait) => {
    if (visiting.has(id)) { if (!sinceWait) issues.push('A loop has no wait or delay in it, so it would repeat instantly.'); return; }
    if (done.has(id)) return;
    visiting.add(id);
    const n = byId.get(id);
    for (const e of g.edges.filter((x) => x.from === id)) dfs(e.to, sinceWait || n?.type === 'wait' || n?.type === 'delay');
    visiting.delete(id); done.add(id);
  };
  for (const t of triggers) dfs(t.id, false);
  return [...new Set(issues)];
}

/** Read a dotted path like "event.metadata.kind" from the context. */
export function readPath(ctx, path) {
  return String(path || '').split('.').reduce((v, k) => (v && typeof v === 'object' ? v[k] : undefined), ctx);
}
export function evaluateCondition(cfg, ctx) {
  const v = readPath(ctx, cfg.field);
  const want = cfg.value;
  switch (cfg.op || 'eq') {
    case 'eq': return String(v ?? '') === String(want ?? '');
    case 'neq': return String(v ?? '') !== String(want ?? '');
    case 'in': return (Array.isArray(want) ? want : String(want || '').split(',')).map((s) => String(s).trim()).includes(String(v ?? ''));
    case 'exists': return v !== undefined && v !== null && v !== '' && v !== false;
    case 'missing': return v === undefined || v === null || v === '' || v === false;
    case 'gte': return Number(v) >= Number(want);
    case 'lte': return Number(v) <= Number(want);
    default: return false;
  }
}

/** Does an event start this trigger? */
export function triggerMatches(triggerCfg, event) {
  if (!triggerCfg || triggerCfg.event !== event.event_type) return false;
  if (triggerCfg.product && triggerCfg.product !== event.product_key) return false;
  const conds = triggerCfg.conditions && typeof triggerCfg.conditions === 'object' ? triggerCfg.conditions : {};
  for (const [k, want] of Object.entries(conds)) {
    const got = readPath({ event }, k.startsWith('event.') ? k : 'event.metadata.' + k);
    const list = Array.isArray(want) ? want.map(String) : [String(want)];
    if (!list.includes(String(got ?? ''))) return false;
  }
  return true;
}

/** One enrolment per workflow+customer(+product) unless the workflow allows repeats. */
export function enrollmentKey(workflow, contactId, productKey, event) {
  const limit = workflow.entry_limit || 'once_per_product';
  if (limit === 'every_time') return `wf:${workflow.id}:c:${contactId}:e:${event.id}`;
  if (limit === 'once') return `wf:${workflow.id}:c:${contactId}`;
  return `wf:${workflow.id}:c:${contactId}:p:${productKey || 'none'}`;
}

/** Should this event stop a running enrolment? Returns a reason or null. */
export function cancelReason(workflow, run, event) {
  if (event.contact_id && run.contact_id && event.contact_id !== run.contact_id) return null;
  const settings = workflow.settings || {};
  const cancelOn = Array.isArray(settings.cancel_on) ? settings.cancel_on : [];
  if (event.event_type === 'opted_out' && (workflow.category === 'marketing' || workflow.category === 'journey')) return 'customer_opted_out';
  if (event.event_type === 'customer_replied' && workflow.category === 'marketing') return 'customer_replied';
  if (cancelOn.includes(event.event_type)) {
    if (run.product && event.product_key && run.product !== event.product_key) return null;
    return 'cancel_on:' + event.event_type;
  }
  return null;
}

/**
 * Walk the graph from the run's position. Returns the actions to perform and the
 * run's new state. Stops at delays, waits, goals and ends.
 * resume: {kind:'event'|'timeout'|'start', event?}
 */
export function advance(run, graphInput, ctx, now = new Date(), resume = { kind: 'start' }) {
  const g = normaliseGraph(graphInput);
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const next = (id, label = 'next') => {
    const out = g.edges.filter((e) => e.from === id);
    return (out.find((e) => e.label === label) || (label === 'next' ? out[0] : null))?.to || null;
  };
  const actions = [];
  const context = { ...(run.context || {}) };
  let current = run.current_node;
  if (!current) {
    const t = g.nodes.find((n) => n.type === 'trigger' && (!run.trigger_node || n.id === run.trigger_node)) || g.nodes.find((n) => n.type === 'trigger');
    current = t ? next(t.id) : null;
  } else if (resume.kind === 'event' || resume.kind === 'timeout') {
    const node = byId.get(current);
    if (node?.type === 'wait') current = next(current, resume.kind === 'event' ? 'event' : 'timeout');
    else if (node?.type === 'delay') current = next(current);
    delete context.wait;
  } else if (resume.kind === 'due') {
    const node = byId.get(current);
    if (node?.type === 'delay') current = next(current);
    else if (node?.type === 'wait') current = next(current, 'timeout');
    delete context.wait;
  }
  for (let steps = 0; steps < 60; steps++) {
    if (!current) return { actions, state: { status: 'completed', current_node: null, waiting_until: null, context } };
    const n = byId.get(current);
    if (!n) return { actions, state: { status: 'failed', current_node: current, waiting_until: null, context, error: 'missing_step' } };
    const c = n.config;
    switch (n.type) {
      case 'trigger': current = next(n.id); break;
      case 'condition': current = next(n.id, evaluateCondition(c, ctx) ? 'yes' : 'no'); break;
      case 'send':
        actions.push({ kind: 'send', node: n.id, template: c.template, channels: c.channels || [], purpose: c.purpose || 'transactional', mode: c.mode || 'all', rules: c.rules || [] });
        current = next(n.id); break;
      case 'task':
        actions.push({ kind: 'task', node: n.id, task_type: c.task_type, role: c.role || 'customer_service', note: c.note || n.label });
        current = next(n.id); break;
      case 'stage':
        actions.push({ kind: 'stage', node: n.id, stage: c.stage });
        current = next(n.id); break;
      case 'goal':
        actions.push({ kind: 'goal', node: n.id, stage: 'converted' });
        return { actions, state: { status: 'completed', current_node: n.id, waiting_until: null, context } };
      case 'end':
        return { actions, state: { status: 'completed', current_node: n.id, waiting_until: null, context } };
      case 'delay': {
        const until = new Date(now.getTime() + durationMs(c));
        return { actions, state: { status: 'waiting', current_node: n.id, waiting_until: until.toISOString(), context } };
      }
      case 'wait': {
        const until = new Date(now.getTime() + durationMs(c.timeout));
        context.wait = { node: n.id, event: c.event || null, signal: c.signal || null, since: now.toISOString() };
        return { actions, state: { status: 'waiting', current_node: n.id, waiting_until: until.toISOString(), context } };
      }
      default:
        return { actions, state: { status: 'failed', current_node: n.id, waiting_until: null, context, error: 'unknown_step' } };
    }
  }
  return { actions, state: { status: 'failed', current_node: current, waiting_until: null, context, error: 'too_many_steps' } };
}

/** Does an incoming event satisfy the wait the run is in? */
export function waitSatisfied(run, event) {
  const w = run.context?.wait;
  if (!w || run.status !== 'waiting') return false;
  if (w.since && new Date(event.occurred_at) < new Date(w.since)) return false;
  if (w.signal) return event.event_type === 'journey_signal' && event.metadata?.signal === w.signal && (!event.metadata?.run_id || event.metadata.run_id === run.id);
  if (w.event !== event.event_type) return false;
  if (run.product && event.product_key && run.product !== event.product_key) return false;
  return true;
}

// ---------------------------------------------------------------- guards

/** Local time parts in a timezone. */
function localParts(date, timeZone) {
  try {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false });
    const [h, m] = f.format(date).split(':').map(Number);
    return { h: h % 24, m };
  } catch { return localParts(date, 'Africa/Lagos'); }
}
const toMin = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h % 24) * 60 + (m || 0); };

/**
 * If `date` falls in quiet hours for the customer's timezone, return the first
 * allowed time; otherwise return `date` unchanged. Transactional messages are
 * never held unless the settings say so.
 */
export function applyQuietHours(date, { timezone = 'Africa/Lagos', quiet = {}, kind = 'marketing' } = {}) {
  const applies = Array.isArray(quiet.applies_to) ? quiet.applies_to : ['marketing', 'reminder'];
  if (!applies.includes(kind) || !quiet.start || !quiet.end) return date;
  const start = toMin(quiet.start), end = toMin(quiet.end);
  const { h, m } = localParts(date, timezone || quiet.timezone || 'Africa/Lagos');
  const now = h * 60 + m;
  const inQuiet = start > end ? now >= start || now < end : now >= start && now < end;
  if (!inQuiet) return date;
  const wait = ((end - now) + 1440) % 1440;
  const out = new Date(date.getTime() + wait * 60e3);
  out.setUTCSeconds(0, 0);
  return out;
}

/**
 * Frequency cap. `recent` = timestamps (ISO) of messages already queued/sent to
 * this customer, with their purpose. Returns null when allowed, or the time to
 * defer to.
 */
export function capDeferral(recent, purpose, caps = {}, now = new Date()) {
  const day = 86400e3, week = 7 * day;
  const t = now.getTime();
  const list = (recent || []).map((r) => ({ at: new Date(r.at).getTime(), purpose: r.purpose })).filter((r) => Number.isFinite(r.at));
  const within = (ms, p) => list.filter((r) => t - r.at < ms && (!p || r.purpose === p));
  const oldestPlus = (rows, ms) => new Date(Math.min(...rows.map((r) => r.at)) + ms + 60e3);
  if (caps.all_per_day && purpose === 'marketing') {
    const rows = within(day);
    if (rows.length >= caps.all_per_day) return oldestPlus(rows, day);
  }
  if (purpose !== 'marketing') return null;
  if (caps.marketing_per_day) { const rows = within(day, 'marketing'); if (rows.length >= caps.marketing_per_day) return oldestPlus(rows, day); }
  if (caps.marketing_per_week) { const rows = within(week, 'marketing'); if (rows.length >= caps.marketing_per_week) return oldestPlus(rows, week); }
  return null;
}

/** Channel permission for a contact. Returns null if allowed or a reason. */
export function consentBlock(contact, channel, purpose, { suppressed = false } = {}) {
  if (!contact || contact.status !== 'active') return 'contact_not_active';
  if (suppressed) return 'suppressed';
  if (channel === 'email') {
    if (!contact.email) return 'no_email';
    if (purpose === 'marketing' && !contact.marketing_consent) return 'no_marketing_consent';
    return null;
  }
  if (!(contact.whatsapp_phone || contact.phone)) return 'no_phone';
  if (channel === 'whatsapp' && !contact.whatsapp_opt_in) return 'no_whatsapp_opt_in';
  if (channel === 'sms' && !contact.sms_opt_in) return 'no_sms_opt_in';
  if (purpose === 'marketing' && !contact.marketing_consent) return 'no_marketing_consent';
  return null;
}

/** Business-rule gate: every rule a send uses must be confirmed before live use. */
export function unconfirmedRules(ruleKeys, rules = {}) {
  return (ruleKeys || []).filter((k) => !(rules[k] && rules[k].confirmed === true));
}

/** Idempotency key for one message of one run step. */
export function messageKey(runId, nodeId, channel) { return `run:${runId}:${nodeId}:${channel}`; }

/** Event product resolver (mirrors landshop_comm_resolve_product). */
export function resolveProduct(value, aliases = {}, products = []) {
  if (!value) return null;
  const v = String(value).trim().toLowerCase();
  if (aliases[v]) return aliases[v];
  return products.includes(v) ? v : null;
}

/**
 * Dry run a workflow for a sample customer, with no database and no sending.
 * choices: { [waitNodeId]: 'event' | 'timeout' } (default 'event'). Loops are
 * followed at most `maxRepeats` times so repeating journeys stay readable.
 * Returns { steps: [{day, node, type, label, detail}], outcome, days }.
 */
/** @param {any} graphInput @param {{ctx?:any, choices?:Record<string,string>, maxRepeats?:number, triggerNode?:string|null}} [opts] */
export function simulate(graphInput, { ctx = {}, choices = {}, maxRepeats = 2, triggerNode = null } = {}) {
  const g = normaliseGraph(graphInput);
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const steps = [];
  let run = { current_node: null, context: {}, trigger_node: triggerNode };
  let resume = { kind: 'start' };
  let ms = 0;
  const seen = new Map();
  const trigger = g.nodes.find((n) => n.type === 'trigger' && (!triggerNode || n.id === triggerNode));
  if (trigger) steps.push({ day: 0, node: trigger.id, type: 'trigger', label: trigger.label, detail: trigger.config.event || '' });
  for (let guard = 0; guard < 80; guard++) {
    const { actions, state } = advance(run, g, ctx, new Date(Date.UTC(2027, 0, 1) + ms), resume);
    for (const a of actions) {
      const n = byId.get(a.node);
      const detail = a.kind === 'send' ? `${a.template} by ${a.channels.join(', ')}${a.purpose === 'marketing' ? ' (marketing)' : ''}${a.rules?.length ? `, needs rules: ${a.rules.join(', ')}` : ''}`
        : a.kind === 'task' ? `${a.task_type} for ${a.role}` : a.kind === 'stage' ? `stage ${a.stage}` : 'goal reached';
      steps.push({ day: Math.round(ms / 864e5 * 10) / 10, node: a.node, type: a.kind, label: n?.label || a.node, detail });
    }
    if (state.status !== 'waiting') {
      const end = byId.get(state.current_node);
      return { steps, outcome: state.status === 'failed' ? `failed (${state.error})` : end?.type === 'goal' ? 'goal reached' : 'ended', days: Math.round(ms / 864e5) };
    }
    const n = byId.get(state.current_node);
    const count = (seen.get(n.id) || 0) + 1;
    seen.set(n.id, count);
    if (count > maxRepeats + 1) return { steps, outcome: 'repeats (stopped after a few loops)', days: Math.round(ms / 864e5) };
    if (n.type === 'delay') {
      ms += durationMs(n.config) || 0;
      steps.push({ day: Math.round(ms / 864e5 * 10) / 10, node: n.id, type: 'delay', label: n.label, detail: `waited ${n.config.amount} ${n.config.unit}` });
      resume = { kind: 'due' };
    } else {
      const choice = choices[n.id] === 'timeout' ? 'timeout' : 'event';
      const limit = durationMs(n.config.timeout) || 0;
      ms += choice === 'timeout' ? limit : Math.min(limit, 864e5);
      steps.push({ day: Math.round(ms / 864e5 * 10) / 10, node: n.id, type: 'wait', label: n.label,
        detail: choice === 'timeout' ? `nothing happened within ${n.config.timeout?.amount} ${n.config.timeout?.unit}` : `${n.config.signal ? 'staff signal ' + n.config.signal : n.config.event} happened` });
      resume = { kind: choice };
    }
    run = { ...run, current_node: state.current_node, context: state.context };
  }
  return { steps, outcome: 'stopped (too many steps)', days: Math.round(ms / 864e5) };
}
