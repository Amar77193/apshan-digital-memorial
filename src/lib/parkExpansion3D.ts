import * as THREE from 'three';
import {
  ARBORETUM_ANCHOR,
  BOTANICAL_ANCHOR,
  CREEK_HALF_WIDTH,
  CREEK_POINTS,
  FACILITIES_ANCHOR,
  HILLTOP_ANCHOR,
  LAKESIDE_SANCTUARY_ANCHOR,
  LAKE_ANCHOR,
  MAINTENANCE_ANCHOR,
  MEADOW_ANCHOR,
  ORCHARD_ANCHOR,
  PARK_BRIDGES,
  PARK_EXPANSION_TREES,
  PARK_SIGNPOSTS,
  PAVILION_ANCHOR,
  SCULPTURE_ANCHOR,
  isPointInCreek,
  isPointInLake,
  isPointOnAnyParkPath,
  parkGroundHeightAt,
  sampleLakeShoreline,
  type BridgeDef,
  type ExpandedTreePlacement,
} from './parkLayout';
import type { GardenTextureSet } from './gardenTextures';

export type ParkQualityPreset = 'high' | 'medium' | 'low';

export interface ExpandedDistrictsHandle {
  group: THREE.Group;
  detailGroup: THREE.Group; // Meadows/ferns/extra blooms toggled on Low quality if needed
  update: (elapsed: number, reducedMotion: boolean) => void;
}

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

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  aniso = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

function makeWaterNormalRippleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3B6770';
  ctx.fillRect(0, 0, 256, 256);
  const rng = seededRng(7711);
  for (let i = 0; i < 420; i += 1) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rw = 10 + rng() * 34;
    const rh = 1.5 + rng() * 3.5;
    ctx.fillStyle = rng() > 0.45 ? 'rgba(195,228,232,0.13)' : 'rgba(24,52,60,0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y, rw, rh, (rng() - 0.5) * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Shared natural PBR materials consistent with the original park's stone/timber/bronze palette. */
function makeSharedMats(textures: GardenTextureSet) {
  return {
    stone: new THREE.MeshStandardMaterial({
      color: '#989184',
      map: textures.stoneMap,
      bumpMap: textures.stoneBump,
      bumpScale: 0.036,
      roughness: 0.92,
      metalness: 0,
      envMapIntensity: 0.16,
    }),
    stoneLight: new THREE.MeshStandardMaterial({
      color: '#AEA798',
      map: textures.stoneMap,
      bumpMap: textures.stoneBump,
      bumpScale: 0.025,
      roughness: 0.89,
      metalness: 0,
      envMapIntensity: 0.18,
    }),
    stoneDark: new THREE.MeshStandardMaterial({
      color: '#4C4A46',
      map: textures.stoneMap,
      bumpMap: textures.stoneBump,
      bumpScale: 0.03,
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.22,
    }),
    timber: new THREE.MeshStandardMaterial({
      color: '#6E553D',
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0,
      envMapIntensity: 0.14,
    }),
    timberLight: new THREE.MeshStandardMaterial({
      color: '#8D7051',
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.025,
      roughness: 0.84,
      metalness: 0,
      envMapIntensity: 0.15,
    }),
    roofSlate: new THREE.MeshStandardMaterial({
      color: '#3F4B47',
      roughness: 0.78,
      metalness: 0.18,
      envMapIntensity: 0.24,
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: '#3B342A',
      roughness: 0.44,
      metalness: 0.72,
      envMapIntensity: 0.34,
    }),
    soil: new THREE.MeshStandardMaterial({
      color: '#463628',
      map: textures.soilMap,
      bumpMap: textures.soilBump,
      bumpScale: 0.04,
      roughness: 0.96,
      metalness: 0,
    }),
    barkDark: new THREE.MeshStandardMaterial({
      color: '#524234',
      map: textures.barkMap,
      bumpMap: textures.barkBump,
      bumpScale: 0.03,
      roughness: 0.94,
    }),
    moss: new THREE.MeshStandardMaterial({
      color: '#425937',
      roughness: 0.95,
      metalness: 0,
    }),
  };
}

function buildSimpleBench(mats: ReturnType<typeof makeSharedMats>): THREE.Group {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 0.46), mats.timberLight);
  seat.position.set(0, 0.45, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.36, 0.06), mats.timberLight);
  back.position.set(0, 0.74, -0.2);
  back.rotation.x = -0.14;
  back.castShadow = true;
  g.add(back);
  for (const sx of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.44), mats.bronze);
    leg.position.set(sx, 0.22, 0);
    leg.castShadow = true;
    g.add(leg);
  }
  return g;
}

function buildPlaquePost(
  title: string,
  subtitle: string,
  mats: ReturnType<typeof makeSharedMats>,
  maxAniso: number,
  height = 1.05,
): THREE.Group {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, height, 0.12), mats.timber);
  post.position.y = height * 0.5;
  post.castShadow = true;
  g.add(post);

  const tex = makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#2F2C27';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#9C8A67';
      ctx.lineWidth = 6;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.fillStyle = '#F2EDE2';
      ctx.textAlign = 'center';
      ctx.font = '600 34px Georgia, serif';
      ctx.fillText(title, w / 2, 108);
      ctx.fillStyle = '#D6CDBB';
      ctx.font = '400 22px sans-serif';
      const lines = subtitle.split('\n');
      lines.forEach((line, idx) => ctx.fillText(line, w / 2, 158 + idx * 30));
    },
    maxAniso,
  );
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.46, 0.05),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.15 }),
  );
  plaque.position.set(0, height + 0.08, 0.05);
  plaque.rotation.x = -0.38;
  plaque.castShadow = true;
  g.add(plaque);
  return g;
}

