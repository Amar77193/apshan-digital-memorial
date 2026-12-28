import type { GardenPlant, GardenSpecies, LegacyGardenSpecies, FlowerSpecies } from '../types/memorial';
import {
  PARK_BENCHES,
  PARK_BOUNDS,
  centralCrossPathZ,
  isPointOnAnyParkPath,
  parkGroundHeightAt,
} from './parkLayout';

export interface FlowerVariety {
  id: string;
  label: string;
  petalHex: string;
  innerHex: string;
  centerHex: string;
  blotchHex?: string;
}

export interface FlowerSpeciesMeta {
  id: FlowerSpecies;
  commonName: string;
  botanicalName: string;
  description: string;
  matureHeightLabel: string;
  matureWidthLabel: string;
  matureHeightM: number;
  matureWidthM: number;
  spacingRadiusM: number;
  varieties: FlowerVariety[];
}

export type GardenZoneId =
  | 'established'
  | 'new_planting'
  | 'quiet_corner'
  | 'community'
  | 'woodland'
  | 'lawn'
  | 'sanctuary';

export interface GardenBedDef {
  id: string;
  name: string;
  zone: GardenZoneId;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  rotation: number;
  capacity: number;
  /** Organic wobble parameters to keep silhouettes asymmetrical and natural */
  wobbleA: number;
  wobbleB: number;
  wobblePhase: number;
  edging: 'stone' | 'timber';
  soilTint: string;
}

export interface WorldPoint {
  x: number;
  z: number;
}

export interface PlacementCheckResult {
  valid: boolean;
  reason: 'ok' | 'outside_bed' | 'on_path' | 'too_close' | 'bed_full' | 'near_bench';
  bedId: string | null;
  bedName: string | null;
  zone: GardenZoneId | null;
  nearestPlantId?: string;
}

export const GARDEN_BOUNDS = PARK_BOUNDS;
/** Original 168m × 168m bounds retained exclusively for legacy posX/posY percentage decoding/encoding. */
export const LEGACY_GARDEN_BOUNDS = {
  minX: -84,
  maxX: 84,
  minZ: -84,
  maxZ: 84,
} as const;

export const FLOWER_SPECIES_LIST: FlowerSpecies[] = [
  'rose',
  'marigold',
  'chrysanthemum',
  'cosmos',
  'zinnia',
  'pansy',
];

export const LEGACY_SPECIES_LIST: LegacyGardenSpecies[] = [
  'olive',
  'cypress',
  'oak',
  'fern',
  'wildflower',
  'sage',
];

