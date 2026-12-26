import * as THREE from 'three';
import type { FlowerSpecies, GardenSpecies } from '../types/memorial';
import {
  FLOWER_CATALOG,
  isFlowerSpecies,
  resolveVariety,
  type FlowerVariety,
} from './gardenCatalog';
import type { GardenTextureSet } from './gardenTextures';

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

export function hashStringToSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Create a custom curved botanical petal geometry pivoted at its base (0, 0, 0),
 * extending along +Z (outward) and curving gracefully in Y.
 */
function buildPetalGeometry(opts: {
  length: number;
  width: number;
  cup: number;
  arch: number;
  tipCurl?: number;
  ruffle?: number;
  taper?: 'rounded' | 'pointed' | 'heart' | 'strap';
  segsL?: number;
  segsW?: number;
}): THREE.BufferGeometry {
  const segsL = opts.segsL ?? 6;
  const segsW = opts.segsW ?? 4;
  const tipCurl = opts.tipCurl ?? 0;
  const ruffle = opts.ruffle ?? 0;
  const taper = opts.taper ?? 'rounded';

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segsL; i += 1) {
    const v = i / segsL; // 0 = base, 1 = tip
    let halfW = opts.width * 0.5;
    if (taper === 'rounded') {
      halfW *= Math.sin(Math.pow(v, 0.72) * Math.PI * 0.96) * 0.95 + (1 - v) * 0.14;
    } else if (taper === 'heart') {
      halfW *= Math.sin(Math.pow(v, 0.6) * Math.PI * 0.94) * 1.08 + 0.08 * (1 - v);
    } else if (taper === 'pointed') {
      halfW *= Math.sin(Math.pow(v, 0.78) * Math.PI);
    } else {
      // strap (chrysanthemum)
      halfW *= 0.42 + Math.sin(v * Math.PI) * 0.62;
    }
    if (v > 0.99 && taper !== 'strap') halfW = Math.max(halfW, opts.width * 0.03);

    const zBase = v * opts.length;
    const archY = Math.sin(v * Math.PI * 0.85) * opts.arch - Math.pow(v, 2.2) * tipCurl;

    for (let j = 0; j <= segsW; j += 1) {
      const u = j / segsW; // 0..1 across width
      const s = (u - 0.5) * 2; // -1..1
      const x = s * halfW;
      const cupY = (s * s) * opts.cup * (0.25 + 0.75 * v);
      const waveY = ruffle !== 0 ? Math.sin(s * Math.PI * 2.5) * ruffle * Math.pow(v, 1.4) : 0;
      const notchZ = taper === 'heart' && v > 0.85 ? -Math.exp(-(s * s) * 14) * opts.length * 0.1 : 0;
      positions.push(x, archY + cupY + waveY, zBase + notchZ);
      uvs.push(u, v);
    }
  }

  const row = segsW + 1;
  for (let i = 0; i < segsL; i += 1) {
    for (let j = 0; j < segsW; j += 1) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/** Build a gently arched serrated/ovate leaf pivoted at its stem base (0,0,0). */
function buildLeafGeometry(
  length: number,
  width: number,
  droop: number,
  fold: number,
  serrate = false,
): THREE.BufferGeometry {
  const segsL = 7;
  const segsW = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segsL; i += 1) {
    const v = i / segsL;
    let profile = Math.sin(Math.pow(v, 0.72) * Math.PI);
    if (serrate && v > 0.15 && v < 0.92) {
      profile *= i % 2 === 0 ? 1.07 : 0.86;
    }
    const halfW = width * 0.5 * profile;
    const z = v * length;
    const yArch = Math.sin(v * Math.PI) * (droop * 0.35) - Math.pow(v, 1.9) * droop;

    for (let j = 0; j <= segsW; j += 1) {
      const u = j / segsW;
      const s = (u - 0.5) * 2;
      const x = s * halfW;
      const yFold = Math.abs(s) * fold * profile;
      positions.push(x, yArch + yFold, z);
      uvs.push(u, v);
    }
  }

  const row = segsW + 1;
  for (let i = 0; i < segsL; i += 1) {
    for (let j = 0; j < segsW; j += 1) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function makeCurvedStem(
  points: THREE.Vector3[],
  radiusBottom: number,
  radiusTop: number,
  material: THREE.Material,
  tubularSegs = 10,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geom = new THREE.TubeGeometry(curve, tubularSegs, radiusBottom, 6, false);
  // Subtle natural taper from base to tip
  const pos = geom.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  const radialSegs = 6;
  const stride = radialSegs + 1;
  for (let i = 0; i <= tubularSegs; i += 1) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    const scale = THREE.MathUtils.lerp(1, radiusTop / radiusBottom, t);
    for (let j = 0; j < stride; j += 1) {
      const idx = i * stride + j;
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(scale).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createPansyFaceTexture(variety: FlowerVariety): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = variety.petalHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle base-to-edge velvety gradient
  const grad = ctx.createRadialGradient(64, 118, 6, 64, 70, 96);
  grad.addColorStop(0, variety.centerHex);
  grad.addColorStop(0.18, variety.blotchHex || '#2A1D3D');
  grad.addColorStop(0.55, variety.blotchHex ? `${variety.blotchHex}cc` : variety.innerHex);
  grad.addColorStop(0.85, variety.petalHex);
  grad.addColorStop(1, variety.petalHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Delicate dark radiating whiskers typical of Viola × wittrockiana
  ctx.strokeStyle = variety.blotchHex || '#20182E';
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  for (let i = -5; i <= 5; i += 1) {
    ctx.beginPath();
    ctx.moveTo(64, 118);
    ctx.lineTo(64 + i * 9, 44 + Math.abs(i) * 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface SpecimenBuildOptions {
  species: GardenSpecies;
  varietyId?: string;
  colorHex?: string;
  seed?: string | number;
  textures?: Partial<Pick<GardenTextureSet, 'petalBump' | 'leafBump' | 'barkMap' | 'barkBump'>>;
  includeRootBall?: boolean;
}

/** Shared helper to orient a flower bloom head cleanly toward a local stem tangent. */
function orientToDirection(obj: THREE.Object3D, dir: THREE.Vector3): void {
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
  obj.quaternion.copy(q);
}

function addRoseBloom(
  parent: THREE.Group,
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  outerMat: THREE.MeshStandardMaterial,
  innerMat: THREE.MeshStandardMaterial,
  calyxMat: THREE.MeshStandardMaterial,
  centerMat: THREE.MeshStandardMaterial,
  scale: number,
  rng: () => number,
): void {
  const head = new THREE.Group();
  head.position.copy(pos);
  orientToDirection(head, dir);
  head.scale.setScalar(scale);

  // Cupped green receptacle + 5 narrow pointed sepals
  const receptacle = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.008, -0.045),
        new THREE.Vector2(0.028, -0.018),
        new THREE.Vector2(0.032, 0.006),
        new THREE.Vector2(0.016, 0.018),
      ],
      8,
    ),
    calyxMat,
  );
  head.add(receptacle);

  const sepalGeo = buildLeafGeometry(0.055, 0.018, 0.032, 0.004, false);
  for (let i = 0; i < 5; i += 1) {
    const sepal = new THREE.Mesh(sepalGeo, calyxMat);
    sepal.rotation.y = (i / 5) * Math.PI * 2 + rng() * 0.15;
    sepal.rotation.x = 0.55;
    sepal.position.y = -0.005;
    head.add(sepal);
  }

  // Tightly spiraled inner cone petals (8 petals)
  const innerGeo = buildPetalGeometry({
    length: 0.072,
    width: 0.068,
    cup: 0.028,
    arch: 0.022,
    tipCurl: 0.008,
    taper: 'heart',
  });
  for (let i = 0; i < 8; i += 1) {
    const a = i * 2.39996 + rng() * 0.12;
    const p = new THREE.Mesh(innerGeo, innerMat);
    p.rotation.y = a;
    p.rotation.x = -0.92 - (i / 8) * 0.2;
    p.position.set(Math.sin(a) * 0.015, 0.014 + i * 0.002, Math.cos(a) * 0.015);
    p.castShadow = true;
    head.add(p);
  }

  // Middle cupped whorl (10 petals)
  const midGeo = buildPetalGeometry({
    length: 0.102,
    width: 0.094,
    cup: 0.032,
    arch: 0.026,
    tipCurl: 0.022,
    taper: 'heart',
  });
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2 + 0.3 + rng() * 0.12;
    const p = new THREE.Mesh(midGeo, outerMat);
    p.rotation.y = a;
    p.rotation.x = -0.58 + (rng() - 0.5) * 0.08;
    p.position.set(Math.sin(a) * 0.022, 0.01, Math.cos(a) * 0.022);
    p.castShadow = true;
    head.add(p);
  }

  // Outer reflexed open petals (12 petals)
  const outerGeo = buildPetalGeometry({
    length: 0.122,
    width: 0.112,
    cup: 0.024,
    arch: 0.026,
    tipCurl: 0.042,
    ruffle: 0.006,
    taper: 'heart',
  });
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + rng() * 0.12;
    const p = new THREE.Mesh(outerGeo, outerMat);
    p.rotation.y = a;
    p.rotation.x = -0.22 + (rng() - 0.5) * 0.08;
    p.position.set(Math.sin(a) * 0.026, 0.004, Math.cos(a) * 0.026);
    p.castShadow = true;
    head.add(p);
  }

  // Tiny hidden stamen hint deep inside center
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.015, 7, 6), centerMat);
  center.position.y = 0.024;
  center.scale.y = 0.55;
  head.add(center);

  parent.add(head);
}

