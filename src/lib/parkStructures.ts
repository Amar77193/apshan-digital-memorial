import * as THREE from 'three';
import {
  CANDLE_TERRACE_ANCHOR,
  CENTRAL_MEMORIAL,
  GARDENING_STATION,
  PARK_ENTRANCE_GATE,
  PARK_INFO_BOARD,
  PARK_INSCRIPTIONS,
  PARK_PATHS,
  PARK_ZONES,
  REFLECTION_BASIN,
} from './parkLayout';
import { buildHandTrowel, buildWateringCan } from './gardenBotany';
import type { GardenTextureSet } from './gardenTextures';
import type { GardenBedDef } from './gardenCatalog';

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  aniso = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/** Draw subtle stone grain speckles so carved plaque canvases feel physical, never flat CSS. */
function drawStoneGrain(ctx: CanvasRenderingContext2D, w: number, h: number, baseHex: string, seed = 42): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);
  let s = seed >>> 0;
  const rng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 1800; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 0.8 + rng() * 2.4;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,240,0.035)' : 'rgba(20,18,15,0.06)';
    ctx.fillRect(x, y, r, r);
  }
}

/**
 * Main stone-and-bronze park entrance gate with wide clear walkway (x: -3.1..3.1)
 * and crisp carved inscription on both outer and inner faces.
 */
