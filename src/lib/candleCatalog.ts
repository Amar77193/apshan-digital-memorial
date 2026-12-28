import type { CandleVarietyConfig, MemorialCandle } from '../types/memorial';

/**
 * Pure TypeScript definition of the Candle Remembrance Terrace:
 * varieties, organic 24-holder tiered ledge geometry, expandable side wings,
 * local pending cache helpers, and submit cooldown.
 * Zero Three.js runtime imports so it can be unit-tested directly with node:test.
 */

export const CANDLE_TERRACE_AREA_MAIN = 'candle-terrace-main';
export const CANDLE_TERRACE_WING_WEST = 'candle-terrace-wing-w';
export const CANDLE_TERRACE_WING_EAST = 'candle-terrace-wing-e';

export const CANDLE_TERRACE_INSCRIPTION = {
  title: 'A PLACE OF REMEMBRANCE',
  subtitle: 'Light a candle in memory of Apshan.',
} as const;

export const CANDLE_TERRACE_LAYOUT = {
  x: -18.5,
  z: -31.5,
  /** Facing southeast toward the Central Memorial & North Memorial Walk approach */
  rotationY: 0.42,
  platformRadius: 7.4,
  approachRadius: 6.2,
  wallRadius: 4.85,
  wallHeight: 1.28,
  wallArcHalfAngle: 1.18, // ~±67.6° sheltering the candle ledge behind -Z
  lowerTierRadius: 3.08,
  lowerTierHeight: 0.72,
  lowerTierDepth: 0.56,
  upperTierRadius: 3.76,
  upperTierHeight: 0.94,
  upperTierDepth: 0.56,
  wingInnerRadius: 3.42,
  wingHeight: 0.80,
  primaryCapacity: 24,
  wingCapacity: 12,
  /** Unlock west wing when occupied >= 20; east wing when occupied >= 32 */
  westWingUnlockThreshold: 20,
  eastWingUnlockThreshold: 32,
} as const;

export const CANDLE_SUBMIT_COOLDOWN_MS = 12_000;
export const CANDLE_LAST_SUBMIT_KEY = 'memorial_candle_last_submit_ts';
export const CANDLE_LOCAL_PENDING_KEY = 'memorial_candle_local_pending_v1';
export const CANDLE_MESSAGE_MAX_LEN = 1200;
export const CANDLE_TITLE_MAX_LEN = 160;
export const CANDLE_NAME_MAX_LEN = 100;

export const DEFAULT_CANDLE_VARIETIES: CandleVarietyConfig[] = [
  {
    id: 'ivory_white',
    label: 'Ivory-White',
    description: 'Traditional matte ivory wax pillar with a clean, quiet burn.',
    waxHex: '#F2EFE6',
    waxSubsurfaceHex: '#E5DAC1',
    heightCm: 13.0,
    diameterCm: 5.6,
    holderStyle: 'stone',
    enabled: true,
  },
  {
    id: 'warm_cream',
    label: 'Warm Cream',
    description: 'Soft cream wax with a gentle warm undertone and rounded crown.',
    waxHex: '#EAE0C9',
    waxSubsurfaceHex: '#D8C097',
    heightCm: 11.5,
    diameterCm: 5.9,
    holderStyle: 'ceramic',
    enabled: true,
  },
  {
    id: 'natural_beeswax',
    label: 'Natural Beeswax',
    description: 'Muted golden-ochre beeswax with subtle natural texture.',
    waxHex: '#D5AE61',
    waxSubsurfaceHex: '#B68334',
    heightCm: 14.0,
    diameterCm: 5.3,
    holderStyle: 'bronze',
    enabled: true,
  },
];

export type HolderStyle = 'stone' | 'ceramic' | 'bronze';

