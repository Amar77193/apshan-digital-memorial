/**
 * Expanded master layout for the ~376m × 376m walkable (~760m × 760m terrain)
 * Apshan Thapa Magar Memorial Park.
 *
 * Pure TypeScript (no Three.js runtime imports) so it can be unit-tested with node:test
 * and consumed identically by the 3D scene, terrain generator, collision solver,
 * wayfinding signposts, district discovery system, and live 2D Park Exploration Map.
 *
 * All original core landmarks (Main Entrance, Central Memorial, Candle Terrace,
 * Community Garden, original Woodland Trail, Open Lawn, Reflection Basin, and
 * all 14 raised flower beds) remain completely preserved at their original coordinates.
 */

export type ExpandedDistrictId =
  | 'botanical'
  | 'lake'
  | 'arboretum'
  | 'woodland_reserve'
  | 'meadow'
  | 'creek'
  | 'hilltop'
  | 'pavilion'
  | 'sculpture'
  | 'orchard'
  | 'lakeside_sanctuary'
  | 'facilities';

export interface ExpPoint {
  x: number;
  z: number;
}

export interface BridgeDef {
  id: string;
  name: string;
  x: number;
  z: number;
  rotationY: number;
  length: number;
  halfWidth: number;
  deckY: number;
  style: 'timber_arch' | 'stone_arch';
}

export interface InteractiveLandmarkDef {
  id: string;
  zoneId: string;
  title: string;
  promptLabel: string;
  description: string;
  x: number;
  z: number;
  radius: number;
  kind: 'info' | 'map' | 'viewpoint' | 'shelter' | 'water' | 'sculpture' | 'bench' | 'facility';
}

export interface SignpostDef {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  arms: { label: string; distanceM: number; angleOffset: number }[];
}

export interface ExpandedTreePlacement {
  id: string;
  x: number;
  z: number;
  scale: number;
  seed: number;
  variant: 'oak' | 'birch' | 'maple' | 'cedar' | 'cypress' | 'orchard';
  tint: string;
  trunkRadius: number;
}

export interface DistrictRegionDef {
  zoneId: string;
  name: string;
  subtitle: string;
  centerX: number;
  centerZ: number;
  radius: number;
  priority: number;
}

export interface ParkRouteDef {
  id: string;
  name: string;
  description: string;
  pathIds: string[];
  difficulty: 'Easy' | 'Gentle Slope' | 'Moderate';
  colorHex: string;
}

export const EXPANDED_PARK_BOUNDS = {
  minX: -188,
  maxX: 188,
  minZ: -188,
  maxZ: 188,
} as const;

export const EXPANDED_TERRAIN_SIZE = 760;

// -----------------------------------------------------------------------------
// District 09 — Naturalistic Lake & Water Garden
// -----------------------------------------------------------------------------
export const LAKE_ANCHOR = {
  x: -82,
  z: -98,
  radiusX: 40,
  radiusZ: 27,
  waterLevel: -0.95,
  maxDepth: 2.35,
  fountainX: -72,
  fountainZ: -95,
} as const;

/** Normalized irregular organic lake distance (`<= 1` means inside water shoreline). */
export function lakeNormalizedRadius(x: number, z: number): number {
  const dx = x - LAKE_ANCHOR.x;
  const dz = z - LAKE_ANCHOR.z;
  const ang = Math.atan2(dz / LAKE_ANCHOR.radiusZ, dx / LAKE_ANCHOR.radiusX);
  const wobble =
    1 +
    Math.sin(ang * 2 + 0.5) * 0.14 +
    Math.cos(ang * 3 - 0.8) * 0.09 +
    Math.sin(ang * 5 + 1.2) * 0.04;
  return Math.hypot(dx / LAKE_ANCHOR.radiusX, dz / LAKE_ANCHOR.radiusZ) / wobble;
}

export function lakeSignedDistance(x: number, z: number): number {
  const nr = lakeNormalizedRadius(x, z);
  const avgR = (LAKE_ANCHOR.radiusX + LAKE_ANCHOR.radiusZ) * 0.5;
  return (nr - 1) * avgR;
}

export function isPointInLake(x: number, z: number, margin = 0): boolean {
  return lakeSignedDistance(x, z) < margin;
}

export function sampleLakeShoreline(samples = 64, scale = 1): ExpPoint[] {
  const out: ExpPoint[] = [];
  for (let i = 0; i < samples; i += 1) {
    const ang = (i / samples) * Math.PI * 2;
    const wobble =
      (1 +
        Math.sin(ang * 2 + 0.5) * 0.14 +
        Math.cos(ang * 3 - 0.8) * 0.09 +
        Math.sin(ang * 5 + 1.2) * 0.04) *
      scale;
    out.push({
      x: LAKE_ANCHOR.x + Math.cos(ang) * LAKE_ANCHOR.radiusX * wobble,
      z: LAKE_ANCHOR.z + Math.sin(ang) * LAKE_ANCHOR.radiusZ * wobble,
    });
  }
  return out;
}

