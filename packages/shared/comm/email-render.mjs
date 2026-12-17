// Landshop email renderer. The admin preview and the dispatcher both call
// renderEmail(), so the preview is exactly what the customer receives.
// Layout: table-based, max 600px, inline styles, compact logo, one screen
// where the content allows, works in Gmail, Outlook and Apple Mail.
import { fillVariables, valuesFor } from './variables.mjs';

export const SITE = 'https://www.landshopnigeria.com';
export const DEFAULT_LOGO = SITE + '/media/logo-transparent.png';
export const BRAND = { deep: '#073f34', green: '#2ba47a', orange: '#f26b10', charcoal: '#1d2925', mint: '#edf8f4', border: '#d7e8df', muted: '#5a7367' };

export const DEFAULT_THEME = {
  background: '#f4faf7', card: '#ffffff', text: '#284e41', heading: BRAND.deep, muted: BRAND.muted,
  accent: BRAND.orange, primary: BRAND.green, border: BRAND.border, radius: 14,
  fontFamily: 'Arial, Helvetica, sans-serif', fontSize: 15, headingSize: 22, padding: 26, blockGap: 14,
};
export const DEFAULT_FOOTER = {
  company: 'LANDSHOP LIMITED',
  address: "Suite 1, 3rd Floor, King's Deck, Alternative Route, Chevron Drive, Lekki-Epe Expressway, Lagos, Nigeria.",
  contact: 'care@landshopnigeria.com',
  links: [{ label: 'www.landshopnigeria.com', url: SITE }],
  note: '',
};

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLOR = /^#[0-9a-fA-F]{6}$/;
const color = (v, d) => (COLOR.test(String(v || '')) ? v : d);
const num = (v, d, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const FONTS = ['Arial, Helvetica, sans-serif', 'Helvetica, Arial, sans-serif', "'Segoe UI', Arial, sans-serif", 'Georgia, serif', 'Verdana, sans-serif'];
// Only Landshop-hosted https images and links (plus mailto/tel and template variables).
export function safeUrl(url, { image = false } = {}) {
  const u = String(url || '').trim();
  if (!u) return null;
  if (/^\{\{\s*[a-z_]+\s*\}\}$/.test(u)) return u;
  if (!image && /^(mailto:[^\s<>"]+|tel:\+?[0-9 ]{6,20})$/i.test(u)) return u;
  if (/^https:\/\/([a-z0-9-]+\.)*landshopnigeria\.com(\/[^\s<>"]*)?$/i.test(u)) return u;
  if (/^\/(media|images|brand|owner)\/[A-Za-z0-9_./-]+$/.test(u)) return SITE + u;
  return null;
}

/** Turn a legacy template (subject/headline/body) into a block design. */
export function designFromTemplate(t = {}) {
  const paragraphs = String(t.body || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const blocks = [{ type: 'heading', text: t.headline || t.subject || 'A note from Landshop' }, { type: 'text', text: 'Dear {{first_name}},' }];
  for (const p of paragraphs) if (!/^(hello|dear)\s+\{\{\s*first_name\s*\}\},?$/i.test(p)) blocks.push({ type: 'text', text: p });
  if (t.image_url) blocks.push({ type: 'image', url: t.image_url, alt: 'Landshop property photograph' });
  blocks.push({ type: 'button', label: 'Visit your secure account', url: '{{customer_portal_link}}' });
  return { theme: {}, logo: { url: DEFAULT_LOGO, width: 120, align: 'center' }, blocks, footer: {} };
}

function normaliseDesign(template) {
  const raw = template.email_design && typeof template.email_design === 'object' && Array.isArray(template.email_design.blocks) && template.email_design.blocks.length
    ? template.email_design : designFromTemplate(template);
  const th = { ...DEFAULT_THEME, ...(raw.theme || {}) };
  const theme = {
    background: color(th.background, DEFAULT_THEME.background), card: color(th.card, DEFAULT_THEME.card),
    text: color(th.text, DEFAULT_THEME.text), heading: color(th.heading, DEFAULT_THEME.heading), muted: color(th.muted, DEFAULT_THEME.muted),
    accent: color(th.accent, DEFAULT_THEME.accent), primary: color(th.primary, DEFAULT_THEME.primary), border: color(th.border, DEFAULT_THEME.border),
    radius: num(th.radius, 14, 0, 28), fontFamily: FONTS.includes(th.fontFamily) ? th.fontFamily : DEFAULT_THEME.fontFamily,
    fontSize: num(th.fontSize, 15, 13, 18), headingSize: num(th.headingSize, 22, 18, 30), padding: num(th.padding, 26, 14, 40), blockGap: num(th.blockGap, 14, 6, 28),
  };
  const logo = { url: safeUrl(raw.logo?.url, { image: true }) || DEFAULT_LOGO, width: num(raw.logo?.width, 120, 70, 180), align: ['left', 'center', 'right'].includes(raw.logo?.align) ? raw.logo.align : 'center', hidden: raw.logo?.hidden === true };
  const footer = { ...DEFAULT_FOOTER, ...(raw.footer || {}) };
  return { theme, logo, blocks: raw.blocks.slice(0, 30), footer };
}

function renderBlock(b, theme, fill) {
  const gap = theme.blockGap;
  const align = ['left', 'center', 'right'].includes(b.align) ? b.align : 'left';
  switch (b.type) {
    case 'heading': {
      const size = num(b.size, theme.headingSize, 16, 32);
      return `<h1 style="margin:0 0 ${gap}px;font-size:${size}px;line-height:1.25;color:${color(b.color, theme.heading)};font-weight:700;text-align:${align}">${fill(b.text)}</h1>` +
        (b.underline === false ? '' : `<div style="width:48px;height:3px;background:${theme.accent};border-radius:2px;margin:-4px ${align === 'center' ? 'auto' : '0'} ${gap}px"></div>`);
    }
    case 'text':
      return `<p style="margin:0 0 ${gap}px;font-size:${num(b.size, theme.fontSize, 12, 20)}px;line-height:1.6;color:${color(b.color, theme.text)};text-align:${align}">${fill(b.text).replace(/\n/g, '<br>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`;
    case 'button': {
      const url = safeUrl(b.url);
      if (!url) return '';
      const bg = color(b.background, theme.accent), fg = color(b.color, '#ffffff');
      const a = ['left', 'center', 'right'].includes(b.align) ? b.align : 'center';
      return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:4px 0 ${gap + 4}px"><tr><td align="${a}">` +
        `<a href="${fill(url)}" style="display:inline-block;background:${bg};color:${fg};text-decoration:none;font-weight:700;font-size:15px;line-height:1;padding:14px 22px;border-radius:${num(b.radius, 9, 0, 30)}px;border:1px solid ${color(b.border, bg)}">${fill(b.label || 'Continue')} &rarr;</a></td></tr></table>`;
    }
    case 'image': {
      const url = safeUrl(b.url, { image: true });
      if (!url) return '';
      const img = `<img src="${esc(url)}" alt="${esc(b.alt || '')}" width="548" style="display:block;width:100%;max-width:548px;height:auto;max-height:${num(b.maxHeight, 220, 80, 360)}px;object-fit:cover;border-radius:${Math.max(0, theme.radius - 4)}px;border:0;margin:0 auto">`;
      const link = safeUrl(b.link);
      return `<div style="margin:0 0 ${gap}px">${link ? `<a href="${fill(link)}">${img}</a>` : img}</div>`;
    }
    case 'note':
      return `<div style="margin:0 0 ${gap}px;padding:12px 14px;background:${color(b.background, BRAND.mint)};border-left:3px solid ${color(b.border, theme.primary)};border-radius:8px;font-size:13px;line-height:1.55;color:${theme.text}">${fill(b.text).replace(/\n/g, '<br>')}</div>`;
    case 'divider':
      return `<div style="height:1px;background:${color(b.color, theme.border)};margin:${gap}px 0"></div>`;
    case 'spacer':
      return `<div style="height:${num(b.height, 12, 4, 48)}px;line-height:1px;font-size:1px">&nbsp;</div>`;
    default:
      return '';
  }
}

/**
 * Render an email. `values` are the variables; missing ones throw (never send blanks).
 * Returns { subject, preview, html, text }.
 */
export function renderEmail(template, values, { purpose = 'transactional', year = new Date().getUTCFullYear() } = {}) {
  const fill = (s) => fillVariables(esc(s), values, esc);
  const plain = (s) => fillVariables(s, values);
  const d = normaliseDesign(template);
  const t = d.theme;
  const subject = plain(template.subject);
  const preview = template.preview_text ? plain(template.preview_text) : '';
  const body = d.blocks.map((b) => renderBlock(b, t, fill)).join('');
  const links = (d.footer.links || []).slice(0, 4).map((l) => { const u = safeUrl(l.url); return u ? `<a href="${esc(u)}" style="color:${t.primary};text-decoration:none">${esc(l.label || u)}</a>` : ''; }).filter(Boolean).join(' &nbsp;|&nbsp; ');
  const unsub = purpose === 'marketing'
    ? `<br><a href="${fill('{{unsubscribe_link}}')}" style="color:${t.muted}">Unsubscribe from marketing messages</a>`
    : '<br>We will never ask for your password or one-time code by email.';
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">' +
    `<title>${esc(subject)}</title><style>@media (max-width:620px){.ls-pad{padding:18px 16px!important}.ls-wrap{padding:10px 6px!important}}</style></head>` +
    `<body style="margin:0;padding:0;background:${t.background};font-family:${t.fontFamily};color:${t.text}">` +
    (preview ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preview)}${'&#847;&zwnj;&nbsp;'.repeat(30)}</div>` : '') +
    `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:${t.background}"><tr><td align="center" class="ls-wrap" style="padding:20px 10px">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background:${t.card};border:1px solid ${t.border};border-radius:${t.radius}px;overflow:hidden">` +
    (d.logo.hidden ? '' : `<tr><td align="${d.logo.align}" style="padding:18px ${t.padding}px 4px"><img src="${esc(d.logo.url)}" alt="Landshop" width="${d.logo.width}" style="display:block;width:${d.logo.width}px;max-width:${d.logo.width}px;height:auto;border:0${d.logo.align === 'center' ? ';margin:0 auto' : ''}"></td></tr>`) +
    `<tr><td class="ls-pad" style="padding:14px ${t.padding}px 8px">${body}</td></tr>` +
    `<tr><td align="center" style="padding:14px ${t.padding}px 18px;border-top:1px solid ${t.border};font-size:11.5px;line-height:1.65;color:${t.muted}">` +
    `<strong style="color:${t.heading};letter-spacing:.5px">${esc(d.footer.company)}</strong><br>${esc(d.footer.address)}<br>` +
    (d.footer.contact ? `<a href="mailto:${esc(d.footer.contact)}" style="color:${t.primary};text-decoration:none">${esc(d.footer.contact)}</a>${links ? ' &nbsp;|&nbsp; ' : ''}` : '') + links +
    (d.footer.note ? `<br>${esc(d.footer.note)}` : '') + unsub + `<br>&copy; ${year} Landshop Limited.</td></tr>` +
    '</table></td></tr></table></body></html>';
  const text = [subject, '', ...d.blocks.map((b) => {
    if (b.type === 'heading' || b.type === 'text' || b.type === 'note') return plain(b.text);
    if (b.type === 'button') { const u = safeUrl(b.url); return u ? `${plain(b.label || 'Continue')}: ${plain(u)}` : ''; }
    return '';
  }).filter(Boolean), '', 'Landshop Limited', SITE, purpose === 'marketing' ? 'Unsubscribe: ' + plain('{{unsubscribe_link}}') : ''].join('\n').trim();
  return { subject, preview, html, text };
}

/** Render WhatsApp or SMS text for a template. */
export function renderShortText(template, channel, values) {
  const src = channel === 'whatsapp' ? template.whatsapp : template.sms;
  let out = fillVariables(src, values);
  if (channel === 'sms' && template.category === 'marketing' && !/stop/i.test(out)) out += ' Reply STOP to opt out.';
  return out;
}

export { valuesFor };