function addMarigoldBloom(
  parent: THREE.Group,
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  outerMat: THREE.MeshStandardMaterial,
  innerMat: THREE.MeshStandardMaterial,
  calyxMat: THREE.MeshStandardMaterial,
  scale: number,
  rng: () => number,
): void {
  const head = new THREE.Group();
  head.position.copy(pos);
  orientToDirection(head, dir);
  head.scale.setScalar(scale);

  // Ribbed green cup calyx
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.012, 0.048, 8), calyxMat);
  cup.position.y = -0.022;
  head.add(cup);

  const outerPetalGeo = buildPetalGeometry({
    length: 0.068,
    width: 0.046,
    cup: 0.012,
    arch: 0.02,
    tipCurl: 0.012,
    ruffle: 0.011,
    taper: 'rounded',
    segsL: 5,
    segsW: 5,
  });

  // Layered dense pompon dome (52 ruffled petals in golden angle phyllotaxis)
  const total = 52;
  for (let i = 0; i < total; i += 1) {
    const t = i / (total - 1); // 0 = center top, 1 = outer skirt
    const angle = i * 2.39996 + rng() * 0.08;
    const radius = 0.004 + Math.pow(t, 0.85) * 0.038;
    const height = (1 - t * t) * 0.056;
    const mat = t < 0.42 ? innerMat : outerMat;
    const p = new THREE.Mesh(outerPetalGeo, mat);
    p.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
    p.rotation.y = angle;
    p.rotation.x = THREE.MathUtils.lerp(-1.28, -0.06, Math.pow(t, 0.82)) + (rng() - 0.5) * 0.14;
    const s = THREE.MathUtils.lerp(0.55, 1.05, t);
    p.scale.set(s, s, s);
    p.castShadow = i % 2 === 0;
    head.add(p);
  }

  parent.add(head);
}

function addChrysanthemumBloom(
  parent: THREE.Group,
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  outerMat: THREE.MeshStandardMaterial,
  innerMat: THREE.MeshStandardMaterial,
  calyxMat: THREE.MeshStandardMaterial,
  centerMat: THREE.MeshStandardMaterial,
  scale: number,
  rng: () => number,
): void {
  const head = new THREE.Group();
  head.position.copy(pos);
  orientToDirection(head, dir);
  head.scale.setScalar(scale);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.012, 0.032, 9), calyxMat);
  cup.position.y = -0.016;
  head.add(cup);

  const strapGeo = buildPetalGeometry({
    length: 0.088,
    width: 0.024,
    cup: 0.008,
    arch: 0.014,
    tipCurl: 0.005,
    taper: 'strap',
    segsL: 5,
    segsW: 2,
  });

  const tiers = [
    { count: 16, pitch: -0.08, lenScale: 1.02, y: 0.0, r: 0.018, mat: outerMat },
    { count: 14, pitch: -0.32, lenScale: 0.86, y: 0.01, r: 0.015, mat: outerMat },
    { count: 12, pitch: -0.62, lenScale: 0.68, y: 0.02, r: 0.011, mat: innerMat },
    { count: 8, pitch: -0.96, lenScale: 0.45, y: 0.028, r: 0.007, mat: innerMat },
  ];

  for (const tier of tiers) {
    const phase = rng() * Math.PI * 2;
    for (let i = 0; i < tier.count; i += 1) {
      const a = phase + (i / tier.count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
      const p = new THREE.Mesh(strapGeo, tier.mat);
      p.position.set(Math.sin(a) * tier.r, tier.y, Math.cos(a) * tier.r);
      p.rotation.y = a;
      p.rotation.x = tier.pitch + (rng() - 0.5) * 0.08;
      p.scale.set(1, 1, tier.lenScale);
      p.castShadow = tier.count >= 14;
      head.add(p);
    }
  }

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), centerMat);
  eye.scale.y = 0.5;
  eye.position.y = 0.022;
  head.add(eye);

  parent.add(head);
}