// -----------------------------------------------------------------------------
// District 13 — Flowing Creek & Bridge Walk (connected naturally to the Lake!)
// -----------------------------------------------------------------------------
function sampleSimpleSpline(ctrl: ExpPoint[], perSeg = 10): ExpPoint[] {
  const out: ExpPoint[] = [];
  const n = ctrl.length;
  const get = (i: number) => ctrl[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    for (let s = 0; s < perSeg; s += 1) {
      const t = s / perSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x:
          0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        z:
          0.5 *
          (2 * p1.z +
            (-p0.z + p2.z) * t +
            (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
            (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
      });
    }
  }
  out.push({ ...ctrl[n - 1] });
  return out;
}

export const CREEK_CONTROL_POINTS: ExpPoint[] = [
  { x: -45, z: -102 }, // Outlet from eastern lake shore
  { x: -24, z: -86 },
  { x: 4, z: -76 },
  { x: 34, z: -70 },
  { x: 58, z: -50 },
  { x: 76, z: -26 },
  { x: 108, z: -32 },
  { x: 142, z: -48 },
  { x: 174, z: -64 },
  { x: 215, z: -78 }, // Continues gracefully off into outer wooded valley
];

export const CREEK_POINTS: ExpPoint[] = sampleSimpleSpline(CREEK_CONTROL_POINTS, 10);
export const CREEK_HALF_WIDTH = 2.85;

function distToSegSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lSq = vx * vx + vz * vz;
  if (lSq < 1e-8) return wx * wx + wz * wz;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lSq));
  const dx = px - (ax + t * vx);
  const dz = pz - (az + t * vz);
  return dx * dx + dz * dz;
}

export function creekSignedDistance(x: number, z: number): number {
  let bestSq = Infinity;
  for (let i = 0; i < CREEK_POINTS.length - 1; i += 1) {
    const a = CREEK_POINTS[i];
    const b = CREEK_POINTS[i + 1];
    const dSq = distToSegSq(x, z, a.x, a.z, b.x, b.z);
    if (dSq < bestSq) bestSq = dSq;
  }
  return Math.sqrt(bestSq) - CREEK_HALF_WIDTH;
}

export function isPointInCreek(x: number, z: number, margin = 0): boolean {
  return creekSignedDistance(x, z) < margin;
}

// -----------------------------------------------------------------------------
// District 14 — Hilltop Viewpoint (smooth +16.5 m elevated natural hill)
// -----------------------------------------------------------------------------
export const HILLTOP_ANCHOR = {
  x: -116,
  z: 116,
  summitRadius: 11,
  baseRadius: 58,
  heightBoost: 16.5,
} as const;

// -----------------------------------------------------------------------------
// Other District Anchors
// -----------------------------------------------------------------------------
export const BOTANICAL_ANCHOR = { x: 96, z: 30, radiusX: 30, radiusZ: 24 } as const;
export const ARBORETUM_ANCHOR = { x: 108, z: -98, radius: 42 } as const;
export const WOODLAND_RESERVE_ANCHOR = { x: -124, z: -4, radius: 46 } as const;
export const MEADOW_ANCHOR = { x: 108, z: 112, radiusX: 36, radiusZ: 28 } as const;
export const PAVILION_ANCHOR = { x: 24, z: 118, rotationY: Math.PI } as const;
export const SCULPTURE_ANCHOR = { x: 18, z: -126 } as const;
export const ORCHARD_ANCHOR = { x: 146, z: -14 } as const;
export const LAKESIDE_SANCTUARY_ANCHOR = { x: -124, z: -102, rotationY: 0.25 } as const;
export const FACILITIES_ANCHOR = { x: -48, z: 86, rotationY: 0.45 } as const;
export const MAINTENANCE_ANCHOR = { x: -162, z: 160, rotationY: 0.78 } as const;

