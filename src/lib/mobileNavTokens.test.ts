import test from 'node:test';
import assert from 'node:assert/strict';
import { MOBILE_NAV_COLORS, computeActiveLinkScrollLeft } from './mobileNavTokens';
import { contrastRatioFromHex } from './timelineStillWater';

const LIGHT_NAV_SURFACES = [
  '#F7F5EF', // Default paper
  '#DDEDEC', // Mist water edge
  '#EFE0D4', // Dawn wash
  '#DDDDE8', // Dusk wash
];

const DARK_NAV_SURFACES = [
  '#14343C', // Deep water
  '#102A31', // Scrolled deep water
];

test('mobile "soon" lighter text color keeps >= 4.5:1 contrast on light and dark navbar surfaces', () => {
  for (const bg of LIGHT_NAV_SURFACES) {
    const ratioInactive = contrastRatioFromHex(MOBILE_NAV_COLORS.light.soonInactive, bg);
    const ratioActive = contrastRatioFromHex(MOBILE_NAV_COLORS.light.soonActive, bg);
    assert.ok(
      ratioInactive >= 4.5,
      `Expected light soonInactive ${MOBILE_NAV_COLORS.light.soonInactive} on ${bg} >= 4.5:1, got ${ratioInactive}`,
    );
    assert.ok(
      ratioActive >= 4.5,
      `Expected light soonActive ${MOBILE_NAV_COLORS.light.soonActive} on ${bg} >= 4.5:1, got ${ratioActive}`,
    );
  }

  for (const bg of DARK_NAV_SURFACES) {
    const ratioInactive = contrastRatioFromHex(MOBILE_NAV_COLORS.dark.soonInactive, bg);
    const ratioActive = contrastRatioFromHex(MOBILE_NAV_COLORS.dark.soonActive, bg);
    assert.ok(
      ratioInactive >= 4.5,
      `Expected dark soonInactive ${MOBILE_NAV_COLORS.dark.soonInactive} on ${bg} >= 4.5:1, got ${ratioInactive}`,
    );
    assert.ok(
      ratioActive >= 4.5,
      `Expected dark soonActive ${MOBILE_NAV_COLORS.dark.soonActive} on ${bg} >= 4.5:1, got ${ratioActive}`,
    );
  }
});

test('computeActiveLinkScrollLeft centers item within bounds and clamps edges', () => {
  assert.equal(computeActiveLinkScrollLeft(10, 60, 390, 360), 0);
  assert.equal(computeActiveLinkScrollLeft(20, 60, 390, 800), 0);
  assert.equal(computeActiveLinkScrollLeft(400, 80, 390, 800), 245);
  assert.equal(computeActiveLinkScrollLeft(740, 80, 390, 800), 410);
});
