#!/usr/bin/env node
// Builds the seed migration for Landshop's product journeys and Grow templates.
// Every workflow is checked with the same validateGraph() the engine and the admin
// builder use, then written as SQL. All workflows are created as inactive drafts.
// Every amount, percentage and period from the Mortgage Xtra and Beta Mortgage
// diagrams is stored as a business rule with confirmed:false, so no workflow can go
// live until the owner confirms it against approved Landshop policy.
//
//   node scripts/build-comm-journeys.mjs            -> writes the migration
//   node scripts/build-comm-journeys.mjs --check    -> validates only
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { validateGraph, normaliseGraph } from '../packages/shared/comm/engine-core.mjs';
import { variableIssues } from '../packages/shared/comm/variables.mjs';

const OUT = new URL('../supabase/migrations/20261217091000_landshop_comm_engine_journeys.sql', import.meta.url);
const DIAGRAM_XTRA = 'Mortgage Xtra diagram (owner upload, 17 Dec 2026)';
const DIAGRAM_BETA = 'Beta Mortgage diagram (owner upload, 17 Dec 2026)';
const rule = (label, value, source) => ({ label, value, confirmed: false, source });
const d = (amount, unit = 'days') => ({ amount, unit });
// Email for received/approved/declined/inspection events is already sent by the
// automatic message rules, so journeys add only SMS/WhatsApp at those moments.
const SHORT = ['whatsapp', 'sms'];
const ALL = ['email', 'whatsapp', 'sms'];

// Tiny builder: n(id,type,label,config) and e(from,to,label)
function wf(def) {
  const nodes = [], edges = [];
  const n = (id, type, label, config = {}) => { nodes.push({ id, type, label, config }); return id; };
  const e = (from, to, label = 'next') => edges.push({ from, to, label });
  def(n, e);
  layout(nodes, edges);
  return { nodes, edges };
}
function layout(nodes, edges) {
  const depth = new Map(), col = new Map();
  const start = nodes.find((x) => x.type === 'trigger');
  const queue = [[start.id, 0, 0]];
  const used = new Map();
  while (queue.length) {
    const [id, dep, c] = queue.shift();
    if (depth.has(id)) continue;
    let cc = c; const key = (k) => `${dep}:${k}`;
    while (used.has(key(cc))) cc++;
    used.set(key(cc), id); depth.set(id, dep); col.set(id, cc);
    edges.filter((x) => x.from === id).forEach((x, i) => queue.push([x.to, dep + 1, cc + (x.label === 'no' || x.label === 'timeout' ? 1 : 0) + i * 0]));
  }
  for (const node of nodes) { node.x = 60 + (col.get(node.id) ?? 0) * 260; node.y = 40 + (depth.get(node.id) ?? 0) * 150; }
}

const workflows = [];