// -----------------------------------------------------------------------------
// Pedestrian Bridges spanning the Creek & Lake Outlet
// -----------------------------------------------------------------------------
export const PARK_BRIDGES: BridgeDef[] = [
  {
    id: 'bridge-lake-outlet',
    name: 'Lake Outlet Bridge',
    x: -44,
    z: -101,
    rotationY: -0.62,
    length: 12.0,
    halfWidth: 2.15,
    deckY: 0.55,
    style: 'timber_arch',
  },
  {
    id: 'bridge-sculpture-creek',
    name: 'North Creek Stone Bridge',
    x: 4,
    z: -76,
    rotationY: 0.28,
    length: 12.4,
    halfWidth: 2.15,
    deckY: 0.55,
    style: 'stone_arch',
  },
  {
    id: 'bridge-arboretum-creek',
    name: 'Arboretum Crossing Bridge',
    x: 68,
    z: -38,
    rotationY: 0.72,
    length: 12.6,
    halfWidth: 2.15,
    deckY: 0.55,
    style: 'timber_arch',
  },
  {
    id: 'bridge-orchard-creek',
    name: 'Orchard Stream Bridge',
    x: 124,
    z: -40,
    rotationY: -0.44,
    length: 12.0,
    halfWidth: 2.0,
    deckY: 0.55,
    style: 'stone_arch',
  },
];

/** If (x, z) is on a bridge deck, return the smooth arched bridge surface height; else null. */
export function bridgeDeckHeightAt(x: number, z: number): number | null {
  for (const b of PARK_BRIDGES) {
    const dx = x - b.x;
    const dz = z - b.z;
    const c = Math.cos(-b.rotationY);
    const s = Math.sin(-b.rotationY);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const halfLen = b.length * 0.5;
    if (Math.abs(lx) <= b.halfWidth + 0.35 && Math.abs(lz) <= halfLen + 0.6) {
      const t = Math.min(1, Math.abs(lz) / halfLen);
      // Graceful arch crest in middle tapering down flush to approach banks
      return b.deckY * (1 - t * t) + 0.08;
    }
  }
  return null;
}

export function isPointOnBridge(x: number, z: number, extraMargin = 0): boolean {
  for (const b of PARK_BRIDGES) {
    const dx = x - b.x;
    const dz = z - b.z;
    const c = Math.cos(-b.rotationY);
    const s = Math.sin(-b.rotationY);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (Math.abs(lx) <= b.halfWidth + extraMargin && Math.abs(lz) <= b.length * 0.5 + extraMargin) {
      return true;
    }
  }
  return false;
}

// -----------------------------------------------------------------------------
// Terrain Elevation Modifier for Expanded Outer Landscape (pure additive outside core!)
// -----------------------------------------------------------------------------
export function expandedTerrainDeltaAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  // Keep entire inner core (r <= 58m) untouched so every existing memorial landmark sits flush!
  if (r <= 56) return 0;

  let h = 0;

  // Natural rolling hills & valleys beyond the core
  const outerFade = Math.min(1, Math.max(0, (r - 56) / 36));
  const rolling =
    (Math.sin(x * 0.024 + 0.5) * Math.cos(z * 0.021 - 0.3) * 1.65 +
      Math.sin((x + z) * 0.017) * 1.05 +
      Math.sin(x * 0.06) * Math.cos(z * 0.055) * 0.38) *
    outerFade;
  h += rolling;

  // Distant wooded perimeter hills rising naturally past the walkable 188m edge (zero square walls!)
  const rim = r > 176 ? Math.pow((r - 176) / 68, 1.48) * 18.5 + Math.sin(x * 0.032) * Math.cos(z * 0.028) * 4.2 : 0;
  h += rim;

  // Hilltop Viewpoint (District 14 — smooth navigable +16.5 m hill with flat summit deck!)
  const hillDist = Math.hypot(x - HILLTOP_ANCHOR.x, z - HILLTOP_ANCHOR.z);
  if (hillDist < HILLTOP_ANCHOR.baseRadius) {
    if (hillDist <= HILLTOP_ANCHOR.summitRadius) {
      h = HILLTOP_ANCHOR.heightBoost;
    } else {
      const t = (hillDist - HILLTOP_ANCHOR.summitRadius) / (HILLTOP_ANCHOR.baseRadius - HILLTOP_ANCHOR.summitRadius);
      // Smooth cosine slope (comfortable walking gradient)
      const hillShape = 0.5 * (1 + Math.cos(Math.PI * t));
      h = h * (1 - hillShape) + HILLTOP_ANCHOR.heightBoost * hillShape;
    }
  }

  // Flatten Pavilion plaza & amphitheatre zone
  const pavDist = Math.hypot(x - PAVILION_ANCHOR.x, z - PAVILION_ANCHOR.z);
  if (pavDist < 34) {
    const f = Math.min(1, Math.max(0, (pavDist - 18) / 16));
    h *= f;
  }

  // Flatten Botanical Garden terrace
  const botDist = Math.hypot(x - BOTANICAL_ANCHOR.x, z - BOTANICAL_ANCHOR.z);
  if (botDist < 42) {
    const f = Math.min(1, Math.max(0, (botDist - 26) / 16));
    h *= 0.15 + 0.85 * f;
  }

  // Flatten Sculpture Walk courtyard
  const scDist = Math.hypot(x - SCULPTURE_ANCHOR.x, z - SCULPTURE_ANCHOR.z);
  if (scDist < 30) {
    const f = Math.min(1, Math.max(0, (scDist - 16) / 14));
    h *= 0.18 + 0.82 * f;
  }

  // Flatten Visitor Facilities terrace
  const facDist = Math.hypot(x - FACILITIES_ANCHOR.x, z - FACILITIES_ANCHOR.z);
  if (facDist < 26) {
    const f = Math.min(1, Math.max(0, (facDist - 14) / 12));
    h *= f;
  }

  // Flatten Quiet Lakeside Sanctuary platform
  const sancDist = Math.hypot(x - LAKESIDE_SANCTUARY_ANCHOR.x, z - LAKESIDE_SANCTUARY_ANCHOR.z);
  if (sancDist < 16) {
    const f = Math.min(1, Math.max(0, (sancDist - 8) / 8));
    h *= 0.15 + 0.85 * f;
  }

  // Carve Lake Basin cleanly below LAKE_ANCHOR.waterLevel
  const lakeDist = lakeSignedDistance(x, z);
  if (lakeDist < 9) {
    if (lakeDist < 0) {
      const depthRatio = Math.min(1, -lakeDist / 12);
      const bedY = LAKE_ANCHOR.waterLevel - 0.35 - depthRatio * LAKE_ANCHOR.maxDepth;
      const blend = Math.min(1, -lakeDist / 4.5);
      h = h * (1 - blend) + bedY * blend;
    } else {
      // Smooth bank shoreline rising gently from water's edge to meadow
      const bankT = lakeDist / 9;
      const shoreEdgeY = LAKE_ANCHOR.waterLevel + 0.38;
      h = shoreEdgeY * (1 - bankT * bankT) + h * (bankT * bankT);
    }
  }

  // Carve Winding Creek Channel cleanly below water surface
  const creekDist = creekSignedDistance(x, z);
  if (creekDist < 6.5) {
    if (creekDist < 0) {
      const depth = Math.min(1, -creekDist / CREEK_HALF_WIDTH);
      const channelY = LAKE_ANCHOR.waterLevel - 0.2 - depth * 0.72;
      const blend = Math.min(1, -creekDist / 1.8);
      h = h * (1 - blend) + channelY * blend;
    } else {
      const bankT = creekDist / 6.5;
      const edgeY = LAKE_ANCHOR.waterLevel + 0.62;
      h = edgeY * (1 - bankT) + h * bankT;
    }
  }

  return h;
}

