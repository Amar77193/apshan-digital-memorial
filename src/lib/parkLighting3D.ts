import * as THREE from 'three';
import type { ParkAtmosphereState } from './parkTimeSystem';
import {
  BOTANICAL_ANCHOR,
  CANDLE_TERRACE_ANCHOR,
  CENTRAL_MEMORIAL,
  FACILITIES_ANCHOR,
  HILLTOP_ANCHOR,
  LAKESIDE_SANCTUARY_ANCHOR,
  PARK_BRIDGES,
  PARK_ENTRANCE_GATE,
  PARK_PATHS,
  PAVILION_ANCHOR,
  REFLECTION_BASIN,
  SCULPTURE_ANCHOR,
  isPointInCreek,
  isPointInLake,
  isPointOnAnyParkPath,
  isPointOnBridge,
  parkGroundHeightAt,
} from './parkLayout';

function makeSoftGlowTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba = 'rgba(0,0,0,0)',
  size = 128,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = size / 2;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.32, midRgba);
    g.addColorStop(1, outerRgba);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class SkySunMoonController {
  readonly group = new THREE.Group();
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunDisc: THREE.Mesh;
  private sunHalo: THREE.Sprite;
  private moonMesh: THREE.Mesh;
  private moonMat: THREE.ShaderMaterial;
  private moonHalo: THREE.Sprite;
  private stars: THREE.Points;
  private starMat: THREE.PointsMaterial;
  private sunHaloTex: THREE.CanvasTexture;
  private moonHaloTex: THREE.CanvasTexture;

  constructor() {
    // GLSL atmospheric sky dome with Rayleigh + warm horizon solar scattering
    const skyGeo = new THREE.SphereGeometry(680, 40, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#7BA6C9') },
        uMidColor: { value: new THREE.Color('#B8CFE0') },
        uHorizonColor: { value: new THREE.Color('#E2E9E4') },
        uGroundColor: { value: new THREE.Color('#B6C0B4') },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
        uSunColor: { value: new THREE.Color('#FFF4DD') },
        uSunGlowStrength: { value: 0.35 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunGlowStrength;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = d.y;
          vec3 col;
          if (h >= 0.0) {
            float t1 = smoothstep(0.0, 0.24, h);
            float t2 = smoothstep(0.18, 0.88, h);
            col = mix(uHorizonColor, uMidColor, t1);
            col = mix(col, uTopColor, t2);
          } else {
            float tg = smoothstep(0.0, -0.35, h);
            col = mix(uHorizonColor, uGroundColor, tg);
          }
          // Subtle directional atmospheric scattering near the sun/horizon
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          float horizonBand = exp(-abs(h) * 5.2);
          float mieWide = pow(sunDot, 5.0) * 0.42 + pow(sunDot, 28.0) * 0.55;
          col += uSunColor * mieWide * (0.45 + horizonBand * 0.75) * uSunGlowStrength;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.renderOrder = -10;
    this.group.add(this.skyMesh);

    // Visible sun disc + soft halo
    this.sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(18, 28),
      new THREE.MeshBasicMaterial({
        color: '#FFF8E4',
        fog: false,
        depthWrite: false,
        transparent: true,
        opacity: 0.96,
      }),
    );
    this.sunDisc.renderOrder = -5;
    this.group.add(this.sunDisc);

    this.sunHaloTex = makeSoftGlowTexture(
      'rgba(255, 240, 200, 0.78)',
      'rgba(255, 212, 150, 0.28)',
      'rgba(255, 190, 120, 0)',
    );
    this.sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.sunHaloTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        opacity: 0.65,
      }),
    );
    this.sunHalo.scale.set(145, 145, 1);
    this.sunHalo.renderOrder = -6;
    this.group.add(this.sunHalo);

    // Procedural phase-shaded Moon disc (New -> Crescent -> Quarter -> Gibbous -> Full)
    this.moonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uPhase: { value: 0.5 }, // 0 = New, 0.5 = Full
        uOpacity: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uPhase;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r2 = dot(p, p);
          if (r2 > 1.0) discard;
          float z = sqrt(max(0.0, 1.0 - r2));
          vec3 n = normalize(vec3(p.x, p.y, z));

          // Phase angle: 0.5 = full (light straight on +Z), 0/1 = new (-Z)
          float angle = (uPhase - 0.5) * 6.2831853;
          vec3 sunDir = normalize(vec3(sin(angle), 0.14, cos(angle)));
          float ndl = smoothstep(-0.08, 0.18, dot(n, sunDir));

          // Subtle natural maria texture variation (no cartoon craters)
          float maria = sin(p.x * 4.2 + p.y * 2.1) * cos(p.y * 3.8 - p.x * 1.9);
          float maria2 = sin(p.x * 8.5 - p.y * 6.2) * 0.3;
          float albedo = 0.86 + clamp(maria * 0.09 + maria2 * 0.05, -0.14, 0.08);

          vec3 litCol = vec3(0.91, 0.94, 0.98) * albedo;
          vec3 darkCol = vec3(0.11, 0.16, 0.25); // faint earthshine
          vec3 col = mix(darkCol, litCol, ndl);

          float edge = smoothstep(1.0, 0.88, r2);
          float alpha = uOpacity * edge * (0.28 + 0.72 * ndl);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), this.moonMat);
    this.moonMesh.renderOrder = -4;
    this.group.add(this.moonMesh);

    this.moonHaloTex = makeSoftGlowTexture(
      'rgba(210, 228, 250, 0.55)',
      'rgba(155, 185, 225, 0.16)',
      'rgba(120, 155, 210, 0)',
    );
    this.moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.moonHaloTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        opacity: 0,
      }),
    );
    this.moonHalo.scale.set(118, 118, 1);
    this.moonHalo.renderOrder = -5;
    this.group.add(this.moonHalo);

    // Subtle upper-hemisphere starfield (~1,400 natural stars, seeded)
    const starCount = 1400;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    let seed = 48271;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < starCount; i += 1) {
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2;
      // Concentrate gently above horizon (sinEl in 0.04..1.0)
      const sinEl = 0.04 + Math.pow(v, 0.85) * 0.96;
      const cosEl = Math.sqrt(Math.max(0, 1 - sinEl * sinEl));
      const r = 610;
      positions[i * 3] = Math.cos(theta) * cosEl * r;
      positions[i * 3 + 1] = sinEl * r;
      positions[i * 3 + 2] = Math.sin(theta) * cosEl * r;

      const tint = rand();
      const brightness = 0.52 + Math.pow(rand(), 2.2) * 0.48;
      if (tint < 0.22) {
        // slightly warm star
        colors[i * 3] = brightness;
        colors[i * 3 + 1] = brightness * 0.93;
        colors[i * 3 + 2] = brightness * 0.82;
      } else if (tint > 0.78) {
        // slightly cool blue-white star
        colors[i * 3] = brightness * 0.86;
        colors[i * 3 + 1] = brightness * 0.93;
        colors[i * 3 + 2] = brightness;
      } else {
        colors[i * 3] = brightness;
        colors[i * 3 + 1] = brightness;
        colors[i * 3 + 2] = brightness * 0.98;
      }
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 2.0,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.renderOrder = -7;
    this.group.add(this.stars);
  }

  update(atm: ParkAtmosphereState, focusX: number, focusZ: number, cameraPos: THREE.Vector3): void {
    // Keep dome centered around visitor so horizon never shifts unnaturally
    this.group.position.set(focusX, 0, focusZ);

    this.skyMat.uniforms.uTopColor.value.set(atm.skyTopHex);
    this.skyMat.uniforms.uMidColor.value.set(atm.skyMidHex);
    this.skyMat.uniforms.uHorizonColor.value.set(atm.skyHorizonHex);
    this.skyMat.uniforms.uGroundColor.value.set(atm.skyGroundHex);
    this.skyMat.uniforms.uSunDir.value.set(atm.sun.dir.x, atm.sun.dir.y, atm.sun.dir.z).normalize();
    this.skyMat.uniforms.uSunColor.value.set(atm.sunColorHex);
    const glowStrength = Math.max(0, Math.min(1, (atm.sun.elevationDeg + 10) / 18));
    this.skyMat.uniforms.uSunGlowStrength.value = glowStrength * (atm.sun.elevationDeg < 12 ? 0.85 : 0.34);

    // Sun position & fade
    const sunVis = atm.sun.elevationDeg > -3.5;
    this.sunDisc.visible = sunVis;
    this.sunHalo.visible = sunVis;
    if (sunVis) {
      const sd = 540;
      this.sunDisc.position.set(atm.sun.dir.x * sd, atm.sun.dir.y * sd, atm.sun.dir.z * sd);
      this.sunDisc.lookAt(cameraPos);
      this.sunHalo.position.copy(this.sunDisc.position);
      const sunAlpha = Math.max(0, Math.min(1, (atm.sun.elevationDeg + 3.0) / 7.5));
      (this.sunDisc.material as THREE.MeshBasicMaterial).color.set(atm.sunColorHex);
      (this.sunDisc.material as THREE.MeshBasicMaterial).opacity = sunAlpha * 0.96;
      (this.sunHalo.material as THREE.SpriteMaterial).opacity = sunAlpha * 0.62;
    }

    // Moon position & real phase shading
    const moonShow = atm.moon.elevationDeg > -1.0 && atm.starOpacity > 0.04;
    this.moonMesh.visible = moonShow;
    this.moonHalo.visible = moonShow;
    if (moonShow) {
      const md = 515;
      this.moonMesh.position.set(atm.moon.dir.x * md, atm.moon.dir.y * md, atm.moon.dir.z * md);
      this.moonMesh.lookAt(cameraPos);
      this.moonHalo.position.copy(this.moonMesh.position);
      const moonElFade = Math.max(0, Math.min(1, (atm.moon.elevationDeg + 1) / 8));
      const moonOpacity = Math.min(0.95, atm.starOpacity * 1.15 * moonElFade);
      this.moonMat.uniforms.uPhase.value = atm.moon.phase;
      this.moonMat.uniforms.uOpacity.value = moonOpacity;
      (this.moonHalo.material as THREE.SpriteMaterial).opacity =
        moonOpacity * (0.14 + atm.moon.illumination * 0.36);
    }

    // Stars
    this.stars.visible = atm.starOpacity > 0.015;
    if (this.stars.visible) {
      this.starMat.opacity = atm.starOpacity;
    }
  }

  dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.sunDisc.geometry.dispose();
    (this.sunDisc.material as THREE.Material).dispose();
    this.sunHalo.material.dispose();
    this.sunHaloTex.dispose();
    this.moonMesh.geometry.dispose();
    this.moonMat.dispose();
    this.moonHalo.material.dispose();
    this.moonHaloTex.dispose();
    this.stars.geometry.dispose();
    this.starMat.dispose();
  }
}