function addCosmosBloom(
  parent: THREE.Group,
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  petalMat: THREE.MeshStandardMaterial,
  calyxMat: THREE.MeshStandardMaterial,
  centerMat: THREE.MeshStandardMaterial,
  scale: number,
  rng: () => number,
): void {
  const head = new THREE.Group();
  head.position.copy(pos);
  orientToDirection(head, dir);
  head.scale.setScalar(scale);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.009, 0.026, 8), calyxMat);
  cup.position.y = -0.013;
  head.add(cup);

  const petalGeo = buildPetalGeometry({
    length: 0.118,
    width: 0.068,
    cup: 0.008,
    arch: 0.018,
    tipCurl: 0.006,
    ruffle: 0.004,
    taper: 'heart',
    segsL: 6,
    segsW: 4,
  });

  // Characteristic 8 broad open ray florets
  const phase = rng() * Math.PI * 2;
  for (let i = 0; i < 8; i += 1) {
    const a = phase + (i / 8) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const p = new THREE.Mesh(petalGeo, petalMat);
    p.position.set(Math.sin(a) * 0.018, 0.003 + (i % 2) * 0.002, Math.cos(a) * 0.018);
    p.rotation.y = a;
    p.rotation.x = -0.06 + (rng() - 0.5) * 0.08;
    p.castShadow = true;
    head.add(p);
  }

  // Tufted golden disc center
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.016, 12), centerMat);
  disc.position.y = 0.01;
  head.add(disc);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 6), centerMat);
  dome.scale.y = 0.42;
  dome.position.y = 0.016;
  head.add(dome);

  parent.add(head);
}

function addZinniaBloom(
  parent: THREE.Group,
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  outerMat: THREE.MeshStandardMaterial,
  innerMat: THREE.MeshStandardMaterial,
  calyxMat: THREE.MeshStandardMaterial,
  centerMat: THREE.MeshStandardMaterial,
  scale: number,
  rng: () => number,
): void {
  const head = new THREE.Group();
  head.position.copy(pos);
  orientToDirection(head, dir);
  head.scale.setScalar(scale);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.013, 0.036, 9), calyxMat);
  cup.position.y = -0.018;
  head.add(cup);

  const petalGeo = buildPetalGeometry({
    length: 0.086,
    width: 0.044,
    cup: 0.007,
    arch: 0.01,
    tipCurl: 0.01,
    taper: 'rounded',
    segsL: 5,
    segsW: 3,
  });

  const rings = [
    { count: 14, pitch: 0.04, scaleL: 1.0, r: 0.022, y: 0.0, mat: outerMat },
    { count: 12, pitch: -0.18, scaleL: 0.82, r: 0.018, y: 0.014, mat: outerMat },
    { count: 10, pitch: -0.45, scaleL: 0.62, r: 0.014, y: 0.026, mat: innerMat },
  ];
  for (const ring of rings) {
    const phase = rng() * Math.PI * 2;
    for (let i = 0; i < ring.count; i += 1) {
      const a = phase + (i / ring.count) * Math.PI * 2;
      const p = new THREE.Mesh(petalGeo, ring.mat);
      p.position.set(Math.sin(a) * ring.r, ring.y, Math.cos(a) * ring.r);
      p.rotation.y = a;
      p.rotation.x = ring.pitch + (rng() - 0.5) * 0.05;
      p.scale.set(1, 1, ring.scaleL);
      p.castShadow = ring.count >= 12;
      head.add(p);
    }
  }

  // Raised golden zinnia button center
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.026, 12), centerMat);
  button.position.y = 0.024;
  head.add(button);
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 6), centerMat);
  topCap.scale.y = 0.48;
  topCap.position.y = 0.035;
  head.add(topCap);

  parent.add(head);
}

function addPansyBloom(
  parent: THREE.Group,
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  faceMat: THREE.MeshStandardMaterial,
  upperMat: THREE.MeshStandardMaterial,
  centerMat: THREE.MeshStandardMaterial,
  scale: number,
  rng: () => number,
): void {
  const head = new THREE.Group();
  head.position.copy(pos);
  orientToDirection(head, dir);
  head.scale.setScalar(scale);

  const petalGeo = buildPetalGeometry({
    length: 0.088,
    width: 0.094,
    cup: 0.008,
    arch: 0.008,
    tipCurl: 0.008,
    ruffle: 0.004,
    taper: 'rounded',
    segsL: 5,
    segsW: 4,
  });

  // 2 upper overlapping petals
  const upperAngles = [Math.PI * 0.82, Math.PI * 1.18];
  upperAngles.forEach((a, idx) => {
    const p = new THREE.Mesh(petalGeo, upperMat);
    p.rotation.y = a;
    p.rotation.x = -0.14 + (rng() - 0.5) * 0.06;
    p.position.y = -0.004 - idx * 0.002;
    p.scale.set(0.96, 1, 0.96);
    p.castShadow = true;
    head.add(p);
  });

  // 2 lateral blotched petals
  const sideAngles = [Math.PI * 0.36, -Math.PI * 0.36];
  sideAngles.forEach((a) => {
    const p = new THREE.Mesh(petalGeo, faceMat);
    p.rotation.y = a;
    p.rotation.x = -0.06;
    p.position.y = 0.002;
    p.scale.set(0.92, 1, 0.92);
    p.castShadow = true;
    head.add(p);
  });

  // 1 broad lower apron petal
  const lower = new THREE.Mesh(petalGeo, faceMat);
  lower.rotation.y = 0;
  lower.rotation.x = 0.04;
  lower.position.y = 0.006;
  lower.scale.set(1.08, 1, 1.02);
  lower.castShadow = true;
  head.add(lower);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 7, 6), centerMat);
  eye.position.y = 0.014;
  eye.scale.y = 0.55;
  head.add(eye);

  parent.add(head);
}