// ---------------------------------------------------------------- Mortgage Xtra
workflows.push({
  slug: 'journey-mortgage-xtra', name: 'Mortgage Xtra customer journey', category: 'journey', product: 'mortgage', entry_limit: 'once_per_product',
  responsible_role: 'Customer service and business development',
  description: 'From application to handover and yearly payments, following the Mortgage Xtra diagram. Staff signals move the journey at inspection, offer, equity payment and handover.',
  settings: {
    cancel_on: ['application_declined'],
    rules: {
      xtra_assessment_window: rule('Time allowed for assessment before staff are reminded', '14 days', 'Engineering default, not in the diagram'),
      xtra_equity_percent: rule('Equity contribution', '30% of the property value', DIAGRAM_XTRA),
      xtra_equity_window: rule('Approval after equity payment', 'Within 90 days', DIAGRAM_XTRA),
      xtra_annual_rate: rule('Yearly payment rate', '7% per year', DIAGRAM_XTRA),
      xtra_term_years: rule('Repayment period', '15 years', DIAGRAM_XTRA),
    },
  },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Mortgage Xtra application received', { event: 'application_received', product: 'mortgage', conditions: { 'event.product': 'mortgage_xtra' } });
    n('welcome', 'send', 'Welcome by SMS/WhatsApp (email sent by rule C01)', { template: 'C01', channels: SHORT, purpose: 'transactional', mode: 'first_available' });
    n('team', 'send', 'Introduce support team (X01)', { template: 'X01', channels: ['email'], purpose: 'transactional' });
    n('cs_call', 'task', 'Customer service welcome call', { task_type: 'call', role: 'Customer service', note: 'Welcome call: confirm details and explain the assessment steps.', due_hours: 24 });
    n('wait_assess', 'wait', 'Wait for assessment result', { event: 'application_approved', timeout: d(14) });
    n('assess_late', 'task', 'Assessment overdue: check status', { task_type: 'review', role: 'Credit and assessment', note: 'No outcome recorded within the assessment window.' });
    n('end1', 'end', 'End');
    n('approved_sms', 'send', 'Success by SMS/WhatsApp (email sent by rule C02)', { template: 'C02', channels: SHORT, purpose: 'transactional', mode: 'first_available' });
    n('approved_call', 'task', 'Congratulation call and book inspection', { task_type: 'call', role: 'Customer service', note: 'Congratulate the customer and agree an inspection date (physical or virtual).' });
    n('wait_insp', 'wait', 'Wait for inspection to be booked', { signal: 'inspection_booked', timeout: d(14) });
    n('prospect', 'send', 'Other property options (X02)', { template: 'X02', channels: ['email'], purpose: 'marketing' });
    n('prospect_call', 'task', 'Prospect follow-up call', { task_type: 'follow_up', role: 'Business development' });
    n('end2', 'end', 'End');
    n('insp_conf', 'send', 'Inspection confirmed (C03)', { template: 'C03', channels: ['sms', 'whatsapp'], purpose: 'transactional', mode: 'first_available' });
    n('wait_done', 'wait', 'Wait for inspection to happen', { signal: 'inspection_done', timeout: d(2) });
    n('insp_rem', 'send', 'Inspection reminder (C14)', { template: 'C14', channels: ['email', 'sms'], purpose: 'transactional' });
    n('wait_done2', 'wait', 'Wait for inspection (after reminder)', { signal: 'inspection_done', timeout: d(14) });
    n('offer', 'send', 'Offer letter ready (C04)', { template: 'C04', channels: ALL, purpose: 'transactional', mode: 'all' });
    n('wait_offer', 'wait', 'Wait for signed offer', { signal: 'offer_accepted', timeout: d(14) });
    n('offer_rem', 'send', 'Offer reminder (C16)', { template: 'C16', channels: ['email', 'sms'], purpose: 'transactional' });
    n('offer_call', 'task', 'Call about the unsigned offer', { task_type: 'call', role: 'Business development' });
    n('end3', 'end', 'End');
    n('funding', 'send', 'Account and funding notice (C17)', { template: 'C17', channels: ['email', 'sms'], purpose: 'transactional', rules: ['xtra_equity_percent'] });
    n('bd_call', 'task', 'Business development call about equity', { task_type: 'call', role: 'Business development', note: 'Explain the equity contribution and verified payment instructions.' });
    n('wait_equity', 'wait', 'Wait for equity payment', { signal: 'equity_paid', timeout: d(90) });
    n('equity_late', 'task', 'Equity not received: follow up', { task_type: 'follow_up', role: 'Business development' });
    n('end4', 'end', 'End');
    n('equity_conf', 'send', 'Equity payment confirmed (X04)', { template: 'X04', channels: ['email', 'sms'], purpose: 'transactional', rules: ['xtra_equity_percent', 'xtra_equity_window'] });
    n('converted', 'stage', 'Stage: converted', { stage: 'converted' });
    n('wait_handover', 'wait', 'Wait for handover readiness', { signal: 'handover_ready', timeout: d(120) });
    n('handover_late', 'task', 'Handover update needed', { task_type: 'review', role: 'Projects' });
    n('end5', 'end', 'End');
    n('handover', 'send', 'Handover appointment (X06)', { template: 'X06', channels: ALL, purpose: 'transactional' });
    n('handover_task', 'task', 'Arrange handover', { task_type: 'handover', role: 'Projects' });
    n('year', 'delay', 'Wait one year', { amount: 365, unit: 'days' });
    n('annual', 'send', 'Yearly payment reminder (X07)', { template: 'X07', channels: ['email', 'sms'], purpose: 'transactional', rules: ['xtra_annual_rate', 'xtra_term_years'] });
    e('t', 'welcome'); e('welcome', 'team'); e('team', 'cs_call'); e('cs_call', 'wait_assess');
    e('wait_assess', 'approved_sms', 'event'); e('wait_assess', 'assess_late', 'timeout'); e('assess_late', 'end1');
    e('approved_sms', 'approved_call'); e('approved_call', 'wait_insp');
    e('wait_insp', 'insp_conf', 'event'); e('wait_insp', 'prospect', 'timeout'); e('prospect', 'prospect_call'); e('prospect_call', 'end2');
    e('insp_conf', 'wait_done'); e('wait_done', 'offer', 'event'); e('wait_done', 'insp_rem', 'timeout'); e('insp_rem', 'wait_done2');
    e('wait_done2', 'offer', 'event'); e('wait_done2', 'prospect', 'timeout');
    e('offer', 'wait_offer'); e('wait_offer', 'funding', 'event'); e('wait_offer', 'offer_rem', 'timeout'); e('offer_rem', 'offer_call'); e('offer_call', 'end3');
    e('funding', 'bd_call'); e('bd_call', 'wait_equity'); e('wait_equity', 'equity_conf', 'event'); e('wait_equity', 'equity_late', 'timeout'); e('equity_late', 'end4');
    e('equity_conf', 'converted'); e('converted', 'wait_handover'); e('wait_handover', 'handover', 'event'); e('wait_handover', 'handover_late', 'timeout'); e('handover_late', 'end5');
    e('handover', 'handover_task'); e('handover_task', 'year'); e('year', 'annual'); e('annual', 'year');
  }),
});