// -----------------------------------------------------------------------------
// Curated Walking Routes (measured dynamically from real polyline geometry!)
// -----------------------------------------------------------------------------
export const PARK_ROUTE_DEFS: ParkRouteDef[] = [
  {
    id: 'short-memorial',
    name: 'Short Memorial Walk',
    description: 'Main Entrance, Central Memorial, Candle Remembrance Terrace, and Community Garden.',
    pathIds: ['avenue-south', 'avenue-north', 'candle-walk', 'sanctuary-spur'],
    difficulty: 'Easy',
    colorHex: '#445648',
  },
  {
    id: 'botanical-walk',
    name: 'Grand Botanical Garden Walk',
    description: 'Curved rose beds, perennial gardens, pergolas, and courtyard fountains.',
    pathIds: ['lawn-link', 'botanical-loop'],
    difficulty: 'Easy',
    colorHex: '#9E4B5A',
  },
  {
    id: 'woodland-walk',
    name: 'Woodland Reserve Trail',
    description: 'Shaded curving forest routes through mature oaks, ferns, and quiet clearings.',
    pathIds: ['woodland-trail', 'woodland-deep-loop'],
    difficulty: 'Easy',
    colorHex: '#3B5C3F',
  },
  {
    id: 'lakeside-walk',
    name: 'Lakeside Exploration Loop',
    description: 'Scenic promenade circling the Lake, Quiet Lakeside Sanctuary, and outlet bridge.',
    pathIds: ['lakeside-loop', 'sanctuary-shore-spur'],
    difficulty: 'Easy',
    colorHex: '#3D6F8A',
  },
  {
    id: 'grand-loop',
    name: 'Grand Outer Park Loop',
    description: 'Complete perimeter walk connecting every major district across the expanded park.',
    pathIds: ['grand-outer-loop'],
    difficulty: 'Gentle Slope',
    colorHex: '#7A5B36',
  },
  {
    id: 'hill-and-lake',
    name: 'Extended Hill & Lake Walk',
    description: 'Full journey spanning the Hilltop Viewpoint, Creekside bridges, and Lakeside promenade.',
    pathIds: ['hilltop-accessible', 'grand-outer-loop', 'lakeside-loop', 'creekside-trail'],
    difficulty: 'Moderate',
    colorHex: '#5D4C8A',
  },
];

