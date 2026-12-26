import type {
  CelestialConstellation,
  CelestialStar,
  ConstellationEdge,
} from './celestialSkyEngine';

export type ApshanNodeRole = 'origin' | 'anchor' | 'structural' | 'subtle';

export interface ApshanStar extends CelestialStar {
  letterIndex: number;
  revealOrder: number;
  isIntersection: boolean;
  nodeRole: ApshanNodeRole;
}

export interface ApshanEdge extends ConstellationEdge {
  letterIndex: number;
  revealOrder: number;
}

interface LetterNodeSpec {
  id: string;
  x: number;
  y: number;
  role?: ApshanNodeRole;
  warm?: boolean;
  sapphire?: boolean;
}

interface LetterSpec {
  letterIndex: number;
  nodes: LetterNodeSpec[];
  segments: Array<[string, string]>;
}

// Standalone anchor star at (0, 0) where the visitor enters the sky.
// Detached from APSHAN so starting at The Last Point never focuses directly on APSHAN.
export const LAST_POINT_STAR: CelestialStar = {
  id: 'last-point',
  x: 0,
  y: 0,
  radius: 4.85,
  tier: 'luminous',
  scaleLayer: 'macro',
  minZoom: 0.015,
  color: '#EEF2FA',
  glowColor: 'rgba(232, 238, 250, 0.82)',
  baseAlpha: 1,
  twinklePhase: 0,
  twinkleSpeed: 0.34,
  hasRays: true,
  rayCount: 4,
  magnitudeLabel: 'Origin · Mag 0.0',
  isLastPoint: true,
};