/** Add a tiny dark earth root ball below y=0 (used for planting animation drop-in). */
function addRootBall(group: THREE.Group): void {
  const rootGeo = new THREE.SphereGeometry(0.075, 9, 7);
  const rootMat = new THREE.MeshStandardMaterial({
    color: '#3A2B1F',
    roughness: 0.96,
    metalness: 0,
  });
  const root = new THREE.Mesh(rootGeo, rootMat);
  root.scale.set(1.05, 0.85, 1.05);
  root.position.y = -0.055;
  root.name = 'root-ball';
  group.add(root);
}

function buildFlowerSpeciesGroup(
  species: FlowerSpecies,
  variety: FlowerVariety,
  seed: number,
  textures?: SpecimenBuildOptions['textures'],
): THREE.Group {
  const rng = createRng(seed);
  const group = new THREE.Group();
  const petalBump = textures?.petalBump ?? null;
  const leafBump = textures?.leafBump ?? null;

  const stemMat = new THREE.MeshStandardMaterial({
    color:
      species === 'rose'
        ? '#3E5B32'
        : species === 'cosmos'
          ? '#4D6B3C'
          : species === 'marigold'
            ? '#46612F'
            : '#3F5C30',
    roughness: 0.84,
    metalness: 0,
    envMapIntensity: 0.12,
  });

  const leafMat = new THREE.MeshStandardMaterial({
    color:
      species === 'rose'
        ? '#35542D'
        : species === 'chrysanthemum'
          ? '#465F3A'
          : species === 'pansy'
            ? '#385A2F'
            : '#426133',
    roughness: 0.72,
    metalness: 0,
    envMapIntensity: 0.14,
    bumpMap: leafBump,
    bumpScale: 0.008,
    side: THREE.DoubleSide,
  });

  const outerMat = new THREE.MeshStandardMaterial({
    color: variety.petalHex,
    roughness: species === 'pansy' ? 0.86 : 0.74,
    metalness: 0,
    envMapIntensity: 0.22,
    bumpMap: petalBump,
    bumpScale: 0.005,
    side: THREE.DoubleSide,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: variety.innerHex,
    roughness: 0.78,
    metalness: 0,
    envMapIntensity: 0.2,
    bumpMap: petalBump,
    bumpScale: 0.004,
    side: THREE.DoubleSide,
  });
  const centerMat = new THREE.MeshStandardMaterial({
    color: variety.centerHex,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.15,
  });

  const meta = FLOWER_CATALOG[species];
  // Gentle organic height variation (~±10%)
  const heightMult = 0.9 + rng() * 0.22;

  if (species === 'rose') {
    const leafletGeo = buildLeafGeometry(0.11, 0.068, 0.032, 0.008, true);
    const stemCount = 3;
    const heights = [0.64, 0.52, 0.44];
    for (let s = 0; s < stemCount; s += 1) {
      const ang = (s / stemCount) * Math.PI * 2 + rng() * 0.6;
      const spread = s === 0 ? 0.06 : 0.14 + rng() * 0.05;
      const h = heights[s] * heightMult;
      const p0 = new THREE.Vector3((rng() - 0.5) * 0.025, 0, (rng() - 0.5) * 0.025);
      const p1 = new THREE.Vector3(Math.cos(ang) * spread * 0.55, h * 0.45, Math.sin(ang) * spread * 0.55);
      const p2 = new THREE.Vector3(Math.cos(ang) * spread, h, Math.sin(ang) * spread);
      group.add(makeCurvedStem([p0, p1, p2], 0.012, 0.008, stemMat, 9));

      // Compound rose leaflets along stem
      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      for (let li = 0; li < 3; li += 1) {
        const t = 0.26 + li * 0.22;
        const lp = curve.getPointAt(t);
        const la = ang + (li % 2 === 0 ? 1.15 : -1.15) + (rng() - 0.5) * 0.3;
        const leafGroup = new THREE.Group();
        leafGroup.position.copy(lp);
        leafGroup.rotation.y = la;
        const lMid = new THREE.Mesh(leafletGeo, leafMat);
        lMid.position.z = 0.035;
        lMid.rotation.x = 0.18;
        lMid.castShadow = true;
        leafGroup.add(lMid);
        const lSide1 = new THREE.Mesh(leafletGeo, leafMat);
        lSide1.scale.setScalar(0.68);
        lSide1.rotation.y = 0.85;
        lSide1.rotation.x = 0.2;
        leafGroup.add(lSide1);
        const lSide2 = new THREE.Mesh(leafletGeo, leafMat);
        lSide2.scale.setScalar(0.68);
        lSide2.rotation.y = -0.85;
        lSide2.rotation.x = 0.2;
        leafGroup.add(lSide2);
        group.add(leafGroup);
      }

      const dir = p2.clone().sub(p1).normalize();
      if (s === 2 && rng() > 0.3) {
        // Half-open rosebud on side stem for botanical authenticity
        addRoseBloom(group, p2, dir, outerMat, innerMat, stemMat, centerMat, 0.62, rng);
      } else {
        addRoseBloom(group, p2, dir, outerMat, innerMat, stemMat, centerMat, s === 0 ? 1.12 : 0.92, rng);
      }
    }
  } else if (species === 'marigold') {
    const frondGeo = buildLeafGeometry(0.088, 0.024, 0.028, 0.005, true);
    const stemCount = 4;
    for (let s = 0; s < stemCount; s += 1) {
      const ang = (s / stemCount) * Math.PI * 2 + rng() * 0.5;
      const spread = s === 0 ? 0.04 : 0.12 + rng() * 0.05;
      const h = (s === 0 ? 0.48 : 0.36 + rng() * 0.08) * heightMult;
      const p0 = new THREE.Vector3(0, 0, 0);
      const p1 = new THREE.Vector3(Math.cos(ang) * spread * 0.5, h * 0.52, Math.sin(ang) * spread * 0.5);
      const p2 = new THREE.Vector3(Math.cos(ang) * spread, h, Math.sin(ang) * spread);
      group.add(makeCurvedStem([p0, p1, p2], 0.011, 0.008, stemMat, 8));

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      for (let li = 0; li < 4; li += 1) {
        const lp = curve.getPointAt(0.2 + li * 0.16);
        for (let k = -1; k <= 1; k += 2) {
          const leaf = new THREE.Mesh(frondGeo, leafMat);
          leaf.position.copy(lp);
          leaf.rotation.y = ang + k * 0.95 + rng() * 0.25;
          leaf.rotation.x = 0.28 + rng() * 0.2;
          leaf.castShadow = true;
          group.add(leaf);
        }
      }

      const dir = p2.clone().sub(p1).normalize();
      addMarigoldBloom(group, p2, dir, outerMat, innerMat, stemMat, s === 0 ? 1.08 : 0.86 + rng() * 0.14, rng);
    }
    // Full basal leaves
    for (let b = 0; b < 8; b += 1) {
      const leaf = new THREE.Mesh(frondGeo, leafMat);
      leaf.position.y = 0.03 + rng() * 0.05;
      leaf.rotation.y = (b / 8) * Math.PI * 2 + rng() * 0.2;
      leaf.rotation.x = 0.45;
      leaf.scale.set(1.25, 1, 1.35);
      group.add(leaf);
    }
  } else if (species === 'chrysanthemum') {
    const leafGeo = buildLeafGeometry(0.11, 0.072, 0.036, 0.01, true);
    const stemCount = 5;
    for (let s = 0; s < stemCount; s += 1) {
      const ang = (s / stemCount) * Math.PI * 2 + rng() * 0.4;
      const spread = s === 0 ? 0.05 : 0.14 + rng() * 0.07;
      const h = (s === 0 ? 0.52 : 0.36 + rng() * 0.12) * heightMult;
      const p0 = new THREE.Vector3((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.04);
      const p1 = new THREE.Vector3(Math.cos(ang) * spread * 0.55, h * 0.48, Math.sin(ang) * spread * 0.55);
      const p2 = new THREE.Vector3(Math.cos(ang) * spread, h, Math.sin(ang) * spread);
      group.add(makeCurvedStem([p0, p1, p2], 0.01, 0.007, stemMat, 8));

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      for (let li = 0; li < 3; li += 1) {
        const lp = curve.getPointAt(0.22 + li * 0.2);
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.copy(lp);
        leaf.rotation.y = ang + (li % 2 === 0 ? 1.1 : -1.1);
        leaf.rotation.x = 0.25 + rng() * 0.15;
        leaf.castShadow = true;
        group.add(leaf);
      }

      const dir = p2.clone().sub(p1).normalize();
      addChrysanthemumBloom(
        group,
        p2,
        dir,
        outerMat,
        innerMat,
        stemMat,
        centerMat,
        s === 0 ? 1.02 : 0.8 + rng() * 0.18,
        rng,
      );
    }
  } else if (species === 'cosmos') {
    const featheryGeo = buildLeafGeometry(0.115, 0.014, 0.032, 0.002, false);
    const stemCount = 4;
    for (let s = 0; s < stemCount; s += 1) {
      const ang = (s / stemCount) * Math.PI * 2 + rng() * 0.55;
      const spread = s === 0 ? 0.06 : 0.16 + rng() * 0.09;
      const h = (s === 0 ? 0.8 : 0.62 + rng() * 0.16) * heightMult;
      const p0 = new THREE.Vector3((rng() - 0.5) * 0.03, 0, (rng() - 0.5) * 0.03);
      const p1 = new THREE.Vector3(Math.cos(ang) * spread * 0.45, h * 0.55, Math.sin(ang) * spread * 0.45);
      const p2 = new THREE.Vector3(Math.cos(ang) * spread, h, Math.sin(ang) * spread);
      group.add(makeCurvedStem([p0, p1, p2], 0.0075, 0.005, stemMat, 10));

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      for (let li = 0; li < 5; li += 1) {
        const lp = curve.getPointAt(0.16 + li * 0.14);
        for (let f = 0; f < 3; f += 1) {
          const wisp = new THREE.Mesh(featheryGeo, leafMat);
          wisp.position.copy(lp);
          wisp.rotation.y = ang + (f - 1) * 0.85 + rng() * 0.3;
          wisp.rotation.x = 0.35 + rng() * 0.25;
          group.add(wisp);
        }
      }

      const dir = p2.clone().sub(p1).normalize().lerp(new THREE.Vector3(0, 1, 0), 0.25);
      addCosmosBloom(group, p2, dir, outerMat, stemMat, centerMat, s === 0 ? 1.02 : 0.84 + rng() * 0.15, rng);
    }
  } else if (species === 'zinnia') {
    const leafGeo = buildLeafGeometry(0.13, 0.072, 0.038, 0.012, false);
    const stemCount = 3;
    for (let s = 0; s < stemCount; s += 1) {
      const ang = (s / stemCount) * Math.PI * 2 + rng() * 0.5;
      const spread = s === 0 ? 0.04 : 0.13 + rng() * 0.05;
      const h = (s === 0 ? 0.6 : 0.44 + rng() * 0.1) * heightMult;
      const p0 = new THREE.Vector3((rng() - 0.5) * 0.025, 0, (rng() - 0.5) * 0.025);
      const p1 = new THREE.Vector3(Math.cos(ang) * spread * 0.5, h * 0.52, Math.sin(ang) * spread * 0.5);
      const p2 = new THREE.Vector3(Math.cos(ang) * spread, h, Math.sin(ang) * spread);
      group.add(makeCurvedStem([p0, p1, p2], 0.0105, 0.0075, stemMat, 8));

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      // Opposite clasping leaves characteristic of Zinnia elegans
      for (let pair = 0; pair < 3; pair += 1) {
        const lp = curve.getPointAt(0.22 + pair * 0.22);
        const pairYaw = ang + pair * (Math.PI * 0.5);
        for (const side of [-1, 1]) {
          const leaf = new THREE.Mesh(leafGeo, leafMat);
          leaf.position.copy(lp);
          leaf.rotation.y = pairYaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
          leaf.rotation.x = 0.24;
          leaf.castShadow = true;
          group.add(leaf);
        }
      }

      const dir = p2.clone().sub(p1).normalize();
      addZinniaBloom(group, p2, dir, outerMat, innerMat, stemMat, centerMat, s === 0 ? 1.08 : 0.88, rng);
    }
  } else {
    // Pansy: low velvety mound with scalloped leaves & blotched face texture
    const faceTex = createPansyFaceTexture(variety);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.84,
      metalness: 0,
      envMapIntensity: 0.2,
      bumpMap: petalBump,
      bumpScale: 0.004,
      side: THREE.DoubleSide,
    });
    const upperMat = new THREE.MeshStandardMaterial({
      color: variety.innerHex,
      roughness: 0.86,
      metalness: 0,
      envMapIntensity: 0.2,
      side: THREE.DoubleSide,
    });

    const leafGeo = buildLeafGeometry(0.115, 0.088, 0.036, 0.008, true);
    for (let i = 0; i < 11; i += 1) {
      const a = (i / 11) * Math.PI * 2 + rng() * 0.25;
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(Math.sin(a) * 0.028, 0.015 + (i % 3) * 0.012, Math.cos(a) * 0.028);
      leaf.rotation.y = a;
      leaf.rotation.x = 0.42 + rng() * 0.2;
      leaf.scale.setScalar(0.85 + rng() * 0.3);
      leaf.castShadow = true;
      group.add(leaf);
    }

    const bloomCount = 6;
    for (let b = 0; b < bloomCount; b += 1) {
      const a = (b / bloomCount) * Math.PI * 2 + rng() * 0.45;
      const spread = b === 0 ? 0.02 : 0.08 + rng() * 0.075;
      const h = (b === 0 ? 0.24 : 0.14 + rng() * 0.08) * heightMult;
      const p0 = new THREE.Vector3(0, 0, 0);
      const p1 = new THREE.Vector3(Math.cos(a) * spread * 0.55, h * 0.55, Math.sin(a) * spread * 0.55);
      const p2 = new THREE.Vector3(Math.cos(a) * spread, h, Math.sin(a) * spread);
      group.add(makeCurvedStem([p0, p1, p2], 0.0065, 0.0045, stemMat, 6));
      const tiltDir = new THREE.Vector3(Math.cos(a) * 0.65, 0.78, Math.sin(a) * 0.65).normalize();
      addPansyBloom(group, p2, tiltDir, faceMat, upperMat, centerMat, b === 0 ? 0.96 : 0.78 + rng() * 0.18, rng);
    }
  }

  // Softly normalize visual scale to match real catalog height cleanly
  const targetH = meta.matureHeightM * heightMult;
  group.scale.setScalar(THREE.MathUtils.clamp(targetH / (species === 'pansy' ? 0.26 : species === 'cosmos' ? 0.8 : species === 'rose' ? 0.66 : 0.52), 0.78, 1.24));

  return group;
}

