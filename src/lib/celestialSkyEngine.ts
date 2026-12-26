import {
  APSHAN_CONSTELLATION,
  APSHAN_CONSTELLATION_ID,
  APSHAN_STARS,
  LAST_POINT_STAR,
  isNearApshanStar,
} from './apshanConstellation';

export type StarTier = 'distant' | 'medium' | 'prominent' | 'luminous' | 'micro';

export type ConstellationStyle = 'linear' | 'geometric' | 'branching' | 'cluster';

export type DetailLevelNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface DetailLevelInfo {
  level: DetailLevelNumber;
  label: string;
}

export const DEEP_TRACE_ENTER_ZOOM = 3.75; // Enters at Level 2 · Close Binary Field
export const DEEP_TRACE_EXIT_ZOOM = 3.35;

export function isDeepApshanTraceActive(zoom: number, wasActive: boolean): boolean {
  return wasActive ? zoom >= DEEP_TRACE_EXIT_ZOOM : zoom >= DEEP_TRACE_ENTER_ZOOM;
}

export interface CelestialStar {
  id: string;
  x: number;
  y: number;
  radius: number;
  tier: StarTier;
  scaleLayer: 'macro' | 'standard' | 'micro';
  minZoom: number;
  color: string;
  glowColor: string;
  baseAlpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  hasRays: boolean;
  rayCount?: 4 | 6;
  magnitudeLabel: string;
  isLastPoint?: boolean;
  constellationId?: string;
}

export interface ConstellationEdge {
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  orderIndex: number;
}

export interface CelestialConstellation {
  id: string;
  style: ConstellationStyle;
  scaleLayer: 'macro' | 'standard' | 'micro';
  minZoom: number;
  maxZoomFade?: number;
  accentColor: string;
  starIds: string[];
  edges: ConstellationEdge[];
  centerX: number;
  centerY: number;
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  };
}

export interface NebulaCloud {
  id: string;
  x: number;
  y: number;
  radius: number;
  colorInner: string;
  colorOuter: string;
  alpha: number;
}

export interface SkyChunk {
  key: string;
  layer: 'macro' | 'standard' | 'micro';
  cx: number;
  cy: number;
  stars: CelestialStar[];
  interactiveStars: CelestialStar[];
  constellations: CelestialConstellation[];
  nebulae: NebulaCloud[];
}

export const MACRO_CHUNK_SIZE = 2880; // Level 1 Vast Overview & Grand Formations
export const CHUNK_SIZE = 720;        // Level 2-3 Constellation & Medium Starfield
export const MICRO_CHUNK_SIZE = 320;  // Level 4-5 Deep Exploration & Local Sub-clusters

const STAR_PALETTE = [
  { color: '#EEF2FA', glow: 'rgba(232, 238, 250, 0.78)' }, // Crisp silver-white
  { color: '#DCEBFF', glow: 'rgba(186, 218, 255, 0.78)' }, // Cool blue-white
  { color: '#B7D5FF', glow: 'rgba(130, 178, 255, 0.74)' }, // Soft sapphire
  { color: '#E3DCFF', glow: 'rgba(196, 181, 253, 0.70)' }, // Muted violet-white
  { color: '#FBEBC2', glow: 'rgba(251, 226, 162, 0.68)' }, // Faint warm pale gold
] as const;

const NEBULA_PALETTE = [
  { inner: 'rgba(34, 48, 92, 0.24)', outer: 'rgba(12, 18, 38, 0)' },
  { inner: 'rgba(48, 33, 82, 0.20)', outer: 'rgba(14, 14, 34, 0)' },
  { inner: 'rgba(24, 52, 78, 0.20)', outer: 'rgba(9, 19, 34, 0)' },
  { inner: 'rgba(66, 52, 38, 0.14)', outer: 'rgba(16, 16, 28, 0)' },
] as const;

