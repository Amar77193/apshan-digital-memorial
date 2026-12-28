/**
 * Single source of truth for the ~180m × 180m Apshan Thapa Magar Memorial Park:
 * terrain height, continuous walking path network, connected zones, landmarks,
 * solid object collision, and approach-to-plant helpers.
 *
 * Pure TypeScript (no Three.js runtime imports) so it can be unit-tested with node:test.
 */

export type ParkZoneId =
  | 'entrance'
  | 'memorial'
  | 'candles'
  | 'community'
  | 'woodland'
  | 'lawn'
  | 'sanctuary'
  | 'outer_loop';

export interface ParkPoint {
  x: number;
  z: number;
}

export interface ParkZoneDef {
  id: ParkZoneId;
  label: string;
  shortLabel: string;
  description: string;
  /** Safe standing position on a path or plaza */
  spawn: ParkPoint;
  /** Camera yaw in radians (0 looks North along -Z) */
  yaw: number;
  /** Aerial / overview vantage for quick camera preview if desired */
  overviewPos: { x: number; y: number; z: number };
  overviewTarget: { x: number; y: number; z: number };
}

export interface ParkPathDef {
  id: string;
  name: string;
  material: 'gravel' | 'earth' | 'stone';
  halfWidth: number;
  closed: boolean;
  /** Pre-sampled polyline points in world meters */
  points: ParkPoint[];
}

export interface ParkCircleCollider {
  kind: 'circle';
  x: number;
  z: number;
  radius: number;
  label?: string;
}

export interface ParkBoxCollider {
  kind: 'box';
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  rotationY?: number;
  label?: string;
}

export type ParkCollider = ParkCircleCollider | ParkBoxCollider;

export interface ParkBenchDef {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  hasPad?: boolean;
  padRadius?: number;
}

export interface ParkTreePlacement {
  id: string;
  x: number;
  z: number;
  scale: number;
  seed: number;
  variant: 'oak' | 'birch' | 'maple';
  tint: string;
  trunkRadius: number;
}

export const PARK_BOUNDS = {
  minX: -84,
  maxX: 84,
  minZ: -84,
  maxZ: 84,
} as const;

export const PARK_INSCRIPTIONS = {
  entranceTitle: 'APSHAN THAPA MAGAR',
  entranceSubtitle: 'MEMORIAL PARK',
  memorialTitle: 'APSHAN THAPA MAGAR',
  memorialDates: '2002 – 2026',
  memorialSubtitle: 'Remembered through the lives and memories connected to him.',
  stationTitle: 'Community Flower Garden',
  stationNote: 'Choose an open patch of soil in any flower bed to plant a flower.',
} as const;

export const PARK_ENTRANCE_GATE = {
  x: 0,
  z: 48.0,
  passageHalfW: 3.1,
  pierHalfW: 0.9,
  wingEndX: 11.4,
  height: 4.35,
} as const;

export const PARK_INFO_BOARD = {
  x: 6.1,
  z: 43.8,
  rotationY: -0.45,
} as const;

export const CENTRAL_MEMORIAL = {
  x: 0,
  z: -13.2,
  terraceRadius: 7.2,
  wallZOffset: -1.45,
  wallHalfW: 3.35,
  wallHalfD: 0.62,
} as const;

export const GARDENING_STATION = {
  x: 9.8,
  z: 17.5,
  rotationY: -Math.PI * 0.48,
} as const;

export const REFLECTION_BASIN = {
  x: 24.0,
  z: -34.0,
  outerRadius: 3.3,
  innerRadius: 2.75,
} as const;

export const CANDLE_TERRACE_ANCHOR = {
  x: -18.5,
  z: -31.5,
  rotationY: 0.42,
  platformRadius: 7.4,
  wallRadius: 4.85,
  approachRadius: 6.2,
} as const;

function terraceWorldPoint(lx: number, lz: number): ParkPoint {
  const c = Math.cos(CANDLE_TERRACE_ANCHOR.rotationY);
  const s = Math.sin(CANDLE_TERRACE_ANCHOR.rotationY);
  return {
    x: Math.round((CANDLE_TERRACE_ANCHOR.x + lx * c + lz * s) * 100) / 100,
    z: Math.round((CANDLE_TERRACE_ANCHOR.z - lx * s + lz * c) * 100) / 100,
  };
}

export const CANDLE_TERRACE_BENCHES: ParkBenchDef[] = [
  {
    id: 'bench-candle-w',
    ...terraceWorldPoint(-4.65, 3.35),
    rotationY: CANDLE_TERRACE_ANCHOR.rotationY + 0.96,
  },
  {
    id: 'bench-candle-e',
    ...terraceWorldPoint(4.65, 3.35),
    rotationY: CANDLE_TERRACE_ANCHOR.rotationY - 0.96,
  },
];