export function buildEntranceGate(
  textures: GardenTextureSet,
  groundY: number,
  maxAniso = 4,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'park-entrance-gate';
  group.position.set(PARK_ENTRANCE_GATE.x, groundY, PARK_ENTRANCE_GATE.z);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#9A9385',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.04,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.16,
  });
  const capStoneMat = new THREE.MeshStandardMaterial({
    color: '#ACA596',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.028,
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.18,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#39332A',
    roughness: 0.48,
    metalness: 0.72,
    envMapIntensity: 0.32,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: '#6E563F',
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.028,
    roughness: 0.86,
    metalness: 0,
    envMapIntensity: 0.14,
  });

  // Natural flagstone welcome apron spanning through the gate
  const apron = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.08, 7.2), capStoneMat);
  apron.position.set(0, 0.02, 0.6);
  apron.receiveShadow = true;
  group.add(apron);

  const pierX = PARK_ENTRANCE_GATE.passageHalfW + PARK_ENTRANCE_GATE.pierHalfW;
  const pierH = 3.75;

  for (const side of [-1, 1]) {
    const px = side * pierX;
    // Tall main stone pier
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.78, pierH, 1.48), stoneMat);
    pier.position.set(px, pierH * 0.5, 0);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);

    // Base plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.42, 1.72), capStoneMat);
    plinth.position.set(px, 0.21, 0);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    // Capstone
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.26, 1.76), capStoneMat);
    cap.position.set(px, pierH + 0.13, 0);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    // Low coursed fieldstone wing wall extending outward
    const wingLen = PARK_ENTRANCE_GATE.wingEndX - (pierX + 0.88);
    const wingCenterX = side * (pierX + 0.88 + wingLen * 0.5);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wingLen, 1.05, 0.72), stoneMat);
    wing.position.set(wingCenterX, 0.525, 0);
    wing.castShadow = true;
    wing.receiveShadow = true;
    group.add(wing);

    const wingCap = new THREE.Mesh(new THREE.BoxGeometry(wingLen + 0.16, 0.14, 0.88), capStoneMat);
    wingCap.position.set(wingCenterX, 1.12, 0);
    wingCap.castShadow = true;
    wingCap.receiveShadow = true;
    group.add(wingCap);

    // End post finishing wing wall
    const endPost = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.52, 0.95), stoneMat);
    endPost.position.set(side * PARK_ENTRANCE_GATE.wingEndX, 0.76, 0);
    endPost.castShadow = true;
    endPost.receiveShadow = true;
    group.add(endPost);

    const endCap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.18, 1.12), capStoneMat);
    endCap.position.set(side * PARK_ENTRANCE_GATE.wingEndX, 1.61, 0);
    endCap.castShadow = true;
    endCap.receiveShadow = true;
    group.add(endCap);

    // Integrated subtle bronze lantern sconce mounted softly on the front pier face
    const lanternMount = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.22), bronzeMat);
    lanternMount.position.set(px, 2.35, 0.85);
    group.add(lanternMount);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.22, 0.16),
      new THREE.MeshStandardMaterial({ color: '#EAE1CC', roughness: 0.35, metalness: 0.05 }),
    );
    glass.position.set(px, 2.35, 0.92);
    group.add(glass);
  }

  // Overhead natural stone & heavy timber lintel beam spanning the entrance passage
  const lintelW = (pierX + 1.05) * 2;
  const timberBeam = new THREE.Mesh(new THREE.BoxGeometry(lintelW + 0.6, 0.32, 0.95), timberMat);
  timberBeam.position.set(0, pierH + 0.36, 0);
  timberBeam.castShadow = true;
  timberBeam.receiveShadow = true;
  group.add(timberBeam);

  // Main carved dark granite & brushed bronze signboard mounted cleanly across the upper gate span
  const signW = 7.8;
  const signH = 1.48;
  const signTex = makeCanvasTexture(
    2048,
    384,
    (ctx, w, h) => {
      drawStoneGrain(ctx, w, h, '#24221F', 91);
      // Recessed brushed bronze border
      ctx.strokeStyle = 'rgba(206, 184, 142, 0.65)';
      ctx.lineWidth = 7;
      ctx.strokeRect(20, 20, w - 40, h - 40);
      ctx.strokeStyle = 'rgba(206, 184, 142, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(34, 34, w - 68, h - 68);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Subtle engraved shadow beneath primary name for physical chiseled relief
      ctx.font = '700 108px Georgia, "Times New Roman", serif';
      ctx.fillStyle = 'rgba(10, 9, 8, 0.85)';
      ctx.fillText(PARK_INSCRIPTIONS.entranceTitle, w * 0.5 + 2, h * 0.39 + 3);
      ctx.fillStyle = '#F3E7CF';
      ctx.fillText(PARK_INSCRIPTIONS.entranceTitle, w * 0.5, h * 0.39);

      // Hairline divider
      ctx.strokeStyle = 'rgba(206, 184, 142, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.3, h * 0.58);
      ctx.lineTo(w * 0.7, h * 0.58);
      ctx.stroke();

      ctx.fillStyle = '#D2C19E';
      ctx.font = '600 42px Georgia, "Times New Roman", serif';
      ctx.letterSpacing = '10px';
      ctx.fillText(PARK_INSCRIPTIONS.entranceSubtitle, w * 0.5, h * 0.75);
    },
    maxAniso,
  );

  const plaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.28, signH + 0.24, 0.34), capStoneMat);
  plaqueFrame.position.set(0, pierH + 1.18, 0);
  plaqueFrame.castShadow = true;
  plaqueFrame.receiveShadow = true;
  group.add(plaqueFrame);

  const faceMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.66,
    metalness: 0.14,
    envMapIntensity: 0.22,
  });
  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), faceMat);
  frontFace.position.set(0, pierH + 1.18, 0.18);
  group.add(frontFace);

  const backFace = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), faceMat);
  backFace.position.set(0, pierH + 1.18, -0.18);
  backFace.rotation.y = Math.PI;
  group.add(backFace);

  // Subtle low peaked stone capstone coping atop signboard
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.66, 0.18, 0.58), capStoneMat);
  topCap.position.set(0, pierH + 1.18 + signH * 0.5 + 0.19, 0);
  topCap.castShadow = true;
  group.add(topCap);

  // Eye-level carved stone tablet beside the left approach wing wall
  const groundPlaqueTex = makeCanvasTexture(
    1024,
    512,
    (ctx, w, h) => {
      drawStoneGrain(ctx, w, h, '#262420', 303);
      ctx.strokeStyle = 'rgba(208, 188, 148, 0.55)';
      ctx.lineWidth = 6;
      ctx.strokeRect(22, 22, w - 44, h - 44);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '700 58px Georgia, "Times New Roman", serif';
      ctx.fillStyle = 'rgba(10, 9, 8, 0.8)';
      ctx.fillText('APSHAN THAPA MAGAR', w * 0.5 + 2, h * 0.4 + 2);
      ctx.fillStyle = '#F3E7CF';
      ctx.fillText('APSHAN THAPA MAGAR', w * 0.5, h * 0.4);

      ctx.strokeStyle = 'rgba(208, 188, 148, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.28, h * 0.55);
      ctx.lineTo(w * 0.72, h * 0.55);
      ctx.stroke();

      ctx.fillStyle = '#D2C19E';
      ctx.font = '600 30px Georgia, "Times New Roman", serif';
      ctx.letterSpacing = '6px';
      ctx.fillText('MEMORIAL PARK', w * 0.5, h * 0.7);
    },
    maxAniso,
  );
  const lowTablet = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.15, 0.44), stoneMat);
  lowTablet.position.set(-5.9, 0.64, 2.2);
  lowTablet.rotation.y = 0.28;
  lowTablet.castShadow = true;
  lowTablet.receiveShadow = true;
  group.add(lowTablet);

  const lowTabletFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 0.96),
    new THREE.MeshStandardMaterial({ map: groundPlaqueTex, roughness: 0.68, metalness: 0.12 }),
  );
  lowTabletFace.position.set(-5.84, 0.66, 2.43);
  lowTabletFace.rotation.y = 0.28;
  group.add(lowTabletFace);

  return group;
}