export function measurePolylineLength(pts: ExpPoint[], closed = false): number {
  if (pts.length < 2) return 0;
  let total = 0;
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return Math.round(total);
}

// -----------------------------------------------------------------------------
// District Discovery Regions (subtle toast when walking into a new district)
// -----------------------------------------------------------------------------
export const DISTRICT_DISCOVERY_REGIONS: DistrictRegionDef[] = [
  { zoneId: 'memorial', name: 'Central Memorial', subtitle: 'Apshan Thapa Magar Dedication Terrace', centerX: 0, centerZ: -13.2, radius: 13, priority: 10 },
  { zoneId: 'candles', name: 'Candle Terrace', subtitle: 'A Place of Remembrance', centerX: -18.5, centerZ: -31.5, radius: 13, priority: 10 },
  { zoneId: 'sanctuary', name: 'Reflection Basin', subtitle: 'Quiet Corner Sanctuary', centerX: 24, centerZ: -34, radius: 12, priority: 9 },
  { zoneId: 'entrance', name: 'Main Entrance', subtitle: 'Apshan Thapa Magar Memorial Park', centerX: 0, centerZ: 49, radius: 15, priority: 8 },
  { zoneId: 'community', name: 'Community Flower Garden', subtitle: 'Raised Beds & Gardening Station', centerX: 0, centerZ: 25, radius: 18, priority: 6 },
  { zoneId: 'lakeside_sanctuary', name: 'Quiet Lakeside Sanctuary', subtitle: 'Sheltered Gazebo & Water Deck', centerX: -124, centerZ: -102, radius: 22, priority: 9 },
  { zoneId: 'hilltop', name: 'Hilltop Viewpoint', subtitle: 'Panoramic Observation Pavilion', centerX: -116, centerZ: 116, radius: 28, priority: 9 },
  { zoneId: 'lake', name: 'The Lake & Water Garden', subtitle: 'Shoreline Promenade & Viewing Decks', centerX: -82, centerZ: -98, radius: 54, priority: 7 },
  { zoneId: 'botanical', name: 'Grand Botanical Garden', subtitle: 'Rose Parterres, Pergolas & Fountains', centerX: 96, centerZ: 30, radius: 38, priority: 8 },
  { zoneId: 'arboretum', name: 'The Arboretum', subtitle: 'Oak, Birch, Maple, Cedar & Cypress Groves', centerX: 108, centerZ: -98, radius: 44, priority: 7 },
  { zoneId: 'woodland_reserve', name: 'Woodland Reserve', subtitle: 'Deep Forest Trails & Birdwatching Shelter', centerX: -124, centerZ: -4, radius: 48, priority: 7 },
  { zoneId: 'meadow', name: 'Pollinator Meadow', subtitle: 'Wildflowers, Tall Grasses & Viewing Deck', centerX: 108, centerZ: 112, radius: 40, priority: 7 },
  { zoneId: 'creek', name: 'Creek & Bridge Walk', subtitle: 'Flowing Stream & Pedestrian Bridges', centerX: 66, centerZ: -40, radius: 26, priority: 6 },
  { zoneId: 'pavilion', name: 'Pavilion & Amphitheatre', subtitle: 'Community Gathering & Quiet Events', centerX: 24, centerZ: 118, radius: 36, priority: 8 },
  { zoneId: 'sculpture', name: 'Sculpture & Reflection Walk', subtitle: 'Abstract Stone Art & Courtyard', centerX: 18, centerZ: -126, radius: 30, priority: 8 },
  { zoneId: 'orchard', name: 'Orchard & Sensory Garden', subtitle: 'Fruit Trees & Aromatic Herb Borders', centerX: 146, centerZ: -14, radius: 32, priority: 8 },
  { zoneId: 'facilities', name: 'Visitor Facilities', subtitle: 'Information Pavilion & Park Services', centerX: -48, centerZ: 86, radius: 22, priority: 8 },
  { zoneId: 'woodland', name: 'Woodland Trail', subtitle: 'Inner Shaded Walking Path', centerX: -38, centerZ: 2, radius: 22, priority: 5 },
  { zoneId: 'lawn', name: 'Open Lawn', subtitle: 'Sunlit Green & Rest Benches', centerX: 34, centerZ: 8, radius: 22, priority: 5 },
];

export function detectDistrictAtPoint(x: number, z: number): DistrictRegionDef | null {
  let best: DistrictRegionDef | null = null;
  for (const reg of DISTRICT_DISCOVERY_REGIONS) {
    if (Math.hypot(x - reg.centerX, z - reg.centerZ) <= reg.radius) {
      if (!best || reg.priority > best.priority) {
        best = reg;
      }
    }
  }
  return best;
}