export const PARK_BENCHES: ParkBenchDef[] = [
  // Preserved original Quiet Corner bench beside Central Memorial
  { id: 'bench-corner-orig', x: 8.6, z: -5.8, rotationY: -0.68, hasPad: true, padRadius: 2.05 },
  // Flanking Central Memorial terrace
  { id: 'bench-memorial-w', x: -5.3, z: -9.4, rotationY: 2.42 },
  { id: 'bench-memorial-e', x: 5.3, z: -9.4, rotationY: -2.42 },
  // Community garden rest bench
  { id: 'bench-community', x: -13.5, z: 27.6, rotationY: 0.52 },
  // Woodland trail clearing bench
  { id: 'bench-woodland', x: -29.2, z: 16.5, rotationY: -1.05, hasPad: true, padRadius: 1.65 },
  // Open lawn resting benches
  { id: 'bench-lawn-1', x: 32.5, z: 13.5, rotationY: -1.8 },
  { id: 'bench-lawn-2', x: 42.0, z: 3.5, rotationY: -2.1 },
  { id: 'bench-lawn-3', x: 37.5, z: 26.8, rotationY: 2.65 },
  // Northern Quiet Sanctuary benches facing reflection basin
  { id: 'bench-sanctuary-w', x: 18.4, z: -34.0, rotationY: Math.PI * 0.5, hasPad: true, padRadius: 1.4 },
  { id: 'bench-sanctuary-e', x: 29.6, z: -34.0, rotationY: -Math.PI * 0.5, hasPad: true, padRadius: 1.4 },
];

export const PARK_ZONES: ParkZoneDef[] = [
  {
    id: 'entrance',
    label: 'Main Entrance',
    shortLabel: 'Entrance',
    description: 'Stone entrance sign, welcome plaza, and park information map.',
    spawn: { x: 0, z: 61.5 },
    yaw: 0,
    overviewPos: { x: 0, y: 6.5, z: 66 },
    overviewTarget: { x: 0, y: 2.0, z: 42 },
  },
  {
    id: 'memorial',
    label: 'Central Memorial',
    shortLabel: 'Memorial',
    description: 'Dedicated stone monument framed by established flowers and shade trees.',
    spawn: { x: 0, z: -8.6 },
    yaw: 0,
    overviewPos: { x: 3.4, y: 3.6, z: -6.0 },
    overviewTarget: { x: 0, y: 1.45, z: -14.6 },
  },
  {
    id: 'candles',
    label: 'Candle Terrace',
    shortLabel: 'Candles',
    description: 'Sheltered stone terrace northwest of the memorial for lighting remembrance candles.',
    spawn: terraceWorldPoint(0, 6.4),
    yaw: -CANDLE_TERRACE_ANCHOR.rotationY,
    overviewPos: {
      x: terraceWorldPoint(1.2, 8.6).x,
      y: 3.45,
      z: terraceWorldPoint(1.2, 8.6).z,
    },
    overviewTarget: {
      x: terraceWorldPoint(0, -1.8).x,
      y: 0.95,
      z: terraceWorldPoint(0, -1.8).z,
    },
  },
  {
    id: 'community',
    label: 'Community Garden',
    shortLabel: 'Flower Beds',
    description: 'Main flower-planting beds and the wooden gardening station.',
    spawn: { x: 0, z: 25.0 },
    yaw: 0.15,
    overviewPos: { x: -4.5, y: 8.5, z: 36 },
    overviewTarget: { x: 2, y: 0.5, z: 18 },
  },
  {
    id: 'woodland',
    label: 'Woodland Trail',
    shortLabel: 'Woodland',
    description: 'Shaded curving trail beneath mature trees with quiet woodland planting clearings.',
    spawn: { x: -43.5, z: 16.0 },
    yaw: -0.6,
    overviewPos: { x: -49, y: 9.0, z: 26 },
    overviewTarget: { x: -34, y: 1.0, z: 2 },
  },
  {
    id: 'lawn',
    label: 'Open Lawn',
    shortLabel: 'Open Lawn',
    description: 'Broad sunlit green meadow with benches, shade trees, and border beds.',
    spawn: { x: 27.0, z: 10.0 },
    yaw: -1.15,
    overviewPos: { x: 18, y: 9.5, z: 26 },
    overviewTarget: { x: 36, y: 0.5, z: 6 },
  },
  {
    id: 'sanctuary',
    label: 'Quiet Corner',
    shortLabel: 'Quiet Corner',
    description: 'Secluded northern corner with a still stone basin, benches, and serene beds.',
    spawn: { x: 24.0, z: -25.0 },
    yaw: 0,
    overviewPos: { x: 12, y: 7.5, z: -21 },
    overviewTarget: { x: 24, y: 0.6, z: -35 },
  },
  {
    id: 'outer_loop',
    label: 'Park Overview',
    shortLabel: 'Overview',
    description: 'Elevated view across the full memorial park and outer walking circuit.',
    spawn: { x: 0, z: 54.0 },
    yaw: 0,
    overviewPos: { x: 38, y: 42, z: 72 },
    overviewTarget: { x: 0, y: 0, z: 0 },
  },
];

