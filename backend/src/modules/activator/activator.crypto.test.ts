import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateLicenseKey } from './activator.crypto';

test('generateLicenseKey has the expected format', () => {
  const k = generateLicenseKey();
  // TIPA-XXXXX-XXXXX-XXXXX-XXXXX, Crockford base32 groups of 5.
  assert.match(k, /^TIPA-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
});

test('generateLicenseKey excludes ambiguous characters (I, L, O, U)', () => {
  for (let i = 0; i < 200; i++) {
    const body = generateLicenseKey().slice(5); // drop "TIPA-"
    assert.ok(!/[ILOU]/.test(body), `unexpected ambiguous char in ${body}`);
  }
});

test('generateLicenseKey is unique across many draws', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 1000; i++) seen.add(generateLicenseKey());
  assert.equal(seen.size, 1000);
});

test('generateLicenseKey honours a custom prefix', () => {
  assert.ok(generateLicenseKey('PRO').startsWith('PRO-'));
});