export interface CandleHolderDef {
  id: string;
  slotNumber: number;
  areaId: string;
  tier: 'lower' | 'upper' | 'wing_w' | 'wing_e';
  holderStyle: HolderStyle;
  /** Local coordinates relative to terrace center before rotationY */
  localX: number;
  localZ: number;
  /** Elevation of the stone ledge surface supporting the holder base */
  surfaceOffsetY: number;
  /** World X/Z in park coordinates */
  worldX: number;
  worldZ: number;
  /** Deterministic yaw rotation so holders feel naturally placed */
  rotation: number;
  /** Subtle per-slot organic height multiplier for natural variety */
  candleHeightScale: number;
  /** Slight visual irregularity seed */
  seed: number;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Transform terrace-local (lx, lz) into world park (wx, wz). */
export function terraceLocalToWorld(lx: number, lz: number): { x: number; z: number } {
  const cosR = Math.cos(CANDLE_TERRACE_LAYOUT.rotationY);
  const sinR = Math.sin(CANDLE_TERRACE_LAYOUT.rotationY);
  return {
    x: Math.round((CANDLE_TERRACE_LAYOUT.x + lx * cosR + lz * sinR) * 1000) / 1000,
    z: Math.round((CANDLE_TERRACE_LAYOUT.z - lx * sinR + lz * cosR) * 1000) / 1000,
  };
}

/** Build the deterministic 24 primary holders plus 12 west + 12 east extension wing holders. */
function buildAllCandleHolders(): CandleHolderDef[] {
  const holders: CandleHolderDef[] = [];
  const styles: HolderStyle[] = ['stone', 'ceramic', 'bronze'];
  const rng = createRng(20260619);

  // Angle 0 points along local -Z (toward the sheltered windbreak wall)
  const addArcHolders = (opts: {
    prefix: string;
    areaId: string;
    tier: CandleHolderDef['tier'];
    count: number;
    radius: number;
    startAngle: number;
    endAngle: number;
    surfaceOffsetY: number;
    radialJitter: number;
    angleJitter: number;
    baseSlot: number;
  }) => {
    for (let i = 0; i < opts.count; i += 1) {
      const t = opts.count === 1 ? 0.5 : i / (opts.count - 1);
      const baseAngle = opts.startAngle + (opts.endAngle - opts.startAngle) * t;
      const aJit = (rng() - 0.5) * 2 * opts.angleJitter;
      const rJit = (rng() - 0.5) * 2 * opts.radialJitter;
      const angle = baseAngle + aJit;
      const rad = opts.radius + rJit;
      const lx = Math.sin(angle) * rad;
      const lz = -Math.cos(angle) * rad;
      const world = terraceLocalToWorld(lx, lz);
      const slotNum = opts.baseSlot + i;
      const styleIdx = (i + (opts.tier === 'upper' ? 1 : opts.tier === 'wing_e' ? 2 : 0)) % styles.length;

      holders.push({
        id: `${opts.prefix}-${String(i + 1).padStart(2, '0')}`,
        slotNumber: slotNum,
        areaId: opts.areaId,
        tier: opts.tier,
        holderStyle: styles[styleIdx],
        localX: lx,
        localZ: lz,
        surfaceOffsetY: opts.surfaceOffsetY,
        worldX: world.x,
        worldZ: world.z,
        rotation: Math.round(((rng() - 0.5) * Math.PI * 2) * 100) / 100,
        candleHeightScale: Math.round((0.88 + rng() * 0.24) * 100) / 100,
        seed: 9100 + slotNum * 37,
      });
    }
  };

  // Primary Lower Tier — 12 organic holders along the front curved granite ledge
  addArcHolders({
    prefix: 'ct-main',
    areaId: CANDLE_TERRACE_AREA_MAIN,
    tier: 'lower',
    count: 12,
    radius: CANDLE_TERRACE_LAYOUT.lowerTierRadius,
    startAngle: -0.95,
    endAngle: 0.95,
    surfaceOffsetY: CANDLE_TERRACE_LAYOUT.lowerTierHeight,
    radialJitter: 0.085,
    angleJitter: 0.025,
    baseSlot: 1,
  });

  // Primary Upper Tier — 12 organic holders staggered gently behind the lower tier
  addArcHolders({
    prefix: 'ct-upper',
    areaId: CANDLE_TERRACE_AREA_MAIN,
    tier: 'upper',
    count: 12,
    radius: CANDLE_TERRACE_LAYOUT.upperTierRadius,
    startAngle: -0.98,
    endAngle: 0.98,
    surfaceOffsetY: CANDLE_TERRACE_LAYOUT.upperTierHeight,
    radialJitter: 0.08,
    angleJitter: 0.022,
    baseSlot: 13,
  });

  // Expandable West Stone Wing — 12 holders in 2 organic staggered rows (unlocks at >= 20 occupied)
  addArcHolders({
    prefix: 'ct-wing-w',
    areaId: CANDLE_TERRACE_WING_WEST,
    tier: 'wing_w',
    count: 6,
    radius: 3.27,
    startAngle: -1.77,
    endAngle: -1.17,
    surfaceOffsetY: CANDLE_TERRACE_LAYOUT.wingHeight,
    radialJitter: 0.035,
    angleJitter: 0.014,
    baseSlot: 25,
  });
  addArcHolders({
    prefix: 'ct-wing-wb',
    areaId: CANDLE_TERRACE_WING_WEST,
    tier: 'wing_w',
    count: 6,
    radius: 3.59,
    startAngle: -1.75,
    endAngle: -1.15,
    surfaceOffsetY: CANDLE_TERRACE_LAYOUT.wingHeight,
    radialJitter: 0.035,
    angleJitter: 0.014,
    baseSlot: 31,
  });

  // Expandable East Stone Wing — 12 holders in 2 organic staggered rows (unlocks at >= 32 occupied)
  addArcHolders({
    prefix: 'ct-wing-e',
    areaId: CANDLE_TERRACE_WING_EAST,
    tier: 'wing_e',
    count: 6,
    radius: 3.27,
    startAngle: 1.17,
    endAngle: 1.77,
    surfaceOffsetY: CANDLE_TERRACE_LAYOUT.wingHeight,
    radialJitter: 0.035,
    angleJitter: 0.014,
    baseSlot: 37,
  });
  addArcHolders({
    prefix: 'ct-wing-eb',
    areaId: CANDLE_TERRACE_WING_EAST,
    tier: 'wing_e',
    count: 6,
    radius: 3.59,
    startAngle: 1.15,
    endAngle: 1.75,
    surfaceOffsetY: CANDLE_TERRACE_LAYOUT.wingHeight,
    radialJitter: 0.035,
    angleJitter: 0.014,
    baseSlot: 43,
  });

  return holders;
}

export const ALL_CANDLE_HOLDERS: CandleHolderDef[] = buildAllCandleHolders();

export function getActiveCandleWingIds(occupiedCount: number): { west: boolean; east: boolean } {
  return {
    west: occupiedCount >= CANDLE_TERRACE_LAYOUT.westWingUnlockThreshold,
    east: occupiedCount >= CANDLE_TERRACE_LAYOUT.eastWingUnlockThreshold,
  };
}

/** Return the visible holders based on current occupied slots (always includes the 24 primary holders). */
export function getVisibleCandleHolders(
  occupiedHolderIds?: ReadonlySet<string> | number,
): CandleHolderDef[] {
  const count =
    typeof occupiedHolderIds === 'number'
      ? occupiedHolderIds
      : occupiedHolderIds
        ? occupiedHolderIds.size
        : 0;
  const wings = getActiveCandleWingIds(count);
  const occupiedSet = typeof occupiedHolderIds === 'number' ? null : occupiedHolderIds;

  return ALL_CANDLE_HOLDERS.filter((h) => {
    if (h.areaId === CANDLE_TERRACE_AREA_MAIN) return true;
    if (occupiedSet && occupiedSet.has(h.id)) return true;
    if (h.areaId === CANDLE_TERRACE_WING_WEST) return wings.west;
    if (h.areaId === CANDLE_TERRACE_WING_EAST) return wings.east;
    return false;
  });
}

export function getCandleHolderById(holderId: string): CandleHolderDef | undefined {
  return ALL_CANDLE_HOLDERS.find((h) => h.id === holderId);
}

/** Compute the exact height offset of the wax crown above the ledge surface for flame placement. */
export function getCandleWickTipOffsetY(
  holder: CandleHolderDef,
  variety: CandleVarietyConfig,
): number {
  const holderDishTop =
    holder.holderStyle === 'stone' ? 0.032 : holder.holderStyle === 'ceramic' ? 0.036 : 0.028;
  const waxHeightM = (variety.heightCm / 100) * holder.candleHeightScale;
  const wickStickUp = 0.022;
  return holderDishTop + waxHeightM + wickStickUp;
}

export function normalizeCandleVarieties(raw?: CandleVarietyConfig[] | null): CandleVarietyConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_CANDLE_VARIETIES;
  const safe: CandleVarietyConfig[] = [];
  for (const item of raw) {
    if (!item || typeof item.id !== 'string' || !/^[a-zA-Z0-9_-]{1,60}$/.test(item.id)) continue;
    const waxHex = typeof item.waxHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.waxHex)
      ? item.waxHex
      : '#F2EFE6';
    const waxSubsurfaceHex =
      typeof item.waxSubsurfaceHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.waxSubsurfaceHex)
        ? item.waxSubsurfaceHex
        : waxHex;
    safe.push({
      id: item.id,
      label: String(item.label || item.id).trim().slice(0, 60),
      description: String(item.description || '').trim().slice(0, 200),
      waxHex,
      waxSubsurfaceHex,
      heightCm: Math.max(8, Math.min(24, Number(item.heightCm) || 12)),
      diameterCm: Math.max(4, Math.min(9, Number(item.diameterCm) || 5.6)),
      holderStyle:
        item.holderStyle === 'ceramic' || item.holderStyle === 'bronze' || item.holderStyle === 'stone'
          ? item.holderStyle
          : 'stone',
      enabled: item.enabled !== false,
    });
  }
  const enabled = safe.filter((v) => v.enabled);
  return enabled.length > 0 ? safe : DEFAULT_CANDLE_VARIETIES;
}