// ---------------------------------------------------------------- Beta Mortgage
workflows.push({
  slug: 'journey-beta-mortgage', name: 'Beta Mortgage customer journey', category: 'journey', product: 'mortgage', entry_limit: 'once_per_product',
  responsible_role: 'Business development',
  description: 'Application, qualification, funding schedule and monthly payment follow-up, following the Beta Mortgage diagram. Staff record each payment with the payment_received signal.',
  settings: {
    cancel_on: ['application_declined'],
    rules: {
      beta_assessment_window: rule('Time allowed for assessment before staff are reminded', '14 days', 'Engineering default, not in the diagram'),
      beta_value_percent: rule('Qualification funding: share of property value', '30% of the property value within 6 months', DIAGRAM_BETA),
      beta_income_percent: rule('Qualification funding: share of monthly income', '2.5% of monthly income for 6 months', DIAGRAM_BETA),
      beta_payment_options: rule('Payment options', 'Pay in full or over 6 months', DIAGRAM_BETA),
      beta_grace_period: rule('Grace period after a missed payment', '1 month', DIAGRAM_BETA),
      beta_default_charge: rule('Charge after the grace period', '5% (the rest of this sentence is cut off in the diagram)', DIAGRAM_BETA),
      beta_payment_cycle: rule('Expected time between payments before a reminder', '35 days', 'Engineering default, not in the diagram'),
    },
  },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Beta Mortgage application received', { event: 'application_received', product: 'mortgage', conditions: { 'event.product': 'beta_mortgage' } });
    n('welcome', 'send', 'Welcome by SMS/WhatsApp (email sent by rule B01)', { template: 'B01', channels: SHORT, purpose: 'transactional', mode: 'first_available' });
    n('wait_assess', 'wait', 'Wait for qualification result', { event: 'application_approved', timeout: d(14) });
    n('assess_late', 'task', 'Assessment overdue: check status', { task_type: 'review', role: 'Credit and assessment' });
    n('end1', 'end', 'End');
    n('qualified', 'send', 'Qualification update (B02)', { template: 'B02', channels: ['email', 'sms'], purpose: 'transactional' });
    n('funding', 'send', 'Account and funding notice (C17)', { template: 'C17', channels: ['email', 'sms'], purpose: 'transactional' });
    n('bd_call', 'task', 'Business development call', { task_type: 'call', role: 'Business development', note: 'Explain the funding schedule and verified payment instructions.' });
    n('wait_start', 'wait', 'Wait for funding schedule to be agreed', { signal: 'funding_schedule_agreed', timeout: d(30) });
    n('start_late', 'task', 'Funding schedule not agreed: follow up', { task_type: 'follow_up', role: 'Business development' });
    n('end2', 'end', 'End');
    n('schedule', 'send', 'Full qualification funding notice (B03)', { template: 'B03', channels: ['email', 'sms'], purpose: 'transactional', rules: ['beta_value_percent', 'beta_income_percent', 'beta_payment_options'] });
    n('wait_pay', 'wait', 'Wait for the next payment', { signal: 'payment_received', timeout: d(35) });
    n('paid', 'send', 'Payment confirmation (B04)', { template: 'B04', channels: ['email', 'sms'], purpose: 'transactional' });
    n('reminder', 'send', 'Payment reminder (B05)', { template: 'B05', channels: ['email', 'sms', 'whatsapp'], purpose: 'transactional', mode: 'all' });
    n('wait_grace', 'wait', 'Grace period', { signal: 'payment_received', timeout: d(30) });
    n('default', 'send', 'Payment needs attention (B09)', { template: 'B09', channels: ['email', 'sms'], purpose: 'transactional', rules: ['beta_grace_period', 'beta_default_charge'] });
    n('default_call', 'task', 'Call about the missed payment', { task_type: 'call', role: 'Business development' });
    n('wait_after', 'wait', 'Wait after default notice', { signal: 'payment_received', timeout: d(30) });
    n('action', 'send', 'Action required (B10)', { template: 'B10', channels: ['email', 'sms'], purpose: 'transactional', rules: ['beta_default_charge'] });
    n('wait_final', 'wait', 'Final wait before formal notice', { signal: 'payment_received', timeout: d(14) });
    n('breach', 'task', 'Review formal breach notice (B11) before sending', { task_type: 'review', role: 'Legal', note: 'B11 is a formal notice. Legal must review and send it; the journey never sends it automatically.' });
    n('end3', 'end', 'End');
    e('t', 'welcome'); e('welcome', 'wait_assess'); e('wait_assess', 'qualified', 'event'); e('wait_assess', 'assess_late', 'timeout'); e('assess_late', 'end1');
    e('qualified', 'funding'); e('funding', 'bd_call'); e('bd_call', 'wait_start'); e('wait_start', 'schedule', 'event'); e('wait_start', 'start_late', 'timeout'); e('start_late', 'end2');
    e('schedule', 'wait_pay'); e('wait_pay', 'paid', 'event'); e('paid', 'wait_pay'); e('wait_pay', 'reminder', 'timeout');
    e('reminder', 'wait_grace'); e('wait_grace', 'paid', 'event'); e('wait_grace', 'default', 'timeout');
    e('default', 'default_call'); e('default_call', 'wait_after'); e('wait_after', 'paid', 'event'); e('wait_after', 'action', 'timeout');
    e('action', 'wait_final'); e('wait_final', 'paid', 'event'); e('wait_final', 'breach', 'timeout'); e('breach', 'end3');
  }),
});