export const FLOWER_CATALOG: Record<FlowerSpecies, FlowerSpeciesMeta> = {
  rose: {
    id: 'rose',
    commonName: 'Rose',
    botanicalName: 'Rosa spp.',
    description: 'Layered cupped blooms held on sturdy green canes with serrated compound leaflets.',
    matureHeightLabel: '55–75 cm',
    matureWidthLabel: '45 cm',
    matureHeightM: 0.72,
    matureWidthM: 0.56,
    spacingRadiusM: 0.44,
    varieties: [
      { id: 'crimson', label: 'Garden Crimson', petalHex: '#9E2A35', innerHex: '#6F1821', centerHex: '#C99B3B' },
      { id: 'blush', label: 'Blush Ivory', petalHex: '#EED6D3', innerHex: '#DFB6B0', centerHex: '#C8A55C' },
      { id: 'apricot', label: 'Tea Apricot', petalHex: '#D89B75', innerHex: '#BD754C', centerHex: '#C59A3E' },
      { id: 'white', label: 'Antique White', petalHex: '#F2EFE6', innerHex: '#E1D9C5', centerHex: '#C6A94B' },
      { id: 'rose_pink', label: 'Soft Pink', petalHex: '#CC7385', innerHex: '#A64D61', centerHex: '#C49A42' },
    ],
  },
  marigold: {
    id: 'marigold',
    commonName: 'Marigold',
    botanicalName: 'Tagetes erecta',
    description: 'Dense ruffled flower heads above deeply divided aromatic leaves, long cherished in Nepali gardens.',
    matureHeightLabel: '35–55 cm',
    matureWidthLabel: '35 cm',
    matureHeightM: 0.54,
    matureWidthM: 0.44,
    spacingRadiusM: 0.36,
    varieties: [
      { id: 'saffron', label: 'Saffron Gold', petalHex: '#E09A1F', innerHex: '#BA7012', centerHex: '#8C4B0C' },
      { id: 'amber', label: 'Deep Amber', petalHex: '#CC6A16', innerHex: '#9F4509', centerHex: '#6E2F07' },
      { id: 'burnt_orange', label: 'Burnt Orange', petalHex: '#C4531A', innerHex: '#94350C', centerHex: '#5F2509' },
      { id: 'lemon', label: 'Harvest Yellow', petalHex: '#DFB838', innerHex: '#BD8F1C', centerHex: '#8D6114' },
    ],
  },
  chrysanthemum: {
    id: 'chrysanthemum',
    commonName: 'Chrysanthemum',
    botanicalName: 'Chrysanthemum × morifolium',
    description: 'Full autumn-blooming mound of radiating strap petals framed by lobed matte-green foliage.',
    matureHeightLabel: '40–60 cm',
    matureWidthLabel: '45 cm',
    matureHeightM: 0.58,
    matureWidthM: 0.52,
    spacingRadiusM: 0.42,
    varieties: [
      { id: 'cream', label: 'Warm Cream', petalHex: '#EFE6D2', innerHex: '#D8C9A6', centerHex: '#B68F3C' },
      { id: 'bronze', label: 'Autumn Bronze', petalHex: '#A85C3A', innerHex: '#7D3B22', centerHex: '#6B3418' },
      { id: 'plum', label: 'Dusky Plum', petalHex: '#8A5670', innerHex: '#63374E', centerHex: '#B0893D' },
      { id: 'gold', label: 'Soft Gold', petalHex: '#D4A847', innerHex: '#AB7E26', centerHex: '#7F5917' },
      { id: 'lavender', label: 'Pale Lavender', petalHex: '#B7A7C7', innerHex: '#8F7BA3', centerHex: '#BA9B43' },
    ],
  },
  cosmos: {
    id: 'cosmos',
    commonName: 'Cosmos',
    botanicalName: 'Cosmos bipinnatus',
    description: 'Airy open-petaled blooms swaying on slender branching stems with delicate feathery leaves.',
    matureHeightLabel: '65–90 cm',
    matureWidthLabel: '40 cm',
    matureHeightM: 0.86,
    matureWidthM: 0.48,
    spacingRadiusM: 0.38,
    varieties: [
      { id: 'shell_pink', label: 'Shell Pink', petalHex: '#D994AA', innerHex: '#BF718B', centerHex: '#D4A22D' },
      { id: 'garden_white', label: 'Garden White', petalHex: '#F3F1EB', innerHex: '#E0DDD2', centerHex: '#CFA02D' },
      { id: 'crimson_rose', label: 'Deep Rose', petalHex: '#A84266', innerHex: '#7E2849', centerHex: '#C69628' },
      { id: 'mauve', label: 'Pale Mauve', petalHex: '#BFA0BA', innerHex: '#9A7495', centerHex: '#CA9A2D' },
    ],
  },
  zinnia: {
    id: 'zinnia',
    commonName: 'Zinnia',
    botanicalName: 'Zinnia elegans',
    description: 'Structured rings of overlapping firm petals atop upright stems with broad opposite leaves.',
    matureHeightLabel: '45–65 cm',
    matureWidthLabel: '35 cm',
    matureHeightM: 0.64,
    matureWidthM: 0.44,
    spacingRadiusM: 0.36,
    varieties: [
      { id: 'coral', label: 'Coral Red', petalHex: '#C95A49', innerHex: '#9D3B2D', centerHex: '#B68627' },
      { id: 'ochre', label: 'Golden Ochre', petalHex: '#D89F31', innerHex: '#AE761A', centerHex: '#7A4F11' },
      { id: 'dusty_rose', label: 'Dusty Rose', petalHex: '#C47786', innerHex: '#994F5E', centerHex: '#B2842C' },
      { id: 'ivory', label: 'Ivory Cream', petalHex: '#F1EBDD', innerHex: '#DCD1B6', centerHex: '#AE8A2E' },
      { id: 'berry', label: 'Deep Berry', petalHex: '#923B59', innerHex: '#66213B', centerHex: '#BA8B2C' },
    ],
  },
  pansy: {
    id: 'pansy',
    commonName: 'Pansy',
    botanicalName: 'Viola × wittrockiana',
    description: 'Low velvety five-petal blooms nestled in a tidy rosette of scalloped green leaves.',
    matureHeightLabel: '18–25 cm',
    matureWidthLabel: '28 cm',
    matureHeightM: 0.32,
    matureWidthM: 0.34,
    spacingRadiusM: 0.3,
    varieties: [
      { id: 'violet_gold', label: 'Violet & Gold', petalHex: '#5D4C8A', innerHex: '#7C67A8', centerHex: '#D6A62B', blotchHex: '#2B2042' },
      { id: 'burgundy', label: 'Velvet Burgundy', petalHex: '#7A2D41', innerHex: '#9A4359', centerHex: '#D1A438', blotchHex: '#35101A' },
      { id: 'periwinkle', label: 'Sky Periwinkle', petalHex: '#7A92BC', innerHex: '#9BB0D4', centerHex: '#D5AE3B', blotchHex: '#344162' },
      { id: 'buttercream', label: 'Soft Buttercream', petalHex: '#EFE2AF', innerHex: '#E0CB7E', centerHex: '#C68D24', blotchHex: '#583A1A' },
    ],
  },
};