function hashCoords(cx: number, cy: number, salt = 0): number {
  let h = 2166136261 ^ salt;
  h = Math.imul(h ^ (cx | 0), 16777619);
  h = Math.imul(h ^ (cy | 0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177);
  h ^= h >>> 16;
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickPalette(rand: () => number, favorGold = false) {
  const r = rand();
  if (favorGold && r < 0.34) return STAR_PALETTE[4];
  if (r < 0.36) return STAR_PALETTE[0];
  if (r < 0.64) return STAR_PALETTE[1];
  if (r < 0.80) return STAR_PALETTE[2];
  if (r < 0.91) return STAR_PALETTE[3];
  return STAR_PALETTE[4];
}

export function getDetailLevelInfo(zoom: number): DetailLevelInfo {
  if (zoom >= 6.0) return { level: 1, label: 'Sub-Cluster Core' };
  if (zoom >= 3.75) return { level: 2, label: 'Close Binary Field' };
  if (zoom >= 2.35) return { level: 3, label: 'Deep Exploration' };
  if (zoom >= 1.48) return { level: 4, label: 'Stellar Neighborhood' };
  if (zoom >= 0.94) return { level: 5, label: 'Detailed Constellation' };
  if (zoom >= 0.6) return { level: 6, label: 'Regional Starfield' };
  if (zoom >= 0.39) return { level: 7, label: 'Intermediate Sky' };
  if (zoom >= 0.25) return { level: 8, label: 'Constellation Horizon' };
  if (zoom >= 0.165) return { level: 9, label: 'Wide Sector View' };
  if (zoom >= 0.115) return { level: 10, label: 'Deep Galactic Reach' };
  if (zoom > 0.082) return { level: 11, label: 'Grand Sky Span' };
  return { level: 12, label: 'Full Celestial Horizon' };
}

function formatSectorCoord(cx: number, cy: number): string {
  const sx =
    cx >= 0
      ? `+${String(cx).padStart(2, '0')}`
      : `-${String(Math.abs(cx)).padStart(2, '0')}`;
  const sy =
    cy >= 0
      ? `+${String(cy).padStart(2, '0')}`
      : `-${String(Math.abs(cy)).padStart(2, '0')}`;
  return `Sector ${sx} · ${sy}`;
}

export function formatWorldSector(worldX: number, worldY: number): string {
  const cx = Math.floor(worldX / CHUNK_SIZE);
  const cy = Math.floor(worldY / CHUNK_SIZE);
  return formatSectorCoord(cx, cy);
}

export function formatStarDescriptor(
  star: CelestialStar,
  revealApshanIdentity = false,
): string {
  if (star.isLastPoint) {
    return 'The Last Point · Anchor Star';
  }
  if (star.constellationId === APSHAN_CONSTELLATION_ID && revealApshanIdentity) {
    return `The Apshan Constellation · ${star.magnitudeLabel}`;
  }
  return `${formatWorldSector(star.x, star.y)} · ${star.magnitudeLabel}`;
}

function computeConstellationBounds(stars: CelestialStar[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumX = 0;
  let sumY = 0;
  for (const s of stars) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
    sumX += s.x;
    sumY += s.y;
  }
  const count = Math.max(1, stars.length);
  return {
    centerX: sumX / count,
    centerY: sumY / count,
    bounds: {
      minX: Number.isFinite(minX) ? minX : 0,
      maxX: Number.isFinite(maxX) ? maxX : 0,
      minY: Number.isFinite(minY) ? minY : 0,
      maxY: Number.isFinite(maxY) ? maxY : 0,
    },
  };
}

function buildConstellationTopology(
  id: string,
  style: ConstellationStyle,
  scaleLayer: 'macro' | 'standard' | 'micro',
  minZoom: number,
  originX: number,
  originY: number,
  span: number,
  rand: () => number,
  seededStartStar?: CelestialStar,
): { stars: CelestialStar[]; constellation: CelestialConstellation } {
  const count =
    style === 'linear'
      ? 4 + Math.floor(rand() * 3)
      : style === 'geometric'
        ? 4 + Math.floor(rand() * 3)
        : style === 'branching'
          ? 6 + Math.floor(rand() * 3)
          : 5 + Math.floor(rand() * 3);

  const stars: CelestialStar[] = [];
  const edges: ConstellationEdge[] = [];
  const accentPal = pickPalette(rand, rand() < 0.25);

  const createNode = (
    nx: number,
    ny: number,
    idx: number,
    forceLuminous = false,
  ): CelestialStar => {
    const pal = pickPalette(rand, forceLuminous);
    const isLuminous =
      forceLuminous || (scaleLayer === 'macro' ? idx === 0 || idx === 2 : idx === 0 && rand() < 0.42);
    const tier: StarTier =
      scaleLayer === 'micro'
        ? isLuminous
          ? 'prominent'
          : 'micro'
        : isLuminous
          ? 'luminous'
          : 'prominent';
    const baseRadius =
      scaleLayer === 'macro'
        ? isLuminous
          ? 4.4 + rand() * 1.4
          : 3.1 + rand() * 1.2
        : scaleLayer === 'micro'
          ? isLuminous
            ? 1.55 + rand() * 0.55
            : 1.0 + rand() * 0.55
          : isLuminous
            ? 3.1 + rand() * 1.1
            : 2.0 + rand() * 1.05;

    return {
      id: `${id}-s-${idx}`,
      x: nx,
      y: ny,
      radius: baseRadius,
      tier,
      scaleLayer,
      minZoom: scaleLayer === 'macro' ? 0.02 : scaleLayer === 'micro' ? Math.max(1.25, minZoom * 0.72) : Math.max(0.14, minZoom * 0.6),
      color: pal.color,
      glowColor: pal.glow,
      baseAlpha: isLuminous ? 0.96 : scaleLayer === 'micro' ? 0.72 + rand() * 0.18 : 0.82 + rand() * 0.14,
      twinklePhase: rand() * Math.PI * 2,
      twinkleSpeed: 0.32 + rand() * 0.62,
      hasRays: isLuminous && scaleLayer !== 'micro',
      rayCount: isLuminous && scaleLayer === 'macro' ? 6 : 4,
      magnitudeLabel:
        scaleLayer === 'macro'
          ? `Mag ${(0.2 + rand() * 0.9).toFixed(1)}`
          : scaleLayer === 'micro'
            ? `Mag ${(3.2 + rand() * 1.6).toFixed(1)}`
            : `Mag ${(0.9 + rand() * 1.7).toFixed(1)}`,
      constellationId: id,
    };
  };

  if (seededStartStar) {
    stars.push({ ...seededStartStar, constellationId: id });
  }

  const startAngle = rand() * Math.PI * 2;

  if (style === 'linear') {
    let curX = seededStartStar ? seededStartStar.x : originX;
    let curY = seededStartStar ? seededStartStar.y : originY;
    let angle = startAngle;
    const startIdx = seededStartStar ? 1 : 0;
    for (let i = startIdx; i < count; i += 1) {
      if (i > 0) {
        const step = (span / count) * (0.72 + rand() * 0.65);
        angle += (rand() - 0.5) * 0.92;
        curX += Math.cos(angle) * step;
        curY += Math.sin(angle) * step;
      }
      stars.push(createNode(curX, curY, i, i === count - 1 && rand() < 0.35));
    }
    for (let i = 0; i < stars.length - 1; i += 1) {
      edges.push({
        fromId: stars[i].id,
        toId: stars[i + 1].id,
        x1: stars[i].x,
        y1: stars[i].y,
        x2: stars[i + 1].x,
        y2: stars[i + 1].y,
        orderIndex: i,
      });
    }
  } else if (style === 'geometric') {
    const startIdx = seededStartStar ? 1 : 0;
    const polygonSides = count;
    const rx = span * (0.36 + rand() * 0.22);
    const ry = span * (0.28 + rand() * 0.24);
    for (let i = startIdx; i < polygonSides; i += 1) {
      const theta =
        startAngle + (i / polygonSides) * Math.PI * 2 + (rand() - 0.5) * 0.34;
      const radialScale = 0.72 + rand() * 0.45;
      const px = originX + Math.cos(theta) * rx * radialScale;
      const py = originY + Math.sin(theta) * ry * radialScale;
      stars.push(createNode(px, py, i, i === 0 && rand() < 0.4));
    }
    for (let i = 0; i < stars.length; i += 1) {
      const next = stars[(i + 1) % stars.length];
      edges.push({
        fromId: stars[i].id,
        toId: next.id,
        x1: stars[i].x,
        y1: stars[i].y,
        x2: next.x,
        y2: next.y,
        orderIndex: i,
      });
    }
    if (stars.length >= 5 && rand() < 0.55) {
      const a = stars[0];
      const b = stars[2];
      edges.push({
        fromId: a.id,
        toId: b.id,
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        orderIndex: stars.length,
      });
    }
  } else if (style === 'branching') {
    const spineCount = Math.max(3, Math.floor(count * 0.65));
    let curX = seededStartStar ? seededStartStar.x : originX;
    let curY = seededStartStar ? seededStartStar.y : originY;
    let angle = startAngle;
    const startIdx = seededStartStar ? 1 : 0;

    for (let i = startIdx; i < spineCount; i += 1) {
      if (i > 0) {
        const step = (span / spineCount) * (0.68 + rand() * 0.5);
        angle += (rand() - 0.5) * 0.68;
        curX += Math.cos(angle) * step;
        curY += Math.sin(angle) * step;
      }
      stars.push(createNode(curX, curY, i, i === 1 && rand() < 0.45));
    }
    for (let i = 0; i < spineCount - 1; i += 1) {
      edges.push({
        fromId: stars[i].id,
        toId: stars[i + 1].id,
        x1: stars[i].x,
        y1: stars[i].y,
        x2: stars[i + 1].x,
        y2: stars[i + 1].y,
        orderIndex: i,
      });
    }

    let edgeOrder = spineCount - 1;
    let branchAnchor = stars[Math.min(1, stars.length - 1)];
    let branchAngle = angle + (rand() < 0.5 ? 0.85 : -0.85);
    for (let i = spineCount; i < count; i += 1) {
      const step = span * 0.25 * (0.7 + rand() * 0.5);
      branchAngle += (rand() - 0.5) * 0.45;
      const bx = branchAnchor.x + Math.cos(branchAngle) * step;
      const by = branchAnchor.y + Math.sin(branchAngle) * step;
      const bStar = createNode(bx, by, i, false);
      stars.push(bStar);
      edges.push({
        fromId: branchAnchor.id,
        toId: bStar.id,
        x1: branchAnchor.x,
        y1: branchAnchor.y,
        x2: bStar.x,
        y2: bStar.y,
        orderIndex: edgeOrder++,
      });
      branchAnchor = bStar;
    }
  } else {
    const startIdx = seededStartStar ? 1 : 0;
    const hub = seededStartStar ? stars[0] : createNode(originX, originY, 0, true);
    if (!seededStartStar) stars.push(hub);

    for (let i = startIdx === 0 ? 1 : startIdx; i < count; i += 1) {
      const theta =
        startAngle +
        ((i - 1) / Math.max(1, count - 1)) * Math.PI * 2 +
        (rand() - 0.5) * 0.55;
      const dist = span * (0.22 + rand() * 0.28);
      const sx = originX + Math.cos(theta) * dist;
      const sy = originY + Math.sin(theta) * dist;
      const node = createNode(sx, sy, i, false);
      stars.push(node);
      edges.push({
        fromId: hub.id,
        toId: node.id,
        x1: hub.x,
        y1: hub.y,
        x2: node.x,
        y2: node.y,
        orderIndex: i - 1,
      });
    }
    if (stars.length >= 4) {
      edges.push({
        fromId: stars[1].id,
        toId: stars[2].id,
        x1: stars[1].x,
        y1: stars[1].y,
        x2: stars[2].x,
        y2: stars[2].y,
        orderIndex: stars.length,
      });
    }
  }

  const { centerX, centerY, bounds } = computeConstellationBounds(stars);
  return {
    stars,
    constellation: {
      id,
      style,
      scaleLayer,
      minZoom,
      accentColor: accentPal.color,
      starIds: stars.map((s) => s.id),
      edges,
      centerX,
      centerY,
      bounds,
    },
  };
}

class HierarchicalSkyCache {
  private macroCache = new Map<string, SkyChunk>();
  private standardCache = new Map<string, SkyChunk>();
  private microCache = new Map<string, SkyChunk>();

  private touch<T>(map: Map<string, T>, key: string, max: number, factory: () => T): T {
    const hit = map.get(key);
    if (hit) {
      map.delete(key);
      map.set(key, hit);
      return hit;
    }
    const created = factory();
    map.set(key, created);
    if (map.size > max) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
    return created;
  }

  getMacroChunk(cx: number, cy: number): SkyChunk {
    return this.touch(this.macroCache, `M:${cx}:${cy}`, 360, () =>
      generateMacroChunk(cx, cy),
    );
  }

  getStandardChunk(cx: number, cy: number): SkyChunk {
    return this.touch(this.standardCache, `S:${cx}:${cy}`, 260, () =>
      generateStandardChunk(cx, cy),
    );
  }

  getMicroChunk(cx: number, cy: number): SkyChunk {
    return this.touch(this.microCache, `u:${cx}:${cy}`, 260, () =>
      generateMicroChunk(cx, cy),
    );
  }

  getStandardBridgeAnchor(cx: number, cy: number): CelestialStar {
    const seed = hashCoords(cx, cy, 9011);
    const rand = mulberry32(seed);
    const x = cx * CHUNK_SIZE + (0.58 + rand() * 0.28) * CHUNK_SIZE;
    const y = cy * CHUNK_SIZE + (0.22 + rand() * 0.56) * CHUNK_SIZE;
    const pal = pickPalette(rand);
    return {
      id: `bridge-${cx}-${cy}`,
      x,
      y,
      radius: 2.5 + rand() * 0.8,
      tier: 'prominent',
      scaleLayer: 'standard',
      minZoom: 0.16,
      color: pal.color,
      glowColor: pal.glow,
      baseAlpha: 0.88,
      twinklePhase: rand() * Math.PI * 2,
      twinkleSpeed: 0.45 + rand() * 0.5,
      hasRays: false,
      magnitudeLabel: `Mag ${(1.4 + rand() * 1.1).toFixed(1)}`,
    };
  }

  getMacroBridgeAnchor(cx: number, cy: number): CelestialStar {
    const seed = hashCoords(cx, cy, 13011);
    const rand = mulberry32(seed);
    const x = cx * MACRO_CHUNK_SIZE + (0.62 + rand() * 0.26) * MACRO_CHUNK_SIZE;
    const y = cy * MACRO_CHUNK_SIZE + (0.24 + rand() * 0.52) * MACRO_CHUNK_SIZE;
    const pal = pickPalette(rand, true);
    return {
      id: `mbridge-${cx}-${cy}`,
      x,
      y,
      radius: 4.1 + rand() * 1.1,
      tier: 'luminous',
      scaleLayer: 'macro',
      minZoom: 0.02,
      color: pal.color,
      glowColor: pal.glow,
      baseAlpha: 0.92,
      twinklePhase: rand() * Math.PI * 2,
      twinkleSpeed: 0.35 + rand() * 0.35,
      hasRays: true,
      rayCount: 4,
      magnitudeLabel: `Mag ${(0.3 + rand() * 0.7).toFixed(1)}`,
    };
  }
}

export const skyCache = new HierarchicalSkyCache();

function generateMacroChunk(cx: number, cy: number): SkyChunk {
  const seed = hashCoords(cx, cy, 70707);
  const rand = mulberry32(seed);
  const baseX = cx * MACRO_CHUNK_SIZE;
  const baseY = cy * MACRO_CHUNK_SIZE;
  const stars: CelestialStar[] = [];
  const interactiveStars: CelestialStar[] = [];
  const constellations: CelestialConstellation[] = [];
  const nebulae: NebulaCloud[] = [];

  const isOriginMacro = cx === 0 && cy === 0;

  // Vast soft cosmic haze visible across wide zooms (Level 1-3)
  const nebCount = isOriginMacro ? 3 : 2 + (rand() < 0.5 ? 1 : 0);
  for (let i = 0; i < nebCount; i += 1) {
    const pal = NEBULA_PALETTE[Math.floor(rand() * NEBULA_PALETTE.length)];
    nebulae.push({
      id: `mneb-${cx}-${cy}-${i}`,
      x: isOriginMacro && i === 0 ? 120 : baseX + (0.15 + rand() * 0.7) * MACRO_CHUNK_SIZE,
      y: isOriginMacro && i === 0 ? -90 : baseY + (0.15 + rand() * 0.7) * MACRO_CHUNK_SIZE,
      radius: 780 + rand() * 680,
      colorInner: pal.inner,
      colorOuter: pal.outer,
      alpha: 0.65 + rand() * 0.35,
    });
  }

  // Wide overview backdrop stars (so Level 11-12 never feels empty even when standard layer fades out)
  const fieldCount = 54 + Math.floor(rand() * 18);
  for (let i = 0; i < fieldCount; i += 1) {
    const pal = pickPalette(rand, i % 6 === 0);
    const fx = baseX + rand() * MACRO_CHUNK_SIZE;
    const fy = baseY + rand() * MACRO_CHUNK_SIZE;
    if (isNearApshanStar(fx, fy, 6)) continue;
    stars.push({
      id: `mf-${cx}-${cy}-${i}`,
      x: fx,
      y: fy,
      radius: 1.45 + rand() * 1.35,
      tier: 'medium',
      scaleLayer: 'macro',
      minZoom: 0.018,
      color: pal.color,
      glowColor: pal.glow,
      baseAlpha: 0.44 + rand() * 0.36,
      twinklePhase: rand() * Math.PI * 2,
      twinkleSpeed: 0.25 + rand() * 0.45,
      hasRays: false,
      magnitudeLabel: `Mag ${(1.9 + rand() * 1.2).toFixed(1)}`,
    });
  }

  // Grand macro constellations visible across Levels 7-12 (naturally coexisting across the sky)
  const styles: ConstellationStyle[] = ['branching', 'geometric', 'linear', 'cluster'];
  const macroCount = isOriginMacro ? 2 : 2 + (rand() < 0.45 ? 1 : 0);
  for (let i = 0; i < macroCount; i += 1) {
    const style = styles[Math.floor(rand() * styles.length)];
    const ox =
      isOriginMacro && i === 0
        ? 1480
        : baseX + (0.18 + rand() * 0.64) * MACRO_CHUNK_SIZE;
    const oy =
      isOriginMacro && i === 0
        ? -1280
        : baseY + (0.18 + rand() * 0.64) * MACRO_CHUNK_SIZE;
    if (isNearApshanStar(ox, oy, 18)) continue;
    const built = buildConstellationTopology(
      `mc-${cx}-${cy}-${i}`,
      style,
      'macro',
      0.025,
      ox,
      oy,
      780 + rand() * 520,
      rand,
    );
    stars.push(...built.stars);
    interactiveStars.push(...built.stars);
    constellations.push(built.constellation);
  }

  // Cross-macro bridges for sweeping universe-scale continuity
  const mAnchor = skyCache.getMacroBridgeAnchor(cx, cy);
  const bRand = mulberry32(hashCoords(cx, cy, 22019));
  if (bRand() < 0.48) {
    const right = skyCache.getMacroBridgeAnchor(cx + 1, cy);
    const bridgeId = `mbridge-h-${cx}-${cy}`;
    const a1 = { ...mAnchor, constellationId: bridgeId };
    const a2 = { ...right, constellationId: bridgeId };
    stars.push(a1);
    interactiveStars.push(a1);
    constellations.push({
      id: bridgeId,
      style: 'linear',
      scaleLayer: 'macro',
      minZoom: 0.03,
      accentColor: '#B7D5FF',
      starIds: [a1.id, a2.id],
      edges: [
        {
          fromId: a1.id,
          toId: a2.id,
          x1: a1.x,
          y1: a1.y,
          x2: a2.x,
          y2: a2.y,
          orderIndex: 0,
        },
      ],
      centerX: (a1.x + a2.x) * 0.5,
      centerY: (a1.y + a2.y) * 0.5,
      bounds: {
        minX: Math.min(a1.x, a2.x),
        maxX: Math.max(a1.x, a2.x),
        minY: Math.min(a1.y, a2.y),
        maxY: Math.max(a1.y, a2.y),
      },
    });
  } else {
    stars.push(mAnchor);
    interactiveStars.push(mAnchor);
  }

  return {
    key: `M:${cx}:${cy}`,
    layer: 'macro',
    cx,
    cy,
    stars,
    interactiveStars,
    constellations,
    nebulae,
  };
}

function generateStandardChunk(cx: number, cy: number): SkyChunk {
  const seed = hashCoords(cx, cy, 4242);
  const rand = mulberry32(seed);
  const baseX = cx * CHUNK_SIZE;
  const baseY = cy * CHUNK_SIZE;
  const stars: CelestialStar[] = [];
  const interactiveStars: CelestialStar[] = [];
  const constellations: CelestialConstellation[] = [];
  const nebulae: NebulaCloud[] = [];

  const isOriginChunk = cx === 0 && cy === 0;

  // 1. Subtle deep cosmic nebula haze
  const nebulaCount = isOriginChunk ? 2 : rand() < 0.72 ? 1 : 0;
  for (let i = 0; i < nebulaCount; i += 1) {
    const pal = NEBULA_PALETTE[Math.floor(rand() * NEBULA_PALETTE.length)];
    nebulae.push({
      id: `neb-${cx}-${cy}-${i}`,
      x: isOriginChunk && i === 0 ? 40 : baseX + (0.15 + rand() * 0.7) * CHUNK_SIZE,
      y: isOriginChunk && i === 0 ? -30 : baseY + (0.15 + rand() * 0.7) * CHUNK_SIZE,
      radius: 260 + rand() * 240,
      colorInner: pal.inner,
      colorOuter: pal.outer,
      alpha: isOriginChunk && i === 0 ? 0.85 : 0.55 + rand() * 0.45,
    });
  }

  // 2. Distant faint background starfield (populates seamlessly around every constellation)
  const distantCount = 68 + Math.floor(rand() * 24);
  for (let i = 0; i < distantCount; i += 1) {
    const pal = pickPalette(rand);
    const sx = baseX + rand() * CHUNK_SIZE;
    const sy = baseY + rand() * CHUNK_SIZE;
    if (isNearApshanStar(sx, sy, 4.5)) continue;
    stars.push({
      id: `d-${cx}-${cy}-${i}`,
      x: sx,
      y: sy,
      radius: 0.54 + rand() * 0.58,
      tier: 'distant',
      scaleLayer: 'standard',
      minZoom: 0.24,
      color: pal.color,
      glowColor: pal.glow,
      baseAlpha: 0.28 + rand() * 0.44,
      twinklePhase: rand() * Math.PI * 2,
      twinkleSpeed: 0.2 + rand() * 0.5,
      hasRays: false,
      magnitudeLabel: `Mag ${(3.4 + rand() * 1.4).toFixed(1)}`,
    });
  }

  // 3. Medium ambient stars
  const mediumCount = 24 + Math.floor(rand() * 10);
  for (let i = 0; i < mediumCount; i += 1) {
    const pal = pickPalette(rand, i % 5 === 0);
    const mx = baseX + rand() * CHUNK_SIZE;
    const my = baseY + rand() * CHUNK_SIZE;
    if (isNearApshanStar(mx, my, 5.5)) continue;
    stars.push({
      id: `m-${cx}-${cy}-${i}`,
      x: mx,
      y: my,
      radius: 1.1 + rand() * 0.78,
      tier: 'medium',
      scaleLayer: 'standard',
      minZoom: 0.16,
      color: pal.color,
      glowColor: pal.glow,
      baseAlpha: 0.56 + rand() * 0.36,
      twinklePhase: rand() * Math.PI * 2,
      twinkleSpeed: 0.32 + rand() * 0.65,
      hasRays: false,
      magnitudeLabel: `Mag ${(2.0 + rand() * 1.3).toFixed(1)}`,
    });
  }

  // 4. Procedural constellations (populated continuously with only star-level collision checks)
  const styles: ConstellationStyle[] = ['linear', 'geometric', 'branching', 'cluster'];
  const primaryStyle = styles[Math.floor(rand() * styles.length)];
  const secondaryStyle = styles[Math.floor(rand() * styles.length)];

  const c1x = isOriginChunk ? -260 : baseX + (0.24 + rand() * 0.52) * CHUNK_SIZE;
  const c1y = isOriginChunk ? -240 : baseY + (0.22 + rand() * 0.52) * CHUNK_SIZE;
  if (!isNearApshanStar(c1x, c1y, 16)) {
    const c1 = buildConstellationTopology(
      `c-${cx}-${cy}-0`,
      primaryStyle,
      'standard',
      0.22,
      c1x,
      c1y,
      195 + rand() * 115,
      rand,
    );
    stars.push(...c1.stars);
    interactiveStars.push(...c1.stars);
    constellations.push(c1.constellation);
  }

  const c2x = baseX + (0.18 + rand() * 0.62) * CHUNK_SIZE;
  const c2y = baseY + (0.22 + rand() * 0.58) * CHUNK_SIZE;
  if (!isNearApshanStar(c2x, c2y, 16) && rand() < 0.88) {
    const c2 = buildConstellationTopology(
      `c-${cx}-${cy}-1`,
      secondaryStyle,
      'standard',
      0.65,
      c2x,
      c2y,
      130 + rand() * 85,
      rand,
    );
    stars.push(...c2.stars);
    interactiveStars.push(...c2.stars);
    constellations.push(c2.constellation);
  }

  const c3x = baseX + (0.2 + rand() * 0.6) * CHUNK_SIZE;
  const c3y = baseY + (0.2 + rand() * 0.6) * CHUNK_SIZE;
  if (!isNearApshanStar(c3x, c3y, 14) && rand() < 0.68) {
    const c3 = buildConstellationTopology(
      `c-${cx}-${cy}-2`,
      'cluster',
      'standard',
      1.25,
      c3x,
      c3y,
      85 + rand() * 55,
      rand,
    );
    stars.push(...c3.stars);
    interactiveStars.push(...c3.stars);
    constellations.push(c3.constellation);
  }

  // 5. Cross-chunk bridge lines
  const bridgeAnchor = skyCache.getStandardBridgeAnchor(cx, cy);
  const rightSeed = mulberry32(hashCoords(cx, cy, 5501));
  if (rightSeed() < 0.42) {
    const neighborRight = skyCache.getStandardBridgeAnchor(cx + 1, cy);
    const bridgeId = `bridge-h-${cx}-${cy}`;
    const a1 = { ...bridgeAnchor, constellationId: bridgeId };
    const a2 = { ...neighborRight, constellationId: bridgeId };
    stars.push(a1);
    interactiveStars.push(a1);
    constellations.push({
      id: bridgeId,
      style: 'linear',
      scaleLayer: 'standard',
      minZoom: 0.28,
      accentColor: '#B7D5FF',
      starIds: [a1.id, a2.id],
      edges: [
        {
          fromId: a1.id,
          toId: a2.id,
          x1: a1.x,
          y1: a1.y,
          x2: a2.x,
          y2: a2.y,
          orderIndex: 0,
        },
      ],
      centerX: (a1.x + a2.x) * 0.5,
      centerY: (a1.y + a2.y) * 0.5,
      bounds: {
        minX: Math.min(a1.x, a2.x),
        maxX: Math.max(a1.x, a2.x),
        minY: Math.min(a1.y, a2.y),
        maxY: Math.max(a1.y, a2.y),
      },
    });
  } else if (rightSeed() < 0.72) {
    const neighborDown = skyCache.getStandardBridgeAnchor(cx, cy + 1);
    const bridgeId = `bridge-v-${cx}-${cy}`;
    const a1 = { ...bridgeAnchor, constellationId: bridgeId };
    const a2 = { ...neighborDown, constellationId: bridgeId };
    stars.push(a1);
    interactiveStars.push(a1);
    constellations.push({
      id: bridgeId,
      style: 'linear',
      scaleLayer: 'standard',
      minZoom: 0.28,
      accentColor: '#DCEBFF',
      starIds: [a1.id, a2.id],
      edges: [
        {
          fromId: a1.id,
          toId: a2.id,
          x1: a1.x,
          y1: a1.y,
          x2: a2.x,
          y2: a2.y,
          orderIndex: 0,
        },
      ],
      centerX: (a1.x + a2.x) * 0.5,
      centerY: (a1.y + a2.y) * 0.5,
      bounds: {
        minX: Math.min(a1.x, a2.x),
        maxX: Math.max(a1.x, a2.x),
        minY: Math.min(a1.y, a2.y),
        maxY: Math.max(a1.y, a2.y),
      },
    });
  } else {
    stars.push(bridgeAnchor);
    interactiveStars.push(bridgeAnchor);
  }

  return {
    key: `S:${cx}:${cy}`,
    layer: 'standard',
    cx,
    cy,
    stars,
    interactiveStars,
    constellations,
    nebulae,
  };
}

function generateMicroChunk(cx: number, cy: number): SkyChunk {
  const seed = hashCoords(cx, cy, 98765);
  const rand = mulberry32(seed);
  const baseX = cx * MICRO_CHUNK_SIZE;
  const baseY = cy * MICRO_CHUNK_SIZE;
  const stars: CelestialStar[] = [];
  const interactiveStars: CelestialStar[] = [];
  const constellations: CelestialConstellation[] = [];

  // Level 1-4 Close Exploration faint starfield (emerges progressively on zoom in)
  const microCount = 36 + Math.floor(rand() * 14);
  for (let i = 0; i < microCount; i += 1) {
    const pal = pickPalette(rand, i % 7 === 0);
    const ux = baseX + rand() * MICRO_CHUNK_SIZE;
    const uy = baseY + rand() * MICRO_CHUNK_SIZE;
    if (isNearApshanStar(ux, uy, 4.5)) continue;
    stars.push({
      id: `uf-${cx}-${cy}-${i}`,
      x: ux,
      y: uy,
      radius: 0.48 + rand() * 0.58,
      tier: 'micro',
      scaleLayer: 'micro',
      minZoom: i % 2 === 0 ? 1.45 : 2.35,
      color: pal.color,
      glowColor: pal.glow,
      baseAlpha: 0.34 + rand() * 0.42,
      twinklePhase: rand() * Math.PI * 2,
      twinkleSpeed: 0.3 + rand() * 0.65,
      hasRays: false,
      magnitudeLabel: `Mag ${(4.1 + rand() * 1.9).toFixed(1)}`,
    });
  }

  // Intricate sub-constellations & micro-clusters revealed in close exploration
  const subX = baseX + (0.2 + rand() * 0.6) * MICRO_CHUNK_SIZE;
  const subY = baseY + (0.2 + rand() * 0.6) * MICRO_CHUNK_SIZE;
  if (!isNearApshanStar(subX, subY, 18) && rand() < 0.78) {
    const styles: ConstellationStyle[] = ['cluster', 'linear', 'geometric'];
    const style = styles[Math.floor(rand() * styles.length)];
    const sub = buildConstellationTopology(
      `uc-${cx}-${cy}`,
      style,
      'micro',
      1.75,
      subX,
      subY,
      62 + rand() * 54,
      rand,
    );
    stars.push(...sub.stars);
    interactiveStars.push(...sub.stars);
    constellations.push(sub.constellation);
  }

  return {
    key: `u:${cx}:${cy}`,
    layer: 'micro',
    cx,
    cy,
    stars,
    interactiveStars,
    constellations,
    nebulae: [],
  };
}

function queryGridRange(
  camX: number,
  camY: number,
  viewportW: number,
  viewportH: number,
  zoom: number,
  cellSize: number,
  maxRadiusCells: number,
) {
  const halfW = viewportW / (2 * zoom);
  const halfH = viewportH / (2 * zoom);
  const centerCx = Math.floor(camX / cellSize);
  const centerCy = Math.floor(camY / cellSize);
  const minCx = Math.max(centerCx - maxRadiusCells, Math.floor((camX - halfW) / cellSize) - 1);
  const maxCx = Math.min(centerCx + maxRadiusCells, Math.floor((camX + halfW) / cellSize) + 1);
  const minCy = Math.max(centerCy - maxRadiusCells, Math.floor((camY - halfH) / cellSize) - 1);
  const maxCy = Math.min(centerCy + maxRadiusCells, Math.floor((camY + halfH) / cellSize) + 1);
  return { minCx, maxCx, minCy, maxCy };
}

export function getVisibleChunks(
  camX: number,
  camY: number,
  viewportW: number,
  viewportH: number,
  zoom: number,
): SkyChunk[] {
  const chunks: SkyChunk[] = [];

  // Layer 1: Macro Sky (always active — provides seamless infinite horizon even at Level 12 zoom)
  const macroRange = queryGridRange(camX, camY, viewportW, viewportH, zoom, MACRO_CHUNK_SIZE, 7);
  for (let cy = macroRange.minCy; cy <= macroRange.maxCy; cy += 1) {
    for (let cx = macroRange.minCx; cx <= macroRange.maxCx; cx += 1) {
      chunks.push(skyCache.getMacroChunk(cx, cy));
    }
  }

  // Layer 2: Standard Constellations & Starfield (active from Level 2 upward)
  if (zoom >= 0.14) {
    const stdRange = queryGridRange(camX, camY, viewportW, viewportH, zoom, CHUNK_SIZE, 7);
    for (let cy = stdRange.minCy; cy <= stdRange.maxCy; cy += 1) {
      for (let cx = stdRange.minCx; cx <= stdRange.maxCx; cx += 1) {
        chunks.push(skyCache.getStandardChunk(cx, cy));
      }
    }
  } else {
    // Always ensure origin chunk (0, 0) is present so The Last Point star & origin crown stay anchored
    chunks.push(skyCache.getStandardChunk(0, 0));
  }

  // Layer 3: Micro Sub-Clusters & Deep Faint Stars (active in Level 4-5 Deep & Close Exploration)
  if (zoom >= 1.25) {
    const microRange = queryGridRange(camX, camY, viewportW, viewportH, zoom, MICRO_CHUNK_SIZE, 5);
    for (let cy = microRange.minCy; cy <= microRange.maxCy; cy += 1) {
      for (let cx = microRange.minCx; cx <= microRange.maxCx; cx += 1) {
        chunks.push(skyCache.getMicroChunk(cx, cy));
      }
    }
  }

  return chunks;
}

export function findConstellationById(
  constellationId: string,
  chunks: SkyChunk[],
): CelestialConstellation | undefined {
  if (constellationId === APSHAN_CONSTELLATION_ID) {
    return APSHAN_CONSTELLATION;
  }
  for (const chunk of chunks) {
    const found = chunk.constellations.find((c) => c.id === constellationId);
    if (found) return found;
  }
  return undefined;
}

export function findNearestInteractiveStar(
  worldX: number,
  worldY: number,
  zoom: number,
  chunks: SkyChunk[],
): { star: CelestialStar; constellation?: CelestialConstellation } | null {
  const maxWorldDist = Math.max(12, 26 / zoom);
  let bestDistSq = maxWorldDist * maxWorldDist;
  let bestStar: CelestialStar | null = null;

  // Check The Last Point anchor star (0, 0)
  {
    const dx = LAST_POINT_STAR.x - worldX;
    const dy = LAST_POINT_STAR.y - worldY;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestStar = LAST_POINT_STAR;
    }
  }

  // Check APSHAN micro-constellation stars once close enough to resolve micro layer
  for (const star of APSHAN_STARS) {
    if (zoom < star.minZoom * 0.72) continue;
    const dx = star.x - worldX;
    const dy = star.y - worldY;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestStar = star;
    }
  }

  for (const chunk of chunks) {
    for (const star of chunk.interactiveStars) {
      if (zoom < star.minZoom * 0.72 && !star.isLastPoint) continue;
      const dx = star.x - worldX;
      const dy = star.y - worldY;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestStar = star;
      }
    }
  }

  if (!bestStar) return null;

  const matchedConstellation = bestStar.constellationId
    ? findConstellationById(bestStar.constellationId, chunks)
    : undefined;

  return { star: bestStar, constellation: matchedConstellation };
}

export function findNearestProminentStar(
  worldX: number,
  worldY: number,
  zoom: number,
  chunks: SkyChunk[],
): { star: CelestialStar; constellation?: CelestialConstellation } | null {
  let bestDistSq = Infinity;
  let bestStar: CelestialStar | null = null;

  {
    const dx = LAST_POINT_STAR.x - worldX;
    const dy = LAST_POINT_STAR.y - worldY;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestStar = LAST_POINT_STAR;
    }
  }

  for (const star of APSHAN_STARS) {
    if (zoom < star.minZoom * 0.72) continue;
    const dx = star.x - worldX;
    const dy = star.y - worldY;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestStar = star;
    }
  }

  for (const chunk of chunks) {
    for (const star of chunk.interactiveStars) {
      if (zoom < star.minZoom * 0.72 && !star.isLastPoint) continue;
      const dx = star.x - worldX;
      const dy = star.y - worldY;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestStar = star;
      }
    }
  }
  if (!bestStar) return null;
  const constellation = bestStar.constellationId
    ? findConstellationById(bestStar.constellationId, chunks)
    : undefined;
  return { star: bestStar, constellation };
}

export function getLastPointStar(): CelestialStar {
  return LAST_POINT_STAR;
}