/** District 09 — Naturalistic Lake & Water Garden with viewing deck, reeds, water lilies, rocks, and fountain. */
function buildLakeDistrict(
  mats: ReturnType<typeof makeSharedMats>,
  waterTex: THREE.CanvasTexture,
  detailGroup: THREE.Group,
): { group: THREE.Group; update: (elapsed: number) => void } {
  const group = new THREE.Group();
  group.name = 'district-lake';
  const rng = seededRng(909);

  // Irregular organic lake water surface matching lakeSignedDistance()
  const shorePts = sampleLakeShoreline(72, 1.03);
  const shape = new THREE.Shape();
  shorePts.forEach((p, idx) => {
    // Shape is in XY, rotated -PI/2 around X so (x, y) -> (x, -z)
    if (idx === 0) shape.moveTo(p.x - LAKE_ANCHOR.x, -(p.z - LAKE_ANCHOR.z));
    else shape.lineTo(p.x - LAKE_ANCHOR.x, -(p.z - LAKE_ANCHOR.z));
  });
  shape.closePath();

  const waterGeo = new THREE.ShapeGeometry(shape, 16);
  waterGeo.rotateX(-Math.PI * 0.5);
  // Tile UVs evenly across lake surface
  const wPos = waterGeo.attributes.position;
  const wUv = waterGeo.attributes.uv;
  for (let i = 0; i < wPos.count; i += 1) {
    wUv.setXY(i, wPos.getX(i) * 0.06, wPos.getZ(i) * 0.06);
  }
  const lakeWaterTex = waterTex.clone();
  lakeWaterTex.needsUpdate = true;
  lakeWaterTex.wrapS = THREE.RepeatWrapping;
  lakeWaterTex.wrapT = THREE.RepeatWrapping;
  lakeWaterTex.repeat.set(4, 4);

  const waterMat = new THREE.MeshStandardMaterial({
    color: '#46747F',
    map: lakeWaterTex,
    roughness: 0.14,
    metalness: 0.28,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 0.95,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(LAKE_ANCHOR.x, LAKE_ANCHOR.waterLevel, LAKE_ANCHOR.z);
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Shallow translucent rim band right along shore
  const shallowPts = sampleLakeShoreline(64, 1.06);
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#6C8B84',
    roughness: 0.72,
    metalness: 0,
    transparent: true,
    opacity: 0.48,
  });
  const rockGeo = new THREE.DodecahedronGeometry(0.75, 1);
  const rockInst = new THREE.InstancedMesh(rockGeo, mats.stone, 48);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 48; i += 1) {
    const p = shallowPts[Math.floor((i / 48) * shallowPts.length)];
    const gy = parkGroundHeightAt(p.x, p.z);
    dummy.position.set(p.x + (rng() - 0.5) * 1.4, Math.max(LAKE_ANCHOR.waterLevel - 0.2, gy + 0.08), p.z + (rng() - 0.5) * 1.4);
    dummy.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
    const sx = 0.7 + rng() * 1.3;
    dummy.scale.set(sx, 0.45 + rng() * 0.5, 0.7 + rng() * 1.1);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  group.add(rockInst);

  // Gentle shallow edge ring mesh (adds shallow-to-deep depth cue)
  const rimGeo = new THREE.RingGeometry(0.88, 1.0, 48);
  rimGeo.rotateX(-Math.PI * 0.5);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.position.set(LAKE_ANCHOR.x, LAKE_ANCHOR.waterLevel - 0.04, LAKE_ANCHOR.z);
  rimMesh.scale.set(LAKE_ANCHOR.radiusX * 0.94, 1, LAKE_ANCHOR.radiusZ * 0.94);
  group.add(rimMesh);

  // Instanced shoreline reeds & water lilies
  const reedGeo = new THREE.CylinderGeometry(0.015, 0.032, 1.45, 5);
  reedGeo.translate(0, 0.72, 0);
  const reedMat = new THREE.MeshStandardMaterial({ color: '#536A3E', roughness: 0.9 });
  const reedCount = 260;
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
  let rIdx = 0;
  for (let i = 0; i < 64 && rIdx < reedCount; i += 1) {
    if (i % 3 === 0) continue;
    const p = sampleLakeShoreline(64, 0.94 + rng() * 0.08)[i];
    // Keep front viewing deck clear
    if (Math.abs(p.x - (-78)) < 6.5 && Math.abs(p.z - (-68)) < 6.5) continue;
    for (let k = 0; k < 6 && rIdx < reedCount; k += 1) {
      dummy.position.set(p.x + (rng() - 0.5) * 1.6, LAKE_ANCHOR.waterLevel - 0.25, p.z + (rng() - 0.5) * 1.6);
      dummy.rotation.set((rng() - 0.5) * 0.22, rng() * Math.PI, (rng() - 0.5) * 0.22);
      const sc = 0.7 + rng() * 0.65;
      dummy.scale.set(sc, sc * (0.8 + rng() * 0.5), sc);
      dummy.updateMatrix();
      reeds.setMatrixAt(rIdx, dummy.matrix);
      rIdx += 1;
    }
  }
  reeds.count = rIdx;
  reeds.instanceMatrix.needsUpdate = true;
  detailGroup.add(reeds);

  const lilyGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.025, 10, 1, false, 0, Math.PI * 1.82);
  const lilyMat = new THREE.MeshStandardMaterial({ color: '#466A3C', roughness: 0.72 });
  const lilies = new THREE.InstancedMesh(lilyGeo, lilyMat, 42);
  const blossomGeo = new THREE.DodecahedronGeometry(0.085, 0);
  const blossomMat = new THREE.MeshStandardMaterial({ color: '#F2DDE1', roughness: 0.65 });
  const lilyBlooms = new THREE.InstancedMesh(blossomGeo, blossomMat, 18);
  let lIdx = 0;
  let bIdx = 0;
  for (let i = 0; i < 42; i += 1) {
    const ang = rng() * Math.PI * 2;
    const scR = 0.55 + rng() * 0.28;
    const lx = LAKE_ANCHOR.x + Math.cos(ang) * LAKE_ANCHOR.radiusX * scR;
    const lz = LAKE_ANCHOR.z + Math.sin(ang) * LAKE_ANCHOR.radiusZ * scR;
    dummy.position.set(lx, LAKE_ANCHOR.waterLevel + 0.015, lz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const ls = 0.7 + rng() * 0.85;
    dummy.scale.set(ls, 1, ls);
    dummy.updateMatrix();
    lilies.setMatrixAt(lIdx, dummy.matrix);
    lIdx += 1;
    if (bIdx < 18 && i % 2 === 0) {
      dummy.position.set(lx + 0.05, LAKE_ANCHOR.waterLevel + 0.06, lz - 0.04);
      dummy.scale.set(1, 0.55, 1);
      dummy.updateMatrix();
      lilyBlooms.setMatrixAt(bIdx, dummy.matrix);
      bIdx += 1;
    }
  }
  lilies.instanceMatrix.needsUpdate = true;
  lilyBlooms.instanceMatrix.needsUpdate = true;
  detailGroup.add(lilies);
  detailGroup.add(lilyBlooms);

  // Quiet Central Lake Fountain
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 0.65, 18), mats.stone);
  fBase.position.set(LAKE_ANCHOR.fountainX, LAKE_ANCHOR.waterLevel + 0.15, LAKE_ANCHOR.fountainZ);
  group.add(fBase);
  const fBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.62, 0.42, 16), mats.stoneLight);
  fBowl.position.set(LAKE_ANCHOR.fountainX, LAKE_ANCHOR.waterLevel + 0.62, LAKE_ANCHOR.fountainZ);
  group.add(fBowl);

  const jetMat = new THREE.MeshBasicMaterial({ color: '#E9F4F6', transparent: true, opacity: 0.62 });
  const sprayDrops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.08, 6, 5), jetMat, 28);
  group.add(sprayDrops);

  // South Wooden Lakeside Viewing Deck (x: -78, z: -68)
  const deck = new THREE.Group();
  deck.position.set(-78, 0.12, -68);
  const deckFloor = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.22, 7.2), mats.timberLight);
  deckFloor.castShadow = true;
  deckFloor.receiveShadow = true;
  deck.add(deckFloor);
  // Pilings down into lakebed
  for (const px of [-4.4, 0, 4.4]) {
    for (const pz of [-3.1, 3.1]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.2, 8), mats.timber);
      piling.position.set(px, -1.1, pz);
      deck.add(piling);
    }
  }
  // North waterfront balustrade railing
  for (let i = -4.5; i <= 4.5; i += 1.5) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), mats.timber);
    post.position.set(i, 0.52, -3.45);
    post.castShadow = true;
    deck.add(post);
  }
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.08, 0.16), mats.timberLight);
  topRail.position.set(0, 1.04, -3.45);
  deck.add(topRail);
  const deckBenchL = buildSimpleBench(mats);
  deckBenchL.position.set(-2.5, 0.11, 2.1);
  deck.add(deckBenchL);
  const deckBenchR = buildSimpleBench(mats);
  deckBenchR.position.set(2.5, 0.11, 2.1);
  deck.add(deckBenchR);
  group.add(deck);

  return {
    group,
    update: (elapsed: number) => {
      lakeWaterTex.offset.x = elapsed * 0.015;
      lakeWaterTex.offset.y = elapsed * 0.011;
      for (let i = 0; i < 28; i += 1) {
        const phase = (elapsed * 0.9 + i * 0.13) % 1;
        const ang = (i / 28) * Math.PI * 2 + elapsed * 0.2;
        const r = phase * 1.45;
        const y = LAKE_ANCHOR.waterLevel + 0.85 + Math.sin(phase * Math.PI) * 1.95;
        dummy.position.set(LAKE_ANCHOR.fountainX + Math.cos(ang) * r, y, LAKE_ANCHOR.fountainZ + Math.sin(ang) * r);
        dummy.scale.setScalar(1 - phase * 0.55);
        dummy.updateMatrix();
        sprayDrops.setMatrixAt(i, dummy.matrix);
      }
      sprayDrops.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Build a single arched timber or stone pedestrian bridge with deck, abutments, and railings. */
function buildBridge(b: BridgeDef, mats: ReturnType<typeof makeSharedMats>): THREE.Group {
  const g = new THREE.Group();
  g.name = b.id;
  g.position.set(b.x, 0, b.z);
  g.rotation.y = b.rotationY;

  const isStone = b.style === 'stone_arch';
  const railMat = isStone ? mats.stoneLight : mats.timber;
  const deckMat = isStone ? mats.stoneLight : mats.timberLight;

  const segs = 12;
  const segLen = b.length / segs;
  const width = b.halfWidth * 2;
  for (let i = 0; i < segs; i += 1) {
    const lz = -b.length * 0.5 + (i + 0.5) * segLen;
    const t = Math.abs(lz) / (b.length * 0.5);
    const y = b.deckY * (1 - t * t) + 0.08;
    const slope = (2 * b.deckY * lz) / ((b.length * 0.5) * (b.length * 0.5));
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.26, segLen + 0.08), deckMat);
    plank.position.set(0, y - 0.13, lz);
    plank.rotation.x = Math.atan(slope);
    plank.castShadow = true;
    plank.receiveShadow = true;
    g.add(plank);

    // Side parapet / railing posts
    if (i % 2 === 0 || i === segs - 1) {
      for (const sx of [-b.halfWidth + 0.12, b.halfWidth - 0.12]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(isStone ? 0.28 : 0.14, 1.02, isStone ? 0.28 : 0.14),
          railMat,
        );
        post.position.set(sx, y + 0.5, lz);
        post.castShadow = true;
        g.add(post);
      }
    }
  }

  // Smooth arched top handrails along both sides
  for (const sx of [-b.halfWidth + 0.12, b.halfWidth - 0.12]) {
    const curvePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i += 1) {
      const f = i / 10;
      const lz = (f - 0.5) * b.length;
      const t = Math.abs(lz) / (b.length * 0.5);
      const y = b.deckY * (1 - t * t) + 1.06;
      curvePts.push(new THREE.Vector3(sx, y, lz));
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, isStone ? 0.085 : 0.055, 6, false), isStone ? mats.stoneLight : mats.bronze);
    rail.castShadow = true;
    g.add(rail);
  }

  // Solid stone abutments anchoring ends into creek banks
  for (const sz of [-b.length * 0.5 - 0.3, b.length * 0.5 + 0.3]) {
    const abut = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, 1.8, 1.4), mats.stone);
    abut.position.set(0, -0.78, sz);
    abut.receiveShadow = true;
    g.add(abut);
  }
  return g;
}