workflows.push({
  slug: 'journey-beta-mortgage-milestone', name: 'Beta Mortgage: 90% milestone to loan and handover', category: 'journey', product: 'mortgage', entry_limit: 'once_per_product',
  responsible_role: 'Projects',
  description: 'Starts when staff record the ninety_percent_paid signal on a Beta Mortgage journey. Readiness notice, loan issue and status updates until handover.',
  settings: { rules: {
    beta_milestone_percent: rule('Payment milestone that starts this journey', '90% paid', DIAGRAM_BETA),
    beta_ready_after_loan: rule('Property ready after loan is issued', 'Within 90 days', DIAGRAM_BETA),
    beta_update_every: rule('Status update frequency', 'Every 30 days', 'Engineering default, not in the diagram'),
  } },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Staff signal: 90% paid', { event: 'journey_signal', product: 'mortgage', conditions: { 'event.metadata.signal': 'ninety_percent_paid' } });
    n('milestone', 'send', 'Milestone reached (B06)', { template: 'B06', channels: ['email', 'sms'], purpose: 'transactional', rules: ['beta_milestone_percent'] });
    n('readiness', 'send', 'Expected readiness (B08)', { template: 'B08', channels: ['email'], purpose: 'transactional' });
    n('wait_loan', 'wait', 'Wait for loan to be issued', { signal: 'loan_issued', timeout: d(120) });
    n('loan_late', 'task', 'Loan not issued: check status', { task_type: 'review', role: 'Finance' });
    n('end1', 'end', 'End');
    n('loan', 'send', 'Financing progressed (B07)', { template: 'B07', channels: ['email', 'sms'], purpose: 'transactional', rules: ['beta_ready_after_loan'] });
    n('wait_handover', 'wait', 'Wait for handover', { signal: 'handover_done', timeout: d(30) });
    n('status', 'send', 'Account status update (B12)', { template: 'B12', channels: ['email'], purpose: 'transactional', rules: ['beta_update_every'] });
    n('goal', 'goal', 'Handover complete', { goal: 'Property handed over' });
    e('t', 'milestone'); e('milestone', 'readiness'); e('readiness', 'wait_loan'); e('wait_loan', 'loan', 'event'); e('wait_loan', 'loan_late', 'timeout'); e('loan_late', 'end1');
    e('loan', 'wait_handover'); e('wait_handover', 'goal', 'event'); e('wait_handover', 'status', 'timeout'); e('status', 'wait_handover');
  }),
});

workflows.push({
  slug: 'journey-mortgage-not-qualified', name: 'Mortgage: not qualified and reapplication', category: 'journey', product: 'mortgage', entry_limit: 'every_time',
  responsible_role: 'Customer service',
  description: 'When a mortgage application is declined (diagram: failed path). Email C13 is sent by the automatic rule; this adds SMS and a later invitation to explore other options or reapply.',
  settings: { rules: { reapply_after: rule('When to invite the customer to explore options again', '30 days', 'Engineering default, not in the diagram') } },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Mortgage application declined', { event: 'application_declined', product: 'mortgage' });
    n('sms', 'send', 'Outcome by SMS (email sent by rule C13)', { template: 'C13', channels: ['sms'], purpose: 'transactional' });
    n('call', 'task', 'Courtesy call to explain next steps', { task_type: 'call', role: 'Customer service' });
    n('wait', 'delay', 'Wait 30 days', { amount: 30, unit: 'days' });
    n('options', 'send', 'Other options that may suit (X02)', { template: 'X02', channels: ['email'], purpose: 'marketing', rules: ['reapply_after'] });
    n('end', 'end', 'End');
    e('t', 'sms'); e('sms', 'call'); e('call', 'wait'); e('wait', 'options'); e('options', 'end');
  }),
});

