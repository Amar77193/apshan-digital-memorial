import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ContinuingTimeConfig } from '../types/memorial';
import {
  SPIRAL_HOURS_PER_TURN,
  type CalendarMilestone,
  type MarkerTier,
  type SpiralBounds,
  type SpiralMarkerInfo,
  buildAdaptiveSpiralSampleHours,
  buildMarkerInfo,
  computeAdaptiveCameraDistance,
  computeCalendarMilestones,
  computeDailyRingSpecs,
  computeRadialSpokeSpecs,
  computeSpiralBounds,
  formatKathmanduDate,
  getSpiralHeight,
  getSpiralPoint,
  getSpiralRadius,
  resolveAnchorUtcMs,
  utcMsToKathmanduParts,
} from './continuingTime';

export type SpiralViewMode = 'perspective' | 'side' | 'top' | 'wireframe';

export interface SpiralLayerVisibility {
  mainSpiral: boolean;
  wireframeCone: boolean;
  coneSurface: boolean;
  dailyRings: boolean;
  radialDivisions: boolean;
  longitudinalGuides: boolean;
  hourlyMarkers: boolean;
  backgroundGrid: boolean;
}

export const DEFAULT_LAYER_VISIBILITY: SpiralLayerVisibility = {
  mainSpiral: true,
  wireframeCone: true,
  coneSurface: false,
  dailyRings: true,
  radialDivisions: true,
  longitudinalGuides: true,
  hourlyMarkers: true,
  backgroundGrid: true,
};

export interface SpiralHoverInfo {
  marker: SpiralMarkerInfo;
  clientX: number;
  clientY: number;
}

export interface SpiralSceneCallbacks {
  onSelectMarker: (marker: SpiralMarkerInfo | null) => void;
  onHoverMarker: (hover: SpiralHoverInfo | null) => void;
  onWebGLUnavailable: (reason: string) => void;
  onUserCameraInteraction?: () => void;
  onZoomLevelChange?: (zoomRatio: number, visibleHourlyCount: number) => void;
}

export interface SpiralSceneController {
  setViewMode: (mode: SpiralViewMode, focusHours?: number | null) => void;
  setLayerVisibility: (layers: Partial<SpiralLayerVisibility>) => void;
  getLayerVisibility: () => SpiralLayerVisibility;
  focusOrigin: () => void;
  focusCurrentMoment: () => void;
  focusHours: (hours: number) => void;
  resetFullStructure: () => void;
  zoomBy: (factor: number) => void;
  setAutoOrbit: (enabled: boolean) => void;
  updateConfig: (nextConfig: ContinuingTimeConfig) => void;
  dispose: () => void;
}

interface InstanceMeta {
  tier: MarkerTier;
  hours: number;
  customTitle?: string;
  customSubtitle?: string;
}

// Color palette — quiet astronomical observatory / technical draft & warm ivory gold
const BG_COLOR = 0x060911;
const WIREFRAME_BG_COLOR = 0x070b14;

const COLOR_HIST_BASE = new THREE.Color('#6C604C');
const COLOR_HIST_MID = new THREE.Color('#C9A761');
const COLOR_RECENT = new THREE.Color('#E8D4A4');
const COLOR_TIP = new THREE.Color('#FFFBF0');

// Cool blue-grey technical construction palette
const COL_AXIS = new THREE.Color('#4A5F82');
const COL_ENVELOPE = new THREE.Color('#3D5070');
const COL_RING_SUBTLE = new THREE.Color('#27354E');
const COL_RING_MAJOR = new THREE.Color('#4A6288');
const COL_RING_CALENDAR = new THREE.Color('#7C96BC');
const COL_RADIAL_HOUR = new THREE.Color('#26344C');
const COL_RADIAL_CARDINAL = new THREE.Color('#475D82');
const COL_RADIAL_ORIGIN = new THREE.Color('#8FA3C2');
const COL_MERIDIAN_MINOR = new THREE.Color('#24324A');
const COL_MERIDIAN_MAJOR = new THREE.Color('#415678');
const COL_GRID = new THREE.Color('#161F30');
const COL_GRID_AXIS = new THREE.Color('#25344E');
const COL_TICK_BASE = new THREE.Color('#6E6452');
const COL_TICK_RECENT = new THREE.Color('#D9BD82');
const COL_DIMENSION = new THREE.Color('#6F89B0');

const COLOR_ORIGIN = 0xf4ead5;
const COLOR_HOUR = 0xb5a68c;
const COLOR_DAY = 0xd9b66c;
const COLOR_MONTH = 0xf0deb8;
const COLOR_YEAR = 0xfff5dc;

function detectSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    return (
      renderer.includes('llvmpipe') ||
      renderer.includes('swiftshader') ||
      renderer.includes('software') ||
      renderer.includes('mesa offscreen')
    );
  } catch {
    return false;
  }
}

function createRadialGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 250, 236, 1.0)');
    grad.addColorStop(0.22, 'rgba(244, 214, 148, 0.68)');
    grad.addColorStop(0.54, 'rgba(217, 178, 102, 0.2)');
    grad.addColorStop(1, 'rgba(6, 9, 17, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTextSprite(
  text: string,
  colorHex = '#E9D9B6',
  borderHex = 'rgba(217, 182, 108, 0.35)',
  fontSize = 20,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `500 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const metrics = ctx.measureText(text);
    const padX = 14;
    const boxW = Math.min(246, metrics.width + padX * 2);
    const boxX = (canvas.width - boxW) / 2;
    ctx.fillStyle = 'rgba(6, 9, 17, 0.84)';
    ctx.fillRect(boxX, 15, boxW, 34);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 1.25;
    ctx.strokeRect(boxX, 15, boxW, 34);
    ctx.fillStyle = colorHex;
    ctx.fillText(text, canvas.width / 2, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.userData.texture = tex;
  return sprite;
}

function pushSegment(
  pos: number[],
  col: number[],
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  color: THREE.Color,
) {
  pos.push(x1, y1, z1, x2, y2, z2);
  col.push(color.r, color.g, color.b, color.r, color.g, color.b);
}

function pushHorizontalCircle(
  pos: number[],
  col: number[],
  r: number,
  y: number,
  segments: number,
  color: THREE.Color,
) {
  for (let i = 0; i < segments; i += 1) {
    const a1 = (i / segments) * Math.PI * 2;
    const a2 = ((i + 1) / segments) * Math.PI * 2;
    pos.push(
      r * Math.cos(a1),
      y,
      r * Math.sin(a1),
      r * Math.cos(a2),
      y,
      r * Math.sin(a2),
    );
    col.push(color.r, color.g, color.b, color.r, color.g, color.b);
  }
}

function createBatchedLineSegments(
  pos: number[],
  col: number[],
  opacity: number,
): THREE.LineSegments {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.LineSegments(geom, mat);
}

export function createConicalSpiralScene(
  container: HTMLElement,
  initialConfig: ContinuingTimeConfig,
  callbacks: SpiralSceneCallbacks,
  options: { reducedMotion?: boolean; initialLayers?: Partial<SpiralLayerVisibility> } = {},
): SpiralSceneController {
  let config = initialConfig;
  let anchorInfo = resolveAnchorUtcMs(config);
  const reducedMotion = Boolean(options.reducedMotion);
  let layerVisibility: SpiralLayerVisibility = {
    ...DEFAULT_LAYER_VISIBILITY,
    ...options.initialLayers,
  };

  // Safe WebGL initialization with software renderer guard
  let renderer: THREE.WebGLRenderer;
  let isSoftwareGl = false;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    const gl = renderer.getContext();
    isSoftwareGl = detectSoftwareRenderer(gl);
    if (isSoftwareGl) {
      renderer.dispose();
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
        alpha: false,
      });
    }
  } catch (err) {
    callbacks.onWebGLUnavailable(
      err instanceof Error ? err.message : 'WebGL context is unavailable on this device.',
    );
    return {
      setViewMode: () => {},
      setLayerVisibility: () => {},
      getLayerVisibility: () => ({ ...layerVisibility }),
      focusOrigin: () => {},
      focusCurrentMoment: () => {},
      focusHours: () => {},
      resetFullStructure: () => {},
      zoomBy: () => {},
      setAutoOrbit: () => {},
      updateConfig: () => {},
      dispose: () => {},
    };
  }

  container.innerHTML = '';
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(BG_COLOR, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.position = 'absolute';
  renderer.domElement.style.inset = '0';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const bgColorObj = new THREE.Color(BG_COLOR);
  scene.background = bgColorObj;
  const fog = new THREE.FogExp2(BG_COLOR, 0.0018);
  scene.fog = fog;

  const initWidth = Math.max(container.clientWidth || 800, 200);
  const initHeight = Math.max(container.clientHeight || 520, 240);
  const initAspect = initWidth / initHeight;

  const perspectiveCamera = new THREE.PerspectiveCamera(40, initAspect, 0.1, 40_000);
  const orthoCamera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 40_000);
  let activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspectiveCamera;

  const controls = new OrbitControls(activeCamera as THREE.Camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.minDistance = 0.9;
  controls.maxDistance = 120;
  controls.minZoom = 0.55;
  controls.maxZoom = 14;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 0.36;

  // Dedicated layer groups (instant O(1) visibility toggling)
  const backgroundGridGroup = new THREE.Group();
  const coneSurfaceGroup = new THREE.Group();
  const wireframeConeGroup = new THREE.Group();
  const dailyRingsGroup = new THREE.Group();
  const radialDivisionsGroup = new THREE.Group();
  const longitudinalGuidesGroup = new THREE.Group();
  const spiralGroup = new THREE.Group();
  const hourlyTicksGroup = new THREE.Group();
  const markerGroup = new THREE.Group();
  const dimensionGroup = new THREE.Group();
  const labelGroup = new THREE.Group();
  const dynamicGroup = new THREE.Group();

  scene.add(
    backgroundGridGroup,
    coneSurfaceGroup,
    wireframeConeGroup,
    dailyRingsGroup,
    radialDivisionsGroup,
    longitudinalGuidesGroup,
    spiralGroup,
    hourlyTicksGroup,
    markerGroup,
    dimensionGroup,
    labelGroup,
    dynamicGroup,
  );

  // Subtle lighting for crisp 3D marker facets
  const ambientLight = new THREE.AmbientLight(0xdcd6cb, 0.95);
  const keyLight = new THREE.DirectionalLight(0xfff1d4, 1.35);
  keyLight.position.set(40, 80, 50);
  const rimLight = new THREE.DirectionalLight(0x6e85ad, 0.6);
  rimLight.position.set(-50, 25, -40);
  scene.add(ambientLight, keyLight, rimLight);

  const glowTexture = createRadialGlowTexture();

  // Origin beacon at exact (0, 0, 0)
  const originGeom = new THREE.SphereGeometry(0.16, 20, 16);
  const originMat = new THREE.MeshBasicMaterial({ color: COLOR_ORIGIN });
  const originMesh = new THREE.Mesh(originGeom, originMat);
  originMesh.position.set(0, 0, 0);

  const originRingGeom = new THREE.RingGeometry(0.24, 0.28, 32);
  const originRingMat = new THREE.MeshBasicMaterial({
    color: 0xc9a761,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
  });
  const originRing = new THREE.Mesh(originRingGeom, originRingMat);
  originRing.rotation.x = -Math.PI / 2;
  originRing.position.set(0, 0.004, 0);

  const originHaloMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xe6d4b0,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const originHalo = new THREE.Sprite(originHaloMat);
  originHalo.position.set(0, 0, 0);
  dynamicGroup.add(originMesh, originRing, originHalo);

  // Upgraded Live Endpoint astronomical reticle assembly
  const tipGeom = new THREE.SphereGeometry(0.2, 24, 18);
  const tipMat = new THREE.MeshBasicMaterial({ color: 0xfffdf6 });
  const tipMesh = new THREE.Mesh(tipGeom, tipMat);

  const tipHaloMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xf6d78e,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tipHalo = new THREE.Sprite(tipHaloMat);

  // Concentric tracking rings around live endpoint
  const tipPlaneRingGeom = new THREE.RingGeometry(0.32, 0.355, 40);
  const tipPlaneRingMat = new THREE.MeshBasicMaterial({
    color: 0xf2d99b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const tipPlaneRing = new THREE.Mesh(tipPlaneRingGeom, tipPlaneRingMat);
  tipPlaneRing.rotation.x = -Math.PI / 2;

  const tipReticleRingGeom = new THREE.RingGeometry(0.46, 0.49, 40);
  const tipReticleRingMat = new THREE.MeshBasicMaterial({
    color: 0xfff5dc,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const tipReticleRing = new THREE.Mesh(tipReticleRingGeom, tipReticleRingMat);

  // Axis collar dot showing exact height alignment on the central vertical axis
  const axisCollarGeom = new THREE.SphereGeometry(0.085, 12, 10);
  const axisCollarMat = new THREE.MeshBasicMaterial({ color: 0xe6d3a3 });
  const axisCollarMesh = new THREE.Mesh(axisCollarGeom, axisCollarMat);

  // Radial indicator line (central axis -> live tip) + vertical drop line (live tip -> base plane)
  const tipGuidePos = new Float32Array(4 * 3); // 2 segments = 4 vertices
  const tipGuideCol = new Float32Array(4 * 3);
  const tipGuideGeom = new THREE.BufferGeometry();
  tipGuideGeom.setAttribute('position', new THREE.BufferAttribute(tipGuidePos, 3));
  tipGuideGeom.setAttribute('color', new THREE.BufferAttribute(tipGuideCol, 3));
  const tipGuideMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const tipGuideLines = new THREE.LineSegments(tipGuideGeom, tipGuideMat);

  // Selection highlight ring
  const selectRingGeom = new THREE.RingGeometry(0.32, 0.42, 36);
  const selectRingMat = new THREE.MeshBasicMaterial({
    color: 0xfff4d6,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const selectRingMesh = new THREE.Mesh(selectRingGeom, selectRingMat);
  selectRingMesh.visible = false;

  // Short fading particle trail (last ~25 minutes behind present moment)
  const TRAIL_COUNT = 22;
  const trailPositions = new Float32Array(TRAIL_COUNT * 3);
  const trailColors = new Float32Array(TRAIL_COUNT * 3);
  const trailGeom = new THREE.BufferGeometry();
  trailGeom.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeom.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const trailMat = new THREE.PointsMaterial({
    size: 4.0,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const trailPoints = new THREE.Points(trailGeom, trailMat);

  // Live tip extension segment connecting baked spiral to instantaneous tip
  const LIVE_SEG_COUNT = 24;
  const liveSegPos = new Float32Array(LIVE_SEG_COUNT * 3);
  const liveSegGeom = new THREE.BufferGeometry();
  liveSegGeom.setAttribute('position', new THREE.BufferAttribute(liveSegPos, 3));
  const liveSegMat = new THREE.LineBasicMaterial({
    color: 0xfff7e2,
    transparent: true,
    opacity: 0.98,
  });
  const liveSegLine = new THREE.Line(liveSegGeom, liveSegMat);

  dynamicGroup.add(
    tipMesh,
    tipHalo,
    tipPlaneRing,
    tipReticleRing,
    axisCollarMesh,
    tipGuideLines,
    trailPoints,
    liveSegLine,
    selectRingMesh,
  );

  // Shared marker geometries & materials
  const hourMarkerGeom = new THREE.SphereGeometry(0.072, 10, 8);
  const dayMarkerGeom = new THREE.OctahedronGeometry(0.145, 0);
  const monthMarkerGeom = new THREE.SphereGeometry(0.21, 16, 12);
  const yearMarkerGeom = new THREE.OctahedronGeometry(0.3, 1);

  const hourMarkerMat = new THREE.MeshStandardMaterial({
    color: COLOR_HOUR,
    emissive: 0x544428,
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.12,
    transparent: true,
    opacity: 0.85,
  });
  const dayMarkerMat = new THREE.MeshStandardMaterial({
    color: COLOR_DAY,
    emissive: 0x80602b,
    emissiveIntensity: 0.5,
    roughness: 0.32,
    metalness: 0.25,
  });
  const monthMarkerMat = new THREE.MeshStandardMaterial({
    color: COLOR_MONTH,
    emissive: 0x9e7d3f,
    emissiveIntensity: 0.56,
    roughness: 0.28,
    metalness: 0.25,
  });
  const yearMarkerMat = new THREE.MeshStandardMaterial({
    color: COLOR_YEAR,
    emissive: 0xcfa750,
    emissiveIntensity: 0.72,
    roughness: 0.2,
    metalness: 0.3,
  });

  // State tracking
  let currentBounds: SpiralBounds = computeSpiralBounds(1);
  let bakedEndHours = 0;
  let lastStructuralRebuildHours = -1;
  let activeViewMode: SpiralViewMode = 'perspective';
  let selectedHours: number | null = null;
  let autoOrbitRequested = true;
  let userInteractedSinceIdle = false;
  let lastUserInteractMs = 0;
  let contextLost = false;
  let disposed = false;

  // Instanced mesh references & metadata tables
  let hourlyMesh: THREE.InstancedMesh | null = null;
  let dailyMesh: THREE.InstancedMesh | null = null;
  let monthlyMesh: THREE.InstancedMesh | null = null;
  let yearlyMesh: THREE.InstancedMesh | null = null;
  let originSprite: THREE.Sprite | null = null;
  let tipSprite: THREE.Sprite | null = null;

  let hourlyMetas: InstanceMeta[] = [];
  let dailyMetas: InstanceMeta[] = [];
  let monthlyMetas: InstanceMeta[] = [];
  let yearlyMetas: InstanceMeta[] = [];

  // References for dynamic style updates (WIREFRAME vs PERSPECTIVE vs ORTHO)
  let dailyRingsLine: THREE.LineSegments | null = null;
  let radialDivsLine: THREE.LineSegments | null = null;
  let meridiansLine: THREE.LineSegments | null = null;
  let wireframeLine: THREE.LineSegments | null = null;
  let bgGridLine: THREE.LineSegments | null = null;
  let hourlyTicksLine: THREE.LineSegments | null = null;

  // Reusable scratch objects (zero per-frame allocations)
  const _vec3 = new THREE.Vector3();
  const _vec3b = new THREE.Vector3();
  const _mat4 = new THREE.Matrix4();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _color = new THREE.Color();
  const _raycaster = new THREE.Raycaster();
  const _ndc = new THREE.Vector2();
  const _colTipRadial = new THREE.Color('#E6D3A3');
  const _colTipDrop = new THREE.Color('#5A739B');

  // Camera transition state
  const camAnim = {
    active: false,
    startTime: 0,
    duration: 580,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    fromZoom: 1,
    toZoom: 1,
    isOrtho: false,
  };

  function getOrthoHalfExtent(bounds: SpiralBounds, mode: SpiralViewMode): {
    halfW: number;
    halfH: number;
  } {
    const w = Math.max(container.clientWidth || 800, 100);
    const h = Math.max(container.clientHeight || 520, 100);
    const aspect = w / h;

    let neededHalfH: number;
    let neededHalfW: number;
    if (mode === 'top') {
      const span = bounds.maxRadius * 1.14;
      neededHalfH = span;
      neededHalfW = span;
    } else {
      // Side elevation: fill stage generously while keeping full cone height & width visible
      neededHalfH = bounds.maxHeight * 0.58;
      neededHalfW = bounds.maxRadius * 1.18;
    }

    if (aspect >= neededHalfW / Math.max(0.01, neededHalfH)) {
      return { halfW: neededHalfH * aspect, halfH: neededHalfH };
    }
    return { halfW: neededHalfW, halfH: neededHalfW / aspect };
  }

  function applyOrthoFrustum(bounds: SpiralBounds, mode: SpiralViewMode) {
    const { halfW, halfH } = getOrthoHalfExtent(bounds, mode);
    orthoCamera.left = -halfW;
    orthoCamera.right = halfW;
    orthoCamera.top = halfH;
    orthoCamera.bottom = -halfH;
    orthoCamera.near = 0.1;
    orthoCamera.far = Math.max(2500, bounds.boundingRadius * 48);
    orthoCamera.updateProjectionMatrix();
  }

  function applyLayerVisibilityAndModeStyling() {
    backgroundGridGroup.visible = layerVisibility.backgroundGrid;
    coneSurfaceGroup.visible = layerVisibility.coneSurface;
    wireframeConeGroup.visible = layerVisibility.wireframeCone;
    dailyRingsGroup.visible = layerVisibility.dailyRings;
    radialDivisionsGroup.visible = layerVisibility.radialDivisions;
    longitudinalGuidesGroup.visible = layerVisibility.longitudinalGuides;
    spiralGroup.visible = layerVisibility.mainSpiral;
    hourlyTicksGroup.visible = layerVisibility.hourlyMarkers;
    if (hourlyMesh) hourlyMesh.visible = layerVisibility.hourlyMarkers;

    const isWire = activeViewMode === 'wireframe';
    const isTop = activeViewMode === 'top';
    const isSide = activeViewMode === 'side';

    bgColorObj.setHex(isWire ? WIREFRAME_BG_COLOR : BG_COLOR);
    fog.color.copy(bgColorObj);
    renderer.setClearColor(isWire ? WIREFRAME_BG_COLOR : BG_COLOR, 1);

    // Disable depth fog in orthographic & wireframe modes so lines stay razor-crisp everywhere
    scene.fog = isTop || isSide || isWire ? null : fog;

    if (dailyRingsLine) {
      (dailyRingsLine.material as THREE.LineBasicMaterial).opacity = isWire
        ? 0.78
        : isTop || isSide
          ? 0.62
          : 0.42;
    }
    if (radialDivsLine) {
      (radialDivsLine.material as THREE.LineBasicMaterial).opacity = isWire
        ? 0.85
        : isTop
          ? 0.78
          : 0.36;
    }
    if (meridiansLine) {
      (meridiansLine.material as THREE.LineBasicMaterial).opacity = isWire
        ? 0.76
        : isSide
          ? 0.48
          : 0.34;
    }
    if (wireframeLine) {
      (wireframeLine.material as THREE.LineBasicMaterial).opacity = isWire
        ? 0.92
        : isSide
          ? 0.72
          : 0.56;
    }
    if (bgGridLine) {
      (bgGridLine.material as THREE.LineBasicMaterial).opacity = isWire
        ? 0.55
        : isTop
          ? 0.38
          : 0.28;
    }
    if (hourlyTicksLine) {
      (hourlyTicksLine.material as THREE.LineBasicMaterial).opacity = isWire ? 0.78 : 0.48;
    }
    dimensionGroup.visible = isWire;
    tipGuideMat.opacity = isWire || isSide || isTop ? 0.9 : 0.68;
  }

  function startCameraTransition(
    cam: THREE.PerspectiveCamera | THREE.OrthographicCamera,
    toPos: THREE.Vector3,
    toTarget: THREE.Vector3,
    duration = 580,
    toZoom = 1,
  ) {
    const isOrtho = cam === orthoCamera;
    if (reducedMotion || duration <= 0) {
      cam.position.copy(toPos);
      controls.target.copy(toTarget);
      if (isOrtho) {
        orthoCamera.zoom = toZoom;
        orthoCamera.updateProjectionMatrix();
      }
      controls.update();
      camAnim.active = false;
      return;
    }
    camAnim.active = true;
    camAnim.startTime = performance.now();
    camAnim.duration = duration;
    camAnim.fromPos.copy(cam.position);
    camAnim.toPos.copy(toPos);
    camAnim.fromTarget.copy(controls.target);
    camAnim.toTarget.copy(toTarget);
    camAnim.isOrtho = isOrtho;
    camAnim.fromZoom = orthoCamera.zoom;
    camAnim.toZoom = toZoom;
  }

  function clearGroup(group: THREE.Group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (
        child instanceof THREE.Mesh ||
        child instanceof THREE.Line ||
        child instanceof THREE.LineSegments ||
        child instanceof THREE.Points
      ) {
        if (
          child.geometry !== hourMarkerGeom &&
          child.geometry !== dayMarkerGeom &&
          child.geometry !== monthMarkerGeom &&
          child.geometry !== yearMarkerGeom
        ) {
          child.geometry.dispose();
        }
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => {
            if (
              m !== hourMarkerMat &&
              m !== dayMarkerMat &&
              m !== monthMarkerMat &&
              m !== yearMarkerMat
            ) {
              m.dispose();
            }
          });
        } else if (
          child.material &&
          child.material !== hourMarkerMat &&
          child.material !== dayMarkerMat &&
          child.material !== monthMarkerMat &&
          child.material !== yearMarkerMat
        ) {
          child.material.dispose();
        }
      } else if (child instanceof THREE.Sprite) {
        const tex = child.userData.texture as THREE.Texture | undefined;
        if (tex) tex.dispose();
        child.material.dispose();
      }
    }
  }

  function computeCameraPoseForMode(
    mode: SpiralViewMode,
    bounds: SpiralBounds,
  ): {
    cam: THREE.PerspectiveCamera | THREE.OrthographicCamera;
    pos: THREE.Vector3;
    target: THREE.Vector3;
    up: THREE.Vector3;
  } {
    const aspect =
      Math.max(container.clientWidth || 800, 100) / Math.max(container.clientHeight || 520, 100);
    // Slightly closer framing so the conical spiral fills ~80-86% of the allocated window cleanly
    const baseDist = computeAdaptiveCameraDistance(bounds, perspectiveCamera.fov, aspect, 1.04);
    const target = new THREE.Vector3(0, bounds.centerY, 0);

    if (mode === 'side') {
      const orthoDist = Math.max(50, bounds.boundingRadius * 4.5);
      return {
        cam: orthoCamera,
        pos: new THREE.Vector3(0, bounds.centerY, orthoDist),
        target,
        up: new THREE.Vector3(0, 1, 0),
      };
    }

    if (mode === 'top') {
      const orthoDist = Math.max(50, bounds.boundingRadius * 4.5);
      return {
        cam: orthoCamera,
        pos: new THREE.Vector3(0, bounds.centerY + orthoDist, orthoDist * 0.0006),
        target: new THREE.Vector3(0, bounds.centerY * 0.4, 0),
        up: new THREE.Vector3(0, 1, 0),
      };
    }

    // Perspective / Wireframe rotatable 3/4 view
    const az = mode === 'wireframe' ? Math.PI * 0.22 : Math.PI * 0.24;
    const el = mode === 'wireframe' ? Math.PI * 0.19 : Math.PI * 0.155;
    const horiz = baseDist * Math.cos(el);
    return {
      cam: perspectiveCamera,
      pos: new THREE.Vector3(
        Math.sin(az) * horiz,
        bounds.centerY + baseDist * Math.sin(el) + bounds.maxHeight * 0.06,
        Math.cos(az) * horiz,
      ),
      target,
      up: new THREE.Vector3(0, 1, 0),
    };
  }

  function switchActiveCamera(
    nextCam: THREE.PerspectiveCamera | THREE.OrthographicCamera,
    up: THREE.Vector3,
    mode: SpiralViewMode,
  ) {
    if (nextCam === orthoCamera) {
      applyOrthoFrustum(currentBounds, mode);
    }
    nextCam.up.copy(up);
    if (activeCamera !== nextCam) {
      // Preserve smooth visual continuity when switching camera projections
      if (nextCam === orthoCamera) {
        orthoCamera.zoom = 1;
        orthoCamera.updateProjectionMatrix();
        orthoCamera.position.copy(perspectiveCamera.position);
      } else {
        perspectiveCamera.position.copy(orthoCamera.position).normalize().multiplyScalar(
          computeAdaptiveCameraDistance(
            currentBounds,
            perspectiveCamera.fov,
            Math.max(container.clientWidth || 800, 100) /
              Math.max(container.clientHeight || 520, 100),
            1.24,
          ),
        );
      }
      activeCamera = nextCam;
      controls.object = activeCamera;
    }
    // In orthographic Top mode keep enableRotate true so users can freely tilt into 3D if desired
    controls.enableRotate = true;
  }

  function rebuildHourlyInstancesAndTicks(totalHoursExact: number, refRadius: number) {
    if (hourlyMesh) {
      markerGroup.remove(hourlyMesh);
      hourlyMesh.dispose();
      hourlyMesh = null;
    }
    clearGroup(hourlyTicksGroup);
    hourlyTicksLine = null;
    hourlyMetas = [];

    const maxHour = Math.floor(totalHoursExact);
    if (maxHour < 1) return;

    const MAX_HOUR_INSTANCES = 9600;
    const selectedIndices: number[] = [];

    if (maxHour <= MAX_HOUR_INSTANCES) {
      for (let h = 1; h <= maxHour; h += 1) {
        if (h % SPIRAL_HOURS_PER_TURN === 0) continue;
        selectedIndices.push(h);
      }
    } else {
      const seen = new Set<number>();
      const recentFrom = Math.max(1, maxHour - 2400);
      for (let h = recentFrom; h <= maxHour; h += 1) {
        if (h % SPIRAL_HOURS_PER_TURN !== 0) seen.add(h);
      }
      for (let h = 1; h <= Math.min(168, maxHour); h += 1) {
        if (h % SPIRAL_HOURS_PER_TURN !== 0) seen.add(h);
      }
      const targetR = Math.max(0, controls.target.y) / 1.38;
      const approxTurns = Math.pow(targetR / 1.85 + 1, 1 / 0.82) - 1;
      const focusHour = Math.max(1, Math.min(maxHour, Math.round(approxTurns * 24)));
      for (
        let h = Math.max(1, focusHour - 1800);
        h <= Math.min(maxHour, focusHour + 1800);
        h += 1
      ) {
        if (h % SPIRAL_HOURS_PER_TURN !== 0) seen.add(h);
      }
      if (selectedHours !== null) {
        const selCenter = Math.round(selectedHours);
        for (
          let h = Math.max(1, selCenter - 480);
          h <= Math.min(maxHour, selCenter + 480);
          h += 1
        ) {
          if (h % SPIRAL_HOURS_PER_TURN !== 0) seen.add(h);
        }
      }
      selectedIndices.push(
        ...Array.from(seen)
          .sort((a, b) => a - b)
          .slice(0, MAX_HOUR_INSTANCES),
      );
    }

    if (selectedIndices.length === 0) return;

    const mesh = new THREE.InstancedMesh(hourMarkerGeom, hourMarkerMat, selectedIndices.length);
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    const scaleVal = THREE.MathUtils.clamp(refRadius * 0.04, 0.4, 5.8);

    const tickPos: number[] = [];
    const tickCol: number[] = [];
    const tickHalfLen = THREE.MathUtils.clamp(refRadius * 0.022, 0.08, 1.8);

    selectedIndices.forEach((h, idx) => {
      const pt = getSpiralPoint(h);
      const recency = Math.max(0, 1 - (totalHoursExact - h) / 72);
      const isQuarter = h % 6 === 0;
      const s = scaleVal * (isQuarter ? 1.25 : 0.82) * (0.85 + 0.4 * recency);
      _vec3.set(pt.x, pt.y, pt.z);
      _scale.setScalar(s);
      _mat4.compose(_vec3, _quat, _scale);
      mesh.setMatrixAt(idx, _mat4);

      _color.copy(COLOR_HIST_BASE).lerp(COLOR_RECENT, (isQuarter ? 0.48 : 0.25) + 0.65 * recency);
      mesh.setColorAt(idx, _color);
      hourlyMetas.push({ tier: 'hour', hours: h });

      // Crisp short radial tick perpendicular to axis along cone plane
      const len = isQuarter ? tickHalfLen * 1.55 : tickHalfLen;
      const cosA = Math.cos(pt.theta);
      const sinA = Math.sin(pt.theta);
      _color.copy(COL_TICK_BASE).lerp(COL_TICK_RECENT, isQuarter ? 0.72 : 0.35 + 0.55 * recency);
      pushSegment(
        tickPos,
        tickCol,
        pt.x - cosA * len * 0.55,
        pt.y,
        pt.z - sinA * len * 0.55,
        pt.x + cosA * len,
        pt.y,
        pt.z + sinA * len,
        _color,
      );
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.visible = layerVisibility.hourlyMarkers;
    hourlyMesh = mesh;
    markerGroup.add(mesh);

    if (tickPos.length > 0) {
      hourlyTicksLine = createBatchedLineSegments(tickPos, tickCol, 0.48);
      hourlyTicksGroup.add(hourlyTicksLine);
    }
  }

  function rebuildStructure(totalHoursExact: number) {
    lastStructuralRebuildHours = totalHoursExact;
    bakedEndHours = Math.max(0, totalHoursExact);
    currentBounds = computeSpiralBounds(totalHoursExact);
    const { maxRadius, maxHeight, boundingRadius } = currentBounds;

    // Update camera clip & fog dynamically
    perspectiveCamera.near = Math.max(0.05, boundingRadius * 0.002);
    perspectiveCamera.far = Math.max(2500, boundingRadius * 48);
    perspectiveCamera.updateProjectionMatrix();
    applyOrthoFrustum(currentBounds, activeViewMode === 'top' ? 'top' : 'side');
    controls.maxDistance = Math.max(12, boundingRadius * 5.2);
    controls.minDistance = Math.max(0.8, boundingRadius * 0.06);
    fog.density = THREE.MathUtils.clamp(0.11 / Math.max(12, boundingRadius), 0.000012, 0.007);

    // -------------------------------------------------------------------------
    // A. Background architectural reference grid (subtle polar + cartesian plane)
    // -------------------------------------------------------------------------
    clearGroup(backgroundGridGroup);
    bgGridLine = null;
    {
      const gPos: number[] = [];
      const gCol: number[] = [];
      const gridY = -maxHeight * 0.004;
      const extent = maxRadius * 1.45;
      const stepCount = 12;
      const step = (extent * 2) / stepCount;
      for (let i = 0; i <= stepCount; i += 1) {
        const offset = -extent + i * step;
        const isCenter = Math.abs(offset) < step * 0.1;
        const c = isCenter ? COL_GRID_AXIS : COL_GRID;
        pushSegment(gPos, gCol, -extent, gridY, offset, extent, gridY, offset, c);
        pushSegment(gPos, gCol, offset, gridY, -extent, offset, gridY, extent, c);
      }
      // Subtle outer polar ring
      pushHorizontalCircle(gPos, gCol, maxRadius * 1.25, gridY, 96, COL_GRID_AXIS);
      bgGridLine = createBatchedLineSegments(gPos, gCol, 0.3);
      backgroundGridGroup.add(bgGridLine);
    }

    // -------------------------------------------------------------------------
    // B. Optional subtle translucent conical envelope surface (off by default)
    // -------------------------------------------------------------------------
    clearGroup(coneSurfaceGroup);
    {
      // Build custom inverted cone opening upward from (0, 0, 0) to (maxRadius, maxHeight)
      const coneGeom = new THREE.ConeGeometry(maxRadius, maxHeight, 64, 1, true);
      coneGeom.rotateX(Math.PI); // Flip apex to bottom
      coneGeom.translate(0, maxHeight / 2, 0);
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0x354a6b,
        transparent: true,
        opacity: 0.045,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      coneSurfaceGroup.add(new THREE.Mesh(coneGeom, coneMat));
    }

    // -------------------------------------------------------------------------
    // C. Conical Wireframe Guide (axis, outer silhouette diagonals, key height rings)
    // -------------------------------------------------------------------------
    clearGroup(wireframeConeGroup);
    wireframeLine = null;
    {
      const wPos: number[] = [];
      const wCol: number[] = [];
      // Central vertical axis extending slightly above top of cone
      pushSegment(wPos, wCol, 0, 0, 0, 0, maxHeight * 1.1, 0, COL_AXIS);
      // Base reference ring (y = 0) & top envelope ring (y = maxHeight)
      pushHorizontalCircle(wPos, wCol, maxRadius, 0, 96, COL_ENVELOPE);
      pushHorizontalCircle(wPos, wCol, maxRadius, maxHeight, 96, COL_ENVELOPE);
      // Intermediate base reference rings at 1/3 and 2/3 radius
      pushHorizontalCircle(wPos, wCol, maxRadius * 0.333, 0, 72, COL_RING_SUBTLE);
      pushHorizontalCircle(wPos, wCol, maxRadius * 0.667, 0, 84, COL_RING_SUBTLE);
      // Horizontal elevation guide rings along exact cone slope
      for (const frac of [0.25, 0.5, 0.75]) {
        pushHorizontalCircle(wPos, wCol, maxRadius * frac, maxHeight * frac, 84, COL_RING_SUBTLE);
      }
      // Four outer silhouette generator lines from origin to top envelope
      for (let k = 0; k < 4; k += 1) {
        const a = (k * Math.PI) / 2;
        pushSegment(
          wPos,
          wCol,
          0,
          0,
          0,
          maxRadius * Math.cos(a),
          maxHeight,
          maxRadius * Math.sin(a),
          COL_ENVELOPE,
        );
      }
      wireframeLine = createBatchedLineSegments(wPos, wCol, 0.58);
      wireframeConeGroup.add(wireframeLine);
    }

    // -------------------------------------------------------------------------
    // D. Calendar Milestones (computed first so matching daily rings emphasize them)
    // -------------------------------------------------------------------------
    const calendarMilestones: CalendarMilestone[] = computeCalendarMilestones(
      anchorInfo.anchorMs,
      totalHoursExact,
      anchorInfo.isExactTime,
    );
    const monthsOnly = calendarMilestones.filter((m) => m.tier === 'month');
    const yearsOnly = calendarMilestones.filter((m) => m.tier === 'year');

    // -------------------------------------------------------------------------
    // E. Circular Daily Rings (aligned exactly at each completed 24h turn)
    // -------------------------------------------------------------------------
    clearGroup(dailyRingsGroup);
    dailyRingsLine = null;
    {
      const rPos: number[] = [];
      const rCol: number[] = [];
      const ringSpecs = computeDailyRingSpecs(totalHoursExact, 360, 180);
      const segments = ringSpecs.length > 160 ? 56 : 72;
      for (const spec of ringSpecs) {
        const c = spec.isMajor ? COL_RING_MAJOR : COL_RING_SUBTLE;
        pushHorizontalCircle(rPos, rCol, spec.r, spec.y, segments, c);
      }
      // Add subtle emphasis rings exactly at calendar month & year boundaries
      for (const m of calendarMilestones) {
        const pt = getSpiralPoint(m.hours);
        pushHorizontalCircle(
          rPos,
          rCol,
          pt.r,
          pt.y,
          84,
          m.tier === 'year' ? COLOR_RECENT : COL_RING_CALENDAR,
        );
      }
      if (rPos.length > 0) {
        dailyRingsLine = createBatchedLineSegments(rPos, rCol, 0.44);
        dailyRingsGroup.add(dailyRingsLine);
      }
    }

    // -------------------------------------------------------------------------
    // F. 24-Part Radial Angular Divisions (15° hourly, 90°/180°/270°, 0° origin)
    // -------------------------------------------------------------------------
    clearGroup(radialDivisionsGroup);
    radialDivsLine = null;
    {
      const dPos: number[] = [];
      const dCol: number[] = [];
      const spokes = computeRadialSpokeSpecs();
      for (const s of spokes) {
        const cosA = Math.cos(s.angleRad);
        const sinA = Math.sin(s.angleRad);
        const c =
          s.tier === 'origin'
            ? COL_RADIAL_ORIGIN
            : s.tier === 'cardinal'
              ? COL_RADIAL_CARDINAL
              : COL_RADIAL_HOUR;
        // Full radial spoke on base plane y = 0
        const innerFrac = s.tier === 'hour' ? 0.08 : 0.0;
        pushSegment(
          dPos,
          dCol,
          maxRadius * innerFrac * cosA,
          0,
          maxRadius * innerFrac * sinA,
          maxRadius * 1.04 * cosA,
          0,
          maxRadius * 1.04 * sinA,
          c,
        );
        // Subtle outer rim tick on top envelope plane for crisp Top/Wireframe alignment
        const topInner = s.tier === 'hour' ? 0.96 : 0.9;
        pushSegment(
          dPos,
          dCol,
          maxRadius * topInner * cosA,
          maxHeight,
          maxRadius * topInner * sinA,
          maxRadius * 1.03 * cosA,
          maxHeight,
          maxRadius * 1.03 * sinA,
          c,
        );
      }
      radialDivsLine = createBatchedLineSegments(dPos, dCol, 0.4);
      radialDivisionsGroup.add(radialDivsLine);
    }

    // -------------------------------------------------------------------------
    // G. Longitudinal Guide Lines (12 sparse meridians along exact cone surface)
    // -------------------------------------------------------------------------
    clearGroup(longitudinalGuidesGroup);
    meridiansLine = null;
    {
      const mPos: number[] = [];
      const mCol: number[] = [];
      const MERIDIAN_COUNT = 12;
      for (let i = 0; i < MERIDIAN_COUNT; i += 1) {
        const angle = (i / MERIDIAN_COUNT) * Math.PI * 2;
        const isCardinal = i % 3 === 0;
        const c = isCardinal ? COL_MERIDIAN_MAJOR : COL_MERIDIAN_MINOR;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        pushSegment(
          mPos,
          mCol,
          0,
          0,
          0,
          maxRadius * cosA,
          maxHeight,
          maxRadius * sinA,
          c,
        );
      }
      meridiansLine = createBatchedLineSegments(mPos, mCol, 0.36);
      longitudinalGuidesGroup.add(meridiansLine);
    }

    // -------------------------------------------------------------------------
    // H. Technical Dimension Calipers & Degree Labels (prominent in WIREFRAME mode)
    // -------------------------------------------------------------------------
    clearGroup(dimensionGroup);
    {
      const dimPos: number[] = [];
      const dimCol: number[] = [];
      const dimX = maxRadius * 1.18;
      const tickW = maxRadius * 0.045;

      // Vertical height dimension line (y = 0 .. maxHeight)
      pushSegment(dimPos, dimCol, dimX, 0, 0, dimX, maxHeight, 0, COL_DIMENSION);
      pushSegment(dimPos, dimCol, dimX - tickW, 0, 0, dimX + tickW, 0, 0, COL_DIMENSION);
      pushSegment(
        dimPos,
        dimCol,
        dimX - tickW,
        maxHeight,
        0,
        dimX + tickW,
        maxHeight,
        0,
        COL_DIMENSION,
      );
      // Faint leader dashes connecting cone edge to caliper
      pushSegment(dimPos, dimCol, maxRadius, 0, 0, dimX - tickW * 0.5, 0, 0, COL_GRID_AXIS);
      pushSegment(
        dimPos,
        dimCol,
        maxRadius,
        maxHeight,
        0,
        dimX - tickW * 0.5,
        maxHeight,
        0,
        COL_GRID_AXIS,
      );

      // Base radius caliper (x = 0 .. maxRadius at z = maxRadius * 1.14)
      const radZ = maxRadius * 1.16;
      pushSegment(dimPos, dimCol, 0, 0, radZ, maxRadius, 0, radZ, COL_DIMENSION);
      pushSegment(dimPos, dimCol, 0, 0, radZ - tickW, 0, 0, radZ + tickW, COL_DIMENSION);
      pushSegment(
        dimPos,
        dimCol,
        maxRadius,
        0,
        radZ - tickW,
        maxRadius,
        0,
        radZ + tickW,
        COL_DIMENSION,
      );

      dimensionGroup.add(createBatchedLineSegments(dimPos, dimCol, 0.85));

      const lblSpan = Math.max(1.5, maxRadius * 0.19);
      const hSprite = createTextSprite(
        `H · ${maxHeight.toFixed(1)} u`,
        '#9FB8DC',
        'rgba(111, 137, 176, 0.5)',
        19,
      );
      hSprite.scale.set(lblSpan * 1.05, lblSpan * 0.26, 1);
      hSprite.position.set(dimX + lblSpan * 0.55, maxHeight * 0.5, 0);
      dimensionGroup.add(hSprite);

      const rSprite = createTextSprite(
        `R · ${maxRadius.toFixed(1)} u`,
        '#9FB8DC',
        'rgba(111, 137, 176, 0.5)',
        19,
      );
      rSprite.scale.set(lblSpan * 1.05, lblSpan * 0.26, 1);
      rSprite.position.set(maxRadius * 0.5, lblSpan * 0.08, radZ + lblSpan * 0.26);
      dimensionGroup.add(rSprite);

      // Cardinal degree markers around the base ring
      const cardinals = [
        { deg: '0° · 24h', a: 0 },
        { deg: '90° · 6h', a: Math.PI / 2 },
        { deg: '180° · 12h', a: Math.PI },
        { deg: '270° · 18h', a: (Math.PI * 3) / 2 },
      ];
      for (const c of cardinals) {
        const spr = createTextSprite(c.deg, '#8EA6C9', 'rgba(72, 91, 122, 0.55)', 18);
        spr.scale.set(lblSpan * 0.96, lblSpan * 0.24, 1);
        const dist = maxRadius * 1.15;
        spr.position.set(Math.cos(c.a) * dist, 0.05, Math.sin(c.a) * dist);
        dimensionGroup.add(spr);
      }
    }

    // -------------------------------------------------------------------------
    // I. Primary Spiral Trajectory (3 layered lines for sculpted depth)
    // -------------------------------------------------------------------------
    clearGroup(spiralGroup);
    const sampleHours = buildAdaptiveSpiralSampleHours(bakedEndHours, 14_000);
    if (sampleHours.length >= 2) {
      const posArr = new Float32Array(sampleHours.length * 3);
      const colArr = new Float32Array(sampleHours.length * 3);
      const hiPosArr = new Float32Array(sampleHours.length * 3);
      const hiColArr = new Float32Array(sampleHours.length * 3);
      const recentWindow = Math.min(Math.max(24, bakedEndHours * 0.16), 144);
      const hiOffset = Math.max(0.004, maxHeight * 0.0012);

      for (let i = 0; i < sampleHours.length; i += 1) {
        const h = sampleHours[i];
        const pt = getSpiralPoint(h);
        posArr[i * 3] = pt.x;
        posArr[i * 3 + 1] = pt.y;
        posArr[i * 3 + 2] = pt.z;

        // Subtle fine offset highlight line for genuine dimensional depth
        hiPosArr[i * 3] = pt.x;
        hiPosArr[i * 3 + 1] = pt.y + hiOffset;
        hiPosArr[i * 3 + 2] = pt.z;

        const progress = bakedEndHours > 0 ? h / bakedEndHours : 1;
        const recentBoost = Math.max(0, 1 - (bakedEndHours - h) / recentWindow);
        if (recentBoost > 0) {
          _color
            .copy(COLOR_HIST_MID)
            .lerp(COLOR_RECENT, recentBoost * 0.78)
            .lerp(COLOR_TIP, Math.pow(recentBoost, 2.1) * 0.55);
        } else {
          _color.copy(COLOR_HIST_BASE).lerp(COLOR_HIST_MID, Math.pow(progress, 0.82));
        }
        colArr[i * 3] = _color.r;
        colArr[i * 3 + 1] = _color.g;
        colArr[i * 3 + 2] = _color.b;

        hiColArr[i * 3] = Math.min(1, _color.r * 1.12);
        hiColArr[i * 3 + 1] = Math.min(1, _color.g * 1.1);
        hiColArr[i * 3 + 2] = Math.min(1, _color.b * 1.05);
      }

      // Layer 1: Crisp central trajectory line
      const spiralGeom = new THREE.BufferGeometry();
      spiralGeom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      spiralGeom.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      spiralGroup.add(
        new THREE.Line(
          spiralGeom,
          new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.96,
          }),
        ),
      );

      // Layer 2: Fine sculpted offset highlight line
      const hiGeom = new THREE.BufferGeometry();
      hiGeom.setAttribute('position', new THREE.BufferAttribute(hiPosArr, 3));
      hiGeom.setAttribute('color', new THREE.BufferAttribute(hiColArr, 3));
      spiralGroup.add(
        new THREE.Line(
          hiGeom,
          new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.38,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );

      // Layer 3: Subtle secondary additive glow ribbon over recent 48 hours
      const glowStart = Math.max(0, bakedEndHours - 48);
      const glowSamples = 200;
      const gPos = new Float32Array((glowSamples + 1) * 3);
      const gCol = new Float32Array((glowSamples + 1) * 3);
      for (let i = 0; i <= glowSamples; i += 1) {
        const t = i / glowSamples;
        const pt = getSpiralPoint(glowStart + (bakedEndHours - glowStart) * t);
        gPos[i * 3] = pt.x;
        gPos[i * 3 + 1] = pt.y + hiOffset * 1.8;
        gPos[i * 3 + 2] = pt.z;
        _color.copy(COLOR_HIST_MID).lerp(COLOR_TIP, t);
        gCol[i * 3] = _color.r;
        gCol[i * 3 + 1] = _color.g;
        gCol[i * 3 + 2] = _color.b;
      }
      const gGeom = new THREE.BufferGeometry();
      gGeom.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
      gGeom.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
      spiralGroup.add(
        new THREE.Line(
          gGeom,
          new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.52,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
    }

    // -------------------------------------------------------------------------
    // J. Chronological Intersection Markers (Yearly, Monthly, Daily, Hourly)
    // -------------------------------------------------------------------------
    clearGroup(markerGroup);
    clearGroup(labelGroup);
    hourlyMesh = null;
    dailyMesh = null;
    monthlyMesh = null;
    yearlyMesh = null;
    dailyMetas = [];
    monthlyMetas = [];
    yearlyMetas = [];

    const markerUnitScale = THREE.MathUtils.clamp(maxRadius * 0.044, 0.45, 7.0);

    if (monthsOnly.length > 0) {
      const mMesh = new THREE.InstancedMesh(monthMarkerGeom, monthMarkerMat, monthsOnly.length);
      monthsOnly.forEach((m, idx) => {
        const pt = getSpiralPoint(m.hours);
        _vec3.set(pt.x, pt.y, pt.z);
        _scale.setScalar(markerUnitScale * 1.15);
        _mat4.compose(_vec3, _quat, _scale);
        mMesh.setMatrixAt(idx, _mat4);
        monthlyMetas.push({
          tier: 'month',
          hours: m.hours,
          customTitle: `Month ${m.monthIndex}`,
          customSubtitle: `${m.dateLabel} · Calendar milestone`,
        });
      });
      mMesh.instanceMatrix.needsUpdate = true;
      mMesh.computeBoundingSphere();
      monthlyMesh = mMesh;
      markerGroup.add(mMesh);
    }

    if (yearsOnly.length > 0) {
      const yMesh = new THREE.InstancedMesh(yearMarkerGeom, yearMarkerMat, yearsOnly.length);
      yearsOnly.forEach((y, idx) => {
        const pt = getSpiralPoint(y.hours);
        _vec3.set(pt.x, pt.y, pt.z);
        _scale.setScalar(markerUnitScale * 1.45);
        _mat4.compose(_vec3, _quat, _scale);
        yMesh.setMatrixAt(idx, _mat4);
        yearlyMetas.push({
          tier: 'year',
          hours: y.hours,
          customTitle: `Year ${y.yearIndex}`,
          customSubtitle: `${y.dateLabel} · Annual milestone`,
        });

        if (
          yearsOnly.length <= 25 ||
          idx % Math.ceil(yearsOnly.length / 12) === 0 ||
          idx === yearsOnly.length - 1
        ) {
          const yLabel = createTextSprite(`Year ${y.yearIndex}`, '#FFF3D1');
          const labelSpan = Math.max(2.0, maxRadius * 0.22);
          yLabel.scale.set(labelSpan, labelSpan * 0.25, 1);
          yLabel.position.set(pt.x, pt.y + labelSpan * 0.22, pt.z);
          labelGroup.add(yLabel);
        }
      });
      yMesh.instanceMatrix.needsUpdate = true;
      yMesh.computeBoundingSphere();
      yearlyMesh = yMesh;
      markerGroup.add(yMesh);
    }

    const completedDays = Math.floor(totalHoursExact / SPIRAL_HOURS_PER_TURN);
    if (completedDays >= 1) {
      const dayIndices: number[] = [];
      if (completedDays <= 2500) {
        for (let d = 1; d <= completedDays; d += 1) dayIndices.push(d);
      } else {
        const stride = Math.ceil((completedDays - 365) / 1800);
        for (let d = 1; d <= completedDays - 365; d += stride) dayIndices.push(d);
        for (let d = Math.max(1, completedDays - 364); d <= completedDays; d += 1)
          dayIndices.push(d);
      }

      const dMesh = new THREE.InstancedMesh(dayMarkerGeom, dayMarkerMat, dayIndices.length);
      dayIndices.forEach((d, idx) => {
        const h = d * SPIRAL_HOURS_PER_TURN;
        const pt = getSpiralPoint(h);
        _vec3.set(pt.x, pt.y, pt.z);
        _scale.setScalar(markerUnitScale * 0.9);
        _mat4.compose(_vec3, _quat, _scale);
        dMesh.setMatrixAt(idx, _mat4);
        dailyMetas.push({
          tier: 'day',
          hours: h,
          customTitle: `Day ${d} · Revolution ${d}`,
          customSubtitle: `${h.toLocaleString()} hours from anchor`,
        });
      });
      dMesh.instanceMatrix.needsUpdate = true;
      dMesh.computeBoundingSphere();
      dailyMesh = dMesh;
      markerGroup.add(dMesh);
    }

    rebuildHourlyInstancesAndTicks(totalHoursExact, maxRadius);

    // Subtle understated Origin & Live Endpoint captions
    const capSpan = Math.max(1.75, maxRadius * 0.2);
    const originParts = utcMsToKathmanduParts(anchorInfo.anchorMs);
    originSprite = createTextSprite(
      `Origin · ${formatKathmanduDate(originParts, false)}`,
      '#E4D8BF',
    );
    originSprite.scale.set(capSpan, capSpan * 0.25, 1);
    originSprite.position.set(0, -capSpan * 0.22, 0);
    labelGroup.add(originSprite);

    tipSprite = createTextSprite('Present Moment', '#FFF7DF');
    tipSprite.scale.set(capSpan, capSpan * 0.25, 1);
    labelGroup.add(tipSprite);

    // Scale beacon elements proportionally
    const beaconScale = THREE.MathUtils.clamp(maxRadius * 0.08, 0.65, 8.0);
    originMesh.scale.setScalar(beaconScale * 0.85);
    originRing.scale.setScalar(beaconScale * 1.45);
    originHalo.scale.setScalar(beaconScale * 4.2);
    tipMesh.scale.setScalar(beaconScale * 1.1);
    tipHalo.scale.setScalar(beaconScale * 6.5);
    tipPlaneRing.scale.setScalar(beaconScale * 1.45);
    tipReticleRing.scale.setScalar(beaconScale * 1.72);
    axisCollarMesh.scale.setScalar(beaconScale * 0.9);
    selectRingMesh.scale.setScalar(beaconScale * 1.85);

    applyLayerVisibilityAndModeStyling();
  }

  function updateDynamicLiveTip(totalHoursExact: number) {
    const pt = getSpiralPoint(totalHoursExact);
    tipMesh.position.set(pt.x, pt.y, pt.z);
    tipHalo.position.set(pt.x, pt.y, pt.z);
    tipPlaneRing.position.set(pt.x, pt.y, pt.z);
    tipReticleRing.position.set(pt.x, pt.y, pt.z);
    tipReticleRing.quaternion.copy(activeCamera.quaternion);
    axisCollarMesh.position.set(0, pt.y, 0);

    // Update radial axis indicator (0, y, 0) -> (x, y, z) and vertical drop (x, y, z) -> (x, 0, z)
    const gPosAttr = tipGuideGeom.getAttribute('position') as THREE.BufferAttribute;
    const gColAttr = tipGuideGeom.getAttribute('color') as THREE.BufferAttribute;
    gPosAttr.setXYZ(0, 0, pt.y, 0);
    gPosAttr.setXYZ(1, pt.x, pt.y, pt.z);
    gPosAttr.setXYZ(2, pt.x, pt.y, pt.z);
    gPosAttr.setXYZ(3, pt.x, 0, pt.z);
    gColAttr.setXYZ(0, _colTipRadial.r, _colTipRadial.g, _colTipRadial.b);
    gColAttr.setXYZ(1, _colTipRadial.r, _colTipRadial.g, _colTipRadial.b);
    gColAttr.setXYZ(2, _colTipDrop.r, _colTipDrop.g, _colTipDrop.b);
    gColAttr.setXYZ(3, _colTipDrop.r, _colTipDrop.g, _colTipDrop.b);
    gPosAttr.needsUpdate = true;
    gColAttr.needsUpdate = true;

    if (tipSprite) {
      const capHeight = tipSprite.scale.y;
      tipSprite.position.set(pt.x, pt.y + capHeight * 1.25, pt.z);
    }

    const pulse = reducedMotion ? 1 : 0.94 + 0.1 * Math.sin(performance.now() * 0.0028);
    const baseTipHalo = THREE.MathUtils.clamp(currentBounds.maxRadius * 0.08, 0.65, 8.0) * 6.5;
    tipHalo.scale.setScalar(baseTipHalo * pulse);

    // Live bridge curve connecting bakedEndHours to instantaneous tip
    const span = Math.max(0.05, Math.min(2.0, totalHoursExact - Math.max(0, bakedEndHours - 0.5)));
    const bridgeStart = Math.max(0, totalHoursExact - span);
    const posAttr = liveSegGeom.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < LIVE_SEG_COUNT; i += 1) {
      const h = bridgeStart + (span * i) / (LIVE_SEG_COUNT - 1);
      const p = getSpiralPoint(h);
      posAttr.setXYZ(i, p.x, p.y, p.z);
    }
    posAttr.needsUpdate = true;

    // Fading particle trail behind current moment (~25 minutes)
    const trailSpan = Math.min(totalHoursExact, 0.42);
    const trailPosAttr = trailGeom.getAttribute('position') as THREE.BufferAttribute;
    const trailColAttr = trailGeom.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < TRAIL_COUNT; i += 1) {
      const frac = i / (TRAIL_COUNT - 1);
      const h = Math.max(0, totalHoursExact - trailSpan * (1 - frac));
      const p = getSpiralPoint(h);
      trailPosAttr.setXYZ(i, p.x, p.y, p.z);
      _color.copy(COLOR_HIST_MID).lerp(COLOR_TIP, Math.pow(frac, 1.35));
      trailColAttr.setXYZ(i, _color.r, _color.g, _color.b);
    }
    trailPosAttr.needsUpdate = true;
    trailColAttr.needsUpdate = true;

    if (selectRingMesh.visible) {
      selectRingMesh.quaternion.copy(activeCamera.quaternion);
    }
  }

  function updateAdaptiveLod() {
    let ratio: number;
    if (activeCamera === orthoCamera) {
      ratio = 1.15 / Math.max(0.25, orthoCamera.zoom);
    } else {
      const camDist = perspectiveCamera.position.distanceTo(controls.target);
      ratio = camDist / Math.max(1, currentBounds.boundingRadius);
    }

    const hourlyOpacity = THREE.MathUtils.clamp(1.28 - ratio * 0.4, 0.16, 0.94);
    hourMarkerMat.opacity = hourlyOpacity;
    if (hourlyTicksLine) {
      const baseOp = activeViewMode === 'wireframe' ? 0.82 : 0.52;
      (hourlyTicksLine.material as THREE.LineBasicMaterial).opacity = THREE.MathUtils.clamp(
        baseOp * (1.25 - ratio * 0.25),
        0.18,
        0.92,
      );
    }

    const showLabels = ratio < 4.5 && ratio > 0.12;
    labelGroup.visible = showLabels;

    callbacks.onZoomLevelChange?.(ratio, hourlyMetas.length);
  }

  function raycastMarker(clientX: number, clientY: number): SpiralMarkerInfo | null {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, activeCamera);

    const targets: THREE.Object3D[] = [tipMesh, originMesh];
    if (yearlyMesh) targets.push(yearlyMesh);
    if (monthlyMesh) targets.push(monthlyMesh);
    if (dailyMesh) targets.push(dailyMesh);
    if (hourlyMesh && layerVisibility.hourlyMarkers) targets.push(hourlyMesh);

    const hits = _raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;

    const hit = hits[0];
    if (hit.object === tipMesh) {
      const nowHours = Math.max(0, (Date.now() - anchorInfo.anchorMs) / 3_600_000);
      return buildMarkerInfo('current', nowHours, anchorInfo.anchorMs, anchorInfo.isExactTime);
    }
    if (hit.object === originMesh) {
      return buildMarkerInfo('origin', 0, anchorInfo.anchorMs, anchorInfo.isExactTime);
    }
    if (hit.instanceId !== undefined) {
      let meta: InstanceMeta | undefined;
      if (hit.object === yearlyMesh) meta = yearlyMetas[hit.instanceId];
      else if (hit.object === monthlyMesh) meta = monthlyMetas[hit.instanceId];
      else if (hit.object === dailyMesh) meta = dailyMetas[hit.instanceId];
      else if (hit.object === hourlyMesh) meta = hourlyMetas[hit.instanceId];
      if (meta) {
        return buildMarkerInfo(meta.tier, meta.hours, anchorInfo.anchorMs, anchorInfo.isExactTime, {
          title: meta.customTitle,
          subtitle: meta.customSubtitle,
        });
      }
    }
    return null;
  }

  // Initial build & framing
  const initialElapsedHours = Math.max(0, (Date.now() - anchorInfo.anchorMs) / 3_600_000);
  rebuildStructure(initialElapsedHours);
  updateDynamicLiveTip(initialElapsedHours);
  const initialPose = computeCameraPoseForMode('perspective', currentBounds);
  perspectiveCamera.position.copy(initialPose.pos);
  perspectiveCamera.up.copy(initialPose.up);
  controls.target.copy(initialPose.target);
  controls.update();
  updateAdaptiveLod();

  // Pointer & control listeners
  let pointerDownPos: { x: number; y: number } | null = null;
  const onPointerDown = (e: PointerEvent) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
    userInteractedSinceIdle = true;
    lastUserInteractMs = performance.now();
    camAnim.active = false;
    controls.autoRotate = false;
    callbacks.onUserCameraInteraction?.();
  };

  const onPointerMove = (e: PointerEvent) => {
    if (contextLost || disposed) return;
    if (e.buttons !== 0) {
      callbacks.onHoverMarker(null);
      return;
    }
    const marker = raycastMarker(e.clientX, e.clientY);
    renderer.domElement.style.cursor = marker ? 'pointer' : 'grab';
    if (marker) {
      callbacks.onHoverMarker({ marker, clientX: e.clientX, clientY: e.clientY });
    } else {
      callbacks.onHoverMarker(null);
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!pointerDownPos) return;
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    pointerDownPos = null;
    if (Math.hypot(dx, dy) > 6) return;

    const marker = raycastMarker(e.clientX, e.clientY);
    if (marker) {
      selectedHours = marker.hours;
      selectRingMesh.visible = true;
      selectRingMesh.position.set(marker.point.x, marker.point.y, marker.point.z);
      callbacks.onSelectMarker(marker);
    } else {
      selectedHours = null;
      selectRingMesh.visible = false;
      callbacks.onSelectMarker(null);
    }
  };

  const onControlStart = () => {
    userInteractedSinceIdle = true;
    lastUserInteractMs = performance.now();
    camAnim.active = false;
    controls.autoRotate = false;
    callbacks.onUserCameraInteraction?.();
  };

  controls.addEventListener('start', onControlStart);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
    const h = Math.max(0, (Date.now() - anchorInfo.anchorMs) / 3_600_000);
    rebuildStructure(h);
    updateDynamicLiveTip(h);
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  let lastContainerW = 0;
  let lastContainerH = 0;
  const handleResize = (refitIfIdle = false) => {
    if (disposed) return;
    const rect = container.getBoundingClientRect();
    const w = Math.max(Math.round(rect.width || container.clientWidth), 100);
    const h = Math.max(Math.round(rect.height || container.clientHeight), 100);
    if (w === lastContainerW && h === lastContainerH) return;
    const aspectChanged =
      lastContainerW > 0 &&
      Math.abs(w / h - lastContainerW / Math.max(1, lastContainerH)) > 0.08;
    lastContainerW = w;
    lastContainerH = h;

    perspectiveCamera.aspect = w / h;
    perspectiveCamera.updateProjectionMatrix();
    applyOrthoFrustum(currentBounds, activeViewMode === 'top' ? 'top' : 'side');
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, true);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.setViewport(0, 0, w, h);

    if (refitIfIdle && aspectChanged && !userInteractedSinceIdle) {
      const pose = computeCameraPoseForMode(activeViewMode, currentBounds);
      activeCamera.position.copy(pose.pos);
      controls.target.copy(pose.target);
      if (activeCamera === orthoCamera) {
        orthoCamera.zoom = 1;
        orthoCamera.updateProjectionMatrix();
      }
      controls.update();
    }
  };
  handleResize(false);
  const resizeObserver = new ResizeObserver(() => handleResize(true));
  resizeObserver.observe(container);

  // Render loop
  let rafId = 0;
  let timerId = 0;
  const renderFrame = () => {
    if (disposed) return;
    if (!contextLost) {
      // Continuously guard against delayed flex/iframe resizes leaving blank canvas areas
      handleResize(true);

      const nowMs = Date.now();
      const totalHoursExact = Math.max(0, (nowMs - anchorInfo.anchorMs) / 3_600_000);

      const prevHourInt = Math.floor(lastStructuralRebuildHours);
      const currHourInt = Math.floor(totalHoursExact);
      if (
        lastStructuralRebuildHours < 0 ||
        currHourInt !== prevHourInt ||
        totalHoursExact - lastStructuralRebuildHours > 0.25
      ) {
        rebuildStructure(totalHoursExact);
      }

      updateDynamicLiveTip(totalHoursExact);

      if (camAnim.active) {
        const t = Math.min(1, (performance.now() - camAnim.startTime) / camAnim.duration);
        const eased = 1 - Math.pow(1 - t, 3);
        activeCamera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, eased);
        controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, eased);
        if (camAnim.isOrtho && activeCamera === orthoCamera) {
          orthoCamera.zoom = THREE.MathUtils.lerp(camAnim.fromZoom, camAnim.toZoom, eased);
          orthoCamera.updateProjectionMatrix();
        }
        if (t >= 1) camAnim.active = false;
      }

      const idleSafe = !userInteractedSinceIdle || performance.now() - lastUserInteractMs > 18_000;
      const orbitAllowedMode = activeViewMode === 'perspective' || activeViewMode === 'wireframe';
      controls.autoRotate =
        autoOrbitRequested &&
        !reducedMotion &&
        orbitAllowedMode &&
        !camAnim.active &&
        idleSafe;

      controls.update();
      // Keep panning bounded around the conical spiral so the structure never drags off-screen
      const maxPanR = currentBounds.maxRadius * 0.9;
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -maxPanR, maxPanR);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -maxPanR, maxPanR);
      controls.target.y = THREE.MathUtils.clamp(
        controls.target.y,
        -currentBounds.maxHeight * 0.06,
        currentBounds.maxHeight * 1.04,
      );
      updateAdaptiveLod();
      renderer.render(scene, activeCamera);
    }

    if (isSoftwareGl) {
      timerId = window.setTimeout(() => {
        if (!disposed) rafId = requestAnimationFrame(renderFrame);
      }, 80);
    } else {
      rafId = requestAnimationFrame(renderFrame);
    }
  };
  rafId = requestAnimationFrame(renderFrame);

  return {
    setViewMode(mode: SpiralViewMode, focusHours?: number | null) {
      activeViewMode = mode;
      const pose = computeCameraPoseForMode(mode, currentBounds);
      switchActiveCamera(pose.cam, pose.up, mode);
      applyLayerVisibilityAndModeStyling();

      let target = pose.target;
      let pos = pose.pos;
      let toZoom = 1;

      if (typeof focusHours === 'number' && focusHours >= 0) {
        const pt = getSpiralPoint(focusHours);
        const orthoDist = Math.max(50, currentBounds.boundingRadius * 4.5);
        if (mode === 'top') {
          target = new THREE.Vector3(pt.x, pt.y, pt.z);
          pos = new THREE.Vector3(pt.x, currentBounds.centerY + orthoDist, pt.z + orthoDist * 0.0006);
          toZoom = 1.65;
        } else if (mode === 'side') {
          target = new THREE.Vector3(0, pt.y, 0);
          pos = new THREE.Vector3(0, pt.y, orthoDist);
          toZoom = 1.45;
        }
      }

      startCameraTransition(pose.cam, pos, target, 580, toZoom);
    },
    setLayerVisibility(layers: Partial<SpiralLayerVisibility>) {
      layerVisibility = { ...layerVisibility, ...layers };
      applyLayerVisibilityAndModeStyling();
    },
    getLayerVisibility() {
      return { ...layerVisibility };
    },
    focusOrigin() {
      activeViewMode = 'perspective';
      const pose = computeCameraPoseForMode('perspective', currentBounds);
      switchActiveCamera(pose.cam, pose.up, 'perspective');
      applyLayerVisibilityAndModeStyling();
      controls.autoRotate = false;
      const rSpan = Math.max(4.5, Math.min(currentBounds.maxRadius * 0.45, 16));
      startCameraTransition(
        perspectiveCamera,
        new THREE.Vector3(rSpan * 0.9, rSpan * 0.72, rSpan * 1.15),
        new THREE.Vector3(0, getSpiralHeight(getSpiralRadius(Math.min(24, bakedEndHours))) * 0.4, 0),
      );
      selectedHours = 0;
      selectRingMesh.visible = true;
      selectRingMesh.position.set(0, 0, 0);
      callbacks.onSelectMarker(
        buildMarkerInfo('origin', 0, anchorInfo.anchorMs, anchorInfo.isExactTime),
      );
    },
    focusCurrentMoment() {
      activeViewMode = 'perspective';
      const pose = computeCameraPoseForMode('perspective', currentBounds);
      switchActiveCamera(pose.cam, pose.up, 'perspective');
      applyLayerVisibilityAndModeStyling();
      controls.autoRotate = false;
      const nowHours = Math.max(0, (Date.now() - anchorInfo.anchorMs) / 3_600_000);
      const pt = getSpiralPoint(nowHours);
      const zoomSpan = Math.max(5.5, Math.min(currentBounds.maxRadius * 0.42, 24));
      _vec3.set(pt.x, pt.y, pt.z);
      const radialOut = new THREE.Vector3(pt.x, 0, pt.z);
      if (radialOut.lengthSq() < 0.01) radialOut.set(1, 0, 1);
      radialOut.normalize();
      _vec3b
        .copy(_vec3)
        .addScaledVector(radialOut, zoomSpan * 0.95)
        .add(new THREE.Vector3(zoomSpan * 0.35, zoomSpan * 0.55, zoomSpan * 0.35));
      startCameraTransition(perspectiveCamera, _vec3b.clone(), _vec3.clone());
      selectedHours = nowHours;
      selectRingMesh.visible = true;
      selectRingMesh.position.copy(_vec3);
      callbacks.onSelectMarker(
        buildMarkerInfo('current', nowHours, anchorInfo.anchorMs, anchorInfo.isExactTime),
      );
    },
    focusHours(hours: number) {
      activeViewMode = 'perspective';
      const pose = computeCameraPoseForMode('perspective', currentBounds);
      switchActiveCamera(pose.cam, pose.up, 'perspective');
      applyLayerVisibilityAndModeStyling();
      controls.autoRotate = false;
      const safeH = Math.max(0, hours);
      const pt = getSpiralPoint(safeH);
      const zoomSpan = Math.max(4.5, Math.min(currentBounds.maxRadius * 0.34, 18));
      const target = new THREE.Vector3(pt.x, pt.y, pt.z);
      const radialOut = new THREE.Vector3(pt.x, 0, pt.z);
      if (radialOut.lengthSq() < 0.01) radialOut.set(1, 0, 1);
      radialOut.normalize();
      const pos = target
        .clone()
        .addScaledVector(radialOut, zoomSpan * 0.95)
        .add(new THREE.Vector3(zoomSpan * 0.3, zoomSpan * 0.5, zoomSpan * 0.3));
      startCameraTransition(perspectiveCamera, pos, target);
      if (bakedEndHours > 9600) {
        selectedHours = safeH;
        rebuildHourlyInstancesAndTicks(bakedEndHours, currentBounds.maxRadius);
      }
    },
    resetFullStructure() {
      activeViewMode = 'perspective';
      userInteractedSinceIdle = false;
      const pose = computeCameraPoseForMode('perspective', currentBounds);
      switchActiveCamera(pose.cam, pose.up, 'perspective');
      applyLayerVisibilityAndModeStyling();
      startCameraTransition(pose.cam, pose.pos, pose.target, 580, 1);
    },
    zoomBy(factor: number) {
      userInteractedSinceIdle = true;
      lastUserInteractMs = performance.now();
      controls.autoRotate = false;
      if (activeCamera === orthoCamera) {
        const nextZoom = THREE.MathUtils.clamp(
          orthoCamera.zoom / factor,
          controls.minZoom,
          controls.maxZoom,
        );
        startCameraTransition(
          orthoCamera,
          orthoCamera.position.clone(),
          controls.target.clone(),
          240,
          nextZoom,
        );
      } else {
        const offset = perspectiveCamera.position.clone().sub(controls.target);
        const nextLen = THREE.MathUtils.clamp(
          offset.length() * factor,
          controls.minDistance,
          controls.maxDistance,
        );
        offset.setLength(nextLen);
        startCameraTransition(
          perspectiveCamera,
          controls.target.clone().add(offset),
          controls.target.clone(),
          240,
        );
      }
    },
    setAutoOrbit(enabled: boolean) {
      autoOrbitRequested = enabled;
      if (enabled) userInteractedSinceIdle = false;
      else controls.autoRotate = false;
    },
    updateConfig(nextConfig: ContinuingTimeConfig) {
      config = nextConfig;
      anchorInfo = resolveAnchorUtcMs(config);
      const h = Math.max(0, (Date.now() - anchorInfo.anchorMs) / 3_600_000);
      rebuildStructure(h);
      updateDynamicLiveTip(h);
      const pose = computeCameraPoseForMode(activeViewMode, currentBounds);
      switchActiveCamera(pose.cam, pose.up, activeViewMode);
      startCameraTransition(pose.cam, pose.pos, pose.target, 500, 1);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      clearGroup(backgroundGridGroup);
      clearGroup(coneSurfaceGroup);
      clearGroup(wireframeConeGroup);
      clearGroup(dailyRingsGroup);
      clearGroup(radialDivisionsGroup);
      clearGroup(longitudinalGuidesGroup);
      clearGroup(spiralGroup);
      clearGroup(hourlyTicksGroup);
      clearGroup(markerGroup);
      clearGroup(dimensionGroup);
      clearGroup(labelGroup);
      clearGroup(dynamicGroup);

      hourMarkerGeom.dispose();
      dayMarkerGeom.dispose();
      monthMarkerGeom.dispose();
      yearMarkerGeom.dispose();
      hourMarkerMat.dispose();
      dayMarkerMat.dispose();
      monthMarkerMat.dispose();
      yearMarkerMat.dispose();
      originGeom.dispose();
      originMat.dispose();
      originRingGeom.dispose();
      originRingMat.dispose();
      originHaloMat.dispose();
      tipGeom.dispose();
      tipMat.dispose();
      tipHaloMat.dispose();
      tipPlaneRingGeom.dispose();
      tipPlaneRingMat.dispose();
      tipReticleRingGeom.dispose();
      tipReticleRingMat.dispose();
      axisCollarGeom.dispose();
      axisCollarMat.dispose();
      tipGuideGeom.dispose();
      tipGuideMat.dispose();
      selectRingGeom.dispose();
      selectRingMat.dispose();
      trailGeom.dispose();
      trailMat.dispose();
      liveSegGeom.dispose();
      liveSegMat.dispose();
      glowTexture.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
