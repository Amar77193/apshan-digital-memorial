import * as THREE from 'three';
import type { CandleVarietyConfig } from '../types/memorial';
import {
  CANDLE_TERRACE_INSCRIPTION,
  CANDLE_TERRACE_LAYOUT,
  type HolderStyle,
} from './candleCatalog';
import type { GardenTextureSet } from './gardenTextures';

/**
 * Procedural 3D builders for the Candle Remembrance Terrace:
 * natural limestone platform, curved stone windbreak wall with carved inscription plaque,
 * 2-tier dark granite candle ledge, expandable stone wings, flanking stone benches,
 * realistic wax candles seated in stone/ceramic/bronze holders, GLSL layered wind-flicker flames,
 * subtle granite glow decals, and an animated wooden matchstick.
 */

function makeSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  aniso = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, aniso));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Build an extruded circular arc block centered around local -Z (angle 0 -> (0, -r)).
 * Sits flush with bottom at y = yBase and top at y = yBase + height.
 */
function buildArcBlockGeometry(
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
  height: number,
  segments = 28,
  bevel = 0.012,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i += 1) {
    const a = startAngle + ((endAngle - startAngle) * i) / segments;
    const sx = Math.sin(a) * outerR;
    const sy = Math.cos(a) * outerR;
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
  }
  for (let i = segments; i >= 0; i -= 1) {
    const a = startAngle + ((endAngle - startAngle) * i) / segments;
    shape.lineTo(Math.sin(a) * innerR, Math.cos(a) * innerR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, height - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.75,
    bevelSegments: 2,
    curveSegments: segments,
  });
  geo.rotateX(-Math.PI / 2);
  // Shift up so bottom bevel rests cleanly at y = 0
  geo.translate(0, bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Build subtle organic wax texture (tiny air bubbles, vertical striations, warm mottled depth). */
function createWaxBumpTexture(seed = 77): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  const rng = makeSeededRng(seed);
  for (let i = 0; i < 650; i += 1) {
    const x = rng() * 128;
    const y = rng() * 128;
    const r = 0.6 + rng() * 1.8;
    const v = 112 + Math.floor(rng() * 32);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle vertical pour striations
  for (let i = 0; i < 36; i += 1) {
    const x = rng() * 128;
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(155,155,155,0.22)' : 'rgba(98,98,98,0.22)';
    ctx.lineWidth = 0.8 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rng() - 0.5) * 4, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface CandleFlameUniforms {
  uTime: { value: number };
  uIntensity: { value: number };
  uSeed: { value: number };
  uWind: { value: number };
  [uniform: string]: THREE.IUniform<unknown>;
}

const FLAME_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uSeed;
  uniform float uWind;

  varying vec2 vUv;
  varying float vHeight;
  varying float vFlicker;

  void main() {
    vUv = uv;
    // Normalized height 0 (wick base) -> 1 (flame tip)
    float h = clamp(position.y / 0.088, 0.0, 1.0);
    vHeight = h;

    // Non-periodic layered flicker using irrational frequencies
    float t = uTime * 3.8 + uSeed * 17.3;
    float gust = sin(t * 0.71) * 0.45 + sin(t * 1.63 + 1.1) * 0.32 + sin(t * 3.17 + 2.4) * 0.18;
    float shiver = sin(t * 6.41 + uSeed * 5.0) * 0.08;
    vFlicker = clamp(0.86 + gust * 0.12 + shiver * 0.12, 0.65, 1.25);

    vec3 pos = position;
    // Scale flame smoothly during ignition ramp (uIntensity: 0 -> 1)
    float scaleH = mix(0.05, 1.0, clamp(uIntensity, 0.0, 1.0)) * (0.94 + gust * 0.08);
    float scaleW = mix(0.15, 1.0, smoothstep(0.0, 0.85, clamp(uIntensity, 0.0, 1.0))) * (0.96 + shiver * 0.08);
    pos.xz *= scaleW;
    pos.y *= scaleH;

    // Gentle wind sway concentrated toward the tip of the flame
    float bend = pow(h, 1.75) * (0.0085 + uWind * 0.011);
    pos.x += (gust * 0.85 + shiver) * bend;
    pos.z += (sin(t * 0.93 + 2.7) * 0.55 + shiver * 0.6) * bend;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FLAME_FRAGMENT = /* glsl */ `
  uniform float uIntensity;
  uniform float uTime;
  uniform float uSeed;

  varying vec2 vUv;
  varying float vHeight;
  varying float vFlicker;

  void main() {
    float intensity = clamp(uIntensity, 0.0, 1.0);
    if (intensity <= 0.01) discard;

    // Layered flame anatomy: dark blue-violet base -> bright yellow-white core -> warm yellow body -> soft orange outer tip
    vec3 baseBlue = vec3(0.18, 0.28, 0.72);
    vec3 innerCore = vec3(1.0, 0.97, 0.82);
    vec3 midYellow = vec3(1.0, 0.78, 0.28);
    vec3 outerOrange = vec3(0.95, 0.42, 0.09);

    vec3 col = mix(baseBlue, innerCore, smoothstep(0.02, 0.22, vHeight));
    col = mix(col, midYellow, smoothstep(0.28, 0.62, vHeight));
    col = mix(col, outerOrange, smoothstep(0.68, 0.98, vHeight));

    // Slightly warmer pulse near tip
    float tipFade = 1.0 - smoothstep(0.84, 1.0, vHeight);
    float rootFade = smoothstep(0.0, 0.08, vHeight);
    float alpha = rootFade * tipFade * intensity * 0.92;

    col *= (1.15 + 0.22 * vFlicker);
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Build a volumetric teardrop flame mesh driven by our custom GLSL shader. */
export function buildCandleFlame(seed = 1): {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  uniforms: CandleFlameUniforms;
  haloMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = 'candle-flame';

  const pts: THREE.Vector2[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const y = t * 0.088;
    // Pinched teardrop profile: narrow at wick base, widest around 28%, fine point at tip
    const r = Math.max(0.0008, Math.sin(Math.pow(t, 0.56) * Math.PI) * 0.0155 * (1 - t * 0.22));
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 14);
  const uniforms: CandleFlameUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1 },
    uSeed: { value: (seed % 997) * 0.13 },
    uWind: { value: 0.45 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FLAME_VERTEX,
    fragmentShader: FLAME_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });

  const body = new THREE.Mesh(geo, material);
  group.add(body);

  // Subtle bright inner core teardrop (slightly smaller, additive warmth)
  const coreGeo = new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(p.x * 0.52, p.y * 0.62 + 0.004)),
    10,
  );
  const coreMat = new THREE.MeshBasicMaterial({
    color: '#FFF9DE',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.userData.isFlameCore = true;
  group.add(core);

  // Very soft airy warm halo disc (never neon, understated daylight radiance)
  const haloTex = makeCanvasTex(
    64,
    64,
    (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      grad.addColorStop(0.0, 'rgba(255, 226, 152, 0.42)');
      grad.addColorStop(0.35, 'rgba(248, 174, 82, 0.16)');
      grad.addColorStop(0.75, 'rgba(232, 130, 48, 0.04)');
      grad.addColorStop(1.0, 'rgba(232, 130, 48, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    1,
  );
  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), haloMat);
  haloMesh.position.y = 0.042;
  haloMesh.userData.isFlameHalo = true;
  group.add(haloMesh);

  return { group, material, uniforms, haloMesh };
}

/** Build a soft radial additive warm glow decal seated on the dark granite ledge beneath a lit holder. */
export function buildCandleGlowDecal(sharedTex?: THREE.CanvasTexture): THREE.Mesh {
  const tex =
    sharedTex ||
    makeCanvasTex(
      64,
      64,
      (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0.0, 'rgba(255, 198, 108, 0.34)');
        g.addColorStop(0.42, 'rgba(244, 158, 72, 0.14)');
        g.addColorStop(1.0, 'rgba(244, 158, 72, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      1,
    );
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.28, 18), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.005;
  return disc;
}

/** Shared glow decal texture so all 24+ candles reuse one GPU texture. */
export function createSharedGlowTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    64,
    64,
    (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0.0, 'rgba(255, 200, 112, 0.38)');
      g.addColorStop(0.42, 'rgba(242, 158, 74, 0.15)');
      g.addColorStop(1.0, 'rgba(242, 158, 74, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    1,
  );
}

/**
 * Physical candle holder base seated flush at y = 0:
 * 'stone' saucer, 'ceramic' turned dish, or aged 'bronze' plate.
 */
export function buildCandleHolder(
  style: HolderStyle,
  textures?: Pick<GardenTextureSet, 'stoneMap' | 'stoneBump'>,
): THREE.Group {
  const g = new THREE.Group();
  g.name = `candle-holder-${style}`;

  if (style === 'stone') {
    const mat = new THREE.MeshStandardMaterial({
      color: '#7E7970',
      map: textures?.stoneMap,
      bumpMap: textures?.stoneBump,
      bumpScale: 0.015,
      roughness: 0.9,
      metalness: 0,
      envMapIntensity: 0.16,
    });
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.056, 0.0),
      new THREE.Vector2(0.068, 0.018),
      new THREE.Vector2(0.072, 0.044),
      new THREE.Vector2(0.062, 0.046),
      new THREE.Vector2(0.052, 0.032),
      new THREE.Vector2(0.0, 0.032),
    ];
    const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), mat);
    dish.castShadow = true;
    dish.receiveShadow = true;
    g.add(dish);
  } else if (style === 'ceramic') {
    const mat = new THREE.MeshStandardMaterial({
      color: '#C7BDB0',
      roughness: 0.42,
      metalness: 0.04,
      envMapIntensity: 0.28,
    });
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.048, 0.0),
      new THREE.Vector2(0.058, 0.022),
      new THREE.Vector2(0.066, 0.05),
      new THREE.Vector2(0.059, 0.054),
      new THREE.Vector2(0.048, 0.036),
      new THREE.Vector2(0.0, 0.036),
    ];
    const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 22), mat);
    cup.castShadow = true;
    cup.receiveShadow = true;
    g.add(cup);
    // Subtle dark matte glaze band around lower rim
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.057, 0.004, 6, 20),
      new THREE.MeshStandardMaterial({ color: '#6E6254', roughness: 0.65, metalness: 0 }),
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.022;
    g.add(band);
  } else {
    const mat = new THREE.MeshStandardMaterial({
      color: '#5C4D3A',
      roughness: 0.36,
      metalness: 0.78,
      envMapIntensity: 0.38,
    });
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.042, 0.0),
      new THREE.Vector2(0.048, 0.012),
      new THREE.Vector2(0.064, 0.028),
      new THREE.Vector2(0.072, 0.038),
      new THREE.Vector2(0.065, 0.041),
      new THREE.Vector2(0.046, 0.028),
      new THREE.Vector2(0.0, 0.028),
    ];
    const plate = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), mat);
    plate.castShadow = true;
    plate.receiveShadow = true;
    g.add(plate);
  }

  return g;
}

export interface CandleSpecimenOptions {
  variety: CandleVarietyConfig;
  holderStyle: HolderStyle;
  heightScale?: number;
  seed?: number;
  lit?: boolean;
  includeHolder?: boolean;
  includeFlame?: boolean;
  textures?: Pick<GardenTextureSet, 'stoneMap' | 'stoneBump'>;
  sharedWaxBump?: THREE.CanvasTexture;
}

export interface CandleSpecimenResult {
  group: THREE.Group;
  wickTipLocalY: number;
  waxMaterial: THREE.MeshPhysicalMaterial;
  flame?: ReturnType<typeof buildCandleFlame>;
  emberMesh: THREE.Mesh;
}

/**
 * Build a physically detailed 3D wax candle (rounded melted crown, recessed wick well,
 * organic subtle surface waviness, dark curved fibre wick, optional charred ember & GLSL flame).
 */
export function buildCandleSpecimen(opts: CandleSpecimenOptions): CandleSpecimenResult {
  const {
    variety,
    holderStyle,
    heightScale = 1,
    seed = 101,
    lit = false,
    includeHolder = true,
    includeFlame = lit,
    textures,
    sharedWaxBump,
  } = opts;

  const group = new THREE.Group();
  group.name = `candle-specimen-${variety.id}`;
  const rng = makeSeededRng(seed);

  const holderDishTop =
    holderStyle === 'stone' ? 0.032 : holderStyle === 'ceramic' ? 0.036 : 0.028;

  if (includeHolder) {
    const holder = buildCandleHolder(holderStyle, textures);
    group.add(holder);
  }

  const waxHeight = (variety.heightCm / 100) * heightScale;
  const waxRadius = (variety.diameterCm / 200) * (0.97 + rng() * 0.06);
  const baseOffsetY = includeHolder ? holderDishTop : 0;

  // Slightly concave top rim + rounded lip + small central wick hollow
  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(waxRadius * 0.98, 0.0),
    new THREE.Vector2(waxRadius, 0.008),
    new THREE.Vector2(waxRadius * (0.99 + (rng() - 0.5) * 0.02), waxHeight * 0.36),
    new THREE.Vector2(waxRadius * (0.995 + (rng() - 0.5) * 0.02), waxHeight * 0.72),
    new THREE.Vector2(waxRadius * 0.99, waxHeight * 0.93),
    new THREE.Vector2(waxRadius * 0.91, waxHeight * 0.988),
    new THREE.Vector2(waxRadius * 0.72, waxHeight * 1.0),
    new THREE.Vector2(waxRadius * 0.42, waxHeight * (lit ? 0.945 : 0.975)),
    new THREE.Vector2(waxRadius * 0.14, waxHeight * (lit ? 0.925 : 0.962)),
    new THREE.Vector2(0.0, waxHeight * (lit ? 0.922 : 0.96)),
  ];
  const waxGeo = new THREE.LatheGeometry(lathePts, 24);

  // Subtle organic irregularity around the crown lip (gentle natural pour/drip asymmetry)
  const posAttr = waxGeo.attributes.position as THREE.BufferAttribute;
  const phase = rng() * Math.PI * 2;
  for (let i = 0; i < posAttr.count; i += 1) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    const dist = Math.hypot(px, pz);
    if (dist > 0.003) {
      const ang = Math.atan2(pz, px);
      const topWeight = Math.max(0, (py / waxHeight - 0.72) / 0.28);
      const lipRipple = Math.sin(ang * 2 + phase) * 0.0045 + Math.cos(ang * 3 - phase * 0.6) * 0.0028;
      posAttr.setY(i, py + lipRipple * topWeight);
    }
  }
  waxGeo.computeVertexNormals();

  const waxBump = sharedWaxBump || createWaxBumpTexture(seed);
  const waxMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(variety.waxHex),
    bumpMap: waxBump,
    bumpScale: 0.0025,
    roughness: 0.62,
    metalness: 0,
    sheen: 0.18,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(variety.waxSubsurfaceHex),
    envMapIntensity: 0.22,
    emissive: new THREE.Color(variety.waxSubsurfaceHex),
    emissiveIntensity: lit ? 0.12 : 0.0,
  });

  const waxMesh = new THREE.Mesh(waxGeo, waxMaterial);
  waxMesh.position.y = baseOffsetY;
  waxMesh.castShadow = true;
  waxMesh.receiveShadow = true;
  group.add(waxMesh);

  // Subtle darkened soot/melted wax collar inside the wick well when lit
  const wellY = baseOffsetY + waxHeight * (lit ? 0.928 : 0.962);
  if (lit) {
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(waxRadius * 0.44, 16),
      new THREE.MeshStandardMaterial({
        color: '#D9A75A',
        roughness: 0.18,
        metalness: 0.02,
        emissive: '#B87228',
        emissiveIntensity: 0.26,
      }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = wellY + 0.003;
    group.add(pool);
  }

  // Thin curved dark fibre wick emerging cleanly from the center
  const wickHeight = 0.024;
  const bendX = (rng() - 0.5) * 0.005;
  const bendZ = (rng() - 0.5) * 0.005;
  const wickCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, wellY - 0.002, 0),
    new THREE.Vector3(bendX * 0.4, wellY + wickHeight * 0.55, bendZ * 0.4),
    new THREE.Vector3(bendX, wellY + wickHeight, bendZ),
  ]);
  const wickMat = new THREE.MeshStandardMaterial({
    color: lit ? '#1E1815' : '#3C342B',
    roughness: 0.96,
    metalness: 0,
  });
  const wick = new THREE.Mesh(new THREE.TubeGeometry(wickCurve, 6, 0.0021, 5, false), wickMat);
  group.add(wick);

  // Tiny charred ember tip (glows orange during ignition and faintly when lit)
  const emberMat = new THREE.MeshBasicMaterial({
    color: '#FF6B24',
    transparent: true,
    opacity: lit ? 0.72 : 0.0,
  });
  const emberMesh = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), emberMat);
  emberMesh.position.set(bendX, wellY + wickHeight, bendZ);
  group.add(emberMesh);

  let flame: ReturnType<typeof buildCandleFlame> | undefined;
  if (includeFlame) {
    flame = buildCandleFlame(seed);
    flame.group.position.set(bendX, wellY + wickHeight - 0.002, bendZ);
    group.add(flame.group);
  }

  return {
    group,
    wickTipLocalY: wellY + wickHeight,
    waxMaterial,
    flame,
    emberMesh,
  };
}

/** Build a realistic wooden matchstick with phosphorus tip and animated ignition flame. */
export function buildWoodenMatchstick(): {
  group: THREE.Group;
  flame: ReturnType<typeof buildCandleFlame>;
  headMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.name = 'wooden-matchstick';

  // Thin square birchwood shaft (pivot near the middle-back so animating the tip toward wick feels natural)
  const stickGeo = new THREE.BoxGeometry(0.006, 0.006, 0.14);
  const stickMat = new THREE.MeshStandardMaterial({
    color: '#CFAF82',
    roughness: 0.88,
    metalness: 0,
  });
  const stick = new THREE.Mesh(stickGeo, stickMat);
  stick.position.set(0, 0, -0.07);
  group.add(stick);

  // Subtle dark charred zone behind match head
  const char = new THREE.Mesh(
    new THREE.BoxGeometry(0.0062, 0.0062, 0.018),
    new THREE.MeshStandardMaterial({ color: '#2F2620', roughness: 0.96 }),
  );
  char.position.set(0, 0, -0.009);
  group.add(char);

  // Reddish-brown phosphorus match head at origin (0, 0, 0)
  const headMat = new THREE.MeshStandardMaterial({
    color: '#6E2E22',
    roughness: 0.72,
    metalness: 0.05,
    emissive: '#FF5C1E',
    emissiveIntensity: 0.35,
  });
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 10, 8), headMat);
  headMesh.scale.set(0.92, 0.92, 1.35);
  group.add(headMesh);

  // Small lively match flame hovering right above the head
  const flame = buildCandleFlame(404);
  flame.group.scale.setScalar(0.86);
  flame.group.position.set(0, 0.003, 0);
  flame.uniforms.uWind.value = 0.65;
  group.add(flame.group);

  return { group, flame, headMesh };
}

export interface CandleTerraceBuild {
  group: THREE.Group;
  westWingGroup: THREE.Group;
  eastWingGroup: THREE.Group;
  platformMesh: THREE.Mesh;
}

/**
 * Build the sheltered northwest Candle Remembrance Terrace:
 * limestone platform, curved stone windbreak wall, honed dark granite plaque
 * ("A PLACE OF REMEMBRANCE / Light a candle in memory of Apshan."),
 * 2-tier dark granite candle ledge, optional west/east expandable wings,
 * 2 flanking natural stone benches, and low evergreen perimeter shrubs safely away from flames.
 */
export function buildCandleTerrace(
  textures: GardenTextureSet,
  groundY: number,
  maxAniso = 4,
): CandleTerraceBuild {
  const group = new THREE.Group();
  group.name = 'candle-remembrance-terrace';
  group.position.set(CANDLE_TERRACE_LAYOUT.x, groundY, CANDLE_TERRACE_LAYOUT.z);
  group.rotation.y = CANDLE_TERRACE_LAYOUT.rotationY;

  const limestoneMat = new THREE.MeshStandardMaterial({
    color: '#ACA597',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.032,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.16,
  });
  const wallStoneMat = new THREE.MeshStandardMaterial({
    color: '#8E887B',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.048,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.14,
  });
  const darkGraniteMat = new THREE.MeshStandardMaterial({
    color: '#32302D',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.018,
    roughness: 0.56,
    metalness: 0.14,
    envMapIntensity: 0.25,
  });
  const copingStoneMat = new THREE.MeshStandardMaterial({
    color: '#B5AEA0',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.025,
    roughness: 0.86,
    metalness: 0,
    envMapIntensity: 0.18,
  });
  const bronzeTrimMat = new THREE.MeshStandardMaterial({
    color: '#9A835C',
    roughness: 0.4,
    metalness: 0.72,
    envMapIntensity: 0.34,
  });

  // 1. Broad circular natural limestone platform
  const platformMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      CANDLE_TERRACE_LAYOUT.platformRadius,
      CANDLE_TERRACE_LAYOUT.platformRadius + 0.38,
      0.16,
      44,
    ),
    limestoneMat,
  );
  platformMesh.position.y = 0.02;
  platformMesh.receiveShadow = true;
  platformMesh.userData.isCandleTerrace = true;
  group.add(platformMesh);

  // Subtle dark granite inlaid border ring
  const inlayRing = new THREE.Mesh(
    new THREE.RingGeometry(
      CANDLE_TERRACE_LAYOUT.platformRadius - 0.58,
      CANDLE_TERRACE_LAYOUT.platformRadius - 0.42,
      44,
    ),
    darkGraniteMat,
  );
  inlayRing.rotation.x = -Math.PI / 2;
  inlayRing.position.y = 0.104;
  inlayRing.receiveShadow = true;
  group.add(inlayRing);

  // 2. Curved natural stone windbreak wall behind the candle ledge (protects flames from wind)
  const wallGeo = buildArcBlockGeometry(
    CANDLE_TERRACE_LAYOUT.wallRadius - 0.24,
    CANDLE_TERRACE_LAYOUT.wallRadius + 0.24,
    -CANDLE_TERRACE_LAYOUT.wallArcHalfAngle,
    CANDLE_TERRACE_LAYOUT.wallArcHalfAngle,
    CANDLE_TERRACE_LAYOUT.wallHeight,
    30,
    0.018,
  );
  const wall = new THREE.Mesh(wallGeo, wallStoneMat);
  wall.position.y = 0.09;
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);

  // Chamfered coping cap running cleanly atop the curved windbreak wall
  const wallCapGeo = buildArcBlockGeometry(
    CANDLE_TERRACE_LAYOUT.wallRadius - 0.32,
    CANDLE_TERRACE_LAYOUT.wallRadius + 0.32,
    -CANDLE_TERRACE_LAYOUT.wallArcHalfAngle - 0.02,
    CANDLE_TERRACE_LAYOUT.wallArcHalfAngle + 0.02,
    0.12,
    30,
    0.016,
  );
  const wallCap = new THREE.Mesh(wallCapGeo, copingStoneMat);
  wallCap.position.y = 0.09 + CANDLE_TERRACE_LAYOUT.wallHeight - 0.02;
  wallCap.castShadow = true;
  wallCap.receiveShadow = true;
  group.add(wallCap);

  // Subtle low end piers terminating the curved stone wall gracefully
  for (const sign of [-1, 1]) {
    const a = sign * CANDLE_TERRACE_LAYOUT.wallArcHalfAngle;
    const px = Math.sin(a) * CANDLE_TERRACE_LAYOUT.wallRadius;
    const pz = -Math.cos(a) * CANDLE_TERRACE_LAYOUT.wallRadius;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.66, CANDLE_TERRACE_LAYOUT.wallHeight + 0.22, 0.66), wallStoneMat);
    pier.position.set(px, 0.09 + (CANDLE_TERRACE_LAYOUT.wallHeight + 0.22) / 2, pz);
    pier.rotation.y = -a;
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);

    const pCap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.78), copingStoneMat);
    pCap.position.set(px, 0.09 + CANDLE_TERRACE_LAYOUT.wallHeight + 0.26, pz);
    pCap.rotation.y = -a;
    pCap.castShadow = true;
    group.add(pCap);
  }

  // 3. Tasteful physical inscription plaque mounted on the center inner face of the sheltering wall
  const plaqueTex = makeCanvasTex(
    1440,
    420,
    (ctx, w, h) => {
      ctx.fillStyle = '#21201E';
      ctx.fillRect(0, 0, w, h);
      const rng = makeSeededRng(202609);
      for (let i = 0; i < 1500; i += 1) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 0.8 + rng() * 2.2;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,248,236,0.032)' : 'rgba(10,8,6,0.06)';
        ctx.fillRect(x, y, r, r);
      }
      ctx.strokeStyle = 'rgba(212, 190, 148, 0.54)';
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, w - 48, h - 48);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '700 66px Georgia, "Times New Roman", serif';
      ctx.fillStyle = 'rgba(8,7,6,0.86)';
      ctx.fillText(CANDLE_TERRACE_INSCRIPTION.title, w / 2 + 2, h * 0.4 + 2);
      ctx.fillStyle = '#F2E5CD';
      ctx.fillText(CANDLE_TERRACE_INSCRIPTION.title, w / 2, h * 0.4);

      ctx.strokeStyle = 'rgba(212, 190, 148, 0.46)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.34, h * 0.56);
      ctx.lineTo(w * 0.66, h * 0.56);
      ctx.stroke();

      ctx.font = 'italic 38px Georgia, "Times New Roman", serif';
      ctx.fillStyle = '#D9C7A6';
      ctx.fillText(CANDLE_TERRACE_INSCRIPTION.subtitle, w / 2, h * 0.72);
    },
    maxAniso,
  );

  const plaqueW = 1.92;
  const plaqueH = 0.56;
  const plaqueZ = -(CANDLE_TERRACE_LAYOUT.wallRadius - 0.28);
  const plaqueY = 1.18;

  const plaqueSlab = new THREE.Mesh(new THREE.BoxGeometry(plaqueW + 0.1, plaqueH + 0.08, 0.08), darkGraniteMat);
  plaqueSlab.position.set(0, plaqueY, plaqueZ);
  plaqueSlab.castShadow = true;
  group.add(plaqueSlab);

  for (const sy of [-1, 1]) {
    const hTrim = new THREE.Mesh(new THREE.BoxGeometry(plaqueW + 0.13, 0.025, 0.1), bronzeTrimMat);
    hTrim.position.set(0, plaqueY + sy * (plaqueH / 2 + 0.04), plaqueZ);
    group.add(hTrim);
  }

  const plaqueFace = new THREE.Mesh(
    new THREE.PlaneGeometry(plaqueW, plaqueH),
    new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.2 }),
  );
  plaqueFace.position.set(0, plaqueY, plaqueZ + 0.044);
  group.add(plaqueFace);

  // 4. Primary Curved 2-Tier Dark Granite Candle Ledge (matches candleCatalog.ts radii & heights exactly!)
  const lowerBodyGeo = buildArcBlockGeometry(2.80, 3.36, -1.03, 1.03, CANDLE_TERRACE_LAYOUT.lowerTierHeight - 0.06, 28, 0.012);
  const lowerBody = new THREE.Mesh(lowerBodyGeo, wallStoneMat);
  lowerBody.position.y = 0;
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  lowerBody.userData.isCandleTerrace = true;
  group.add(lowerBody);

  const lowerTopGeo = buildArcBlockGeometry(2.77, 3.39, -1.045, 1.045, 0.065, 28, 0.01);
  const lowerTop = new THREE.Mesh(lowerTopGeo, darkGraniteMat);
  lowerTop.position.y = CANDLE_TERRACE_LAYOUT.lowerTierHeight - 0.065;
  lowerTop.castShadow = true;
  lowerTop.receiveShadow = true;
  lowerTop.userData.isCandleTerrace = true;
  group.add(lowerTop);

  const upperBodyGeo = buildArcBlockGeometry(3.46, 4.06, -1.05, 1.05, CANDLE_TERRACE_LAYOUT.upperTierHeight - 0.065, 30, 0.012);
  const upperBody = new THREE.Mesh(upperBodyGeo, wallStoneMat);
  upperBody.position.y = 0;
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  upperBody.userData.isCandleTerrace = true;
  group.add(upperBody);

  const upperTopGeo = buildArcBlockGeometry(3.43, 4.09, -1.065, 1.065, 0.07, 30, 0.01);
  const upperTop = new THREE.Mesh(upperTopGeo, darkGraniteMat);
  upperTop.position.y = CANDLE_TERRACE_LAYOUT.upperTierHeight - 0.07;
  upperTop.castShadow = true;
  upperTop.receiveShadow = true;
  upperTop.userData.isCandleTerrace = true;
  group.add(upperTop);

  // 5. Expandable Stone Extension Wings (auto-shown when occupiedCount >= 20 / 32)
  const makeWing = (startA: number, endA: number, name: string): THREE.Group => {
    const wg = new THREE.Group();
    wg.name = name;
    wg.visible = false;
    const wb = new THREE.Mesh(
      buildArcBlockGeometry(3.12, 3.74, startA, endA, CANDLE_TERRACE_LAYOUT.wingHeight - 0.06, 16, 0.012),
      wallStoneMat,
    );
    wb.castShadow = true;
    wb.receiveShadow = true;
    wb.userData.isCandleTerrace = true;
    wg.add(wb);

    const wt = new THREE.Mesh(
      buildArcBlockGeometry(3.09, 3.77, startA - 0.015, endA + 0.015, 0.065, 16, 0.01),
      darkGraniteMat,
    );
    wt.position.y = CANDLE_TERRACE_LAYOUT.wingHeight - 0.065;
    wt.castShadow = true;
    wt.receiveShadow = true;
    wt.userData.isCandleTerrace = true;
    wg.add(wt);
    return wg;
  };

  const westWingGroup = makeWing(-1.84, -1.11, 'candle-wing-west');
  const eastWingGroup = makeWing(1.11, 1.84, 'candle-wing-east');
  group.add(westWingGroup, eastWingGroup);

  // 6. Two Flanking Natural Stone Benches (matches CANDLE_TERRACE_BENCHES colliders exactly!)
  const benchConfigs = [
    { x: -4.65, z: 3.35, rot: 0.96 },
    { x: 4.65, z: 3.35, rot: -0.96 },
  ];
  for (const bc of benchConfigs) {
    const bg = new THREE.Group();
    bg.position.set(bc.x, 0.1, bc.z);
    bg.rotation.y = bc.rot;

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.56), copingStoneMat);
    seat.position.y = 0.44;
    seat.castShadow = true;
    seat.receiveShadow = true;
    bg.add(seat);

    for (const sx of [-0.62, 0.62]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.44), wallStoneMat);
      leg.position.set(sx, 0.21, 0);
      leg.castShadow = true;
      leg.receiveShadow = true;
      bg.add(leg);
    }
    group.add(bg);
  }

  // 7. Restrained low evergreen ornamental perimeter shrubs safely behind the windbreak wall (away from flames)
  const shrubMatA = new THREE.MeshStandardMaterial({ color: '#395234', roughness: 0.88, envMapIntensity: 0.1 });
  const shrubMatB = new THREE.MeshStandardMaterial({ color: '#476140', roughness: 0.86, envMapIntensity: 0.1 });
  const shrubGeo = new THREE.IcosahedronGeometry(0.42, 1);
  const shrubRng = makeSeededRng(202612);
  for (let i = 0; i < 16; i += 1) {
    const a = -1.32 + (i / 15) * 2.64;
    const rad = 5.65 + shrubRng() * 0.95;
    const sx = Math.sin(a) * rad;
    const sz = -Math.cos(a) * rad;
    const tuft = new THREE.Mesh(shrubGeo, i % 2 === 0 ? shrubMatA : shrubMatB);
    const sc = 0.72 + shrubRng() * 0.55;
    tuft.scale.set(sc * 1.18, sc * 0.62, sc * 1.05);
    tuft.position.set(sx, 0.18 + sc * 0.16, sz);
    tuft.castShadow = true;
    tuft.receiveShadow = true;
    group.add(tuft);
  }

  return { group, westWingGroup, eastWingGroup, platformMesh };
}
