import type {
  CelestialConstellation,
  CelestialStar,
  ConstellationEdge,
} from './celestialSkyEngine';

export interface ApshanStar extends CelestialStar {
  letterIndex: number;
  revealOrder: number;
  isIntersection: boolean;
}

export interface ApshanEdge extends ConstellationEdge {
  letterIndex: number;
  revealOrder: number;
}

export interface ApshanAtmosphereGlow {
  x: number;
  y: number;
  radius: number;
  innerColor: string;
  outerColor: string;
}

export interface ApshanAmbientParticle {
  baseX: number;
  baseY: number;
  radius: number;
  phase: number;
  speed: number;
  driftRadius: number;
  color: string;
  alpha: number;
}

interface LetterNodeSpec {
  id: string;
  x: number;
  y: number;
  intersection?: boolean;
  warm?: boolean;
  isLastPoint?: boolean;
}

interface LetterSpec {
  letterIndex: number;
  nodes: LetterNodeSpec[];
  segments: Array<[string, string]>;
}

// Carefully proportioned celestial letter geometry in world coordinates.
// The Last Point (0, 0) sits permanently as the luminous apex star of the first "A".
const APSHAN_LETTERS: LetterSpec[] = [
  {
    letterIndex: 0, // A (apex anchored at The Last Point 0, 0)
    nodes: [
      { id: 'a1-apex', x: 0, y: 0, intersection: true, isLastPoint: true },
      { id: 'a1-ul', x: -19, y: 46 },
      { id: 'a1-ml', x: -37, y: 92, intersection: true, warm: true },
      { id: 'a1-fl', x: -66, y: 168, intersection: true },
      { id: 'a1-ur', x: 19, y: 45 },
      { id: 'a1-mr', x: 38, y: 90, intersection: true, warm: true },
      { id: 'a1-fr', x: 68, y: 166, intersection: true },
      { id: 'a1-cross', x: 1, y: 95 },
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
      { id: 'p-bot', x: 138, y: 168, intersection: true },
      { id: 'p-low', x: 137, y: 127 },
      { id: 'p-mid', x: 137, y: 86, intersection: true, warm: true },
      { id: 'p-up', x: 138, y: 44 },
      { id: 'p-top', x: 139, y: 4, intersection: true },
      { id: 'p-b1', x: 192, y: 5 },
      { id: 'p-b2', x: 229, y: 24, intersection: true, warm: true },
      { id: 'p-b3', x: 226, y: 65, intersection: true },
      { id: 'p-b4', x: 186, y: 86 },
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
      { id: 's-1', x: 391, y: 19, intersection: true },
      { id: 's-2', x: 350, y: 3, warm: true },
      { id: 's-3', x: 306, y: 22, intersection: true },
      { id: 's-4', x: 306, y: 59 },
      { id: 's-5', x: 352, y: 85, intersection: true, warm: true },
      { id: 's-6', x: 397, y: 112 },
      { id: 's-7', x: 393, y: 150, intersection: true },
      { id: 's-8', x: 347, y: 170, warm: true },
      { id: 's-9', x: 298, y: 151, intersection: true },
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
      { id: 'h-tl', x: 468, y: 4, intersection: true },
      { id: 'h-ml', x: 467, y: 86, intersection: true, warm: true },
      { id: 'h-bl', x: 469, y: 168, intersection: true },
      { id: 'h-cross', x: 521, y: 81 },
      { id: 'h-tr', x: 573, y: 2, intersection: true },
      { id: 'h-mr', x: 571, y: 86, intersection: true, warm: true },
      { id: 'h-br', x: 574, y: 168, intersection: true },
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
    letterIndex: 4, // A (distinct celestial stance)
    nodes: [
      { id: 'a2-apex', x: 699, y: -2, intersection: true, warm: true },
      { id: 'a2-ul', x: 680, y: 44 },
      { id: 'a2-ml', x: 662, y: 89, intersection: true },
      { id: 'a2-fl', x: 632, y: 168, intersection: true },
      { id: 'a2-ur', x: 717, y: 44 },
      { id: 'a2-mr', x: 735, y: 89, intersection: true },
      { id: 'a2-fr', x: 765, y: 166, intersection: true },
      { id: 'a2-cross', x: 698, y: 94, warm: true },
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
      { id: 'n-bl', x: 827, y: 168, intersection: true },
      { id: 'n-ml', x: 827, y: 86 },
      { id: 'n-tl', x: 829, y: 4, intersection: true, warm: true },
      { id: 'n-diag', x: 881, y: 86, intersection: true },
      { id: 'n-br', x: 933, y: 168, intersection: true },
      { id: 'n-mr', x: 934, y: 86 },
      { id: 'n-tr', x: 936, y: 2, intersection: true, warm: true },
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

function buildApshanData() {
  const stars: ApshanStar[] = [];
  const edges: ApshanEdge[] = [];
  const starById = new Map<string, ApshanStar>();

  let starSeq = 0;
  let edgeSeq = 0;

  for (const letter of APSHAN_LETTERS) {
    for (let i = 0; i < letter.nodes.length; i += 1) {
      const spec = letter.nodes[i];
      const isLast = Boolean(spec.isLastPoint);
      const isIntersection = Boolean(spec.intersection);
      const isWarm = Boolean(spec.warm);

      const star: ApshanStar = {
        id: isLast ? 'last-point' : `apshan-${spec.id}`,
        x: spec.x,
        y: spec.y,
        radius: isLast ? 4.8 : isIntersection ? 3.25 : 2.05,
        tier: isLast || isIntersection ? 'luminous' : 'prominent',
        scaleLayer: 'macro', // Always visible across Overview -> Close exploration
        minZoom: 0.01,
        color: isLast ? '#FFFFFF' : isWarm ? '#FFF5DC' : '#F2F6FF',
        glowColor: isLast
          ? 'rgba(240, 246, 255, 0.96)'
          : isWarm
            ? 'rgba(250, 224, 174, 0.85)'
            : 'rgba(196, 222, 255, 0.88)',
        baseAlpha: isLast ? 1 : isIntersection ? 0.96 : 0.86,
        twinklePhase: (starSeq * 0.73) % (Math.PI * 2),
        twinkleSpeed: isLast ? 0.35 : 0.42 + (starSeq % 5) * 0.08,
        hasRays: isLast || isIntersection,
        rayCount: isLast ? 4 : isIntersection && starSeq % 3 === 0 ? 4 : undefined,
        magnitudeLabel: isLast
          ? 'Origin · 0.0'
          : `Mag ${(0.4 + (starSeq % 6) * 0.15).toFixed(1)}`,
        isLastPoint: isLast,
        constellationId: APSHAN_CONSTELLATION_ID,
        letterIndex: letter.letterIndex,
        revealOrder: starSeq,
        isIntersection,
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
    scaleLayer: 'macro',
    minZoom: 0.01,
    accentColor: '#DCEBFF',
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

// Subtle blue, muted violet & champagne cosmic haze cradling APSHAN
export const APSHAN_ATMOSPHERE_GLOWS: ApshanAtmosphereGlow[] = [
  {
    x: 90,
    y: 78,
    radius: 290,
    innerColor: 'rgba(92, 138, 224, 0.14)',
    outerColor: 'rgba(12, 18, 38, 0)',
  },
  {
    x: 435,
    y: 86,
    radius: 360,
    innerColor: 'rgba(138, 112, 212, 0.12)',
    outerColor: 'rgba(12, 18, 38, 0)',
  },
  {
    x: 780,
    y: 84,
    radius: 300,
    innerColor: 'rgba(228, 198, 148, 0.10)',
    outerColor: 'rgba(12, 18, 38, 0)',
  },
];

function buildAmbientParticles(): ApshanAmbientParticle[] {
  const colors = ['#DCEBFF', '#E6DCFF', '#FBEBC2', '#EEF4FF'];
  const list: ApshanAmbientParticle[] = [];
  for (let i = 0; i < 48; i += 1) {
    // Deterministic spread cradling (-140..1020, -100..270)
    const fx = ((i * 7919) % 1000) / 1000;
    const fy = ((i * 6271) % 1000) / 1000;
    list.push({
      baseX: -140 + fx * 1160,
      baseY: -95 + fy * 360,
      radius: 0.6 + (i % 3) * 0.35,
      phase: (i * 1.13) % (Math.PI * 2),
      speed: 0.25 + (i % 4) * 0.12,
      driftRadius: 5 + (i % 5) * 2.5,
      color: colors[i % colors.length],
      alpha: 0.18 + (i % 4) * 0.08,
    });
  }
  return list;
}

export const APSHAN_AMBIENT_PARTICLES: ApshanAmbientParticle[] = buildAmbientParticles();

// Quiet sanctuary zone around APSHAN so random constellations never overlap the letters
export function isInsideApshanSanctuary(x: number, y: number): boolean {
  return x >= -240 && x <= 1120 && y >= -180 && y <= 360;
}