export const LEGACY_SPECIES_LABELS: Record<LegacyGardenSpecies, string> = {
  olive: 'Olive tree',
  cypress: 'Cypress',
  oak: 'Oak sapling',
  fern: 'Woodland fern',
  wildflower: 'Wildflower patch',
  sage: 'Garden sage',
};

export function isFlowerSpecies(species: GardenSpecies): species is FlowerSpecies {
  return (FLOWER_SPECIES_LIST as string[]).includes(species);
}

export function getSpeciesDisplayName(species: GardenSpecies): string {
  if (isFlowerSpecies(species)) {
    return FLOWER_CATALOG[species].commonName;
  }
  return LEGACY_SPECIES_LABELS[species] || species;
}

export function getSpeciesSpacingRadius(species: GardenSpecies): number {
  if (isFlowerSpecies(species)) {
    return FLOWER_CATALOG[species].spacingRadiusM;
  }
  if (species === 'oak' || species === 'olive') return 0.72;
  if (species === 'cypress') return 0.56;
  return 0.4;
}

export function resolveVariety(species: FlowerSpecies, varietyId?: string, colorHex?: string): FlowerVariety {
  const meta = FLOWER_CATALOG[species];
  if (varietyId) {
    const byId = meta.varieties.find((v) => v.id === varietyId || v.label.toLowerCase() === varietyId.toLowerCase());
    if (byId) return byId;
  }
  if (colorHex) {
    const byHex = meta.varieties.find((v) => v.petalHex.toLowerCase() === colorHex.toLowerCase());
    if (byHex) return byHex;
  }
  return meta.varieties[0];
}

