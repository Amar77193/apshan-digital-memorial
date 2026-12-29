import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASIA_KATHMANDU_TIMEZONE,
  CONFIRMED_PASSING_DATE_NPT,
  DEFAULT_CONTINUING_TIME_CONFIG,
  SPIRAL_CONE_SLOPE,
  buildAdaptiveSpiralSampleHours,
  buildMarkerInfo,
  computeAdaptiveCameraDistance,
  computeCalendarBreakdown,
  computeCalendarMilestones,
  computeDailyRingSpecs,
  computeElapsedSnapshot,
  computeRadialSpokeSpecs,
  computeSpiralBounds,
  getSpiralAngle,
  getSpiralAngleDegrees,
  getSpiralPoint,
  kathmanduDateTimeToUtcMs,
  normalizeContinuingTimeConfig,
  parseKathmanduDate,
  parseKathmanduTime,
  utcMsToKathmanduParts,
} from './continuingTime.ts';

test('Kathmandu timezone conversion handles fixed UTC+05:45 accurately without local timezone drift', () => {
  // 2026-12-20 00:00:00 NPT (UTC+05:45) == 2026-12-19 18:15:00 UTC
  const msMidnight = kathmanduDateTimeToUtcMs('2026-12-20', '00:00:00');
  assert.ok(msMidnight !== null);
  assert.equal(new Date(msMidnight!).toISOString(), '2026-12-19T18:15:00.000Z');

  // 2026-12-20 14:35:20 NPT == 2026-12-20 08:50:20 UTC
  const msAfternoon = kathmanduDateTimeToUtcMs('2026-12-20', '14:35:20');
  assert.ok(msAfternoon !== null);
  assert.equal(new Date(msAfternoon!).toISOString(), '2026-12-20T08:50:20.000Z');

  const roundTrip = utcMsToKathmanduParts(msAfternoon!);
  assert.deepEqual(roundTrip, {
    year: 2026,
    month: 12,
    day: 20,
    hour: 14,
    minute: 35,
    second: 20,
  });

  // Validate leap year & date bounds
  assert.equal(parseKathmanduDate('2026-02-29'), null);
  assert.ok(parseKathmanduDate('2028-02-29'));
  assert.equal(parseKathmanduTime('24:00'), null);
  assert.equal(parseKathmanduTime('09:05')?.normalized, '09:05:00');
});

test('Default continuing time config strictly respects date_only confirmed anchor without inventing exact time', () => {
  assert.equal(DEFAULT_CONTINUING_TIME_CONFIG.startDate, CONFIRMED_PASSING_DATE_NPT);
  assert.equal(DEFAULT_CONTINUING_TIME_CONFIG.startPrecision, 'date_only');
  assert.equal(DEFAULT_CONTINUING_TIME_CONFIG.timezone, ASIA_KATHMANDU_TIMEZONE);
  assert.equal(DEFAULT_CONTINUING_TIME_CONFIG.startTimestampIso, '');

  const normalized = normalizeContinuingTimeConfig({
    startDate: '2026-12-20',
    startTime: '',
    startPrecision: 'exact', // Even if exact requested without a time, safely downgrades to date_only
  });
  assert.equal(normalized.startPrecision, 'date_only');
  assert.equal(normalized.startTimestampIso, '');

  // When an Admin supplies a real verified time in Nepal Time:
  const exactCfg = normalizeContinuingTimeConfig({
    startDate: '2026-12-20',
    startTime: '16:20:00',
    startPrecision: 'exact',
  });
  assert.equal(exactCfg.startPrecision, 'exact');
  assert.equal(exactCfg.startTimestampIso, '2026-12-20T10:35:00.000Z');
  assert.equal(exactCfg.startTime, '16:20:00');
});

