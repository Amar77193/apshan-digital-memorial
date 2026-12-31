import * as THREE from 'three';

export interface GardenTextureSet {
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  soilMap: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  gravelMap: THREE.CanvasTexture;
  gravelBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  petalBump: THREE.CanvasTexture;
  leafBump: THREE.CanvasTexture;
  dispose: () => void;
}

interface CachedCanvases {
  grassC: HTMLCanvasElement;
  grassBC: HTMLCanvasElement;
  soilC: HTMLCanvasElement;
  soilBC: HTMLCanvasElement;
  gravelC: HTMLCanvasElement;
  gravelBC: HTMLCanvasElement;
  woodC: HTMLCanvasElement;
  woodBC: HTMLCanvasElement;
  stoneC: HTMLCanvasElement;
  stoneBC: HTMLCanvasElement;
  barkC: HTMLCanvasElement;
  barkBC: HTMLCanvasElement;
  petalBC: HTMLCanvasElement;
  leafBC: HTMLCanvasElement;
}

export type GardenTextureTier = 'desktop' | 'mobile';

// Module-level canvas cache keyed by tier so re-entering the park (or React StrictMode remounts)
// avoids regenerating procedural maps while keeping WebGL texture disposal clean.
const cachedCanvasesByTier: Partial<Record<GardenTextureTier, CachedCanvases>> = {};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size: number, scale = 1): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  const px = Math.max(32, Math.round(size * scale));
  c.width = px;
  c.height = px;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Unable to create 2D canvas context');
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  return [c, ctx];
}

function setupRepeatTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

const warmingPromisesByTier: Partial<Record<GardenTextureTier, Promise<CachedCanvases>>> = {};

function buildGrassCanvases(scale: number, rng: () => number): [HTMLCanvasElement, HTMLCanvasElement] {
  // 1. Natural estate garden lawn — batched tonal paths avoid 24,000+ Canvas2D draw calls
  const [grassC, gCtx] = makeCanvas(512, scale);
  const [grassBC, gbCtx] = makeCanvas(256, scale);
  gCtx.fillStyle = '#4F633B';
  gCtx.fillRect(0, 0, 512, 512);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 256, 256);

  // Soft tonal patches so tiling never looks mechanical
  for (let i = 0; i < 64; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 34 + rng() * 88;
    const shade = rng();
    const color =
      shade < 0.36
        ? 'rgba(58, 76, 42, 0.26)'
        : shade < 0.72
          ? 'rgba(98, 114, 62, 0.22)'
          : 'rgba(116, 108, 62, 0.14)';
    const grad = gCtx.createRadialGradient(x, y, 4, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(79, 99, 59, 0)');
    gCtx.fillStyle = grad;
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }

  // Batched grass blades across 10 natural green buckets
  const grassPalette = [
    'rgba(58, 76, 40, 0.56)',
    'rgba(66, 86, 44, 0.54)',
    'rgba(74, 96, 48, 0.52)',
    'rgba(82, 106, 52, 0.52)',
    'rgba(90, 114, 56, 0.50)',
    'rgba(98, 122, 60, 0.48)',
    'rgba(106, 128, 64, 0.46)',
    'rgba(112, 130, 68, 0.44)',
    'rgba(72, 92, 46, 0.56)',
    'rgba(86, 104, 54, 0.52)',
  ];
  const grassBumpPalette = [
    'rgba(105,105,105,0.58)',
    'rgba(138,138,138,0.58)',
    'rgba(172,172,172,0.58)',
    'rgba(204,204,204,0.55)',
  ];
  const grassBuckets: number[][] = grassPalette.map(() => []);
  const grassBumpBuckets: number[][] = grassBumpPalette.map(() => []);

  for (let i = 0; i < 3600; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const len = 3.5 + rng() * 8.5;
    const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.3;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    const bucket = Math.floor(rng() * grassPalette.length);
    grassBuckets[bucket].push(x, y, x + dx, y + dy);
    if ((i & 1) === 0) {
      const bBucket = Math.floor(rng() * grassBumpPalette.length);
      grassBumpBuckets[bBucket].push(x * 0.5, y * 0.5, (x + dx) * 0.5, (y + dy) * 0.5);
    }
  }
  gCtx.lineWidth = 1.25;
  grassBuckets.forEach((pts, idx) => {
    gCtx.strokeStyle = grassPalette[idx];
    gCtx.beginPath();
    for (let i = 0; i < pts.length; i += 4) {
      gCtx.moveTo(pts[i], pts[i + 1]);
      gCtx.lineTo(pts[i + 2], pts[i + 3]);
    }
    gCtx.stroke();
  });
  gbCtx.lineWidth = 1;
  grassBumpBuckets.forEach((pts, idx) => {
    gbCtx.strokeStyle = grassBumpPalette[idx];
    gbCtx.beginPath();
    for (let i = 0; i < pts.length; i += 4) {
      gbCtx.moveTo(pts[i], pts[i + 1]);
      gbCtx.lineTo(pts[i + 2], pts[i + 3]);
    }
    gbCtx.stroke();
  });

  return [grassC, grassBC];
}

