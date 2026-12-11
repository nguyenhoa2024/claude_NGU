import { test } from 'node:test';
import assert from 'node:assert';
import { parseBulk, normalizeStatus } from './accounts.parse';

const line = (uid: string, rest = 'p|c|t|m@e.io|pm|VN|note|active') => `${uid}|${rest}`;

test('parses a valid 9-field line', () => {
  const r = parseBulk('u1|p1|c1|t1|a@b.co|pm1|VN|ghi chú|active');
  assert.strictEqual(r.total, 1);
  assert.strictEqual(r.valid, 1);
  const l = r.lines[0];
  assert.strictEqual(l.uid, 'u1');
  assert.strictEqual(l.password, 'p1');
  assert.strictEqual(l.cookie, 'c1');
  assert.strictEqual(l.token, 't1');
  assert.strictEqual(l.mail, 'a@b.co');
  assert.strictEqual(l.passmail, 'pm1');
  assert.strictEqual(l.geo, 'VN');
  assert.strictEqual(l.note, 'ghi chú');
  assert.strictEqual(l.status, 'active');
});

test('parses multiple valid lines', () => {
  const r = parseBulk(`${line('u1')}\n${line('u2')}`);
  assert.strictEqual(r.valid, 2);
  assert.strictEqual(r.lines[1].uid, 'u2');
});

test('skips blank and whitespace-only lines, trims fields', () => {
  const r = parseBulk(`  ${line('u1')}  \n\n   \n ${line('u2')} `);
  assert.strictEqual(r.total, 2);
  assert.strictEqual(r.lines[0].uid, 'u1');
  assert.strictEqual(r.lines[1].uid, 'u2');
});

test('rejects too few fields', () => {
  const r = parseBulk('u|p|c|t'); // only 4
  assert.strictEqual(r.valid, 0);
  assert.strictEqual(r.invalid, 1);
  assert.match(r.lines[0].error!, /Thiếu trường/);
});

test('rejects too many fields / inner pipe', () => {
  const r = parseBulk('u|p|c|t|m@e.io|pm|VN|no|te|active'); // 10 fields
  assert.strictEqual(r.valid, 0);
  assert.match(r.lines[0].error!, /Thừa trường|"\|"/);
});

test('rejects missing UID', () => {
  const r = parseBulk('|p|c|t|m@e.io|pm|VN|note|active');
  assert.strictEqual(r.valid, 0);
  assert.match(r.lines[0].error!, /Thiếu UID/);
});

test('rejects invalid email', () => {
  const r = parseBulk('u|p|c|t|not-an-email|pm|VN|note|active');
  assert.strictEqual(r.valid, 0);
  assert.match(r.lines[0].error!, /MAIL/);
});

test('allows empty MAIL', () => {
  const r = parseBulk('u|p|c|t||pm|VN|note|active');
  assert.strictEqual(r.valid, 1);
  assert.strictEqual(r.lines[0].mail, '');
});

test('rejects invalid status', () => {
  const r = parseBulk('u|p|c|t|a@b.co|pm|VN|note|weird-status');
  assert.strictEqual(r.valid, 0);
  assert.match(r.lines[0].error!, /Trạng Thái/);
});

test('normalizes status synonyms and defaults empty to active', () => {
  assert.strictEqual(normalizeStatus(''), 'active');
  assert.strictEqual(normalizeStatus('Active'), 'active');
  assert.strictEqual(normalizeStatus('Pending'), 'inactive');
  assert.strictEqual(normalizeStatus('LỖI'), 'error');
  assert.strictEqual(normalizeStatus('???'), null);
});

test('counts duplicate UIDs within input', () => {
  const r = parseBulk(`${line('dup')}\n${line('dup')}\n${line('uniq')}`);
  assert.strictEqual(r.duplicatesInInput, 1);
});

test('error messages never contain secret values', () => {
  const r = parseBulk('u|SECRETPASS|SECRETCOOKIE|SECRETTOKEN|bad-email|SECRETPM|VN|note|active');
  const e = r.lines[0].error ?? '';
  assert.ok(!e.includes('SECRETPASS'));
  assert.ok(!e.includes('SECRETCOOKIE'));
  assert.ok(!e.includes('SECRETTOKEN'));
  assert.ok(!e.includes('SECRETPM'));
});