/**
 * Modest timber park information board displaying an illustrated map of all connected zones & beds.
 */
export function buildParkInfoBoard(
  textures: GardenTextureSet,
  beds: GardenBedDef[],
  groundY: number,
  maxAniso = 4,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'park-info-board';
  group.position.set(PARK_INFO_BOARD.x, groundY, PARK_INFO_BOARD.z);
  group.rotation.y = PARK_INFO_BOARD.rotationY;

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#6C553E',
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.025,
    roughness: 0.86,
    metalness: 0,
    envMapIntensity: 0.14,
  });

  // Twin weathered oak posts + angled cedar roof cap
  for (const sx of [-0.88, 0.88]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.15, 0.14), woodMat);
    post.position.set(sx, 1.075, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }
  const backing = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.18, 0.12), woodMat);
  backing.position.set(0, 1.48, 0);
  backing.castShadow = true;
  backing.receiveShadow = true;
  group.add(backing);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.1, 0.56), woodMat);
  roof.position.set(0, 2.15, 0.04);
  roof.rotation.x = 0.22;
  roof.castShadow = true;
  group.add(roof);

  const mapTex = makeCanvasTexture(
    1024,
    640,
    (ctx, w, h) => {
      ctx.fillStyle = '#EFE9DD';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6E5B4A';
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 18, w - 36, h - 36);

      // Left column: Title + zone guide
      ctx.fillStyle = '#2A2621';
      ctx.font = '600 28px Georgia, serif';
      ctx.fillText('Apshan Thapa Magar', 44, 68);
      ctx.font = '500 20px Georgia, serif';
      ctx.fillStyle = '#5E5346';
      ctx.fillText('Memorial Park · Guide Map', 44, 98);

      const list = PARK_ZONES.filter((z) => z.id !== 'outer_loop');
      list.forEach((z, idx) => {
        const y = 148 + idx * 58;
        ctx.fillStyle = z.id === 'candles' ? '#9C7343' : '#445648';
        ctx.beginPath();
        ctx.arc(54, y - 6, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#232323';
        ctx.font = '600 17px sans-serif';
        ctx.fillText(z.label, 72, y);
        ctx.fillStyle = '#655E53';
        ctx.font = '12px sans-serif';
        ctx.fillText(z.description.slice(0, 46), 72, y + 18);
      });

      // Right side: crisp schematic map drawn straight from real coordinates!
      const mapX = 430;
      const mapY = 56;
      const mapS = 540;
      ctx.fillStyle = '#DDE5D4';
      ctx.fillRect(mapX, mapY, mapS, mapS);
      ctx.strokeStyle = '#A8A092';
      ctx.lineWidth = 2;
      ctx.strokeRect(mapX, mapY, mapS, mapS);

      const toPx = (wx: number, wz: number) => ({
        x: mapX + ((wx + 66) / 132) * mapS,
        y: mapY + ((wz + 66) / 132) * mapS,
      });

      // Draw all walking paths
      for (const path of PARK_PATHS) {
        ctx.beginPath();
        ctx.strokeStyle = path.material === 'earth' ? '#B99C7C' : '#C8BCA7';
        ctx.lineWidth = path.halfWidth * 5.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        path.points.forEach((p, idx) => {
          const pp = toPx(p.x, p.z);
          if (idx === 0) ctx.moveTo(pp.x, pp.y);
          else ctx.lineTo(pp.x, pp.y);
        });
        if (path.closed) ctx.closePath();
        ctx.stroke();
      }

      // Draw flower beds
      for (const bed of beds) {
        const bp = toPx(bed.centerX, bed.centerZ);
        ctx.fillStyle = '#73553A';
        ctx.beginPath();
        ctx.ellipse(bp.x, bp.y, Math.max(4, bed.radiusX * 3.8), Math.max(3, bed.radiusZ * 3.8), bed.rotation, 0, Math.PI * 2);
        ctx.fill();
      }

      // Reflection basin
      const rp = toPx(REFLECTION_BASIN.x, REFLECTION_BASIN.z);
      ctx.fillStyle = '#7EA0AE';
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 13, 0, Math.PI * 2);
      ctx.fill();

      // Candle Remembrance Terrace marker
      const cp = toPx(CANDLE_TERRACE_ANCHOR.x, CANDLE_TERRACE_ANCHOR.z);
      ctx.fillStyle = '#B8894B';
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5B4630';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Memorial landmark marker
      const mp = toPx(CENTRAL_MEMORIAL.x, CENTRAL_MEMORIAL.z);
      ctx.fillStyle = '#3A3530';
      ctx.fillRect(mp.x - 10, mp.y - 5, 20, 10);

      // Entrance marker ("You are here")
      const ep = toPx(0, 48);
      ctx.fillStyle = '#9E2A35';
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#232323';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Entrance', ep.x - 28, ep.y + 24);
    },
    maxAniso,
  );

  const boardFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.78, 1.04),
    new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.78, metalness: 0, envMapIntensity: 0.14 }),
  );
  boardFace.position.set(0, 1.48, 0.066);
  group.add(boardFace);

  return group;
}