export function resolveCandleVariety(
  candleType: string,
  varieties: CandleVarietyConfig[] = DEFAULT_CANDLE_VARIETIES,
): CandleVarietyConfig {
  return (
    varieties.find((v) => v.id === candleType) ||
    DEFAULT_CANDLE_VARIETIES.find((v) => v.id === candleType) ||
    varieties[0] ||
    DEFAULT_CANDLE_VARIETIES[0]
  );
}

export function getCandleCooldownRemainingMs(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(CANDLE_LAST_SUBMIT_KEY);
    if (!raw) return 0;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return 0;
    return Math.max(0, CANDLE_SUBMIT_COOLDOWN_MS - (Date.now() - ts));
  } catch {
    return 0;
  }
}

export function markCandleSubmittedNow(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CANDLE_LAST_SUBMIT_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors
  }
}

export function loadLocalPendingCandles(): MemorialCandle[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CANDLE_LOCAL_PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && typeof c.id === 'string' && typeof c.holderId === 'string')
      .map((c) => ({ ...c, isLocalPending: true })) as MemorialCandle[];
  } catch {
    return [];
  }
}

export function saveLocalPendingCandle(candle: MemorialCandle): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadLocalPendingCandles().filter(
      (c) => c.id !== candle.id && c.holderId !== candle.holderId,
    );
    const next = [...existing, { ...candle, isLocalPending: true }].slice(-24);
    window.localStorage.setItem(CANDLE_LOCAL_PENDING_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Remove local pending entries once they appear in Firestore approved list
 * OR once their holder lock no longer exists (e.g., rejected/deleted by curator).
 */
export function reconcileLocalPendingCandles(
  localPending: MemorialCandle[],
  approvedCandles: MemorialCandle[],
  lockedHolderIds: ReadonlySet<string>,
  hasLoadedLocks: boolean,
): MemorialCandle[] {
  const approvedIds = new Set(approvedCandles.map((c) => c.id));
  const approvedHolders = new Set(approvedCandles.map((c) => c.holderId));
  const kept = localPending.filter((c) => {
    if (approvedIds.has(c.id) || approvedHolders.has(c.holderId)) return false;
    if (hasLoadedLocks && !lockedHolderIds.has(c.holderId)) return false;
    return true;
  });
  if (typeof window !== 'undefined' && kept.length !== localPending.length) {
    try {
      window.localStorage.setItem(CANDLE_LOCAL_PENDING_KEY, JSON.stringify(kept));
    } catch {
      // Ignore storage errors
    }
  }
  return kept;
}

export function formatCandleDate(value: unknown): string {
  if (!value) return 'Recently lit';
  if (typeof value === 'string') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }
    return value.slice(0, 24);
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = Number((value as { seconds: unknown }).seconds);
    if (Number.isFinite(secs)) {
      return new Date(secs * 1000).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  return 'Recently lit';
}

/** Return the camera position/target that frames the Candle Remembrance Terrace comfortably. */
export function getCandleTerraceCamera(groundY: number): {
  pos: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
} {
  const approach = terraceLocalToWorld(0, 5.2);
  const center = terraceLocalToWorld(0, -1.8);
  return {
    pos: { x: approach.x, y: groundY + 2.75, z: approach.z },
    target: { x: center.x, y: groundY + 0.95, z: center.z },
  };
}

/** Return a close-up camera vantage looking gently at a specific candle holder (for selection & ignition). */
export function getCandleHolderCamera(
  holder: CandleHolderDef,
  groundY: number,
  distance = 0.88,
  heightOffset = 0.44,
): {
  pos: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
} {
  // Position camera slightly forward toward the terrace center so the windbreak wall never blocks view
  const dx = CANDLE_TERRACE_LAYOUT.x - holder.worldX;
  const dz = CANDLE_TERRACE_LAYOUT.z - holder.worldZ;
  const len = Math.hypot(dx, dz) || 1;
  const nx = dx / len;
  const nz = dz / len;
  // Add a subtle side offset so flame silhouette & matchstick read clearly in three-quarter view
  const sx = -nz * 0.24;
  const sz = nx * 0.24;
  const baseY = groundY + holder.surfaceOffsetY;
  return {
    pos: {
      x: holder.worldX + nx * distance + sx,
      y: baseY + heightOffset,
      z: holder.worldZ + nz * distance + sz,
    },
    target: {
      x: holder.worldX,
      y: baseY + 0.17,
      z: holder.worldZ,
    },
  };
}