/** District 13 — Flowing Creek ribbon matching CREEK_POINTS + all 4 arched pedestrian bridges. */
function buildCreekDistrict(
  mats: ReturnType<typeof makeSharedMats>,
  waterTex: THREE.CanvasTexture,
): { group: THREE.Group; update: (elapsed: number) => void } {
  const group = new THREE.Group();
  group.name = 'district-creek';

  const creekTex = waterTex.clone();
  creekTex.needsUpdate = true;
  creekTex.wrapS = THREE.RepeatWrapping;
  creekTex.wrapT = THREE.RepeatWrapping;
  creekTex.repeat.set(1, 14);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let runLen = 0;

  for (let i = 0; i < CREEK_POINTS.length; i += 1) {
    const p = CREEK_POINTS[i];
    const prev = CREEK_POINTS[Math.max(0, i - 1)];
    const next = CREEK_POINTS[Math.min(CREEK_POINTS.length - 1, i + 1)];
    if (i > 0) runLen += Math.hypot(p.x - prev.x, p.z - prev.z);

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz;
    const nz = tx;

    const hw = CREEK_HALF_WIDTH + 0.4;
    const y = LAKE_ANCHOR.waterLevel - 0.02;
    positions.push(p.x - nx * hw, y, p.z - nz * hw);
    positions.push(p.x + nx * hw, y, p.z + nz * hw);
    uvs.push(0, runLen * 0.05);
    uvs.push(1, runLen * 0.05);

    if (i > 0) {
      const a = (i - 1) * 2;
      const b = a + 1;
      const c = i * 2;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: '#4B7D88',
    map: creekTex,
    roughness: 0.16,
    metalness: 0.24,
    transparent: true,
    opacity: 0.85,
    envMapIntensity: 0.9,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  group.add(mesh);

  // Subtle shoreline stones & cascading ripples
  const rng = seededRng(1313);
  const stoneGeo = new THREE.DodecahedronGeometry(0.48, 1);
  const stoneInst = new THREE.InstancedMesh(stoneGeo, mats.stone, 42);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 42; i += 1) {
    const p = CREEK_POINTS[Math.floor((i / 42) * (CREEK_POINTS.length - 4)) + 1];
    const side = i % 2 === 0 ? 1 : -1;
    dummy.position.set(
      p.x + side * (CREEK_HALF_WIDTH + 0.15 + rng() * 0.65),
      LAKE_ANCHOR.waterLevel + 0.05,
      p.z + (rng() - 0.5) * 1.4,
    );
    dummy.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
    dummy.scale.set(0.8 + rng() * 0.9, 0.4 + rng() * 0.45, 0.7 + rng() * 0.9);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(i, dummy.matrix);
  }
  stoneInst.instanceMatrix.needsUpdate = true;
  stoneInst.castShadow = true;
  group.add(stoneInst);

  // All 4 pedestrian arch bridges
  for (const b of PARK_BRIDGES) {
    group.add(buildBridge(b, mats));
  }

  return {
    group,
    update: (elapsed: number) => {
      creekTex.offset.y = -elapsed * 0.16;
    },
  };
}

/** District 08 — Grand Botanical Garden (curved parterres, roses, perennials, cedar pergolas, courtyard fountain). */
function buildBotanicalDistrict(
  mats: ReturnType<typeof makeSharedMats>,
  detailGroup: THREE.Group,
): { group: THREE.Group; update: (elapsed: number) => void } {
  const group = new THREE.Group();
  group.name = 'district-botanical';
  const gy = parkGroundHeightAt(BOTANICAL_ANCHOR.x, BOTANICAL_ANCHOR.z);
  group.position.set(BOTANICAL_ANCHOR.x, gy, BOTANICAL_ANCHOR.z);

  // Paved circular central stone courtyard
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.2, 0.12, 32), mats.stoneLight);
  plaza.position.y = 0.03;
  plaza.receiveShadow = true;
  group.add(plaza);

  // Tiered stone courtyard fountain
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.65, 24), mats.stone);
  basin.position.y = 0.34;
  basin.castShadow = true;
  basin.receiveShadow = true;
  group.add(basin);
  const fWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.98, 1.98, 0.08, 22),
    new THREE.MeshStandardMaterial({ color: '#588994', roughness: 0.14, metalness: 0.25 }),
  );
  fWater.position.y = 0.62;
  group.add(fWater);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.25, 12), mats.stoneLight);
  spout.position.y = 0.96;
  group.add(spout);

  const rippleRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.65, 24),
    new THREE.MeshBasicMaterial({ color: '#E9F4F6', transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
  );
  rippleRing.rotation.x = -Math.PI * 0.5;
  rippleRing.position.y = 0.67;
  group.add(rippleRing);

  // 4 Curved ornamental flower beds arranged in distinct color-coordinated palettes
  const palettes = [
    ['#A8384A', '#CC687A', '#F2E5DF'], // Rose parterre
    ['#6B5B95', '#9688BE', '#DCD4EC'], // Lavender & perennial
    ['#D88B2E', '#E3B04B', '#C95A49'], // Marigold & warm zinnia
    ['#F0EAD8', '#D8C7A6', '#A7B892'], // White & cream reflection bed
  ];
  const bloomGeo = new THREE.DodecahedronGeometry(0.18, 0);
  const bloomMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.72 });
  const leafGeo = new THREE.DodecahedronGeometry(0.32, 0);
  const leafMat = new THREE.MeshStandardMaterial({ color: '#395532', roughness: 0.92 });
  const rng = seededRng(808);

  const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, 320);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 160);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let bIdx = 0;
  let lIdx = 0;

  for (let q = 0; q < 4; q += 1) {
    const startAng = q * (Math.PI * 0.5) + 0.18;
    const endAng = startAng + Math.PI * 0.5 - 0.36;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(13.2, 0.24, 6, 18, endAng - startAng),
      mats.stone,
    );
    rim.rotation.x = Math.PI * 0.5;
    rim.rotation.z = -startAng - (endAng - startAng);
    rim.position.y = 0.22;
    group.add(rim);

    // Raised curved soil crescent approximation using radial wedges
    const soilSegs = 6;
    for (let s = 0; s < soilSegs; s += 1) {
      const a = startAng + ((s + 0.5) / soilSegs) * (endAng - startAng);
      const bx = Math.cos(a) * 13.2;
      const bz = Math.sin(a) * 13.2;
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.55, 0.32, 10), mats.soil);
      mound.position.set(bx, 0.14, bz);
      mound.receiveShadow = true;
      group.add(mound);

      const pal = palettes[q];
      for (let k = 0; k < 6 && lIdx < 160; k += 1) {
        dummy.position.set(bx + (rng() - 0.5) * 2.8, 0.44, bz + (rng() - 0.5) * 2.8);
        dummy.scale.set(1.1 + rng() * 0.6, 0.65 + rng() * 0.35, 1.1 + rng() * 0.6);
        dummy.updateMatrix();
        leaves.setMatrixAt(lIdx, dummy.matrix);
        lIdx += 1;
      }
      for (let k = 0; k < 12 && bIdx < 320; k += 1) {
        dummy.position.set(bx + (rng() - 0.5) * 3.1, 0.68 + rng() * 0.24, bz + (rng() - 0.5) * 3.1);
        dummy.scale.setScalar(0.85 + rng() * 0.65);
        dummy.updateMatrix();
        blooms.setMatrixAt(bIdx, dummy.matrix);
        c.set(pal[k % pal.length]);
        blooms.setColorAt(bIdx, c);
        bIdx += 1;
      }
    }
  }
  blooms.count = bIdx;
  leaves.count = lIdx;
  blooms.instanceMatrix.needsUpdate = true;
  if (blooms.instanceColor) blooms.instanceColor.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  detailGroup.add(leaves);
  detailGroup.add(blooms);
  leaves.position.set(BOTANICAL_ANCHOR.x, gy, BOTANICAL_ANCHOR.z);
  blooms.position.set(BOTANICAL_ANCHOR.x, gy, BOTANICAL_ANCHOR.z);

  // Two arched cedar pergolas framing north & south garden walkways
  for (const pz of [-9.8, 9.8]) {
    const pergola = new THREE.Group();
    pergola.position.set(0, 0, pz);
    for (const px of [-2.8, 2.8]) {
      for (const lz of [-1.4, 1.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.05, 0.22), mats.timber);
        post.position.set(px, 1.52, lz);
        post.castShadow = true;
        pergola.add(post);
      }
    }
    for (let rx = -2.6; rx <= 2.6; rx += 0.65) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 3.6), mats.timberLight);
      rafter.position.set(rx, 3.12, 0);
      rafter.castShadow = true;
      pergola.add(rafter);
    }
    // Vine foliage draped softly along top beams
    const vine = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.24, 3.1), mats.moss);
    vine.position.set(0, 3.25, 0);
    pergola.add(vine);
    group.add(pergola);
  }

  // 4 shaded benches around courtyard
  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const b = buildSimpleBench(mats);
    b.position.set(Math.cos(ang) * 6.8, 0.08, Math.sin(ang) * 6.8);
    b.rotation.y = -ang + Math.PI * 0.5;
    group.add(b);
  }

  return {
    group,
    update: (elapsed: number) => {
      const p = (elapsed * 0.55) % 1;
      rippleRing.scale.setScalar(0.5 + p * 2.4);
      (rippleRing.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - p);
    },
  };
}

