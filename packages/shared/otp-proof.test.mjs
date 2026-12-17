import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.LANDSHOP_OTP_PROOF_SECRET = 'test-secret-test-secret-test-secret-123';
const { normaliseTo, signOtpProof, verifyOtpProof, hashCode, newCode } = await import('./otp-proof.ts');
test('otp proof: normalise, sign, verify and reject tampering', () => {
  assert.equal(normaliseTo('0803 123 4567'), '+2348031234567');
  assert.equal(normaliseTo(' Ada@Example.COM '), 'ada@example.com');
  assert.equal(normaliseTo('12'), null);
  const t = signOtpProof({ to: '+2348031234567', purpose: 'signup', channel: 'sms' });
  assert.equal(verifyOtpProof(t, { to: '08031234567', purpose: 'signup' }).ok, true);
  assert.equal(verifyOtpProof(t, { to: '08031234568', purpose: 'signup' }).reason, 'wrong_recipient');
  assert.equal(verifyOtpProof(t, { to: '08031234567', purpose: 'contact' }).reason, 'wrong_purpose');
  assert.equal(verifyOtpProof(t.slice(0, -2) + 'xx', { to: '08031234567', purpose: 'signup' }).ok, false);
  const old = signOtpProof({ to: 'a@b.co', purpose: 'signup', channel: 'email', ttlSeconds: -1 });
  assert.equal(verifyOtpProof(old, { to: 'a@b.co', purpose: 'signup' }).reason, 'expired');
  assert.match(newCode(), /^\d{6}$/);
  assert.notEqual(hashCode('a', '123456'), hashCode('b', '123456'));
});
