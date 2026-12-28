import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PARK_TIME_CONFIG,
  TIME_OF_DAY_PRESETS,
  computeSunState,
  describeMoonPhase,
  evaluateParkAtmosphere,
  formatHourDecimal,
} from './parkTimeSystem';

describe('ParkTimeSystem', () => {
  it('formats decimal hours as zero-padded HH:MM', () => {
    assert.equal(formatHourDecimal(0), '00:00');
    assert.equal(formatHourDecimal(6.5), '06:30');
    assert.equal(formatHourDecimal(18.25), '18:15');
    assert.equal(formatHourDecimal(24), '00:00');
    assert.equal(formatHourDecimal(-1), '23:00');
  });

  it('produces a realistic solar elevation arc across the day in Kathmandu', () => {
    const midnight = computeSunState(0, DEFAULT_PARK_TIME_CONFIG.latitudeDeg, 2026, 4, 15);
    const morning = computeSunState(8.5, DEFAULT_PARK_TIME_CONFIG.latitudeDeg, 2026, 4, 15);
    const midday = computeSunState(12.2, DEFAULT_PARK_TIME_CONFIG.latitudeDeg, 2026, 4, 15);
    const evening = computeSunState(18.0, DEFAULT_PARK_TIME_CONFIG.latitudeDeg, 2026, 4, 15);

    assert.ok(midnight.elevationDeg < -20, 'midnight sun should be well below horizon');
    assert.ok(morning.elevationDeg > 20, 'morning sun should be clearly above horizon');
    assert.ok(midday.elevationDeg > morning.elevationDeg, 'midday should be higher than morning');
    assert.ok(evening.elevationDeg < morning.elevationDeg, 'evening should be lower than morning');
  });

  it('computes accurate moon phase names and illumination', () => {
    const newMoon = describeMoonPhase(0);
    assert.equal(newMoon.phaseName, 'New Moon');
    assert.ok(newMoon.illumination < 0.01);

    const quarter = describeMoonPhase(0.25);
    assert.equal(quarter.phaseName, 'First Quarter');
    assert.ok(Math.abs(quarter.illumination - 0.5) < 0.02);

    const fullMoon = describeMoonPhase(0.5);
    assert.equal(fullMoon.phaseName, 'Full Moon');
    assert.ok(fullMoon.illumination > 0.99);
  });

  it('automatically enables park lighting & stars at night and turns them off at midday', () => {
    const refDate = new Date('2026-06-15T06:00:00Z');
    const midday = evaluateParkAtmosphere(refDate, {
      ...DEFAULT_PARK_TIME_CONFIG,
      mode: 'manual',
      manualHour: 12.5,
    });
    const sunset = evaluateParkAtmosphere(refDate, {
      ...DEFAULT_PARK_TIME_CONFIG,
      mode: 'manual',
      manualHour: 18.6,
    });
    const night = evaluateParkAtmosphere(refDate, {
      ...DEFAULT_PARK_TIME_CONFIG,
      mode: 'manual',
      manualHour: 22.0,
    });

    assert.equal(midday.isNight, false);
    assert.equal(midday.artificialLightFactor, 0);
    assert.equal(midday.starOpacity, 0);
    assert.ok(midday.sunIntensity > 1.2);

    assert.ok(sunset.artificialLightFactor > 0.15 && sunset.artificialLightFactor < 0.98);

    assert.equal(night.isNight, true);
    assert.ok(night.artificialLightFactor > 0.95);
    assert.ok(night.starOpacity > 0.8);
    assert.equal(night.sunIntensity, 0);
  });

  it('supports visitor local preview preset including Full Moon override without mutating config', () => {
    const refDate = new Date('2026-06-15T06:00:00Z');
    const cfg = { ...DEFAULT_PARK_TIME_CONFIG, mode: 'realtime' as const };
    const fullMoonPreview = evaluateParkAtmosphere(refDate, cfg, 0, 'full_moon');
    assert.equal(fullMoonPreview.isPreviewActive, true);
    assert.equal(fullMoonPreview.phaseLabel, 'Full Moon');
    assert.equal(fullMoonPreview.moon.phaseName, 'Full Moon');
    assert.equal(fullMoonPreview.moon.illumination, 1);
    assert.equal(cfg.mode, 'realtime');
    assert.ok(TIME_OF_DAY_PRESETS.length >= 10);
  });
});