/** District 10 — The Arboretum (guide board & specimen grove plaques). */
function buildArboretumDistrict(mats: ReturnType<typeof makeSharedMats>, maxAniso: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'district-arboretum';

  const mainBoard = buildPlaquePost(
    'The Arboretum',
    'Five Specimen Groves:\nOak · Birch · Maple · Cedar · Cypress',
    mats,
    maxAniso,
    1.15,
  );
  mainBoard.position.set(92, parkGroundHeightAt(92, -80), -80);
  mainBoard.rotation.y = -0.5;
  group.add(mainBoard);

  const groveSigns = [
    { x: 88, z: -84, t: 'Oak Grove', s: 'Quercus spp.\nBroad canopy shade tree' },
    { x: 122, z: -86, t: 'Birch Grove', s: 'Betula spp.\nSlender pale-barked specimen' },
    { x: 108, z: -120, t: 'Maple Grove', s: 'Acer spp.\nSeasonal warm foliage tones' },
    { x: 138, z: -116, t: 'Cedar Grove', s: 'Cedrus spp.\nTiered evergreen conifer' },
    { x: 78, z: -118, t: 'Cypress Grove', s: 'Cupressus spp.\nColumnar windbreak conifer' },
  ];
  groveSigns.forEach((gs) => {
    const p = buildPlaquePost(gs.t, gs.s, mats, maxAniso, 0.95);
    p.position.set(gs.x + 2.5, parkGroundHeightAt(gs.x + 2.5, gs.z + 2.5), gs.z + 2.5);
    p.rotation.y = -0.6;
    group.add(p);
  });

  return group;
}

