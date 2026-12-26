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

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Unable to create 2D canvas context');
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

export function createGardenTextures(maxAnisotropy = 4): GardenTextureSet {
  const rng = mulberry32(20260512);

  // 1. Natural estate garden lawn with rich olive-sage, clover, and warm sunlit variation
  const [grassC, gCtx] = makeCanvas(512);
  const [grassBC, gbCtx] = makeCanvas(512);
  gCtx.fillStyle = '#4F633B';
  gCtx.fillRect(0, 0, 512, 512);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 512, 512);

  // Soft tonal patches so tiling never looks mechanical
  for (let i = 0; i < 200; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 18 + rng() * 62;
    const shade = rng();
    const color =
      shade < 0.36
        ? 'rgba(58, 76, 42, 0.28)'
        : shade < 0.72
          ? 'rgba(98, 114, 62, 0.22)'
          : 'rgba(116, 108, 62, 0.14)';
    const grad = gCtx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(79, 99, 59, 0)');
    gCtx.fillStyle = grad;
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  // Fine overlapping grass blades
  for (let i = 0; i < 12000; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const len = 3 + rng() * 8;
    const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.3;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    const lum = 54 + Math.floor(rng() * 56);
    const gBoost = 16 + Math.floor(rng() * 22);
    gCtx.strokeStyle = `rgba(${lum}, ${lum + gBoost}, ${Math.floor(lum * 0.56)}, 0.52)`;
    gCtx.lineWidth = 0.8 + rng() * 1.0;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + dx, y + dy);
    gCtx.stroke();

    const bv = 90 + Math.floor(rng() * 120);
    gbCtx.strokeStyle = `rgba(${bv},${bv},${bv},0.55)`;
    gbCtx.lineWidth = 1;
    gbCtx.beginPath();
    gbCtx.moveTo(x, y);
    gbCtx.lineTo(x + dx, y + dy);
    gbCtx.stroke();
  }

  // 2. Dark tilled organic garden soil + fine mulch bark flecks
  const [soilC, sCtx] = makeCanvas(512);
  const [soilBC, sbCtx] = makeCanvas(512);
  sCtx.fillStyle = '#4A392B';
  sCtx.fillRect(0, 0, 512, 512);
  sbCtx.fillStyle = '#707070';
  sbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 200; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 10 + rng() * 34;
    const dark = rng() > 0.45;
    sCtx.fillStyle = dark ? 'rgba(46, 33, 23, 0.28)' : 'rgba(98, 76, 56, 0.24)';
    sCtx.beginPath();
    sCtx.arc(x, y, r, 0, Math.PI * 2);
    sCtx.fill();
  }
  for (let i = 0; i < 9000; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 0.8 + rng() * 2.9;
    const t = rng();
    if (t < 0.72) {
      const base = 44 + Math.floor(rng() * 48);
      sCtx.fillStyle = `rgb(${base + 18}, ${base + 6}, ${base - 4})`;
      sbCtx.fillStyle = `rgb(${90 + Math.floor(rng() * 120)},${90 + Math.floor(rng() * 120)},${90 + Math.floor(rng() * 120)})`;
    } else if (t < 0.92) {
      // Mulch wood sliver
      sCtx.fillStyle = `rgba(${104 + Math.floor(rng() * 34)}, ${78 + Math.floor(rng() * 22)}, ${52 + Math.floor(rng() * 16)}, 0.82)`;
      sbCtx.fillStyle = 'rgb(205,205,205)';
    } else {
      // Tiny pale mineral grit
      sCtx.fillStyle = 'rgba(154, 141, 122, 0.65)';
      sbCtx.fillStyle = 'rgb(235,235,235)';
    }
    sCtx.beginPath();
    sCtx.ellipse(x, y, r, r * (0.55 + rng() * 0.45), rng() * Math.PI, 0, Math.PI * 2);
    sCtx.fill();

    sbCtx.beginPath();
    sbCtx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    sbCtx.fill();
  }

  // 3. Warm limestone pea-gravel path
  const [gravelC, grCtx] = makeCanvas(512);
  const [gravelBC, grbCtx] = makeCanvas(512);
  grCtx.fillStyle = '#B8AF9E';
  grCtx.fillRect(0, 0, 512, 512);
  grbCtx.fillStyle = '#555555';
  grbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const rx = 2 + rng() * 5.2;
    const ry = rx * (0.58 + rng() * 0.42);
    const v = 148 + Math.floor(rng() * 68);
    const warm = Math.floor(rng() * 16) - 6;
    grCtx.fillStyle = `rgb(${Math.min(230, v + warm)}, ${Math.min(224, v + warm - 6)}, ${Math.min(212, v - 18)})`;
    grCtx.beginPath();
    grCtx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    grCtx.fill();

    const bv = 130 + Math.floor(rng() * 120);
    grbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    grbCtx.beginPath();
    grbCtx.ellipse(x, y, rx * 0.9, ry * 0.9, rng() * Math.PI, 0, Math.PI * 2);
    grbCtx.fill();
  }

  // 4. Weathered cedar/oak wood grain (bench & timber bed edging)
  const [woodC, wCtx] = makeCanvas(512);
  const [woodBC, wbCtx] = makeCanvas(512);
  wCtx.fillStyle = '#8C7258';
  wCtx.fillRect(0, 0, 512, 512);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.08) * 14 + Math.cos(y * 0.025) * 9;
    const v = Math.floor(wave + (rng() - 0.5) * 18);
    wCtx.fillStyle = `rgba(${132 + v}, ${106 + Math.floor(v * 0.85)}, ${82 + Math.floor(v * 0.7)}, 0.55)`;
    wCtx.fillRect(0, y, 512, 2);
    const bv = Math.max(40, Math.min(220, 128 + v * 2));
    wbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    wbCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 65; i += 1) {
    const y = rng() * 512;
    wCtx.strokeStyle = `rgba(66, 48, 34, ${0.14 + rng() * 0.16})`;
    wCtx.lineWidth = 1 + rng() * 1.4;
    wCtx.beginPath();
    wCtx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 64) {
      wCtx.lineTo(x, y + Math.sin(x * 0.02 + i) * 3.5);
    }
    wCtx.stroke();
  }

  // 5. Natural garden limestone/fieldstone
  const [stoneC, stCtx] = makeCanvas(512);
  const [stoneBC, stbCtx] = makeCanvas(512);
  stCtx.fillStyle = '#9D978A';
  stCtx.fillRect(0, 0, 512, 512);
  stbCtx.fillStyle = '#808080';
  stbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i += 1) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 1.5 + rng() * 8;
    const v = 122 + Math.floor(rng() * 62);
    stCtx.fillStyle = `rgba(${v + 4}, ${v}, ${v - 8}, 0.25)`;
    stCtx.beginPath();
    stCtx.arc(x, y, r, 0, Math.PI * 2);
    stCtx.fill();

    const bv = 90 + Math.floor(rng() * 110);
    stbCtx.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    stbCtx.beginPath();
    stbCtx.arc(x, y, r, 0, Math.PI * 2);
    stbCtx.fill();
  }

  // 6. Tree bark
  const [barkC, bCtx] = makeCanvas(256);
  const [barkBC, bbCtx] = makeCanvas(256);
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
  const [petalBC, pbCtx] = makeCanvas(128);
  pbCtx.fillStyle = '#808080';
  pbCtx.fillRect(0, 0, 128, 128);
  for (let i = -8; i <= 8; i += 1) {
    pbCtx.strokeStyle = 'rgba(195,195,195,0.45)';
    pbCtx.lineWidth = 1.4;
    pbCtx.beginPath();
    pbCtx.moveTo(64, 124);
    pbCtx.quadraticCurveTo(64 + i * 4.5, 62, 64 + i * 8, 6);
    pbCtx.stroke();
  }

  // 8. Leaf midrib & lateral veins bump map
  const [leafBC, lbCtx] = makeCanvas(128);
  lbCtx.fillStyle = '#7E7E7E';
  lbCtx.fillRect(0, 0, 128, 128);
  lbCtx.strokeStyle = '#C8C8C8';
  lbCtx.lineWidth = 3;
  lbCtx.beginPath();
  lbCtx.moveTo(64, 124);
  lbCtx.lineTo(64, 8);
  lbCtx.stroke();
  lbCtx.lineWidth = 1.4;
  for (let i = 1; i <= 6; i += 1) {
    const y = 112 - i * 15;
    lbCtx.beginPath();
    lbCtx.moveTo(64, y);
    lbCtx.lineTo(64 - 42, y - 16);
    lbCtx.moveTo(64, y);
    lbCtx.lineTo(64 + 42, y - 16);
    lbCtx.stroke();
  }

  const grassMap = setupRepeatTexture(grassC, 9, 7, true, maxAnisotropy);
  const grassBump = setupRepeatTexture(grassBC, 9, 7, false, maxAnisotropy);
  const soilMap = setupRepeatTexture(soilC, 3, 2, true, maxAnisotropy);
  const soilBump = setupRepeatTexture(soilBC, 3, 2, false, maxAnisotropy);
  const gravelMap = setupRepeatTexture(gravelC, 8, 2, true, maxAnisotropy);
  const gravelBump = setupRepeatTexture(gravelBC, 8, 2, false, maxAnisotropy);
  const woodMap = setupRepeatTexture(woodC, 2, 1, true, maxAnisotropy);
  const woodBump = setupRepeatTexture(woodBC, 2, 1, false, maxAnisotropy);
  const stoneMap = setupRepeatTexture(stoneC, 2, 2, true, maxAnisotropy);
  const stoneBump = setupRepeatTexture(stoneBC, 2, 2, false, maxAnisotropy);
  const barkMap = setupRepeatTexture(barkC, 2, 3, true, maxAnisotropy);
  const barkBump = setupRepeatTexture(barkBC, 2, 3, false, maxAnisotropy);
  const petalBump = setupRepeatTexture(petalBC, 1, 1, false, maxAnisotropy);
  const leafBump = setupRepeatTexture(leafBC, 1, 1, false, maxAnisotropy);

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