// ---------------------------------------------------------------- Develop
workflows.push({
  slug: 'journey-develop', name: 'Develop land and house journey', category: 'journey', product: 'develop', entry_limit: 'once_per_product', responsible_role: 'Sales',
  description: 'From Develop application to inspection, offer and first payment.',
  settings: { rules: {} },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Develop application received', { event: 'application_received', product: 'develop' });
    n('welcome', 'send', 'Welcome to Develop (D01)', { template: 'D01', channels: ['sms', 'whatsapp'], purpose: 'transactional', mode: 'first_available' });
    n('call', 'task', 'Sales call to book an inspection', { task_type: 'call', role: 'Sales' });
    n('wait_book', 'wait', 'Wait for inspection booking', { signal: 'inspection_booked', timeout: d(7) });
    n('options', 'send', 'Other property options (D06)', { template: 'D06', channels: ['email'], purpose: 'marketing' });
    n('end1', 'end', 'End');
    n('booked', 'send', 'Inspection booked (D02)', { template: 'D02', channels: ['email', 'sms'], purpose: 'transactional' });
    n('wait_visit', 'wait', 'Wait for the inspection', { signal: 'inspection_done', timeout: d(3) });
    n('missed', 'send', 'We missed you (D04)', { template: 'D04', channels: ['email', 'sms'], purpose: 'transactional' });
    n('end2', 'end', 'End');
    n('thanks', 'send', 'Thank you for visiting (D05)', { template: 'D05', channels: ['email'], purpose: 'transactional' });
    n('wait_offer', 'wait', 'Wait for offer letter', { signal: 'offer_ready', timeout: d(14) });
    n('offer_late', 'task', 'Offer letter not issued: check', { task_type: 'review', role: 'Sales' });
    n('end3', 'end', 'End');
    n('offer', 'send', 'Offer letter ready (D07)', { template: 'D07', channels: ALL, purpose: 'transactional' });
    n('wait_pay', 'wait', 'Wait for first payment', { event: 'payment_verified', timeout: d(14) });
    n('pay_call', 'task', 'Follow up on first payment', { task_type: 'follow_up', role: 'Sales' });
    n('end4', 'end', 'End');
    n('paid', 'send', 'Initial payment received (D08)', { template: 'D08', channels: ['sms'], purpose: 'transactional' });
    n('goal', 'goal', 'First payment made', { goal: 'First payment made' });
    e('t', 'welcome'); e('welcome', 'call'); e('call', 'wait_book'); e('wait_book', 'booked', 'event'); e('wait_book', 'options', 'timeout'); e('options', 'end1');
    e('booked', 'wait_visit'); e('wait_visit', 'thanks', 'event'); e('wait_visit', 'missed', 'timeout'); e('missed', 'end2');
    e('thanks', 'wait_offer'); e('wait_offer', 'offer', 'event'); e('wait_offer', 'offer_late', 'timeout'); e('offer_late', 'end3');
    e('offer', 'wait_pay'); e('wait_pay', 'paid', 'event'); e('wait_pay', 'pay_call', 'timeout'); e('pay_call', 'end4'); e('paid', 'goal');
  }),
});

// ---------------------------------------------------------------- Incubate
workflows.push({
  slug: 'journey-incubate', name: 'Incubate investment journey', category: 'journey', product: 'incubate', entry_limit: 'once_per_product', responsible_role: 'Investments',
  description: 'Incubate application to recorded investment. Email I01 is sent by the automatic rule.',
  settings: { rules: {} },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Incubate application received', { event: 'application_received', product: 'incubate' });
    n('sms', 'send', 'Received by SMS (email sent by rule I01)', { template: 'I01', channels: ['sms'], purpose: 'transactional' });
    n('call', 'task', 'Investment officer call', { task_type: 'call', role: 'Investments' });
    n('wait', 'wait', 'Wait for payment', { event: 'payment_verified', timeout: d(10) });
    n('check', 'send', 'Payment being checked (I09)', { template: 'I09', channels: ['email'], purpose: 'transactional' });
    n('help', 'send', 'Help completing your enquiry (I08)', { template: 'I08', channels: ['email', 'sms'], purpose: 'transactional' });
    n('end1', 'end', 'End');
    n('recorded', 'send', 'Investment recorded (I02)', { template: 'I02', channels: ['email'], purpose: 'transactional' });
    n('goal', 'goal', 'Investment recorded');
    e('t', 'sms'); e('sms', 'call'); e('call', 'wait'); e('wait', 'check', 'event'); e('check', 'recorded'); e('recorded', 'goal');
    e('wait', 'help', 'timeout'); e('help', 'end1');
  }),
});