/** District 11 — Woodland Reserve (birdwatching shelter, mossy fallen logs, ferns, boulders). */
function buildWoodlandReserveDistrict(
  mats: ReturnType<typeof makeSharedMats>,
  detailGroup: THREE.Group,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'district-woodland-reserve';
  const rng = seededRng(1111);

  // Birdwatching timber shelter (-128, -18)
  const shY = parkGroundHeightAt(-128, -18);
  const shelter = new THREE.Group();
  shelter.position.set(-128, shY, -18);
  shelter.rotation.y = 0.65;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.2, 3.6), mats.timberLight);
  floor.position.y = 0.1;
  shelter.add(floor);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.35, 0.18), mats.timber);
  backWall.position.set(0, 1.25, -1.7);
  backWall.castShadow = true;
  shelter.add(backWall);
  // Slatted front viewing wall with open horizontal sight slot
  const frontLow = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.05, 0.16), mats.timber);
  frontLow.position.set(0, 0.6, 1.7);
  shelter.add(frontLow);
  for (const sx of [-2.6, 2.6]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.45, 0.18), mats.timber);
    post.position.set(sx, 1.22, 1.7);
    shelter.add(post);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.18, 4.4), mats.roofSlate);
  roof.position.set(0, 2.55, 0);
  roof.rotation.x = 0.1;
  roof.castShadow = true;
  shelter.add(roof);
  const innerBench = buildSimpleBench(mats);
  innerBench.position.set(0, 0.18, -0.6);
  shelter.add(innerBench);
  group.add(shelter);

  // Fallen mossy logs
  const logs = [
    { x: -112, z: -8, rot: 0.6 },
    { x: -136, z: 12, rot: -0.9 },
    { x: -98, z: -32, rot: 1.2 },
    { x: -142, z: -36, rot: 0.25 },
  ];
  logs.forEach((l) => {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 4.2, 7), mats.barkDark);
    log.position.set(l.x, parkGroundHeightAt(l.x, l.z) + 0.16, l.z);
    log.rotation.z = Math.PI * 0.5;
    log.rotation.y = l.rot;
    log.castShadow = true;
    group.add(log);
  });

  // Understory instanced ferns across forest floor
  const fernGeo = new THREE.PlaneGeometry(0.68, 0.9, 1, 2);
  fernGeo.translate(0, 0.45, 0);
  const fernMat = new THREE.MeshStandardMaterial({
    color: '#3D5B34',
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, 260);
  const dummy = new THREE.Object3D();
  let fIdx = 0;
  for (let i = 0; i < 400 && fIdx < 260; i += 1) {
    const fx = -168 + rng() * 88;
    const fz = -56 + rng() * 108;
    if (isPointOnAnyParkPath(fx, fz, 1.4) || isPointInLake(fx, fz, 2)) continue;
    const gy = parkGroundHeightAt(fx, fz);
    dummy.position.set(fx, gy + 0.02, fz);
    dummy.rotation.set(0.68 + rng() * 0.3, rng() * Math.PI * 2, 0);
    const sc = 0.7 + rng() * 0.85;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    fernInst.setMatrixAt(fIdx, dummy.matrix);
    fIdx += 1;
  }
  fernInst.count = fIdx;
  fernInst.instanceMatrix.needsUpdate = true;
  detailGroup.add(fernInst);

  return group;
}

/** District 12 — Flower Meadow & Pollinator Garden with raised timber viewing deck and wildflowers. */
function buildMeadowDistrict(
  mats: ReturnType<typeof makeSharedMats>,
  detailGroup: THREE.Group,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'district-meadow';
  const rng = seededRng(1212);

  // Raised timber viewing deck at MEADOW_ANCHOR
  const dy = parkGroundHeightAt(MEADOW_ANCHOR.x, MEADOW_ANCHOR.z);
  const deck = new THREE.Group();
  deck.position.set(MEADOW_ANCHOR.x, dy + 0.35, MEADOW_ANCHOR.z);
  const plat = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.25, 6.4), mats.timberLight);
  plat.castShadow = true;
  plat.receiveShadow = true;
  deck.add(plat);
  const deckBase = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.6, 6.0), mats.stone);
  deckBase.position.y = -0.35;
  deck.add(deckBase);
  const bench = buildSimpleBench(mats);
  bench.position.set(0, 0.14, 1.6);
  deck.add(bench);
  group.add(deck);

  // Drifting instanced meadow wildflowers
  const wfColors = ['#E6BE42', '#DF9B35', '#9C7EB8', '#F2ECE1', '#D67B7B', '#7C9EC7'];
  const wfGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const wfMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.78 });
  const wfCount = 720;
  const wfInst = new THREE.InstancedMesh(wfGeo, wfMat, wfCount);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  let idx = 0;
  for (let i = 0; i < 1100 && idx < wfCount; i += 1) {
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 32;
    const wx = MEADOW_ANCHOR.x + Math.cos(ang) * rad * 1.15;
    const wz = MEADOW_ANCHOR.z + Math.sin(ang) * rad * 0.92;
    if (isPointOnAnyParkPath(wx, wz, 1.0)) continue;
    const gy = parkGroundHeightAt(wx, wz);
    dummy.position.set(wx, gy + 0.38 + rng() * 0.25, wz);
    dummy.scale.setScalar(0.65 + rng() * 0.85);
    dummy.updateMatrix();
    wfInst.setMatrixAt(idx, dummy.matrix);
    c.set(wfColors[i % wfColors.length]);
    wfInst.setColorAt(idx, c);
    idx += 1;
  }
  wfInst.count = idx;
  wfInst.instanceMatrix.needsUpdate = true;
  if (wfInst.instanceColor) wfInst.instanceColor.needsUpdate = true;
  detailGroup.add(wfInst);

  return group;
}

/** District 14 — Hilltop Viewpoint (+16.5 m timber observation pavilion with horizon dial & benches). */
function buildHilltopDistrict(mats: ReturnType<typeof makeSharedMats>, maxAniso: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'district-hilltop';
  const sy = parkGroundHeightAt(HILLTOP_ANCHOR.x, HILLTOP_ANCHOR.z);
  group.position.set(HILLTOP_ANCHOR.x, sy, HILLTOP_ANCHOR.z);

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(8.0, 8.6, 0.34, 28), mats.stoneLight);
  deck.position.y = 0.08;
  deck.receiveShadow = true;
  group.add(deck);

  // Timber observation pavilion roof & corner posts
  for (const ox of [-3.6, 3.6]) {
    for (const oz of [-3.6, 3.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.9, 0.32), mats.timber);
      post.position.set(ox, 2.05, oz);
      post.castShadow = true;
      group.add(post);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.6, 0.54), mats.stone);
      base.position.set(ox, 0.42, oz);
      group.add(base);
    }
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.6, 2.2, 4), mats.roofSlate);
  roof.position.y = 5.05;
  roof.rotation.y = Math.PI * 0.25;
  roof.castShadow = true;
  group.add(roof);

  // Balustrade rail leaving open entrance toward park center
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    if (a > 0.3 && a < 1.15) continue; // open path side facing NE toward central park
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), mats.timber);
    post.position.set(Math.cos(a) * 7.6, 0.65, Math.sin(a) * 7.6);
    group.add(post);
  }

  // Brass horizon compass dial pedestal
  const dialPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.95, 16), mats.stone);
  dialPed.position.set(2.4, 0.6, -2.4);
  group.add(dialPed);
  const dialTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#4B4132';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#C9B182';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 110, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#E8D9B5';
      ctx.font = '600 22px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('N', w / 2, 42);
      ctx.fillText('S', w / 2, h - 24);
      ctx.fillText('E', w - 28, h / 2 + 8);
      ctx.fillText('W', 28, h / 2 + 8);
      ctx.font = '400 13px sans-serif';
      ctx.fillText('PARK PANORAMA', w / 2, h / 2 + 5);
    },
    maxAniso,
  );
  const dialTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.06, 24),
    new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.42, metalness: 0.6 }),
  );
  dialTop.position.set(2.4, 1.1, -2.4);
  group.add(dialTop);

  const b1 = buildSimpleBench(mats);
  b1.position.set(0, 0.24, 3.0);
  b1.rotation.y = Math.PI;
  group.add(b1);

  return group;
}