export const GARDEN_BEDS: GardenBedDef[] = [
  {
    id: 'established-west',
    name: 'West Perennial Bed',
    zone: 'established',
    centerX: -6.8,
    centerZ: -3.0,
    radiusX: 2.9,
    radiusZ: 1.75,
    rotation: 0.1,
    capacity: 24,
    wobbleA: 0.08,
    wobbleB: 0.05,
    wobblePhase: 0.4,
    edging: 'stone',
    soilTint: '#4B3A2C',
  },
  {
    id: 'established-center',
    name: 'North Terrace Bed',
    zone: 'established',
    centerX: 5.1,
    centerZ: -3.6,
    radiusX: 1.75,
    radiusZ: 1.35,
    rotation: -0.08,
    capacity: 16,
    wobbleA: 0.07,
    wobbleB: 0.04,
    wobblePhase: 1.7,
    edging: 'stone',
    soilTint: '#4D3C2D',
  },
  {
    id: 'new-south',
    name: 'South Planting Bed',
    zone: 'new_planting',
    centerX: -6.6,
    centerZ: 5.6,
    radiusX: 3.15,
    radiusZ: 1.95,
    rotation: -0.06,
    capacity: 32,
    wobbleA: 0.07,
    wobbleB: 0.05,
    wobblePhase: 2.6,
    edging: 'timber',
    soilTint: '#433325',
  },
  {
    id: 'new-east',
    name: 'East Meadow Bed',
    zone: 'new_planting',
    centerX: 6.6,
    centerZ: 5.1,
    radiusX: 2.75,
    radiusZ: 1.8,
    rotation: 0.18,
    capacity: 24,
    wobbleA: 0.08,
    wobbleB: 0.04,
    wobblePhase: 0.9,
    edging: 'timber',
    soilTint: '#443426',
  },
  {
    id: 'corner-border',
    name: 'Bench Side Border',
    zone: 'quiet_corner',
    centerX: 12.8,
    centerZ: -4.4,
    radiusX: 1.65,
    radiusZ: 1.2,
    rotation: -0.2,
    capacity: 12,
    wobbleA: 0.07,
    wobbleB: 0.04,
    wobblePhase: 1.1,
    edging: 'stone',
    soilTint: '#4A392B',
  },
  // --- Expanded Community Flower Garden beds ---
  {
    id: 'community-west',
    name: 'West Community Bed',
    zone: 'community',
    centerX: -10.5,
    centerZ: 22.0,
    radiusX: 5.2,
    radiusZ: 3.1,
    rotation: 0.12,
    capacity: 36,
    wobbleA: 0.09,
    wobbleB: 0.06,
    wobblePhase: 0.6,
    edging: 'timber',
    soilTint: '#443426',
  },
  {
    id: 'community-east',
    name: 'East Community Bed',
    zone: 'community',
    centerX: 10.8,
    centerZ: 25.0,
    radiusX: 5.0,
    radiusZ: 3.0,
    rotation: -0.18,
    capacity: 34,
    wobbleA: 0.1,
    wobbleB: 0.05,
    wobblePhase: 2.1,
    edging: 'stone',
    soilTint: '#483829',
  },
  {
    id: 'community-entry',
    name: 'Welcome Border Bed',
    zone: 'community',
    centerX: -10.2,
    centerZ: 35.5,
    radiusX: 4.4,
    radiusZ: 2.5,
    rotation: -0.09,
    capacity: 26,
    wobbleA: 0.08,
    wobbleB: 0.05,
    wobblePhase: 1.4,
    edging: 'stone',
    soilTint: '#4A3A2B',
  },
  // --- Woodland Walking Trail clearings ---
  {
    id: 'woodland-clearing',
    name: 'Woodland Clearing Bed',
    zone: 'woodland',
    centerX: -34.0,
    centerZ: 12.0,
    radiusX: 4.4,
    radiusZ: 2.8,
    rotation: 0.34,
    capacity: 26,
    wobbleA: 0.11,
    wobbleB: 0.07,
    wobblePhase: 0.8,
    edging: 'stone',
    soilTint: '#3D2F23',
  },
  {
    id: 'woodland-moss',
    name: 'Shaded Grove Bed',
    zone: 'woodland',
    centerX: -37.0,
    centerZ: -14.0,
    radiusX: 4.2,
    radiusZ: 2.6,
    rotation: -0.28,
    capacity: 24,
    wobbleA: 0.12,
    wobbleB: 0.06,
    wobblePhase: 2.4,
    edging: 'timber',
    soilTint: '#3B2D21',
  },
  // --- Open Lawn resting area borders ---
  {
    id: 'lawn-border-north',
    name: 'Meadow North Border',
    zone: 'lawn',
    centerX: 34.5,
    centerZ: -2.5,
    radiusX: 4.6,
    radiusZ: 2.6,
    rotation: 0.16,
    capacity: 28,
    wobbleA: 0.09,
    wobbleB: 0.05,
    wobblePhase: 1.9,
    edging: 'stone',
    soilTint: '#49392B',
  },
  {
    id: 'lawn-border-south',
    name: 'Meadow South Bed',
    zone: 'lawn',
    centerX: 27.5,
    centerZ: 22.5,
    radiusX: 4.2,
    radiusZ: 2.5,
    rotation: -0.22,
    capacity: 24,
    wobbleA: 0.1,
    wobbleB: 0.06,
    wobblePhase: 0.3,
    edging: 'timber',
    soilTint: '#453527',
  },
  // --- Northern Quiet Sanctuary beside reflection basin ---
  {
    id: 'sanctuary-north',
    name: 'Reflection North Bed',
    zone: 'sanctuary',
    centerX: 21.6,
    centerZ: -43.2,
    radiusX: 3.6,
    radiusZ: 2.1,
    rotation: 0.05,
    capacity: 24,
    wobbleA: 0.07,
    wobbleB: 0.04,
    wobblePhase: 2.8,
    edging: 'stone',
    soilTint: '#473729',
  },
  {
    id: 'sanctuary-west',
    name: 'Still Water Border',
    zone: 'sanctuary',
    centerX: 13.6,
    centerZ: -29.6,
    radiusX: 3.1,
    radiusZ: 2.0,
    rotation: 0.38,
    capacity: 18,
    wobbleA: 0.08,
    wobbleB: 0.04,
    wobblePhase: 1.2,
    edging: 'stone',
    soilTint: '#49392A',
  },
];