function buildSoilCanvases(scale: number, rng: () => number): [HTMLCanvasElement, HTMLCanvasElement] {
  // 2. Dark tilled organic garden soil + fine mulch bark flecks (batched)
  const [soilC, sCtx] = makeCanvas(512, scale);
  const [soilBC, sbCtx] = makeCanvas(256, scale);
  sCtx.fillStyle = '#4A392B';
  sCtx.fillRect(0, 0, 512, 512);
  sbCtx.fillStyle = '#707070';
  sbCtx.fillRect(0, 0, 256, 256);

  sCtx.fillStyle = 'rgba(46, 33, 23, 0.28)';
  sCtx.beginPath();
  for (let i = 0; i < 65; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 14 + rng() * 34;
    sCtx.moveTo(x + r, y);
    sCtx.arc(x, y, r, 0, Math.PI * 2);
  }
  sCtx.fill();

  sCtx.fillStyle = 'rgba(98, 76, 56, 0.24)';
  sCtx.beginPath();
  for (let i = 0; i < 65; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 14 + rng() * 34;
    sCtx.moveTo(x + r, y);
    sCtx.arc(x, y, r, 0, Math.PI * 2);
  }
  sCtx.fill();

  const soilColors = [
    '#3E2F23',
    '#4A382A',
    '#574231',
    '#664E3A',
    'rgba(116, 86, 58, 0.85)',
    'rgba(154, 141, 122, 0.68)',
  ];
  const soilBumpColors = ['#666666', '#929292', '#BEBEBE', '#E0E0E0'];
  const soilBuckets: number[][] = soilColors.map(() => []);
  const soilBumpBuckets: number[][] = soilBumpColors.map(() => []);

  for (let i = 0; i < 2800; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 1.1 + rng() * 3.1;
    const t = rng();
    let bucket: number;
    let bBucket: number;
    if (t < 0.72) {
      bucket = Math.floor(rng() * 4);
      bBucket = Math.floor(rng() * 3);
    } else if (t < 0.92) {
      bucket = 4;
      bBucket = 2;
    } else {
      bucket = 5;
      bBucket = 3;
    }
    soilBuckets[bucket].push(x, y, r);
    soilBumpBuckets[bBucket].push(x * 0.5, y * 0.5, Math.max(0.9, r * 0.48));
  }
  soilBuckets.forEach((pts, idx) => {
    sCtx.fillStyle = soilColors[idx];
    sCtx.beginPath();
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i];
      const y = pts[i + 1];
      const r = pts[i + 2];
      sCtx.moveTo(x + r, y);
      sCtx.arc(x, y, r, 0, Math.PI * 2);
    }
    sCtx.fill();
  });
  soilBumpBuckets.forEach((pts, idx) => {
    sbCtx.fillStyle = soilBumpColors[idx];
    sbCtx.beginPath();
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i];
      const y = pts[i + 1];
      const r = pts[i + 2];
      sbCtx.moveTo(x + r, y);
      sbCtx.arc(x, y, r, 0, Math.PI * 2);
    }
    sbCtx.fill();
  });

  return [soilC, soilBC];
}

