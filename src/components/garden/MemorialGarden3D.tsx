import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CandleVarietyConfig, FlowerSpecies, GardenPlant, MemorialCandle } from '../../types/memorial';
import {
  GARDEN_BEDS,
  findSuggestedPlantingSpot,
  getSpeciesSpacingRadius,
  isPointOnPath,
  isPointPlantable,
  resolvePlantWorldPos,
  sampleBedEdge,
  soilSurfaceHeightAt,
  type GardenBedDef,
  type PlacementCheckResult,
} from '../../lib/gardenCatalog';
import {
  CANDLE_TERRACE_ANCHOR,
  CENTRAL_MEMORIAL,
  EXPANDED_TERRAIN_SIZE,
  PARK_BENCHES,
  PARK_BOUNDS,
  PARK_INTERACTIVE_LANDMARKS,
  PARK_PATHS,
  PARK_TREES,
  PARK_ZONES,
  REFLECTION_BASIN,
  detectDistrictAtPoint,
  findNearbyPlantableBed,
  getBedApproachCamera,
  isNearCandleTerrace,
  isPointInCreek,
  isPointInLake,
  isPointOnAnyParkPath,
  parkGroundHeightAt,
  pathSignedDistance,
  resolveWalkCollision,
  walkSurfaceHeightAt,
  type InteractiveLandmarkDef,
  type ParkPathDef,
  type ParkZoneId,
} from '../../lib/parkLayout';
import {
  buildExpandedParkDistrictsSliced,
  buildExpandedParkForest,
  type ParkQualityPreset,
} from '../../lib/parkExpansion3D';
import {
  cancelIdleTask,
  detectGardenDeviceProfile,
  scheduleIdleTask,
  type IdleHandle,
} from '../../lib/gardenStartup';
import {
  buildGardenBench,
  buildGardenShrub,
  buildGardenSpecimen,
  buildHandTrowel,
  buildWateringCan,
  disposeObjectTree,
  hashStringToSeed,
} from '../../lib/gardenBotany';
import {
  buildCentralMemorial,
  buildEntranceGate,
  buildGardeningStation,
  buildParkInfoBoard,
  buildPathBollard,
  buildReflectionBasin,
} from '../../lib/parkStructures';
import {
  DEFAULT_PARK_TIME_CONFIG,
  evaluateParkAtmosphere,
  type ParkTimeConfig,
  type TimeOfDayPreset,
} from '../../lib/parkTimeSystem';
import { ParkLightingController, SkySunMoonController } from '../../lib/parkLighting3D';
import {
  buildArticulatedVisitorAvatar,
  buildDestinationRoute,
  detectFootstepSurface,
  findNearbyBench,
  getBenchById,
  updateAvatarAnimation,
  type ArticulatedAvatarRig,
  type DestinationRoute,
} from '../../lib/parkAvatarAndMovement';
import { EnvironmentAudioController } from '../../lib/parkEnvironmentAudio';
import type { ParkBenchDef } from '../../lib/parkLayout';
import {
  DEFAULT_CANDLE_VARIETIES,
  getActiveCandleWingIds,
  getCandleHolderById,
  getCandleHolderCamera,
  getCandleTerraceCamera,
  getVisibleCandleHolders,
  resolveCandleVariety,
  type CandleHolderDef,
} from '../../lib/candleCatalog';
import {
  buildCandleGlowDecal,
  buildCandleSpecimen,
  buildCandleTerrace,
  buildWoodenMatchstick,
  createSharedGlowTexture,
  type CandleSpecimenResult,
} from '../../lib/candleGeometry';
import {
  createGardenTextures,
  warmGardenTextureCanvasesAsync,
  type GardenTextureSet,
} from '../../lib/gardenTextures';

export type ParkViewMode = 'walk' | 'overview';
export type WalkPerspective = 'first' | 'third';
export type ParkAtmospherePreset = 'day' | 'morning' | 'afternoon';
export type { ParkQualityPreset };

export interface ActivePlantingAnimation {
  id: string;
  species: FlowerSpecies;
  varietyId: string;
  colorHex: string;
  x: number;
  z: number;
  skipRequested?: boolean;
}

export interface ActiveCandleIgnition {
  id: string;
  candleType: string;
  holderId: string;
  skipRequested?: boolean;
}

export interface MemorialGarden3DProps {
  plants: GardenPlant[];
  selectedPlantId: string | null;
  placementMode: boolean;
  placementSpecies: FlowerSpecies;
  placementVarietyId: string;
  placementColorHex: string;
  preferredBedId: string | null;
  plantingAnimation: ActivePlantingAnimation | null;
  viewMode: ParkViewMode;
  walkPerspective: WalkPerspective;
  /** Mutable joystick input from mobile touch controls (`x`: strafe -1..1, `y`: forward -1..1) */
  moveInputRef?: MutableRefObject<{ x: number; y: number }>;
  resetCameraSignal: number;
  findOpenSpotSignal?: number;
  zoomSignal?: { dir: 1 | -1; seq: number };
  focusZoneSignal: { zone: ParkZoneId; seq: number };
  approachBedSignal?: { bedId: string; seq: number };
  reducedMotion: boolean;
  onSelectPlant: (plant: GardenPlant | null) => void;
  onNearbyBedChange?: (bed: GardenBedDef | null) => void;
  onPlayerPositionChange?: (pos: { x: number; z: number; yaw: number }) => void;
  onBedClickedInWalk?: (bed: GardenBedDef) => void;
  onPlacementChange: (coords: { x: number; z: number }, check: PlacementCheckResult, isPinned?: boolean) => void;
  onPlantAnimationComplete: () => void;
  onWebGLUnavailable: () => void;
  // Candle Remembrance Terrace props
  candles?: MemorialCandle[];
  candleVarieties?: CandleVarietyConfig[];
  lockedHolderIds?: ReadonlySet<string>;
  selectedCandleId?: string | null;
  candleSelectHolderMode?: boolean;
  selectedCandleHolderId?: string | null;
  previewCandleType?: string;
  activeCandleIgnition?: ActiveCandleIgnition | null;
  focusCandleTerraceSignal?: number;
  controlsPaused?: boolean;
  onNearbyCandleTerraceChange?: (near: boolean) => void;
  onSelectCandle?: (candle: MemorialCandle | null) => void;
  onSelectCandleHolder?: (holderId: string) => void;
  onCandleIgnitionComplete?: () => void;
  onCandleTerraceClickedInWalk?: () => void;
  // Expanded park presets & discovery callbacks
  atmospherePreset?: ParkAtmospherePreset;
  qualityPreset?: ParkQualityPreset;
  onDistrictChange?: (zoneId: string, name: string, subtitle: string) => void;
  onNearbyLandmarkChange?: (landmark: InteractiveLandmarkDef | null) => void;
  // Advanced dynamic time-of-day, lighting, movement & audio
  timeConfig?: ParkTimeConfig;
  timePreviewPreset?: TimeOfDayPreset | null;
  movementSpeed?: number;
  cameraSensitivity?: number;
  envAudioEnabled?: boolean;
  envAudioVolume?: number;
  globalMuted?: boolean;
  guidedNavTargetZone?: ParkZoneId | null;
  guidedNavActive?: boolean;
  guidedNavRecalcSeq?: number;
  onGuidedNavUpdate?: (info: {
    active: boolean;
    targetZone: ParkZoneId | null;
    remainingM: number;
    arrived: boolean;
    waypoints: { x: number; z: number }[];
  }) => void;
  onNearbyBenchChange?: (bench: ParkBenchDef | null) => void;
  sitCommandSeq?: { benchId: string | null; seq: number };
  onSittingChange?: (benchId: string | null) => void;
  onTimeSnapshot?: (snapshot: {
    formattedTime: string;
    phaseId: TimeOfDayPreset;
    phaseLabel: string;
    isNight: boolean;
    moonPhaseName: string;
    isPreviewActive: boolean;
  }) => void;
  // Startup progress & keep-alive lifecycle
  isActive?: boolean;
  onLoadProgress?: (stage: { progress: number; label: string; ready: boolean }) => void;
  onContextLostRecoveryNeeded?: () => void;
}

const EYE_HEIGHT = 1.68;
const DEFAULT_WALK_SPEED = 1.6;
const BRISK_WALK_SPEED = 2.8;
const WALK_LOD_DIST = 46;
const WALK_LOD_DIST_SQ = WALK_LOD_DIST * WALK_LOD_DIST;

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

// Static sky dome replaced by dynamic GLSL SkySunMoonController in src/lib/parkLighting3D.ts

/** Build the vast 760m × 760m undulating park terrain blending manicured lawns, meadows, water beds & distant wooded hills. */
function buildParkTerrain(textures: GardenTextureSet, segs = 128): THREE.Mesh {
  const size = EXPANDED_TERRAIN_SIZE;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = parkGroundHeightAt(x, z);
    pos.setY(i, y);

    // Tile grass texture crisply across the expanded 760m landscape
    uvs.setXY(i, x * 0.22, z * 0.22);

    const r = Math.hypot(x, z);
    const outer = THREE.MathUtils.clamp((r - 92) / 140, 0, 1);
    // Subtle darker moss tint inside the West woodland grove & Woodland Reserve
    const woodland = THREE.MathUtils.clamp(((-x - 28) / 48) * (1 - Math.abs(z) / 88), 0, 1);
    // Warm sunlit Pollinator Meadow tone in SE quadrant
    const meadowGlow = THREE.MathUtils.clamp(1 - Math.hypot(x - 108, z - 112) / 48, 0, 1);
    const inLake = isPointInLake(x, z, 2.5);
    const inCreek = isPointInCreek(x, z, 1.8);
    const patch = Math.sin(x * 0.06 + z * 0.05) * 0.04;

    if (inLake || inCreek) {
      // Natural earthy wet sand/pebble lakebed & streambed color
      col.setRGB(0.42, 0.43, 0.36);
    } else {
      col.setRGB(
        THREE.MathUtils.clamp(0.75 - outer * 0.1 - woodland * 0.09 + meadowGlow * 0.07 + patch, 0.42, 0.9),
        THREE.MathUtils.clamp(0.81 - outer * 0.09 - woodland * 0.07 + meadowGlow * 0.04 + patch, 0.48, 0.93),
        THREE.MathUtils.clamp(0.67 - outer * 0.09 - woodland * 0.06 - meadowGlow * 0.04, 0.38, 0.82),
      );
    }
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: textures.grassMap,
    bumpMap: textures.grassBump,
    bumpScale: 0.04,
    vertexColors: true,
    roughness: 0.97,
    metalness: 0,
    envMapIntensity: 0.14,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'park-terrain';
  return mesh;
}

/** Build a single terrain-conforming path ribbon mesh with compacted shoulder bevels and deterministic layering. */
function buildSinglePathRibbon(
  path: ParkPathDef,
  mat: THREE.Material,
  baseElev = 0.04,
): THREE.Mesh {
  const pts = path.closed ? [...path.points, path.points[0]] : path.points;
  const cols = 6; // skirt + shoulder + crowned deck + shoulder + skirt
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let runLen = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    if (i > 0) runLen += Math.hypot(p.x - prev.x, p.z - prev.z);

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    const nx = -tz;
    const nz = tx;

    for (let j = 0; j <= cols; j += 1) {
      let off: number;
      let elev: number;
      let uCoord: number;

      if (j === 0 || j === cols) {
        // Outer tapered skirt tucked cleanly beneath lawn edges so terrain triangles never poke through
        const sign = j === 0 ? -1 : 1;
        off = sign * (path.halfWidth + 0.08);
        elev = -0.024;
        uCoord = j === 0 ? 0 : path.halfWidth * 0.9;
      } else {
        const innerS = (j - 1) / (cols - 2); // 0..1 across walkable path width
        off = (innerS - 0.5) * 2 * (path.halfWidth * 0.96);
        const crown = Math.sin(innerS * Math.PI) * 0.02;
        elev = baseElev + crown;
        uCoord = innerS * (path.halfWidth * 0.9);
      }

      const vx = p.x + nx * off;
      const vz = p.z + nz * off;
      const vy = walkSurfaceHeightAt(vx, vz) + elev;
      positions.push(vx, vy, vz);
      uvs.push(uCoord, runLen * 0.35);
    }
  }

  const row = cols + 1;
  for (let i = 0; i < pts.length - 1; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Verify normals point upward (+Y); flip winding if reversed
  const nAttr = geo.attributes.normal;
  let nySum = 0;
  for (let i = 0; i < nAttr.count; i += 1) nySum += nAttr.getY(i);
  if (nySum < 0) {
    const idx = geo.index!;
    for (let i = 0; i < idx.count; i += 3) {
      const tmp = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, tmp);
    }
    idx.needsUpdate = true;
    geo.computeVertexNormals();
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = `path-${path.id}`;
  return mesh;
}

/** Build the complete connected walkway network with clean compacted gravel and crushed stone surfaces. */
function buildParkPathNetwork(textures: GardenTextureSet): THREE.Group {
  const group = new THREE.Group();
  const gravelMat = new THREE.MeshStandardMaterial({
    color: '#B5AB9A',
    map: textures.gravelMap,
    bumpMap: textures.gravelBump,
    bumpScale: 0.032,
    roughness: 0.95,
    metalness: 0,
    envMapIntensity: 0.14,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const compactedStoneMat = new THREE.MeshStandardMaterial({
    color: '#A1998C',
    map: textures.gravelMap,
    bumpMap: textures.gravelBump,
    bumpScale: 0.028,
    roughness: 0.93,
    metalness: 0,
    envMapIntensity: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // Deterministic elevation layering prevents Z-fighting where park paths meet
  const elevById: Record<string, number> = {
    'avenue-south': 0.058,
    'outer-loop': 0.052,
    'cross-ew': 0.047,
    'candle-walk': 0.044,
    'avenue-north': 0.043,
    'sanctuary-spur': 0.039,
    'lawn-link': 0.036,
    'woodland-trail': 0.034,
  };

  for (const path of PARK_PATHS) {
    const mat = path.material === 'stone' || path.material === 'earth' ? compactedStoneMat : gravelMat;
    group.add(buildSinglePathRibbon(path, mat, elevById[path.id] ?? 0.042));
  }

  return group;
}

/**
 * Build all 14 raised organic flower beds across the park with realistic dark soil,
 * stone or timber edging, rounded bark mulch nuggets, and creeping ground cover.
 */
function buildFlowerBeds(textures: GardenTextureSet): THREE.Group {
  const bedsGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#918B7E',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.03,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.16,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: '#735B44',
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.025,
    roughness: 0.89,
    metalness: 0,
    envMapIntensity: 0.14,
  });

  const rings = 5;
  const segs = 36;

  GARDEN_BEDS.forEach((bed, bedIdx) => {
    const rng = createRng(7000 + bedIdx * 97);
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const cy = soilSurfaceHeightAt(bed.centerX, bed.centerZ);
    positions.push(bed.centerX, cy, bed.centerZ);
    uvs.push(0.5, 0.5);

    for (let r = 1; r <= rings; r += 1) {
      const frac = (r / rings) * 0.965;
      for (let i = 0; i <= segs; i += 1) {
        const theta = (i / segs) * Math.PI * 2;
        const pt = sampleBedEdge(bed, theta, frac);
        const y =
          r === rings
            ? parkGroundHeightAt(pt.x, pt.z) - 0.025
            : soilSurfaceHeightAt(pt.x, pt.z) + (rng() - 0.5) * 0.008;
        positions.push(pt.x, y, pt.z);
        uvs.push(0.5 + (pt.x - bed.centerX) * 0.24, 0.5 + (pt.z - bed.centerZ) * 0.24);
      }
    }

    const row = segs + 1;
    for (let i = 0; i < segs; i += 1) {
      indices.push(0, 1 + i + 1, 1 + i);
    }
    for (let r = 1; r < rings; r += 1) {
      const startA = 1 + (r - 1) * row;
      const startB = 1 + r * row;
      for (let i = 0; i < segs; i += 1) {
        const a = startA + i;
        const b = a + 1;
        const c = startB + i;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const soilGeo = new THREE.BufferGeometry();
    soilGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    soilGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    soilGeo.setIndex(indices);
    soilGeo.computeVertexNormals();

    const soilMat = new THREE.MeshStandardMaterial({
      color: bed.zone === 'established' ? '#BFA992' : bed.zone === 'woodland' ? '#9C856E' : '#B29B84',
      map: textures.soilMap,
      bumpMap: textures.soilBump,
      bumpScale: 0.045,
      roughness: 0.97,
      metalness: 0,
      envMapIntensity: 0.12,
    });

    const soilMesh = new THREE.Mesh(soilGeo, soilMat);
    soilMesh.receiveShadow = true;
    soilMesh.userData.isSoilBed = true;
    soilMesh.userData.bedId = bed.id;
    bedsGroup.add(soilMesh);

    // Continuous, gap-free stone curbing or timber sleepers rising slightly above contained soil
    const edgeCount = bed.edging === 'stone' ? 30 : 24;
    for (let i = 0; i < edgeCount; i += 1) {
      const theta = (i / edgeCount) * Math.PI * 2;
      const pt = sampleBedEdge(bed, theta, 0.985);
      const nextPt = sampleBedEdge(bed, ((i + 1) / edgeCount) * Math.PI * 2, 0.985);
      const midX = (pt.x + nextPt.x) * 0.5;
      const midZ = (pt.z + nextPt.z) * 0.5;
      const y = parkGroundHeightAt(midX, midZ);
      const segLen = Math.hypot(nextPt.x - pt.x, nextPt.z - pt.z);
      const yaw = Math.atan2(nextPt.x - pt.x, nextPt.z - pt.z);

      if (bed.edging === 'stone') {
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.175, Math.max(0.32, segLen * 1.18)),
          stoneMat,
        );
        curb.position.set(midX, y + 0.058, midZ);
        curb.rotation.set((rng() - 0.5) * 0.015, yaw, (rng() - 0.5) * 0.015);
        curb.castShadow = false;
        curb.receiveShadow = true;
        bedsGroup.add(curb);
      } else {
        const sleeper = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.175, Math.max(0.36, segLen * 1.18)),
          timberMat,
        );
        sleeper.position.set(midX, y + 0.058, midZ);
        sleeper.rotation.y = yaw;
        sleeper.receiveShadow = true;
        bedsGroup.add(sleeper);
      }
    }

    // Scattered rounded organic bark mulch nuggets & subtle river pebbles strictly inside soil beds
    const chipGeo = new THREE.DodecahedronGeometry(0.032, 0);
    const chipMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.98,
      metalness: 0,
      envMapIntensity: 0.08,
    });
    const chipCount = 26;
    const chips = new THREE.InstancedMesh(chipGeo, chipMat, chipCount);
    chips.receiveShadow = true;
    const chipDummy = new THREE.Object3D();
    const chipCol = new THREE.Color();
    for (let c = 0; c < chipCount; c += 1) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * 0.8;
      const pt = sampleBedEdge(bed, ang, dist);
      const sy = soilSurfaceHeightAt(pt.x, pt.z);
      chipDummy.position.set(pt.x, sy + 0.005, pt.z);
      chipDummy.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI, (rng() - 0.5) * 0.3);
      const isPebble = c % 6 === 0;
      chipDummy.scale.set(
        isPebble ? 0.72 + rng() * 0.42 : 1.0 + rng() * 0.75,
        isPebble ? 0.58 + rng() * 0.25 : 0.34 + rng() * 0.16,
        isPebble ? 0.65 + rng() * 0.4 : 0.65 + rng() * 0.5,
      );
      chipDummy.updateMatrix();
      chips.setMatrixAt(c, chipDummy.matrix);
      if (isPebble) {
        chipCol.setHSL(0.09, 0.07 + rng() * 0.06, 0.34 + rng() * 0.09, THREE.SRGBColorSpace);
      } else {
        chipCol.setHSL(0.065 + (rng() - 0.5) * 0.02, 0.28 + rng() * 0.12, 0.15 + rng() * 0.09, THREE.SRGBColorSpace);
      }
      chips.setColorAt(c, chipCol);
    }
    chips.instanceMatrix.needsUpdate = true;
    if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
    bedsGroup.add(chips);
  });

  return bedsGroup;
}