// -----------------------------------------------------------------------------
// Interactive Landmarks & Contextual Prompts
// -----------------------------------------------------------------------------
export const PARK_INTERACTIVE_LANDMARKS: InteractiveLandmarkDef[] = [
  {
    id: 'lm-info-main',
    zoneId: 'entrance',
    title: 'Park Information Board',
    promptLabel: 'View Park Map',
    description: 'Overview map of all 19 districts, walking loops, and distance guides across Apshan Thapa Magar Memorial Park.',
    x: 6.1,
    z: 43.8,
    radius: 5.0,
    kind: 'map',
  },
  {
    id: 'lm-visitor-center',
    zoneId: 'facilities',
    title: 'Visitor Information Pavilion',
    promptLabel: 'View Park Map',
    description: 'Maps, accessible restrooms, drinking water, bicycle racks, and emergency contact information.',
    x: -48,
    z: 86,
    radius: 10.5,
    kind: 'facility',
  },
  {
    id: 'lm-botanical-fountain',
    zoneId: 'botanical',
    title: 'Botanical Courtyard Fountain',
    promptLabel: 'Explore This Garden',
    description: 'Curved rose parterres, seasonal perennial borders, cedar pergolas, and shaded stone seating.',
    x: 96,
    z: 30,
    radius: 10.0,
    kind: 'water',
  },
  {
    id: 'lm-lake-deck',
    zoneId: 'lake',
    title: 'South Lakeside Viewing Deck',
    promptLabel: 'View the Lake',
    description: 'Timber promenade overlooking the calm reflective waters, shoreline reeds, and gentle fountain.',
    x: -78,
    z: -68,
    radius: 8.5,
    kind: 'viewpoint',
  },
  {
    id: 'lm-hilltop-pavilion',
    zoneId: 'hilltop',
    title: 'Hilltop Observation Pavilion',
    promptLabel: 'View Panorama',
    description: 'Elevated 16.5 m timber pavilion overlooking the lake, botanical gardens, central memorial, and wooded horizon.',
    x: -116,
    z: 116,
    radius: 10.0,
    kind: 'viewpoint',
  },
  {
    id: 'lm-pavilion-main',
    zoneId: 'pavilion',
    title: 'Community Gathering Pavilion',
    promptLabel: 'Sit and Rest',
    description: 'Large covered timber shelter with picnic seating, drinking water, and an open-air stone amphitheatre nearby.',
    x: 24,
    z: 118,
    radius: 11.0,
    kind: 'shelter',
  },
  {
    id: 'lm-sculpture-court',
    zoneId: 'sculpture',
    title: 'Stone Sculpture Courtyard',
    promptLabel: 'View Information',
    description: 'Contemplative abstract carved stone forms arranged in a secular garden setting for quiet reflection.',
    x: 18,
    z: -126,
    radius: 9.5,
    kind: 'sculpture',
  },
  {
    id: 'lm-lakeside-gazebo',
    zoneId: 'lakeside_sanctuary',
    title: 'Quiet Lakeside Gazebo',
    promptLabel: 'Sit and Rest',
    description: 'Secluded hexagonal shelter beside the water’s edge beneath overhanging trees.',
    x: -124,
    z: -102,
    radius: 8.5,
    kind: 'shelter',
  },
  {
    id: 'lm-meadow-deck',
    zoneId: 'meadow',
    title: 'Pollinator Meadow Deck',
    promptLabel: 'Explore This Garden',
    description: 'Raised timber overlook framed by wildflower drifts, ornamental grasses, and sunlit meadow views.',
    x: 108,
    z: 112,
    radius: 8.5,
    kind: 'viewpoint',
  },
  {
    id: 'lm-arboretum-board',
    zoneId: 'arboretum',
    title: 'Arboretum Collection Guide',
    promptLabel: 'View Information',
    description: 'Five distinct specimen groves featuring Oak, Birch, Maple, Cedar, and Cypress trees.',
    x: 92,
    z: -80,
    radius: 7.5,
    kind: 'info',
  },
  {
    id: 'lm-orchard-sign',
    zoneId: 'orchard',
    title: 'Orchard & Sensory Garden',
    promptLabel: 'Explore This Garden',
    description: 'Flowering fruit tree rows paired with aromatic herbs, textured foliage, and quiet benches.',
    x: 140,
    z: -14,
    radius: 8.0,
    kind: 'info',
  },
  {
    id: 'lm-birdwatch',
    zoneId: 'woodland_reserve',
    title: 'Woodland Birdwatching Shelter',
    promptLabel: 'Sit and Rest',
    description: 'Timber forest blind tucked beside a quiet woodland clearing surrounded by ferns and mature canopy.',
    x: -128,
    z: -18,
    radius: 8.0,
    kind: 'shelter',
  },
];