interface LampPlacement {
  x: number;
  y: number;
  z: number;
  kind: 'post' | 'bollard';
  colorHex: string;
}

const LANDMARK_LIGHT_ANCHORS = [
  { x: BOTANICAL_ANCHOR.x, y: parkGroundHeightAt(BOTANICAL_ANCHOR.x, BOTANICAL_ANCHOR.z) + 3.2, z: BOTANICAL_ANCHOR.z, color: '#FFE0B0', dist: 19 },
  { x: PAVILION_ANCHOR.x, y: parkGroundHeightAt(PAVILION_ANCHOR.x, PAVILION_ANCHOR.z) + 3.1, z: PAVILION_ANCHOR.z, color: '#FFD9A3', dist: 18 },
  { x: HILLTOP_ANCHOR.x, y: parkGroundHeightAt(HILLTOP_ANCHOR.x, HILLTOP_ANCHOR.z) + 3.0, z: HILLTOP_ANCHOR.z, color: '#FFE2B6', dist: 16 },
  { x: SCULPTURE_ANCHOR.x, y: parkGroundHeightAt(SCULPTURE_ANCHOR.x, SCULPTURE_ANCHOR.z) + 2.5, z: SCULPTURE_ANCHOR.z, color: '#FFDAB0', dist: 15 },
  { x: LAKESIDE_SANCTUARY_ANCHOR.x, y: parkGroundHeightAt(LAKESIDE_SANCTUARY_ANCHOR.x, LAKESIDE_SANCTUARY_ANCHOR.z) + 2.8, z: LAKESIDE_SANCTUARY_ANCHOR.z, color: '#FFDEB0', dist: 15 },
  { x: REFLECTION_BASIN.x, y: parkGroundHeightAt(REFLECTION_BASIN.x, REFLECTION_BASIN.z) + 1.8, z: REFLECTION_BASIN.z, color: '#FFDAA8', dist: 14 },
  { x: FACILITIES_ANCHOR.x, y: parkGroundHeightAt(FACILITIES_ANCHOR.x, FACILITIES_ANCHOR.z) + 2.9, z: FACILITIES_ANCHOR.z, color: '#FFE2B8', dist: 16 },
];

