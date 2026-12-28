import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CANDLE_HOLDERS,
  CANDLE_TERRACE_AREA_MAIN,
  CANDLE_TERRACE_LAYOUT,
  CANDLE_TERRACE_WING_EAST,
  CANDLE_TERRACE_WING_WEST,
  DEFAULT_CANDLE_VARIETIES,
  getActiveCandleWingIds,
  getCandleHolderById,
  getCandleWickTipOffsetY,
  getVisibleCandleHolders,
  normalizeCandleVarieties,
  reconcileLocalPendingCandles,
  resolveCandleVariety,
  terraceLocalToWorld,
} from './candleCatalog';
import type { MemorialCandle } from '../types/memorial';

describe('candleCatalog', () => {
  it('defines 24 organic primary holders and 24 expandable wing holders with no overlapping positions', () => {
    const primary = ALL_CANDLE_HOLDERS.filter((h) => h.areaId === CANDLE_TERRACE_AREA_MAIN);
    const west = ALL_CANDLE_HOLDERS.filter((h) => h.areaId === CANDLE_TERRACE_WING_WEST);
    const east = ALL_CANDLE_HOLDERS.filter((h) => h.areaId === CANDLE_TERRACE_WING_EAST);

    assert.equal(primary.length, 24);
    assert.equal(west.length, 12);
    assert.equal(east.length, 12);
    assert.equal(ALL_CANDLE_HOLDERS.length, 48);

    const ids = new Set(ALL_CANDLE_HOLDERS.map((h) => h.id));
    assert.equal(ids.size, 48);

    // Every pair of holders must maintain comfortable physical spacing (no colliding dishes)
    for (let i = 0; i < ALL_CANDLE_HOLDERS.length; i += 1) {
      for (let j = i + 1; j < ALL_CANDLE_HOLDERS.length; j += 1) {
        const a = ALL_CANDLE_HOLDERS[i];
        const b = ALL_CANDLE_HOLDERS[j];
        const dist = Math.hypot(a.worldX - b.worldX, a.worldZ - b.worldZ);
        assert.ok(dist >= 0.2, `Holders ${a.id} and ${b.id} are too close (${dist.toFixed(3)}m)`);
      }
    }
  });

  it('unlocks west and east stone wings automatically at capacity thresholds', () => {
    assert.deepEqual(getActiveCandleWingIds(0), { west: false, east: false });
    assert.deepEqual(getActiveCandleWingIds(19), { west: false, east: false });
    assert.deepEqual(getActiveCandleWingIds(20), { west: true, east: false });
    assert.deepEqual(getActiveCandleWingIds(32), { west: true, east: true });

    assert.equal(getVisibleCandleHolders(0).length, 24);
    assert.equal(getVisibleCandleHolders(20).length, 36);
    assert.equal(getVisibleCandleHolders(32).length, 48);
  });

  it('transforms terrace local coordinates consistently with Three.js rotationY', () => {
    const center = terraceLocalToWorld(0, 0);
    assert.equal(center.x, CANDLE_TERRACE_LAYOUT.x);
    assert.equal(center.z, CANDLE_TERRACE_LAYOUT.z);

    const h = getCandleHolderById('ct-main-01');
    assert.ok(h);
    const tip = getCandleWickTipOffsetY(h, DEFAULT_CANDLE_VARIETIES[0]);
    assert.ok(tip > 0.12 && tip < 0.35);
  });

  it('normalizes custom candle varieties safely and falls back to defaults when invalid', () => {
    assert.equal(normalizeCandleVarieties([]).length, 3);
    assert.equal(resolveCandleVariety('unknown_id', DEFAULT_CANDLE_VARIETIES).id, 'ivory_white');

    const cleaned = normalizeCandleVarieties([
      {
        id: 'sandalwood_cream',
        label: 'Sandalwood Cream',
        description: 'Warm matte pillar',
        waxHex: 'not-a-hex',
        waxSubsurfaceHex: '#C4A06E',
        heightCm: 99,
        diameterCm: 1,
        holderStyle: 'bronze',
        enabled: true,
      },
    ]);
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].waxHex, '#F2EFE6');
    assert.equal(cleaned[0].heightCm, 24);
    assert.equal(cleaned[0].diameterCm, 4);
  });

  it('reconciles local pending candles once approved or when curator removes holder lock', () => {
    const base: MemorialCandle = {
      id: 'c-1',
      candleType: 'ivory_white',
      colorHex: '#F2EFE6',
      holderId: 'ct-main-01',
      areaId: CANDLE_TERRACE_AREA_MAIN,
      worldX: -18.5,
      worldY: 0.72,
      worldZ: -34.5,
      rotation: 0,
      dedicationTitle: '',
      memoryMessage: 'Remembering you',
      contributorName: '',
      isAnonymous: true,
      status: 'pending',
      isPrivate: false,
      consentGiven: true,
      isLocalPending: true,
    };
    const other: MemorialCandle = { ...base, id: 'c-2', holderId: 'ct-main-02' };

    // Still locked and not yet approved -> keep both locally
    const keepBoth = reconcileLocalPendingCandles(
      [base, other],
      [],
      new Set(['ct-main-01', 'ct-main-02']),
      true,
    );
    assert.equal(keepBoth.length, 2);

    // c-1 approved, c-2 lock freed -> clear both
    const cleared = reconcileLocalPendingCandles(
      [base, other],
      [{ ...base, status: 'approved', isLocalPending: false }],
      new Set(['ct-main-01']),
      true,
    );
    assert.equal(cleared.length, 0);
  });
});