// ---------------------------------------------------------------- Grow
workflows.push({
  slug: 'journey-grow', name: 'Grow homeownership journey', category: 'journey', product: 'grow', entry_limit: 'once_per_product', responsible_role: 'Customer service',
  description: 'Built from the Grow communication templates (G01 to G07). Which application forms count as Grow is waiting for the owner to confirm, so this starts from staff signal grow_started for now.',
  settings: { rules: {
    grow_assessment_period: rule('Assessment period promised in the welcome mail', '10 days', 'Grow communication templates (owner upload, 17 Dec 2026)'),
    grow_form_mapping: rule('Which forms belong to Grow', 'Not confirmed', 'Owner to confirm'),
  } },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Staff signal: Grow journey started', { event: 'journey_signal', conditions: { 'event.metadata.signal': 'grow_started' } });
    n('welcome', 'send', 'Welcome (G01)', { template: 'G01', channels: ALL, purpose: 'transactional', rules: ['grow_assessment_period'] });
    n('wait_assess', 'wait', 'Wait for assessment result', { event: 'application_approved', timeout: d(10) });
    n('late', 'task', 'Assessment promised within 10 days: check', { task_type: 'review', role: 'Credit and assessment' });
    n('end1', 'end', 'End');
    n('approved', 'send', 'Plan approved (G02)', { template: 'G02', channels: ['email', 'sms'], purpose: 'transactional' });
    n('wait_insp', 'wait', 'Wait for inspection booking', { signal: 'inspection_booked', timeout: d(14) });
    n('insp_call', 'task', 'Call to book inspection', { task_type: 'call', role: 'Customer service' });
    n('end2', 'end', 'End');
    n('insp', 'send', 'Inspection confirmed (G03)', { template: 'G03', channels: ['email', 'sms'], purpose: 'transactional' });
    n('wait_offer', 'wait', 'Wait for offer letter', { signal: 'offer_ready', timeout: d(21) });
    n('offer_late', 'task', 'Offer letter not issued: check', { task_type: 'review', role: 'Sales' });
    n('end3', 'end', 'End');
    n('offer', 'send', 'Offer letter ready (G04)', { template: 'G04', channels: ALL, purpose: 'transactional' });
    n('wait_pay', 'wait', 'Wait for a payment', { event: 'payment_verified', timeout: d(30) });
    n('pay_call', 'task', 'Follow up on payment', { task_type: 'follow_up', role: 'Sales' });
    n('end4', 'end', 'End');
    n('paid', 'send', 'Payment confirmed (G05)', { template: 'G05', channels: ['email'], purpose: 'transactional' });
    n('wait_contract', 'wait', 'Wait for contract of sale', { signal: 'contract_ready', timeout: d(60) });
    n('contract', 'send', 'Contract of sale ready (G07)', { template: 'G07', channels: ['email', 'sms'], purpose: 'transactional' });
    n('goal', 'goal', 'Contract of sale issued');
    n('contract_late', 'task', 'Contract of sale not ready: check', { task_type: 'review', role: 'Legal' });
    n('end5', 'end', 'End');
    e('t', 'welcome'); e('welcome', 'wait_assess'); e('wait_assess', 'approved', 'event'); e('wait_assess', 'late', 'timeout'); e('late', 'end1');
    e('approved', 'wait_insp'); e('wait_insp', 'insp', 'event'); e('wait_insp', 'insp_call', 'timeout'); e('insp_call', 'end2');
    e('insp', 'wait_offer'); e('wait_offer', 'offer', 'event'); e('wait_offer', 'offer_late', 'timeout'); e('offer_late', 'end3');
    e('offer', 'wait_pay'); e('wait_pay', 'paid', 'event'); e('wait_pay', 'pay_call', 'timeout'); e('pay_call', 'end4');
    e('paid', 'wait_contract'); e('wait_contract', 'contract', 'event'); e('contract', 'goal'); e('wait_contract', 'contract_late', 'timeout'); e('contract_late', 'end5');
  }),
});

// ---------------------------------------------------------------- Property / project interest
workflows.push({
  slug: 'journey-property-interest', name: 'Property interest follow-up', category: 'marketing', product: 'property', entry_limit: 'once_per_product', responsible_role: 'Sales',
  description: 'For signed-in customers who looked at estates or projects (with consent) but have not applied. Marketing: needs consent, respects quiet hours and limits, stops if they reply or apply.',
  settings: { cancel_on: ['application_received', 'inspection_requested'], rules: {} },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Repeated interest in a property', { event: 'product_interest', product: 'property' });
    n('consent', 'condition', 'Allowed to send marketing?', { field: 'contact.marketing_consent', op: 'eq', value: 'true' });
    n('end0', 'end', 'End (no consent)');
    n('wait', 'delay', 'Wait a day', { amount: 1, unit: 'days' });
    n('nudge', 'send', 'Still exploring? (C19)', { template: 'C19', channels: ['email'], purpose: 'marketing' });
    n('wait2', 'wait', 'Wait for an inspection request', { event: 'inspection_requested', timeout: d(5) });
    n('call', 'task', 'Sales call offer', { task_type: 'call', role: 'Sales', note: 'Customer browsed estates; offer help, never pressure.' });
    n('goal', 'goal', 'Inspection requested');
    n('end', 'end', 'End');
    e('t', 'consent'); e('consent', 'wait', 'yes'); e('consent', 'end0', 'no'); e('wait', 'nudge'); e('nudge', 'wait2');
    e('wait2', 'goal', 'event'); e('wait2', 'call', 'timeout'); e('call', 'end');
  }),
});

// ---------------------------------------------------------------- General
workflows.push({
  slug: 'journey-abandoned-application', name: 'Unfinished application reminder', category: 'transactional', product: null, entry_limit: 'once_per_product', responsible_role: 'Customer service',
  description: 'When an application draft is left unfinished (24 hours by default, see Settings). One reminder, then a call task. Stops when the application is submitted.',
  settings: { cancel_on: ['application_received'], rules: {} },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Application left unfinished', { event: 'application_abandoned' });
    n('remind', 'send', 'Your draft is saved (C11)', { template: 'C11', channels: ['email', 'sms'], purpose: 'transactional', mode: 'first_available' });
    n('wait', 'wait', 'Wait for submission', { event: 'application_received', timeout: d(3) });
    n('call', 'task', 'Offer help completing the form', { task_type: 'call', role: 'Customer service' });
    n('goal', 'goal', 'Application submitted');
    n('end', 'end', 'End');
    e('t', 'remind'); e('remind', 'wait'); e('wait', 'goal', 'event'); e('wait', 'call', 'timeout'); e('call', 'end');
  }),
});
workflows.push({
  slug: 'journey-customer-reengagement', name: 'Re-engage inactive interested customers', category: 'marketing', product: null, entry_limit: 'once_per_product', responsible_role: 'Sales',
  description: 'For customers whose interest went quiet (30 days by default). One helpful message if they allow marketing.',
  settings: { cancel_on: ['application_received'], rules: {} },
  graph: wf((n, e) => {
    n('t', 'trigger', 'Interest has gone quiet', { event: 'customer_inactive' });
    n('consent', 'condition', 'Allowed to send marketing?', { field: 'contact.marketing_consent', op: 'eq', value: 'true' });
    n('send', 'send', 'Still exploring? (C19)', { template: 'C19', channels: ['email'], purpose: 'marketing' });
    n('end', 'end', 'End'); n('end0', 'end', 'End (no consent)');
    e('t', 'consent'); e('consent', 'send', 'yes'); e('consent', 'end0', 'no'); e('send', 'end');
  }),
});