function buildLegacySpeciesGroup(
  species: GardenSpecies,
  seed: number,
  textures?: SpecimenBuildOptions['textures'],
): THREE.Group {
  const rng = createRng(seed);
  const group = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({
    color: '#6E5E4E',
    map: textures?.barkMap ?? null,
    bumpMap: textures?.barkBump ?? null,
    bumpScale: 0.02,
    roughness: 0.92,
    metalness: 0,
  });

  if (species === 'olive' || species === 'oak') {
    const h = species === 'olive' ? 1.55 : 1.7;
    const trunk = makeCurvedStem(
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.06, h * 0.42, 0.03), new THREE.Vector3(-0.04, h * 0.72, -0.02)],
      0.075,
      0.036,
      barkMat,
      9,
    );
    group.add(trunk);
    const leafColor = species === 'olive' ? '#66755D' : '#4E6B42';
    const canopyMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.88, metalness: 0 });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + rng() * 0.4;
      const r = 0.16 + rng() * 0.26;
      const cluster = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + rng() * 0.12, 1), canopyMat);
      cluster.position.set(Math.cos(a) * r, h * 0.72 + (rng() - 0.3) * 0.28, Math.sin(a) * r);
      cluster.scale.set(1.2, 0.76 + rng() * 0.2, 1.15);
      cluster.castShadow = true;
      cluster.receiveShadow = true;
      group.add(cluster);
    }
  } else if (species === 'cypress') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 0.5, 7), barkMat);
    trunk.position.y = 0.25;
    group.add(trunk);
    const folMat = new THREE.MeshStandardMaterial({ color: '#39523C', roughness: 0.9, metalness: 0 });
    for (let i = 0; i < 5; i += 1) {
      const seg = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.26 - i * 0.038, 1),
        folMat,
      );
      seg.position.y = 0.52 + i * 0.26;
      seg.scale.set(0.76, 1.38, 0.76);
      seg.castShadow = true;
      group.add(seg);
    }
  } else if (species === 'fern') {
    const leafGeo = buildLeafGeometry(0.46, 0.14, 0.18, 0.015, true);
    const fernMat = new THREE.MeshStandardMaterial({
      color: '#345529',
      roughness: 0.82,
      metalness: 0,
      envMapIntensity: 0.1,
      bumpMap: textures?.leafBump ?? null,
      bumpScale: 0.01,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 9; i += 1) {
      const frond = new THREE.Mesh(leafGeo, fernMat);
      frond.rotation.y = (i / 9) * Math.PI * 2 + rng() * 0.25;
      frond.rotation.x = 0.28 + (i % 2) * 0.18;
      frond.position.y = 0.04;
      frond.castShadow = true;
      group.add(frond);
    }
  } else if (species === 'sage') {
    const leafGeo = buildLeafGeometry(0.14, 0.045, 0.028, 0.006, false);
    const sageMat = new THREE.MeshStandardMaterial({
      color: '#4F654B',
      roughness: 0.9,
      metalness: 0,
      envMapIntensity: 0.1,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 16; i += 1) {
      const leaf = new THREE.Mesh(leafGeo, sageMat);
      const a = (i / 16) * Math.PI * 2 + rng() * 0.2;
      leaf.position.set(Math.cos(a) * 0.04, 0.05 + (i % 3) * 0.05, Math.sin(a) * 0.04);
      leaf.rotation.y = a;
      leaf.rotation.x = -0.3 + rng() * 0.5;
      leaf.castShadow = true;
      group.add(leaf);
    }
  } else {
    // wildflower patch
    const variety = FLOWER_CATALOG.cosmos.varieties[Math.floor(rng() * 3)];
    const patch = buildFlowerSpeciesGroup('cosmos', variety, seed + 17, textures);
    patch.scale.setScalar(0.68);
    group.add(patch);
  }

  return group;
}

export function buildGardenSpecimen(opts: SpecimenBuildOptions): THREE.Group {
  const seedNum =
    typeof opts.seed === 'number' ? opts.seed : hashStringToSeed(opts.seed || `${opts.species}:${opts.varietyId || ''}`);

  let group: THREE.Group;
  if (isFlowerSpecies(opts.species)) {
    const variety = resolveVariety(opts.species, opts.varietyId, opts.colorHex);
    group = buildFlowerSpeciesGroup(opts.species, variety, seedNum, opts.textures);
  } else {
    group = buildLegacySpeciesGroup(opts.species, seedNum, opts.textures);
  }

  if (opts.includeRootBall) {
    addRootBall(group);
  }

  group.userData.species = opts.species;
  return group;
}

/** Build a realistic branching ornamental shade tree using instanced leaf sprays instead of faceted spheres. */
export function buildGardenTree(
  seed: number,
  heightScale: number,
  textures?: Pick<GardenTextureSet, 'barkMap' | 'barkBump'>,
  foliageHex = '#485E3B',
): THREE.Group {
  const rng = createRng(seed);
  const group = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({
    color: '#675644',
    map: textures?.barkMap ?? null,
    bumpMap: textures?.barkBump ?? null,
    bumpScale: 0.035,
    roughness: 0.94,
    metalness: 0,
  });

  const h = 3.5 * heightScale;
  const trunkTop = new THREE.Vector3((rng() - 0.5) * 0.28, h * 0.62, (rng() - 0.5) * 0.24);
  const trunk = makeCurvedStem(
    [
      new THREE.Vector3(0, -0.1, 0),
      new THREE.Vector3((rng() - 0.5) * 0.22, h * 0.34, (rng() - 0.5) * 0.18),
      trunkTop,
    ],
    0.19 * heightScale,
    0.088 * heightScale,
    barkMat,
    10,
  );
  group.add(trunk);

  // Subtle root flare stones/buttress for grounded trunk base
  for (let r = 0; r < 4; r += 1) {
    const a = (r / 4) * Math.PI * 2 + rng() * 0.5;
    const flare = makeCurvedStem(
      [
        new THREE.Vector3(Math.cos(a) * 0.22 * heightScale, -0.05, Math.sin(a) * 0.22 * heightScale),
        new THREE.Vector3(Math.cos(a) * 0.09 * heightScale, 0.28 * heightScale, Math.sin(a) * 0.09 * heightScale),
      ],
      0.068 * heightScale,
      0.03 * heightScale,
      barkMat,
      5,
    );
    group.add(flare);
  }

  // Primary & secondary organic branches
  const leafCenters: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.45;
    const reach = (1.0 + rng() * 0.55) * heightScale;
    const base = new THREE.Vector3(
      trunkTop.x * 0.6,
      h * (0.44 + (i % 3) * 0.07),
      trunkTop.z * 0.6,
    );
    const mid = new THREE.Vector3(
      base.x + Math.cos(a) * reach * 0.55,
      h * (0.68 + rng() * 0.12),
      base.z + Math.sin(a) * reach * 0.55,
    );
    const tip = new THREE.Vector3(
      base.x + Math.cos(a) * reach,
      h * (0.8 + rng() * 0.24),
      base.z + Math.sin(a) * reach,
    );
    group.add(makeCurvedStem([base, mid, tip], 0.065 * heightScale, 0.022 * heightScale, barkMat, 7));
    leafCenters.push(mid.clone().lerp(tip, 0.65), tip);

    // Sub-branch fork
    const forkAng = a + (rng() > 0.5 ? 0.65 : -0.65);
    const forkTip = new THREE.Vector3(
      mid.x + Math.cos(forkAng) * reach * 0.5,
      mid.y + (0.42 + rng() * 0.3) * heightScale,
      mid.z + Math.sin(forkAng) * reach * 0.5,
    );
    group.add(makeCurvedStem([mid, forkTip], 0.036 * heightScale, 0.014 * heightScale, barkMat, 5));
    leafCenters.push(forkTip);
  }
  leafCenters.push(new THREE.Vector3(trunkTop.x, h * 1.06, trunkTop.z));
  leafCenters.push(new THREE.Vector3(trunkTop.x + 0.3 * heightScale, h * 0.96, trunkTop.z - 0.25 * heightScale));

  // Build delicate curved botanical leaf blade used in instanced canopy sprays
  const leafGeo = buildLeafGeometry(0.42 * heightScale, 0.2 * heightScale, 0.08 * heightScale, 0.022 * heightScale, false);
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.1,
    side: THREE.DoubleSide,
  });

  const leavesPerCenter = 48;
  const totalLeaves = leafCenters.length * leavesPerCenter;
  const inst = new THREE.InstancedMesh(leafGeo, leafMat, totalLeaves);
  inst.castShadow = true;
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const baseCol = new THREE.Color(foliageHex);
  const baseHsl = { h: 0, s: 0, l: 0 };
  baseCol.getHSL(baseHsl, THREE.SRGBColorSpace);
  const tempCol = new THREE.Color();
  let idx = 0;
  for (const center of leafCenters) {
    for (let k = 0; k < leavesPerCenter; k += 1) {
      const phi = rng() * Math.PI * 2;
      const theta = Math.acos(2 * rng() - 1);
      const rad = (0.12 + Math.pow(rng(), 0.72) * 0.78) * heightScale;
      const lx = center.x + Math.sin(theta) * Math.cos(phi) * rad * 1.2;
      const ly = center.y + Math.cos(theta) * rad * 0.72;
      const lz = center.z + Math.sin(theta) * Math.sin(phi) * rad * 1.2;
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(
        (rng() - 0.35) * 1.15,
        phi + (rng() - 0.5) * 1.4,
        (rng() - 0.5) * 0.8,
      );
      const sc = 0.72 + rng() * 0.78;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);

      // Sunlit outer tips warmer olive, inner foliage deeper cool forest (in perceptual sRGB)
      const heightShade = THREE.MathUtils.clamp((ly - h * 0.6) / (h * 0.6), 0, 1);
      tempCol.setHSL(
        baseHsl.h + (rng() - 0.5) * 0.025,
        THREE.MathUtils.clamp(baseHsl.s + (rng() - 0.5) * 0.08 + 0.04, 0, 1),
        THREE.MathUtils.clamp(baseHsl.l + (heightShade - 0.52) * 0.1 + (rng() - 0.5) * 0.045, 0.1, 0.3),
        THREE.SRGBColorSpace,
      );
      inst.setColorAt(idx, tempCol);
      idx += 1;
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);

  return group;
}

