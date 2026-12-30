import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_NAVBAR_SPEED,
  NAVBAR_MAX_FRAME_DT_S,
  NAVBAR_SPEED_PRESETS,
  advanceMarqueePosition,
  isValidNavbarSpeedInput,
  normalizeNavbarSpeed,
  wrapBackwardSwipePosition,
} from './navbarMarquee';

test('presets match required Slow (15), Normal (25), Fast (40)', () => {
  assert.deepEqual(
    NAVBAR_SPEED_PRESETS.map((p) => [p.label, p.value]),
    [
      ['Slow', 15],
      ['Normal', 25],
      ['Fast', 40],
    ],
  );
  assert.equal(DEFAULT_NAVBAR_SPEED, 25);
});

test('validates whole integer speeds 0..60 only and rejects floats or out-of-range', () => {
  assert.equal(isValidNavbarSpeedInput(0), true);
  assert.equal(isValidNavbarSpeedInput(25), true);
  assert.equal(isValidNavbarSpeedInput(60), true);
  assert.equal(isValidNavbarSpeedInput(25.5), false);
  assert.equal(isValidNavbarSpeedInput(-1), false);
  assert.equal(isValidNavbarSpeedInput(61), false);
  assert.equal(isValidNavbarSpeedInput('25'), false);
  assert.equal(isValidNavbarSpeedInput(NaN), false);

  assert.equal(normalizeNavbarSpeed(40), 40);
  assert.equal(normalizeNavbarSpeed(12.3), 25);
  assert.equal(normalizeNavbarSpeed(99), 25);
  assert.equal(normalizeNavbarSpeed(null), 25);
});

test('advances position smoothly, caps elapsed dt at 0.05s, and wraps at loopWidth', () => {
  // Normal 16ms frame at 25px/s = 0.4px increment
  const p1 = advanceMarqueePosition({
    position: 10,
    speedPxPerSec: 25,
    dtMs: 16,
    loopWidth: 400,
  });
  assert.ok(Math.abs(p1 - 10.4) < 1e-6);

  // Huge frame gap (tab switch 5000ms) is capped at 0.05s => +1.25px at 25px/s
  const pCapped = advanceMarqueePosition({
    position: 10,
    speedPxPerSec: 25,
    dtMs: 5000,
    loopWidth: 400,
  });
  assert.ok(Math.abs(pCapped - (10 + 25 * NAVBAR_MAX_FRAME_DT_S)) < 1e-6);

  // Wraps seamlessly past loopWidth
  const pWrapped = advanceMarqueePosition({
    position: 399.5,
    speedPxPerSec: 25,
    dtMs: 40, // +1px => 400.5 => wraps to 0.5
    loopWidth: 400,
  });
  assert.ok(Math.abs(pWrapped - 0.5) < 1e-6);
});

test('backward swipe reaching 0 adds loopWidth; forward crossing subtracts loopWidth', () => {
  assert.equal(wrapBackwardSwipePosition(0, 500), 500);
  assert.equal(wrapBackwardSwipePosition(0.5, 500), 500.5);
  assert.equal(wrapBackwardSwipePosition(505, 500), 5);
  assert.equal(wrapBackwardSwipePosition(250, 500), 250);
});