// ---------------------------------------------------------------- Grow templates (G01-G07)
// Rewritten from the owner's Grow document with variables. The document's payment
// example contains real-looking customer details; it is not copied.
const FOOT = '\n\nBest regards,\nLandshop HQ';
const growTemplates = [
  { id: 'G01', subject: 'Thank you for choosing Landshop. Your journey to homeownership begins now', headline: 'Your journey to homeownership begins now',
    body: 'Dear {{first_name}},\n\nCongratulations on selecting a property with Landshop. We are glad to have you with us and look forward to supporting your property acquisition.\n\nWe will assess your application for {{plan}} over the next few days and let you know your qualification status as soon as the assessment is complete.\n\nIf you have any questions, please contact us at care@landshopnigeria.com or +234 1 888 0063.' + FOOT,
    sms: 'Landshop: Hi {{first_name}}, thank you for choosing Landshop. We are assessing your {{plan}} application and will update you soon. Questions? +234 1 888 0063',
    whatsapp: 'Hi {{first_name}}, thank you for choosing Landshop. We are assessing your {{plan}} application and will update you as soon as it is complete. Reply here if you have any questions.' },
  { id: 'G02', subject: 'Congratulations: your {{plan}} is approved', headline: 'Your plan is approved',
    body: 'Dear {{first_name}},\n\nWe are pleased to let you know that your {{plan}} application has been approved. Congratulations on this important step towards owning your home.\n\nWe assessed your application carefully and you meet the requirements. Our team will contact you shortly with the details of your approved plan, including its terms and payment schedule, and will answer any questions you have.\n\nIf you would like to speak with us sooner, contact care@landshopnigeria.com.' + FOOT,
    sms: 'Landshop: Congratulations {{first_name}}, your {{plan}} is approved. Our team will contact you with the next steps.',
    whatsapp: 'Congratulations {{first_name}}! Your {{plan}} application is approved. Our team will contact you shortly with the details and next steps.' },
  { id: 'G03', subject: 'Your property inspection is confirmed', headline: 'Your inspection is confirmed',
    body: 'Dear {{first_name}},\n\nWe are excited to help you move forward with {{plan}}. Your inspection of {{property}} is scheduled for {{inspection_date}} at {{inspection_time}}.\n\nA Landshop agent will guide you. For a physical inspection, please come to our office first and the agent will take you to the property. For a virtual inspection, the agent will show you around by video call.\n\nIf you have any special requirements, let us know and we will do our best to help.' + FOOT,
    sms: 'Landshop: Your inspection of {{property}} is confirmed for {{inspection_date}} at {{inspection_time}}. A Landshop agent will guide you.',
    whatsapp: 'Hi {{first_name}}, your inspection of {{property}} is confirmed for {{inspection_date}} at {{inspection_time}}. A Landshop agent will guide you, in person or by video call.' },
  { id: 'G04', subject: 'Action required: your offer letter for {{property}} is ready', headline: 'Your offer letter is ready',
    body: 'Dear {{first_name}},\n\nYour offer letter for {{property}} is ready. Please review it, sign it and return it to us at your earliest convenience.\n\nThe offer letter sets out the terms of the purchase, including the agreed price and payment plan. Please read it carefully before signing, and contact us if anything is unclear.\n\nYou can view it in your secure Landshop account.' + FOOT,
    sms: 'Landshop: Your offer letter for {{property}} is ready. Please review and sign it in your Landshop account.',
    whatsapp: 'Hi {{first_name}}, your offer letter for {{property}} is ready. Please review and sign it in your Landshop account, and message us if anything is unclear.' },
  { id: 'G05', subject: 'Payment confirmed: thank you for your commitment to homeownership', headline: 'Your payment is confirmed',
    body: 'Dear {{first_name}},\n\nThank you for your recent payment of {{payment_amount}} towards {{property}} (reference {{payment_ref}}). We confirm that we have received it.\n\nBuying a home is a significant investment and we appreciate the trust you have placed in Landshop. Our team is always available to answer your questions and support you through each step.' + FOOT,
    sms: 'Landshop: We have received your payment of {{payment_amount}} for {{property}}. Ref {{payment_ref}}. Thank you.',
    whatsapp: 'Hi {{first_name}}, we have received your payment of {{payment_amount}} for {{property}} (ref {{payment_ref}}). Thank you for your commitment.' },
  { id: 'G06', subject: 'Payment confirmed: {{property}} is fully paid', headline: 'Your full payment is confirmed',
    body: 'Dear {{first_name}},\n\nThank you for your full payment of {{payment_amount}} for {{property}} (reference {{payment_ref}}). We confirm that we have received it.\n\nThe process of transferring ownership to you now begins. Our team will contact you shortly with the details and will guide you through each step.\n\nIf you have any questions, please contact care@landshopnigeria.com or +234 1 888 0063.' + FOOT,
    sms: 'Landshop: Your full payment of {{payment_amount}} for {{property}} is confirmed. We will contact you about the ownership transfer.',
    whatsapp: 'Hi {{first_name}}, your full payment of {{payment_amount}} for {{property}} is confirmed. Our team will contact you about the ownership transfer.' },
  { id: 'G07', subject: 'Important: your contract of sale for {{property}} is ready', headline: 'Your contract of sale is ready',
    body: 'Dear {{first_name}},\n\nThe contract of sale for {{property}} is ready for your review and signature. Please visit our office at Suite 1, 3rd Floor, King\'s Deck, Alternative Route, off Chevron Drive, Lekki-Epe Expressway, Lagos, to collect it at your convenience.\n\nThe contract sets out the terms of the sale, including the agreed price and payment plan. We encourage you to review it carefully and seek legal advice if you wish. Our team will be happy to help with the signing.' + FOOT,
    sms: 'Landshop: Your contract of sale for {{property}} is ready for collection at our Lekki office. Call +234 1 888 0063 to arrange a time.',
    whatsapp: 'Hi {{first_name}}, your contract of sale for {{property}} is ready for collection at our Lekki office. Reply here to arrange a time.' },
];