/**
 * Procedural 256×256 alpha-cutout botanical leaf-cluster texture.
 * Drawn in bright neutral-sage values so per-instance SRGB tints drive oak, birch, and maple hues naturally.
 */
let cachedLeafClusterCanvas: HTMLCanvasElement | null = null;

function createLeafClusterTexture(maxAniso: number): THREE.CanvasTexture {
  if (!cachedLeafClusterCanvas) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      const rng = createRng(4077);
      const cx = size * 0.5;
      const cy = size * 0.5;

      // Fine inner twig stems so cards look genuinely botanical close up
      ctx.strokeStyle = 'rgba(92, 82, 66, 0.9)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let t = 0; t < 6; t += 1) {
        const ang = (t / 6) * Math.PI * 2 + (rng() - 0.5) * 0.4;
        const len = 42 + rng() * 34;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
        ctx.stroke();
      }

      // Layered oval/pointed leaf blades with soft inner self-shadow and sunlit outer tips
      const leafCount = 62;
      for (let i = 0; i < leafCount; i += 1) {
        const ring = i < 24 ? 0.12 + rng() * 0.42 : 0.36 + rng() * 0.48;
        const ang = rng() * Math.PI * 2;
        const dist = ring * size * 0.41;
        const lx = cx + Math.cos(ang) * dist;
        const ly = cy + Math.sin(ang) * dist;
        const lw = 11 + rng() * 11;
        const lh = 21 + rng() * 18;
        const rot = ang + Math.PI * 0.5 + (rng() - 0.5) * 0.95;

        // Bright neutral-warm shading (darker inside cluster, sunlit toward rim)
        const lum = Math.round(148 + ring * 82 + (rng() - 0.5) * 26);
        const r = Math.min(252, lum - 6);
        const g = Math.min(255, lum + 10);
        const b = Math.max(95, lum - 20);

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.moveTo(0, -lh * 0.55);
        ctx.bezierCurveTo(lw * 0.95, -lh * 0.18, lw * 0.85, lh * 0.35, 0, lh * 0.55);
        ctx.bezierCurveTo(-lw * 0.85, lh * 0.35, -lw * 0.95, -lh * 0.18, 0, -lh * 0.55);
        ctx.closePath();
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fill();

        // Subtle central leaf vein
        ctx.strokeStyle = `rgba(${Math.max(70, r - 35)},${Math.max(85, g - 35)},${Math.max(60, b - 30)},0.45)`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -lh * 0.4);
        ctx.lineTo(0, lh * 0.44);
        ctx.stroke();
        ctx.restore();
      }
    }
    cachedLeafClusterCanvas = canvas;
  }

  const tex = new THREE.CanvasTexture(cachedLeafClusterCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-performance two-tier instanced forest across the entire ~340m landscape:
 * 88 hero/midground trees (oak, birch, maple) with multi-branch bark trunks + feathery alpha-cutout leaf sprays,
 * plus ~180 distant rolling woodland ridge trees keeping the horizon natural and vast.
 */
function buildParkTreeForest(textures: GardenTextureSet, leafClusterTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();
  group.name = 'park-forest';

  const rng = createRng(8844);

  // 1. Hero & Midground Trunks (InstancedMesh, supports oak/maple dark bark + birch pale bark)
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.29, 3.6, 8);
  trunkGeo.translate(0, 1.75, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: textures.barkMap,
    bumpMap: textures.barkBump,
    bumpScale: 0.032,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.12,
  });

  // Total branches = 1 main trunk + 3 tilted primary branches per hero tree
  const branchCount = PARK_TREES.length * 4;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, branchCount);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;

  // 2. Hero & Midground Curved Alpha-Cutout Leaf Spray Cards (soft feathered botanical canopies)
  const canopyGeo = new THREE.PlaneGeometry(2.45, 2.3, 2, 2);
  const cp = canopyGeo.attributes.position;
  for (let i = 0; i < cp.count; i += 1) {
    const vx = cp.getX(i);
    const vy = cp.getY(i);
    const dome = -0.22 * (vx * vx * 0.65 + vy * vy * 0.65);
    cp.setZ(i, dome);
  }
  canopyGeo.computeVertexNormals();

  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: leafClusterTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.09,
  });

  const clustersPerTree = 21;
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, PARK_TREES.length * clustersPerTree);
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const baseCol = new THREE.Color();
  const baseHsl = { h: 0, s: 0, l: 0 };
  const tempCol = new THREE.Color();
  const barkCol = new THREE.Color();

  let tIdx = 0;
  let cIdx = 0;

  for (const tree of PARK_TREES) {
    const gy = parkGroundHeightAt(tree.x, tree.z) - 0.12;
    const hScale = tree.scale * (tree.variant === 'birch' ? 1.15 : 1.0);
    const wScale = tree.scale * (tree.variant === 'birch' ? 0.68 : tree.variant === 'maple' ? 0.92 : 1.04);

    // Main trunk
    dummy.position.set(tree.x, gy, tree.z);
    dummy.rotation.set((rng() - 0.5) * 0.06, rng() * Math.PI * 2, (rng() - 0.5) * 0.06);
    dummy.scale.set(wScale * 0.85, hScale, wScale * 0.85);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(tIdx, dummy.matrix);

    if (tree.variant === 'birch') {
      barkCol.set('#B7B0A1');
    } else if (tree.variant === 'maple') {
      barkCol.set('#5C4D3E');
    } else {
      barkCol.set('#524234');
    }
    trunkInst.setColorAt(tIdx, barkCol);
    tIdx += 1;

    // 3 primary ascending limbs
    for (let b = 0; b < 3; b += 1) {
      const ang = (b / 3) * Math.PI * 2 + rng() * 0.8;
      dummy.position.set(tree.x, gy + 2.35 * hScale, tree.z);
      dummy.rotation.set(0.42 + rng() * 0.25, ang, (rng() - 0.5) * 0.25);
      dummy.scale.set(wScale * 0.34, hScale * 0.68, wScale * 0.34);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(tIdx, dummy.matrix);
      trunkInst.setColorAt(tIdx, barkCol);
      tIdx += 1;
    }

    baseCol.set(tree.tint);
    baseCol.getHSL(baseHsl, THREE.SRGBColorSpace);

    // 21 layered curved leaf-spray cards forming natural airy oak/birch/maple crowns
    for (let k = 0; k < clustersPerTree; k += 1) {
      const layer = k < 5 ? 2 : k < 13 ? 1 : 0; // upper crown, mid ring, lower skirts
      const ang = (k / (layer === 2 ? 5 : 8)) * Math.PI * 2 + rng() * 0.65 + layer * 0.9;
      const maxSpread = tree.variant === 'birch' ? 1.45 : tree.variant === 'maple' ? 2.05 : 2.35;
      const spread = (layer === 2 ? 0.18 + rng() * 0.62 : layer === 1 ? 0.78 + rng() * 0.92 : 0.95 + rng() * 1.05) * (maxSpread / 2.2) * wScale;
      const cx = tree.x + Math.cos(ang) * spread;
      const cz = tree.z + Math.sin(ang) * spread;
      const cy =
        gy +
        (layer === 2
          ? (4.95 + rng() * 0.85) * hScale
          : layer === 1
            ? (3.95 + rng() * 0.95) * hScale
            : (3.05 + rng() * 0.75) * hScale);
      const cs = (layer === 2 ? 1.08 + rng() * 0.28 : 0.95 + rng() * 0.42) * (tree.variant === 'birch' ? 0.88 : 1.06) * tree.scale;
      dummy.position.set(cx, cy, cz);
      // Mix tilted horizontal boughs and steeper cross-cards so canopy reads full from both eye level and aerial views
      const tiltX = k % 3 === 0 ? -Math.PI * 0.36 + (rng() - 0.5) * 0.45 : (rng() - 0.5) * 1.05;
      const tiltZ = (rng() - 0.5) * 0.75;
      dummy.rotation.set(tiltX, ang + Math.PI * 0.5 + (rng() - 0.5) * 0.9, tiltZ);
      dummy.scale.set(cs * (0.94 + rng() * 0.24), cs * (0.92 + rng() * 0.22), cs);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(cIdx, dummy.matrix);

      // Sunlit outer/upper sprays slightly warmer olive; lower inner sprays deeper forest shadow
      const shade = layer === 2 ? 0.055 : layer === 1 ? 0.015 : -0.04;
      tempCol.setHSL(
        baseHsl.h + (rng() - 0.5) * 0.028,
        THREE.MathUtils.clamp(baseHsl.s + (rng() - 0.5) * 0.09 + 0.04, 0, 1),
        THREE.MathUtils.clamp(baseHsl.l + shade + (rng() - 0.5) * 0.035, 0.14, 0.38),
        THREE.SRGBColorSpace,
      );
      canopyInst.setColorAt(cIdx, tempCol);
      cIdx += 1;
    }
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  if (trunkInst.instanceColor) trunkInst.instanceColor.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  group.add(trunkInst);
  group.add(canopyInst);

  // 3. Distant Horizon Woodland Rings (ultra-low-poly 2-call LOD forest wrapping r = 68m..145m)
  const distantSpots: { x: number; z: number; s: number }[] = [];
  for (let i = 0; i < 185; i += 1) {
    const ang = (i / 185) * Math.PI * 2 + (rng() - 0.5) * 0.09;
    const rad = 70 + rng() * 68;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    // Leave a natural welcoming horizon opening behind the entrance approach lane
    if (z > 58 && Math.abs(x) < 16) continue;
    distantSpots.push({ x, z, s: 1.45 + rng() * 1.4 });
  }

  const dTrunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 4.2, 5);
  dTrunkGeo.translate(0, 2.0, 0);
  const dTrunkMat = new THREE.MeshStandardMaterial({ color: '#4E4134', roughness: 0.96, envMapIntensity: 0.08 });
  const dTrunks = new THREE.InstancedMesh(dTrunkGeo, dTrunkMat, distantSpots.length);

  const dCrownGeo = new THREE.PlaneGeometry(5.8, 5.2, 1, 1);
  const dCrownMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: leafClusterTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.08,
  });
  const dCardsPerTree = 3;
  const dCrowns = new THREE.InstancedMesh(dCrownGeo, dCrownMat, distantSpots.length * dCardsPerTree);

  distantSpots.forEach((ds, idx) => {
    const gy = parkGroundHeightAt(ds.x, ds.z) - 0.25;
    dummy.position.set(ds.x, gy, ds.z);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(ds.s * 0.72, ds.s * 0.92, ds.s * 0.72);
    dummy.updateMatrix();
    dTrunks.setMatrixAt(idx, dummy.matrix);

    const baseL = 0.16 + rng() * 0.08;
    const baseH = 0.275 + (rng() - 0.5) * 0.04;
    const baseS = 0.26 + rng() * 0.1;

    for (let k = 0; k < dCardsPerTree; k += 1) {
      const cardY = gy + (4.2 + k * 0.78) * ds.s;
      const yaw = (k / dCardsPerTree) * Math.PI + rng() * 0.35;
      dummy.position.set(ds.x + (rng() - 0.5) * 0.8 * ds.s, cardY, ds.z + (rng() - 0.5) * 0.8 * ds.s);
      dummy.rotation.set((rng() - 0.5) * 0.28, yaw, (rng() - 0.5) * 0.18);
      const cw = ds.s * (0.95 + rng() * 0.32 - k * 0.08);
      dummy.scale.set(cw, cw * (0.86 + rng() * 0.2), cw);
      dummy.updateMatrix();
      dCrowns.setMatrixAt(idx * dCardsPerTree + k, dummy.matrix);

      tempCol.setHSL(baseH, baseS, Math.min(0.32, baseL + k * 0.025), THREE.SRGBColorSpace);
      dCrowns.setColorAt(idx * dCardsPerTree + k, tempCol);
    }
  });
  dTrunks.instanceMatrix.needsUpdate = true;
  dCrowns.instanceMatrix.needsUpdate = true;
  if (dCrowns.instanceColor) dCrowns.instanceColor.needsUpdate = true;
  group.add(dTrunks);
  group.add(dCrowns);

  return group;
}

/** Scatter park grass tufts, shrubs, boulders, benches, and creeping ground cover organically. */
function buildLandscapeDetails(textures: GardenTextureSet): THREE.Group {
  const group = new THREE.Group();
  const rng = createRng(9911);

  // 1. Soft curved lawn grass clumps distributed broadly across the park (zero tufts on paths/beds)
  const bladeGeo = new THREE.PlaneGeometry(0.065, 0.22, 1, 2);
  bladeGeo.translate(0, 0.11, 0);
  const bp = bladeGeo.attributes.position;
  bp.setZ(0, 0.035);
  bp.setZ(1, 0.035);
  bladeGeo.computeVertexNormals();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.95,
    metalness: 0,
    envMapIntensity: 0.08,
    side: THREE.DoubleSide,
  });

  const tuftPositions: THREE.Vector3[] = [];
  for (let i = 0; i < 1650; i += 1) {
    const x = (rng() - 0.5) * 118;
    const z = (rng() - 0.5) * 124;
    if (isPointOnAnyParkPath(x, z, 0.72) || isPointOnPath(x, z, 0.72)) continue;
    let inBed = false;
    for (const bed of GARDEN_BEDS) {
      const dx = (x - bed.centerX) / (bed.radiusX * 1.22);
      const dz = (z - bed.centerZ) / (bed.radiusZ * 1.22);
      if (dx * dx + dz * dz < 1.0) {
        inBed = true;
        break;
      }
    }
    if (inBed) continue;
    let nearBench = false;
    for (const bDef of PARK_BENCHES) {
      if (Math.hypot(x - bDef.x, z - bDef.z) < (bDef.padRadius || 1.2) + 0.55) {
        nearBench = true;
        break;
      }
    }
    if (nearBench) continue;
    if (Math.hypot(x - 9.8, z - 17.5) < 2.6) continue;
    tuftPositions.push(new THREE.Vector3(x, parkGroundHeightAt(x, z) - 0.015, z));
  }

  const inst = new THREE.InstancedMesh(bladeGeo, bladeMat, tuftPositions.length * 2);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let idx = 0;
  for (const p of tuftPositions) {
    for (let b = 0; b < 2; b += 1) {
      dummy.position.set(p.x + (rng() - 0.5) * 0.16, p.y, p.z + (rng() - 0.5) * 0.16);
      dummy.rotation.set(0.2 + (rng() - 0.5) * 0.35, (b / 2) * Math.PI + rng() * 0.8, (rng() - 0.5) * 0.25);
      const sc = 0.7 + rng() * 0.95;
      dummy.scale.set(sc, sc * (0.75 + rng() * 0.55), sc);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      c.setHSL(0.24 + (rng() - 0.5) * 0.04, 0.32 + rng() * 0.12, 0.24 + rng() * 0.1, THREE.SRGBColorSpace);
      inst.setColorAt(idx, c);
      idx += 1;
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);

  // 2. All 10 natural oak & cast-iron park benches
  const padMat = new THREE.MeshStandardMaterial({
    color: '#A1998C',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.025,
    roughness: 0.91,
    metalness: 0,
    envMapIntensity: 0.16,
  });
  for (const bDef of PARK_BENCHES) {
    const gy = parkGroundHeightAt(bDef.x, bDef.z);
    if (bDef.hasPad && bDef.padRadius) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(bDef.padRadius - 0.1, bDef.padRadius, 0.06, 18), padMat);
      pad.position.set(bDef.x, gy + 0.02, bDef.z);
      pad.receiveShadow = true;
      group.add(pad);
    }
    const bench = buildGardenBench(textures);
    bench.position.set(bDef.x, gy + (bDef.hasPad ? 0.045 : 0.0), bDef.z);
    bench.rotation.y = bDef.rotationY;
    group.add(bench);
  }

  // 3. Natural scattered boulders & rocks
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#868276',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.035,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.16,
  });
  const rockSpots = [
    { x: -10.1, z: -1.6, s: 0.42 },
    { x: -10.6, z: -1.1, s: 0.28 },
    { x: 10.8, z: -7.8, s: 0.36 },
    { x: -29.5, z: 6.5, s: 0.55 },
    { x: -45.5, z: -5.2, s: 0.62 },
    { x: -39.5, z: -18.5, s: 0.48 },
    { x: 20.8, z: -40.2, s: 0.5 },
    { x: 32.2, z: -37.0, s: 0.44 },
    { x: 40.2, z: -6.5, s: 0.52 },
    { x: -13.2, z: 45.2, s: 0.45 },
    { x: 13.5, z: 45.5, s: 0.42 },
  ];
  for (const r of rockSpots) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r.s, 1), rockMat);
    rock.position.set(r.x, parkGroundHeightAt(r.x, r.z) + r.s * 0.25, r.z);
    rock.scale.set(1.25 + rng() * 0.35, 0.58 + rng() * 0.2, 0.95 + rng() * 0.3);
    rock.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.4);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // 4. Leafy ornamental shrubs framing entrance wings, outer memorial perimeter, woodland undergrowth & sanctuary
  const shrubSpots = [
    // Flanking entrance wall
    { x: -8.6, z: 49.4, s: 1.25, tint: '#2D4527' },
    { x: -6.8, z: 49.2, s: 0.98, tint: '#364E2F' },
    { x: 6.8, z: 49.2, s: 1.05, tint: '#2E4628' },
    { x: 8.8, z: 49.4, s: 1.28, tint: '#334B2D' },
    // Outer backdrop behind Central Memorial terrace (keeps circular stone terrace completely open)
    { x: -7.4, z: -18.2, s: 1.32, tint: '#2B4226' },
    { x: -5.4, z: -19.8, s: 0.96, tint: '#364D2F' },
    { x: 5.4, z: -19.8, s: 0.98, tint: '#334B2D' },
    { x: 7.4, z: -18.2, s: 1.3, tint: '#2D4427' },
    // Quiet perimeter corners outside flower beds
    { x: -11.0, z: -4.8, s: 1.22, tint: '#2C4327' },
    { x: -9.6, z: -6.2, s: 1.05, tint: '#364D2F' },
    { x: 10.6, z: -6.6, s: 1.2, tint: '#2C4427' },
    // Community & woodland undergrowth
    { x: -16.8, z: 24.5, s: 1.3, tint: '#2F4628' },
    { x: 17.6, z: 25.6, s: 1.28, tint: '#344B2D' },
    { x: -31.5, z: 19.5, s: 1.25, tint: '#2B4125' },
    { x: -39.5, z: 10.2, s: 1.38, tint: '#293F24' },
    { x: -48.0, z: 2.2, s: 1.4, tint: '#2F4628' },
    { x: -33.2, z: -10.5, s: 1.25, tint: '#32492C' },
    { x: -40.5, z: -20.5, s: 1.38, tint: '#2B4226' },
    // Quiet Sanctuary & reflection basin edges
    { x: 18.8, z: -41.5, s: 1.28, tint: '#2E4628' },
    { x: 33.0, z: -40.5, s: 1.32, tint: '#344B2D' },
    { x: 31.2, z: -28.0, s: 1.15, tint: '#2E4628' },
  ];
  shrubSpots.forEach((sh, i) => {
    const shrub = buildGardenShrub(500 + i * 29, sh.s, sh.tint);
    shrub.position.set(sh.x, parkGroundHeightAt(sh.x, sh.z), sh.z);
    group.add(shrub);
  });

  // 5. Subtle low creeping ground-cover leaf clusters around outer bed edging (kept clear of pathways)
  const gcGeo = new THREE.CircleGeometry(0.072, 6);
  gcGeo.rotateX(-Math.PI * 0.5);
  const gcMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.08,
    side: THREE.DoubleSide,
  });
  const gcSpots: { x: number; z: number }[] = [];
  GARDEN_BEDS.forEach((bed, bi) => {
    for (let i = 0; i < 12; i += 1) {
      if ((i + bi) % 3 === 0) continue;
      const theta = (i / 12) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const edgePt = sampleBedEdge(bed, theta, 1.05 + rng() * 0.07);
      if (isPointOnAnyParkPath(edgePt.x, edgePt.z, 0.55) || isPointOnPath(edgePt.x, edgePt.z, 0.55)) continue;
      gcSpots.push(edgePt);
    }
  });
  const gcInst = new THREE.InstancedMesh(gcGeo, gcMat, gcSpots.length * 3);
  const gcDummy = new THREE.Object3D();
  const gcColor = new THREE.Color();
  let gcIdx = 0;
  for (const pt of gcSpots) {
    const gy = parkGroundHeightAt(pt.x, pt.z) + 0.02;
    for (let l = 0; l < 3; l += 1) {
      gcDummy.position.set(pt.x + (rng() - 0.5) * 0.16, gy + rng() * 0.02, pt.z + (rng() - 0.5) * 0.16);
      gcDummy.rotation.set((rng() - 0.5) * 0.3, rng() * Math.PI, (rng() - 0.5) * 0.3);
      const s = 0.65 + rng() * 0.55;
      gcDummy.scale.set(s * 1.12, 1, s);
      gcDummy.updateMatrix();
      gcInst.setMatrixAt(gcIdx, gcDummy.matrix);
      gcColor.setHSL(0.26 + (rng() - 0.5) * 0.04, 0.36 + rng() * 0.12, 0.15 + rng() * 0.08, THREE.SRGBColorSpace);
      gcInst.setColorAt(gcIdx, gcColor);
      gcIdx += 1;
    }
  }
  gcInst.instanceMatrix.needsUpdate = true;
  if (gcInst.instanceColor) gcInst.instanceColor.needsUpdate = true;
  group.add(gcInst);

  // 6. Sparingly placed bronze path bollards at entrance plaza & central memorial terrace
  const bollardCoords = [
    { x: -3.2, z: 54.5 },
    { x: 3.2, z: 54.5 },
    { x: -3.4, z: 42.0 },
    { x: 3.4, z: 42.0 },
    { x: -4.2, z: -7.2 },
    { x: 4.2, z: -7.2 },
  ];
  for (const bc of bollardCoords) {
    const b = buildPathBollard();
    b.position.set(bc.x, parkGroundHeightAt(bc.x, bc.z), bc.z);
    group.add(b);
  }

  return group;
}

