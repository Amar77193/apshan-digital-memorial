import assert from 'node:assert/strict';
import test from 'node:test';
import { computeInkMaxRadius } from './inkDropTransition.ts';
import { computeNextCapsuleState, computeScrollProgress } from './scrollCapsule.ts';
import { clampTiltOffset } from './waterTiltController.ts';

test('computeInkMaxRadius covers the farthest corner of the viewport', () => {
  assert.equal(computeInkMaxRadius(0, 0, 300, 400), 500);
  assert.equal(computeInkMaxRadius(150, 200, 300, 400), 250);
  assert.ok(computeInkMaxRadius(1200, 40, 1280, 800) >= Math.hypot(1200, 760));
});

test('computeScrollProgress clamps cleanly between 0 and 1', () => {
  assert.equal(computeScrollProgress(0, 800, 800), 0);
  assert.equal(computeScrollProgress(-20, 2000, 800), 0);
  assert.equal(computeScrollProgress(600, 2000, 800), 0.5);
  assert.equal(computeScrollProgress(1600, 2000, 800), 1);
});

test('computeNextCapsuleState condenses past 80px downward and expands on scroll up', () => {
  assert.equal(computeNextCapsuleState(false, 50, 10, 80), false);
  assert.equal(computeNextCapsuleState(false, 95, 70, 80), true);
  assert.equal(computeNextCapsuleState(true, 110, 108, 80), true);
  assert.equal(computeNextCapsuleState(true, 90, 120, 80), false);
  assert.equal(computeNextCapsuleState(true, 12, 12, 80), false);
});

test('clampTiltOffset bounds device tilt cleanly inside max pixel shift', () => {
  assert.equal(clampTiltOffset(null, 10), 0);
  assert.equal(clampTiltOffset(0, 10), 0);
  assert.equal(clampTiltOffset(28, 10), 10);
  assert.equal(clampTiltOffset(90, 10), 10);
  assert.equal(clampTiltOffset(-90, 10), -10);
});