/** Build a natural leafy garden shrub from instanced radiating leaf sprays. */
export function buildGardenShrub(seed: number, scale = 1, tint = '#445C39'): THREE.Group {
  const rng = createRng(seed);
  const group = new THREE.Group();
  const baseColor = new THREE.Color(tint);
  const baseHsl = { h: 0, s: 0, l: 0 };
  baseColor.getHSL(baseHsl, THREE.SRGBColorSpace);
  const leafGeo = buildLeafGeometry(0.28 * scale, 0.13 * scale, 0.055 * scale, 0.015 * scale, true);
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.1,
    side: THREE.DoubleSide,
  });

  // Modest woody inner core shadowed deep inside leaves so silhouette holds nicely
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.22 * scale, 8, 6),
    new THREE.MeshStandardMaterial({ color: '#2E3D26', roughness: 0.96, envMapIntensity: 0.08 }),
  );
  core.position.y = 0.2 * scale;
  core.scale.set(1.25, 0.72, 1.15);
  group.add(core);

  const count = 95;
  const inst = new THREE.InstancedMesh(leafGeo, leafMat, count);
  inst.castShadow = true;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    const a = rng() * Math.PI * 2;
    const elev = rng() * Math.PI * 0.55;
    const r = (0.06 + Math.pow(rng(), 0.7) * 0.42) * scale;
    dummy.position.set(
      Math.cos(a) * Math.sin(elev) * r * 1.2,
      Math.cos(elev) * r * 0.72 + 0.12 * scale,
      Math.sin(a) * Math.sin(elev) * r * 1.12,
    );
    dummy.rotation.set(0.35 - elev * 0.55 + (rng() - 0.5) * 0.4, a + (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.3);
    const sc = 0.75 + rng() * 0.65;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);

    col.setHSL(
      baseHsl.h + (rng() - 0.5) * 0.025,
      THREE.MathUtils.clamp(baseHsl.s + (rng() - 0.5) * 0.08 + 0.04, 0, 1),
      THREE.MathUtils.clamp(baseHsl.l + (dummy.position.y / (0.65 * scale) - 0.42) * 0.1 + (rng() - 0.5) * 0.045, 0.1, 0.3),
      THREE.SRGBColorSpace,
    );
    inst.setColorAt(i, col);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);
  return group;
}