/** Lightweight distant flower LOD proxy (stem + simple colored bloom cluster) for flowers > 46m away. */
function buildFlowerLodProxy(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.025, 0.45, 5),
    new THREE.MeshStandardMaterial({ color: '#3C5930', roughness: 0.9, envMapIntensity: 0.1 }),
  );
  stem.position.y = 0.22;
  g.add(stem);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 7, 5),
    new THREE.MeshStandardMaterial({ color: colorHex || '#B25C68', roughness: 0.85, envMapIntensity: 0.15 }),
  );
  head.position.y = 0.46;
  head.scale.y = 0.68;
  g.add(head);
  return g;
}

export function MemorialGarden3D({
  plants,
  selectedPlantId,
  placementMode,
  placementSpecies,
  placementVarietyId,
  placementColorHex,
  preferredBedId,
  plantingAnimation,
  viewMode,
  walkPerspective,
  moveInputRef,
  resetCameraSignal,
  findOpenSpotSignal = 0,
  zoomSignal,
  focusZoneSignal,
  approachBedSignal,
  reducedMotion,
  onSelectPlant,
  onNearbyBedChange,
  onPlayerPositionChange,
  onBedClickedInWalk,
  onPlacementChange,
  onPlantAnimationComplete,
  onWebGLUnavailable,
  candles = [],
  candleVarieties = DEFAULT_CANDLE_VARIETIES,
  lockedHolderIds,
  selectedCandleId = null,
  candleSelectHolderMode = false,
  selectedCandleHolderId = null,
  previewCandleType = 'ivory_white',
  activeCandleIgnition = null,
  focusCandleTerraceSignal = 0,
  controlsPaused = false,
  onNearbyCandleTerraceChange,
  onSelectCandle,
  onSelectCandleHolder,
  onCandleIgnitionComplete,
  onCandleTerraceClickedInWalk,
  atmospherePreset = 'day',
  qualityPreset = 'high',
  onDistrictChange,
  onNearbyLandmarkChange,
  timeConfig = DEFAULT_PARK_TIME_CONFIG,
  timePreviewPreset = null,
  movementSpeed = DEFAULT_WALK_SPEED,
  cameraSensitivity = 1.0,
  envAudioEnabled = false,
  envAudioVolume = 0.45,
  globalMuted = false,
  guidedNavTargetZone = null,
  guidedNavActive = false,
  guidedNavRecalcSeq = 0,
  onGuidedNavUpdate,
  onNearbyBenchChange,
  sitCommandSeq,
  onSittingChange,
  onTimeSnapshot,
  isActive = true,
  onLoadProgress,
  onContextLostRecoveryNeeded,
}: MemorialGarden3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    plants,
    selectedPlantId,
    placementMode,
    placementSpecies,
    placementVarietyId,
    placementColorHex,
    preferredBedId,
    plantingAnimation,
    viewMode,
    walkPerspective,
    reducedMotion,
    onSelectPlant,
    onNearbyBedChange,
    onPlayerPositionChange,
    onBedClickedInWalk,
    onPlacementChange,
    onPlantAnimationComplete,
    onWebGLUnavailable,
    candles,
    candleVarieties,
    lockedHolderIds,
    selectedCandleId,
    candleSelectHolderMode,
    selectedCandleHolderId,
    previewCandleType,
    activeCandleIgnition,
    controlsPaused,
    onNearbyCandleTerraceChange,
    onSelectCandle,
    onSelectCandleHolder,
    onCandleIgnitionComplete,
    onCandleTerraceClickedInWalk,
    atmospherePreset,
    qualityPreset,
    onDistrictChange,
    onNearbyLandmarkChange,
    timeConfig,
    timePreviewPreset,
    movementSpeed,
    cameraSensitivity,
    envAudioEnabled,
    envAudioVolume,
    globalMuted,
    guidedNavTargetZone,
    guidedNavActive,
    onGuidedNavUpdate,
    onNearbyBenchChange,
    onSittingChange,
    onTimeSnapshot,
    isActive,
    onLoadProgress,
    onContextLostRecoveryNeeded,
  });
  propsRef.current = {
    plants,
    selectedPlantId,
    placementMode,
    placementSpecies,
    placementVarietyId,
    placementColorHex,
    preferredBedId,
    plantingAnimation,
    viewMode,
    walkPerspective,
    reducedMotion,
    onSelectPlant,
    onNearbyBedChange,
    onPlayerPositionChange,
    onBedClickedInWalk,
    onPlacementChange,
    onPlantAnimationComplete,
    onWebGLUnavailable,
    candles,
    candleVarieties,
    lockedHolderIds,
    selectedCandleId,
    candleSelectHolderMode,
    selectedCandleHolderId,
    previewCandleType,
    activeCandleIgnition,
    controlsPaused,
    onNearbyCandleTerraceChange,
    onSelectCandle,
    onSelectCandleHolder,
    onCandleIgnitionComplete,
    onCandleTerraceClickedInWalk,
    atmospherePreset,
    qualityPreset,
    onDistrictChange,
    onNearbyLandmarkChange,
    timeConfig,
    timePreviewPreset,
    movementSpeed,
    cameraSensitivity,
    envAudioEnabled,
    envAudioVolume,
    globalMuted,
    guidedNavTargetZone,
    guidedNavActive,
    onGuidedNavUpdate,
    onNearbyBenchChange,
    onSittingChange,
    onTimeSnapshot,
    isActive,
    onLoadProgress,
    onContextLostRecoveryNeeded,
  };

  const engineRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    textures: GardenTextureSet;
    plantContainer: THREE.Group;
    plantGroups: Map<
      string,
      {
        root: THREE.Group;
        proxy: THREE.Group;
        hitMesh: THREE.Mesh;
        baseYaw: number;
        phase: number;
        plant: GardenPlant;
        wx: number;
        wz: number;
      }
    >;
    avatar: THREE.Group;
    avatarRig: ArticulatedAvatarRig;
    envAudio: EnvironmentAudioController;
    previewGroup: THREE.Group;
    previewMesh: THREE.Group | null;
    previewRing: THREE.Mesh;
    previewPin: THREE.Mesh;
    previewHitMesh: THREE.Mesh;
    hoverRing: THREE.Mesh;
    selectionRing: THREE.Mesh;
    trowel: THREE.Group;
    wateringCan: THREE.Group;
    soilHollow: THREE.Mesh;
    waterDrops: THREE.InstancedMesh;
    animSpecimen: THREE.Group | null;
    animStartMs: number;
    animActiveId: string | null;
    // Walk state
    playerPos: THREE.Vector3;
    playerVel: THREE.Vector2;
    walkYaw: number; // 0 looks North (-Z)
    walkPitch: number;
    walkPhase: number;
    thirdPersonDist: number;
    seatedBenchId: string | null;
    activeRoute: DestinationRoute | null;
    activeRouteWpIdx: number;
    // Smooth camera transition (for approach, zone jump, or overview)
    camGoalPos: THREE.Vector3 | null;
    camGoalTarget: THREE.Vector3 | null;
    useOrbitNow: () => boolean;
    requestRender: () => void;
    syncPlants: () => void;
    syncCandles: () => void;
    rebuildPreviewSpecimen: () => void;
    updatePreviewPos: (x: number, z: number, pinned?: boolean) => void;
    sitOnBench: (benchId: string | null) => void;
    startGuidedRoute: (zoneId: ParkZoneId | null) => void;
    teleportPlayerTo: (x: number, z: number, yaw: number) => void;
    lastPreviewCoords: { x: number; z: number };
    isPinned: boolean;
    candleGroundY: number;
    applyAtmosphere: (preset: ParkAtmospherePreset) => void;
    applyQuality: (preset: ParkQualityPreset) => void;
    setActive: (active: boolean) => void;
    markPlantsDirty: () => void;
    markCandlesDirty: () => void;
  } | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const deviceProfile = detectGardenDeviceProfile();
    const initialQuality = propsRef.current.qualityPreset || deviceProfile.defaultQuality;
    const emitProgress = (progress: number, label: string, ready = false) => {
      propsRef.current.onLoadProgress?.({ progress, label, ready });
    };
    emitProgress(0.12, 'Preparing sanctuary atmosphere');

    let disposed = false;
    let rafId = 0;
    let softGlTimerId = 0;
    let resizeRafId: number | null = null;
    let activeLoopRunning = false;
    let hydrationIdleHandle: IdleHandle | null = null;
    let hydrationDelayTimer: number | null = null;
    let cleanupRenderer: THREE.WebGLRenderer | null = null;
    let cleanupScene: THREE.Scene | null = null;
    let cleanupControls: OrbitControls | null = null;
    let cleanupPmrem: THREE.PMREMGenerator | null = null;
    let cleanupEnvTex: THREE.Texture | null = null;
    let cleanupTextures: GardenTextureSet | null = null;
    let cleanupSkySunMoon: SkySunMoonController | null = null;
    let cleanupParkLighting: ParkLightingController | null = null;
    let cleanupEnvAudio: EnvironmentAudioController | null = null;
    let cleanupLeafClusterTex: THREE.CanvasTexture | null = null;
    let cleanupSharedGlowTex: THREE.CanvasTexture | null = null;
    let cleanupGuideLineGeo: THREE.BufferGeometry | null = null;
    let cleanupGuideLineMat: THREE.LineBasicMaterial | null = null;
    let cleanupRo: ResizeObserver | null = null;
    let detachListeners = () => {};

    const yieldFrame = () =>
      new Promise<void>((resolve) => {
        if (disposed) {
          resolve();
          return;
        }
        if (typeof document !== 'undefined' && document.hidden) {
          window.setTimeout(resolve, 16);
          return;
        }
        requestAnimationFrame(() => resolve());
      });

    void (async () => {
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !deviceProfile.isLowMemory,
          alpha: false,
          powerPreference: deviceProfile.isMobile ? 'default' : 'high-performance',
        });
      } catch {
        if (!disposed) propsRef.current.onWebGLUnavailable();
        return;
      }
      cleanupRenderer = renderer;

      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererInfo = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      const isSoftwareGl = /swiftshader|llvmpipe|software|mesa/i.test(rendererInfo);

      const width = Math.max(300, mount.clientWidth || 800);
      const height = Math.max(280, mount.clientHeight || 520);

      const resolveDprForQuality = (preset: ParkQualityPreset) => {
        if (isSoftwareGl || preset === 'low') return 1;
        const dpr = window.devicePixelRatio || 1;
        if (preset === 'medium') return Math.min(dpr, deviceProfile.isMobile ? 1.25 : 1.5);
        return Math.min(dpr, deviceProfile.isMobile ? 1.5 : 2);
      };
      const resolveShadowSizeForQuality = (preset: ParkQualityPreset) => {
        if (isSoftwareGl) return preset === 'high' ? 1024 : 512;
        if (preset === 'low') return 512;
        if (preset === 'medium') return 1024;
        return 2048;
      };

      renderer.setPixelRatio(resolveDprForQuality(initialQuality));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !isSoftwareGl || initialQuality !== 'low';
      renderer.shadowMap.type = THREE.PCFShadowMap;

      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      cleanupScene = scene;
      scene.background = new THREE.Color('#D5E0D9');
      scene.fog = new THREE.Fog('#DCE4DE', 115, 470);

      // Yield before heavy PMREM / texture work so navigation transitions and the poster paint fluidly
      await yieldFrame();
      if (disposed) return;

      const pmrem = new THREE.PMREMGenerator(renderer);
      cleanupPmrem = pmrem;
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      cleanupEnvTex = envTex;
      scene.environment = envTex;
      scene.environmentIntensity = 0.34;

      const camera = new THREE.PerspectiveCamera(46, width / height, 0.2, 980);

      // Spawn gracefully at the Main Entrance facing North through Apshan Thapa Magar Memorial Park sign
      const entryZone = PARK_ZONES[0];
      const startY = walkSurfaceHeightAt(entryZone.spawn.x, entryZone.spawn.z);
      const playerPos = new THREE.Vector3(entryZone.spawn.x, startY, entryZone.spawn.z);
      camera.position.set(playerPos.x, playerPos.y + EYE_HEIGHT + 0.15, playerPos.z);

      const controls = new OrbitControls(camera, renderer.domElement);
      cleanupControls = controls;
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.target.set(0, 1.8, 42);
      controls.minPolarAngle = 0.2;
      controls.maxPolarAngle = Math.PI * 0.46;
      controls.minDistance = 2.6;
      controls.maxDistance = 265;
      controls.screenSpacePanning = false;
      controls.enabled = false; // Enabled automatically in Overview / Placement / Animation modes

      // Soft outdoor daylight rig — directional sun follows player smoothly for sharp shadows anywhere!
      const hemi = new THREE.HemisphereLight('#CFE0EA', '#444132', 0.72);
      scene.add(hemi);

      const initialShadowSize = resolveShadowSizeForQuality(initialQuality);
      const sun = new THREE.DirectionalLight('#FFF3DC', 1.65);
      sun.position.set(22, 36, 18);
      sun.castShadow = true;
      sun.shadow.mapSize.set(initialShadowSize, initialShadowSize);
      sun.shadow.radius = deviceProfile.isMobile ? 1.8 : 2.4;
      sun.shadow.camera.near = 6;
      sun.shadow.camera.far = 115;
      sun.shadow.camera.left = -28;
      sun.shadow.camera.right = 28;
      sun.shadow.camera.top = 28;
      sun.shadow.camera.bottom = -28;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.03;
      scene.add(sun);
      scene.add(sun.target);

      const fill = new THREE.DirectionalLight('#BED3E0', 0.28);
      fill.position.set(-28, 16, -24);
      scene.add(fill);

      emitProgress(0.24, 'Gathering sanctuary materials');
      await yieldFrame();
      if (disposed) return;

      // Procedural PBR textures warmed across animation frames (tiered resolution: 256px mobile / 512px desktop)
      const maxAniso = isSoftwareGl
        ? 2
        : Math.min(renderer.capabilities.getMaxAnisotropy(), deviceProfile.maxAnisotropy);
      await warmGardenTextureCanvasesAsync(deviceProfile.textureTier, yieldFrame);
      if (disposed) return;
      const textures = createGardenTextures(maxAniso, deviceProfile.textureTier);
      cleanupTextures = textures;

      emitProgress(0.40, 'Shaping grounds & walkways');
      await yieldFrame();
      if (disposed) return;

      // Build complete 760m × 760m outdoor memorial park
      const skySunMoon = new SkySunMoonController();
      cleanupSkySunMoon = skySunMoon;
      scene.add(skySunMoon.group);
      const parkLighting = new ParkLightingController(scene);
      cleanupParkLighting = parkLighting;
      scene.add(parkLighting.group);
      const envAudio = new EnvironmentAudioController();
      cleanupEnvAudio = envAudio;
      const terrainSegs = initialQuality === 'low' ? 64 : deviceProfile.terrainSegments;
      const terrain = buildParkTerrain(textures, terrainSegs);
      scene.add(terrain);
      const pathGroup = buildParkPathNetwork(textures);
      scene.add(pathGroup);

      emitProgress(0.55, 'Planting beds & surrounding grove');
      await yieldFrame();
      if (disposed) return;

      const bedsGroup = buildFlowerBeds(textures);
      scene.add(bedsGroup);
      const leafClusterTex = createLeafClusterTexture(maxAniso);
      cleanupLeafClusterTex = leafClusterTex;
      const forestGroup = buildParkTreeForest(textures, leafClusterTex);
      scene.add(forestGroup);

      // Secondary details & expanded 12 districts hydrate progressively in idle micro-slices
      // after the initial entry settle finishes so entering never freezes or stutters.
      let expandedDistricts: ReturnType<typeof buildExpandedParkDistrictsSliced> | null = null;

      emitProgress(0.68, 'Building entrance & central memorial');
      await yieldFrame();
      if (disposed) return;

      // Dedicated physical park landmarks (strictly part of the 3D scene!)
      const entranceGate = buildEntranceGate(textures, parkGroundHeightAt(0, 48), maxAniso);
      scene.add(entranceGate);

      const infoBoard = buildParkInfoBoard(textures, GARDEN_BEDS, parkGroundHeightAt(6.1, 43.8), maxAniso);
      scene.add(infoBoard);

      const memorialMonument = buildCentralMemorial(
        textures,
        parkGroundHeightAt(CENTRAL_MEMORIAL.x, CENTRAL_MEMORIAL.z),
        maxAniso,
      );
      scene.add(memorialMonument);

      const gardenStation = buildGardeningStation(textures, parkGroundHeightAt(9.8, 17.5), maxAniso);
      scene.add(gardenStation);

      emitProgress(0.78, 'Preparing reflection basin & terrace');
      await yieldFrame();
      if (disposed) return;

    const reflectionBasin = buildReflectionBasin(
      textures,
      parkGroundHeightAt(REFLECTION_BASIN.x, REFLECTION_BASIN.z),
    );
    scene.add(reflectionBasin);

    // Dedicated Candle Remembrance Terrace (northwest sheltered clearing off North Memorial Walk)
    const candleGroundY = parkGroundHeightAt(CANDLE_TERRACE_ANCHOR.x, CANDLE_TERRACE_ANCHOR.z);
    const candleTerraceBuild = buildCandleTerrace(textures, candleGroundY, maxAniso);
    scene.add(candleTerraceBuild.group);

    // Candle holders & lit candle specimen container
    const candleHoldersContainer = new THREE.Group();
    candleHoldersContainer.name = 'candle-holders-and-candles';
    scene.add(candleHoldersContainer);

    const sharedGlowTex = createSharedGlowTexture();
    cleanupSharedGlowTex = sharedGlowTex;

    // Capped pool of 3 warm localized PointLights (never 1 per candle!)
    const candleLightIgnition = new THREE.PointLight('#FFB25C', 0, 2.4, 2);
    candleLightIgnition.visible = false;
    scene.add(candleLightIgnition);

    const candleLightInspect = new THREE.PointLight('#FFBD70', 0, 1.9, 2);
    candleLightInspect.visible = false;
    scene.add(candleLightInspect);

    const candleLightCluster = new THREE.PointLight('#FFAE54', 0, 5.2, 2);
    candleLightCluster.visible = false;
    scene.add(candleLightCluster);

    // Matchstick used during ignition sequence
    const matchObj = buildWoodenMatchstick();
    matchObj.group.visible = false;
    scene.add(matchObj.group);

    // Dynamic water material collection for seamless day/night reflections & tint
    const waterMats: THREE.MeshStandardMaterial[] = [];
    const registerWaterMats = (root: THREE.Object3D, minOpacity: number, maxRoughness: number) => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material;
          if (
            mat instanceof THREE.MeshStandardMaterial &&
            mat.transparent &&
            mat.opacity > minOpacity &&
            mat.roughness < maxRoughness &&
            !waterMats.includes(mat)
          ) {
            waterMats.push(mat);
          }
        }
      });
    };
    registerWaterMats(reflectionBasin, -1, 0.35);

    // Optional 3D guided walk route indicator ribbon
    const guideLineGeo = new THREE.BufferGeometry();
    cleanupGuideLineGeo = guideLineGeo;
    const guideLineMat = new THREE.LineBasicMaterial({
      color: '#5F8668',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    cleanupGuideLineMat = guideLineMat;
    const guideLine = new THREE.Line(guideLineGeo, guideLineMat);
    guideLine.visible = false;
    scene.add(guideLine);

    // Articulated visitor avatar for smooth 3rd-person walking & seated resting
    const avatarRig = buildArticulatedVisitorAvatar();
    const avatar = avatarRig.root;
    avatar.visible = false;
    scene.add(avatar);

    // Plant container
    const plantContainer = new THREE.Group();
    plantContainer.name = 'visitor-plants';
    scene.add(plantContainer);

    // Placement preview + anchored ring + grab handle
    const previewGroup = new THREE.Group();
    previewGroup.visible = false;
    scene.add(previewGroup);

    const ringGeo = new THREE.RingGeometry(0.31, 0.375, 40);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#46704C',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const previewRing = new THREE.Mesh(ringGeo, ringMat);
    previewRing.position.y = 0.03;
    previewGroup.add(previewRing);

    const previewPinGeo = new THREE.CircleGeometry(0.085, 20);
    previewPinGeo.rotateX(-Math.PI * 0.5);
    const previewPinMat = new THREE.MeshBasicMaterial({
      color: '#46704C',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const previewPin = new THREE.Mesh(previewPinGeo, previewPinMat);
    previewPin.position.y = 0.032;
    previewGroup.add(previewPin);

    const previewHitGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12);
    const previewHitMat = new THREE.MeshBasicMaterial({ visible: false });
    const previewHitMesh = new THREE.Mesh(previewHitGeo, previewHitMat);
    previewHitMesh.position.y = 0.5;
    previewGroup.add(previewHitMesh);

    const hoverRingGeo = new THREE.RingGeometry(0.24, 0.295, 32);
    hoverRingGeo.rotateX(-Math.PI * 0.5);
    const hoverRingMat = new THREE.MeshBasicMaterial({
      color: '#436B49',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hoverRing = new THREE.Mesh(hoverRingGeo, hoverRingMat);
    hoverRing.visible = false;
    scene.add(hoverRing);

    const selRingGeo = new THREE.RingGeometry(0.36, 0.4, 36);
    selRingGeo.rotateX(-Math.PI * 0.5);
    const selRingMat = new THREE.MeshBasicMaterial({
      color: '#F5F1E9',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const selectionRing = new THREE.Mesh(selRingGeo, selRingMat);
    selectionRing.visible = false;
    scene.add(selectionRing);

    // Planting animation props (trowel, watering can, soil hollow, gentle droplets)
    const trowel = buildHandTrowel();
    trowel.visible = false;
    scene.add(trowel);

    const wateringCan = buildWateringCan();
    wateringCan.visible = false;
    scene.add(wateringCan);

    const soilHollow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: '#2B1F15', roughness: 0.98, envMapIntensity: 0.08 }),
    );
    soilHollow.visible = false;
    scene.add(soilHollow);

    const dropGeo = new THREE.SphereGeometry(0.011, 5, 4);
    const dropMat = new THREE.MeshBasicMaterial({ color: '#BFD6E2', transparent: true, opacity: 0.78 });
    const waterDrops = new THREE.InstancedMesh(dropGeo, dropMat, 18);
    waterDrops.visible = false;
    scene.add(waterDrops);

    const plantGroups = new Map<
      string,
      {
        root: THREE.Group;
        proxy: THREE.Group;
        hitMesh: THREE.Mesh;
        baseYaw: number;
        phase: number;
        plant: GardenPlant;
        wx: number;
        wz: number;
      }
    >();

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dropDummy = new THREE.Object3D();
    const lookTarget = new THREE.Vector3();

    let dirty = true;
    const requestRender = () => {
      dirty = true;
    };

    const useOrbitNow = () =>
      propsRef.current.viewMode === 'overview' ||
      propsRef.current.placementMode ||
      Boolean(propsRef.current.plantingAnimation) ||
      Boolean(propsRef.current.selectedPlantId) ||
      Boolean(propsRef.current.candleSelectHolderMode) ||
      Boolean(propsRef.current.activeCandleIgnition) ||
      Boolean(propsRef.current.selectedCandleId);

    // --- Candle Holder & Lit Candle Registry ---
    interface HolderRuntime {
      def: CandleHolderDef;
      root: THREE.Group;
      ring: THREE.Mesh;
      ringMat: THREE.MeshBasicMaterial;
      hitMesh: THREE.Mesh;
      candle?: MemorialCandle;
      specimen?: CandleSpecimenResult;
      glowDecal?: THREE.Mesh;
      isPreview?: boolean;
    }
    const candleHolderEntries = new Map<string, HolderRuntime>();
    let candleIgniteActiveId: string | null = null;
    let candleIgniteStartMs = 0;
    let candleIgniteSpecimen: CandleSpecimenResult | null = null;
    let candleIgniteGlow: THREE.Mesh | null = null;

    const holderRingGeo = new THREE.RingGeometry(0.082, 0.115, 24);
    holderRingGeo.rotateX(-Math.PI / 2);
    const holderHitGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.36, 10);

    const disposeCandleSpecimen = (hr: HolderRuntime) => {
      if (hr.specimen) {
        disposeObjectTree(hr.specimen.group);
        hr.root.remove(hr.specimen.group);
        hr.specimen = undefined;
      }
      if (hr.glowDecal) {
        hr.glowDecal.geometry.dispose();
        (hr.glowDecal.material as THREE.Material).dispose();
        hr.root.remove(hr.glowDecal);
        hr.glowDecal = undefined;
      }
      hr.isPreview = false;
    };

    const syncCandles = () => {
      const currentCandles = propsRef.current.candles || [];
      const varieties = propsRef.current.candleVarieties || DEFAULT_CANDLE_VARIETIES;
      const locks = propsRef.current.lockedHolderIds || new Set<string>();
      const selectMode = Boolean(propsRef.current.candleSelectHolderMode);
      const selectedHolder = propsRef.current.selectedCandleHolderId || null;
      const previewType = propsRef.current.previewCandleType || 'ivory_white';
      const activeIgnite = propsRef.current.activeCandleIgnition || null;
      const inspectedId = propsRef.current.selectedCandleId || null;

      // Map candles by holderId (approved/local pending)
      const candleByHolder = new Map<string, MemorialCandle>();
      for (const c of currentCandles) {
        candleByHolder.set(c.holderId, c);
      }

      const occupiedIds = new Set<string>(locks);
      for (const c of currentCandles) occupiedIds.add(c.holderId);
      const wings = getActiveCandleWingIds(occupiedIds.size);
      candleTerraceBuild.westWingGroup.visible = wings.west;
      candleTerraceBuild.eastWingGroup.visible = wings.east;

      const visibleHolders = getVisibleCandleHolders(occupiedIds);
      const visibleIds = new Set(visibleHolders.map((h) => h.id));

      // Remove hidden holders if ever shrunk
      for (const [hid, entry] of candleHolderEntries.entries()) {
        if (!visibleIds.has(hid)) {
          disposeCandleSpecimen(entry);
          entry.ringMat.dispose();
          entry.hitMesh.geometry.dispose();
          (entry.hitMesh.material as THREE.Material).dispose();
          disposeObjectTree(entry.root);
          candleHoldersContainer.remove(entry.root);
          candleHolderEntries.delete(hid);
        }
      }

      // Compute lit cluster centroid for our single pooled cluster PointLight
      let litCount = 0;
      let sumX = 0;
      let sumY = 0;
      let sumZ = 0;
      let inspectedHolderPos: THREE.Vector3 | null = null;

      for (const hDef of visibleHolders) {
        let entry = candleHolderEntries.get(hDef.id);
        if (!entry) {
          const root = new THREE.Group();
          root.position.set(hDef.worldX, candleGroundY + hDef.surfaceOffsetY, hDef.worldZ);
          root.rotation.y = hDef.rotation;

          // Physical dish base seated flush on dark granite ledge
          const dish = buildCandleSpecimen({
            variety: varieties[0] || DEFAULT_CANDLE_VARIETIES[0],
            holderStyle: hDef.holderStyle,
            includeHolder: true,
            includeFlame: false,
          });
          // Keep ONLY the holder base mesh inside root (remove placeholder wax & wick)
          const holderMesh = dish.group.children[0];
          dish.group.remove(holderMesh);
          disposeObjectTree(dish.group);
          root.add(holderMesh);

          const ringMat = new THREE.MeshBasicMaterial({
            color: '#E8B872',
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const ring = new THREE.Mesh(holderRingGeo, ringMat);
          ring.position.y = 0.006;
          root.add(ring);

          const hitMesh = new THREE.Mesh(holderHitGeo, new THREE.MeshBasicMaterial({ visible: false }));
          hitMesh.position.y = 0.16;
          hitMesh.userData.holderId = hDef.id;
          root.add(hitMesh);

          candleHoldersContainer.add(root);
          entry = { def: hDef, root, ring, ringMat, hitMesh };
          candleHolderEntries.set(hDef.id, entry);
        }

        const existingCandle = candleByHolder.get(hDef.id);
        const isLockedByOther = locks.has(hDef.id) && !existingCandle;
        const isBeingIgnited = activeIgnite && activeIgnite.holderId === hDef.id;
        entry.candle = existingCandle;

        // Ring highlighting: open holders in select mode, selected holder, or inspected candle
        if (selectMode && !existingCandle && !isLockedByOther) {
          const isSel = selectedHolder === hDef.id;
          entry.ringMat.color.set(isSel ? '#F4B860' : '#D9C9AA');
          entry.ringMat.opacity = isSel ? 0.92 : 0.48;
          entry.ring.scale.setScalar(isSel ? 1.18 : 1.0);
        } else if (existingCandle && inspectedId && existingCandle.id === inspectedId) {
          entry.ringMat.color.set('#F5E6C4');
          entry.ringMat.opacity = 0.88;
          entry.ring.scale.setScalar(1.12);
          inspectedHolderPos = new THREE.Vector3(
            hDef.worldX,
            candleGroundY + hDef.surfaceOffsetY + 0.22,
            hDef.worldZ,
          );
        } else {
          entry.ringMat.opacity = 0.0;
        }

        if (isBeingIgnited) {
          disposeCandleSpecimen(entry);
          continue;
        }

        if (existingCandle) {
          const prevKey = entry.specimen?.group.userData.candleKey;
          const nextKey = `lit:${existingCandle.id}:${existingCandle.candleType}`;
          if (prevKey !== nextKey || entry.isPreview) {
            disposeCandleSpecimen(entry);
            const variety = resolveCandleVariety(existingCandle.candleType, varieties);
            const built = buildCandleSpecimen({
              variety,
              holderStyle: hDef.holderStyle,
              heightScale: hDef.candleHeightScale,
              seed: hDef.seed,
              lit: true,
              includeHolder: false,
              includeFlame: true,
              textures,
            });
            // Raise wax base cleanly to sit inside the holder dish interior
            const dishTop = hDef.holderStyle === 'stone' ? 0.032 : hDef.holderStyle === 'ceramic' ? 0.036 : 0.028;
            built.group.position.y = dishTop;
            built.group.userData.candleKey = nextKey;
            entry.root.add(built.group);
            entry.specimen = built;

            const decal = buildCandleGlowDecal(sharedGlowTex);
            entry.root.add(decal);
            entry.glowDecal = decal;
          }
          litCount += 1;
          sumX += hDef.worldX;
          sumY += candleGroundY + hDef.surfaceOffsetY + 0.25;
          sumZ += hDef.worldZ;
        } else if (selectMode && selectedHolder === hDef.id && !isLockedByOther) {
          const nextKey = `preview:${previewType}`;
          if (!entry.isPreview || entry.specimen?.group.userData.candleKey !== nextKey) {
            disposeCandleSpecimen(entry);
            const variety = resolveCandleVariety(previewType, varieties);
            const built = buildCandleSpecimen({
              variety,
              holderStyle: hDef.holderStyle,
              heightScale: hDef.candleHeightScale,
              seed: hDef.seed,
              lit: false,
              includeHolder: false,
              includeFlame: false,
              textures,
            });
            const dishTop = hDef.holderStyle === 'stone' ? 0.032 : hDef.holderStyle === 'ceramic' ? 0.036 : 0.028;
            built.group.position.y = dishTop;
            built.group.userData.candleKey = nextKey;
            entry.root.add(built.group);
            entry.specimen = built;
            entry.isPreview = true;
          }
        } else {
          disposeCandleSpecimen(entry);
        }
      }

      if (litCount > 0) {
        candleLightCluster.visible = true;
        candleLightCluster.position.set(sumX / litCount, sumY / litCount + 0.14, sumZ / litCount);
        candleLightCluster.intensity = Math.min(1.25, 0.36 + litCount * 0.09);
      } else {
        candleLightCluster.visible = false;
      }

      if (inspectedHolderPos) {
        candleLightInspect.visible = true;
        candleLightInspect.position.copy(inspectedHolderPos);
        candleLightInspect.intensity = 0.72;
      } else {
        candleLightInspect.visible = false;
      }

      requestRender();
    };

    const syncPlants = () => {
      const currentPlants = propsRef.current.plants;
      const incomingIds = new Set(currentPlants.map((p) => p.id));

      for (const [id, entry] of plantGroups.entries()) {
        if (!incomingIds.has(id)) {
          disposeObjectTree(entry.root);
          disposeObjectTree(entry.proxy);
          plantContainer.remove(entry.root);
          plantContainer.remove(entry.proxy);
          entry.hitMesh.geometry.dispose();
          (entry.hitMesh.material as THREE.Material).dispose();
          plantContainer.remove(entry.hitMesh);
          plantGroups.delete(id);
        }
      }

      for (const plant of currentPlants) {
        const isAnimating =
          propsRef.current.plantingAnimation && propsRef.current.plantingAnimation.id === plant.id;

        if (plantGroups.has(plant.id)) {
          const entry = plantGroups.get(plant.id)!;
          entry.plant = plant;
          if (isAnimating) {
            entry.root.visible = false;
            entry.proxy.visible = false;
            entry.hitMesh.visible = false;
          } else {
            entry.hitMesh.visible = true;
          }
          continue;
        }

        const world = resolvePlantWorldPos(plant);
        const seed = hashStringToSeed(plant.id);
        const root = buildGardenSpecimen({
          species: plant.species,
          varietyId: plant.variety,
          colorHex: plant.colorHex,
          seed,
          textures,
        });
        const y = soilSurfaceHeightAt(world.x, world.z) - 0.01;
        const baseYaw = (seed % 628) / 100;
        const mulchCollar = new THREE.Mesh(
          new THREE.CircleGeometry(Math.max(0.18, getSpeciesSpacingRadius(plant.species) * 0.56), 14),
          new THREE.MeshStandardMaterial({
            color: '#34261B',
            roughness: 0.98,
            metalness: 0,
            envMapIntensity: 0.08,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          }),
        );
        mulchCollar.rotation.x = -Math.PI * 0.5;
        mulchCollar.position.y = 0.014;
        mulchCollar.receiveShadow = true;
        root.add(mulchCollar);

        root.position.set(world.x, y, world.z);
        root.rotation.y = baseYaw;
        root.scale.multiplyScalar(1.25);
        root.visible = !isAnimating;
        plantContainer.add(root);

        const proxy = buildFlowerLodProxy(plant.colorHex || '#B25C68');
        proxy.position.set(world.x, y, world.z);
        proxy.visible = false;
        plantContainer.add(proxy);

        const hitRadius = Math.max(0.32, getSpeciesSpacingRadius(plant.species));
        const hitGeo = new THREE.CylinderGeometry(hitRadius, hitRadius * 0.9, 0.95, 10);
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.set(world.x, y + 0.45, world.z);
        hitMesh.userData.plantId = plant.id;
        hitMesh.visible = !isAnimating;
        plantContainer.add(hitMesh);

        plantGroups.set(plant.id, {
          root,
          proxy,
          hitMesh,
          baseYaw,
          phase: ((seed % 1000) / 1000) * Math.PI * 2,
          plant,
          wx: world.x,
          wz: world.z,
        });
      }
      requestRender();
    };

    const rebuildPreviewSpecimen = () => {
      if (!engineRef.current) return;
      if (engineRef.current.previewMesh) {
        disposeObjectTree(engineRef.current.previewMesh);
        previewGroup.remove(engineRef.current.previewMesh);
        engineRef.current.previewMesh = null;
      }
      const sp = buildGardenSpecimen({
        species: propsRef.current.placementSpecies,
        varietyId: propsRef.current.placementVarietyId,
        colorHex: propsRef.current.placementColorHex,
        seed: `ghost:${propsRef.current.placementSpecies}:${propsRef.current.placementVarietyId}`,
        textures,
        includeRootBall: true,
      });
      sp.position.y = 0.08;
      sp.scale.multiplyScalar(1.28);
      previewGroup.add(sp);
      engineRef.current.previewMesh = sp;

      const r = getSpeciesSpacingRadius(propsRef.current.placementSpecies);
      previewRing.scale.setScalar(r / 0.345);
      requestRender();
    };

    const updatePreviewPos = (x: number, z: number, pinned?: boolean) => {
      const clampedX = THREE.MathUtils.clamp(x, PARK_BOUNDS.minX + 4, PARK_BOUNDS.maxX - 4);
      const clampedZ = THREE.MathUtils.clamp(z, PARK_BOUNDS.minZ + 4, PARK_BOUNDS.maxZ - 4);
      const y = soilSurfaceHeightAt(clampedX, clampedZ);
      previewGroup.position.set(clampedX, y, clampedZ);
      const check = isPointPlantable(
        clampedX,
        clampedZ,
        propsRef.current.placementSpecies,
        propsRef.current.plants,
      );
      const statusColor = check.valid ? '#436B49' : '#A2483C';
      ringMat.color.set(statusColor);
      previewPinMat.color.set(statusColor);
      if (engineRef.current) {
        engineRef.current.lastPreviewCoords = { x: clampedX, z: clampedZ };
        if (typeof pinned === 'boolean') {
          engineRef.current.isPinned = pinned;
        }
      }
      const nextPinned = typeof pinned === 'boolean' ? pinned : engineRef.current?.isPinned;
      propsRef.current.onPlacementChange({ x: clampedX, z: clampedZ }, check, nextPinned);
      requestRender();
    };

    let lastLodCheckMs = 0;
    let forceLodCheck = true;

    let entryBlend =
      !propsRef.current.reducedMotion && !isSoftwareGl && propsRef.current.viewMode === 'walk' ? 1 : 0;
    const cancelEntryGlide = () => {
      if (entryBlend > 0) {
        entryBlend = 0;
        if (Math.abs(camera.fov - 46) > 0.04) {
          camera.fov = 46;
          camera.updateProjectionMatrix();
        }
      }
    };

    const teleportPlayerTo = (x: number, z: number, yaw: number) => {
      cancelEntryGlide();
      const resolved = resolveWalkCollision(x, z, 0.52, GARDEN_BEDS);
      const y = walkSurfaceHeightAt(resolved.x, resolved.z);
      playerPos.set(resolved.x, y, resolved.z);
      forceLodCheck = true;
      if (engineRef.current) {
        engineRef.current.walkYaw = yaw;
        engineRef.current.walkPitch = -0.05;
        engineRef.current.playerVel.set(0, 0);
        engineRef.current.camGoalPos = null;
        engineRef.current.camGoalTarget = null;
      }
      requestRender();
    };

    const updateGuideLine = (route: DestinationRoute | null, fromIdx = 0) => {
      if (!route || route.waypoints.length < 2) {
        guideLine.visible = false;
        return;
      }
      const pts: THREE.Vector3[] = [];
      for (let i = Math.max(0, fromIdx); i < route.waypoints.length; i += 1) {
        const wp = route.waypoints[i];
        pts.push(new THREE.Vector3(wp.x, walkSurfaceHeightAt(wp.x, wp.z) + 0.14, wp.z));
      }
      if (pts.length < 2) {
        guideLine.visible = false;
        return;
      }
      guideLineGeo.setFromPoints(pts);
      guideLine.visible = true;
    };

    const sitOnBench = (benchId: string | null) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (!benchId) {
        if (eng.seatedBenchId) {
          const prevBench = getBenchById(eng.seatedBenchId);
          eng.seatedBenchId = null;
          if (prevBench) {
            const standX = prevBench.x + Math.sin(prevBench.rotationY) * 1.15;
            const standZ = prevBench.z + Math.cos(prevBench.rotationY) * 1.15;
            eng.playerPos.set(standX, walkSurfaceHeightAt(standX, standZ), standZ);
          }
          propsRef.current.onSittingChange?.(null);
          requestRender();
        }
        return;
      }
      const bench = getBenchById(benchId);
      if (!bench) return;
      eng.activeRoute = null;
      guideLine.visible = false;
      propsRef.current.onGuidedNavUpdate?.({
        active: false,
        targetZone: null,
        remainingM: 0,
        arrived: false,
        waypoints: [],
      });
      eng.seatedBenchId = bench.id;
      eng.playerVel.set(0, 0);
      eng.playerPos.set(bench.x, walkSurfaceHeightAt(bench.x, bench.z), bench.z);
      eng.walkYaw = bench.rotationY + Math.PI;
      eng.walkPitch = -0.04;
      propsRef.current.onSittingChange?.(bench.id);
      requestRender();
    };

    const startGuidedRoute = (zoneId: ParkZoneId | null) => {
      const eng = engineRef.current;
      if (!eng) return;
      cancelEntryGlide();
      if (!zoneId) {
        eng.activeRoute = null;
        eng.activeRouteWpIdx = 0;
        guideLine.visible = false;
        propsRef.current.onGuidedNavUpdate?.({
          active: false,
          targetZone: null,
          remainingM: 0,
          arrived: false,
          waypoints: [],
        });
        requestRender();
        return;
      }
      if (eng.seatedBenchId) sitOnBench(null);
      const route = buildDestinationRoute(eng.playerPos.x, eng.playerPos.z, zoneId);
      eng.activeRoute = route;
      eng.activeRouteWpIdx = route.waypoints.length > 1 ? 1 : 0;
      updateGuideLine(route, 0);
      propsRef.current.onGuidedNavUpdate?.({
        active: true,
        targetZone: zoneId,
        remainingM: route.totalDistanceM,
        arrived: false,
        waypoints: route.waypoints,
      });
      requestRender();
    };

    const applyAtmosphere = (_preset: ParkAtmospherePreset) => {
      // Dynamic continuous ParkTimeSystem drives sky, sun, moon, stars & park lights
      requestRender();
    };

    let currentQualityApplied: ParkQualityPreset = initialQuality;
    let pendingPlantsSync = false;
    let pendingCandlesSync = false;
    let activeLoopRunning = false;
    let forceAtmosphereUpdate = true;

    const applyQuality = (preset: ParkQualityPreset) => {
      currentQualityApplied = preset;
      const nextDpr = resolveDprForQuality(preset);
      renderer.setPixelRatio(nextDpr);
      const nextShadowSize = resolveShadowSizeForQuality(preset);
      if (sun.shadow.mapSize.x !== nextShadowSize || sun.shadow.mapSize.y !== nextShadowSize) {
        sun.shadow.mapSize.set(nextShadowSize, nextShadowSize);
        if (sun.shadow.map) {
          sun.shadow.map.dispose();
          sun.shadow.map = null;
        }
        renderer.shadowMap.needsUpdate = true;
      }
      renderer.shadowMap.enabled = !isSoftwareGl || preset !== 'low';
      sun.shadow.radius = preset === 'low' ? 1.2 : deviceProfile.isMobile ? 1.8 : 2.4;
      if (expandedDistricts) {
        expandedDistricts.detailGroup.visible = preset !== 'low';
      }
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (w >= 200 && h >= 200) {
        renderer.setSize(w, h);
      }
      forceAtmosphereUpdate = true;
      requestRender();
    };

    const setActive = (active: boolean) => {
      if (!active) {
        keys.clear();
        if (activeLoopRunning) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          activeLoopRunning = false;
        }
        if (hydrationDelayTimer !== null) {
          window.clearTimeout(hydrationDelayTimer);
          hydrationDelayTimer = null;
        }
        if (hydrationIdleHandle !== null) {
          cancelIdleTask(hydrationIdleHandle);
          hydrationIdleHandle = null;
        }
        void envAudio.setEnabled(false);
        return;
      }
      if (disposed) return;
      if (mount.clientWidth >= 200 && mount.clientHeight >= 200) {
        onResize();
      }
      if (pendingPlantsSync) {
        pendingPlantsSync = false;
        syncPlants();
      }
      if (pendingCandlesSync) {
        pendingCandlesSync = false;
        syncCandles();
      }
      if (propsRef.current.envAudioEnabled) {
        void envAudio.setEnabled(true);
      }
      forceAtmosphereUpdate = true;
      dirty = true;
      lastFrame = performance.now();
      if (!document.hidden && !activeLoopRunning) {
        activeLoopRunning = true;
        rafId = requestAnimationFrame(tick);
      }
      if (firstFrameEmitted && hydrationDelayTimer === null) {
        scheduleNextHydration();
      }
    };

    const markPlantsDirty = () => {
      pendingPlantsSync = true;
    };

    const markCandlesDirty = () => {
      pendingCandlesSync = true;
    };

    engineRef.current = {
      scene,
      camera,
      controls,
      textures,
      plantContainer,
      plantGroups,
      avatar,
      avatarRig,
      envAudio,
      previewGroup,
      previewMesh: null,
      previewRing,
      previewPin,
      previewHitMesh,
      hoverRing,
      selectionRing,
      trowel,
      wateringCan,
      soilHollow,
      waterDrops,
      animSpecimen: null,
      animStartMs: 0,
      animActiveId: null,
      playerPos,
      playerVel: new THREE.Vector2(0, 0),
      walkYaw: entryZone.yaw,
      walkPitch: -0.04,
      walkPhase: 0,
      thirdPersonDist: 4.3,
      seatedBenchId: null,
      activeRoute: null,
      activeRouteWpIdx: 0,
      camGoalPos: null,
      camGoalTarget: null,
      useOrbitNow,
      requestRender,
      syncPlants,
      syncCandles,
      rebuildPreviewSpecimen,
      updatePreviewPos,
      teleportPlayerTo,
      sitOnBench,
      startGuidedRoute,
      lastPreviewCoords: { x: -6.6, z: 5.6 },
      isPinned: false,
      candleGroundY,
      applyAtmosphere,
      applyQuality,
      setActive,
      markPlantsDirty,
      markCandlesDirty,
    };

    emitProgress(0.86, 'Arranging flowers & memorial candles');
    syncPlants();
    syncCandles();
    rebuildPreviewSpecimen();
    if (propsRef.current.qualityPreset && propsRef.current.qualityPreset !== initialQuality) {
      applyQuality(propsRef.current.qualityPreset);
    }
    await yieldFrame();
    if (disposed) return;

    // Update shadow camera center cleanly snapped to 1m texel grid following live sun direction
    let lastShadowX = 9999;
    let lastShadowZ = 9999;
    let lastSunDirVec = new THREE.Vector3(0.45, 0.72, 0.36).normalize();
    const updateSunShadowAnchor = (fx: number, fz: number, force = false) => {
      const sx = Math.round(fx);
      const sz = Math.round(fz);
      if (!force && Math.hypot(sx - lastShadowX, sz - lastShadowZ) < 2) return;
      lastShadowX = sx;
      lastShadowZ = sz;
      const dist = 54;
      sun.position.set(
        sx + lastSunDirVec.x * dist,
        Math.max(4, lastSunDirVec.y * dist),
        sz + lastSunDirVec.z * dist,
      );
      sun.target.position.set(sx, 0, sz);
      sun.target.updateMatrixWorld();
    };
    updateSunShadowAnchor(playerPos.x, playerPos.z - 12, true);

    // Keyboard walking controls (WASD + Arrow Keys + Shift brisk pace + blur/visibility reset)
    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        keys.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };
    const onWindowBlur = () => keys.clear();
    const onVisChange = () => {
      if (document.hidden) {
        keys.clear();
        if (activeLoopRunning) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          activeLoopRunning = false;
        }
        void envAudio.setEnabled(false);
      } else if (!disposed && propsRef.current.isActive !== false) {
        if (propsRef.current.envAudioEnabled) {
          void envAudio.setEnabled(true);
        }
        forceAtmosphereUpdate = true;
        dirty = true;
        lastFrame = performance.now();
        if (!activeLoopRunning) {
          activeLoopRunning = true;
          rafId = requestAnimationFrame(tick);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisChange);

    // Pointer interaction (look-around in walk mode; click/drag flower placement in place mode; click flower/bed)
    let downPos = { x: 0, y: 0 };
    let lastDragPos = { x: 0, y: 0 };
    let isLookingWalk = false;
    let isDraggingPreview = false;
    let lastHoverRaycastMs = 0;

    const setPointer = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const raycastGround = (e: PointerEvent): THREE.Vector3 | null => {
      setPointer(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects([bedsGroup, terrain], true);
      if (hits.length > 0) return hits[0].point;
      return null;
    };

    const isPointerOnPreview = (e: PointerEvent): boolean => {
      if (!previewGroup.visible) return false;
      setPointer(e);
      raycaster.setFromCamera(pointerNdc, camera);
      return raycaster.intersectObject(previewHitMesh, false).length > 0;
    };

    const updateHoverRing = (pt: THREE.Vector3) => {
      const cx = THREE.MathUtils.clamp(pt.x, PARK_BOUNDS.minX + 4, PARK_BOUNDS.maxX - 4);
      const cz = THREE.MathUtils.clamp(pt.z, PARK_BOUNDS.minZ + 4, PARK_BOUNDS.maxZ - 4);
      const distToPlaced = Math.hypot(cx - previewGroup.position.x, cz - previewGroup.position.z);
      if (distToPlaced < 0.42) {
        if (hoverRing.visible) {
          hoverRing.visible = false;
          requestRender();
        }
        return;
      }
      const check = isPointPlantable(cx, cz, propsRef.current.placementSpecies, propsRef.current.plants);
      hoverRing.position.set(cx, soilSurfaceHeightAt(cx, cz) + 0.036, cz);
      hoverRingMat.color.set(check.valid ? '#436B49' : '#A2483C');
      hoverRingMat.opacity = check.valid ? 0.5 : 0.34;
      hoverRing.visible = true;
      requestRender();
    };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
      lastDragPos = { x: e.clientX, y: e.clientY };
      cancelEntryGlide();
      if (engineRef.current) {
        engineRef.current.camGoalPos = null;
        engineRef.current.camGoalTarget = null;
      }

      if (
        propsRef.current.placementMode &&
        !propsRef.current.plantingAnimation &&
        (e.pointerType !== 'mouse' || e.button === 0) &&
        isPointerOnPreview(e)
      ) {
        isDraggingPreview = true;
        hoverRing.visible = false;
        controls.enabled = false;
        renderer.domElement.style.cursor = 'grabbing';
        try {
          renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer errors
        }
        return;
      }

      if (!useOrbitNow() && (e.pointerType !== 'mouse' || e.button === 0)) {
        isLookingWalk = true;
        renderer.domElement.style.cursor = 'grabbing';
        try {
          renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (propsRef.current.placementMode && !propsRef.current.plantingAnimation) {
        if (isDraggingPreview) {
          hoverRing.visible = false;
          const pt = raycastGround(e);
          if (pt) updatePreviewPos(pt.x, pt.z, true);
          return;
        }
        if (e.pointerType === 'mouse') {
          const now = performance.now();
          if (now - lastHoverRaycastMs < 26) return;
          lastHoverRaycastMs = now;
          const onFlower = isPointerOnPreview(e);
          renderer.domElement.style.cursor = onFlower ? 'grab' : 'crosshair';
          if (onFlower) {
            if (hoverRing.visible) {
              hoverRing.visible = false;
              requestRender();
            }
            return;
          }
          const pt = raycastGround(e);
          if (pt) updateHoverRing(pt);
        }
        return;
      }

      if (hoverRing.visible) {
        hoverRing.visible = false;
        requestRender();
      }

      if (isLookingWalk && engineRef.current) {
        const dx = e.clientX - lastDragPos.x;
        const dy = e.clientY - lastDragPos.y;
        lastDragPos = { x: e.clientX, y: e.clientY };
        const userSens = propsRef.current.cameraSensitivity || 1.0;
        const sens = (e.pointerType === 'touch' ? 0.0052 : 0.0038) * userSens;
        engineRef.current.walkYaw -= dx * sens;
        engineRef.current.walkPitch = THREE.MathUtils.clamp(
          engineRef.current.walkPitch - dy * sens,
          -0.62,
          0.48,
        );
        requestRender();
      }
    };

    const finishDrag = (e: PointerEvent) => {
      if (isDraggingPreview) {
        isDraggingPreview = false;
        controls.enabled = useOrbitNow();
        renderer.domElement.style.cursor = propsRef.current.placementMode ? 'crosshair' : '';
      }
      if (isLookingWalk) {
        isLookingWalk = false;
        renderer.domElement.style.cursor = '';
      }
      try {
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasDraggingPreview = isDraggingPreview;
      finishDrag(e);
      if (wasDraggingPreview) return;

      const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (moved > 8 || propsRef.current.plantingAnimation || propsRef.current.activeCandleIgnition) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      if (propsRef.current.placementMode) {
        const pt = raycastGround(e);
        if (pt) {
          hoverRing.visible = false;
          updatePreviewPos(pt.x, pt.z, true);
        }
        return;
      }

      setPointer(e);
      raycaster.setFromCamera(pointerNdc, camera);

      // In candle holder selection mode, ONLY raycast candle holders
      if (propsRef.current.candleSelectHolderMode) {
        const holderMeshes = Array.from(candleHolderEntries.values()).map((h) => h.hitMesh);
        const hHits = raycaster.intersectObjects(holderMeshes, false);
        if (hHits.length > 0) {
          const hid = hHits[0].object.userData.holderId as string;
          const hr = candleHolderEntries.get(hid);
          const lockedSet = propsRef.current.lockedHolderIds || new Set<string>();
          if (hr && !hr.candle && !lockedSet.has(hid)) {
            propsRef.current.onSelectCandleHolder?.(hid);
            if (engineRef.current) {
              const v = getCandleHolderCamera(hr.def, candleGroundY, 0.92, 0.44);
              engineRef.current.camGoalPos = new THREE.Vector3(v.pos.x, v.pos.y, v.pos.z);
              engineRef.current.camGoalTarget = new THREE.Vector3(v.target.x, v.target.y, v.target.z);
            }
            requestRender();
          }
        }
        return;
      }

      // Check lit candles first (inspect candle close-up)
      const candleMeshes = Array.from(candleHolderEntries.values())
        .filter((h) => Boolean(h.candle))
        .map((h) => h.hitMesh);
      if (candleMeshes.length > 0) {
        const cHits = raycaster.intersectObjects(candleMeshes, false);
        if (cHits.length > 0 && cHits[0].distance < 22) {
          const hid = cHits[0].object.userData.holderId as string;
          const hr = candleHolderEntries.get(hid);
          if (hr?.candle) {
            propsRef.current.onSelectPlant(null);
            propsRef.current.onSelectCandle?.(hr.candle);
            if (engineRef.current) {
              const v = getCandleHolderCamera(hr.def, candleGroundY, 0.92, 0.42);
              engineRef.current.camGoalPos = new THREE.Vector3(v.pos.x, v.pos.y, v.pos.z);
              engineRef.current.camGoalTarget = new THREE.Vector3(v.target.x, v.target.y, v.target.z);
            }
            requestRender();
            return;
          }
        }
      }

      // Check existing flower hit cylinders
      const hitMeshes = Array.from(plantGroups.values())
        .filter((entry) => entry.hitMesh.visible)
        .map((entry) => entry.hitMesh);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const pid = hits[0].object.userData.plantId as string;
        const found = plantGroups.get(pid);
        if (found) {
          propsRef.current.onSelectCandle?.(null);
          propsRef.current.onSelectPlant(found.plant);
          const wy = soilSurfaceHeightAt(found.wx, found.wz);
          if (engineRef.current) {
            engineRef.current.camGoalTarget = new THREE.Vector3(found.wx, wy + 0.34, found.wz);
            engineRef.current.camGoalPos = new THREE.Vector3(found.wx + 1.65, wy + 1.48, found.wz + 2.55);
          }
          requestRender();
          return;
        }
      }

      // Check if visitor clicked directly on the Candle Terrace ledge/platform to approach
      if (!propsRef.current.selectedPlantId && !propsRef.current.selectedCandleId && propsRef.current.onCandleTerraceClickedInWalk) {
        const tHits = raycaster.intersectObject(candleTerraceBuild.group, true);
        const hitTerrace = tHits.find((h) => h.object.userData?.isCandleTerrace);
        if (hitTerrace && hitTerrace.distance < 34) {
          propsRef.current.onCandleTerraceClickedInWalk();
          return;
        }
      }

      // Otherwise check if visitor clicked on an open soil bed to approach & plant!
      if (!propsRef.current.selectedPlantId && !propsRef.current.selectedCandleId && propsRef.current.onBedClickedInWalk) {
        const bedHits = raycaster.intersectObject(bedsGroup, true);
        const soilHit = bedHits.find((h) => h.object.userData?.isSoilBed);
        if (soilHit && soilHit.distance < 36) {
          const bedId = soilHit.object.userData.bedId as string;
          const bed = GARDEN_BEDS.find((b) => b.id === bedId);
          if (bed) propsRef.current.onBedClickedInWalk(bed);
        }
      }
    };

    const onWheelWalk = (e: WheelEvent) => {
      if (!useOrbitNow() && engineRef.current) {
        e.preventDefault();
        cancelEntryGlide();
        if (propsRef.current.walkPerspective === 'third') {
          engineRef.current.thirdPersonDist = THREE.MathUtils.clamp(
            engineRef.current.thirdPersonDist + Math.sign(e.deltaY) * 0.45,
            2.4,
            8.0,
          );
        } else {
          // Subtle comfortable FOV zoom adjustment in first-person
          camera.fov = THREE.MathUtils.clamp(camera.fov + Math.sign(e.deltaY) * 2.2, 34, 58);
          camera.updateProjectionMatrix();
        }
        requestRender();
      }
    };

    const onPointerLeave = () => {
      if (hoverRing.visible && !isDraggingPreview) {
        hoverRing.visible = false;
        requestRender();
      }
    };

    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointercancel', finishDrag);
    renderer.domElement.addEventListener('wheel', onWheelWalk, { passive: false });

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (activeLoopRunning) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        activeLoopRunning = false;
      }
      if (propsRef.current.isActive === false) {
        propsRef.current.onContextLostRecoveryNeeded?.();
      } else {
        propsRef.current.onWebGLUnavailable();
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const onResize = () => {
      if (!mount || disposed) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (w < 100 || h < 100) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = new ResizeObserver(() => {
      if (resizeRafId !== null) return;
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = null;
        onResize();
      });
    });
    cleanupRo = ro;
    ro.observe(mount);

    detachListeners = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisChange);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointercancel', finishDrag);
      renderer.domElement.removeEventListener('wheel', onWheelWalk);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
    };

    const startClock = performance.now();
    let lastFrame = startClock;
    let lastUiNotifyMs = 0;
    let lastNearbyBedId: string | null = null;
    let lastNearCandle = false;
    let lastDistrictId: string | null = null;
    let lastLandmarkId: string | null = null;
    let lastNearbyBenchId: string | null = null;
    let lastTimeNotifyMs = 0;
    let lastNavNotifyMs = 0;
    let lastStepIndex = 0;
    let lastYawForTurn = entryZone.yaw;
    let lastAtmIsNight = false;
    let lastArtLightFactor = 0;
    let lastAtmEvalMs = 0;
    let lastAtmConfigSig = '';
    let firstFrameEmitted = false;
    let liveFramesRendered = 0;
    const camGoalScratch = new THREE.Vector3();

    const scheduleAfterSoftDraw = (cb: () => void) => {
      const webgl2 = gl as WebGL2RenderingContext;
      if (typeof webgl2.fenceSync !== 'function') {
        softGlTimerId = window.setTimeout(cb, 80);
        return;
      }
      const sync = webgl2.fenceSync(webgl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      webgl2.flush();
      const poll = () => {
        if (disposed || !activeLoopRunning) {
          if (sync) webgl2.deleteSync(sync);
          return;
        }
        const state = sync ? webgl2.getSyncParameter(sync, webgl2.SYNC_STATUS) : webgl2.SIGNALED;
        if (state === webgl2.UNSIGNALED) {
          softGlTimerId = window.setTimeout(poll, 5);
        } else {
          if (sync) webgl2.deleteSync(sync);
          softGlTimerId = window.setTimeout(cb, 80);
        }
      };
      softGlTimerId = window.setTimeout(poll, 5);
    };

    const tick = (now: number) => {
      if (disposed || document.hidden || propsRef.current.isActive === false) {
        activeLoopRunning = false;
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, (now - lastFrame) / 1000);
      lastFrame = now;
      const elapsed = (now - startClock) / 1000;
      const eng = engineRef.current;
      if (!eng) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      // --- Centralized Dynamic ParkTimeSystem (throttled on mobile / low quality) ---
      const cfg = propsRef.current.timeConfig || DEFAULT_PARK_TIME_CONFIG;
      const prevPreset = propsRef.current.timePreviewPreset || null;
      const atmSig = `${cfg.mode}:${cfg.manualHour.toFixed(2)}:${prevPreset || ''}:${currentQualityApplied}`;
      const atmInterval =
        currentQualityApplied === 'low'
          ? 250
          : currentQualityApplied === 'medium' && deviceProfile.isMobile
            ? deviceProfile.atmosphereIntervalMs
            : 0;
      if (
        forceAtmosphereUpdate ||
        atmSig !== lastAtmConfigSig ||
        atmInterval === 0 ||
        now - lastAtmEvalMs >= atmInterval
      ) {
        forceAtmosphereUpdate = false;
        lastAtmConfigSig = atmSig;
        lastAtmEvalMs = now;
        const atm = evaluateParkAtmosphere(new Date(), cfg, elapsed, prevPreset);
        lastAtmIsNight = atm.isNight;
        lastArtLightFactor = atm.artificialLightFactor;

        const focusX = useOrbitNow() ? controls.target.x : eng.playerPos.x;
        const focusZ = useOrbitNow() ? controls.target.z : eng.playerPos.z;
        skySunMoon.update(atm, focusX, focusZ, camera.position);
        parkLighting.update(atm, focusX, focusZ);

        renderer.toneMappingExposure = atm.exposure;
        if (scene.fog instanceof THREE.Fog) {
          scene.fog.color.set(atm.fogColorHex);
          scene.fog.near = atm.fogNear;
          scene.fog.far = atm.fogFar;
        }
        if (scene.background instanceof THREE.Color) {
          scene.background.set(atm.skyHorizonHex);
        }
        hemi.color.set(atm.hemiSkyHex);
        hemi.groundColor.set(atm.hemiGroundHex);
        hemi.intensity = atm.hemiIntensity;
        fill.color.set(atm.fillColorHex);
        fill.intensity = atm.fillIntensity;
        sun.color.set(atm.sunColorHex);
        sun.intensity = atm.sunIntensity;
        lastSunDirVec.set(atm.sun.dir.x, atm.sun.dir.y, atm.sun.dir.z).normalize();
        for (let i = 0; i < waterMats.length; i += 1) {
          waterMats[i].color.set(atm.waterTintHex);
          waterMats[i].roughness = atm.waterRoughness;
        }

        if (now - lastTimeNotifyMs > 900) {
          lastTimeNotifyMs = now;
          propsRef.current.onTimeSnapshot?.({
            formattedTime: atm.formattedTime,
            phaseId: atm.phaseId,
            phaseLabel: atm.phaseLabel,
            isNight: atm.isNight,
          moonPhaseName: atm.moon.phaseName,
          isPreviewActive: atm.isPreviewActive,
        });
        }
      }

      const orbitActive = useOrbitNow();
      controls.enabled = orbitActive && !isDraggingPreview && !propsRef.current.controlsPaused;

      // --- Walking simulation (realistic speeds, accel/decel, bench sit, guided walk) ---
      if (!orbitActive) {
        let inputFwd = 0;
        let inputStrafe = 0;
        const isShift = keys.has('shift');
        if (!propsRef.current.controlsPaused) {
          if (keys.has('w') || keys.has('arrowup')) inputFwd += 1;
          if (keys.has('s') || keys.has('arrowdown')) inputFwd -= 1;
          if (keys.has('d') || keys.has('arrowright')) inputStrafe += 1;
          if (keys.has('a') || keys.has('arrowleft')) inputStrafe -= 1;

          if (moveInputRef?.current) {
            inputStrafe += moveInputRef.current.x;
            inputFwd += moveInputRef.current.y;
          }
        }

        const hasManualInput = Math.hypot(inputFwd, inputStrafe) > 0.08;
        if (hasManualInput) {
          cancelEntryGlide();
        }
        if (hasManualInput && eng.seatedBenchId) {
          sitOnBench(null);
        }
        if (hasManualInput && eng.activeRoute) {
          // Manual input immediately takes control cleanly
          eng.activeRoute = null;
          guideLine.visible = false;
          propsRef.current.onGuidedNavUpdate?.({
            active: false,
            targetZone: null,
            remainingM: 0,
            arrived: false,
            waypoints: [],
          });
        }

        const baseSpeed = propsRef.current.movementSpeed || DEFAULT_WALK_SPEED;
        const targetSpeedMax = isShift ? Math.max(baseSpeed, BRISK_WALK_SPEED) : baseSpeed;

        let targetVx = 0;
        let targetVz = 0;
        let slope = 0;

        if (eng.seatedBenchId) {
          targetVx = 0;
          targetVz = 0;
        } else if (eng.activeRoute && eng.activeRouteWpIdx < eng.activeRoute.waypoints.length) {
          const wp = eng.activeRoute.waypoints[eng.activeRouteWpIdx];
          const dx = wp.x - eng.playerPos.x;
          const dz = wp.z - eng.playerPos.z;
          const distWp = Math.hypot(dx, dz);
          if (distWp < 1.35) {
            eng.activeRouteWpIdx += 1;
            if (eng.activeRouteWpIdx >= eng.activeRoute.waypoints.length) {
              const arrivedZone = eng.activeRoute.targetZone;
              eng.activeRoute = null;
              guideLine.visible = false;
              propsRef.current.onGuidedNavUpdate?.({
                active: false,
                targetZone: arrivedZone,
                remainingM: 0,
                arrived: true,
                waypoints: [],
              });
            }
          } else {
            const dirX = dx / distWp;
            const dirZ = dz / distWp;
            targetVx = dirX * targetSpeedMax;
            targetVz = dirZ * targetSpeedMax;
            const desiredYaw = Math.atan2(-dirX, -dirZ);
            let diff = desiredYaw - eng.walkYaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            eng.walkYaw += diff * (1 - Math.exp(-dt * 4.5));
          }

          if (eng.activeRoute && now - lastNavNotifyMs > 300) {
            lastNavNotifyMs = now;
            let rem = 0;
            let px = eng.playerPos.x;
            let pz = eng.playerPos.z;
            for (let i = eng.activeRouteWpIdx; i < eng.activeRoute.waypoints.length; i += 1) {
              const wpt = eng.activeRoute.waypoints[i];
              rem += Math.hypot(wpt.x - px, wpt.z - pz);
              px = wpt.x;
              pz = wpt.z;
            }
            propsRef.current.onGuidedNavUpdate?.({
              active: true,
              targetZone: eng.activeRoute.targetZone,
              remainingM: Math.max(0, Math.round(rem)),
              arrived: false,
              waypoints: eng.activeRoute.waypoints,
            });
          }
        } else {
          const mag = Math.hypot(inputFwd, inputStrafe);
          if (mag > 1) {
            inputFwd /= mag;
            inputStrafe /= mag;
          }
          const fwdX = -Math.sin(eng.walkYaw);
          const fwdZ = -Math.cos(eng.walkYaw);
          const rightX = Math.cos(eng.walkYaw);
          const rightZ = -Math.sin(eng.walkYaw);
          targetVx = (fwdX * inputFwd + rightX * inputStrafe) * targetSpeedMax;
          targetVz = (fwdZ * inputFwd + rightZ * inputStrafe) * targetSpeedMax;
        }

        const accel = propsRef.current.reducedMotion ? 1 : 1 - Math.exp(-dt * 8.2);
        eng.playerVel.x = THREE.MathUtils.lerp(eng.playerVel.x, targetVx, accel);
        eng.playerVel.y = THREE.MathUtils.lerp(eng.playerVel.y, targetVz, accel);

        const speed = eng.playerVel.length();
        const prevY = eng.playerPos.y;
        if (!eng.seatedBenchId && speed > 0.03) {
          const nx = eng.playerPos.x + eng.playerVel.x * dt;
          const nz = eng.playerPos.z + eng.playerVel.y * dt;
          const resolved = resolveWalkCollision(nx, nz, 0.52, GARDEN_BEDS);
          eng.playerPos.x = resolved.x;
          eng.playerPos.z = resolved.z;
          const nextGroundY = walkSurfaceHeightAt(resolved.x, resolved.z);
          eng.playerPos.y = THREE.MathUtils.lerp(
            eng.playerPos.y,
            nextGroundY,
            propsRef.current.reducedMotion ? 1 : 1 - Math.exp(-dt * 14),
          );
          slope = (nextGroundY - prevY) / Math.max(0.01, speed * dt);
          // Stride synchronized to physical speed (zero foot sliding!)
          eng.walkPhase += speed * dt * 2.85;
          const stepIdx = Math.floor(eng.walkPhase / Math.PI);
          if (stepIdx !== lastStepIndex) {
            lastStepIndex = stepIdx;
            if (speed > 0.35) {
              const surf = detectFootstepSurface(eng.playerPos.x, eng.playerPos.z);
              eng.envAudio.playFootstep(surf, speed > 2.3);
            }
          }
          dirty = true;
        } else if (!eng.seatedBenchId) {
          eng.playerPos.y = walkSurfaceHeightAt(eng.playerPos.x, eng.playerPos.z);
        }

        let turnDelta = eng.walkYaw - lastYawForTurn;
        while (turnDelta > Math.PI) turnDelta -= Math.PI * 2;
        while (turnDelta < -Math.PI) turnDelta += Math.PI * 2;
        const turnRate = dt > 0.001 ? turnDelta / dt : 0;
        lastYawForTurn = eng.walkYaw;

        const fwdX = -Math.sin(eng.walkYaw);
        const fwdZ = -Math.cos(eng.walkYaw);

        // Restrained, non-nauseating head bob synchronized to stride
        const bob =
          !eng.seatedBenchId && speed > 0.25 && !propsRef.current.reducedMotion
            ? Math.sin(eng.walkPhase * 2) * 0.018 * Math.min(1, speed / 2.2)
            : 0;

        if (propsRef.current.walkPerspective === 'third' || eng.seatedBenchId) {
          cancelEntryGlide();
          avatar.visible = true;
          avatar.position.set(eng.playerPos.x, eng.playerPos.y, eng.playerPos.z);
          avatar.rotation.y = eng.walkYaw + Math.PI;
          updateAvatarAnimation(eng.avatarRig, {
            speed,
            walkPhase: eng.walkPhase,
            turnRate,
            slope,
            timeSec: elapsed,
            isSeated: Boolean(eng.seatedBenchId),
            reducedMotion: propsRef.current.reducedMotion,
          });
          const backDist = eng.seatedBenchId ? 3.2 : eng.thirdPersonDist;
          const camX = eng.playerPos.x + Math.sin(eng.walkYaw) * backDist;
          const camZ = eng.playerPos.z + Math.cos(eng.walkYaw) * backDist;
          const camGround = walkSurfaceHeightAt(camX, camZ);
          const camY = Math.max(
            camGround + 1.05,
            eng.playerPos.y + (eng.seatedBenchId ? 1.85 : 2.38) - eng.walkPitch * 2.1,
          );
          camGoalScratch.set(camX, camY, camZ);
          camera.position.lerp(camGoalScratch, 1 - Math.exp(-dt * 10));
          lookTarget.set(
            eng.playerPos.x + fwdX * 3.0,
            eng.playerPos.y + (eng.seatedBenchId ? 1.1 : 1.45) + eng.walkPitch * 2.4,
            eng.playerPos.z + fwdZ * 3.0,
          );
          camera.lookAt(lookTarget);
        } else if (entryBlend > 0.002 && !propsRef.current.reducedMotion) {
          avatar.visible = false;
          const easeEntry = entryBlend * entryBlend * (3 - 2 * entryBlend);
          const entryBack = easeEntry * 2.8;
          const entryLift = easeEntry * 0.44;
          const effPitch = eng.walkPitch - easeEntry * 0.042;
          const entryFov = 46 + easeEntry * 2.2;
          camera.position.set(
            eng.playerPos.x - fwdX * entryBack,
            eng.playerPos.y + EYE_HEIGHT + bob + entryLift,
            eng.playerPos.z - fwdZ * entryBack,
          );
          lookTarget.set(
            camera.position.x + fwdX * Math.cos(effPitch) * 10,
            camera.position.y + Math.sin(effPitch) * 10,
            camera.position.z + fwdZ * Math.cos(effPitch) * 10,
          );
          camera.lookAt(lookTarget);
          if (Math.abs(camera.fov - entryFov) > 0.04) {
            camera.fov = entryFov;
            camera.updateProjectionMatrix();
          }
          if (liveFramesRendered >= 2) {
            entryBlend *= Math.exp(-dt * 2.35);
            if (entryBlend <= 0.003) {
              entryBlend = 0;
              if (Math.abs(camera.fov - 46) > 0.04) {
                camera.fov = 46;
                camera.updateProjectionMatrix();
              }
            }
          }
          dirty = true;
        } else {
          avatar.visible = false;
          camera.position.set(eng.playerPos.x, eng.playerPos.y + EYE_HEIGHT + bob, eng.playerPos.z);
          lookTarget.set(
            camera.position.x + fwdX * Math.cos(eng.walkPitch) * 10,
            camera.position.y + Math.sin(eng.walkPitch) * 10,
            camera.position.z + fwdZ * Math.cos(eng.walkPitch) * 10,
          );
          camera.lookAt(lookTarget);
        }

        // Update crisp sun shadow anchor around the visitor (tracks live solar arc)
        updateSunShadowAnchor(eng.playerPos.x + fwdX * 8, eng.playerPos.z + fwdZ * 8, true);

        // Throttled UI & ambience updates
        if (now - lastUiNotifyMs > 220) {
          lastUiNotifyMs = now;
          const nearLake = Math.max(0, 1 - Math.hypot(eng.playerPos.x - (-78), eng.playerPos.z - (-78)) / 58);
          eng.envAudio.updateAmbience(lastAtmIsNight, nearLake);

          propsRef.current.onPlayerPositionChange?.({
            x: eng.playerPos.x,
            z: eng.playerPos.z,
            yaw: eng.walkYaw,
          });
          const nearby = findNearbyPlantableBed(eng.playerPos.x, eng.playerPos.z, GARDEN_BEDS, 4.4);
          const nextId = nearby?.bed.id || null;
          if (nextId !== lastNearbyBedId) {
            lastNearbyBedId = nextId;
            propsRef.current.onNearbyBedChange?.(nearby?.bed || null);
          }
          const nearCandle = isNearCandleTerrace(eng.playerPos.x, eng.playerPos.z);
          if (nearCandle !== lastNearCandle) {
            lastNearCandle = nearCandle;
            propsRef.current.onNearbyCandleTerraceChange?.(nearCandle);
          }
          const nearBench = eng.seatedBenchId ? null : findNearbyBench(eng.playerPos.x, eng.playerPos.z, 2.6);
          const nextBenchId = nearBench?.id || null;
          if (nextBenchId !== lastNearbyBenchId) {
            lastNearbyBenchId = nextBenchId;
            propsRef.current.onNearbyBenchChange?.(nearBench);
          }
          const distReg = detectDistrictAtPoint(eng.playerPos.x, eng.playerPos.z);
          const nextDistId = distReg?.zoneId || null;
          if (nextDistId !== lastDistrictId && distReg) {
            lastDistrictId = nextDistId;
            propsRef.current.onDistrictChange?.(distReg.zoneId, distReg.name, distReg.subtitle);
          }
          let bestLm: InteractiveLandmarkDef | null = null;
          let bestLmD = Infinity;
          for (const lm of PARK_INTERACTIVE_LANDMARKS) {
            const d = Math.hypot(eng.playerPos.x - lm.x, eng.playerPos.z - lm.z);
            if (d <= lm.radius && d < bestLmD) {
              bestLmD = d;
              bestLm = lm;
            }
          }
          const nextLmId = bestLm?.id || null;
          if (nextLmId !== lastLandmarkId) {
            lastLandmarkId = nextLmId;
            propsRef.current.onNearbyLandmarkChange?.(bestLm);
          }
        }
      } else {
        cancelEntryGlide();
        avatar.visible = false;
        // Orbit camera glide transitions (overview, bed approach, flower inspection, planting close-up)
        if (eng.camGoalPos && eng.camGoalTarget) {
          const alpha = propsRef.current.reducedMotion ? 1 : 1 - Math.exp(-dt * 4.8);
          camera.position.lerp(eng.camGoalPos, alpha);
          controls.target.lerp(eng.camGoalTarget, alpha);
          dirty = true;
          if (camera.position.distanceTo(eng.camGoalPos) < 0.06) {
            camera.position.copy(eng.camGoalPos);
            controls.target.copy(eng.camGoalTarget);
            eng.camGoalPos = null;
            eng.camGoalTarget = null;
          }
        }
        controls.update();
        updateSunShadowAnchor(controls.target.x, controls.target.z);
      }

      // --- Spatial Flower LOD & Gentle Breeze Sway ---
      const shouldCheckLod = forceLodCheck || now - lastLodCheckMs > 300;
      if (shouldCheckLod) {
        lastLodCheckMs = now;
        forceLodCheck = false;
      }
      const camX = camera.position.x;
      const camZ = camera.position.z;

      for (const entry of plantGroups.values()) {
        const isAnimating =
          propsRef.current.plantingAnimation && propsRef.current.plantingAnimation.id === entry.plant.id;
        if (isAnimating) continue;
        if (shouldCheckLod) {
          const dSq = (entry.wx - camX) * (entry.wx - camX) + (entry.wz - camZ) * (entry.wz - camZ);
          const near = dSq < WALK_LOD_DIST_SQ;
          if (entry.root.visible !== near || entry.proxy.visible !== !near) {
            entry.root.visible = near;
            entry.proxy.visible = !near;
            dirty = true;
          }
        }
        if (entry.root.visible && !propsRef.current.reducedMotion && !isSoftwareGl) {
          entry.root.rotation.z = Math.sin(elapsed * 1.15 + entry.phase) * 0.025;
          entry.root.rotation.x = Math.cos(elapsed * 0.85 + entry.phase * 1.3) * 0.015;
          dirty = true;
        }
      }

      // --- Close-up 6-Stage Planting Animation ---
      const anim = propsRef.current.plantingAnimation;
      if (anim) {
        if (eng.animActiveId !== anim.id) {
          eng.animActiveId = anim.id;
          eng.animStartMs = now;
          if (eng.animSpecimen) {
            disposeObjectTree(eng.animSpecimen);
            scene.remove(eng.animSpecimen);
          }
          const sp = buildGardenSpecimen({
            species: anim.species,
            varietyId: anim.varietyId,
            colorHex: anim.colorHex,
            seed: hashStringToSeed(anim.id),
            textures,
            includeRootBall: true,
          });
          sp.scale.multiplyScalar(1.25);
          scene.add(sp);
          eng.animSpecimen = sp;
          const sy = soilSurfaceHeightAt(anim.x, anim.z);
          eng.camGoalTarget = new THREE.Vector3(anim.x, sy + 0.3, anim.z);
          eng.camGoalPos = new THREE.Vector3(anim.x + 1.45, sy + 1.42, anim.z + 2.45);
        }

        const sy = soilSurfaceHeightAt(anim.x, anim.z);
        const t = propsRef.current.reducedMotion || anim.skipRequested ? 5.2 : (now - eng.animStartMs) / 1000;
        const finish = () => {
          trowel.visible = false;
          wateringCan.visible = false;
          soilHollow.visible = false;
          waterDrops.visible = false;
          if (eng.animSpecimen) {
            disposeObjectTree(eng.animSpecimen);
            scene.remove(eng.animSpecimen);
            eng.animSpecimen = null;
          }
          eng.animActiveId = null;
          propsRef.current.onPlantAnimationComplete();
          syncPlants();
          dirty = true;
        };

        if (t >= 4.95) {
          finish();
        } else {
          // 1. Trowel opens small planting hollow (0..1.3s)
          const sp = eng.animSpecimen!;
          soilHollow.visible = true;
          soilHollow.position.set(anim.x, sy + 0.005, anim.z);
          const holeScale = Math.min(1, t / 0.9) * (t > 3.1 ? Math.max(0.05, 1 - (t - 3.1) / 0.8) : 1);
          soilHollow.scale.set(holeScale, 1, holeScale);

          if (t < 1.35) {
            trowel.visible = true;
            const p = t / 1.35;
            trowel.position.set(anim.x + 0.22 - Math.sin(p * Math.PI) * 0.14, sy + 0.26 - Math.sin(p * Math.PI) * 0.19, anim.z + 0.1);
            trowel.rotation.set(0.75 + Math.sin(p * Math.PI * 2) * 0.35, -0.5, 0.25);
            sp.position.set(anim.x, sy + 0.55, anim.z);
            sp.visible = false;
            wateringCan.visible = false;
            waterDrops.visible = false;
          } else if (t < 2.65) {
            // 2. Flower lowers gently with root ball into prepared hollow
            trowel.visible = false;
            sp.visible = true;
            const p = THREE.MathUtils.smoothstep((t - 1.35) / 1.15, 0, 1);
            sp.position.set(anim.x, sy + (1 - p) * 0.42 - 0.01, anim.z);
            const rb = sp.getObjectByName('root-ball');
            if (rb) rb.visible = true;
            wateringCan.visible = false;
            waterDrops.visible = false;
          } else if (t < 3.45) {
            // 3. Soil settles back cleanly around stem base
            sp.position.set(anim.x, sy - 0.01, anim.z);
            const rb = sp.getObjectByName('root-ball');
            if (rb) rb.visible = false;
            trowel.visible = true;
            const p = (t - 2.65) / 0.8;
            trowel.position.set(anim.x + 0.18, sy + 0.14 + Math.sin(p * Math.PI) * 0.08, anim.z + 0.14);
            trowel.rotation.set(1.15, -0.9 + p * 0.7, 0.2);
          } else {
            // 4. Watering can tips gentle stream of water droplets
            trowel.visible = false;
            sp.position.set(anim.x, sy - 0.01, anim.z);
            wateringCan.visible = true;
            const p = Math.min(1, (t - 3.45) / 1.2);
            const tilt = Math.sin(p * Math.PI) * 0.58;
            wateringCan.position.set(anim.x + 0.42, sy + 0.36, anim.z + 0.04);
            wateringCan.rotation.set(0, -Math.PI * 0.5, tilt);
            waterDrops.visible = p > 0.1 && p < 0.9;
            if (waterDrops.visible) {
              for (let i = 0; i < 18; i += 1) {
                const dtPhase = ((elapsed * 3.2 + i * 0.17) % 1);
                dropDummy.position.set(
                  anim.x + 0.14 - dtPhase * 0.16 + Math.sin(i * 4.1) * 0.03,
                  sy + 0.36 - dtPhase * 0.34,
                  anim.z + Math.cos(i * 3.7) * 0.05,
                );
                dropDummy.scale.setScalar(1 - dtPhase * 0.45);
                dropDummy.updateMatrix();
                waterDrops.setMatrixAt(i, dropDummy.matrix);
              }
              waterDrops.instanceMatrix.needsUpdate = true;
            }
          }
          dirty = true;
        }
      }

      // --- Candle Flame Shader Animation & Distance LOD (32m) ---
      const terraceDistSq =
        (CANDLE_TERRACE_ANCHOR.x - camX) * (CANDLE_TERRACE_ANCHOR.x - camX) +
        (CANDLE_TERRACE_ANCHOR.z - camZ) * (CANDLE_TERRACE_ANCHOR.z - camZ);
      const nearTerrace = terraceDistSq < 32 * 32;

      for (const hr of candleHolderEntries.values()) {
        if (hr.specimen?.flame) {
          if (nearTerrace && !propsRef.current.reducedMotion && !isSoftwareGl) {
            hr.specimen.flame.uniforms.uTime.value = elapsed;
            hr.specimen.flame.haloMesh.visible = true;
            hr.specimen.flame.haloMesh.quaternion.copy(camera.quaternion);
            dirty = true;
          } else {
            hr.specimen.flame.haloMesh.visible = nearTerrace;
          }
        }
        if (hr.glowDecal) {
          hr.glowDecal.visible = nearTerrace;
        }
      }

      if (candleLightCluster.visible && nearTerrace && !propsRef.current.reducedMotion && !isSoftwareGl) {
        const pulse = 1 + Math.sin(elapsed * 4.3) * 0.06 + Math.cos(elapsed * 7.1) * 0.04;
        const nightBoost = 1 + lastArtLightFactor * 0.95;
        candleLightCluster.intensity = Math.min(2.1, candleLightCluster.intensity * 0.9 + 0.56 * nightBoost * pulse * 0.1);
      }

      // --- Realistic ~6s Wooden Matchstick Candle Ignition Sequence ---
      const ignite = propsRef.current.activeCandleIgnition;
      if (ignite) {
        const hDef = getCandleHolderById(ignite.holderId);
        if (!hDef) {
          propsRef.current.onCandleIgnitionComplete?.();
        } else {
          if (candleIgniteActiveId !== ignite.id) {
            candleIgniteActiveId = ignite.id;
            candleIgniteStartMs = now;
            if (candleIgniteSpecimen) {
              disposeObjectTree(candleIgniteSpecimen.group);
              scene.remove(candleIgniteSpecimen.group);
            }
            if (candleIgniteGlow) {
              candleIgniteGlow.geometry.dispose();
              (candleIgniteGlow.material as THREE.Material).dispose();
              scene.remove(candleIgniteGlow);
            }
            const varieties = propsRef.current.candleVarieties || DEFAULT_CANDLE_VARIETIES;
            const variety = resolveCandleVariety(ignite.candleType, varieties);
            candleIgniteSpecimen = buildCandleSpecimen({
              variety,
              holderStyle: hDef.holderStyle,
              heightScale: hDef.candleHeightScale,
              seed: hDef.seed,
              lit: true,
              includeHolder: false,
              includeFlame: true,
              textures,
            });
            const dishTop = hDef.holderStyle === 'stone' ? 0.032 : hDef.holderStyle === 'ceramic' ? 0.036 : 0.028;
            candleIgniteSpecimen.group.position.set(
              hDef.worldX,
              candleGroundY + hDef.surfaceOffsetY + dishTop,
              hDef.worldZ,
            );
            candleIgniteSpecimen.group.rotation.y = hDef.rotation;
            if (candleIgniteSpecimen.flame) {
              candleIgniteSpecimen.flame.uniforms.uIntensity.value = 0;
            }
            candleIgniteSpecimen.waxMaterial.emissiveIntensity = 0;
            (candleIgniteSpecimen.emberMesh.material as THREE.MeshBasicMaterial).opacity = 0;
            scene.add(candleIgniteSpecimen.group);

            candleIgniteGlow = buildCandleGlowDecal(sharedGlowTex);
            candleIgniteGlow.position.set(hDef.worldX, candleGroundY + hDef.surfaceOffsetY + 0.005, hDef.worldZ);
            (candleIgniteGlow.material as THREE.MeshBasicMaterial).opacity = 0;
            scene.add(candleIgniteGlow);

            const camV = getCandleHolderCamera(hDef, candleGroundY, 0.86, 0.40);
            eng.camGoalPos = new THREE.Vector3(camV.pos.x, camV.pos.y, camV.pos.z);
            eng.camGoalTarget = new THREE.Vector3(camV.target.x, camV.target.y, camV.target.z);
            candleLightIgnition.visible = true;
            matchObj.group.visible = true;
          }

          const t = propsRef.current.reducedMotion || ignite.skipRequested ? 6.0 : (now - candleIgniteStartMs) / 1000;
          const finishIgnite = () => {
            matchObj.group.visible = false;
            candleLightIgnition.visible = false;
            if (candleIgniteSpecimen) {
              disposeObjectTree(candleIgniteSpecimen.group);
              scene.remove(candleIgniteSpecimen.group);
              candleIgniteSpecimen = null;
            }
            if (candleIgniteGlow) {
              candleIgniteGlow.geometry.dispose();
              (candleIgniteGlow.material as THREE.Material).dispose();
              scene.remove(candleIgniteGlow);
              candleIgniteGlow = null;
            }
            candleIgniteActiveId = null;
            const terr = getCandleTerraceCamera(candleGroundY);
            eng.camGoalPos = new THREE.Vector3(terr.pos.x, terr.pos.y, terr.pos.z);
            eng.camGoalTarget = new THREE.Vector3(terr.target.x, terr.target.y, terr.target.z);
            propsRef.current.onCandleIgnitionComplete?.();
            syncCandles();
            dirty = true;
          };

          if (t >= 5.75) {
            finishIgnite();
          } else if (candleIgniteSpecimen) {
            const dishTop = hDef.holderStyle === 'stone' ? 0.032 : hDef.holderStyle === 'ceramic' ? 0.036 : 0.028;
            const wickY = candleGroundY + hDef.surfaceOffsetY + dishTop + candleIgniteSpecimen.wickTipLocalY;
            const wickPos = new THREE.Vector3(hDef.worldX, wickY, hDef.worldZ);

            // Offset matchstick approach gently toward terrace center side
            const dx = CANDLE_TERRACE_ANCHOR.x - hDef.worldX;
            const dz = CANDLE_TERRACE_ANCHOR.z - hDef.worldZ;
            const dl = Math.hypot(dx, dz) || 1;
            const sideX = -dz / dl;
            const sideZ = dx / dl;
            const entryPos = wickPos.clone().add(new THREE.Vector3(sideX * 0.28 + (dx / dl) * 0.14, 0.14, sideZ * 0.28 + (dz / dl) * 0.14));
            const touchPos = wickPos.clone().add(new THREE.Vector3(sideX * 0.012, 0.004, sideZ * 0.012));

            matchObj.flame.uniforms.uTime.value = elapsed;
            matchObj.flame.haloMesh.quaternion.copy(camera.quaternion);
            if (candleIgniteSpecimen.flame) {
              candleIgniteSpecimen.flame.uniforms.uTime.value = elapsed;
              candleIgniteSpecimen.flame.haloMesh.quaternion.copy(camera.quaternion);
            }

            if (t < 0.95) {
              // 1. Match enters and flares to life
              const p = THREE.MathUtils.smoothstep(t / 0.95, 0, 1);
              matchObj.group.position.copy(entryPos).add(new THREE.Vector3(sideX * (1 - p) * 0.12, (1 - p) * 0.05, sideZ * (1 - p) * 0.12));
              matchObj.group.lookAt(wickPos.x, wickPos.y + 0.06, wickPos.z);
              matchObj.flame.uniforms.uIntensity.value = p;
              candleLightIgnition.position.copy(matchObj.group.position).add(new THREE.Vector3(0, 0.05, 0));
              candleLightIgnition.intensity = p * 0.85;
            } else if (t < 2.2) {
              // 2. Match moves smoothly down toward wick tip
              const p = THREE.MathUtils.smoothstep((t - 0.95) / 1.25, 0, 1);
              matchObj.group.position.lerpVectors(entryPos, touchPos, p);
              matchObj.group.lookAt(wickPos.x, wickPos.y + 0.03, wickPos.z);
              matchObj.flame.uniforms.uIntensity.value = 1;
              candleLightIgnition.position.copy(matchObj.group.position).add(new THREE.Vector3(0, 0.04, 0));
              candleLightIgnition.intensity = 0.85;
            } else if (t < 2.9) {
              // 3. Match touches wick; wick ember glows
              const p = THREE.MathUtils.smoothstep((t - 2.2) / 0.7, 0, 1);
              matchObj.group.position.copy(touchPos);
              matchObj.group.lookAt(wickPos.x, wickPos.y + 0.02, wickPos.z);
              (candleIgniteSpecimen.emberMesh.material as THREE.MeshBasicMaterial).opacity = p;
              candleLightIgnition.position.copy(wickPos).add(new THREE.Vector3(0, 0.05, 0));
              candleLightIgnition.intensity = 0.9 + p * 0.15;
            } else if (t < 4.35) {
              // 4. Candle flame catches and grows smoothly; granite warms beneath
              const p = THREE.MathUtils.smoothstep((t - 2.9) / 1.45, 0, 1);
              matchObj.group.position.lerpVectors(touchPos, entryPos, p * 0.6);
              matchObj.flame.uniforms.uIntensity.value = 1 - p * 0.35;
              if (candleIgniteSpecimen.flame) {
                candleIgniteSpecimen.flame.uniforms.uIntensity.value = p;
              }
              candleIgniteSpecimen.waxMaterial.emissiveIntensity = p * 0.14;
              if (candleIgniteGlow) {
                (candleIgniteGlow.material as THREE.MeshBasicMaterial).opacity = p * 0.72;
              }
              candleLightIgnition.position.copy(wickPos).add(new THREE.Vector3(0, 0.08, 0));
              candleLightIgnition.intensity = 0.95 + p * 0.25;
            } else {
              // 5. Match withdraws & extinguishes cleanly; candle flame settles
              const p = THREE.MathUtils.smoothstep((t - 4.35) / 1.4, 0, 1);
              matchObj.group.position.lerpVectors(
                touchPos.clone().lerp(entryPos, 0.6),
                entryPos.clone().add(new THREE.Vector3(0, 0.18, 0)),
                p,
              );
              matchObj.flame.uniforms.uIntensity.value = Math.max(0, 0.65 * (1 - p * 1.4));
              matchObj.group.visible = p < 0.85;
              if (candleIgniteSpecimen.flame) {
                candleIgniteSpecimen.flame.uniforms.uIntensity.value = 1;
              }
              candleIgniteSpecimen.waxMaterial.emissiveIntensity = 0.14;
              if (candleIgniteGlow) {
                (candleIgniteGlow.material as THREE.MeshBasicMaterial).opacity = 0.72;
              }
              candleLightIgnition.position.copy(wickPos).add(new THREE.Vector3(0, 0.08, 0));
              candleLightIgnition.intensity = 1.0 - p * 0.3;
            }
            dirty = true;
          }
        }
      }

      // Gently animate lake ripples, flowing creek water & fountains
      if (expandedDistricts && !propsRef.current.reducedMotion && !isSoftwareGl) {
        expandedDistricts.update(elapsed, false);
        dirty = true;
      }

      let renderedThisFrame = false;
      if (dirty) {
        renderer.render(scene, camera);
        renderedThisFrame = true;
        liveFramesRendered += 1;
        dirty = !firstFrameEmitted && liveFramesRendered < 2;
        if (!firstFrameEmitted && liveFramesRendered >= 2) {
          firstFrameEmitted = true;
          emitProgress(1, 'Opening the garden', true);
          const delayMs = propsRef.current.reducedMotion || isSoftwareGl ? 150 : 950;
          hydrationDelayTimer = window.setTimeout(() => {
            hydrationDelayTimer = null;
            scheduleNextHydration();
          }, delayMs);
        }
      }

      if (isSoftwareGl && renderedThisFrame) {
        scheduleAfterSoftDraw(() => {
          if (!disposed && activeLoopRunning && !document.hidden && propsRef.current.isActive !== false) {
            rafId = requestAnimationFrame(tick);
          }
        });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    // Progressive Phase-2 hydration sliced per district via requestIdleCallback so
    // initial entry glides smoothly and distant districts compile shaders without hitches.
    const hydrationQueue: Array<() => THREE.Object3D | void> = [
      () => {
        const landscapeGroup = buildLandscapeDetails(textures);
        scene.add(landscapeGroup);
        dirty = true;
        return landscapeGroup;
      },
      () => {
        const sliced = buildExpandedParkDistrictsSliced(textures, maxAniso);
        sliced.detailGroup.visible = currentQualityApplied !== 'low';
        expandedDistricts = sliced;
        scene.add(sliced.group);
        // Queue each individual district as its own idle micro-slice
        const insertAt = hydrationIndex;
        const microTasks = sliced.districtTasks.map((runDistrict) => () => {
          runDistrict();
          registerWaterMats(sliced.group, 0.7, 0.3);
          dirty = true;
          return sliced.group;
        });
        hydrationQueue.splice(insertAt, 0, ...microTasks);
        dirty = true;
        return sliced.group;
      },
      () => {
        const forestQuality: ParkQualityPreset = isSoftwareGl
          ? 'low'
          : currentQualityApplied;
        const expandedForest = buildExpandedParkForest(
          textures,
          leafClusterTex,
          forestQuality,
        );
        scene.add(expandedForest);
        dirty = true;
        return expandedForest;
      },
    ];
    let hydrationIndex = 0;
    const scheduleNextHydration = () => {
      if (disposed || document.hidden || propsRef.current.isActive === false) return;
      if (hydrationIdleHandle !== null) return;
      if (hydrationIndex >= hydrationQueue.length) return;
      hydrationIdleHandle = scheduleIdleTask(() => {
        hydrationIdleHandle = null;
        if (disposed || document.hidden || propsRef.current.isActive === false) return;
        const step = hydrationQueue[hydrationIndex];
        hydrationIndex += 1;
        const addedObj = typeof step === 'function' ? step() : undefined;
        if (
          addedObj &&
          !isSoftwareGl &&
          typeof renderer.compileAsync === 'function'
        ) {
          void renderer
            .compileAsync(addedObj, camera, scene)
            .catch(() => {})
            .finally(() => {
              if (!disposed) {
                dirty = true;
                scheduleNextHydration();
              }
            });
          return;
        }
        scheduleNextHydration();
      }, 420);
    };

    // Pre-warm shaders incrementally on real GPUs before dismissing the sanctuary poster
    emitProgress(0.92, 'Warming garden lighting');
    if (!isSoftwareGl) {
      try {
        if (typeof renderer.compileAsync === 'function') {
          await renderer.compileAsync(scene, camera);
        } else {
          renderer.compile(scene, camera);
        }
      } catch {
        // Non-fatal fallback
      }
      if (disposed) return;
    }

    emitProgress(0.97, 'Opening the garden');
    await yieldFrame();
    if (disposed) return;

    lastFrame = performance.now();
    if (propsRef.current.isActive !== false && !document.hidden) {
      activeLoopRunning = true;
      rafId = requestAnimationFrame(tick);
    }
    })();

    return () => {
      disposed = true;
      activeLoopRunning = false;
      if (hydrationDelayTimer !== null) {
        window.clearTimeout(hydrationDelayTimer);
        hydrationDelayTimer = null;
      }
      if (hydrationIdleHandle !== null) {
        cancelIdleTask(hydrationIdleHandle);
        hydrationIdleHandle = null;
      }
      if (softGlTimerId) {
        window.clearTimeout(softGlTimerId);
        softGlTimerId = 0;
      }
      cancelAnimationFrame(rafId);
      if (resizeRafId !== null) cancelAnimationFrame(resizeRafId);
      cleanupRo?.disconnect();
      detachListeners();
      cleanupControls?.dispose();

      cleanupSkySunMoon?.dispose();
      cleanupParkLighting?.dispose();
      cleanupEnvAudio?.dispose();
      cleanupGuideLineGeo?.dispose();
      cleanupGuideLineMat?.dispose();
      cleanupEnvTex?.dispose();
      cleanupPmrem?.dispose();
      cleanupLeafClusterTex?.dispose();
      cleanupSharedGlowTex?.dispose();
      cleanupTextures?.dispose();
      if (cleanupScene) disposeObjectTree(cleanupScene);
      cleanupRenderer?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep live plants synced (defer when kept-alive and hidden)
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (isActive) {
      eng.syncPlants();
    } else {
      eng.markPlantsDirty();
    }
  }, [plants, plantingAnimation, isActive]);

  // Keep live candles, holders, wings, and highlights synced (defer when kept-alive and hidden)
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (isActive) {
      eng.syncCandles();
    } else {
      eng.markCandlesDirty();
    }
  }, [
    candles,
    candleVarieties,
    lockedHolderIds,
    selectedCandleId,
    candleSelectHolderMode,
    selectedCandleHolderId,
    previewCandleType,
    activeCandleIgnition,
    isActive,
  ]);

  // Hard-pause & resume rendering + ambient audio when switching archive tabs
  useEffect(() => {
    engineRef.current?.setActive(isActive);
  }, [isActive]);

  // Frame the Candle Remembrance Terrace smoothly when requested
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !focusCandleTerraceSignal) return;
    const vantage = getCandleTerraceCamera(eng.candleGroundY);
    eng.camGoalPos = new THREE.Vector3(vantage.pos.x, vantage.pos.y, vantage.pos.z);
    eng.camGoalTarget = new THREE.Vector3(vantage.target.x, vantage.target.y, vantage.target.z);
    eng.requestRender();
  }, [focusCandleTerraceSignal]);

  // Toggle placement preview & smoothly glide camera to preferred approached bed
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.previewGroup.visible = placementMode && !plantingAnimation;
    if (!placementMode) {
      eng.hoverRing.visible = false;
      return;
    }
    eng.rebuildPreviewSpecimen();
    const spot = findSuggestedPlantingSpot(placementSpecies, plants, preferredBedId);
    eng.updatePreviewPos(spot.x, spot.z, false);

    // Frame the chosen/approached flower bed comfortably
    const bed =
      (preferredBedId && GARDEN_BEDS.find((b) => b.id === preferredBedId)) ||
      GARDEN_BEDS.find((b) => Math.hypot(b.centerX - spot.x, b.centerZ - spot.z) < Math.max(b.radiusX, b.radiusZ) + 2) ||
      GARDEN_BEDS[2];
    const vantage = getBedApproachCamera(bed, eng.playerPos.x, eng.playerPos.z);
    eng.camGoalPos = new THREE.Vector3(vantage.pos.x, vantage.pos.y, vantage.pos.z);
    eng.camGoalTarget = new THREE.Vector3(vantage.target.x, vantage.target.y, vantage.target.z);
    eng.requestRender();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placementMode, preferredBedId]);

  // Rebuild ghost specimen if user changes flower species/variety during placement
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !placementMode) return;
    eng.rebuildPreviewSpecimen();
    eng.updatePreviewPos(eng.lastPreviewCoords.x, eng.lastPreviewCoords.z, eng.isPinned);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placementSpecies, placementVarietyId, placementColorHex]);

  // Selection ring tracking
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (!selectedPlantId) {
      eng.selectionRing.visible = false;
      eng.requestRender();
      return;
    }
    const found = eng.plantGroups.get(selectedPlantId);
    if (found) {
      const wy = soilSurfaceHeightAt(found.wx, found.wz);
      eng.selectionRing.position.set(found.wx, wy + 0.03, found.wz);
      eng.selectionRing.visible = true;
      eng.requestRender();
    }
  }, [selectedPlantId]);

  // Handle "Find open spot" helper
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !findOpenSpotSignal || !placementMode) return;
    const spot = findSuggestedPlantingSpot(placementSpecies, plants, preferredBedId);
    eng.updatePreviewPos(spot.x, spot.z, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findOpenSpotSignal]);

  // Handle Zoom In / Out buttons cleanly
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !zoomSignal || !zoomSignal.seq) return;
    if (viewMode === 'overview' || placementMode) {
      const offset = eng.camera.position.clone().sub(eng.controls.target);
      const factor = zoomSignal.dir > 0 ? 0.78 : 1.28;
      const newLen = THREE.MathUtils.clamp(offset.length() * factor, 3.2, 260);
      offset.setLength(newLen);
      eng.camGoalPos = eng.controls.target.clone().add(offset);
      eng.camGoalTarget = eng.controls.target.clone();
    } else if (walkPerspective === 'third') {
      eng.thirdPersonDist = THREE.MathUtils.clamp(
        eng.thirdPersonDist + (zoomSignal.dir > 0 ? -0.9 : 0.9),
        2.4,
        8.0,
      );
    } else {
      eng.camera.fov = THREE.MathUtils.clamp(eng.camera.fov + (zoomSignal.dir > 0 ? -5 : 5), 34, 58);
      eng.camera.updateProjectionMatrix();
    }
    eng.requestRender();
  }, [zoomSignal, viewMode, placementMode, walkPerspective]);

  // Jump smoothly to any of the 7 connected park zones
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !focusZoneSignal.seq) return;
    const zDef = PARK_ZONES.find((z) => z.id === focusZoneSignal.zone) || PARK_ZONES[0];
    if (focusZoneSignal.zone === 'outer_loop' || viewMode === 'overview') {
      eng.camGoalPos = new THREE.Vector3(zDef.overviewPos.x, zDef.overviewPos.y, zDef.overviewPos.z);
      eng.camGoalTarget = new THREE.Vector3(
        zDef.overviewTarget.x,
        zDef.overviewTarget.y,
        zDef.overviewTarget.z,
      );
    } else {
      eng.teleportPlayerTo(zDef.spawn.x, zDef.spawn.z, zDef.yaw);
    }
    eng.requestRender();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusZoneSignal]);

  // Transition cleanly when toggling between Walk and Overview view modes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (viewMode === 'overview') {
      const ov = PARK_ZONES.find((z) => z.id === 'outer_loop')!;
      eng.camGoalPos = new THREE.Vector3(ov.overviewPos.x, ov.overviewPos.y, ov.overviewPos.z);
      eng.camGoalTarget = new THREE.Vector3(ov.overviewTarget.x, ov.overviewTarget.y, ov.overviewTarget.z);
    } else {
      eng.camGoalPos = null;
      eng.camGoalTarget = null;
    }
    eng.requestRender();
  }, [viewMode]);

  // Approach a specific flower bed smoothly (triggered when user clicks "Plant here" prompt near a bed)
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !approachBedSignal?.seq) return;
    const bed = GARDEN_BEDS.find((b) => b.id === approachBedSignal.bedId);
    if (!bed) return;
    const vantage = getBedApproachCamera(bed, eng.playerPos.x, eng.playerPos.z);
    eng.camGoalPos = new THREE.Vector3(vantage.pos.x, vantage.pos.y, vantage.pos.z);
    eng.camGoalTarget = new THREE.Vector3(vantage.target.x, vantage.target.y, vantage.target.z);
    eng.requestRender();
  }, [approachBedSignal]);

  // Reset camera back to Main Entrance facing the Apshan Thapa Magar Memorial Park sign
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || !resetCameraSignal) return;
    const entry = PARK_ZONES[0];
    if (viewMode === 'overview') {
      const ov = PARK_ZONES.find((z) => z.id === 'outer_loop')!;
      eng.camGoalPos = new THREE.Vector3(ov.overviewPos.x, ov.overviewPos.y, ov.overviewPos.z);
      eng.camGoalTarget = new THREE.Vector3(ov.overviewTarget.x, ov.overviewTarget.y, ov.overviewTarget.z);
    } else {
      eng.teleportPlayerTo(entry.spawn.x, entry.spawn.z, entry.yaw);
    }
    eng.requestRender();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetCameraSignal]);

  // Apply Atmosphere preset dynamically without rebuilding WebGL scene
  useEffect(() => {
    engineRef.current?.applyAtmosphere(atmospherePreset);
  }, [atmospherePreset]);

  // Apply Quality preset dynamically without rebuilding WebGL scene
  useEffect(() => {
    engineRef.current?.applyQuality(qualityPreset);
  }, [qualityPreset]);

  // Sync optional Web Audio environment sound controls (strictly opt-in & silenced when hidden)
  useEffect(() => {
    const audio = engineRef.current?.envAudio;
    if (!audio) return;
    audio.setVolume(envAudioVolume);
    audio.setMuted(globalMuted);
    void audio.setEnabled(isActive && envAudioEnabled);
  }, [envAudioEnabled, envAudioVolume, globalMuted, isActive]);

  // Handle Bench Sit / Rest commands
  useEffect(() => {
    if (!sitCommandSeq || !sitCommandSeq.seq) return;
    engineRef.current?.sitOnBench(sitCommandSeq.benchId);
  }, [sitCommandSeq]);

  // Start / Stop / Recalculate real-path guided navigation
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (guidedNavActive && guidedNavTargetZone) {
      eng.startGuidedRoute(guidedNavTargetZone);
    } else if (!guidedNavActive) {
      eng.startGuidedRoute(null);
    }
  }, [guidedNavActive, guidedNavTargetZone, guidedNavRecalcSeq]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full touch-none select-none cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D Apshan Thapa Magar Memorial Park"
    />
  );
}