function buildGravelCanvases(scale: number, rng: () => number): [HTMLCanvasElement, HTMLCanvasElement] {
  // 3. Warm limestone pea-gravel path (batched)
  const [gravelC, grCtx] = makeCanvas(512, scale);
  const [gravelBC, grbCtx] = makeCanvas(256, scale);
  grCtx.fillStyle = '#B8AF9E';
  grCtx.fillRect(0, 0, 512, 512);
  grbCtx.fillStyle = '#555555';
  grbCtx.fillRect(0, 0, 256, 256);

  const gravelColors = ['#9A917E', '#A89E8B', '#B8AE9A', '#C6BDA9', '#D2C9B6', '#DFD6C4'];
  const gravelBumpColors = ['#8A8A8A', '#B2B2B2', '#D4D4D4', '#EFEFEF'];
  const gravelBuckets: number[][] = gravelColors.map(() => []);
  const gravelBumpBuckets: number[][] = gravelBumpColors.map(() => []);

  for (let i = 0; i < 1650; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const rx = 2.4 + rng() * 5.2;
    const bucket = Math.floor(rng() * gravelColors.length);
    const bBucket = Math.floor(rng() * gravelBumpColors.length);
    gravelBuckets[bucket].push(x, y, rx);
    gravelBumpBuckets[bBucket].push(x * 0.5, y * 0.5, rx * 0.46);
  }
  gravelBuckets.forEach((pts, idx) => {
    grCtx.fillStyle = gravelColors[idx];
    grCtx.beginPath();
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i];
      const y = pts[i + 1];
      const r = pts[i + 2];
      grCtx.moveTo(x + r, y);
      grCtx.arc(x, y, r, 0, Math.PI * 2);
    }
    grCtx.fill();
  });
  gravelBumpBuckets.forEach((pts, idx) => {
    grbCtx.fillStyle = gravelBumpColors[idx];
    grbCtx.beginPath();
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i];
      const y = pts[i + 1];
      const r = pts[i + 2];
      grbCtx.moveTo(x + r, y);
      grbCtx.arc(x, y, r, 0, Math.PI * 2);
    }
    grbCtx.fill();
  });

  return [gravelC, gravelBC];
}

function buildWoodAndStoneCanvases(
  scale: number,
  rng: () => number,
): [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] {
  // 4. Weathered cedar/oak wood grain (bench & timber bed edging)
  const [woodC, wCtx] = makeCanvas(512, scale);
  const [woodBC, wbCtx] = makeCanvas(256, scale);
  wCtx.fillStyle = '#8C7258';
  wCtx.fillRect(0, 0, 512, 512);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 512; y += 4) {
    const wave = Math.sin(y * 0.08) * 14 + Math.cos(y * 0.025) * 9;
    const v = Math.floor(wave + (rng() - 0.5) * 18);
    wCtx.fillStyle = `rgba(${132 + v}, ${106 + Math.floor(v * 0.85)}, ${82 + Math.floor(v * 0.7)}, 0.58)`;
    wCtx.fillRect(0, y, 512, 4);
    const bv = Math.max(40, Math.min(220, 128 + v * 2));
    wbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    wbCtx.fillRect(0, y * 0.5, 256, 2);
  }
  wCtx.strokeStyle = 'rgba(66, 48, 34, 0.22)';
  wCtx.lineWidth = 1.4;
  wCtx.beginPath();
  for (let i = 0; i < 48; i += 1) {
    const y = rng() * 512;
    wCtx.moveTo(0, y);
    for (let x = 64; x <= 512; x += 64) {
      wCtx.lineTo(x, y + Math.sin(x * 0.02 + i) * 3.5);
    }
  }
  wCtx.stroke();

  // 5. Natural garden limestone/fieldstone (batched)
  const [stoneC, stCtx] = makeCanvas(512, scale);
  const [stoneBC, stbCtx] = makeCanvas(256, scale);
  stCtx.fillStyle = '#9D978A';
  stCtx.fillRect(0, 0, 512, 512);
  stbCtx.fillStyle = '#808080';
  stbCtx.fillRect(0, 0, 256, 256);

  const stoneColors = [
    'rgba(126, 122, 114, 0.28)',
    'rgba(144, 140, 130, 0.28)',
    'rgba(162, 157, 146, 0.28)',
    'rgba(182, 176, 165, 0.28)',
  ];
  const stoneBumpColors = [
    'rgba(96,96,96,0.32)',
    'rgba(128,128,128,0.32)',
    'rgba(168,168,168,0.32)',
    'rgba(202,202,202,0.30)',
  ];
  const stoneBuckets: number[][] = stoneColors.map(() => []);
  const stoneBumpBuckets: number[][] = stoneBumpColors.map(() => []);
  for (let i = 0; i < 900; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 2 + rng() * 9.5;
    stoneBuckets[Math.floor(rng() * stoneColors.length)].push(x, y, r);
    stoneBumpBuckets[Math.floor(rng() * stoneBumpColors.length)].push(x * 0.5, y * 0.5, r * 0.5);
  }
  stoneBuckets.forEach((pts, idx) => {
    stCtx.fillStyle = stoneColors[idx];
    stCtx.beginPath();
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i];
      const y = pts[i + 1];
      const r = pts[i + 2];
      stCtx.moveTo(x + r, y);
      stCtx.arc(x, y, r, 0, Math.PI * 2);
    }
    stCtx.fill();
  });
  stoneBumpBuckets.forEach((pts, idx) => {
    stbCtx.fillStyle = stoneBumpColors[idx];
    stbCtx.beginPath();
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i];
      const y = pts[i + 1];
      const r = pts[i + 2];
      stbCtx.moveTo(x + r, y);
      stbCtx.arc(x, y, r, 0, Math.PI * 2);
    }
    stbCtx.fill();
  });

  return [woodC, woodBC, stoneC, stoneBC];
}