/** Build a realistic weathered slatted oak & cast-iron park bench for the Quiet Garden Corner. */
export function buildGardenBench(
  textures: Pick<GardenTextureSet, 'woodMap' | 'woodBump'>,
): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#9F866B',
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.015,
    roughness: 0.82,
    metalness: 0,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#313634',
    roughness: 0.48,
    metalness: 0.78,
  });

  const width = 1.65;
  // Seat slats (5 wooden planks)
  for (let i = 0; i < 5; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, 0.075), woodMat);
    slat.position.set(0, 0.44, -0.18 + i * 0.09);
    slat.castShadow = true;
    slat.receiveShadow = true;
    group.add(slat);
  }

  // Gently angled backrest slats (4 wooden planks)
  for (let i = 0; i < 4; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(width, 0.075, 0.036), woodMat);
    const t = i / 3;
    slat.position.set(0, 0.62 + t * 0.27, -0.25 - t * 0.08);
    slat.rotation.x = -0.26;
    slat.castShadow = true;
    slat.receiveShadow = true;
    group.add(slat);
  }

  // Left & right cast-iron legs and armrests
  for (const side of [-0.7, 0.7]) {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 0.055), ironMat);
    legF.position.set(side, 0.22, 0.16);
    legF.castShadow = true;
    group.add(legF);

    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.92, 0.055), ironMat);
    legB.position.set(side, 0.44, -0.24);
    legB.rotation.x = -0.16;
    legB.castShadow = true;
    group.add(legB);

    const seatBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.44), ironMat);
    seatBar.position.set(side, 0.41, -0.02);
    group.add(seatBar);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.038, 0.42), woodMat);
    arm.position.set(side, 0.62, -0.02);
    arm.castShadow = true;
    group.add(arm);

    const armPost = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.2, 0.045), ironMat);
    armPost.position.set(side, 0.52, 0.15);
    group.add(armPost);
  }

  // Subtle cross-brace
  const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.38, 6), ironMat);
  brace.rotation.z = Math.PI * 0.5;
  brace.position.set(0, 0.22, -0.08);
  group.add(brace);

  return group;
}

