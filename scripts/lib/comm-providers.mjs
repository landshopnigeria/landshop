// Provider adapters. Each adapter has the same shape so a provider can be
// replaced without touching the engine:
//   send(message) -> {status:'accepted'|'retry'|'failed'|'uncertain', id?, delay?, error?}
//   check()       -> {status:'verified'|'error'|'not_configured', message}
// Secrets come only from server-side environment variables and are never logged.
import { normalisePhone, smsSegments } from '../../packages/shared/comm/sms.mjs';

const env = process.env;
const v = (n) => env[n]?.trim() || '';
const json = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return {}; } };
const outcome = (resp, data, idOf, name) => {
  if (resp.status === 429) return { status: 'retry', delay: 900, error: name + ' rate limited' };
  if (resp.status >= 500) return { status: 'uncertain', error: name + ' server error after the request was sent' };
  if (!resp.ok) return { status: 'failed', error: name + ' rejected the request (' + resp.status + (data?.ErrorCode ? ' / ' + data.ErrorCode : '') + ')' };
  const id = idOf(data);
  return id ? { status: 'accepted', id: String(id) } : { status: 'uncertain', error: name + ' response had no message id' };
};

export const postmark = {
  name: 'postmark', channel: 'email',
  configured: () => Boolean(v('LANDSHOP_POSTMARK_TRANSACTIONAL_TOKEN') && v('LANDSHOP_POSTMARK_TRANSACTIONAL_FROM')),
  async send({ to, subject, html, text, purpose, tag, metadata, unsubscribeUrl }) {
    const token = v('LANDSHOP_POSTMARK_TRANSACTIONAL_TOKEN');
    const from = v('LANDSHOP_POSTMARK_TRANSACTIONAL_FROM');
    if (!token || !from) return { status: 'failed', error: 'Email provider is not configured' };
    if (token === 'POSTMARK_API_TEST') return { status: 'failed', error: 'Postmark test token refused' };
    if (!/^([^@\s<>]+@landshopnigeria\.com|[^<>]*<[^@\s<>]+@landshopnigeria\.com>)$/i.test(from)) return { status: 'failed', error: 'Sender must be a verified @landshopnigeria.com address' };
    const resp = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'X-Postmark-Server-Token': token, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        From: from, To: to, Subject: subject, HtmlBody: html, TextBody: text,
        MessageStream: purpose === 'marketing' ? (v('LANDSHOP_POSTMARK_BROADCAST_STREAM') || 'broadcast') : 'outbound',
        Tag: tag || 'LandshopAutomation', TrackOpens: true, TrackLinks: 'None', Metadata: metadata || {},
        // One-click unsubscribe (RFC 8058) for marketing mail.
        Headers: purpose === 'marketing' && unsubscribeUrl ? [
          { Name: 'List-Unsubscribe', Value: `<${unsubscribeUrl}>` },
          { Name: 'List-Unsubscribe-Post', Value: 'List-Unsubscribe=One-Click' },
        ] : [],
      }),
    });
    const data = await json(resp);
    if (data?.ErrorCode === 406) return { status: 'failed', error: 'Recipient is inactive at Postmark (bounced or unsubscribed)' };
    return outcome(resp, data, (d) => !d.ErrorCode && d.MessageID, 'Postmark');
  },
  async check() {
    const token = v('LANDSHOP_POSTMARK_TRANSACTIONAL_TOKEN');
    if (!token) return { status: 'not_configured', message: 'Postmark server token is not set' };
    const r = await fetch('https://api.postmarkapp.com/server', { headers: { 'X-Postmark-Server-Token': token, Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
    return r.ok ? { status: 'verified', message: 'Postmark server token accepted' } : { status: 'error', message: 'Postmark refused the token (' + r.status + ')' };
  },
};

const GRAPH = 'https://graph.facebook.com/v23.0/';
export const metaWhatsapp = {
  name: 'meta_cloud', channel: 'whatsapp',
  configured: () => Boolean(v('LANDSHOP_WHATSAPP_ACCESS_TOKEN') && /^\d{6,30}$/.test(v('LANDSHOP_WHATSAPP_PHONE_NUMBER_ID'))),
  // Business-initiated messages must use a Meta-approved template. `params` are
  // the body variables in the order they appear in the approved template.
  async sendTemplate({ to, templateName, language = 'en', params = [] }) {
    const phone = normalisePhone(to);
    if (!phone) return { status: 'failed', error: 'Invalid WhatsApp number' };
    if (!/^[a-z0-9_]{3,120}$/.test(templateName || '')) return { status: 'failed', error: 'No approved WhatsApp template is assigned' };
    const template = { name: templateName, language: { code: language } };
    if (params.length) template.components = [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: String(p).slice(0, 1000) })) }];
    return this._post({ messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, type: 'template', template });
  },
  // Free text is only allowed within 24 hours of the customer's last message.
  async sendText({ to, text }) {
    const phone = normalisePhone(to);
    if (!phone) return { status: 'failed', error: 'Invalid WhatsApp number' };
    return this._post({ messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, type: 'text', text: { preview_url: false, body: String(text).slice(0, 4096) } });
  },
  async _post(body) {
    const token = v('LANDSHOP_WHATSAPP_ACCESS_TOKEN'), id = v('LANDSHOP_WHATSAPP_PHONE_NUMBER_ID');
    if (!token || !/^\d{6,30}$/.test(id)) return { status: 'failed', error: 'WhatsApp provider is not configured' };
    const resp = await fetch(GRAPH + id + '/messages', { method: 'POST', signal: AbortSignal.timeout(15000), headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await json(resp);
    return outcome(resp, data, (d) => d.messages?.[0]?.id, 'WhatsApp');
  },
  async check() {
    const token = v('LANDSHOP_WHATSAPP_ACCESS_TOKEN'), id = v('LANDSHOP_WHATSAPP_PHONE_NUMBER_ID');
    if (!token || !id) return { status: 'not_configured', message: 'WhatsApp access token or phone number id is not set' };
    const r = await fetch(GRAPH + id + '?fields=verified_name,quality_rating', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(10000) });
    const d = await json(r);
    return r.ok ? { status: 'verified', message: 'WhatsApp number connected' + (d.quality_rating ? ' (quality ' + d.quality_rating + ')' : '') } : { status: 'error', message: 'Meta refused the credentials (' + r.status + ')' };
  },
};