test('Conical helix math preserves origin, 24h revolution, strict cone slope, and monotonic expansion', () => {
  const origin = getSpiralPoint(0);
  assert.equal(origin.x, 0);
  assert.equal(origin.y, 0);
  assert.equal(origin.z, 0);
  assert.equal(origin.r, 0);

  // Check progression across 1h, 6h, 24h (1 turn), 48h (2 turns), 720h (30 days), 43800h (5 years)
  const samples = [1, 6, 24, 48, 720, 8760, 43800];
  let prevR = 0;
  let prevY = 0;
  for (const h of samples) {
    const pt = getSpiralPoint(h);
    assert.ok(pt.r > prevR, `Radius at ${h}h should exceed previous radius`);
    assert.ok(pt.y > prevY, `Height at ${h}h should exceed previous height`);
    // Every point must lie strictly on the same circular cone slope (y / r == SPIRAL_CONE_SLOPE)
    assert.ok(Math.abs(pt.y / pt.r - SPIRAL_CONE_SLOPE) < 1e-9);
    assert.ok(Math.abs(Math.hypot(pt.x, pt.z) - pt.r) < 1e-9);
    prevR = pt.r;
    prevY = pt.y;
  }

  // Angular verification: 6h = pi/2, 24h = 2pi, 48h = 4pi
  assert.ok(Math.abs(getSpiralAngle(6) - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(getSpiralAngle(24) - Math.PI * 2) < 1e-12);
  assert.ok(Math.abs(getSpiralAngle(48) - Math.PI * 4) < 1e-12);
});

test('Elapsed snapshot synchronizes calendar breakdown, total hours, and sub-hour movement cleanly', () => {
  const cfg = normalizeContinuingTimeConfig({
    startDate: '2026-12-20',
    startTime: '10:15:30',
    startPrecision: 'exact',
  });
  const startMs = kathmanduDateTimeToUtcMs('2026-12-20', '10:15:30')!;

  // 15 days + 4 hours + 30 minutes + 15 seconds later => Jan 4 2027, 14:45:45 NPT
  const targetMs = kathmanduDateTimeToUtcMs('2027-01-04', '14:45:45')!;
  const snap = computeElapsedSnapshot(cfg, targetMs);

  assert.equal(snap.isExactTime, true);
  assert.equal(snap.completedDays, 15);
  assert.equal(snap.completedHours, 15 * 24 + 4);
  assert.equal(snap.dayHours, 4);
  assert.equal(snap.dayMinutes, 30);
  assert.equal(snap.daySeconds, 15);
  assert.ok(Math.abs(snap.totalHoursExact - (15 * 24 + 4 + 30 / 60 + 15 / 3600)) < 1e-9);
  assert.deepEqual(snap.calendar, {
    years: 0,
    months: 0,
    days: 15,
    hours: 4,
    minutes: 30,
    seconds: 15,
  });

  // Sub-hour continuity: advancing 10 seconds produces strictly forward spiral motion
  const p1 = getSpiralPoint((targetMs - startMs) / 3_600_000);
  const p2 = getSpiralPoint((targetMs + 10_000 - startMs) / 3_600_000);
  assert.ok(p2.y > p1.y);
  assert.ok(p2.r > p1.r);
  assert.ok(p2.theta > p1.theta);
});

test('Calendar breakdown handles month lengths and leap years accurately', () => {
  const b = computeCalendarBreakdown(
    { year: 2026, month: 12, day: 20, hour: 12, minute: 0, second: 0 },
    { year: 2028, month: 2, day: 20, hour: 12, minute: 0, second: 0 },
  );
  assert.deepEqual(b, { years: 1, months: 2, days: 0, hours: 0, minutes: 0, seconds: 0 });
});

test('Multi-year adaptive sampling, bounds, and calendar milestones scale cleanly over 5 years', () => {
  const anchorMs = kathmanduDateTimeToUtcMs('2026-12-20', '08:00:00')!;
  const fiveYearsHours = 5 * 365 * 24 + 24; // ~43,824 hours

  const curveHours = buildAdaptiveSpiralSampleHours(fiveYearsHours, 14_000);
  assert.ok(curveHours.length > 500 && curveHours.length <= 15_000);
  assert.equal(curveHours[0], 0);
  assert.equal(curveHours[curveHours.length - 1], fiveYearsHours);

  const bounds = computeSpiralBounds(fiveYearsHours);
  const distDesktop = computeAdaptiveCameraDistance(bounds, 44, 16 / 9);
  const distMobile = computeAdaptiveCameraDistance(bounds, 44, 0.55);
  assert.ok(distMobile > distDesktop, 'Portrait mobile view pulls camera further back so cone width never clips');

  const milestones = computeCalendarMilestones(anchorMs, fiveYearsHours, true);
  const years = milestones.filter((m) => m.tier === 'year');
  const months = milestones.filter((m) => m.tier === 'month');
  assert.equal(years.length, 5);
  assert.equal(months.length, 55); // 60 months minus 5 year boundaries
  assert.equal(years[0].dateLabel, '20 December 2027');

  const marker = buildMarkerInfo('day', 240, anchorMs, false);
  assert.equal(marker.title, 'Day 10 · Revolution 10');
  assert.equal(marker.isExactTime, false);
  assert.equal(marker.angleDegrees, 0);
  assert.equal(marker.hourWithinDay, 0);
});

test('24-part radial angular system, daily ring alignment, and marker angles match exact time math', () => {
  assert.ok(Math.abs(getSpiralAngleDegrees(1) - 15) < 1e-9);
  assert.ok(Math.abs(getSpiralAngleDegrees(6) - 90) < 1e-9);
  assert.ok(Math.abs(getSpiralAngleDegrees(12) - 180) < 1e-9);
  assert.ok(Math.abs(getSpiralAngleDegrees(18) - 270) < 1e-9);
  assert.equal(getSpiralAngleDegrees(24), 0);
  assert.ok(Math.abs(getSpiralAngleDegrees(25.5) - 22.5) < 1e-9);

  const spokes = computeRadialSpokeSpecs();
  assert.equal(spokes.length, 24);
  assert.equal(spokes[0].tier, 'origin');
  assert.equal(spokes[6].tier, 'cardinal');
  assert.equal(spokes[6].angleDeg, 90);
  assert.equal(spokes[12].angleDeg, 180);
  assert.equal(spokes[18].angleDeg, 270);
  assert.equal(spokes[1].tier, 'hour');
  assert.equal(spokes[1].angleDeg, 15);

  const rings = computeDailyRingSpecs(240.5);
  assert.equal(rings.length, 10);
  for (const ring of rings) {
    const pt = getSpiralPoint(ring.hours);
    assert.ok(Math.abs(ring.r - pt.r) < 1e-9);
    assert.ok(Math.abs(ring.y - pt.y) < 1e-9);
  }

  // Multi-year ring cap stays bounded while preserving the latest day
  const multiYearRings = computeDailyRingSpecs(2000 * 24, 420, 180);
  assert.ok(multiYearRings.length <= 425);
  assert.equal(multiYearRings[multiYearRings.length - 1].day, 2000);
});