/** District 15 — Large Covered Pavilion & Open-Air Stone Amphitheatre. */
function buildPavilionDistrict(mats: ReturnType<typeof makeSharedMats>): THREE.Group {
  const group = new THREE.Group();
  group.name = 'district-pavilion';
  const py = parkGroundHeightAt(PAVILION_ANCHOR.x, PAVILION_ANCHOR.z);
  group.position.set(PAVILION_ANCHOR.x, py, PAVILION_ANCHOR.z);

  const plaza = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.16, 14.5), mats.stoneLight);
  plaza.position.y = 0.06;
  plaza.receiveShadow = true;
  group.add(plaza);

  for (const ox of [-6.0, 0, 6.0]) {
    for (const oz of [-4.2, 4.2]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.1, 0.84), mats.stone);
      base.position.set(ox, 0.62, oz);
      base.castShadow = true;
      group.add(base);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.4, 0.38), mats.timber);
      col.position.set(ox, 2.8, oz);
      col.castShadow = true;
      group.add(col);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.34, 11.4), mats.roofSlate);
  roof.position.y = 4.65;
  roof.castShadow = true;
  group.add(roof);
  const roofPeak = new THREE.Mesh(new THREE.ConeGeometry(7.6, 2.4, 4), mats.roofSlate);
  roofPeak.position.y = 6.0;
  roofPeak.rotation.y = Math.PI * 0.25;
  roofPeak.scale.set(1.32, 1, 0.98);
  group.add(roofPeak);

  // Picnic tables beneath the pavilion
  for (const tx of [-3.1, 3.1]) {
    const tbl = new THREE.Group();
    tbl.position.set(tx, 0.14, 0);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.05), mats.timberLight);
    top.position.y = 0.78;
    tbl.add(top);
    for (const sz of [-0.82, 0.82]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.32), mats.timberLight);
      seat.position.set(0, 0.45, sz);
      tbl.add(seat);
    }
    group.add(tbl);
  }

  // Open-air stone amphitheatre seating tiers facing east lawn
  for (let row = 0; row < 4; row += 1) {
    const rad = 8.5 + row * 2.15;
    const tier = new THREE.Mesh(
      new THREE.TorusGeometry(rad, 0.42, 6, 22, Math.PI * 0.58),
      mats.stone,
    );
    tier.rotation.x = Math.PI * 0.5;
    tier.rotation.z = -Math.PI * 0.29;
    tier.position.set(16.5, 0.22 + row * 0.48, 0);
    tier.receiveShadow = true;
    group.add(tier);
  }

  return group;
}

/** District 16 — Sculpture & Reflection Walk (secular contemplative stone sculptures). */
function buildSculptureDistrict(mats: ReturnType<typeof makeSharedMats>, maxAniso: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'district-sculpture';
  const sy = parkGroundHeightAt(SCULPTURE_ANCHOR.x, SCULPTURE_ANCHOR.z);
  group.position.set(SCULPTURE_ANCHOR.x, sy, SCULPTURE_ANCHOR.z);

  const court = new THREE.Mesh(new THREE.CylinderGeometry(10.2, 10.6, 0.12, 32), mats.stoneLight);
  court.position.y = 0.04;
  court.receiveShadow = true;
  group.add(court);

  // 1. Centerpiece tall carved basalt monolith with bronze ring inset
  const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.6, 0.42, 20), mats.stone);
  plinth1.position.y = 0.28;
  group.add(plinth1);
  const monolith = new THREE.Mesh(new THREE.BoxGeometry(1.15, 3.8, 0.55), mats.stoneDark);
  monolith.position.y = 2.3;
  monolith.castShadow = true;
  group.add(monolith);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 10, 28), mats.bronze);
  ring.position.set(0, 2.75, 0.31);
  group.add(ring);

  // 2. Curved granite arch sculpture ("Horizon")
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.36, 12, 28, Math.PI), mats.stoneLight);
  arch.position.set(-5.2, 0.15, -2.6);
  arch.rotation.y = 0.45;
  arch.castShadow = true;
  group.add(arch);

  // 3. Split boulder + calm water reflection table
  const waterTable = new THREE.Mesh(
    new THREE.CylinderGeometry(1.65, 1.75, 0.48, 20),
    mats.stone,
  );
  waterTable.position.set(5.2, 0.28, -2.4);
  group.add(waterTable);
  const tableSurface = new THREE.Mesh(
    new THREE.CylinderGeometry(1.42, 1.42, 0.05, 18),
    new THREE.MeshStandardMaterial({ color: '#456D78', roughness: 0.1, metalness: 0.35 }),
  );
  tableSurface.position.set(5.2, 0.52, -2.4);
  group.add(tableSurface);

  const plaque = buildPlaquePost(
    'Sculpture Courtyard',
    'Stillness in Stone\nContemplative secular garden works',
    mats,
    maxAniso,
    0.92,
  );
  plaque.position.set(0, 0.06, 8.2);
  group.add(plaque);

  return group;
}

/** District 17 — Orchard & Sensory Garden (aromatic herb borders + benches). */
function buildOrchardDistrict(mats: ReturnType<typeof makeSharedMats>): THREE.Group {
  const group = new THREE.Group();
  group.name = 'district-orchard';
  const oy = parkGroundHeightAt(ORCHARD_ANCHOR.x, ORCHARD_ANCHOR.z);
  group.position.set(ORCHARD_ANCHOR.x, oy, ORCHARD_ANCHOR.z);

  // 4 raised aromatic herb beds flanking the orchard entrance walk
  const herbColors = ['#5E7559', '#7C6D99', '#6B8254', '#869B77'];
  [-1, 1].forEach((side, sIdx) => {
    [-4.5, 4.5].forEach((oz, zIdx) => {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.36, 1.8), mats.timber);
      bed.position.set(side * 6.5, 0.18, oz);
      bed.castShadow = true;
      bed.receiveShadow = true;
      group.add(bed);
      const foil = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.28, 1.45),
        new THREE.MeshStandardMaterial({ color: herbColors[(sIdx * 2 + zIdx) % herbColors.length], roughness: 0.9 }),
      );
      foil.position.set(side * 6.5, 0.44, oz);
      group.add(foil);
    });
  });

  const b = buildSimpleBench(mats);
  b.position.set(0, 0.02, 0);
  group.add(b);
  return group;
}

/** District 18 — Quiet Lakeside Sanctuary (secluded hexagonal sheltered gazebo). */
function buildLakesideSanctuaryDistrict(mats: ReturnType<typeof makeSharedMats>): THREE.Group {
  const group = new THREE.Group();
  group.name = 'district-lakeside-sanctuary';
  const gy = parkGroundHeightAt(LAKESIDE_SANCTUARY_ANCHOR.x, LAKESIDE_SANCTUARY_ANCHOR.z);
  group.position.set(LAKESIDE_SANCTUARY_ANCHOR.x, gy, LAKESIDE_SANCTUARY_ANCHOR.z);
  group.rotation.y = LAKESIDE_SANCTUARY_ANCHOR.rotationY;

  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 0.32, 6), mats.stoneLight);
  base.position.y = 0.12;
  base.receiveShadow = true;
  group.add(base);

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.9, 8), mats.timber);
    post.position.set(Math.cos(a) * 3.15, 1.65, Math.sin(a) * 3.15);
    post.castShadow = true;
    group.add(post);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.45, 1.85, 6), mats.roofSlate);
  roof.position.y = 3.95;
  roof.castShadow = true;
  group.add(roof);

  const bench = buildSimpleBench(mats);
  bench.position.set(0, 0.28, -0.8);
  group.add(bench);

  return group;
}