// Base letter proportions (template space mapped to a compact micro-constellation away from origin)
const APSHAN_LETTERS: LetterSpec[] = [
  {
    letterIndex: 0, // A
    nodes: [
      { id: 'a1-apex', x: 0, y: 0, role: 'anchor', warm: true },
      { id: 'a1-ul', x: -19, y: 47, role: 'subtle' },
      { id: 'a1-ml', x: -38, y: 93, role: 'structural', warm: true },
      { id: 'a1-fl', x: -67, y: 169, role: 'anchor' },
      { id: 'a1-ur', x: 20, y: 45, role: 'subtle', sapphire: true },
      { id: 'a1-mr', x: 39, y: 91, role: 'structural', warm: true },
      { id: 'a1-fr', x: 69, y: 167, role: 'anchor' },
      { id: 'a1-cross', x: 2, y: 96, role: 'subtle' },
    ],
    segments: [
      ['a1-apex', 'a1-ul'],
      ['a1-ul', 'a1-ml'],
      ['a1-ml', 'a1-fl'],
      ['a1-apex', 'a1-ur'],
      ['a1-ur', 'a1-mr'],
      ['a1-mr', 'a1-fr'],
      ['a1-ml', 'a1-cross'],
      ['a1-cross', 'a1-mr'],
    ],
  },
  {
    letterIndex: 1, // P
    nodes: [
      { id: 'p-bot', x: 142, y: 168, role: 'structural' },
      { id: 'p-low', x: 140, y: 127, role: 'subtle' },
      { id: 'p-mid', x: 141, y: 86, role: 'anchor', warm: true },
      { id: 'p-up', x: 142, y: 44, role: 'subtle' },
      { id: 'p-top', x: 143, y: 4, role: 'anchor', sapphire: true },
      { id: 'p-b1', x: 196, y: 5, role: 'subtle' },
      { id: 'p-b2', x: 233, y: 24, role: 'anchor', warm: true },
      { id: 'p-b3', x: 230, y: 65, role: 'structural' },
      { id: 'p-b4', x: 190, y: 86, role: 'subtle' },
    ],
    segments: [
      ['p-bot', 'p-low'],
      ['p-low', 'p-mid'],
      ['p-mid', 'p-up'],
      ['p-up', 'p-top'],
      ['p-top', 'p-b1'],
      ['p-b1', 'p-b2'],
      ['p-b2', 'p-b3'],
      ['p-b3', 'p-b4'],
      ['p-b4', 'p-mid'],
    ],
  },
  {
    letterIndex: 2, // S
    nodes: [
      { id: 's-1', x: 396, y: 19, role: 'anchor', sapphire: true },
      { id: 's-2', x: 355, y: 3, role: 'subtle', warm: true },
      { id: 's-3', x: 311, y: 22, role: 'structural' },
      { id: 's-4', x: 311, y: 59, role: 'subtle' },
      { id: 's-5', x: 357, y: 85, role: 'anchor', warm: true },
      { id: 's-6', x: 402, y: 112, role: 'subtle' },
      { id: 's-7', x: 398, y: 150, role: 'structural' },
      { id: 's-8', x: 352, y: 170, role: 'subtle', warm: true },
      { id: 's-9', x: 303, y: 151, role: 'anchor' },
    ],
    segments: [
      ['s-1', 's-2'],
      ['s-2', 's-3'],
      ['s-3', 's-4'],
      ['s-4', 's-5'],
      ['s-5', 's-6'],
      ['s-6', 's-7'],
      ['s-7', 's-8'],
      ['s-8', 's-9'],
    ],
  },
  {
    letterIndex: 3, // H
    nodes: [
      { id: 'h-tl', x: 474, y: 4, role: 'anchor' },
      { id: 'h-ml', x: 473, y: 86, role: 'structural', warm: true },
      { id: 'h-bl', x: 475, y: 168, role: 'structural' },
      { id: 'h-cross', x: 527, y: 81, role: 'subtle' },
      { id: 'h-tr', x: 579, y: 2, role: 'structural', sapphire: true },
      { id: 'h-mr', x: 577, y: 86, role: 'structural', warm: true },
      { id: 'h-br', x: 580, y: 168, role: 'anchor' },
    ],
    segments: [
      ['h-tl', 'h-ml'],
      ['h-ml', 'h-bl'],
      ['h-tr', 'h-mr'],
      ['h-mr', 'h-br'],
      ['h-ml', 'h-cross'],
      ['h-cross', 'h-mr'],
    ],
  },
  {
    letterIndex: 4, // A
    nodes: [
      { id: 'a2-apex', x: 707, y: -2, role: 'anchor', warm: true },
      { id: 'a2-ul', x: 688, y: 44, role: 'subtle' },
      { id: 'a2-ml', x: 670, y: 89, role: 'structural' },
      { id: 'a2-fl', x: 640, y: 168, role: 'structural', sapphire: true },
      { id: 'a2-ur', x: 725, y: 44, role: 'subtle' },
      { id: 'a2-mr', x: 743, y: 89, role: 'structural' },
      { id: 'a2-fr', x: 773, y: 166, role: 'anchor' },
      { id: 'a2-cross', x: 706, y: 94, role: 'subtle', warm: true },
    ],
    segments: [
      ['a2-apex', 'a2-ul'],
      ['a2-ul', 'a2-ml'],
      ['a2-ml', 'a2-fl'],
      ['a2-apex', 'a2-ur'],
      ['a2-ur', 'a2-mr'],
      ['a2-mr', 'a2-fr'],
      ['a2-ml', 'a2-cross'],
      ['a2-cross', 'a2-mr'],
    ],
  },
  {
    letterIndex: 5, // N
    nodes: [
      { id: 'n-bl', x: 836, y: 168, role: 'structural' },
      { id: 'n-ml', x: 836, y: 86, role: 'subtle' },
      { id: 'n-tl', x: 838, y: 4, role: 'anchor', warm: true },
      { id: 'n-diag', x: 890, y: 86, role: 'structural' },
      { id: 'n-br', x: 942, y: 168, role: 'anchor', sapphire: true },
      { id: 'n-mr', x: 943, y: 86, role: 'subtle' },
      { id: 'n-tr', x: 945, y: 2, role: 'anchor', warm: true },
    ],
    segments: [
      ['n-bl', 'n-ml'],
      ['n-ml', 'n-tl'],
      ['n-tl', 'n-diag'],
      ['n-diag', 'n-br'],
      ['n-br', 'n-mr'],
      ['n-mr', 'n-tr'],
    ],
  },
];