export const QUIET_CORNER_BENCH = {
  x: 8.6,
  z: -5.8,
  rotationY: -0.68,
  padRadius: 2.15,
};

/** Gentle curved gravel walking path centerline Z for any world X. */
export function pathCenterZ(x: number): number {
  return centralCrossPathZ(x);
}

export function pathHalfWidth(x: number): number {
  const centerEase = Math.exp(-(x * x) / 60);
  return 0.96 + centerEase * 0.22;
}

export function isPointOnPath(x: number, z: number, extraMargin = 0): boolean {
  if (Math.abs(z - pathCenterZ(x)) <= pathHalfWidth(x) + extraMargin && Math.abs(x) <= 14) {
    return true;
  }
  return isPointOnAnyParkPath(x, z, extraMargin);
}

/** Smooth organic ground height variation in meters across the entire memorial park. */
export function groundHeightAt(x: number, z: number): number {
  return parkGroundHeightAt(x, z);
}

/** Signed normalized radius relative to a bed's organic wavy boundary (`<= 1` means inside bed). */
export function bedNormalizedRadius(bed: GardenBedDef, x: number, z: number): number {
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
  const base = Math.hypot(lx / bed.radiusX, lz / bed.radiusZ);
  return base / wobble;
}

/** Perimeter point on an organic bed edge for angle theta. */
export function sampleBedEdge(bed: GardenBedDef, theta: number, insetScale = 1): WorldPoint {
  const wobble =
    (1 +
      Math.sin(theta * 3 + bed.wobblePhase) * bed.wobbleA +
      Math.cos(theta * 5 - bed.wobblePhase * 0.7) * bed.wobbleB) *
    insetScale;
  const lx = Math.cos(theta) * bed.radiusX * wobble;
  const lz = Math.sin(theta) * bed.radiusZ * wobble;
  const cosR = Math.cos(bed.rotation);
  const sinR = Math.sin(bed.rotation);
  return {
    x: bed.centerX + lx * cosR - lz * sinR,
    z: bed.centerZ + lx * sinR + lz * cosR,
  };
}

/** Surface height inside a raised soil bed (contained gently below stone/timber border). */
export function soilSurfaceHeightAt(x: number, z: number): number {
  const base = groundHeightAt(x, z);
  let raise = 0;
  for (const bed of GARDEN_BEDS) {
    const r = bedNormalizedRadius(bed, x, z);
    if (r < 0.99) {
      const t = Math.max(0, 1 - r * r);
      const bedRaise = 0.068 + t * 0.044;
      if (bedRaise > raise) raise = bedRaise;
    }
  }
  return base + raise;
}

export function findBedAtPoint(x: number, z: number, marginRatio = 0.91): GardenBedDef | null {
  for (const bed of GARDEN_BEDS) {
    if (bedNormalizedRadius(bed, x, z) <= marginRatio) {
      return bed;
    }
  }
  return null;
}