/**
 * Dedicated Central Memorial landmark: a modest curved natural stone & dark granite
 * dedication wall on a stepped flagstone apron. No religious symbols or graves.
 */
export function buildCentralMemorial(
  textures: GardenTextureSet,
  groundY: number,
  maxAniso = 4,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'central-memorial-landmark';
  group.position.set(CENTRAL_MEMORIAL.x, groundY, CENTRAL_MEMORIAL.z);

  const flagstoneMat = new THREE.MeshStandardMaterial({
    color: '#A7A093',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.03,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.16,
  });
  const wallStoneMat = new THREE.MeshStandardMaterial({
    color: '#918B7E',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.045,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.15,
  });
  const graniteMat = new THREE.MeshStandardMaterial({
    color: '#2F2E2B',
    roughness: 0.56,
    metalness: 0.16,
    envMapIntensity: 0.25,
  });

  const bronzeTrimMat = new THREE.MeshStandardMaterial({
    color: '#9C8763',
    roughness: 0.38,
    metalness: 0.76,
    envMapIntensity: 0.36,
  });

  // Circular flagstone memorial terrace (7.2m radius for wide, accessible 360-degree viewing perimeter)
  const terrace = new THREE.Mesh(
    new THREE.CylinderGeometry(CENTRAL_MEMORIAL.terraceRadius, CENTRAL_MEMORIAL.terraceRadius + 0.35, 0.14, 48),
    flagstoneMat,
  );
  terrace.position.y = 0.035;
  terrace.receiveShadow = true;
  group.add(terrace);

  // Subtle inner granite ring border defining the viewing court
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(CENTRAL_MEMORIAL.terraceRadius - 0.65, CENTRAL_MEMORIAL.terraceRadius - 0.5, 48),
    graniteMat,
  );
  innerRing.rotation.x = -Math.PI * 0.5;
  innerRing.position.y = 0.108;
  group.add(innerRing);

  // Stepped low stone plinth directly supporting the dedication wall
  const stepBase = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.22, 2.1), flagstoneMat);
  stepBase.position.set(0, 0.2, CENTRAL_MEMORIAL.wallZOffset);
  stepBase.castShadow = true;
  stepBase.receiveShadow = true;
  group.add(stepBase);

  // Main horizontal stone wall backing + coping
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.85, 0.86), wallStoneMat);
  backWall.position.set(0, 1.22, CENTRAL_MEMORIAL.wallZOffset);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  const wallCap = new THREE.Mesh(new THREE.BoxGeometry(6.66, 0.16, 1.06), flagstoneMat);
  wallCap.position.set(0, 2.22, CENTRAL_MEMORIAL.wallZOffset);
  wallCap.castShadow = true;
  group.add(wallCap);

  // Flank stone piers framing the dedication panel
  for (const sx of [-3.05, 3.05]) {
    const flank = new THREE.Mesh(new THREE.BoxGeometry(0.78, 2.08, 1.06), wallStoneMat);
    flank.position.set(sx, 1.34, CENTRAL_MEMORIAL.wallZOffset + 0.04);
    flank.castShadow = true;
    flank.receiveShadow = true;
    group.add(flank);
    const fCap = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 1.22), flagstoneMat);
    fCap.position.set(sx, 2.46, CENTRAL_MEMORIAL.wallZOffset + 0.04);
    fCap.castShadow = true;
    group.add(fCap);
  }

  // Honed dark granite dedication plaque with bold, high-contrast engraved/raised architectural lettering
  const plaqueTex = makeCanvasTexture(
    2048,
    640,
    (ctx, w, h) => {
      drawStoneGrain(ctx, w, h, '#1F1E1C', 515);
      ctx.strokeStyle = 'rgba(216, 196, 154, 0.56)';
      ctx.lineWidth = 5;
      ctx.strokeRect(28, 28, w - 56, h - 56);
      ctx.strokeStyle = 'rgba(216, 196, 154, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 42, w - 84, h - 84);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Chiseled recessed shadow + crisp warm brushed-bronze/ivory lettering
      ctx.font = '700 134px Georgia, "Times New Roman", serif';
      ctx.fillStyle = 'rgba(8, 7, 6, 0.9)';
      ctx.fillText(PARK_INSCRIPTIONS.memorialTitle, w * 0.5 + 3, h * 0.34 + 4);
      ctx.fillStyle = '#F5E9D3';
      ctx.fillText(PARK_INSCRIPTIONS.memorialTitle, w * 0.5, h * 0.34);

      // Years inscription
      ctx.font = '600 46px Georgia, "Times New Roman", serif';
      ctx.fillStyle = 'rgba(8, 7, 6, 0.85)';
      ctx.fillText(PARK_INSCRIPTIONS.memorialDates, w * 0.5 + 2, h * 0.52 + 2);
      ctx.fillStyle = '#DFCCA6';
      ctx.fillText(PARK_INSCRIPTIONS.memorialDates, w * 0.5, h * 0.52);

      // Hairline divider
      ctx.strokeStyle = 'rgba(216, 196, 154, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.3, h * 0.64);
      ctx.lineTo(w * 0.7, h * 0.64);
      ctx.stroke();

      ctx.fillStyle = '#CFC0A4';
      ctx.font = 'italic 30px Georgia, "Times New Roman", serif';
      ctx.fillText(PARK_INSCRIPTIONS.memorialSubtitle, w * 0.5, h * 0.78);
    },
    maxAniso,
  );

  const plaqueW = 5.05;
  const plaqueH = 1.56;
  const plaqueY = 1.32;

  const plaqueBlock = new THREE.Mesh(new THREE.BoxGeometry(plaqueW + 0.18, plaqueH + 0.16, 0.14), graniteMat);
  plaqueBlock.position.set(0, plaqueY, CENTRAL_MEMORIAL.wallZOffset + 0.44);
  group.add(plaqueBlock);

  // Subtle physical brushed-bronze molding bars framing the granite tablet
  for (const sy of [-1, 1]) {
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(plaqueW + 0.22, 0.045, 0.17), bronzeTrimMat);
    hBar.position.set(0, plaqueY + sy * (plaqueH * 0.5 + 0.075), CENTRAL_MEMORIAL.wallZOffset + 0.45);
    group.add(hBar);
  }
  for (const sx of [-1, 1]) {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, plaqueH + 0.19, 0.17), bronzeTrimMat);
    vBar.position.set(sx * (plaqueW * 0.5 + 0.09), plaqueY, CENTRAL_MEMORIAL.wallZOffset + 0.45);
    group.add(vBar);
  }

  const plaqueFaceMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    roughness: 0.64,
    metalness: 0.14,
    envMapIntensity: 0.22,
  });
  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(plaqueW, plaqueH), plaqueFaceMat);
  plaqueFace.position.set(0, plaqueY, CENTRAL_MEMORIAL.wallZOffset + 0.515);
  group.add(plaqueFace);

  // Finished rear inscription plaque so walking behind the memorial looks equally dignified
  const rearPlaqueTex = makeCanvasTexture(
    1440,
    420,
    (ctx, w, h) => {
      drawStoneGrain(ctx, w, h, '#242220', 612);
      ctx.strokeStyle = 'rgba(206, 188, 150, 0.42)';
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, w - 48, h - 48);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 84px Georgia, "Times New Roman", serif';
      ctx.fillStyle = '#EFE3CB';
      ctx.fillText(PARK_INSCRIPTIONS.memorialTitle, w * 0.5, h * 0.4);

      ctx.font = '600 36px Georgia, "Times New Roman", serif';
      ctx.fillStyle = '#D8C6A2';
      ctx.fillText(PARK_INSCRIPTIONS.memorialDates, w * 0.5, h * 0.65);
    },
    maxAniso,
  );
  const rearPlaqueBlock = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 0.08), graniteMat);
  rearPlaqueBlock.position.set(0, 1.28, CENTRAL_MEMORIAL.wallZOffset - 0.43);
  group.add(rearPlaqueBlock);

  const rearPlaqueFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.92),
    new THREE.MeshStandardMaterial({ map: rearPlaqueTex, roughness: 0.68, metalness: 0.14 }),
  );
  rearPlaqueFace.position.set(0, 1.28, CENTRAL_MEMORIAL.wallZOffset - 0.475);
  rearPlaqueFace.rotation.y = Math.PI;
  group.add(rearPlaqueFace);

  // Low granite flower ledge at the foot of the plaque
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.18, 0.48), flagstoneMat);
  ledge.position.set(0, 0.39, CENTRAL_MEMORIAL.wallZOffset + 0.6);
  ledge.receiveShadow = true;
  group.add(ledge);

  return group;
}

