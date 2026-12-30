import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeLinkEffectDurationMs,
  getLinkWaterEffect,
  LINK_WATER_EFFECT_MAP,
} from './linkWaterEffects.ts';

test('getLinkWaterEffect maps all 8 specified links to distinct water effects', () => {
  assert.equal(getLinkWaterEffect('wall'), 'photo-frame');
  assert.equal(getLinkWaterEffect('timeline'), 'river-line');
  assert.equal(getLinkWaterEffect('search'), 'water-lens');
  assert.equal(getLinkWaterEffect('conversations'), 'chat-bubbles');
  assert.equal(getLinkWaterEffect('media'), 'word-reflection');
  assert.equal(getLinkWaterEffect('voices'), 'sound-ripples');
  assert.equal(getLinkWaterEffect('garden'), 'lotus-petal');
  assert.equal(getLinkWaterEffect('time'), 'clock-dial');

  const values = Object.values(LINK_WATER_EFFECT_MAP);
  assert.equal(new Set(values).size, 8);
});

test('getLinkWaterEffect returns null for unmapped sections', () => {
  assert.equal(getLinkWaterEffect('home'), null);
  assert.equal(getLinkWaterEffect('memories'), null);
  assert.equal(getLinkWaterEffect('museum'), null);
});

test('computeLinkEffectDurationMs always stays strictly under 900ms', () => {
  assert.equal(computeLinkEffectDurationMs(820, 1), 820);
  assert.equal(computeLinkEffectDurationMs(1200, 1), 890);
  assert.equal(computeLinkEffectDurationMs(820, 0.5), 890);
  assert.equal(computeLinkEffectDurationMs(100, 1), 300);
  assert.equal(computeLinkEffectDurationMs(820, 2), 410);
});
