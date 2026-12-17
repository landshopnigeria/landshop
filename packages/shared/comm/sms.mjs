// SMS character counting and segmentation (GSM 03.38 7-bit vs UCS-2).
// Used by the template editor (live counter) and the dispatcher (refuses
// messages longer than the configured segment limit). SMS delivery receipts
// say only "delivered" or "failed": an SMS is never reported as opened or read.

const GSM_BASIC = '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\u001bÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM_EXTENDED = '^{}\\[~]|€\f';
const basic = new Set([...GSM_BASIC]);
const extended = new Set([...GSM_EXTENDED]);

/** @param {string} text */
export function smsEncoding(text) {
  for (const ch of String(text ?? '')) if (!basic.has(ch) && !extended.has(ch)) return 'UCS-2';
  return 'GSM-7';
}

/**
 * @param {string} text
 * @returns {{encoding:'GSM-7'|'UCS-2', units:number, segments:number, perSegment:number, remaining:number, nonGsm:string[]}}
 */
export function smsSegments(text) {
  const value = String(text ?? '');
  const encoding = smsEncoding(value);
  let units = 0;
  const nonGsm = [];
  for (const ch of value) {
    if (encoding === 'GSM-7') units += extended.has(ch) ? 2 : 1;
    else {
      units += ch.length; // UTF-16 code units (emoji count as 2)
      if (!basic.has(ch) && !extended.has(ch) && !nonGsm.includes(ch)) nonGsm.push(ch);
    }
  }
  const single = encoding === 'GSM-7' ? 160 : 70;
  const multi = encoding === 'GSM-7' ? 153 : 67;
  const segments = units === 0 ? 0 : units <= single ? 1 : Math.ceil(units / multi);
  const perSegment = segments <= 1 ? single : multi;
  const remaining = segments === 0 ? single : segments * perSegment - units;
  return { encoding, units, segments, perSegment, remaining, nonGsm };
}

/** Normalise a Nigerian or international number to E.164 digits without "+". */
export function normalisePhone(input) {
  let n = String(input ?? '').trim().replace(/[\s().-]/g, '');
  if (n.startsWith('+')) n = n.slice(1);
  else if (n.startsWith('00')) n = n.slice(2);
  else if (/^0[789][01]\d{8}$/.test(n)) n = '234' + n.slice(1);
  return /^[1-9]\d{7,14}$/.test(n) ? n : null;
}

/** True when an inbound SMS/WhatsApp text is an opt-out keyword. */
export function isOptOutKeyword(text) {
  return /^\s*(stop|stopall|unsubscribe|cancel|end|quit|opt\s*out)\s*[.!]?\s*$/i.test(String(text ?? ''));
}
export function isOptInKeyword(text) {
  return /^\s*(start|unstop|subscribe|yes)\s*[.!]?\s*$/i.test(String(text ?? ''));
}