/** District 19 — Visitor Facilities & discreet outer Maintenance Lodge. */
function buildFacilitiesDistrict(mats: ReturnType<typeof makeSharedMats>, maxAniso: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'district-facilities';
  const fy = parkGroundHeightAt(FACILITIES_ANCHOR.x, FACILITIES_ANCHOR.z);

  const hub = new THREE.Group();
  hub.position.set(FACILITIES_ANCHOR.x, fy, FACILITIES_ANCHOR.z);
  hub.rotation.y = FACILITIES_ANCHOR.rotationY;

  const apron = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 10.0, 0.12, 24), mats.stoneLight);
  apron.position.y = 0.04;
  apron.receiveShadow = true;
  hub.add(apron);

  // Accessible restroom building
  const rest = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.0, 4.1), mats.stone);
  rest.position.set(-6.0, 1.5, -4.2);
  rest.castShadow = true;
  rest.receiveShadow = true;
  hub.add(rest);
  const restRoof = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.3, 4.9), mats.roofSlate);
  restRoof.position.set(-6.0, 3.12, -4.2);
  hub.add(restRoof);

  // Visitor information kiosk
  const infoKiosk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.75, 2.6), mats.timber);
  infoKiosk.position.set(5.2, 1.38, -5.2);
  infoKiosk.rotation.y = -0.3;
  infoKiosk.castShadow = true;
  hub.add(infoKiosk);
  const infoRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 3.4), mats.roofSlate);
  infoRoof.position.set(5.2, 2.86, -5.2);
  infoRoof.rotation.y = -0.3;
  hub.add(infoRoof);

  // Drinking fountain
  const df = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.92, 12), mats.stone);
  df.position.set(0.2, 0.46, -2.5);
  hub.add(df);

  // Bicycle rack loops
  for (let i = 0; i < 4; i += 1) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 6, 12, Math.PI), mats.bronze);
    hoop.position.set(-2.2 + i * 0.65, 0.08, 3.6);
    hub.add(hoop);
  }

  // Waste & recycling bins
  for (const bx of [2.6, 3.35]) {
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.85, 10), mats.bronze);
    bin.position.set(bx, 0.44, 3.2);
    hub.add(bin);
  }

  const sign = buildPlaquePost(
    'Visitor Facilities',
    'Park Maps · Restrooms · Drinking Water\nBicycle Racks · First Aid Info',
    mats,
    maxAniso,
    1.05,
  );
  sign.position.set(4.5, 0.08, 1.5);
  hub.add(sign);
  group.add(hub);

  // Discreet Maintenance Lodge at distant outer edge
  const my = parkGroundHeightAt(MAINTENANCE_ANCHOR.x, MAINTENANCE_ANCHOR.z);
  const lodge = new THREE.Group();
  lodge.position.set(MAINTENANCE_ANCHOR.x, my, MAINTENANCE_ANCHOR.z);
  lodge.rotation.y = MAINTENANCE_ANCHOR.rotationY;
  const body = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.4, 6.0), mats.timber);
  body.position.y = 1.7;
  body.castShadow = true;
  lodge.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.35, 6.8), mats.roofSlate);
  roof.position.y = 3.55;
  lodge.add(roof);
  group.add(lodge);

  return group;
}

/** Wayfinding Cedar & Bronze Signposts with real Canvas2D directional arms. */
function buildWayfindingSignposts(mats: ReturnType<typeof makeSharedMats>, maxAniso: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'park-wayfinding-signposts';

  for (const sp of PARK_SIGNPOSTS) {
    const postGroup = new THREE.Group();
    postGroup.position.set(sp.x, parkGroundHeightAt(sp.x, sp.z), sp.z);
    postGroup.rotation.y = sp.rotationY;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 2.55, 8), mats.timber);
    pole.position.y = 1.28;
    pole.castShadow = true;
    postGroup.add(pole);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.14, 8), mats.bronze);
    cap.position.y = 2.62;
    postGroup.add(cap);

    sp.arms.forEach((arm, idx) => {
      const armTex = makeCanvasTexture(
        384,
        72,
        (ctx, w, h) => {
          ctx.fillStyle = '#364438';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#B8A885';
          ctx.lineWidth = 3;
          ctx.strokeRect(4, 4, w - 8, h - 8);
          ctx.fillStyle = '#F4EFE6';
          ctx.font = '600 24px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(arm.label, 18, 44);
          ctx.fillStyle = '#D7C8A6';
          ctx.textAlign = 'right';
          ctx.font = '500 21px sans-serif';
          ctx.fillText(`${arm.distanceM} m →`, w - 16, 43);
        },
        maxAniso,
      );
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 0.26, 0.045),
        new THREE.MeshStandardMaterial({ map: armTex, roughness: 0.72 }),
      );
      const holder = new THREE.Group();
      holder.position.y = 2.35 - idx * 0.34;
      holder.rotation.y = arm.angleOffset;
      board.position.x = 0.72;
      board.castShadow = true;
      holder.add(board);
      postGroup.add(holder);
    });

    group.add(postGroup);
  }

  return group;
}

