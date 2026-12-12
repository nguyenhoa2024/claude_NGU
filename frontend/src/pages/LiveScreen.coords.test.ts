import test from 'node:test';
import assert from 'node:assert/strict';
import { toDeviceCoords } from './LiveScreen';

function mockImage(width: number, height: number, left = 0, top = 0) {
  return {
    naturalWidth: 750,
    naturalHeight: 1334,
    getBoundingClientRect: () => ({ width, height, left, top, right: left + width, bottom: top + height }),
  } as unknown as HTMLImageElement;
}

test('maps a portrait image center to device center', () => {
  const p = toDeviceCoords(mockImage(360, 640), 180, 320);
  assert.ok(p);
  assert.equal(Math.round(p.x), 375);
  assert.equal(Math.round(p.y), 667);
});

test('maps coordinates with horizontal letterboxing', () => {
  const p = toDeviceCoords(mockImage(640, 360), 320, 180);
  assert.ok(p);
  assert.equal(Math.round(p.x), 375);
  assert.equal(Math.round(p.y), 667);
});

test('rejects points in letterbox area instead of clamping to screen edge', () => {
  assert.equal(toDeviceCoords(mockImage(640, 360), 10, 180), null);
});