function buildBarkAndBotanicalCanvases(
  scale: number,
  rng: () => number,
): [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] {
  // 6. Tree bark
  const [barkC, bCtx] = makeCanvas(256, scale);
  const [barkBC, bbCtx] = makeCanvas(256, scale);
  bCtx.fillStyle = '#6B5C4D';
  bCtx.fillRect(0, 0, 256, 256);
  bbCtx.fillStyle = '#7A7A7A';
  bbCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 4) {
    const ridge = Math.sin(x * 0.22) * 18 + (rng() - 0.5) * 20;
    bCtx.fillStyle = `rgba(${98 + ridge}, ${82 + ridge * 0.8}, ${68 + ridge * 0.7}, 0.75)`;
    bCtx.fillRect(x, 0, 3 + rng() * 3, 256);
    const bv = Math.max(20, Math.min(240, 128 + ridge * 2.4));
    bbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bbCtx.fillRect(x, 0, 3, 256);
  }

  // 7. Delicate petal vein bump map
  const [petalBC, pbCtx] = makeCanvas(128, scale);
  pbCtx.fillStyle = '#808080';
  pbCtx.fillRect(0, 0, 128, 128);
  pbCtx.strokeStyle = 'rgba(195,195,195,0.45)';
  pbCtx.lineWidth = 1.4;
  pbCtx.beginPath();
  for (let i = -8; i <= 8; i += 1) {
    pbCtx.moveTo(64, 124);
    pbCtx.quadraticCurveTo(64 + i * 4.5, 62, 64 + i * 8, 6);
  }
  pbCtx.stroke();

  // 8. Leaf midrib & lateral veins bump map
  const [leafBC, lbCtx] = makeCanvas(128, scale);
  lbCtx.fillStyle = '#7E7E7E';
  lbCtx.fillRect(0, 0, 128, 128);
  lbCtx.strokeStyle = '#C8C8C8';
  lbCtx.lineWidth = 3;
  lbCtx.beginPath();
  lbCtx.moveTo(64, 124);
  lbCtx.lineTo(64, 8);
  lbCtx.stroke();
  lbCtx.lineWidth = 1.4;
  lbCtx.beginPath();
  for (let i = 1; i <= 6; i += 1) {
    const y = 112 - i * 15;
    lbCtx.moveTo(64, y);
    lbCtx.lineTo(64 - 42, y - 16);
    lbCtx.moveTo(64, y);
    lbCtx.lineTo(64 + 42, y - 16);
  }
  lbCtx.stroke();

  return [barkC, barkBC, petalBC, leafBC];
}

function buildCachedCanvases(tier: GardenTextureTier = 'desktop'): CachedCanvases {
  const existing = cachedCanvasesByTier[tier];
  if (existing) return existing;
  const scale = tier === 'mobile' ? 0.5 : 1;
  const rng = mulberry32(20260512);

  const [grassC, grassBC] = buildGrassCanvases(scale, rng);
  const [soilC, soilBC] = buildSoilCanvases(scale, rng);
  const [gravelC, gravelBC] = buildGravelCanvases(scale, rng);
  const [woodC, woodBC, stoneC, stoneBC] = buildWoodAndStoneCanvases(scale, rng);
  const [barkC, barkBC, petalBC, leafBC] = buildBarkAndBotanicalCanvases(scale, rng);

  const built: CachedCanvases = {
    grassC,
    grassBC,
    soilC,
    soilBC,
    gravelC,
    gravelBC,
    woodC,
    woodBC,
    stoneC,
    stoneBC,
    barkC,
    barkBC,
    petalBC,
    leafBC,
  };
  cachedCanvasesByTier[tier] = built;
  return built;
}

const defaultYieldFrame = () =>
  new Promise<void>((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined' || document.hidden) {
      setTimeout(resolve, 0);
      return;
    }
    requestAnimationFrame(() => resolve());
  });

