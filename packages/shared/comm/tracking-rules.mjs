// Pure helpers for consented behaviour tracking. Shared by the browser tracker and tests.
// Nothing here reads names, emails, phone numbers or form values.

export const CONSENT_KEY = 'landshop_tracking_consent';
export const SESSION_KEY = 'landshop_tracking_session';
export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const SCROLL_MARKS = [25, 50, 75, 100];

// Product from the path. Order matters: the first match wins.
const PRODUCT_PATHS = [
  [/^\/(develop|applications\/develop)(\/|$)/, 'develop'],
  [/^\/(incubate|applications\/incubate)(\/|$)/, 'incubate'],
  [/^\/(grow|applications\/grow)(\/|$)/, 'grow'],
  [/(mortgage|beta-mortgage|mortgage-xtra|loan-calculator)/, 'mortgage'],
  [/^\/(estates|homes|properties|projects|locations|offers|collections|plans)(\/|$)/, 'property'],
];
/** @param {string|null|undefined} path @returns {string|null} */
export function productForPath(path) {
  const p = String(path || '/').toLowerCase().split(/[?#]/)[0];
  for (const [re, product] of PRODUCT_PATHS) if (/** @type {RegExp} */ (re).test(p)) return /** @type {string} */ (product);
  return null;
}

// Paths that must never be tracked (tokens, auth callbacks, password screens).
export function isPrivatePath(path) {
  return /^\/(r|unsubscribe|auth|reset-password|update-password|api|admin|staff|reviewer)(\/|$)/.test(String(path || ''));
}

// Strip query strings and anything that looks like an id or token from a path.
export function cleanPath(path) {
  return String(path || '/').split(/[?#]/)[0]
    .split('/').map((seg) => (/^[0-9a-f-]{16,}$/i.test(seg) || /^[A-Za-z0-9_-]{24,}$/.test(seg) ? ':id' : seg))
    .join('/').slice(0, 200) || '/';
}

export function referrerHost(referrer, ownHost) {
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    return host && host !== ownHost ? host.slice(0, 120) : null;
  } catch { return null; }
}

export function newSessionId(random = () => Math.random()) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  let out = '';
  for (let i = 0; i < 24; i++) out += abc[Math.floor(random() * 64) % 64];
  return out;
}

// Reuse the stored session while it is fresh; otherwise start a new one.
export function nextSession(stored, now) {
  if (stored && typeof stored.id === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(stored.id) && now - Number(stored.at || 0) < SESSION_IDLE_MS) {
    return { id: stored.id, at: now, fresh: false };
  }
  return { id: null, at: now, fresh: true };
}

export function scrollMarksReached(ratio, already) {
  const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  return SCROLL_MARKS.filter((m) => pct >= m && !already.has(m));
}

export function timeBucket(seconds) {
  const s = Math.max(0, Math.round(seconds));
  if (s < 10) return '0-10s';
  if (s < 30) return '10-30s';
  if (s < 60) return '30-60s';
  if (s < 180) return '1-3m';
  if (s < 600) return '3-10m';
  return '10m+';
}

// A short label for a clicked control. Values that look like contact details are dropped.
export function safeLabel(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!t || /@/.test(t) || /[0-9][0-9 ()+-]{7,}[0-9]/.test(t)) return null;
  return t;
}

export function formName(form) {
  if (!form) return 'form';
  const raw = form.getAttribute?.('data-track-form') || form.getAttribute?.('aria-label') || form.getAttribute?.('name') || form.id || 'form';
  return String(raw).toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 40) || 'form';
}
