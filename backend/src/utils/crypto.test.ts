import { test } from 'node:test';
import assert from 'node:assert';
import { encryptSecret, decryptSecret } from './crypto';

test('encrypt/decrypt round-trips', () => {
  const samples = ['secretpw', '', 'UID|PASS|COOKIE|TOKEN', 'ünïcodé 日本語 🔒', 'x'.repeat(5000)];
  for (const s of samples) {
    const enc = encryptSecret(s);
    assert.notStrictEqual(enc, s, 'ciphertext must differ from plaintext');
    assert.match(enc, /^v\d+:/, 'must carry key version prefix');
    assert.strictEqual(decryptSecret(enc), s);
  }
});

test('ciphertext is non-deterministic (random IV)', () => {
  const a = encryptSecret('same');
  const b = encryptSecret('same');
  assert.notStrictEqual(a, b);
  assert.strictEqual(decryptSecret(a), 'same');
  assert.strictEqual(decryptSecret(b), 'same');
});

test('tampered ciphertext fails authentication', () => {
  const enc = encryptSecret('tamper-me');
  const parts = enc.split(':');
  const data = Buffer.from(parts[3], 'base64');
  data[0] ^= 0xff; // flip a bit
  parts[3] = data.toString('base64');
  assert.throws(() => decryptSecret(parts.join(':')));
});

test('empty/null decrypts to empty string', () => {
  assert.strictEqual(decryptSecret(null), '');
  assert.strictEqual(decryptSecret(undefined), '');
  assert.strictEqual(decryptSecret(''), '');
});