/** Catmull-Rom spline sampler (pure TypeScript, no Three.js dependency). */
export function sampleCatmullRom(
  control: ParkPoint[],
  samplesPerSegment = 8,
  closed = false,
): ParkPoint[] {
  const n = control.length;
  if (n < 2) return control.slice();
  const out: ParkPoint[] = [];
  const segCount = closed ? n : n - 1;
  const get = (idx: number): ParkPoint => {
    if (closed) return control[((idx % n) + n) % n];
    return control[Math.max(0, Math.min(n - 1, idx))];
  };

  for (let i = 0; i < segCount; i += 1) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const steps = samplesPerSegment;
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const z =
        0.5 *
        (2 * p1.z +
          (-p0.z + p2.z) * t +
          (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
          (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
      out.push({ x, z });
    }
  }
  if (!closed) out.push({ ...control[n - 1] });
  return out;
}

/** Gentle curved original central path centerline Z (preserved for legacy compatibility). */
export function centralCrossPathZ(x: number): number {
  return 0.75 + Math.sin(x * 0.22 + 0.35) * 1.15 - x * 0.12;
}

/** Build the complete connected park walkway network (zero dead ends, continuous outer circuit). */
function buildParkPaths(): ParkPathDef[] {
  // 1. Main North–South Avenue from Entrance approach through Community Garden past Memorial to North loop
  const northSouthSouth = sampleCatmullRom(
    [
      { x: 0, z: 72 },
      { x: 0, z: 54 },
      { x: 0, z: 42 },
      { x: -1.6, z: 29 },
      { x: 1.4, z: 16.5 },
      { x: -0.6, z: 8.5 },
      { x: 1.1, z: 1.2 },
      { x: 0.4, z: -6.5 },
      { x: 0, z: -13.2 },
    ],
    6,
    false,
  );

  // 2. North avenue spur continuing behind the Central Memorial to the outer loop
  const northSpur = sampleCatmullRom(
    [
      { x: 0, z: -19.8 },
      { x: -2.4, z: -28 },
      { x: 1.2, z: -40 },
      { x: -1.2, z: -55 },
    ],
    6,
    false,
  );

  // 3. Central East–West Garden Path (matches original central bed corridor cleanly)
  const crossControl: ParkPoint[] = [];
  for (let x = -49; x <= 49; x += 7) {
    // Blend gently from legacy central sinusoid out toward woodland & open lawn
    if (Math.abs(x) <= 14) {
      crossControl.push({ x, z: centralCrossPathZ(x) });
    } else if (x < -14) {
      const t = (Math.abs(x) - 14) / 35;
      crossControl.push({
        x,
        z: centralCrossPathZ(-14) * (1 - t) + Math.sin(x * 0.08) * 3.8 * t,
      });
    } else {
      const t = (x - 14) / 35;
      crossControl.push({
        x,
        z: centralCrossPathZ(14) * (1 - t) + (Math.sin(x * 0.07) * 4.2 + 5.5) * t,
      });
    }
  }
  const eastWestCross = sampleCatmullRom(crossControl, 5, false);

  // 4. Continuous Outer Park Walkway Loop (surrounding all zones gracefully)
  const outerLoop = sampleCatmullRom(
    [
      { x: 0, z: 54 },
      { x: -20, z: 51 },
      { x: -38, z: 40 },
      { x: -50, z: 20 },
      { x: -53, z: -2 },
      { x: -49, z: -25 },
      { x: -36, z: -45 },
      { x: -18, z: -54 },
      { x: 2, z: -56 },
      { x: 24, z: -52 },
      { x: 43, z: -40 },
      { x: 52, z: -18 },
      { x: 53, z: 6 },
      { x: 49, z: 28 },
      { x: 35, z: 44 },
      { x: 18, z: 51 },
    ],
    6,
    true,
  );

  // 5. Shaded Woodland Trail meandering inside the west forest
  const woodlandTrail = sampleCatmullRom(
    [
      { x: -38, z: 40 },
      { x: -42, z: 25 },
      { x: -42.5, z: 10 },
      { x: -30.5, z: 1.5 },
      { x: -44, z: -12 },
      { x: -44, z: -28 },
      { x: -36, z: -45 },
    ],
    6,
    false,
  );

  // 6. Quiet Sanctuary Spur connecting Memorial terrace & East Meadow to the Reflection Basin
  const sanctuaryPath = sampleCatmullRom(
    [
      { x: 6.4, z: -15.4 },
      { x: 13.5, z: -21 },
      { x: 20.5, z: -26.5 },
      { x: 24, z: -34 },
      { x: 29.4, z: -39.5 },
      { x: 28.0, z: -46.5 },
      { x: 24, z: -52 },
    ],
    6,
    false,
  );

  // 7. Gentle Lawn Shortcut linking Community Garden & Open Lawn benches
  const lawnLink = sampleCatmullRom(
    [
      { x: 1.4, z: 16.5 },
      { x: 12.5, z: 16.2 },
      { x: 23.5, z: 14.5 },
      { x: 36.5, z: 10.5 },
      { x: 53, z: 6 },
    ],
    5,
    false,
  );

  // 8. Curved stone Candle Terrace Walk connecting North Memorial Walk -> Terrace -> Outer Loop
  const candleApproach = terraceWorldPoint(0, 5.4);
  const candleWalk = sampleCatmullRom(
    [
      { x: -1.6, z: -24.8 },
      { x: -8.8, z: -25.8 },
      candleApproach,
      { x: -24.4, z: -27.2 },
      { x: -26.4, z: -34.2 },
      { x: -24.6, z: -44.2 },
      { x: -18, z: -54 },
    ],
    6,
    false,
  );

  return [
    { id: 'avenue-south', name: 'Main Entrance Avenue', material: 'gravel', halfWidth: 2.05, closed: false, points: northSouthSouth },
    { id: 'avenue-north', name: 'North Memorial Walk', material: 'gravel', halfWidth: 1.35, closed: false, points: northSpur },
    { id: 'cross-ew', name: 'Garden Cross Path', material: 'gravel', halfWidth: 1.15, closed: false, points: eastWestCross },
    { id: 'outer-loop', name: 'Outer Park Walkway', material: 'gravel', halfWidth: 1.45, closed: true, points: outerLoop },
    { id: 'woodland-trail', name: 'Woodland Walking Trail', material: 'stone', halfWidth: 1.25, closed: false, points: woodlandTrail },
    { id: 'sanctuary-spur', name: 'Quiet Corner Walk', material: 'gravel', halfWidth: 1.15, closed: false, points: sanctuaryPath },
    { id: 'lawn-link', name: 'Meadow Path', material: 'gravel', halfWidth: 1.1, closed: false, points: lawnLink },
    { id: 'candle-walk', name: 'Candle Terrace Walk', material: 'stone', halfWidth: 1.18, closed: false, points: candleWalk },
  ];
}

export const PARK_PATHS: ParkPathDef[] = buildParkPaths();

/** Distance from point (x, z) to a single polyline segment. */
function distToSegmentSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-8) return wx * wx + wz * wz;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const dx = px - (ax + t * vx);
  const dz = pz - (az + t * vz);
  return dx * dx + dz * dz;
}

