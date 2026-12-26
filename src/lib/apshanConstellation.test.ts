import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APSHAN_CONSTELLATION,
  APSHAN_CONSTELLATION_ID,
  APSHAN_EDGES,
  APSHAN_STARS,
  LAST_POINT_STAR,
  isNearApshanStar,
} from './apshanConstellation';
import {
  DEEP_TRACE_ENTER_ZOOM,
  DEEP_TRACE_EXIT_ZOOM,
  formatStarDescriptor,
  formatWorldSector,
  getDetailLevelInfo,
  getLastPointStar,
  isDeepApshanTraceActive,
} from './celestialSkyEngine';

test('getDetailLevelInfo covers all 12 zoom levels monotonically', () => {
  const sampleZooms = [
    { zoom: 7.5, expected: 1 },
    { zoom: 4.5, expected: 2 },
    { zoom: 2.8, expected: 3 },
    { zoom: 1.62, expected: 4 },
    { zoom: 1.1, expected: 5 },
    { zoom: 0.72, expected: 6 },
    { zoom: 0.48, expected: 7 },
    { zoom: 0.3, expected: 8 },
    { zoom: 0.2, expected: 9 },
    { zoom: 0.13, expected: 10 },
    { zoom: 0.09, expected: 11 },
    { zoom: 0.082, expected: 12 },
    { zoom: 0.04, expected: 12 },
  ];

  for (const { zoom, expected } of sampleZooms) {
    const info = getDetailLevelInfo(zoom);
    assert.equal(info.level, expected, `Expected zoom ${zoom} to map to Level ${expected}`);
    assert.ok(info.label.length > 0);
  }
});

test('isDeepApshanTraceActive reveals only at deep zoom and uses inverted hysteresis', () => {
  // Hidden at wide zoom-out (Level 12), entry default (Level 4), and Level 3
  assert.equal(isDeepApshanTraceActive(0.06, false), false);
  assert.equal(isDeepApshanTraceActive(1.62, false), false);
  assert.equal(isDeepApshanTraceActive(3.5, false), false);

  // Enters strictly when zoomed in deeply to Level 2+
  assert.equal(isDeepApshanTraceActive(DEEP_TRACE_ENTER_ZOOM, false), true);
  assert.equal(isDeepApshanTraceActive(5.2, false), true);

  // Holds across hysteresis band until zooming back below exit threshold
  assert.equal(isDeepApshanTraceActive(3.5, true), true);
  assert.equal(isDeepApshanTraceActive(DEEP_TRACE_EXIT_ZOOM, true), true);
  assert.equal(isDeepApshanTraceActive(3.2, true), false);
});

test('Last Point origin star is detached from off-origin compact APSHAN constellation', () => {
  const origin = getLastPointStar();
  assert.equal(origin.id, 'last-point');
  assert.equal(origin.x, 0);
  assert.equal(origin.y, 0);
  assert.equal(origin.constellationId, undefined);
  assert.equal(LAST_POINT_STAR.isLastPoint, true);

  // APSHAN must not be anchored at (0, 0) so visitors must search and zoom to discover it
  const distFromOrigin = Math.hypot(APSHAN_CONSTELLATION.centerX, APSHAN_CONSTELLATION.centerY);
  assert.ok(distFromOrigin > 300, `Expected APSHAN off-origin, got distance ${distFromOrigin}`);

  // Compact enough to fit cleanly in deep-zoom viewport (~390px phone & desktop at >= 3.75x)
  const width = APSHAN_CONSTELLATION.bounds.maxX - APSHAN_CONSTELLATION.bounds.minX;
  const height = APSHAN_CONSTELLATION.bounds.maxY - APSHAN_CONSTELLATION.bounds.minY;
  assert.ok(width > 60 && width < 100, `Expected compact deep-zoom width, got ${width}`);
  assert.ok(height > 14 && height < 40, `Expected compact arc height, got ${height}`);
  assert.ok(APSHAN_EDGES.length >= 40);

  const roles = new Set(APSHAN_STARS.map((s) => s.nodeRole));
  assert.ok(roles.has('anchor'));
  assert.ok(roles.has('structural'));
  assert.ok(roles.has('subtle'));
});

test('isNearApshanStar guards individual APSHAN nodes without blocking distant sky coordinates', () => {
  const firstStar = APSHAN_STARS[0];
  assert.equal(isNearApshanStar(firstStar.x, firstStar.y), true);
  assert.equal(isNearApshanStar(firstStar.x + 2, firstStar.y + 2), true);
  assert.equal(isNearApshanStar(0, 0), false);
});

test('formatStarDescriptor hides Apshan identity until deep zoom reveal is active', () => {
  const apshanMember = APSHAN_STARS.find(
    (s) => s.constellationId === APSHAN_CONSTELLATION_ID,
  )!;

  assert.equal(formatStarDescriptor(LAST_POINT_STAR, false), 'The Last Point · Anchor Star');
  assert.equal(formatStarDescriptor(LAST_POINT_STAR, true), 'The Last Point · Anchor Star');

  const masked = formatStarDescriptor(apshanMember, false);
  assert.ok(masked.startsWith('Sector '), `Expected neutral sector descriptor, got "${masked}"`);
  assert.equal(masked.includes('Apshan'), false);

  const revealed = formatStarDescriptor(apshanMember, true);
  assert.ok(revealed.startsWith('The Apshan Constellation · '));
});

test('formatWorldSector matches origin and APSHAN region labels', () => {
  assert.equal(formatWorldSector(0, 0), 'Sector +00 · +00');
  assert.equal(
    formatWorldSector(APSHAN_CONSTELLATION.centerX, APSHAN_CONSTELLATION.centerY),
    'Sector +00 · -01',
  );
});