/** Instanced expanded park trees supporting Oak, Birch, Maple, Cedar, Cypress & Orchard + outer horizon ring. */
export function buildExpandedParkForest(
  textures: GardenTextureSet,
  leafClusterTex: THREE.CanvasTexture,
  quality: ParkQualityPreset,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'park-expanded-forest';

  const trees = PARK_EXPANSION_TREES;
  const rng = seededRng(202699);

  // Split trees into broad-crown (oak/birch/maple/orchard), conifer-tiered (cedar), and columnar (cypress)
  const broadTrees: ExpandedTreePlacement[] = [];
  const cedarTrees: ExpandedTreePlacement[] = [];
  const cypressTrees: ExpandedTreePlacement[] = [];
  trees.forEach((t) => {
    if (t.variant === 'cedar') cedarTrees.push(t);
    else if (t.variant === 'cypress') cypressTrees.push(t);
    else broadTrees.push(t);
  });

  const dummy = new THREE.Object3D();
  const c = new THREE.Color();

  // Shared bark trunk material
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 3.8, 7);
  trunkGeo.translate(0, 1.85, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: textures.barkMap,
    roughness: 0.94,
    metalness: 0,
  });
  const allTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  allTrunks.castShadow = quality !== 'low';
  allTrunks.receiveShadow = true;

  trees.forEach((t, idx) => {
    const gy = parkGroundHeightAt(t.x, t.z) - 0.14;
    const hScale = t.scale * (t.variant === 'birch' || t.variant === 'cypress' ? 1.18 : 1.0);
    const wScale = t.scale * (t.variant === 'birch' || t.variant === 'cypress' ? 0.65 : 0.95);
    dummy.position.set(t.x, gy, t.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(wScale * 0.85, hScale, wScale * 0.85);
    dummy.updateMatrix();
    allTrunks.setMatrixAt(idx, dummy.matrix);
    c.set(t.variant === 'birch' ? '#C0B9AA' : t.variant === 'maple' ? '#5E4D3E' : '#4E3F31');
    allTrunks.setColorAt(idx, c);
  });
  allTrunks.instanceMatrix.needsUpdate = true;
  if (allTrunks.instanceColor) allTrunks.instanceColor.needsUpdate = true;
  group.add(allTrunks);

  // Broad-crown canopy cards (Oak, Birch, Maple, Orchard)
  const cardsPerBroad = quality === 'low' ? 6 : 10;
  const cardGeo = new THREE.PlaneGeometry(3.4, 3.1, 1, 1);
  const cardMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: leafClusterTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.92,
    envMapIntensity: 0.1,
  });
  const broadInst = new THREE.InstancedMesh(cardGeo, cardMat, broadTrees.length * cardsPerBroad);
  broadInst.castShadow = quality === 'high';
  broadInst.receiveShadow = true;
  let bi = 0;
  for (const t of broadTrees) {
    const gy = parkGroundHeightAt(t.x, t.z) - 0.1;
    const hS = t.scale * (t.variant === 'birch' ? 1.16 : t.variant === 'orchard' ? 0.78 : 1.0);
    const wS = t.scale * (t.variant === 'birch' ? 0.72 : t.variant === 'orchard' ? 0.96 : 1.06);
    for (let k = 0; k < cardsPerBroad; k += 1) {
      const ang = (k / cardsPerBroad) * Math.PI * 2 + rng() * 0.5;
      const spread = (k % 2 === 0 ? 0.45 : 1.18) * wS;
      dummy.position.set(
        t.x + Math.cos(ang) * spread,
        gy + (3.6 + (k % 3) * 0.85) * hS,
        t.z + Math.sin(ang) * spread,
      );
      dummy.rotation.set((rng() - 0.5) * 0.85, ang + Math.PI * 0.5, (rng() - 0.5) * 0.55);
      const cs = (0.95 + rng() * 0.45) * wS;
      dummy.scale.set(cs, cs * 0.92, cs);
      dummy.updateMatrix();
      broadInst.setMatrixAt(bi, dummy.matrix);
      c.set(t.tint);
      if (t.variant === 'orchard' && k % 3 === 0) {
        c.lerp(new THREE.Color('#F2E0E2'), 0.25); // soft orchard blossom highlight
      }
      broadInst.setColorAt(bi, c);
      bi += 1;
    }
  }
  broadInst.instanceMatrix.needsUpdate = true;
  if (broadInst.instanceColor) broadInst.instanceColor.needsUpdate = true;
  group.add(broadInst);

  // Cedar tiered conifer whorls
  if (cedarTrees.length > 0) {
    const cedarGeo = new THREE.ConeGeometry(2.1, 2.2, 7);
    const cedarMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.94 });
    const cedarInst = new THREE.InstancedMesh(cedarGeo, cedarMat, cedarTrees.length * 3);
    cedarInst.castShadow = quality !== 'low';
    let ci = 0;
    for (const t of cedarTrees) {
      const gy = parkGroundHeightAt(t.x, t.z);
      for (let tier = 0; tier < 3; tier += 1) {
        const s = t.scale * (1.0 - tier * 0.24);
        dummy.position.set(t.x, gy + (2.8 + tier * 1.45) * t.scale, t.z);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(s * 1.15, t.scale * 1.12, s * 1.15);
        dummy.updateMatrix();
        cedarInst.setMatrixAt(ci, dummy.matrix);
        c.set(t.tint);
        cedarInst.setColorAt(ci, c);
        ci += 1;
      }
    }
    cedarInst.instanceMatrix.needsUpdate = true;
    if (cedarInst.instanceColor) cedarInst.instanceColor.needsUpdate = true;
    group.add(cedarInst);
  }

  // Cypress tall columnar spires
  if (cypressTrees.length > 0) {
    const cyGeo = new THREE.ConeGeometry(0.92, 6.2, 7);
    cyGeo.translate(0, 3.1, 0);
    const cyMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.94 });
    const cyInst = new THREE.InstancedMesh(cyGeo, cyMat, cypressTrees.length);
    cyInst.castShadow = quality !== 'low';
    cypressTrees.forEach((t, idx) => {
      const gy = parkGroundHeightAt(t.x, t.z);
      dummy.position.set(t.x, gy + 1.2 * t.scale, t.z);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.scale.set(t.scale * 0.95, t.scale * 1.28, t.scale * 0.95);
      dummy.updateMatrix();
      cyInst.setMatrixAt(idx, dummy.matrix);
      c.set(t.tint);
      cyInst.setColorAt(idx, c);
    });
    cyInst.instanceMatrix.needsUpdate = true;
    if (cyInst.instanceColor) cyInst.instanceColor.needsUpdate = true;
    group.add(cyInst);
  }

  // Distant Outer Horizon Woodland Belt (r = 188m .. 340m) framing rolling hills seamlessly
  const horizonCount = quality === 'low' ? 140 : 240;
  const hGeo = new THREE.ConeGeometry(6.8, 13.5, 6);
  hGeo.translate(0, 6.5, 0);
  const hMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.96, envMapIntensity: 0.08 });
  const hInst = new THREE.InstancedMesh(hGeo, hMat, horizonCount);
  let hi = 0;
  for (let i = 0; i < horizonCount; i += 1) {
    const ang = (i / horizonCount) * Math.PI * 2 + (rng() - 0.5) * 0.06;
    const rad = 192 + rng() * 140;
    const hx = Math.cos(ang) * rad;
    const hz = Math.sin(ang) * rad;
    if (isPointInLake(hx, hz, 6) || isPointInCreek(hx, hz, 8)) continue;
    const gy = parkGroundHeightAt(hx, hz) - 0.8;
    const hs = 0.85 + rng() * 0.95;
    dummy.position.set(hx, gy, hz);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(hs, hs * (0.9 + rng() * 0.5), hs);
    dummy.updateMatrix();
    hInst.setMatrixAt(hi, dummy.matrix);
    c.setHSL(0.28 + (rng() - 0.5) * 0.05, 0.22 + rng() * 0.1, 0.18 + rng() * 0.09, THREE.SRGBColorSpace);
    hInst.setColorAt(hi, c);
    hi += 1;
  }
  hInst.count = hi;
  hInst.instanceMatrix.needsUpdate = true;
  if (hInst.instanceColor) hInst.instanceColor.needsUpdate = true;
  group.add(hInst);

  return group;
}

export interface SlicedExpandedDistrictsHandle extends ExpandedDistrictsHandle {
  districtTasks: Array<() => void>;
}

/** Progressive builder returning one micro-task per district so mobile never freezes after Frame 1. */
export function buildExpandedParkDistrictsSliced(
  textures: GardenTextureSet,
  maxAniso = 4,
): SlicedExpandedDistrictsHandle {
  const group = new THREE.Group();
  group.name = 'park-expanded-districts';
  const detailGroup = new THREE.Group();
  detailGroup.name = 'park-expanded-details';
  group.add(detailGroup);

  const mats = makeSharedMats(textures);
  const waterTex = makeWaterNormalRippleTexture();
  const updaters: Array<(elapsed: number) => void> = [];

  const districtTasks: Array<() => void> = [
    () => {
      const lake = buildLakeDistrict(mats, waterTex, detailGroup);
      group.add(lake.group);
      updaters.push(lake.update);
    },
    () => {
      const creek = buildCreekDistrict(mats, waterTex);
      group.add(creek.group);
      updaters.push(creek.update);
    },
    () => {
      const botanical = buildBotanicalDistrict(mats, detailGroup);
      group.add(botanical.group);
      updaters.push(botanical.update);
    },
    () => {
      group.add(buildArboretumDistrict(mats, maxAniso));
    },
    () => {
      group.add(buildWoodlandReserveDistrict(mats, detailGroup));
    },
    () => {
      group.add(buildMeadowDistrict(mats, detailGroup));
    },
    () => {
      group.add(buildHilltopDistrict(mats, maxAniso));
    },
    () => {
      group.add(buildPavilionDistrict(mats));
    },
    () => {
      group.add(buildSculptureDistrict(mats, maxAniso));
    },
    () => {
      group.add(buildOrchardDistrict(mats));
    },
    () => {
      group.add(buildLakesideSanctuaryDistrict(mats));
    },
    () => {
      group.add(buildFacilitiesDistrict(mats, maxAniso));
      group.add(buildWayfindingSignposts(mats, maxAniso));
    },
  ];

  return {
    group,
    detailGroup,
    districtTasks,
    update: (elapsed: number, reducedMotion: boolean) => {
      if (reducedMotion) return;
      for (let i = 0; i < updaters.length; i += 1) {
        updaters[i](elapsed);
      }
    },
  };
}

/** Master builder mounting all 12 new districts, bridges, lake, creek, and signposts cleanly. */
export function buildExpandedParkDistricts(
  textures: GardenTextureSet,
  maxAniso = 4,
): ExpandedDistrictsHandle {
  const sliced = buildExpandedParkDistrictsSliced(textures, maxAniso);
  for (let i = 0; i < sliced.districtTasks.length; i += 1) {
    sliced.districtTasks[i]();
  }
  return {
    group: sliced.group,
    detailGroup: sliced.detailGroup,
    update: sliced.update,
  };
}