function collectLampPlacements(): LampPlacement[] {
  const placed: LampPlacement[] = [];
  const tooClose = (x: number, z: number, minD: number) =>
    placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < minD * minD);

  const tryPlace = (x: number, z: number, kind: 'post' | 'bollard', minD: number, colorHex = '#FFD8A3') => {
    if (isPointInLake(x, z, 0.8) || isPointInCreek(x, z, 0.8) || isPointOnBridge(x, z, 0.5)) return;
    if (tooClose(x, z, minD)) return;
    placed.push({ x, y: parkGroundHeightAt(x, z), z, kind, colorHex });
  };

  // Entrance plaza lanterns
  tryPlace(PARK_ENTRANCE_GATE.x - 4.4, PARK_ENTRANCE_GATE.z + 2.5, 'post', 4.5, '#FFE0B2');
  tryPlace(PARK_ENTRANCE_GATE.x + 4.4, PARK_ENTRANCE_GATE.z + 2.5, 'post', 4.5, '#FFE0B2');
  tryPlace(PARK_ENTRANCE_GATE.x - 4.4, PARK_ENTRANCE_GATE.z - 5.2, 'post', 4.5, '#FFE0B2');
  tryPlace(PARK_ENTRANCE_GATE.x + 4.4, PARK_ENTRANCE_GATE.z - 5.2, 'post', 4.5, '#FFE0B2');

  // Central Memorial perimeter subtle warm bollards
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    const x = CENTRAL_MEMORIAL.x + Math.cos(a) * 6.9;
    const z = CENTRAL_MEMORIAL.z + Math.sin(a) * 6.9;
    tryPlace(x, z, 'bollard', 4.0, '#FFD49B');
  }

  // Subtle Candle Terrace edge bollards (complements warm candles without overpowering)
  for (let i = 0; i < 4; i += 1) {
    const a = -0.9 + (i / 3) * 1.8;
    const lx = Math.sin(a) * 6.9;
    const lz = Math.cos(a) * 6.9;
    const c = Math.cos(CANDLE_TERRACE_ANCHOR.rotationY);
    const s = Math.sin(CANDLE_TERRACE_ANCHOR.rotationY);
    tryPlace(
      CANDLE_TERRACE_ANCHOR.x + lx * c + lz * s,
      CANDLE_TERRACE_ANCHOR.z - lx * s + lz * c,
      'bollard',
      3.5,
      '#FFC987',
    );
  }

  // Bridge abutment lantern posts
  for (const b of PARK_BRIDGES) {
    const c = Math.cos(b.rotationY);
    const s = Math.sin(b.rotationY);
    const offL = b.length * 0.5 + 1.0;
    const offW = b.halfWidth + 0.9;
    tryPlace(b.x + offL * c - offW * s, b.z - offL * s - offW * c, 'post', 5.0, '#FFE0B0');
    tryPlace(b.x - offL * c + offW * s, b.z + offL * s + offW * c, 'post', 5.0, '#FFE0B0');
  }

  // Walk paths — place tasteful lanterns/bollards slightly outside edges
  for (const path of PARK_PATHS) {
    if (path.points.length < 2) continue;
    const isMajor =
      path.id === 'entrance-avenue' ||
      path.id === 'central-cross' ||
      path.id === 'grand-outer-loop' ||
      path.id === 'botanical-walk' ||
      path.id === 'lake-promenade' ||
      path.id === 'pavilion-walk';
    const spacing = isMajor ? 22 : 28;
    let accum = 8;
    let flip = 1;
    for (let i = 1; i < path.points.length; i += 1) {
      const a = path.points[i - 1];
      const b = path.points[i];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      accum += segLen;
      if (accum >= spacing) {
        accum = 0;
        const dx = (b.x - a.x) / Math.max(0.01, segLen);
        const dz = (b.z - a.z) / Math.max(0.01, segLen);
        const nx = -dz * flip;
        const nz = dx * flip;
        flip *= -1;
        const px = b.x + nx * (path.halfWidth + 1.15);
        const pz = b.z + nz * (path.halfWidth + 1.15);
        if (!isPointOnAnyParkPath(px, pz, 0.2)) {
          tryPlace(px, pz, isMajor ? 'post' : 'bollard', isMajor ? 14 : 16, '#FFDAA6');
        }
      }
    }
  }

  // Anchor accents around major districts
  for (const lm of LANDMARK_LIGHT_ANCHORS) {
    tryPlace(lm.x + 5.5, lm.z + 4.5, 'post', 6.5, lm.color);
    tryPlace(lm.x - 5.5, lm.z - 4.5, 'post', 6.5, lm.color);
  }

  return placed.slice(0, 128);
}

