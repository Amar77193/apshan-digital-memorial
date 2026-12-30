import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveWaterTimeTheme, WATER_TIME_PALETTES } from './livingWaterConfig';

const atHour = (h: number) => new Date(2026, 5, 15, h, 0, 0);

test('resolveWaterTimeTheme maps local hours to dawn, day, dusk, and night', () => {
  assert.equal(resolveWaterTimeTheme(atHour(4)), 'night');
  assert.equal(resolveWaterTimeTheme(atHour(5)), 'dawn');
  assert.equal(resolveWaterTimeTheme(atHour(7)), 'dawn');
  assert.equal(resolveWaterTimeTheme(atHour(8)), 'day');
  assert.equal(resolveWaterTimeTheme(atHour(12)), 'day');
  assert.equal(resolveWaterTimeTheme(atHour(16)), 'day');
  assert.equal(resolveWaterTimeTheme(atHour(17)), 'dusk');
  assert.equal(resolveWaterTimeTheme(atHour(18)), 'dusk');
  assert.equal(resolveWaterTimeTheme(atHour(19)), 'night');
  assert.equal(resolveWaterTimeTheme(atHour(23)), 'night');
  assert.equal(resolveWaterTimeTheme(atHour(0)), 'night');
});

test('resolveWaterTimeTheme honors valid ?time= preview query parameter', () => {
  assert.equal(resolveWaterTimeTheme(atHour(12), '?time=night'), 'night');
  assert.equal(resolveWaterTimeTheme(atHour(2), '?time=dawn'), 'dawn');
  assert.equal(resolveWaterTimeTheme(atHour(2), '?time=DUSK'), 'dusk');
  assert.equal(resolveWaterTimeTheme(atHour(20), '?foo=1&time=day'), 'day');
});

test('resolveWaterTimeTheme ignores invalid ?time= values or disabled preview flag', () => {
  assert.equal(resolveWaterTimeTheme(atHour(10), '?time=storm'), 'day');
  assert.equal(resolveWaterTimeTheme(atHour(10), '?time=night', false), 'day');
});

test('all four palettes define complete contrast colors', () => {
  for (const key of ['dawn', 'day', 'dusk', 'night'] as const) {
    const p = WATER_TIME_PALETTES[key];
    assert.ok(p.textPrimary && p.textSecondary && p.accent && p.focusRing);
    assert.equal(p.id, key);
  }
  assert.equal(WATER_TIME_PALETTES.night.isDark, true);
  assert.equal(WATER_TIME_PALETTES.day.isDark, false);
});