/** Minimum signed clearance to any park walking path (`<= 0` means directly on a path). */
export function pathSignedDistance(x: number, z: number): number {
  let minClearance = Infinity;
  for (const path of PARK_PATHS) {
    const pts = path.points;
    const count = path.closed ? pts.length : pts.length - 1;
    let bestSq = Infinity;
    for (let i = 0; i < count; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dSq = distToSegmentSq(x, z, a.x, a.z, b.x, b.z);
      if (dSq < bestSq) bestSq = dSq;
    }
    const clearance = Math.sqrt(bestSq) - path.halfWidth;
    if (clearance < minClearance) minClearance = clearance;
  }
  return minClearance;
}

export function isPointOnAnyParkPath(x: number, z: number, extraMargin = 0): boolean {
  // Paved plazas at the entrance, central memorial, and reflection basin
  if (Math.hypot(x - CENTRAL_MEMORIAL.x, z - CENTRAL_MEMORIAL.z) <= CENTRAL_MEMORIAL.terraceRadius + extraMargin) {
    return true;
  }
  if (Math.hypot(x - 0, z - 48) <= 4.4 + extraMargin) {
    return true;
  }
  if (Math.hypot(x - REFLECTION_BASIN.x, z - REFLECTION_BASIN.z) <= 5.4 + extraMargin) {
    return true;
  }
  if (Math.hypot(x - CANDLE_TERRACE_ANCHOR.x, z - CANDLE_TERRACE_ANCHOR.z) <= CANDLE_TERRACE_ANCHOR.platformRadius + extraMargin) {
    return true;
  }
  return pathSignedDistance(x, z) <= extraMargin;
}