/**
 * Modest gardening station near the Community Flower Garden:
 * weathered cedar potting table, terracotta seedling pots, trowel, watering can,
 * stone garden water basin with bronze tap, and small planting note sign.
 */
export function buildGardeningStation(
  textures: GardenTextureSet,
  groundY: number,
  maxAniso = 4,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'gardening-station';
  group.position.set(GARDENING_STATION.x, groundY, GARDENING_STATION.z);
  group.rotation.y = GARDENING_STATION.rotationY;

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#80664B',
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.02,
    roughness: 0.86,
    metalness: 0,
    envMapIntensity: 0.14,
  });
  const potMat = new THREE.MeshStandardMaterial({
    color: '#A56447',
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.12,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    color: '#34261B',
    roughness: 0.98,
    envMapIntensity: 0.08,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#3D5E32',
    roughness: 0.82,
    envMapIntensity: 0.1,
    side: THREE.DoubleSide,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#8E887B',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.03,
    roughness: 0.92,
    envMapIntensity: 0.15,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#8C7444',
    roughness: 0.42,
    metalness: 0.78,
  });

  // Gravel pad grounding the station
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.05, 1.9),
    new THREE.MeshStandardMaterial({ color: '#9E9381', map: textures.gravelMap, roughness: 0.96, envMapIntensity: 0.12 }),
  );
  pad.position.y = 0.02;
  pad.receiveShadow = true;
  group.add(pad);

  // Potting table frame
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.07, 0.86), woodMat);
  tableTop.position.set(-0.45, 0.82, 0);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  group.add(tableTop);

  const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.74), woodMat);
  lowerShelf.position.set(-0.45, 0.28, 0);
  lowerShelf.receiveShadow = true;
  group.add(lowerShelf);

  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.56, 0.05), woodMat);
  backBoard.position.set(-0.45, 1.12, -0.4);
  backBoard.castShadow = true;
  group.add(backBoard);

  for (const lx of [-1.28, 0.38]) {
    for (const lz of [-0.36, 0.36]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.08), woodMat);
      leg.position.set(lx, 0.41, lz);
      leg.castShadow = true;
      group.add(leg);
    }
  }

  // Small terracotta pots with green seedlings on the table
  const potPositions = [
    { x: -1.1, z: -0.1, s: 1.0 },
    { x: -0.84, z: 0.12, s: 0.86 },
    { x: -0.58, z: -0.14, s: 1.1 },
    { x: -0.25, z: 0.18, s: 0.78 },
    { x: 0.05, z: -0.12, s: 0.94 },
  ];
  for (const pp of potPositions) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * pp.s, 0.072 * pp.s, 0.16 * pp.s, 10), potMat);
    pot.position.set(pp.x, 0.855 + 0.08 * pp.s, pp.z);
    pot.castShadow = true;
    group.add(pot);
    const soil = new THREE.Mesh(new THREE.CircleGeometry(0.086 * pp.s, 10), soilMat);
    soil.rotation.x = -Math.PI * 0.5;
    soil.position.set(pp.x, 0.855 + 0.155 * pp.s, pp.z);
    group.add(soil);
    // Two tiny seedling leaves
    for (const side of [-1, 1]) {
      const sprout = new THREE.Mesh(new THREE.CircleGeometry(0.036 * pp.s, 6), leafMat);
      sprout.position.set(pp.x + side * 0.025 * pp.s, 0.855 + 0.2 * pp.s, pp.z);
      sprout.rotation.set(side * 0.5, 0, side * -0.45);
      group.add(sprout);
    }
  }

  // Gardening trowel resting on table + galvanized watering can on shelf
  const trowel = buildHandTrowel();
  trowel.position.set(-0.08, 0.87, 0.24);
  trowel.rotation.set(Math.PI * 0.5, 0.4, 0.35);
  trowel.scale.setScalar(0.95);
  group.add(trowel);

  const can = buildWateringCan();
  can.position.set(-0.85, 0.31, 0.05);
  can.rotation.y = 0.6;
  can.scale.setScalar(1.05);
  group.add(can);

  // Small natural stone water spigot & basin beside the table
  const basinBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.38, 12), stoneMat);
  basinBase.position.set(1.12, 0.19, 0.02);
  basinBase.castShadow = true;
  basinBase.receiveShadow = true;
  group.add(basinBase);

  const waterDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 14),
    new THREE.MeshStandardMaterial({ color: '#6E8992', roughness: 0.18, metalness: 0.12 }),
  );
  waterDisc.rotation.x = -Math.PI * 0.5;
  waterDisc.position.set(1.12, 0.39, 0.02);
  group.add(waterDisc);

  const postSpigot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, 0.18), stoneMat);
  postSpigot.position.set(1.12, 0.46, -0.35);
  postSpigot.castShadow = true;
  group.add(postSpigot);

  const tap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.2), brassMat);
  tap.position.set(1.12, 0.72, -0.2);
  group.add(tap);

  // Modest wooden instruction sign mounted on table backboard
  const signTex = makeCanvasTexture(
    512,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = '#EFE9DC';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6C5947';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.fillStyle = '#2A2621';
      ctx.textAlign = 'center';
      ctx.font = '600 28px Georgia, serif';
      ctx.fillText(PARK_INSCRIPTIONS.stationTitle, w * 0.5, 68);
      ctx.fillStyle = '#595045';
      ctx.font = '18px sans-serif';
      ctx.fillText('Select an open patch of soil', w * 0.5, 118);
      ctx.fillText('to plant a remembrance flower.', w * 0.5, 146);
    },
    maxAniso,
  );
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.44),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8, envMapIntensity: 0.1 }),
  );
  plaque.position.set(-0.45, 1.14, -0.37);
  group.add(plaque);

  return group;
}