/** Build a garden hand trowel prop for the gentle planting animation. */
export function buildHandTrowel(): THREE.Group {
  const group = new THREE.Group();
  const handleMat = new THREE.MeshStandardMaterial({ color: '#8A6444', roughness: 0.78, metalness: 0 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#8C9294', roughness: 0.36, metalness: 0.85 });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.15, 8), handleMat);
  handle.position.y = 0.075;
  group.add(handle);

  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.022, 8), metalMat);
  ferrule.position.y = 0.15;
  group.add(ferrule);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.05, 0.012), metalMat);
  neck.position.set(0, 0.175, 0.015);
  neck.rotation.x = 0.45;
  group.add(neck);

  const blade = new THREE.Mesh(
    new THREE.ConeGeometry(0.048, 0.16, 6, 1, true, 0, Math.PI),
    metalMat,
  );
  blade.rotation.x = Math.PI * 0.92;
  blade.position.set(0, 0.24, 0.02);
  blade.material.side = THREE.DoubleSide;
  group.add(blade);

  return group;
}

/** Build a classic galvanized garden watering can for the gentle watering step. */
export function buildWateringCan(): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#7B8A82',
    roughness: 0.42,
    metalness: 0.72,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#B89B5A',
    roughness: 0.38,
    metalness: 0.82,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.24, 14), metalMat);
  body.position.y = 0.12;
  body.castShadow = true;
  group.add(body);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.008, 6, 16), metalMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.24;
  group.add(rim);

  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.028, 0.28, 8), metalMat);
  spout.position.set(0, 0.18, 0.19);
  spout.rotation.x = 0.96;
  spout.castShadow = true;
  group.add(spout);

  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.016, 0.036, 10), brassMat);
  rose.position.set(0, 0.26, 0.31);
  rose.rotation.x = 0.96;
  group.add(rose);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.011, 6, 14, Math.PI * 1.15), metalMat);
  handle.rotation.y = Math.PI * 0.5;
  handle.rotation.z = Math.PI * 0.08;
  handle.position.set(0, 0.22, -0.05);
  group.add(handle);

  return group;
}

/** Dispose all geometries and materials inside a Three.js subtree safely (skipping shared textures). */
export function disposeObjectTree(root: THREE.Object3D): void {
  const seenMats = new Set<THREE.Material>();
  const seenGeos = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !seenGeos.has(mesh.geometry)) {
      seenGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!seenMats.has(m)) {
          seenMats.add(m);
          const std = m as THREE.MeshStandardMaterial;
          // Dispose per-flower generated face maps (like pansy) only when marked
          if (std.map && std.map.image && (std.map.image as HTMLCanvasElement).width === 128) {
            std.map.dispose();
          }
          m.dispose();
        }
      }
    }
  });
}