/** Smooth continuous park elevation in meters across the entire ~340m landscape. */
export function parkGroundHeightAt(x: number, z: number): number {
  const broad =
    Math.sin(x * 0.055 + 0.4) * Math.cos(z * 0.05 - 0.2) * 0.65 +
    Math.sin((x - z) * 0.04) * 0.35 +
    Math.sin(x * 0.13 + 0.4) * Math.cos(z * 0.16 - 0.2) * 0.12;

  // Natural gentle bowl rising into distant rolling wooded hills beyond the outer walkway
  const r = Math.hypot(x, z);
  const distantHill =
    r > 64 ? Math.pow((r - 64) / 38, 1.38) * 6.5 + Math.sin(x * 0.045) * Math.cos(z * 0.04) * 1.4 : 0;

  // Keep the inner central garden gently graded (compatible with existing beds & plaza)
  const centerBlend = Math.min(1, Math.max(0, (r - 12) / 22));
  let h = broad * (0.18 + 0.82 * centerBlend) + distantHill;

  // Flatten entrance plaza & avenue corridor so monuments & paving rest flush
  const entranceDist = Math.hypot(x * 0.55, z - 49);
  const entranceFlatten = Math.min(1, Math.max(0, (entranceDist - 8) / 10));
  h *= entranceFlatten;

  // Flatten central memorial terrace cleanly so paving and perimeter walk sit flush
  const memDist = Math.hypot(x - CENTRAL_MEMORIAL.x, z - CENTRAL_MEMORIAL.z);
  const memFlatten = Math.min(1, Math.max(0, (memDist - 7.8) / 8));
  h *= 0.04 + 0.96 * memFlatten;

  // Flatten reflection basin area
  const basinDist = Math.hypot(x - REFLECTION_BASIN.x, z - REFLECTION_BASIN.z);
  const basinFlatten = Math.min(1, Math.max(0, (basinDist - 6.0) / 7));
  h *= 0.12 + 0.88 * basinFlatten;

  // Flatten Candle Remembrance Terrace so the stone platform, wall, and candle ledges sit flush
  const candleDist = Math.hypot(x - CANDLE_TERRACE_ANCHOR.x, z - CANDLE_TERRACE_ANCHOR.z);
  const candleFlatten = Math.min(1, Math.max(0, (candleDist - 8.2) / 7.5));
  h *= 0.05 + 0.95 * candleFlatten;

  return h;
}

/** Deterministic pseudo-random generator for stable tree placements & collisions. */
function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Curated hero & woodland trees scattered organically across the 180m park.
 * Every tree stays strictly off paths, plazas, flower beds, and sightlines
 * from the entrance sign directly to the Central Memorial wall.
 */