/** Map world coordinates cleanly into the legacy percentage range expected by Firestore (`4..96`, `12..92`). */
export function worldToLegacyPercent(x: number, z: number): { posX: number; posY: number } {
  const nx = (x - LEGACY_GARDEN_BOUNDS.minX) / (LEGACY_GARDEN_BOUNDS.maxX - LEGACY_GARDEN_BOUNDS.minX);
  const nz = (z - LEGACY_GARDEN_BOUNDS.minZ) / (LEGACY_GARDEN_BOUNDS.maxZ - LEGACY_GARDEN_BOUNDS.minZ);
  return {
    posX: Math.max(4, Math.min(96, Math.round(4 + nx * 92))),
    posY: Math.max(12, Math.min(92, Math.round(12 + nz * 80))),
  };
}

/** Deterministic pseudo-random helper so legacy plants land naturally on repeatable spots. */
export function seededUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** Convert legacy `posX/posY` percentage plants into stable world bed coordinates when `worldX/worldZ` are absent, and keep saved flowers off obstructed pathways. */
export function resolvePlantWorldPos(plant: GardenPlant): { x: number; z: number; bedId: string } {
  if (
    typeof plant.worldX === 'number' &&
    Number.isFinite(plant.worldX) &&
    typeof plant.worldZ === 'number' &&
    Number.isFinite(plant.worldZ)
  ) {
    const onPath = isPointOnPath(plant.worldX, plant.worldZ, 0.35);
    const bed = findBedAtPoint(plant.worldX, plant.worldZ, 0.94);
    if (!onPath && bed) {
      return {
        x: Math.max(GARDEN_BOUNDS.minX, Math.min(GARDEN_BOUNDS.maxX, plant.worldX)),
        z: Math.max(GARDEN_BOUNDS.minZ, Math.min(GARDEN_BOUNDS.maxZ, plant.worldZ)),
        bedId: plant.bedId || bed.id,
      };
    }
    // Reposition only if an older flower now overlaps a cleared walking pathway
    const targetBed =
      (plant.bedId && GARDEN_BEDS.find((b) => b.id === plant.bedId)) ||
      GARDEN_BEDS.find((b) => b.id === 'new-south') ||
      GARDEN_BEDS[0];
    const angle = seededUnit(`${plant.id}:ang`) * Math.PI * 2;
    const dist = Math.sqrt(seededUnit(`${plant.id}:rad`)) * 0.68;
    const pt = sampleBedEdge(targetBed, angle, dist);
    return { x: pt.x, z: pt.z, bedId: targetBed.id };
  }

  // Try direct mapping first; if a legacy point fell on grass/path, settle it gently into the nearest established bed.
  const nx = Math.max(0, Math.min(1, (plant.posX - 4) / 92));
  const nz = Math.max(0, Math.min(1, (plant.posY - 12) / 80));
  const rawX = LEGACY_GARDEN_BOUNDS.minX + nx * (LEGACY_GARDEN_BOUNDS.maxX - LEGACY_GARDEN_BOUNDS.minX);
  const rawZ = LEGACY_GARDEN_BOUNDS.minZ + nz * (LEGACY_GARDEN_BOUNDS.maxZ - LEGACY_GARDEN_BOUNDS.minZ);
  const directBed = findBedAtPoint(rawX, rawZ, 0.92);
  if (directBed && !isPointOnPath(rawX, rawZ, 0.35)) {
    return { x: rawX, z: rawZ, bedId: directBed.id };
  }

  const established = GARDEN_BEDS.filter((b) => b.zone === 'established');
  const targetBed = established[Math.floor(seededUnit(`${plant.id}:bed`) * established.length)];
  const angle = seededUnit(`${plant.id}:ang`) * Math.PI * 2;
  const dist = Math.sqrt(seededUnit(`${plant.id}:rad`)) * 0.72;
  const pt = sampleBedEdge(targetBed, angle, dist);
  return { x: pt.x, z: pt.z, bedId: targetBed.id };
}