// -----------------------------------------------------------------------------
// Directional Wayfinding Signposts at Major Intersections
// -----------------------------------------------------------------------------
export const PARK_SIGNPOSTS: SignpostDef[] = [
  {
    id: 'sign-entrance-fork',
    x: -4.2,
    z: 56,
    rotationY: 0,
    arms: [
      { label: 'Central Memorial', distanceM: 70, angleOffset: 0 },
      { label: 'Visitor Facilities', distanceM: 54, angleOffset: -2.1 },
      { label: 'Botanical Garden', distanceM: 104, angleOffset: 1.35 },
    ],
  },
  {
    id: 'sign-south-hub',
    x: 5.5,
    z: 68,
    rotationY: 0,
    arms: [
      { label: 'Pavilion & Amphitheatre', distanceM: 54, angleOffset: Math.PI - 0.35 },
      { label: 'Pollinator Meadow', distanceM: 112, angleOffset: Math.PI * 0.65 },
      { label: 'Hilltop Viewpoint', distanceM: 132, angleOffset: -Math.PI * 0.68 },
    ],
  },
  {
    id: 'sign-north-junction',
    x: 8.2,
    z: -56,
    rotationY: 0,
    arms: [
      { label: 'The Lake & Water Garden', distanceM: 98, angleOffset: -1.1 },
      { label: 'Sculpture Walk', distanceM: 72, angleOffset: 0.25 },
      { label: 'Arboretum', distanceM: 108, angleOffset: 1.15 },
    ],
  },
  {
    id: 'sign-east-cross',
    x: 56,
    z: 10,
    rotationY: 0,
    arms: [
      { label: 'Botanical Garden', distanceM: 44, angleOffset: 1.2 },
      { label: 'Orchard & Sensory', distanceM: 94, angleOffset: 0.72 },
      { label: 'Creek & Bridges', distanceM: 50, angleOffset: 0.25 },
    ],
  },
  {
    id: 'sign-west-trailhead',
    x: -56,
    z: 24,
    rotationY: 0,
    arms: [
      { label: 'Woodland Reserve', distanceM: 74, angleOffset: -1.15 },
      { label: 'Hilltop Viewpoint', distanceM: 108, angleOffset: -2.45 },
      { label: 'The Lake', distanceM: 125, angleOffset: -0.25 },
    ],
  },
];

// -----------------------------------------------------------------------------
// Deterministic Expanded Park Trees (Oak, Birch, Maple, Cedar, Cypress, Orchard)
// Strictly outside core r=56, paths, water, beds, structures, and sightlines!
// -----------------------------------------------------------------------------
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