function buildParkTrees(): ParkTreePlacement[] {
  const trees: ParkTreePlacement[] = [];
  const paletteOak = ['#2B4326', '#31492B', '#273E23', '#354D2D'];
  const paletteBirch = ['#485F3B', '#526842', '#425937'];
  const paletteMaple = ['#3D5432', '#485B35', '#344B2C'];

  const hero: ParkTreePlacement[] = [
    // Framing the entrance monument naturally (never blocking the inscription!)
    { id: 't-ent-w1', x: -12.6, z: 46.2, scale: 1.45, seed: 101, variant: 'oak', tint: '#2D4527', trunkRadius: 0.34 },
    { id: 't-ent-e1', x: 12.8, z: 46.0, scale: 1.38, seed: 102, variant: 'oak', tint: '#324B2B', trunkRadius: 0.32 },
    { id: 't-ent-w2', x: -18.5, z: 54.0, scale: 1.25, seed: 103, variant: 'maple', tint: '#3D5432', trunkRadius: 0.28 },
    { id: 't-ent-e2', x: 19.2, z: 53.5, scale: 1.22, seed: 104, variant: 'birch', tint: '#4B633D', trunkRadius: 0.22 },
    // Backdrop behind Central Memorial monument
    { id: 't-mem-nw', x: -9.8, z: -20.5, scale: 1.62, seed: 105, variant: 'oak', tint: '#294024', trunkRadius: 0.38 },
    { id: 't-mem-ne', x: 9.8, z: -21.2, scale: 1.56, seed: 106, variant: 'oak', tint: '#2F4729', trunkRadius: 0.36 },
    { id: 't-mem-n1', x: -4.2, z: -24.5, scale: 1.48, seed: 107, variant: 'maple', tint: '#3A5130', trunkRadius: 0.32 },
    { id: 't-mem-n2', x: 5.0, z: -24.8, scale: 1.52, seed: 108, variant: 'birch', tint: '#475F3B', trunkRadius: 0.24 },
    // Original Quiet Corner shade tree (preserved feel)
    { id: 't-corner-orig', x: 10.6, z: -7.2, scale: 1.22, seed: 109, variant: 'oak', tint: '#31492B', trunkRadius: 0.28 },
    // Community Garden framing
    { id: 't-comm-w1', x: -18.2, z: 22.0, scale: 1.35, seed: 110, variant: 'maple', tint: '#3E5533', trunkRadius: 0.28 },
    { id: 't-comm-e1', x: 18.8, z: 27.5, scale: 1.32, seed: 111, variant: 'oak', tint: '#2E4628', trunkRadius: 0.3 },
    { id: 't-comm-s1', x: -14.8, z: 11.5, scale: 1.15, seed: 112, variant: 'birch', tint: '#49613D', trunkRadius: 0.22 },
    // Open Lawn shade trees
    { id: 't-lawn-1', x: 43.0, z: -3.5, scale: 1.65, seed: 113, variant: 'oak', tint: '#2B4226', trunkRadius: 0.38 },
    { id: 't-lawn-2', x: 40.5, z: 20.5, scale: 1.42, seed: 114, variant: 'maple', tint: '#435834', trunkRadius: 0.3 },
    { id: 't-lawn-3', x: 23.0, z: 32.5, scale: 1.38, seed: 115, variant: 'birch', tint: '#4C633F', trunkRadius: 0.24 },
    // Quiet Sanctuary & reflection basin backdrop
    { id: 't-sanc-1', x: 31.8, z: -43.0, scale: 1.48, seed: 116, variant: 'birch', tint: '#4A623E', trunkRadius: 0.24 },
    { id: 't-sanc-2', x: 14.5, z: -40.5, scale: 1.42, seed: 117, variant: 'oak', tint: '#2F4629', trunkRadius: 0.32 },
    { id: 't-sanc-3', x: 36.2, z: -29.0, scale: 1.32, seed: 118, variant: 'maple', tint: '#3F5633', trunkRadius: 0.28 },
  ];
  trees.push(...hero);

  // Dense organic Woodland Grove on west side + scattered park-wide grove trees
  const rng = seededRng(202605);
  const candidates: { x: number; z: number; scale: number; variant: 'oak' | 'birch' | 'maple' }[] = [];

  // West Woodland Trail grove (~36 trees)
  for (let i = 0; i < 65; i += 1) {
    const x = -66 + rng() * 44;
    const z = -52 + rng() * 98;
    const variant = i % 3 === 0 ? 'birch' : i % 3 === 1 ? 'oak' : 'maple';
    candidates.push({ x, z, scale: 1.15 + rng() * 0.72, variant });
  }
  // North & East outer park edges (~28 trees)
  for (let i = 0; i < 55; i += 1) {
    const angle = rng() * Math.PI * 2;
    const rad = 58 + rng() * 24;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    // Keep front entrance approach view clear
    if (z > 48 && Math.abs(x) < 16) continue;
    const variant = i % 3 === 0 ? 'oak' : i % 3 === 1 ? 'maple' : 'birch';
    candidates.push({ x, z, scale: 1.1 + rng() * 0.85, variant });
  }

  let seq = 200;
  for (const c of candidates) {
    if (trees.length >= 88) break;
    // Keep sightline straight from entrance to memorial open
    if (Math.abs(c.x) < 9.5 && c.z > -16 && c.z < 52) continue;
    // Avoid reflection basin, candle terrace & central plaza
    if (Math.hypot(c.x - CENTRAL_MEMORIAL.x, c.z - CENTRAL_MEMORIAL.z) < 10.5) continue;
    if (Math.hypot(c.x - REFLECTION_BASIN.x, c.z - REFLECTION_BASIN.z) < 8.5) continue;
    if (Math.hypot(c.x - CANDLE_TERRACE_ANCHOR.x, c.z - CANDLE_TERRACE_ANCHOR.z) < 10.2) continue;
    if (Math.hypot(c.x - GARDENING_STATION.x, c.z - GARDENING_STATION.z) < 5.0) continue;
    // Avoid paths
    if (pathSignedDistance(c.x, c.z) < 2.2) continue;
    // Avoid inner preserved beds region
    if (Math.abs(c.x) < 13 && c.z > -7 && c.z < 9) continue;
    // Keep out of community beds
    if (c.z > 16 && c.z < 40 && Math.abs(c.x) < 17) continue;
    // Minimum spacing between trees
    let tooClose = false;
    for (const existing of trees) {
      if (Math.hypot(c.x - existing.x, c.z - existing.z) < 5.2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    // Avoid woodland beds & lawn beds explicitly
    const skipZones = [
      { x: -34.0, z: 12.0, r: 6.2 },
      { x: -37.0, z: -14.0, r: 6.0 },
      { x: 34.5, z: -2.5, r: 6.2 },
      { x: 27.5, z: 22.5, r: 5.8 },
      { x: 24.0, z: -42.5, r: 6.2 },
      { x: 15.2, z: -28.0, r: 5.2 },
    ];
    if (skipZones.some((sz) => Math.hypot(c.x - sz.x, c.z - sz.z) < sz.r)) continue;

    const pal = c.variant === 'oak' ? paletteOak : c.variant === 'birch' ? paletteBirch : paletteMaple;
    trees.push({
      id: `t-g-${seq}`,
      x: c.x,
      z: c.z,
      scale: c.scale,
      seed: seq * 13 + 7,
      variant: c.variant,
      tint: pal[seq % pal.length],
      trunkRadius: (c.variant === 'birch' ? 0.18 : 0.25) * c.scale,
    });
    seq += 1;
  }

  return trees;
}

export const PARK_TREES: ParkTreePlacement[] = buildParkTrees();

/** Solid colliders for walls, monuments, benches, info board, gardening station, basin, and tree trunks. */
export const PARK_COLLIDERS: ParkCollider[] = [
  // Main Entrance Stone Gate piers & low wing walls (center opening x: -3.1..3.1 stays wide open!)
  { kind: 'box', x: -7.25, z: PARK_ENTRANCE_GATE.z, halfW: 4.15, halfD: 0.9, label: 'Entrance wall west' },
  { kind: 'box', x: 7.25, z: PARK_ENTRANCE_GATE.z, halfW: 4.15, halfD: 0.9, label: 'Entrance wall east' },
  // Park Information Board
  { kind: 'box', x: PARK_INFO_BOARD.x, z: PARK_INFO_BOARD.z, halfW: 1.05, halfD: 0.45, rotationY: PARK_INFO_BOARD.rotationY, label: 'Park info board' },
  // Central Memorial curved stone dedication wall (tight physical footprint so visitors can walk right up close)
  {
    kind: 'box',
    x: CENTRAL_MEMORIAL.x,
    z: CENTRAL_MEMORIAL.z + CENTRAL_MEMORIAL.wallZOffset,
    halfW: CENTRAL_MEMORIAL.wallHalfW + 0.12,
    halfD: CENTRAL_MEMORIAL.wallHalfD + 0.08,
    label: 'Central memorial wall',
  },
  // Gardening station (potting table + stone water basin)
  { kind: 'box', x: GARDENING_STATION.x, z: GARDENING_STATION.z, halfW: 1.6, halfD: 0.9, rotationY: GARDENING_STATION.rotationY, label: 'Gardening station' },
  // Quiet Sanctuary reflection basin
  { kind: 'circle', x: REFLECTION_BASIN.x, z: REFLECTION_BASIN.z, radius: REFLECTION_BASIN.outerRadius + 0.1, label: 'Reflection basin' },
  // Candle Remembrance Terrace windbreak wall arc (prevents walking through sheltering stone wall)
  ...Array.from({ length: 9 }, (_, i) => {
    const a = -1.16 + (i / 8) * 2.32;
    const p = terraceWorldPoint(
      Math.sin(a) * CANDLE_TERRACE_ANCHOR.wallRadius,
      -Math.cos(a) * CANDLE_TERRACE_ANCHOR.wallRadius,
    );
    return { kind: 'circle' as const, x: p.x, z: p.z, radius: 0.36, label: `Candle wall ${i + 1}` };
  }),
  // Candle Remembrance Terrace tiered granite ledge arc (visitors approach flush without clipping through)
  ...Array.from({ length: 9 }, (_, i) => {
    const a = -1.0 + (i / 8) * 2.0;
    const p = terraceWorldPoint(Math.sin(a) * 3.42, -Math.cos(a) * 3.42);
    return { kind: 'circle' as const, x: p.x, z: p.z, radius: 0.62, label: `Candle ledge ${i + 1}` };
  }),
  // Flanking natural stone benches on the Candle Terrace
  ...CANDLE_TERRACE_BENCHES.map((b) => ({
    kind: 'box' as const,
    x: b.x,
    z: b.z,
    halfW: 0.88,
    halfD: 0.36,
    rotationY: b.rotationY,
    label: b.id,
  })),
  // All park benches
  ...PARK_BENCHES.map((b) => ({
    kind: 'box' as const,
    x: b.x,
    z: b.z,
    halfW: 0.92,
    halfD: 0.45,
    rotationY: b.rotationY,
    label: b.id,
  })),
  // All hero & grove tree trunks
  ...PARK_TREES.map((t) => ({
    kind: 'circle' as const,
    x: t.x,
    z: t.z,
    radius: t.trunkRadius + 0.15,
    label: t.id,
  })),
];

export interface SimpleBedBounds {
  id: string;
  name: string;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  rotation: number;
  wobbleA: number;
  wobbleB: number;
  wobblePhase: number;
  capacity: number;
}

function bedRadiusRatio(bed: SimpleBedBounds, x: number, z: number): number {
  const dx = x - bed.centerX;
  const dz = z - bed.centerZ;
  const cosR = Math.cos(-bed.rotation);
  const sinR = Math.sin(-bed.rotation);
  const lx = dx * cosR - dz * sinR;
  const lz = dx * sinR + dz * cosR;
  const angle = Math.atan2(lz / bed.radiusZ, lx / bed.radiusX);
  const wobble =
    1 +
    Math.sin(angle * 3 + bed.wobblePhase) * bed.wobbleA +
    Math.cos(angle * 5 - bed.wobblePhase * 0.7) * bed.wobbleB;
  return Math.hypot(lx / bed.radiusX, lz / bed.radiusZ) / wobble;
}

/**
 * Push a walking visitor cleanly outside park boundaries, solid structures,
 * benches, tree trunks, and raised flower bed borders so they slide smoothly around them.
 */
export function resolveWalkCollision(
  x: number,
  z: number,
  playerRadius = 0.52,
  beds: SimpleBedBounds[] = [],
): ParkPoint {
  let px = Math.max(PARK_BOUNDS.minX + playerRadius, Math.min(PARK_BOUNDS.maxX - playerRadius, x));
  let pz = Math.max(PARK_BOUNDS.minZ + playerRadius, Math.min(PARK_BOUNDS.maxZ - playerRadius, z));

  // Two relaxation passes prevent corner jitter when sliding between two nearby colliders
  for (let pass = 0; pass < 2; pass += 1) {
    for (const col of PARK_COLLIDERS) {
      if (col.kind === 'circle') {
        const dx = px - col.x;
        const dz = pz - col.z;
        const dist = Math.hypot(dx, dz);
        const minD = col.radius + playerRadius;
        if (dist < minD) {
          const inv = dist > 1e-5 ? 1 / dist : 1;
          px = col.x + (dist > 1e-5 ? dx * inv : 0) * minD;
          pz = col.z + (dist > 1e-5 ? dz * inv : 1) * minD;
        }
      } else {
        const rot = col.rotationY || 0;
        const cosR = Math.cos(-rot);
        const sinR = Math.sin(-rot);
        const dx = px - col.x;
        const dz = pz - col.z;
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;

        const ex = col.halfW + playerRadius;
        const ez = col.halfD + playerRadius;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const penX = ex - Math.abs(lx);
          const penZ = ez - Math.abs(lz);
          let nlx = lx;
          let nlz = lz;
          if (penX < penZ) {
            nlx = lx >= 0 ? ex : -ex;
          } else {
            nlz = lz >= 0 ? ez : -ez;
          }
          const cosF = Math.cos(rot);
          const sinF = Math.sin(rot);
          px = col.x + nlx * cosF - nlz * sinF;
          pz = col.z + nlx * sinF + nlz * cosF;
        }
      }
    }

    // Keep visitor softly outside raised flower beds (walk right up to edging, never through soil!)
    for (const bed of beds) {
      const ratio = bedRadiusRatio(bed, px, pz);
      const minRatio = 1.03 + playerRadius / Math.min(bed.radiusX, bed.radiusZ);
      if (ratio < minRatio) {
        const dx = px - bed.centerX;
        const dz = pz - bed.centerZ;
        const pushScale = ratio > 1e-4 ? minRatio / ratio : minRatio;
        px = bed.centerX + (ratio > 1e-4 ? dx * pushScale : 0);
        pz = bed.centerZ + (ratio > 1e-4 ? dz * pushScale : bed.radiusZ * minRatio);
      }
    }
  }

  px = Math.max(PARK_BOUNDS.minX + playerRadius, Math.min(PARK_BOUNDS.maxX - playerRadius, px));
  pz = Math.max(PARK_BOUNDS.minZ + playerRadius, Math.min(PARK_BOUNDS.maxZ - playerRadius, pz));
  return { x: px, z: pz };
}

/**
 * Find the closest flower bed within approach range so the UI can show
 * a subtle "You can plant a flower here" prompt as the visitor walks near it.
 */
export function findNearbyPlantableBed<T extends SimpleBedBounds>(
  x: number,
  z: number,
  beds: T[],
  maxEdgeDistance = 4.2,
): { bed: T; edgeDistance: number } | null {
  let best: { bed: T; edgeDistance: number } | null = null;
  for (const bed of beds) {
    const dx = x - bed.centerX;
    const dz = z - bed.centerZ;
    const approxEdge = Math.max(0, Math.hypot(dx, dz) - Math.max(bed.radiusX, bed.radiusZ));
    if (approxEdge <= maxEdgeDistance) {
      if (!best || approxEdge < best.edgeDistance) {
        best = { bed, edgeDistance: approxEdge };
      }
    }
  }
  return best;
}

/** Compute an ideal close-up vantage point looking down comfortably at a flower bed for planting. */
export function getBedApproachCamera(
  bed: SimpleBedBounds,
  viewerX: number,
  viewerZ: number,
): { pos: { x: number; y: number; z: number }; target: { x: number; y: number; z: number } } {
  let dx = viewerX - bed.centerX;
  let dz = viewerZ - bed.centerZ;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) {
    dx = 0;
    dz = 1;
  } else {
    dx /= len;
    dz /= len;
  }
  const standDist = Math.max(bed.radiusX, bed.radiusZ) + 3.8;
  const cx = bed.centerX + dx * standDist;
  const cz = bed.centerZ + dz * standDist;
  const cy = parkGroundHeightAt(cx, cz) + 3.35;
  const ty = parkGroundHeightAt(bed.centerX, bed.centerZ) + 0.15;
  return {
    pos: { x: cx, y: cy, z: cz },
    target: { x: bed.centerX, y: ty, z: bed.centerZ },
  };
}

/** True when a walking visitor is inside the Candle Remembrance Terrace approach radius. */
export function isNearCandleTerrace(x: number, z: number, maxDist = CANDLE_TERRACE_ANCHOR.approachRadius): boolean {
  return Math.hypot(x - CANDLE_TERRACE_ANCHOR.x, z - CANDLE_TERRACE_ANCHOR.z) <= maxDist;
}
