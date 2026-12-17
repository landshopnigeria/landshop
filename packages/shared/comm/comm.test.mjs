import test from 'node:test';
import assert from 'node:assert/strict';
import { smsSegments, normalisePhone, isOptOutKeyword } from './sms.mjs';
import { fillVariables, variableIssues, valuesFor, sampleValues } from './variables.mjs';
import { renderEmail, renderShortText, designFromTemplate, safeUrl } from './email-render.mjs';
import { validateGraph, advance, triggerMatches, enrollmentKey, cancelReason, waitSatisfied, applyQuietHours, capDeferral, consentBlock, unconfirmedRules, evaluateCondition } from './engine-core.mjs';
import { buildXlsx, toCsv } from './export.mjs';

test('SMS segments: GSM-7 single, multi, extended and UCS-2', () => {
  assert.deepEqual(smsSegments('a'.repeat(160)).segments, 1);
  assert.equal(smsSegments('a'.repeat(161)).segments, 2);
  assert.equal(smsSegments('a'.repeat(306)).segments, 2);
  assert.equal(smsSegments('a'.repeat(307)).segments, 3);
  assert.equal(smsSegments('€'.repeat(80)).units, 160);
  const u = smsSegments('Hello ₦ ' + 'a'.repeat(70));
  assert.equal(u.encoding, 'UCS-2');
  assert.equal(u.segments, 2);
  assert.deepEqual(u.nonGsm, ['₦']);
  assert.equal(smsSegments('').segments, 0);
});

test('phone normalisation and opt-out keywords', () => {
  assert.equal(normalisePhone('0803 123 4567'), '2348031234567');
  assert.equal(normalisePhone('+234 803 123 4567'), '2348031234567');
  assert.equal(normalisePhone('12'), null);
  assert.ok(isOptOutKeyword(' STOP '));
  assert.ok(isOptOutKeyword('unsubscribe'));
  assert.ok(!isOptOutKeyword('please stop by the office'));
});

test('variables: missing values and sensitive keys are refused', () => {
  assert.throws(() => fillVariables('Hi {{first_name}}', {}), /not available/);
  assert.throws(() => fillVariables('{{bvn}}', { bvn: '1' }), /Sensitive/);
  assert.deepEqual(variableIssues('{{nin}} {{foo}} {{first_name}}').length, 2);
  const v = valuesFor({ contact: { full_name: 'Ada Okafor', email: 'a@example.com' }, metadata: { application_ref: 'X1', passport_no: 'zz', plan: 'Grow' } });
  assert.equal(v.first_name, 'Ada');
  assert.equal(v.last_name, 'Okafor');
  assert.equal(v.application_number, 'X1');
  assert.equal(v.product_name, 'Grow');
  assert.ok(!('passport_no' in v));
});

test('email renderer: escapes, compact logo, marketing unsubscribe, only Landshop links', () => {
  const t = { subject: 'Hi {{first_name}}', headline: 'Welcome', body: 'Line <b>one</b>\n\nTwo', preview_text: 'Preview {{first_name}}' };
  const values = { ...sampleValues(), first_name: '<Ada>' };
  const out = renderEmail(t, values);
  assert.equal(out.subject, 'Hi <Ada>');
  assert.ok(out.html.includes('&lt;Ada&gt;'));
  assert.ok(out.html.includes('Line &lt;b&gt;one&lt;/b&gt;'));
  assert.ok(out.html.includes('width="120"'));
  assert.ok(!out.html.includes('Unsubscribe from marketing'));
  assert.ok(renderEmail(t, values, { purpose: 'marketing' }).html.includes('Unsubscribe from marketing'));
  assert.equal(safeUrl('https://evil.example.com/x'), null);
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.ok(safeUrl('https://portal.landshopnigeria.com/applications'));
  const d = designFromTemplate(t);
  d.blocks.push({ type: 'button', label: 'Bad', url: 'https://evil.example.com' });
  assert.ok(!renderEmail({ ...t, email_design: d }, values).html.includes('evil.example.com'));
  assert.ok(out.text.includes('Two'));
});

test('SMS marketing text gets an opt-out line', () => {
  const t = { sms: 'Landshop: hi {{first_name}}', whatsapp: 'Hi {{first_name}}', category: 'marketing' };
  assert.match(renderShortText(t, 'sms', { first_name: 'Ada' }), /Reply STOP/);
  assert.equal(renderShortText(t, 'whatsapp', { first_name: 'Ada' }), 'Hi Ada');
});