/**
 * Calm natural stone reflection basin in the Northern Quiet Garden Corner.
 */
export function buildReflectionBasin(textures: GardenTextureSet, groundY: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'reflection-basin';
  group.position.set(REFLECTION_BASIN.x, groundY, REFLECTION_BASIN.z);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#9A9386',
    map: textures.stoneMap,
    bumpMap: textures.stoneBump,
    bumpScale: 0.032,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0.16,
  });

  // Circular flagstone apron surrounding the pool
  const apron = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 5.4, 0.07, 36),
    new THREE.MeshStandardMaterial({
      color: '#ACA596',
      map: textures.stoneMap,
      roughness: 0.92,
      envMapIntensity: 0.14,
    }),
  );
  apron.position.y = 0.025;
  apron.receiveShadow = true;
  group.add(apron);

  // Low granite coping rim
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(
      (REFLECTION_BASIN.outerRadius + REFLECTION_BASIN.innerRadius) * 0.5,
      0.32,
      10,
      40,
    ),
    stoneMat,
  );
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.24;
  rim.scale.z = 0.72;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  // Dark pebble bed under water surface
  const poolBed = new THREE.Mesh(
    new THREE.CircleGeometry(REFLECTION_BASIN.innerRadius + 0.05, 32),
    new THREE.MeshStandardMaterial({ color: '#394142', roughness: 0.96 }),
  );
  poolBed.rotation.x = -Math.PI * 0.5;
  poolBed.position.y = 0.08;
  group.add(poolBed);

  // Serene reflective water disc
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(REFLECTION_BASIN.innerRadius + 0.05, 36),
    new THREE.MeshStandardMaterial({
      color: '#73919A',
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.84,
      envMapIntensity: 0.85,
    }),
  );
  water.rotation.x = -Math.PI * 0.5;
  water.position.y = 0.23;
  water.receiveShadow = true;
  group.add(water);

  return group;
}

