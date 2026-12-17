// Template variables. One list for the editor's variable picker, the preview
// and the dispatcher, so what staff see is what customers get.
// KYC and other sensitive data can never be used in a template.

export const TEMPLATE_VARIABLES = [
  { key: 'first_name', label: 'First name', sample: 'Ada' },
  { key: 'last_name', label: 'Last name', sample: 'Okafor' },
  { key: 'full_name', label: 'Full name', sample: 'Ada Okafor' },
  { key: 'email', label: 'Email', sample: 'ada@example.com' },
  { key: 'phone', label: 'Phone', sample: '+234 800 000 0000' },
  { key: 'product_name', label: 'Product name', sample: 'Grow' },
  { key: 'application_number', label: 'Application number', sample: 'LS-APP-TEST-0001' },
  { key: 'application_status', label: 'Application status', sample: 'Under review' },
  { key: 'property_name', label: 'Property name', sample: 'Sample Estate, Plot 12' },
  { key: 'project_name', label: 'Project name', sample: 'Sample Estate' },
  { key: 'inspection_date', label: 'Inspection date', sample: '20 Dec 2026' },
  { key: 'payment_due_date', label: 'Payment due date', sample: '31 Jan 2027' },
  { key: 'customer_portal_link', label: 'Customer portal link', sample: 'https://app.landshopnigeria.com/dashboard' },
  { key: 'application_link', label: 'Application link', sample: 'https://portal.landshopnigeria.com/applications' },
  { key: 'referral_link', label: 'Referral link', sample: 'https://portal.landshopnigeria.com/?mode=signup&ref=TEST' },
  { key: 'assigned_adviser', label: 'Assigned adviser', sample: 'Your Landshop adviser' },
  // Values already written by the existing database triggers.
  { key: 'plan', label: 'Plan (legacy)', sample: 'Beta Mortgage' },
  { key: 'property', label: 'Property (legacy)', sample: 'Sample Estate, Plot 12' },
  { key: 'application_ref', label: 'Application reference (legacy)', sample: 'LS-APP-TEST-0001' },
  { key: 'payment_amount', label: 'Payment amount', sample: '₦0.00 (test)' },
  { key: 'payment_ref', label: 'Payment reference', sample: 'TEST-REF-0001' },
  { key: 'due_date', label: 'Due date (legacy)', sample: '31 Jan 2027' },
  { key: 'inspection_time', label: 'Inspection time', sample: '11:00' },
  { key: 'reward_amount', label: 'Reward amount', sample: '₦0.00 (test)' },
  { key: 'referee_name', label: 'Referred person', sample: 'A new customer' },
  { key: 'account_officer', label: 'Account officer (legacy)', sample: 'Your Landshop adviser' },
  // Staff invitations (staff invites work, migration 20261217130000).
  { key: 'invite_url', label: 'Staff invitation link', sample: 'https://app.landshopnigeria.com/invite/TEST' },
  { key: 'role', label: 'Staff role', sample: 'Website editor' },
  { key: 'access', label: 'Staff access', sample: 'Website pages and media' },
  { key: 'expires', label: 'Link expires', sample: '24 Dec 2026' },
  // Correction requests (platform work, migration 20261217150000).
  { key: 'scope', label: 'What to correct', sample: 'application' },
  { key: 'message', label: 'Staff note', sample: 'Please check your employer name.' },
  { key: 'fields', label: 'Fields to correct', sample: 'Employer, Phone number' },
  { key: 'correction_url', label: 'Correction link', sample: 'https://app.landshopnigeria.com/dashboard#applications' },
  { key: 'unsubscribe_link', label: 'Unsubscribe link', sample: 'https://www.landshopnigeria.com/newsletter/unsubscribe' },
];
export const VARIABLE_KEYS = new Set(TEMPLATE_VARIABLES.map((v) => v.key));

// Anything that looks like identity, KYC or financial-account data is refused.
const SENSITIVE = /(bvn|nin\b|national_id|id_number|passport|kyc|account_number|bank|card|pin\b|password|otp|dob|date_of_birth|salary|income|next_of_kin|address|signature|selfie|document)/i;
export function isSensitiveVariable(key) { return SENSITIVE.test(String(key)); }

const PATTERN = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
/** Variables used by a piece of text. */
export function variablesIn(text) {
  const out = new Set();
  for (const m of String(text ?? '').matchAll(PATTERN)) out.add(m[1]);
  return [...out];
}
/** Problems with the variables used by a template text (for the editor and approval). */
export function variableIssues(text) {
  const issues = [];
  for (const key of variablesIn(text)) {
    if (isSensitiveVariable(key)) issues.push(`{{${key}}} is sensitive customer data and cannot be used in a message.`);
    else if (!VARIABLE_KEYS.has(key)) issues.push(`{{${key}}} is not a known variable.`);
  }
  return issues;
}
/**
 * Fill variables. Missing values throw, so a message is never sent with a blank
 * or a raw {{placeholder}}. `escape` is applied to each value (HTML for email).
 */
export function fillVariables(text, values, escape = (v) => v) {
  return String(text ?? '').replace(PATTERN, (_, key) => {
    if (isSensitiveVariable(key)) throw new Error(`Sensitive variable refused: ${key}`);
    if (!Object.hasOwn(values, key) || values[key] === null || values[key] === undefined || values[key] === '')
      throw new Error(`Template variable not available: ${key}`);
    return escape(String(values[key]));
  });
}
export function sampleValues() {
  return Object.fromEntries(TEMPLATE_VARIABLES.map((v) => [v.key, v.sample]));
}
/** Build safe values from a contact and event metadata (contact values win). */
export function valuesFor({ contact = {}, metadata = {}, extra = {} }) {
  const out = {};
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    for (const [k, v] of Object.entries(metadata)) {
      if (!/^[a-z][a-z0-9_]{1,40}$/.test(k) || isSensitiveVariable(k)) continue;
      if (typeof v !== 'string' && typeof v !== 'number') continue;
      const t = String(v).replace(/[\u0000-\u001f]/g, ' ').trim();
      if (t && t.length <= 200) out[k] = t;
    }
  }
  Object.assign(out, extra);
  const full = String(contact.full_name || '').trim();
  const parts = full.split(/\s+/).filter(Boolean);
  out.first_name = parts[0] || 'there';
  out.full_name = full || 'Landshop customer';
  if (parts.length > 1) out.last_name = parts[parts.length - 1];
  if (contact.email) out.email = contact.email;
  if (contact.phone) out.phone = contact.phone;
  // Legacy aliases both ways, so old and new template texts both work.
  out.application_number ??= out.application_ref;
  out.application_ref ??= out.application_number;
  out.property_name ??= out.property;
  out.property ??= out.property_name;
  out.payment_due_date ??= out.due_date;
  out.due_date ??= out.payment_due_date;
  out.product_name ??= out.plan;
  out.assigned_adviser ??= out.account_officer;
  out.customer_portal_link ??= 'https://app.landshopnigeria.com/dashboard';
  out.application_link ??= 'https://portal.landshopnigeria.com/applications';
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}