/** Pre-warms procedural offscreen canvases incrementally across animation frames so UI paints never freeze. */
export function warmGardenTextureCanvasesAsync(
  tier: GardenTextureTier = 'desktop',
  yieldFrame: () => Promise<void> = defaultYieldFrame,
): Promise<CachedCanvases> {
  const existing = cachedCanvasesByTier[tier];
  if (existing) return Promise.resolve(existing);
  const inFlight = warmingPromisesByTier[tier];
  if (inFlight) return inFlight;

  const promise = (async () => {
    const scale = tier === 'mobile' ? 0.5 : 1;
    const rng = mulberry32(20260512);

    const [grassC, grassBC] = buildGrassCanvases(scale, rng);
    await yieldFrame();
    if (cachedCanvasesByTier[tier]) return cachedCanvasesByTier[tier]!;

    const [soilC, soilBC] = buildSoilCanvases(scale, rng);
    await yieldFrame();
    if (cachedCanvasesByTier[tier]) return cachedCanvasesByTier[tier]!;

    const [gravelC, gravelBC] = buildGravelCanvases(scale, rng);
    const [woodC, woodBC, stoneC, stoneBC] = buildWoodAndStoneCanvases(scale, rng);
    await yieldFrame();
    if (cachedCanvasesByTier[tier]) return cachedCanvasesByTier[tier]!;

    const [barkC, barkBC, petalBC, leafBC] = buildBarkAndBotanicalCanvases(scale, rng);

    const built: CachedCanvases = {
      grassC,
      grassBC,
      soilC,
      soilBC,
      gravelC,
      gravelBC,
      woodC,
      woodBC,
      stoneC,
      stoneBC,
      barkC,
      barkBC,
      petalBC,
      leafBC,
    };
    cachedCanvasesByTier[tier] = built;
    return built;
  })().finally(() => {
    delete warmingPromisesByTier[tier];
  });

  warmingPromisesByTier[tier] = promise;
  return promise;
}

/** Pre-warms procedural offscreen canvases during idle time without initializing WebGL. */
export function warmGardenTextureCanvases(tier: GardenTextureTier = 'desktop'): void {
  if (typeof document === 'undefined') return;
  buildCachedCanvases(tier);
}

export function createGardenTextures(
  maxAnisotropy = 4,
  tier: GardenTextureTier = 'desktop',
): GardenTextureSet {
  const c = buildCachedCanvases(tier);

  const grassMap = setupRepeatTexture(c.grassC, 9, 7, true, maxAnisotropy);
  const grassBump = setupRepeatTexture(c.grassBC, 9, 7, false, maxAnisotropy);
  const soilMap = setupRepeatTexture(c.soilC, 3, 2, true, maxAnisotropy);
  const soilBump = setupRepeatTexture(c.soilBC, 3, 2, false, maxAnisotropy);
  const gravelMap = setupRepeatTexture(c.gravelC, 8, 2, true, maxAnisotropy);
  const gravelBump = setupRepeatTexture(c.gravelBC, 8, 2, false, maxAnisotropy);
  const woodMap = setupRepeatTexture(c.woodC, 2, 1, true, maxAnisotropy);
  const woodBump = setupRepeatTexture(c.woodBC, 2, 1, false, maxAnisotropy);
  const stoneMap = setupRepeatTexture(c.stoneC, 2, 2, true, maxAnisotropy);
  const stoneBump = setupRepeatTexture(c.stoneBC, 2, 2, false, maxAnisotropy);
  const barkMap = setupRepeatTexture(c.barkC, 2, 3, true, maxAnisotropy);
  const barkBump = setupRepeatTexture(c.barkBC, 2, 3, false, maxAnisotropy);
  const petalBump = setupRepeatTexture(c.petalBC, 1, 1, false, maxAnisotropy);
  const leafBump = setupRepeatTexture(c.leafBC, 1, 1, false, maxAnisotropy);

  return {
    grassMap,
    grassBump,
    soilMap,
    soilBump,
    gravelMap,
    gravelBump,
    woodMap,
    woodBump,
    stoneMap,
    stoneBump,
    barkMap,
    barkBump,
    petalBump,
    leafBump,
    dispose: () => {
      [
        grassMap,
        grassBump,
        soilMap,
        soilBump,
        gravelMap,
        gravelBump,
        woodMap,
        woodBump,
        stoneMap,
        stoneBump,
        barkMap,
        barkBump,
        petalBump,
        leafBump,
      ].forEach((t) => t.dispose());
    },
  };
}