const graph = {
  nodes: [
    { id: 't', type: 'trigger', config: { event: 'application_received', product: 'mortgage' } },
    { id: 'c', type: 'condition', config: { field: 'event.metadata.result', op: 'eq', value: 'success' } },
    { id: 'ok', type: 'send', config: { template: 'B02', channels: ['email', 'sms'], purpose: 'transactional' } },
    { id: 'bad', type: 'send', config: { template: 'C13', channels: ['email'], purpose: 'transactional' } },
    { id: 'call', type: 'task', config: { task_type: 'call', role: 'customer_service' } },
    { id: 'w', type: 'wait', config: { signal: 'inspection_done', timeout: { amount: 7, unit: 'days' } } },
    { id: 'rem', type: 'send', config: { template: 'C14', channels: ['email'], purpose: 'transactional' } },
    { id: 'g', type: 'goal', config: {} },
    { id: 'e', type: 'end', config: {} },
  ],
  edges: [
    { from: 't', to: 'c' }, { from: 'c', to: 'ok', label: 'yes' }, { from: 'c', to: 'bad', label: 'no' },
    { from: 'ok', to: 'call' }, { from: 'call', to: 'w' }, { from: 'w', to: 'g', label: 'event' }, { from: 'w', to: 'rem', label: 'timeout' },
    { from: 'rem', to: 'e' }, { from: 'bad', to: 'e' },
  ],
};

test('graph validation catches missing pieces and instant loops', () => {
  assert.deepEqual(validateGraph(graph), []);
  assert.ok(validateGraph({ nodes: [], edges: [] }).some((i) => /trigger/.test(i)));
  const loop = { nodes: [{ id: 't', type: 'trigger', config: { event: 'account_created' } }, { id: 'a', type: 'stage', config: { stage: 'engaged' } }, { id: 'b', type: 'stage', config: { stage: 'started' } }], edges: [{ from: 't', to: 'a' }, { from: 'a', to: 'b' }, { from: 'b', to: 'a' }] };
  assert.ok(validateGraph(loop).some((i) => /loop/.test(i)));
  const bad = structuredClone(graph); bad.nodes[2].config.channels = ['pigeon'];
  assert.ok(validateGraph(bad).some((i) => /channel/.test(i)));
});

test('engine walks branches, stops at waits, resumes on signal or timeout', () => {
  const now = new Date('2026-12-17T10:00:00Z');
  const r1 = advance({ id: 'r1', context: {} }, graph, { event: { metadata: { result: 'success' } } }, now);
  assert.deepEqual(r1.actions.map((a) => a.kind + ':' + (a.template || a.task_type)), ['send:B02', 'task:call']);
  assert.equal(r1.state.status, 'waiting');
  assert.equal(r1.state.current_node, 'w');
  assert.equal(r1.state.waiting_until, '2026-12-24T10:00:00.000Z');
  const failed = advance({ id: 'r2', context: {} }, graph, { event: { metadata: { result: 'failed' } } }, now);
  assert.deepEqual(failed.actions.map((a) => a.template), ['C13']);
  assert.equal(failed.state.status, 'completed');
  const run = { id: 'r1', status: 'waiting', ...r1.state };
  assert.ok(waitSatisfied(run, { event_type: 'journey_signal', metadata: { signal: 'inspection_done' }, occurred_at: '2026-12-18T00:00:00Z' }));
  assert.ok(!waitSatisfied(run, { event_type: 'journey_signal', metadata: { signal: 'other' }, occurred_at: '2026-12-18T00:00:00Z' }));
  const resumed = advance(run, graph, {}, now, { kind: 'event' });
  assert.deepEqual(resumed.actions.map((a) => a.kind), ['goal']);
  const timedOut = advance(run, graph, {}, now, { kind: 'due' });
  assert.deepEqual(timedOut.actions.map((a) => a.template), ['C14']);
});

test('trigger matching, enrolment keys and cancellation', () => {
  assert.ok(triggerMatches({ event: 'application_received', product: 'mortgage', conditions: { kind: 'beta_mortgage' } }, { event_type: 'application_received', product_key: 'mortgage', metadata: { kind: 'beta_mortgage' } }));
  assert.ok(!triggerMatches({ event: 'application_received', product: 'grow' }, { event_type: 'application_received', product_key: 'develop', metadata: {} }));
  const wf = { id: 'w1', entry_limit: 'once_per_product', category: 'journey', settings: { cancel_on: ['application_received'] } };
  assert.equal(enrollmentKey(wf, 'c1', 'grow', { id: 'e1' }), 'wf:w1:c:c1:p:grow');
  assert.equal(enrollmentKey({ ...wf, entry_limit: 'every_time' }, 'c1', 'grow', { id: 'e1' }), 'wf:w1:c:c1:e:e1');
  assert.equal(cancelReason(wf, { contact_id: 'c1', product: 'grow' }, { contact_id: 'c1', event_type: 'application_received', product_key: 'grow' }), 'cancel_on:application_received');
  assert.equal(cancelReason(wf, { contact_id: 'c1', product: 'grow' }, { contact_id: 'c1', event_type: 'application_received', product_key: 'develop' }), null);
  assert.equal(cancelReason(wf, { contact_id: 'c1' }, { contact_id: 'c1', event_type: 'opted_out' }), 'customer_opted_out');
  assert.equal(cancelReason({ ...wf, category: 'marketing' }, { contact_id: 'c1' }, { contact_id: 'c1', event_type: 'customer_replied' }), 'customer_replied');
  assert.equal(cancelReason(wf, { contact_id: 'c1' }, { contact_id: 'c2', event_type: 'opted_out' }), null);
});