export const termii = {
  name: 'termii', channel: 'sms',
  configured: () => Boolean(v('LANDSHOP_TERMII_API_KEY') && /^[a-zA-Z0-9 ]{3,11}$/.test(v('LANDSHOP_TERMII_SENDER_ID'))),
  async send({ to, text, maxSegments = 3 }) {
    const key = v('LANDSHOP_TERMII_API_KEY'), sender = v('LANDSHOP_TERMII_SENDER_ID');
    if (!key || !/^[a-zA-Z0-9 ]{3,11}$/.test(sender)) return { status: 'failed', error: 'SMS provider is not configured' };
    const phone = normalisePhone(to);
    if (!phone) return { status: 'failed', error: 'Invalid phone number' };
    const seg = smsSegments(text);
    if (!seg.segments || seg.segments > maxSegments) return { status: 'failed', error: `SMS is ${seg.segments} segments; the limit is ${maxSegments}` };
    const base = v('LANDSHOP_TERMII_BASE_URL') || 'https://api.ng.termii.com';
    if (!/^https:\/\/[a-z0-9.-]+\.termii\.com$/.test(base)) return { status: 'failed', error: 'Untrusted SMS endpoint' };
    const resp = await fetch(base + '/api/sms/send', { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: phone, from: sender, sms: text, type: 'plain', channel: v('LANDSHOP_TERMII_CHANNEL') || 'dnd', api_key: key }) });
    const data = await json(resp);
    return outcome(resp, data, (d) => d.message_id || d.messageId, 'Termii');
  },
  async check() {
    const key = v('LANDSHOP_TERMII_API_KEY');
    if (!key) return { status: 'not_configured', message: 'Termii API key is not set' };
    const base = v('LANDSHOP_TERMII_BASE_URL') || 'https://api.ng.termii.com';
    const r = await fetch(base + '/api/get-balance?api_key=' + encodeURIComponent(key), { signal: AbortSignal.timeout(10000) });
    const d = await json(r);
    return r.ok ? { status: 'verified', message: 'Termii key accepted' + (d.balance !== undefined ? ' (balance ' + d.balance + ' ' + (d.currency || '') + ')' : '') } : { status: 'error', message: 'Termii refused the key (' + r.status + ')' };
  },
};

export const providers = { email: postmark, whatsapp: metaWhatsapp, sms: termii };