export function isPointPlantable(
  x: number,
  z: number,
  species: GardenSpecies,
  existingPlants: GardenPlant[],
): PlacementCheckResult {
  for (const bench of PARK_BENCHES) {
    const clearR = bench.padRadius ? bench.padRadius + 0.35 : 1.5;
    if (Math.hypot(x - bench.x, z - bench.z) < clearR) {
      return { valid: false, reason: 'near_bench', bedId: null, bedName: null, zone: null };
    }
  }
  const bed = findBedAtPoint(x, z, 0.86);
  if (!bed || isPointOnPath(x, z, 0.4)) {
    if (isPointOnPath(x, z, 0.4)) {
      return { valid: false, reason: 'on_path', bedId: null, bedName: null, zone: null };
    }
    return { valid: false, reason: 'outside_bed', bedId: null, bedName: null, zone: null };
  }

  const existingInBed = existingPlants.filter((p) => resolvePlantWorldPos(p).bedId === bed.id);
  if (existingInBed.length >= bed.capacity) {
    return { valid: false, reason: 'bed_full', bedId: bed.id, bedName: bed.name, zone: bed.zone };
  }

  const myRadius = getSpeciesSpacingRadius(species);
  for (const other of existingPlants) {
    const opos = resolvePlantWorldPos(other);
    const minDist = myRadius + getSpeciesSpacingRadius(other.species) * 0.85;
    if (Math.hypot(x - opos.x, z - opos.z) < minDist) {
      return {
        valid: false,
        reason: 'too_close',
        bedId: bed.id,
        bedName: bed.name,
        zone: bed.zone,
        nearestPlantId: other.id,
      };
    }
  }

  return { valid: true, reason: 'ok', bedId: bed.id, bedName: bed.name, zone: bed.zone };
}

export function getPlacementMessage(result: PlacementCheckResult): string {
  switch (result.reason) {
    case 'ok':
      return result.bedName ? `Ready to plant in ${result.bedName}` : 'Ready to plant here';
    case 'on_path':
      return 'Move off the gravel path into a soil bed';
    case 'near_bench':
      return 'Leave clear space around the garden bench';
    case 'too_close':
      return 'Too close to another plant — give it room to grow';
    case 'bed_full':
      return 'This bed is full — choose another planting bed';
    case 'outside_bed':
    default:
      return 'Move the flower over a prepared soil bed';
  }
}

export function getZoneLabel(zone: GardenZoneId): string {
  switch (zone) {
    case 'established':
      return 'Central Memorial Garden';
    case 'new_planting':
      return 'Community Flower Garden';
    case 'community':
      return 'Community Flower Garden';
    case 'woodland':
      return 'Woodland Walking Trail';
    case 'lawn':
      return 'Open Lawn';
    case 'sanctuary':
      return 'Quiet Garden Corner';
    case 'quiet_corner':
      return 'Quiet Garden Corner';
  }
}

/** Generate a natural default position inside a preferred or open planting bed. */
export function findSuggestedPlantingSpot(
  species: FlowerSpecies,
  existingPlants: GardenPlant[],
  preferredBedId?: string | null,
): WorldPoint {
  const preferred = preferredBedId ? GARDEN_BEDS.filter((b) => b.id === preferredBedId) : [];
  const rest = GARDEN_BEDS.filter((b) => b.id !== preferredBedId);
  const orderedBeds = [
    ...preferred,
    ...rest.filter((b) => b.zone === 'new_planting' || b.zone === 'community'),
    ...rest.filter((b) => b.zone === 'established'),
    ...rest.filter((b) => b.zone === 'woodland' || b.zone === 'lawn' || b.zone === 'sanctuary' || b.zone === 'quiet_corner'),
  ];
  for (const bed of orderedBeds) {
    for (let ring = 0; ring < 5; ring += 1) {
      const rScale = ring === 0 ? 0.08 : 0.2 * ring;
      const steps = ring === 0 ? 1 : 10 + ring * 4;
      for (let i = 0; i < steps; i += 1) {
        const theta = (i / steps) * Math.PI * 2 + ring * 0.45;
        const pt = sampleBedEdge(bed, theta, rScale);
        if (isPointPlantable(pt.x, pt.z, species, existingPlants).valid) {
          return pt;
        }
      }
    }
  }
  const fallback = preferred[0] || GARDEN_BEDS[2];
  return { x: fallback.centerX, z: fallback.centerZ };
}