export class ParkLightingController {
  readonly group = new THREE.Group();
  readonly moonLight: THREE.DirectionalLight;
  private lamps: LampPlacement[];
  private postLampPositions: LampPlacement[];
  private bollardLampPositions: LampPlacement[];
  private postBulbMat: THREE.MeshStandardMaterial;
  private bollardBulbMat: THREE.MeshStandardMaterial;
  private glowDiscMat: THREE.MeshBasicMaterial;
  private glowTex: THREE.CanvasTexture;
  private memorialUplight: THREE.PointLight;
  private landmarkLight: THREE.PointLight;
  private nearestLampA: THREE.PointLight;
  private nearestLampB: THREE.PointLight;
  private disposables: { dispose: () => void }[] = [];

  constructor(scene: THREE.Scene) {
    // Dedicated cool directional moonlight (no extra shadow map for crisp perf)
    this.moonLight = new THREE.DirectionalLight('#9EBBE0', 0);
    this.moonLight.position.set(-28, 36, -24);
    scene.add(this.moonLight);

    this.lamps = collectLampPlacements();
    this.postLampPositions = this.lamps.filter((l) => l.kind === 'post');
    this.bollardLampPositions = this.lamps.filter((l) => l.kind === 'bollard');

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#34322C',
      roughness: 0.58,
      metalness: 0.55,
    });
    this.postBulbMat = new THREE.MeshStandardMaterial({
      color: '#FFF1D4',
      emissive: '#FFBE6B',
      emissiveIntensity: 0,
      roughness: 0.25,
    });
    this.bollardBulbMat = new THREE.MeshStandardMaterial({
      color: '#FFECCE',
      emissive: '#FFB961',
      emissiveIntensity: 0,
      roughness: 0.28,
    });
    this.glowTex = makeSoftGlowTexture(
      'rgba(255, 206, 132, 0.52)',
      'rgba(255, 188, 102, 0.16)',
      'rgba(255, 175, 85, 0)',
    );
    this.glowDiscMat = new THREE.MeshBasicMaterial({
      map: this.glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.disposables.push(bronzeMat, this.postBulbMat, this.bollardBulbMat, this.glowDiscMat, this.glowTex);

    const dummy = new THREE.Object3D();

    // Instanced tall bronze lamp posts (~3.1m height)
    if (this.postLampPositions.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.055, 0.085, 2.85, 7);
      poleGeo.translate(0, 1.425, 0);
      const capGeo = new THREE.ConeGeometry(0.24, 0.16, 6);
      capGeo.translate(0, 3.12, 0);
      const bulbGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.26, 7);
      bulbGeo.translate(0, 2.94, 0);
      const glowGeo = new THREE.PlaneGeometry(7.2, 7.2);
      glowGeo.rotateX(-Math.PI / 2);

      const poles = new THREE.InstancedMesh(poleGeo, bronzeMat, this.postLampPositions.length);
      const caps = new THREE.InstancedMesh(capGeo, bronzeMat, this.postLampPositions.length);
      const bulbs = new THREE.InstancedMesh(bulbGeo, this.postBulbMat, this.postLampPositions.length);
      const glows = new THREE.InstancedMesh(glowGeo, this.glowDiscMat, this.postLampPositions.length);
      poles.castShadow = true;

      this.postLampPositions.forEach((l, i) => {
        dummy.position.set(l.x, l.y, l.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        caps.setMatrixAt(i, dummy.matrix);
        bulbs.setMatrixAt(i, dummy.matrix);
        dummy.position.set(l.x, l.y + 0.04, l.z);
        dummy.updateMatrix();
        glows.setMatrixAt(i, dummy.matrix);
      });
      poles.instanceMatrix.needsUpdate = true;
      caps.instanceMatrix.needsUpdate = true;
      bulbs.instanceMatrix.needsUpdate = true;
      glows.instanceMatrix.needsUpdate = true;
      this.group.add(poles, caps, bulbs, glows);
      this.disposables.push(poleGeo, capGeo, bulbGeo, glowGeo);
    }

    // Instanced low pathway bollards (~0.72m height)
    if (this.bollardLampPositions.length > 0) {
      const bBodyGeo = new THREE.CylinderGeometry(0.085, 0.095, 0.56, 7);
      bBodyGeo.translate(0, 0.28, 0);
      const bBulbGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.14, 7);
      bBulbGeo.translate(0, 0.62, 0);
      const bGlowGeo = new THREE.PlaneGeometry(3.8, 3.8);
      bGlowGeo.rotateX(-Math.PI / 2);

      const bodies = new THREE.InstancedMesh(bBodyGeo, bronzeMat, this.bollardLampPositions.length);
      const bulbs = new THREE.InstancedMesh(bBulbGeo, this.bollardBulbMat, this.bollardLampPositions.length);
      const glows = new THREE.InstancedMesh(bGlowGeo, this.glowDiscMat, this.bollardLampPositions.length);

      this.bollardLampPositions.forEach((l, i) => {
        dummy.position.set(l.x, l.y, l.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodies.setMatrixAt(i, dummy.matrix);
        bulbs.setMatrixAt(i, dummy.matrix);
        dummy.position.set(l.x, l.y + 0.04, l.z);
        dummy.updateMatrix();
        glows.setMatrixAt(i, dummy.matrix);
      });
      bodies.instanceMatrix.needsUpdate = true;
      bulbs.instanceMatrix.needsUpdate = true;
      glows.instanceMatrix.needsUpdate = true;
      this.group.add(bodies, bulbs, glows);
      this.disposables.push(bBodyGeo, bBulbGeo, bGlowGeo);
    }

    // Capped pool of 4 dynamic warm PointLights (zero shadows for smooth performance)
    this.memorialUplight = new THREE.PointLight('#FFD7A0', 0, 14, 1.6);
    this.memorialUplight.position.set(
      CENTRAL_MEMORIAL.x,
      parkGroundHeightAt(CENTRAL_MEMORIAL.x, CENTRAL_MEMORIAL.z) + 2.35,
      CENTRAL_MEMORIAL.z + 1.15,
    );
    this.group.add(this.memorialUplight);

    this.landmarkLight = new THREE.PointLight('#FFE0B0', 0, 19, 1.6);
    this.group.add(this.landmarkLight);

    this.nearestLampA = new THREE.PointLight('#FFD499', 0, 14, 1.7);
    this.nearestLampB = new THREE.PointLight('#FFD499', 0, 14, 1.7);
    this.group.add(this.nearestLampA, this.nearestLampB);
  }

  update(atm: ParkAtmosphereState, focusX: number, focusZ: number): void {
    // Moonlight
    this.moonLight.color.set(atm.moonColorHex);
    this.moonLight.intensity = atm.moonIntensity;
    this.moonLight.position.set(
      focusX + atm.moon.dir.x * 50,
      Math.max(8, atm.moon.dir.y * 50),
      focusZ + atm.moon.dir.z * 50,
    );

    const k = atm.artificialLightFactor;
    this.postBulbMat.emissiveIntensity = k * 2.1;
    this.bollardBulbMat.emissiveIntensity = k * 1.75;
    this.glowDiscMat.opacity = k * 0.56;

    const lightsOn = k > 0.03;
    this.memorialUplight.visible = lightsOn;
    this.landmarkLight.visible = lightsOn;
    this.nearestLampA.visible = lightsOn;
    this.nearestLampB.visible = lightsOn;
    if (!lightsOn) return;

    this.memorialUplight.intensity = k * 2.6;

    // Move landmark pool to closest major park landmark
    let bestLm = LANDMARK_LIGHT_ANCHORS[0];
    let bestLmD2 = Infinity;
    for (let i = 0; i < LANDMARK_LIGHT_ANCHORS.length; i += 1) {
      const lm = LANDMARK_LIGHT_ANCHORS[i];
      const d2 = (lm.x - focusX) ** 2 + (lm.z - focusZ) ** 2;
      if (d2 < bestLmD2) {
        bestLmD2 = d2;
        bestLm = lm;
      }
    }
    this.landmarkLight.position.set(bestLm.x, bestLm.y, bestLm.z);
    this.landmarkLight.color.set(bestLm.color);
    this.landmarkLight.distance = bestLm.dist;
    this.landmarkLight.intensity = k * 2.4;

    // Attach 2 local warm PointLights to the 2 nearest lamps around visitor
    let aIdx = -1;
    let bIdx = -1;
    let aD2 = Infinity;
    let bD2 = Infinity;
    for (let i = 0; i < this.lamps.length; i += 1) {
      const l = this.lamps[i];
      const d2 = (l.x - focusX) ** 2 + (l.z - focusZ) ** 2;
      if (d2 < aD2) {
        bD2 = aD2;
        bIdx = aIdx;
        aD2 = d2;
        aIdx = i;
      } else if (d2 < bD2) {
        bD2 = d2;
        bIdx = i;
      }
    }
    if (aIdx >= 0) {
      const la = this.lamps[aIdx];
      this.nearestLampA.position.set(la.x, la.y + (la.kind === 'post' ? 2.85 : 0.72), la.z);
      this.nearestLampA.color.set(la.colorHex);
      this.nearestLampA.intensity = k * (la.kind === 'post' ? 2.5 : 1.15);
    }
    if (bIdx >= 0) {
      const lb = this.lamps[bIdx];
      this.nearestLampB.position.set(lb.x, lb.y + (lb.kind === 'post' ? 2.85 : 0.72), lb.z);
      this.nearestLampB.color.set(lb.colorHex);
      this.nearestLampB.intensity = k * (lb.kind === 'post' ? 2.5 : 1.15);
    }
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.moonLight.parent?.remove(this.moonLight);
  }
}
