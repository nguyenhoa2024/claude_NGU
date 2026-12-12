import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIPv4, isPrivateLanIPv4, isPrivateSubnetPrefix } from './net';

test('parseIPv4 rejects malformed / out-of-range', () => {
  assert.deepEqual(parseIPv4('192.168.5.21'), [192, 168, 5, 21]);
  assert.equal(parseIPv4('999.1.1.1'), null);
  assert.equal(parseIPv4('192.168.5'), null);
  assert.equal(parseIPv4('not-an-ip'), null);
  assert.equal(parseIPv4('1.2.3.4.5'), null);
});

test('isPrivateLanIPv4 allows only RFC1918 ranges', () => {
  for (const ip of ['192.168.5.21', '10.0.0.9', '172.16.3.4', '172.31.255.255']) {
    assert.equal(isPrivateLanIPv4(ip), true, ip);
  }
});

test('isPrivateLanIPv4 blocks loopback, link-local, public, boundaries', () => {
  for (const ip of [
    '127.0.0.1',        // loopback
    '169.254.169.254',  // cloud metadata / link-local
    '8.8.8.8',          // public
    '0.0.0.0',
    '172.15.0.1',       // just below 172.16/12
    '172.32.0.1',       // just above 172.16/12
    '999.1.1.1',        // malformed
  ]) {
    assert.equal(isPrivateLanIPv4(ip), false, ip);
  }
});

test('isPrivateSubnetPrefix validates a private /24 prefix', () => {
  assert.equal(isPrivateSubnetPrefix('192.168.6'), true);
  assert.equal(isPrivateSubnetPrefix('10.1.2'), true);
  assert.equal(isPrivateSubnetPrefix('8.8.8'), false);
  assert.equal(isPrivateSubnetPrefix('169.254.169'), false);
  assert.equal(isPrivateSubnetPrefix('999.1.1'), false);
  assert.equal(isPrivateSubnetPrefix('192.168'), false);
});