// ---------------------------------------------------------------- validate + write
export { workflows, growTemplates };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
function main() {
const known = new Set(['A01', 'B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07', 'B08', 'B09', 'B10', 'B11', 'B12', 'C01', 'C02', 'C03', 'C04', 'C11', 'C13', 'C14', 'C16', 'C17', 'C19',
  'D01', 'D02', 'D04', 'D05', 'D06', 'D07', 'D08', 'I01', 'I02', 'I08', 'I09', 'X01', 'X02', 'X04', 'X06', 'X07', ...growTemplates.map((t) => t.id)]);
let failed = 0;
for (const w of workflows) {
  const issues = validateGraph(w.graph, { templates: known });
  const ruleKeys = new Set(Object.keys(w.settings.rules || {}));
  for (const n of w.graph.nodes) for (const r of n.config.rules || []) if (!ruleKeys.has(r)) issues.push(`step ${n.id} uses unknown rule ${r}`);
  if (issues.length) { failed++; console.error(`${w.slug}:\n  ${issues.join('\n  ')}`); }
  else console.log(`ok  ${w.slug} (${w.graph.nodes.length} steps, ${Object.keys(w.settings.rules).length} rules to confirm)`);
}
for (const t of growTemplates) {
  const issues = [t.subject, t.headline, t.body, t.sms, t.whatsapp].flatMap((s) => variableIssues(s));
  if (issues.length) { failed++; console.error(`${t.id}: ${issues.join('; ')}`); }
}
if (failed) process.exit(1);
if (process.argv.includes('--check')) process.exit(0);

const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const j = (v) => `${q(JSON.stringify(v))}::jsonb`;
const sql = [
  '-- Landshop product journeys and Grow templates. GENERATED by scripts/build-comm-journeys.mjs: edit that file, not this one.',
  '-- Everything here is an inactive draft. Workflows start in draft state; templates start as draft.',
  '-- Every figure from the diagrams is a business rule with confirmed=false, and live activation is refused until each is confirmed.',
  '-- Requires 20261217070000 and 20261217080000.',
  '',
  "insert into public.landshop_comm_templates(id,subject,headline,body,sms,whatsapp,state,product,category,channels,change_note) values",
  growTemplates.map((t) => ` (${q(t.id)},${q(t.subject)},${q(t.headline)},${q(t.body)},${q(t.sms)},${q(t.whatsapp)},'draft','grow','transactional',array['email','whatsapp','sms'],'Grow template rewritten with variables from the owner document (17 Dec 2026)')`).join(',\n'),
  'on conflict(id) do nothing;',
  '',
  'insert into public.automation_workflows(slug,name,description,state,draft_graph,settings,category,product,entry_limit,responsible_role) values',
  workflows.map((w) => ` (${q(w.slug)},${q(w.name)},${q(w.description)},'draft',${j(normaliseGraph(w.graph))},${j(w.settings)},${q(w.category)},${q(w.product)},${q(w.entry_limit)},${q(w.responsible_role)})`).join(',\n'),
  'on conflict(slug) do nothing;',
  '',
].join('\n');
writeFileSync(OUT, sql);
console.log(`wrote ${OUT.pathname}`);
}