/** Understated architectural pathway bollard light (unlit daytime bronze & frosted glass). */
export function buildPathBollard(): THREE.Group {
  const g = new THREE.Group();
  const bronze = new THREE.MeshStandardMaterial({ color: '#3A342C', roughness: 0.5, metalness: 0.65 });
  const glass = new THREE.MeshStandardMaterial({ color: '#EDE4D1', roughness: 0.38, metalness: 0.05 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.082, 0.68, 8), bronze);
  post.position.y = 0.34;
  post.castShadow = true;
  g.add(post);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.16, 8), glass);
  lamp.position.y = 0.72;
  g.add(lamp);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.09, 0.05, 8), bronze);
  cap.position.y = 0.82;
  g.add(cap);
  return g;
}

/** Calm understated visitor silhouette used only in 3rd-person walking mode. */
export function buildVisitorAvatar(): THREE.Group {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: '#4B524A', roughness: 0.86, metalness: 0, envMapIntensity: 0.12 });
  const trousersMat = new THREE.MeshStandardMaterial({ color: '#3A3936', roughness: 0.9, metalness: 0, envMapIntensity: 0.1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#C6A38A', roughness: 0.78, metalness: 0, envMapIntensity: 0.12 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#2F2822', roughness: 0.88, metalness: 0 });

  // Soft legs
  for (const sx of [-0.1, 0.1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.62, 4, 8), trousersMat);
    leg.position.set(sx, 0.44, 0);
    leg.castShadow = true;
    g.add(leg);
  }
  // Coat torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.52, 6, 10), coatMat);
  torso.position.set(0, 1.06, 0);
  torso.scale.set(1.06, 1, 0.72);
  torso.castShadow = true;
  g.add(torso);
  // Arms gently relaxed at sides
  for (const sx of [-0.24, 0.24]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.44, 4, 8), coatMat);
    arm.position.set(sx, 1.02, 0);
    arm.rotation.z = sx * -0.2;
    arm.castShadow = true;
    g.add(arm);
  }
  // Head & hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), skinMat);
  head.position.set(0, 1.56, 0);
  head.castShadow = true;
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.142, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(0, 1.57, -0.01);
  g.add(hair);

  return g;
}