/** Build a clean local timestamp string for submission cooldown rate limiting. */
export const GARDEN_SUBMIT_COOLDOWN_MS = 12_000;
export const GARDEN_LAST_PLANT_KEY = 'memorial_garden_last_planted_at';

export function getRemainingPlantCooldownMs(nowMs = Date.now(), lastMs = 0): number {
  if (!lastMs || !Number.isFinite(lastMs)) return 0;
  return Math.max(0, GARDEN_SUBMIT_COOLDOWN_MS - (nowMs - lastMs));
}

const LEGACY_FLOWER_META_RE =
  /\s*\[\[flower:([a-z]+)\|([a-z0-9_]+)\|(#[0-9a-fA-F]{6})\|([a-zA-Z0-9_-]+)\|(-?\d+(?:\.\d+)?)\|(-?\d+(?:\.\d+)?)\]\]\s*$/;

export interface EncodedFlowerMeta {
  species: GardenSpecies;
  variety?: string;
  colorHex?: string;
  bedId?: string;
  worldX?: number;
  worldZ?: number;
}

/**
 * Append compact botanical metadata inside `memoryText` only when falling back
 * to the legacy deployed `gardenPlants` Firestore schema (which restricts keys
 * and species names via `hasOnly`). Respects the 1600-character limit.
 */
export function encodeLegacyGardenMeta(memoryText: string, meta: EncodedFlowerMeta): string {
  const cleanBody = memoryText.replace(LEGACY_FLOWER_META_RE, '').trim();
  const wx = typeof meta.worldX === 'number' && Number.isFinite(meta.worldX) ? meta.worldX.toFixed(2) : '0';
  const wz = typeof meta.worldZ === 'number' && Number.isFinite(meta.worldZ) ? meta.worldZ.toFixed(2) : '0';
  const variety = (meta.variety || 'default').replace(/[^a-z0-9_]/gi, '_').toLowerCase().slice(0, 32);
  const color = meta.colorHex && /^#[0-9a-fA-F]{6}$/.test(meta.colorHex) ? meta.colorHex : '#9E2A35';
  const bed = (meta.bedId || 'new-south').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const trailer = `[[flower:${meta.species}|${variety}|${color}|${bed}|${wx}|${wz}]]`;
  const maxBodyLen = Math.max(0, 1600 - trailer.length - (cleanBody ? 2 : 0));
  const clipped = cleanBody.slice(0, maxBodyLen);
  return clipped ? `${clipped}\n\n${trailer}` : trailer;
}

/**
 * Decode any legacy-encoded botanical metadata from `memoryText` and strip the
 * internal marker so visitors and admins always read clean dedication text.
 */
export function parseGardenPlant(plant: GardenPlant): GardenPlant {
  const rawMemory = typeof plant.memoryText === 'string' ? plant.memoryText : '';
  const match = rawMemory.match(LEGACY_FLOWER_META_RE);
  if (!match) return plant;

  const [, rawSpecies, rawVariety, rawColor, rawBed, rawX, rawZ] = match;
  const cleanedMemory = rawMemory.replace(LEGACY_FLOWER_META_RE, '').trim();
  const parsedSpecies = (FLOWER_SPECIES_LIST as string[]).includes(rawSpecies)
    ? (rawSpecies as FlowerSpecies)
    : plant.species;
  const parsedX = Number(rawX);
  const parsedZ = Number(rawZ);

  return {
    ...plant,
    species: plant.variety ? plant.species : parsedSpecies,
    variety: plant.variety || (rawVariety === 'default' ? undefined : rawVariety),
    colorHex: plant.colorHex || rawColor,
    bedId: plant.bedId || rawBed,
    worldX: typeof plant.worldX === 'number' ? plant.worldX : Number.isFinite(parsedX) ? parsedX : undefined,
    worldZ: typeof plant.worldZ === 'number' ? plant.worldZ : Number.isFinite(parsedZ) ? parsedZ : undefined,
    memoryText: cleanedMemory,
  };
}