export const APSHAN_CONSTELLATION_ID = 'apshan-dedicated-constellation';

// Micro-celestial scale & off-origin placement:
// Placed away from The Last Point (0, 0) in the surrounding sky so entry never focuses on it.
// Fits cleanly on both desktop and mobile viewports when zoomed deeply into Level 2 / Level 1.
const TEMPLATE_MIN_X = -67;
const TEMPLATE_CENTER_X = 439;
const TEMPLATE_CENTER_Y = 84;
const TEMPLATE_SPAN_X = 1012;
const WORLD_SCALE_X = 0.08;
const WORLD_SCALE_Y = 0.105;
const APSHAN_SECTOR_CENTER_X = 520;
const APSHAN_SECTOR_CENTER_Y = -310;

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getArcBaselineY(templateX: number): number {
  const t = Math.max(0, Math.min(1, (templateX - TEMPLATE_MIN_X) / TEMPLATE_SPAN_X));
  return -Math.sin(t * Math.PI) * 5.2 - t * 3.8 + 1.9;
}

function getArcSlopeAngle(templateX: number): number {
  const dx = 28;
  const dy = getArcBaselineY(templateX + dx) - getArcBaselineY(templateX - dx);
  return Math.atan2(dy, dx * 2 * WORLD_SCALE_X) * 0.36;
}

function projectToCelestialArc(spec: LetterNodeSpec, letterPivotX: number): { x: number; y: number } {
  const relToCenterX = (spec.x - TEMPLATE_CENTER_X) * WORLD_SCALE_X;
  const relToCenterY = (spec.y - TEMPLATE_CENTER_Y) * WORLD_SCALE_Y;
  const pivotRelX = (letterPivotX - TEMPLATE_CENTER_X) * WORLD_SCALE_X;

  const tilt = getArcSlopeAngle(letterPivotX);
  const dx = relToCenterX - pivotRelX;
  const dy = relToCenterY;
  const rotX = dx * Math.cos(tilt) - dy * Math.sin(tilt);
  const rotY = dx * Math.sin(tilt) + dy * Math.cos(tilt);

  const worldX = APSHAN_SECTOR_CENTER_X + pivotRelX + rotX;
  const worldY = APSHAN_SECTOR_CENTER_Y + rotY + getArcBaselineY(letterPivotX);

  // Subtle deterministic stellar scatter at micro scale so strokes remain organic & legible
  const seed = hashString(spec.id);
  const jitterMag = spec.role === 'anchor' ? 0.22 : spec.role === 'structural' ? 0.34 : 0.44;
  const jx = (((seed & 0xff) / 255) - 0.5) * jitterMag;
  const jy = ((((seed >> 8) & 0xff) / 255) - 0.5) * jitterMag;

  return {
    x: worldX + jx,
    y: worldY + jy,
  };
}

