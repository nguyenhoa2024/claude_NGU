import { test } from 'node:test';
import assert from 'node:assert';
import { parseBulk } from './accounts.parse';

test('parses UID|PASS|COOKIE|TOKEN lines', () => {
  const r = parseBulk('u1|p1|c1|t1\nu2|p2|c2|t2');
  assert.strictEqual(r.total, 2);
  assert.strictEqual(r.valid, 2);
  assert.strictEqual(r.lines[0].uid, 'u1');
  assert.strictEqual(r.lines[0].token, 't1');
});

test('skips empty lines and trims', () => {
  const r = parseBulk('  u1|p1  \n\n   \n u2|p2 ');
  assert.strictEqual(r.total, 2);
  assert.strictEqual(r.lines[1].uid, 'u2');
});

test('flags missing UID and too many fields', () => {
  const r = parseBulk('|p|c|t\nu|p|c|t|extra');
  assert.strictEqual(r.valid, 0);
  assert.strictEqual(r.invalid, 2);
  assert.ok(r.lines[0].error);
  assert.ok(r.lines[1].error);
});

test('UID-only line is valid', () => {
  const r = parseBulk('justauid');
  assert.strictEqual(r.valid, 1);
  assert.strictEqual(r.lines[0].uid, 'justauid');
});

test('counts duplicates within input', () => {
  const r = parseBulk('dup|a\ndup|b\nunique|c');
  assert.strictEqual(r.duplicatesInInput, 1);
});