export function buildExpandedParkTrees(
  isOnPath: (x: number, z: number, extraMargin: number) => boolean,
): ExpandedTreePlacement[] {
  const rng = seededRng(20261228);
  const out: ExpandedTreePlacement[] = [];

  const oaks = ['#294024', '#31492B', '#273E23', '#364F2E'];
  const birches = ['#4A633E', '#576E46', '#435B37'];
  const maples = ['#3E5533', '#526036', '#6B5A32', '#7E4F33']; // subtle natural autumn-warm accent maples
  const cedars = ['#243A29', '#2A4330', '#1F3424'];
  const cypresses = ['#294132', '#2E4937', '#233A2C'];
  const orchards = ['#567042', '#647C4A', '#4D683B'];

  const tryAdd = (
    x: number,
    z: number,
    variant: ExpandedTreePlacement['variant'],
    scale: number,
    minSpace = 6.2,
    idPrefix = 'et',
  ) => {
    if (Math.hypot(x, z) < 58) return; // Never disturb original core trees/sightlines
    if (Math.abs(x) > 220 || Math.abs(z) > 220) return;
    if (isPointInLake(x, z, 5.5)) return;
    if (isPointInCreek(x, z, 5.2)) return;
    if (isOnPath(x, z, 3.0)) return;
    // Keep hero structures & courtyards open
    if (Math.hypot(x - HILLTOP_ANCHOR.x, z - HILLTOP_ANCHOR.z) < 15.5) return;
    if (Math.hypot(x - PAVILION_ANCHOR.x, z - PAVILION_ANCHOR.z) < 21) return;
    if (Math.hypot(x - BOTANICAL_ANCHOR.x, z - BOTANICAL_ANCHOR.z) < 24) return;
    if (Math.hypot(x - SCULPTURE_ANCHOR.x, z - SCULPTURE_ANCHOR.z) < 15) return;
    if (Math.hypot(x - LAKESIDE_SANCTUARY_ANCHOR.x, z - LAKESIDE_SANCTUARY_ANCHOR.z) < 11) return;
    if (Math.hypot(x - FACILITIES_ANCHOR.x, z - FACILITIES_ANCHOR.z) < 15) return;
    if (Math.hypot(x - MAINTENANCE_ANCHOR.x, z - MAINTENANCE_ANCHOR.z) < 12) return;
    if (Math.hypot(x - MEADOW_ANCHOR.x, z - MEADOW_ANCHOR.z) < 22) return;
    // Keep main entrance approach clear
    if (z > 42 && z < 96 && Math.abs(x) < 15) return;

    for (const t of out) {
      if (Math.hypot(x - t.x, z - t.z) < minSpace) return;
    }

    const pal =
      variant === 'oak'
        ? oaks
        : variant === 'birch'
          ? birches
          : variant === 'maple'
            ? maples
            : variant === 'cedar'
              ? cedars
              : variant === 'cypress'
                ? cypresses
                : orchards;

    const seq = out.length;
    out.push({
      id: `${idPrefix}-${seq}`,
      x,
      z,
      scale,
      seed: 1000 + seq * 17,
      variant,
      tint: pal[seq % pal.length],
      trunkRadius: (variant === 'birch' || variant === 'cypress' ? 0.2 : 0.28) * scale,
    });
  };

  // 1. District 10 — The Arboretum (5 distinct botanical specimen groves!)
  const groves: { cx: number; cz: number; variant: ExpandedTreePlacement['variant']; count: number }[] = [
    { cx: 88, cz: -84, variant: 'oak', count: 14 },
    { cx: 122, cz: -86, variant: 'birch', count: 16 },
    { cx: 108, cz: -120, variant: 'maple', count: 16 },
    { cx: 138, cz: -116, variant: 'cedar', count: 14 },
    { cx: 78, cz: -118, variant: 'cypress', count: 14 },
  ];
  for (const g of groves) {
    for (let i = 0; i < g.count * 2; i += 1) {
      const ang = rng() * Math.PI * 2;
      const dist = 4 + rng() * 19;
      tryAdd(g.cx + Math.cos(ang) * dist, g.cz + Math.sin(ang) * dist, g.variant, 1.15 + rng() * 0.65, 6.2, 'arb');
    }
  }

  // 2. District 17 — Orchard & Sensory Garden (orderly spaced fruit/flowering tree rows)
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      const ox = ORCHARD_ANCHOR.x - 16 + col * 8.4 + (rng() - 0.5) * 0.7;
      const oz = ORCHARD_ANCHOR.z - 14 + row * 9.0 + (rng() - 0.5) * 0.7;
      tryAdd(ox, oz, 'orchard', 0.88 + rng() * 0.24, 5.2, 'orc');
    }
  }

  // 3. District 11 — Dense Woodland Reserve (West / Northwest)
  for (let i = 0; i < 240; i += 1) {
    const x = -182 + rng() * 108;
    const z = -66 + rng() * 130;
    const r = rng();
    const v: ExpandedTreePlacement['variant'] =
      r < 0.34 ? 'oak' : r < 0.58 ? 'cedar' : r < 0.78 ? 'birch' : r < 0.92 ? 'maple' : 'cypress';
    tryAdd(x, z, v, 1.18 + rng() * 0.85, 6.8, 'wd');
  }

  // 4. Lake shore willow/birch/cypress framing
  for (let i = 0; i < 55; i += 1) {
    const ang = (i / 55) * Math.PI * 2 + rng() * 0.12;
    const scaleR = 1.24 + rng() * 0.32;
    const x = LAKE_ANCHOR.x + Math.cos(ang) * LAKE_ANCHOR.radiusX * scaleR;
    const z = LAKE_ANCHOR.z + Math.sin(ang) * LAKE_ANCHOR.radiusZ * scaleR;
    const v: ExpandedTreePlacement['variant'] = i % 3 === 0 ? 'birch' : i % 3 === 1 ? 'cypress' : 'maple';
    tryAdd(x, z, v, 1.12 + rng() * 0.55, 7.2, 'lk');
  }

  // 5. Hilltop slopes & natural outer park woodland clusters
  for (let i = 0; i < 260; i += 1) {
    const ang = rng() * Math.PI * 2;
    const rad = 74 + rng() * 130;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const r = rng();
    const v: ExpandedTreePlacement['variant'] =
      r < 0.3 ? 'oak' : r < 0.52 ? 'maple' : r < 0.72 ? 'birch' : r < 0.88 ? 'cedar' : 'cypress';
    tryAdd(x, z, v, 1.12 + rng() * 0.9, 8.0, 'pk');
  }

  return out;
}