function buildApshanData() {
  const stars: ApshanStar[] = [];
  const edges: ApshanEdge[] = [];
  const starById = new Map<string, ApshanStar>();

  let starSeq = 0;
  let edgeSeq = 0;

  for (const letter of APSHAN_LETTERS) {
    let sumX = 0;
    for (const node of letter.nodes) sumX += node.x;
    const letterPivotX = sumX / Math.max(1, letter.nodes.length);

    for (let i = 0; i < letter.nodes.length; i += 1) {
      const spec = letter.nodes[i];
      const role: ApshanNodeRole = spec.role ?? 'structural';
      const isAnchor = role === 'anchor';
      const isWarm = Boolean(spec.warm);
      const isSapphire = Boolean(spec.sapphire);

      const pos = projectToCelestialArc(spec, letterPivotX);
      const seed = hashString(spec.id);
      const unitRand = (seed % 1000) / 1000;

      // Micro-scale magnitude & sizing indistinguishable from neighboring field stars
      const radius =
        role === 'anchor'
          ? 1.38 + unitRand * 0.32
          : role === 'structural'
            ? 1.05 + unitRand * 0.28
            : 0.72 + unitRand * 0.24;

      const tier: CelestialStar['tier'] = role === 'anchor' ? 'prominent' : 'micro';

      const color = isWarm
        ? '#FBEBC2'
        : isSapphire
          ? '#B7D5FF'
          : unitRand > 0.55
            ? '#DCEBFF'
            : '#EEF2FA';

      const glowColor = isWarm
        ? 'rgba(251, 226, 162, 0.68)'
        : isSapphire
          ? 'rgba(130, 178, 255, 0.72)'
          : 'rgba(186, 218, 255, 0.76)';

      const baseAlpha =
        role === 'anchor'
          ? 0.86 + unitRand * 0.1
          : role === 'structural'
            ? 0.76 + unitRand * 0.12
            : 0.56 + unitRand * 0.18;

      const mag =
        role === 'anchor'
          ? 2.4 + unitRand * 0.7
          : role === 'structural'
            ? 3.2 + unitRand * 0.9
            : 4.2 + unitRand * 1.1;

      const star: ApshanStar = {
        id: `apshan-${spec.id}`,
        x: pos.x,
        y: pos.y,
        radius,
        tier,
        scaleLayer: 'micro',
        minZoom: role === 'anchor' ? 1.35 : role === 'structural' ? 1.65 : 2.15,
        color,
        glowColor,
        baseAlpha,
        twinklePhase: (starSeq * 0.73) % (Math.PI * 2),
        twinkleSpeed: 0.32 + (starSeq % 6) * 0.09,
        hasRays: false,
        magnitudeLabel: `Mag ${mag.toFixed(1)}`,
        isLastPoint: false,
        constellationId: APSHAN_CONSTELLATION_ID,
        letterIndex: letter.letterIndex,
        revealOrder: starSeq,
        isIntersection: isAnchor,
        nodeRole: role,
      };
      stars.push(star);
      starById.set(spec.id, star);
      starSeq += 1;
    }

    for (const [fromRaw, toRaw] of letter.segments) {
      const from = starById.get(fromRaw);
      const to = starById.get(toRaw);
      if (!from || !to) continue;
      edges.push({
        fromId: from.id,
        toId: to.id,
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        orderIndex: edgeSeq,
        letterIndex: letter.letterIndex,
        revealOrder: edgeSeq,
      });
      edgeSeq += 1;
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of stars) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
  }

  const constellation: CelestialConstellation = {
    id: APSHAN_CONSTELLATION_ID,
    style: 'branching',
    scaleLayer: 'micro',
    minZoom: 1.55,
    accentColor: '#CFE3FF',
    starIds: stars.map((s) => s.id),
    edges,
    centerX: (minX + maxX) * 0.5,
    centerY: (minY + maxY) * 0.5,
    bounds: { minX, maxX, minY, maxY },
  };

  return { stars, edges, constellation };
}

const BUILT = buildApshanData();

export const APSHAN_STARS: ApshanStar[] = BUILT.stars;
export const APSHAN_EDGES: ApshanEdge[] = BUILT.edges;
export const APSHAN_CONSTELLATION: CelestialConstellation = BUILT.constellation;

// Tight star-to-star overlap guard at micro scale so surrounding stars fill the sky naturally
// without landing directly on top of APSHAN nodes.
export function isNearApshanStar(x: number, y: number, minDistance = 5.5): boolean {
  const minDistSq = minDistance * minDistance;
  const b = APSHAN_CONSTELLATION.bounds;
  if (
    x < b.minX - minDistance ||
    x > b.maxX + minDistance ||
    y < b.minY - minDistance ||
    y > b.maxY + minDistance
  ) {
    return false;
  }
  for (const s of APSHAN_STARS) {
    const dx = s.x - x;
    const dy = s.y - y;
    if (dx * dx + dy * dy < minDistSq) {
      return true;
    }
  }
  return false;
}