test('quiet hours defer marketing to the morning in the customer timezone', () => {
  const quiet = { start: '20:00', end: '08:00', applies_to: ['marketing'] };
  const late = new Date('2026-12-17T21:30:00Z'); // 22:30 in Lagos (UTC+1)
  assert.equal(applyQuietHours(late, { quiet, kind: 'marketing' }).toISOString(), '2026-12-18T07:00:00.000Z');
  assert.equal(applyQuietHours(late, { quiet, kind: 'transactional' }), late);
  const noon = new Date('2026-12-17T11:00:00Z');
  assert.equal(applyQuietHours(noon, { quiet, kind: 'marketing' }), noon);
});

test('frequency caps defer extra marketing but never transactional', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const recent = [{ at: '2026-12-17T09:00:00Z', purpose: 'marketing' }];
  const d = capDeferral(recent, 'marketing', { marketing_per_day: 1 }, now);
  assert.ok(d instanceof Date && d > now);
  assert.equal(capDeferral(recent, 'transactional', { marketing_per_day: 1 }, now), null);
});

test('consent and business-rule gates', () => {
  const c = { status: 'active', email: 'a@example.com', phone: '2348031234567', marketing_consent: false, whatsapp_opt_in: true, sms_opt_in: false };
  assert.equal(consentBlock(c, 'email', 'transactional'), null);
  assert.equal(consentBlock(c, 'email', 'marketing'), 'no_marketing_consent');
  assert.equal(consentBlock(c, 'sms', 'transactional'), 'no_sms_opt_in');
  assert.equal(consentBlock(c, 'whatsapp', 'transactional'), null);
  assert.equal(consentBlock(c, 'email', 'transactional', { suppressed: true }), 'suppressed');
  assert.deepEqual(unconfirmedRules(['a', 'b'], { a: { confirmed: true }, b: { confirmed: false } }), ['b']);
  assert.ok(evaluateCondition({ field: 'interest.stage', op: 'in', value: 'started,submitted' }, { interest: { stage: 'started' } }));
});

test('exports: CSV escaping and a valid XLSX zip', () => {
  assert.equal(toCsv([{ a: 'x,y', b: 'q"z' }]), 'a,b\r\n"x,y","q""z"');
  assert.equal(toCsv([{ a: '=HYPERLINK("x")' }]).split('\r\n')[1], '"\'=HYPERLINK(""x"")"');
  const bytes = buildXlsx([{ name: 'Sheet', rows: [{ a: 1, b: 'two' }] }]);
  assert.equal(bytes[0], 0x50); assert.equal(bytes[1], 0x4b);
});

import { productForPath, isPrivatePath, cleanPath, scrollMarksReached, safeLabel, nextSession, timeBucket } from './tracking-rules.mjs';
test('tracking: product detection, private paths and minimisation', () => {
  assert.equal(productForPath('/develop/plans'), 'develop');
  assert.equal(productForPath('/applications/grow'), 'grow');
  assert.equal(productForPath('/mortgage-calculator'), 'mortgage');
  assert.equal(productForPath('/estates/famous-gardens'), 'property');
  assert.equal(productForPath('/about'), null);
  assert.ok(isPrivatePath('/unsubscribe/abc') && isPrivatePath('/r/xyz') && isPrivatePath('/admin/automation-centre'));
  assert.equal(cleanPath('/applications/3f2b6c1e-1111-4a2b-9c3d-1234567890ab?x=1'), '/applications/:id');
  assert.deepEqual(scrollMarksReached(0.8, new Set([25])), [50, 75]);
  assert.equal(safeLabel('Call 0803 123 4567'), null);
  assert.equal(safeLabel('ada@example.com'), null);
  assert.equal(safeLabel('  Apply   now '), 'Apply now');
  assert.equal(nextSession({ id: 'abcdefghijklmnop', at: 0 }, 31 * 60 * 1000).fresh, true);
  assert.equal(nextSession({ id: 'abcdefghijklmnop', at: 0 }, 60 * 1000).id, 'abcdefghijklmnop');
  assert.equal(timeBucket(45), '30-60s');
});

import { simulate } from './engine-core.mjs';
import { workflows } from '../../../scripts/build-comm-journeys.mjs';
test('simulate: every seeded journey runs on both happy and timeout paths', () => {
  for (const w of workflows) {
    const waits = w.graph.nodes.filter((n) => n.type === 'wait');
    const happy = simulate(w.graph, { ctx: { contact: { marketing_consent: true } } });
    assert.ok(!happy.outcome.startsWith('failed'), `${w.slug}: ${happy.outcome}`);
    const sad = simulate(w.graph, { ctx: { contact: { marketing_consent: false } }, choices: Object.fromEntries(waits.map((n) => [n.id, 'timeout'])) });
    assert.ok(!sad.outcome.startsWith('failed'), `${w.slug} timeout: ${sad.outcome}`);
  }
  const x = workflows.find((w) => w.slug === 'journey-mortgage-xtra');
  const r = simulate(x.graph, {});
  assert.ok(r.steps.some((s) => s.detail.startsWith('X04')), 'equity confirmation reached');
  assert.ok(r.steps.some((s) => s.detail.startsWith('X07')), 'yearly reminder reached');
});
