import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  HelpCircle,
  Maximize2,
  Map as MapIcon,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  APSHAN_CONSTELLATION,
  APSHAN_CONSTELLATION_ID,
  APSHAN_EDGES,
  APSHAN_STARS,
  LAST_POINT_STAR,
} from '../lib/apshanConstellation';
import {
  type CelestialConstellation,
  type CelestialStar,
  DEEP_TRACE_ENTER_ZOOM,
  findConstellationById,
  findNearestInteractiveStar,
  findNearestProminentStar,
  formatStarDescriptor,
  formatWorldSector,
  getDetailLevelInfo,
  getLastPointStar,
  getVisibleChunks,
  isDeepApshanTraceActive,
} from '../lib/celestialSkyEngine';

interface InfiniteUnknownExperienceProps {
  originPoint: { x: number; y: number } | null;
  reducedMotion: boolean;
  onReturnComplete: () => void;
}

type TransitionStage =
  | 'last_light'
  | 'transforming'
  | 'revealing'
  | 'exploring'
  | 'returning';

type FocusMode = 'none' | 'star' | 'constellation';

interface HistorySnapshot {
  camX: number;
  camY: number;
  zoom: number;
  selectedStar: CelestialStar | null;
  selectedConstellation: CelestialConstellation | null;
}

interface ExploredWaypoint {
  x: number;
  y: number;
  kind: 'origin' | 'star' | 'constellation' | 'region';
}

interface TransitionParticle {
  angle: number;
  speed: number;
  radius: number;
  alpha: number;
  color: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface RippleEffect {
  worldX: number;
  worldY: number;
  startTime: number;
  color: string;
}

interface ZoomAnchor {
  worldX: number;
  worldY: number;
  screenX: number;
  screenY: number;
}

const MIN_ZOOM = 0.028;
const MAX_ZOOM = 9.5;
const DEFAULT_EXPLORE_ZOOM = 1.62; // Level 4 Stellar Neighborhood around The Last Point
const APSHAN_SECTOR_LABEL = formatWorldSector(
  APSHAN_CONSTELLATION.centerX,
  APSHAN_CONSTELLATION.centerY,
);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function buildTransitionParticles(): TransitionParticle[] {
  const colors = ['#F4F6FC', '#DCEBFF', '#B7D5FF', '#DDD6FE', '#FBEBC2'];
  const list: TransitionParticle[] = [];
  for (let i = 0; i < 42; i += 1) {
    list.push({
      angle: (i / 42) * Math.PI * 2 + (i % 3) * 0.14,
      speed: 28 + (i % 7) * 18,
      radius: 0.9 + (i % 4) * 0.45,
      alpha: 0.55 + (i % 3) * 0.15,
      color: colors[i % colors.length],
    });
  }
  return list;
}

const haloSpriteCache = new Map<string, HTMLCanvasElement>();
const nebulaSpriteCache = new Map<string, HTMLCanvasElement>();
const raySpriteCache = new Map<string, HTMLCanvasElement>();

function getHaloSprite(glowColor: string): HTMLCanvasElement {
  const hit = haloSpriteCache.get(glowColor);
  if (hit) return hit;
  const size = 96;
  const half = size * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    const grad = c.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(0.42, glowColor.replace(/[\d.]+\)$/, '0.20)'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, size, size);
  }
  haloSpriteCache.set(glowColor, canvas);
  return canvas;
}

function getNebulaSprite(colorInner: string, colorOuter: string): HTMLCanvasElement {
  const key = `${colorInner}|${colorOuter}`;
  const hit = nebulaSpriteCache.get(key);
  if (hit) return hit;
  const size = 160;
  const half = size * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    const grad = c.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, colorInner);
    grad.addColorStop(1, colorOuter);
    c.fillStyle = grad;
    c.fillRect(0, 0, size, size);
  }
  nebulaSpriteCache.set(key, canvas);
  return canvas;
}

function getRaySprite(color: string, rayCount: 4 | 6): HTMLCanvasElement {
  const key = `${color}|${rayCount}`;
  const hit = raySpriteCache.get(key);
  if (hit) return hit;
  const size = 128;
  const half = size * 0.5;
  const len = half - 4;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    const angles = rayCount === 6 ? [0, Math.PI / 3, (2 * Math.PI) / 3] : [0, Math.PI / 2];
    for (const ang of angles) {
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;
      const grad = c.createLinearGradient(half - dx, half - dy, half + dx, half + dy);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      c.strokeStyle = grad;
      c.lineWidth = ang === 0 || Math.abs(ang - Math.PI / 2) < 0.05 ? 2.2 : 1.7;
      c.beginPath();
      c.moveTo(half - dx, half - dy);
      c.lineTo(half + dx, half + dy);
      c.stroke();
    }
  }
  raySpriteCache.set(key, canvas);
  return canvas;
}

function drawDiffractionRays(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  length: number,
  alpha: number,
  color: string,
  rayCount: 4 | 6 = 4,
) {
  const sprite = getRaySprite(color, rayCount);
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha;
  ctx.drawImage(sprite, sx - length, sy - length, length * 2, length * 2);
  ctx.globalAlpha = prevAlpha;
}

export function InfiniteUnknownExperience({
  originPoint,
  reducedMotion,
  onReturnComplete,
}: InfiniteUnknownExperienceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const onReturnCompleteRef = useRef(onReturnComplete);
  onReturnCompleteRef.current = onReturnComplete;

  const [stage, setStage] = useState<TransitionStage>(
    reducedMotion ? 'exploring' : 'last_light',
  );
  const [showIntroCaption, setShowIntroCaption] = useState(false);
  const [focusMode, setFocusMode] = useState<FocusMode>('none');
  const [inspectedStar, setInspectedStar] = useState<CelestialStar | null>(null);
  const [inspectedConstellation, setInspectedConstellation] =
    useState<CelestialConstellation | null>(null);
  const [hoveredDescriptor, setHoveredDescriptor] = useState<string | null>(null);
  const [zoomPercent, setZoomPercent] = useState(Math.round(DEFAULT_EXPLORE_ZOOM * 100));
  const [detailLabel, setDetailLabel] = useState(() =>
    getDetailLevelInfo(DEFAULT_EXPLORE_ZOOM),
  );
  const [isDeepTraceActive, setIsDeepTraceActive] = useState(false);
  const [isApshanInView, setIsApshanInView] = useState(false);
  const [currentSector, setCurrentSector] = useState(() => formatWorldSector(0, 0));
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(false);
  const [hintStep, setHintStep] = useState<1 | 2 | 3>(1);
  const [hasDiscoveredApshan, setHasDiscoveredApshan] = useState(false);
  const [historyMeta, setHistoryMeta] = useState({ canBack: false, canForward: false });

  const inspectedStarRef = useRef<CelestialStar | null>(null);
  const inspectedConstellationRef = useRef<CelestialConstellation | null>(null);
  const overviewOpenRef = useRef(false);
  const hasDiscoveredApshanRef = useRef(false);

  useEffect(() => {
    inspectedStarRef.current = inspectedStar;
  }, [inspectedStar]);

  useEffect(() => {
    inspectedConstellationRef.current = inspectedConstellation;
  }, [inspectedConstellation]);

  useEffect(() => {
    overviewOpenRef.current = overviewOpen;
  }, [overviewOpen]);

  // Exploration history & discovered coordinate waypoints (begin unmarked around Last Point)
  const historyRef = useRef<{ stack: HistorySnapshot[]; index: number }>({
    stack: [
      {
        camX: 0,
        camY: 0,
        zoom: DEFAULT_EXPLORE_ZOOM,
        selectedStar: null,
        selectedConstellation: null,
      },
    ],
    index: 0,
  });

  const exploredWaypointsRef = useRef<ExploredWaypoint[]>([
    { x: 0, y: 0, kind: 'origin' },
  ]);

  // Mutable simulation & camera state (60fps Canvas loop)
  const simRef = useRef({
    stage: (reducedMotion ? 'exploring' : 'last_light') as TransitionStage,
    stageStartTime: performance.now(),
    returnStartCamX: 0,
    returnStartCamY: 0,
    returnStartZoom: DEFAULT_EXPLORE_ZOOM,
    camX: 0,
    camY: 0,
    zoom: reducedMotion ? DEFAULT_EXPLORE_ZOOM : 2.15,
    targetCamX: null as number | null,
    targetCamY: null as number | null,
    targetZoom: null as number | null,
    zoomAnchor: null as ZoomAnchor | null,
    velX: 0,
    velY: 0,
    isDragging: false,
    dragMoved: false,
    lastPointerX: 0,
    lastPointerY: 0,
    activeTouches: new Map<number, { x: number; y: number }>(),
    pinchStartDist: 0,
    pinchStartZoom: 1,
    lastTapTime: 0,
    lastTapX: 0,
    lastTapY: 0,
    hoveredStarId: null as string | null,
    hoveredConstellationId: null as string | null,
    selectedStarId: null as string | null,
    selectedConstellationId: null as string | null,
    selectedAt: 0,
    focusMode: 'none' as FocusMode,
    deepTraceActive: false,
    deepTraceProgress: 0,
    apshanInView: false,
    ripples: [] as RippleEffect[],
    particles: buildTransitionParticles(),
    shootingStar: null as ShootingStar | null,
    nextShootingStarAt: performance.now() + 9000,
    introTriggered: false,
    introDismissed: false,
    lastHistoryRecordAt: 0,
    lastInteractionAt: 0,
    pendingSettleCommit: false,
  });

  const recordWaypoint = useCallback((x: number, y: number, kind: ExploredWaypoint['kind']) => {
    const list = exploredWaypointsRef.current;
    const tooClose = list.some(
      (pt) => Math.hypot(pt.x - x, pt.y - y) < 140 && pt.kind === kind,
    );
    if (!tooClose) {
      list.push({ x, y, kind });
      if (list.length > 140) {
        // Keep origin at index 0, drop oldest non-origin point
        list.splice(1, 1);
      }
    }
  }, []);

  const pushHistorySnapshot = useCallback(
    (snap: HistorySnapshot) => {
      const h = historyRef.current;
      const cur = h.stack[h.index];
      if (
        cur &&
        Math.hypot(cur.camX - snap.camX, cur.camY - snap.camY) < 40 &&
        Math.abs(cur.zoom - snap.zoom) < 0.08 &&
        cur.selectedStar?.id === snap.selectedStar?.id &&
        cur.selectedConstellation?.id === snap.selectedConstellation?.id
      ) {
        return;
      }
      const nextStack = h.stack.slice(0, h.index + 1);
      nextStack.push(snap);
      if (nextStack.length > 35) {
        nextStack.shift();
      }
      h.stack = nextStack;
      h.index = nextStack.length - 1;
      setHistoryMeta({
        canBack: h.index > 0,
        canForward: false,
      });
    },
    [],
  );

  // Dismiss intro caption gently after initial reveal or first exploration input
  useEffect(() => {
    if (!showIntroCaption) return;
    const timer = window.setTimeout(() => {
      setShowIntroCaption(false);
      simRef.current.introDismissed = true;
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [showIntroCaption]);

  useEffect(() => {
    if (reducedMotion) {
      setShowIntroCaption(true);
    }
  }, [reducedMotion]);

  const dismissIntroEarly = useCallback(() => {
    if (!simRef.current.introDismissed) {
      simRef.current.introDismissed = true;
      setShowIntroCaption(false);
    }
  }, []);

  const interruptManualControl = useCallback(() => {
    const s = simRef.current;
    s.targetCamX = null;
    s.targetCamY = null;
    s.zoomAnchor = null;
    if (s.focusMode !== 'none') {
      s.focusMode = 'none';
      setFocusMode('none');
    }
  }, []);

  const applyFocusStar = useCallback(
    (
      star: CelestialStar,
      constellation: CelestialConstellation | undefined,
      shouldCenterAndZoom = true,
      recordHistory = true,
    ) => {
      const s = simRef.current;
      dismissIntroEarly();
      s.selectedStarId = star.id;
      s.selectedConstellationId = constellation?.id || null;
      s.selectedAt = performance.now();
      s.focusMode = 'star';
      setFocusMode('star');
      setInspectedStar(star);
      setInspectedConstellation(constellation || null);

      s.ripples.push({
        worldX: star.x,
        worldY: star.y,
        startTime: performance.now(),
        color: star.color,
      });

      if (shouldCenterAndZoom) {
        const nextZoom =
          star.scaleLayer === 'micro'
            ? clamp(Math.max(s.zoom, 2.65), MIN_ZOOM, MAX_ZOOM)
            : star.scaleLayer === 'macro'
              ? clamp(Math.max(s.zoom, 0.52), MIN_ZOOM, MAX_ZOOM)
              : clamp(Math.max(s.zoom, 1.38), MIN_ZOOM, MAX_ZOOM);

        s.velX = 0;
        s.velY = 0;
        s.zoomAnchor = null;
        s.targetCamX = star.x;
        s.targetCamY = star.y;
        s.targetZoom = nextZoom;

        recordWaypoint(star.x, star.y, star.isLastPoint ? 'origin' : 'star');
        if (recordHistory) {
          pushHistorySnapshot({
            camX: star.x,
            camY: star.y,
            zoom: nextZoom,
            selectedStar: star,
            selectedConstellation: constellation || null,
          });
        }
      }
    },
    [dismissIntroEarly, pushHistorySnapshot, recordWaypoint],
  );

  const applyFocusConstellation = useCallback(
    (constellation: CelestialConstellation, recordHistory = true) => {
      const s = simRef.current;
      dismissIntroEarly();

      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      const padMargin = Math.min(viewW, viewH) < 640 ? 0.68 : 0.72;
      const spanX = Math.max(80, constellation.bounds.maxX - constellation.bounds.minX);
      const spanY = Math.max(80, constellation.bounds.maxY - constellation.bounds.minY);
      const fitZoomX = (viewW * padMargin) / spanX;
      const fitZoomY = (viewH * padMargin) / spanY;
      const rawFitZoom = clamp(Math.min(fitZoomX, fitZoomY), MIN_ZOOM, MAX_ZOOM);
      const targetFitZoom =
        constellation.id === APSHAN_CONSTELLATION_ID
          ? clamp(Math.max(rawFitZoom, DEEP_TRACE_ENTER_ZOOM + 0.2), DEEP_TRACE_ENTER_ZOOM + 0.15, MAX_ZOOM)
          : rawFitZoom;

      const nextSelectedStar =
        inspectedStar && inspectedStar.constellationId === constellation.id
          ? inspectedStar
          : null;
      if (!nextSelectedStar && inspectedStar) {
        s.selectedStarId = null;
        setInspectedStar(null);
      }

      s.selectedConstellationId = constellation.id;
      s.selectedAt = performance.now();
      s.focusMode = 'constellation';
      setFocusMode('constellation');
      setInspectedConstellation(constellation);

      s.velX = 0;
      s.velY = 0;
      s.zoomAnchor = null;
      s.targetCamX = constellation.centerX;
      s.targetCamY = constellation.centerY;
      s.targetZoom = targetFitZoom;

      s.ripples.push({
        worldX: constellation.centerX,
        worldY: constellation.centerY,
        startTime: performance.now(),
        color: constellation.accentColor,
      });

      recordWaypoint(constellation.centerX, constellation.centerY, 'constellation');
      if (recordHistory) {
        pushHistorySnapshot({
          camX: constellation.centerX,
          camY: constellation.centerY,
          zoom: targetFitZoom,
          selectedStar: nextSelectedStar,
          selectedConstellation: constellation,
        });
      }
    },
    [dismissIntroEarly, inspectedStar, pushHistorySnapshot, recordWaypoint],
  );

  const handleFocusSelectedStarAction = useCallback(() => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    if (inspectedStar) {
      applyFocusStar(inspectedStar, inspectedConstellation || undefined, true, true);
      return;
    }
    const visible = getVisibleChunks(
      s.camX,
      s.camY,
      window.innerWidth,
      window.innerHeight,
      s.zoom,
    );
    const nearest = findNearestProminentStar(s.camX, s.camY, s.zoom, visible);
    if (nearest) {
      const allowApshanReveal = s.deepTraceActive || s.zoom >= DEEP_TRACE_ENTER_ZOOM;
      const maskedConstellation =
        nearest.constellation?.id === APSHAN_CONSTELLATION_ID && !allowApshanReveal
          ? undefined
          : nearest.constellation;
      applyFocusStar(nearest.star, maskedConstellation, true, true);
    }
  }, [applyFocusStar, inspectedConstellation, inspectedStar]);

  const handleFocusSelectedConstellationAction = useCallback(() => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    const allowApshanReveal = s.deepTraceActive || s.zoom >= DEEP_TRACE_ENTER_ZOOM;

    if (inspectedConstellation) {
      applyFocusConstellation(inspectedConstellation, true);
      return;
    }

    const visible = getVisibleChunks(
      s.camX,
      s.camY,
      window.innerWidth,
      window.innerHeight,
      s.zoom,
    );

    if (
      inspectedStar?.constellationId &&
      (inspectedStar.constellationId !== APSHAN_CONSTELLATION_ID || allowApshanReveal)
    ) {
      const found = findConstellationById(inspectedStar.constellationId, visible);
      if (found) {
        applyFocusConstellation(found, true);
        return;
      }
    }

    // Fallback: pick closest visible constellation to viewport center
    let bestConst: CelestialConstellation | null = null;
    let bestDistSq = Infinity;
    for (const chunk of visible) {
      for (const c of chunk.constellations) {
        if (s.zoom < c.minZoom * 0.72) continue;
        const d2 = (c.centerX - s.camX) ** 2 + (c.centerY - s.camY) ** 2;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestConst = c;
        }
      }
    }
    if (bestConst) {
      applyFocusConstellation(bestConst, true);
    }
  }, [applyFocusConstellation, inspectedConstellation, inspectedStar]);

  const handleZoomToFitAction = useCallback(() => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    if (inspectedConstellation) {
      applyFocusConstellation(inspectedConstellation, true);
      return;
    }
    handleFocusSelectedConstellationAction();
  }, [applyFocusConstellation, handleFocusSelectedConstellationAction, inspectedConstellation]);

  const handleExploreFreely = useCallback(() => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    dismissIntroEarly();
    s.targetCamX = null;
    s.targetCamY = null;
    s.targetZoom = null;
    s.zoomAnchor = null;
    s.focusMode = 'none';
    setFocusMode('none');
  }, [dismissIntroEarly]);

  const returnToLastPoint = useCallback(() => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    const originStar = getLastPointStar();
    applyFocusStar(originStar, undefined, true, true);
  }, [applyFocusStar]);

  const resetViewToOverview = useCallback(() => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    dismissIntroEarly();
    s.velX = 0;
    s.velY = 0;
    s.zoomAnchor = null;
    s.targetCamX = 0;
    s.targetCamY = 0;
    s.targetZoom = DEFAULT_EXPLORE_ZOOM;
    s.selectedStarId = null;
    s.selectedConstellationId = null;
    s.focusMode = 'none';
    setFocusMode('none');
    setInspectedStar(null);
    setInspectedConstellation(null);
    s.ripples.push({
      worldX: 0,
      worldY: 0,
      startTime: performance.now(),
      color: '#EEF2FA',
    });
    pushHistorySnapshot({
      camX: 0,
      camY: 0,
      zoom: DEFAULT_EXPLORE_ZOOM,
      selectedStar: null,
      selectedConstellation: null,
    });
  }, [dismissIntroEarly, pushHistorySnapshot]);

  const navigateHistory = useCallback((direction: -1 | 1) => {
    const h = historyRef.current;
    const nextIdx = h.index + direction;
    if (nextIdx < 0 || nextIdx >= h.stack.length) return;
    h.index = nextIdx;
    const snap = h.stack[nextIdx];
    const s = simRef.current;
    s.velX = 0;
    s.velY = 0;
    s.zoomAnchor = null;
    s.targetCamX = snap.camX;
    s.targetCamY = snap.camY;
    s.targetZoom = snap.zoom;
    s.selectedStarId = snap.selectedStar?.id || null;
    s.selectedConstellationId = snap.selectedConstellation?.id || null;
    s.selectedAt = performance.now();
    s.focusMode = snap.selectedConstellation && !snap.selectedStar
      ? 'constellation'
      : snap.selectedStar
        ? 'star'
        : 'none';
    setFocusMode(s.focusMode);
    setInspectedStar(snap.selectedStar);
    setInspectedConstellation(snap.selectedConstellation);
    setHistoryMeta({
      canBack: h.index > 0,
      canForward: h.index < h.stack.length - 1,
    });
  }, []);

  const beginReturnToTimeline = useCallback(() => {
    const s = simRef.current;
    if (s.stage === 'returning') return;
    setShowIntroCaption(false);
    setHoveredDescriptor(null);
    setInspectedStar(null);
    setInspectedConstellation(null);
    setOverviewOpen(false);
    setHintsOpen(false);

    if (reducedMotion) {
      onReturnCompleteRef.current();
      return;
    }

    s.stage = 'returning';
    s.stageStartTime = performance.now();
    s.returnStartCamX = s.camX;
    s.returnStartCamY = s.camY;
    s.returnStartZoom = s.zoom;
    s.velX = 0;
    s.velY = 0;
    s.targetCamX = null;
    s.targetCamY = null;
    s.targetZoom = null;
    s.zoomAnchor = null;
    setStage('returning');
  }, [reducedMotion]);

  const stepZoom = useCallback(
    (factor: number) => {
      const s = simRef.current;
      if (s.stage !== 'exploring') return;
      dismissIntroEarly();
      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      const baseZoom = s.targetZoom ?? s.zoom;
      const nextZoom = clamp(baseZoom * factor, MIN_ZOOM, MAX_ZOOM);
      if (s.targetCamX === null) {
        s.zoomAnchor = {
          worldX: s.camX,
          worldY: s.camY,
          screenX: viewW * 0.5,
          screenY: viewH * 0.5,
        };
      }
      s.targetZoom = nextZoom;
      s.pendingSettleCommit = true;
      s.lastInteractionAt = performance.now();
    },
    [dismissIntroEarly],
  );

  // Keyboard shortcuts
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const s = simRef.current;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (s.focusMode !== 'none') {
          handleExploreFreely();
        } else {
          beginReturnToTimeline();
        }
        return;
      }
      if (s.stage !== 'exploring') return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        stepZoom(1.32);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        stepZoom(0.75);
      } else if (e.key === '0') {
        e.preventDefault();
        returnToLastPoint();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        resetViewToOverview();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleFocusSelectedConstellationAction();
      } else if (e.key === 'ArrowLeft') {
        interruptManualControl();
        s.camX -= 110 / s.zoom;
      } else if (e.key === 'ArrowRight') {
        interruptManualControl();
        s.camX += 110 / s.zoom;
      } else if (e.key === 'ArrowUp') {
        interruptManualControl();
        s.camY -= 110 / s.zoom;
      } else if (e.key === 'ArrowDown') {
        interruptManualControl();
        s.camY += 110 / s.zoom;
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [
    beginReturnToTimeline,
    handleExploreFreely,
    handleFocusSelectedConstellationAction,
    interruptManualControl,
    resetViewToOverview,
    returnToLastPoint,
    stepZoom,
  ]);

  // Main HiDPI 2D Canvas animation & rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId = 0;
    let idleTimerId = 0;
    let lastFrameTime = performance.now();
    let lastUiSyncTime = 0;

    const getEffectiveDpr = () => {
      const raw = window.devicePixelRatio || 1;
      const isNarrow = window.innerWidth < 768;
      if (!isNarrow) return Math.min(raw, 2.25);
      const lowCore =
        typeof navigator !== 'undefined' &&
        typeof navigator.hardwareConcurrency === 'number' &&
        navigator.hardwareConcurrency <= 4;
      return Math.min(raw, lowCore ? 1.5 : 1.75);
    };

    const resize = () => {
      const dpr = getEffectiveDpr();
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };

    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let isPausedHidden = typeof document !== 'undefined' && document.hidden;
    const onVisibilityChange = () => {
      isPausedHidden = document.hidden;
      if (!isPausedHidden) {
        lastFrameTime = performance.now();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    resize();
    window.addEventListener('resize', resize);

    const renderOverviewMap = () => {
      const oCanvas = overviewCanvasRef.current;
      if (!oCanvas) return;
      const oCtx = oCanvas.getContext('2d');
      if (!oCtx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 148;
      if (oCanvas.width !== Math.floor(size * dpr)) {
        oCanvas.width = Math.floor(size * dpr);
        oCanvas.height = Math.floor(size * dpr);
      }

      const s = simRef.current;
      const viewW = window.innerWidth;
      const viewH = window.innerHeight;

      // Dynamic explored radius: scales organically to encompass explored regions + current view
      const pts = exploredWaypointsRef.current;
      let maxExtent = Math.max(950, Math.hypot(s.camX, s.camY) + Math.max(viewW, viewH) / (2 * s.zoom));
      for (const p of pts) {
        maxExtent = Math.max(maxExtent, Math.hypot(p.x, p.y) * 1.18);
      }
      const centerX = s.camX * 0.25;
      const centerY = s.camY * 0.25;
      const mapRadius = size * 0.5 - 8;
      const scale = mapRadius / maxExtent;

      const toMapX = (wx: number) => size * 0.5 + (wx - centerX) * scale;
      const toMapY = (wy: number) => size * 0.5 + (wy - centerY) * scale;

      oCtx.save();
      oCtx.scale(dpr, dpr);
      oCtx.clearRect(0, 0, size, size);

      // Circular radar mask (never suggests a rectangular finite border)
      oCtx.beginPath();
      oCtx.arc(size * 0.5, size * 0.5, size * 0.5 - 2, 0, Math.PI * 2);
      oCtx.clip();

      oCtx.fillStyle = 'rgba(7, 11, 26, 0.88)';
      oCtx.fillRect(0, 0, size, size);

      // Subtle concentric distance rings around origin
      oCtx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      oCtx.lineWidth = 0.8;
      for (const rFrac of [0.35, 0.7]) {
        oCtx.beginPath();
        oCtx.arc(size * 0.5, size * 0.5, mapRadius * rFrac, 0, Math.PI * 2);
        oCtx.stroke();
      }

      // Subtle cardinal compass marks (N / E / S / W) for manual sky orientation
      oCtx.fillStyle = 'rgba(148, 163, 184, 0.52)';
      oCtx.font = '500 8px ui-monospace, SFMono-Regular, monospace';
      oCtx.textAlign = 'center';
      oCtx.textBaseline = 'middle';
      oCtx.fillText('N', size * 0.5, 11);
      oCtx.fillText('S', size * 0.5, size - 11);
      oCtx.fillText('W', 11, size * 0.5);
      oCtx.fillText('E', size - 11, size * 0.5);

      // Explored region beacons
      for (const pt of pts) {
        const mx = toMapX(pt.x);
        const my = toMapY(pt.y);
        if (pt.kind === 'origin') continue;
        oCtx.fillStyle =
          pt.kind === 'constellation'
            ? 'rgba(183, 213, 255, 0.65)'
            : 'rgba(226, 232, 240, 0.42)';
        oCtx.beginPath();
        oCtx.arc(mx, my, pt.kind === 'constellation' ? 2.2 : 1.5, 0, Math.PI * 2);
        oCtx.fill();
      }

      // Apshan constellation arc appears on explored overview ONLY after visitor discovers it at deep zoom
      if (hasDiscoveredApshanRef.current && s.deepTraceProgress > 0.12) {
        oCtx.save();
        oCtx.globalAlpha = s.deepTraceProgress;
        oCtx.strokeStyle = 'rgba(207, 227, 255, 0.72)';
        oCtx.lineWidth = 1.25;
        oCtx.beginPath();
        oCtx.moveTo(toMapX(APSHAN_CONSTELLATION.bounds.minX), toMapY(APSHAN_CONSTELLATION.bounds.maxY));
        oCtx.quadraticCurveTo(
          toMapX(APSHAN_CONSTELLATION.centerX),
          toMapY(APSHAN_CONSTELLATION.bounds.minY),
          toMapX(APSHAN_CONSTELLATION.bounds.maxX),
          toMapY(APSHAN_CONSTELLATION.centerY),
        );
        oCtx.stroke();
        oCtx.restore();
      }

      // Origin Last Point star
      const ox = toMapX(0);
      const oy = toMapY(0);
      oCtx.fillStyle = '#F8FAFC';
      oCtx.beginPath();
      oCtx.arc(ox, oy, 2.8, 0, Math.PI * 2);
      oCtx.fill();
      oCtx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
      oCtx.lineWidth = 0.9;
      oCtx.beginPath();
      oCtx.arc(ox, oy, 5.2, 0, Math.PI * 2);
      oCtx.stroke();

      // Current viewport rectangle in explored space
      const vpW = clamp((viewW / s.zoom) * scale, 6, size * 0.82);
      const vpH = clamp((viewH / s.zoom) * scale, 6, size * 0.82);
      const vpX = toMapX(s.camX) - vpW * 0.5;
      const vpY = toMapY(s.camY) - vpH * 0.5;
      oCtx.strokeStyle = 'rgba(220, 235, 255, 0.85)';
      oCtx.fillStyle = 'rgba(147, 197, 253, 0.12)';
      oCtx.lineWidth = 1;
      oCtx.fillRect(vpX, vpY, vpW, vpH);
      oCtx.strokeRect(vpX, vpY, vpW, vpH);

      oCtx.restore();
    };

    const renderFrame = (now: number) => {
      animationFrameId = 0;
      if (isPausedHidden) {
        idleTimerId = window.setTimeout(() => {
          idleTimerId = 0;
          animationFrameId = window.requestAnimationFrame(renderFrame);
        }, 250);
        return;
      }
      const dt = Math.min((now - lastFrameTime) / 1000, 0.085);
      lastFrameTime = now;

      const dpr = getEffectiveDpr();
      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      const s = simRef.current;
      const originX = originPoint ? originPoint.x : viewW * 0.5;
      const originY = originPoint ? originPoint.y : viewH * 0.72;

      // ---------------------------------------------------------------------
      // STAGE & CAMERA INTERPOLATION (Natural Last Point Entry -> Infinite Sky)
      // ---------------------------------------------------------------------
      const elapsedSec = (now - s.stageStartTime) / 1000;
      let skyOpacity = 1;
      let starRevealFactor = 1;
      let constellationRevealFactor = 1;
      let apshanStarProgress = 1;
      let apshanEdgeProgress = 0; // Hidden across Levels 1-11; reveals strictly at Level 12
      let anchorScreenX = viewW * 0.5;
      let anchorScreenY = viewH * 0.5;

      if (s.stage === 'last_light') {
        const t = clamp(elapsedSec / 0.85, 0, 1);
        skyOpacity = easeInOutCubic(t) * 0.82;
        starRevealFactor = 0;
        constellationRevealFactor = 0;
        apshanStarProgress = 0;
        apshanEdgeProgress = 0;
        anchorScreenX = originX;
        anchorScreenY = originY;
        if (elapsedSec >= 0.85) {
          s.stage = 'transforming';
          s.stageStartTime = now;
          setStage('transforming');
        }
      } else if (s.stage === 'transforming') {
        // Stage 1 — The First Star: Last Point glows calmly & glides to screen center
        const t = clamp(elapsedSec / 0.95, 0, 1);
        const eased = easeInOutCubic(t);
        skyOpacity = 0.82 + eased * 0.18;
        starRevealFactor = 0;
        constellationRevealFactor = 0;
        apshanStarProgress = 0.02;
        apshanEdgeProgress = 0;
        anchorScreenX = originX + (viewW * 0.5 - originX) * eased;
        anchorScreenY = originY + (viewH * 0.5 - originY) * eased;
        s.camX = 0;
        s.camY = 0;
        s.zoom = 2.15;
        if (elapsedSec >= 0.95) {
          s.stage = 'revealing';
          s.stageStartTime = now;
          setStage('revealing');
        }
      } else if (s.stage === 'revealing') {
        // Quiet transition from Last Point into unmarked surrounding deep sky (Levels 4-5)
        const totalDuration = 1.95;
        const camT = easeInOutCubic(clamp(elapsedSec / totalDuration, 0, 1));
        skyOpacity = 1;
        s.camX = 0;
        s.camY = 0;
        s.zoom = 2.15 + (DEFAULT_EXPLORE_ZOOM - 2.15) * camT;

        apshanStarProgress = smoothstep(0.1, 1.35, elapsedSec);
        apshanEdgeProgress = 0;
        starRevealFactor = smoothstep(0.25, 1.65, elapsedSec);
        constellationRevealFactor = smoothstep(0.45, 1.85, elapsedSec);

        if (elapsedSec >= totalDuration) {
          s.stage = 'exploring';
          s.stageStartTime = now;
          s.camX = 0;
          s.camY = 0;
          s.zoom = DEFAULT_EXPLORE_ZOOM;
          setStage('exploring');
          if (!s.introTriggered && !s.introDismissed) {
            s.introTriggered = true;
            setShowIntroCaption(true);
          }
        }
      } else if (s.stage === 'returning') {
        const t = clamp(elapsedSec / 1.35, 0, 1);
        const eased = easeInOutCubic(t);
        const glideT = clamp(t / 0.65, 0, 1);
        const glideEased = easeInOutCubic(glideT);
        s.camX = s.returnStartCamX * (1 - glideEased);
        s.camY = s.returnStartCamY * (1 - glideEased);
        s.zoom = s.returnStartZoom + (1.85 - s.returnStartZoom) * glideEased;

        const settleT = clamp((t - 0.45) / 0.55, 0, 1);
        const settleEased = easeInOutCubic(settleT);
        anchorScreenX = viewW * 0.5 + (originX - viewW * 0.5) * settleEased;
        anchorScreenY = viewH * 0.5 + (originY - viewH * 0.5) * settleEased;

        starRevealFactor = 1 - smoothstep(0.1, 0.65, t);
        constellationRevealFactor = 1 - smoothstep(0, 0.48, t);
        apshanStarProgress = 1 - smoothstep(0.12, 0.62, t);
        s.deepTraceProgress *= 1 - smoothstep(0, 0.44, t);
        apshanEdgeProgress = s.deepTraceProgress;
        skyOpacity = 1 - smoothstep(0.55, 1, eased);

        if (elapsedSec >= 1.35) {
          onReturnCompleteRef.current();
          return;
        }
      } else {
        // 'exploring'
        // 1. Inertial panning when released
        if (!s.isDragging && s.targetCamX === null && !s.zoomAnchor) {
          if (Math.abs(s.velX) > 0.01 || Math.abs(s.velY) > 0.01) {
            s.camX += s.velX;
            s.camY += s.velY;
            const damping = Math.pow(0.915, dt * 60);
            s.velX *= damping;
            s.velY *= damping;
          } else {
            s.velX = 0;
            s.velY = 0;
          }
        }

        // 2. Smooth focus / waypoint camera interpolation
        if (s.targetCamX !== null && s.targetCamY !== null) {
          const factor = 1 - Math.pow(0.0008, dt);
          s.camX += (s.targetCamX - s.camX) * factor;
          s.camY += (s.targetCamY - s.camY) * factor;
          if (Math.hypot(s.targetCamX - s.camX, s.targetCamY - s.camY) < 0.35 / Math.max(0.1, s.zoom)) {
            s.camX = s.targetCamX;
            s.camY = s.targetCamY;
            s.targetCamX = null;
            s.targetCamY = null;
          }
        }

        // 3. Smooth zoom interpolation (with exact cursor anchoring!)
        if (s.targetZoom !== null) {
          const factor = 1 - Math.pow(0.0004, dt);
          const nextZoom = s.zoom + (s.targetZoom - s.zoom) * factor;
          s.zoom = nextZoom;

          if (s.zoomAnchor && s.targetCamX === null) {
            s.camX =
              s.zoomAnchor.worldX - (s.zoomAnchor.screenX - viewW * 0.5) / nextZoom;
            s.camY =
              s.zoomAnchor.worldY - (s.zoomAnchor.screenY - viewH * 0.5) / nextZoom;
          }

          if (Math.abs(s.targetZoom - s.zoom) < s.zoom * 0.0025) {
            s.zoom = s.targetZoom;
            if (s.zoomAnchor && s.targetCamX === null) {
              s.camX =
                s.zoomAnchor.worldX - (s.zoomAnchor.screenX - viewW * 0.5) / s.zoom;
              s.camY =
                s.zoomAnchor.worldY - (s.zoomAnchor.screenY - viewH * 0.5) / s.zoom;
            }
            s.targetZoom = null;
            s.zoomAnchor = null;
          }
        }

        // 4. Deep-Zoom Apshan Trace-Back Activation (reveals ONLY when zoomed in deeply over its region)
        const nextDeepTrace = isDeepApshanTraceActive(s.zoom, s.deepTraceActive);
        s.deepTraceActive = nextDeepTrace;
        const halfWorldW = viewW / (2 * s.zoom);
        const halfWorldH = viewH / (2 * s.zoom);
        const b = APSHAN_CONSTELLATION.bounds;
        const inView =
          b.maxX >= s.camX - halfWorldW &&
          b.minX <= s.camX + halfWorldW &&
          b.maxY >= s.camY - halfWorldH &&
          b.minY <= s.camY + halfWorldH;
        s.apshanInView = inView;
        if (nextDeepTrace && inView) {
          hasDiscoveredApshanRef.current = true;
          s.deepTraceProgress = reducedMotion
            ? 1
            : clamp(s.deepTraceProgress + dt / 0.85, 0, 1);
        } else {
          s.deepTraceProgress = reducedMotion
            ? 0
            : clamp(s.deepTraceProgress - dt / 0.36, 0, 1);
        }
        apshanEdgeProgress = s.deepTraceProgress;

        // 5. Auto-commit free-pan/zoom exploration milestone to history & explored overview
        if (
          s.pendingSettleCommit &&
          !s.isDragging &&
          s.targetCamX === null &&
          s.targetZoom === null &&
          Math.hypot(s.velX, s.velY) < 0.05 &&
          now - s.lastInteractionAt > 550
        ) {
          s.pendingSettleCommit = false;
          recordWaypoint(s.camX, s.camY, 'region');
          pushHistorySnapshot({
            camX: s.camX,
            camY: s.camY,
            zoom: s.zoom,
            selectedStar: inspectedStarRef.current,
            selectedConstellation: inspectedConstellationRef.current,
          });
        }
      }

      if (now - lastUiSyncTime > 100) {
        lastUiSyncTime = now;
        const nextPct = Math.round(s.zoom * 100);
        setZoomPercent((prev) => (prev === nextPct ? prev : nextPct));
        const lvl = getDetailLevelInfo(s.zoom);
        setDetailLabel((prev) => (prev.level === lvl.level ? prev : lvl));
        setIsDeepTraceActive((prev) =>
          prev === s.deepTraceActive ? prev : s.deepTraceActive,
        );
        setIsApshanInView((prev) =>
          prev === s.apshanInView ? prev : s.apshanInView,
        );
        const nextSector = formatWorldSector(s.camX, s.camY);
        setCurrentSector((prev) => (prev === nextSector ? prev : nextSector));
        if (hasDiscoveredApshanRef.current) {
          setHasDiscoveredApshan(true);
        }
        if (overviewOpenRef.current) {
          renderOverviewMap();
        }
      }

      // ---------------------------------------------------------------------
      // BEGIN RENDERING
      // ---------------------------------------------------------------------
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, viewW, viewH);

      // Layer 1: Deep celestial sky gradient
      ctx.save();
      ctx.globalAlpha = skyOpacity;
      const bgGrad = ctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.46,
        Math.min(viewW, viewH) * 0.05,
        viewW * 0.5,
        viewH * 0.5,
        Math.max(viewW, viewH) * 0.85,
      );
      bgGrad.addColorStop(0, '#0C142B');
      bgGrad.addColorStop(0.42, '#070C1D');
      bgGrad.addColorStop(1, '#040610');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();

      const useAnchorPos =
        s.stage === 'returning' || s.stage === 'transforming' || s.stage === 'last_light';
      const worldToScreenX = (wx: number) =>
        (wx - s.camX) * s.zoom + (useAnchorPos ? anchorScreenX : viewW * 0.5);
      const worldToScreenY = (wy: number) =>
        (wy - s.camY) * s.zoom + (useAnchorPos ? anchorScreenY : viewH * 0.5);

      const visibleChunks =
        starRevealFactor > 0.01
          ? getVisibleChunks(s.camX, s.camY, viewW, viewH, s.zoom)
          : [];

      // Layer 2: Soft cosmic nebula haze (sprite-cached drifting atmospheric depth)
      if (starRevealFactor > 0.02) {
        const driftX = reducedMotion ? 0 : Math.sin(now * 0.00009) * 14;
        const driftY = reducedMotion ? 0 : Math.cos(now * 0.00007) * 10;
        for (const chunk of visibleChunks) {
          for (const neb of chunk.nebulae) {
            const sx = worldToScreenX(neb.x) + driftX;
            const sy = worldToScreenY(neb.y) + driftY;
            const sr = neb.radius * s.zoom;
            if (sx + sr < -80 || sx - sr > viewW + 80 || sy + sr < -80 || sy - sr > viewH + 80) {
              continue;
            }
            const layerFade =
              chunk.layer === 'macro'
                ? smoothstep(0.02, 0.09, s.zoom) * (1 - smoothstep(1.2, 2.8, s.zoom) * 0.55)
                : smoothstep(0.16, 0.35, s.zoom);
            const alpha = neb.alpha * starRevealFactor * skyOpacity * layerFade;
            if (alpha <= 0.01) continue;
            const nebSprite = getNebulaSprite(neb.colorInner, neb.colorOuter);
            ctx.globalAlpha = alpha;
            ctx.drawImage(nebSprite, sx - sr, sy - sr, sr * 2, sr * 2);
          }
        }
        ctx.globalAlpha = 1;
      }

      // Layer 3: Multi-scale Constellation lines
      if (constellationRevealFactor > 0.01) {
        for (const chunk of visibleChunks) {
          for (const c of chunk.constellations) {
            const zoomFade = smoothstep(c.minZoom * 0.65, c.minZoom * 1.22, s.zoom);
            if (zoomFade <= 0.01) continue;

            // Gently attenuate macro super-constellation lines during ultra-close micro exploration
            const farFade =
              c.scaleLayer === 'macro'
                ? 1 - smoothstep(2.1, 4.8, s.zoom) * 0.55
                : 1;

            const isHovered = s.hoveredConstellationId === c.id;
            const isSelected = s.selectedConstellationId === c.id;
            const selAge = isSelected ? (now - s.selectedAt) / 1000 : 0;

            for (const edge of c.edges) {
              const x1 = worldToScreenX(edge.x1);
              const y1 = worldToScreenY(edge.y1);
              const x2 = worldToScreenX(edge.x2);
              const y2 = worldToScreenY(edge.y2);

              if (
                Math.max(x1, x2) < -40 ||
                Math.min(x1, x2) > viewW + 40 ||
                Math.max(y1, y2) < -40 ||
                Math.min(y1, y2) > viewH + 40
              ) {
                continue;
              }

              // Attenuate nearby constellation lines gently when deep Apshan trace-back is active,
              // so the revealed micro constellation reads clearly.
              let corridorDim = 1;
              if (s.deepTraceProgress > 0.01 && !isSelected && !isHovered) {
                const pad = 45;
                const b = APSHAN_CONSTELLATION.bounds;
                const mx = (edge.x1 + edge.x2) * 0.5;
                const my = (edge.y1 + edge.y2) * 0.5;
                const inCorridor =
                  (mx >= b.minX - pad && mx <= b.maxX + pad && my >= b.minY - pad && my <= b.maxY + pad) ||
                  (edge.x1 >= b.minX - pad && edge.x1 <= b.maxX + pad && edge.y1 >= b.minY - pad && edge.y1 <= b.maxY + pad) ||
                  (edge.x2 >= b.minX - pad && edge.x2 <= b.maxX + pad && edge.y2 >= b.minY - pad && edge.y2 <= b.maxY + pad);
                if (inCorridor) {
                  corridorDim = 1 - s.deepTraceProgress * 0.78;
                }
              }
              const traceContrastDim = (1 - s.deepTraceProgress * 0.34) * corridorDim;
              let lineAlpha =
                (c.scaleLayer === 'macro' ? 0.25 : c.scaleLayer === 'micro' ? 0.2 : 0.22) *
                zoomFade *
                farFade *
                traceContrastDim *
                constellationRevealFactor *
                skyOpacity;
              let lineWidth = c.scaleLayer === 'macro' ? 1.05 : 0.88;
              let strokeColor = 'rgba(182, 206, 246, 1)';

              if (isSelected) {
                const seqReveal = reducedMotion
                  ? 1
                  : smoothstep(edge.orderIndex * 0.14, edge.orderIndex * 0.14 + 0.35, selAge);
                lineAlpha =
                  (0.38 + 0.52 * seqReveal) *
                  zoomFade *
                  constellationRevealFactor *
                  skyOpacity;
                lineWidth = 1.4 + 0.4 * seqReveal;
                strokeColor = c.accentColor;
              } else if (isHovered) {
                lineAlpha = 0.65 * zoomFade * constellationRevealFactor * skyOpacity;
                lineWidth = 1.3;
                strokeColor = '#DCEBFF';
              }

              ctx.globalAlpha = lineAlpha;
              ctx.strokeStyle = strokeColor;
              ctx.lineWidth = lineWidth;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
            }
          }
        }
        ctx.globalAlpha = 1;
      }

      // Layer 4: Multi-scale LOD Stars
      if (starRevealFactor > 0.01) {
        const timeSec = now * 0.001;
        for (const chunk of visibleChunks) {
          for (const star of chunk.stars) {
            if (star.isLastPoint && (s.stage === 'last_light' || s.stage === 'transforming')) {
              continue;
            }
            const sx = worldToScreenX(star.x);
            const sy = worldToScreenY(star.y);
            if (sx < -44 || sx > viewW + 44 || sy < -44 || sy > viewH + 44) continue;

            // Smooth LOD entry based on star.minZoom
            const lodFade = star.isLastPoint
              ? 1
              : smoothstep(star.minZoom * 0.65, star.minZoom * 1.25, s.zoom);
            if (lodFade <= 0.01) continue;

            const isHovered = s.hoveredStarId === star.id;
            const isSelected = s.selectedStarId === star.id;
            const inHighlightedConstellation =
              star.constellationId !== undefined &&
              (star.constellationId === s.hoveredConstellationId ||
                star.constellationId === s.selectedConstellationId);

            // Scale-aware physical sizing (crisp at wide overview, refined & detailed up close)
            const zoomRadiusScale =
              star.tier === 'distant' || star.tier === 'micro'
                ? Math.pow(s.zoom, 0.22)
                : star.scaleLayer === 'macro'
                  ? Math.pow(s.zoom, 0.32)
                  : Math.pow(s.zoom, 0.38);

            const baseR = star.radius * clamp(zoomRadiusScale, 0.48, 2.15);
            const highlightBoost = isSelected
              ? 1.52
              : isHovered
                ? 1.35
                : inHighlightedConstellation
                  ? 1.16
                  : 1;
            const r = baseR * highlightBoost;

            const twinkle = reducedMotion
              ? 1
              : 0.78 + 0.22 * Math.sin(timeSec * star.twinkleSpeed + star.twinklePhase);

            const alpha = clamp(
              star.baseAlpha *
                twinkle *
                lodFade *
                starRevealFactor *
                skyOpacity *
                (isHovered || isSelected ? 1.22 : 1),
              0,
              1,
            );
            if (alpha <= 0.01) continue;

            // Radial glow halo (grows richer in Level 4-5 Close Exploration)
            const showHalo =
              star.tier === 'prominent' ||
              star.tier === 'luminous' ||
              isHovered ||
              isSelected ||
              star.isLastPoint ||
              (s.zoom > 1.85 && star.tier === 'medium');

            if (showHalo) {
              const closeDetailBoost = 1 + smoothstep(1.5, 5.5, s.zoom) * 0.42;
              const haloRadius =
                r *
                (star.isLastPoint ? 5.8 : isSelected ? 5.5 : isHovered ? 4.5 : 3.2) *
                closeDetailBoost;
              ctx.globalAlpha =
                alpha * (isHovered || isSelected ? 0.76 : star.tier === 'medium' ? 0.26 : 0.46);
              const haloSprite = getHaloSprite(star.glowColor);
              ctx.drawImage(
                haloSprite,
                sx - haloRadius,
                sy - haloRadius,
                haloRadius * 2,
                haloRadius * 2,
              );
            }

            // Diffraction optics for bright anchors & Close Exploration stars
            if (
              (star.hasRays && s.zoom > 0.22) ||
              (star.tier === 'prominent' && s.zoom > 2.4) ||
              isSelected ||
              star.isLastPoint
            ) {
              const rayLen = r * (star.isLastPoint ? 4.6 : isSelected ? 4.4 : 3.3);
              drawDiffractionRays(
                ctx,
                sx,
                sy,
                rayLen,
                alpha * (s.zoom > 2.4 ? 0.72 : 0.58),
                star.color,
                star.rayCount || 4,
              );
            }

            // Crisp luminous core
            ctx.globalAlpha = alpha;
            ctx.fillStyle = star.color;
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();

            // Selected star subtle focus reticle ring
            if (isSelected) {
              const ringPulse = reducedMotion ? 1 : 1 + 0.06 * Math.sin(timeSec * 2.1);
              ctx.globalAlpha = alpha * 0.65;
              ctx.strokeStyle = star.color;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.arc(sx, sy, (r + 8) * ringPulse, 0, Math.PI * 2);
              ctx.stroke();
            }

            // Permanent beacon ring around The Last Point origin star (0, 0)
            if (star.isLastPoint) {
              const breath = reducedMotion ? 1 : 1 + 0.08 * Math.sin(timeSec * 1.4);
              const ringR = Math.max(9, r * 3.1) * breath;
              ctx.globalAlpha = alpha * 0.48;
              ctx.strokeStyle = '#E8EDF6';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }
        ctx.globalAlpha = 1;
      }

      // Layer 4.25: Standalone Last Point Anchor Star at (0, 0)
      if (s.stage !== 'last_light' && s.stage !== 'transforming') {
        const sx = worldToScreenX(LAST_POINT_STAR.x);
        const sy = worldToScreenY(LAST_POINT_STAR.y);
        if (sx >= -80 && sx <= viewW + 80 && sy >= -80 && sy <= viewH + 80) {
          const timeSec = now * 0.001;
          const isHovered = s.hoveredStarId === LAST_POINT_STAR.id;
          const isSelected = s.selectedStarId === LAST_POINT_STAR.id;
          const baseR = LAST_POINT_STAR.radius * clamp(Math.pow(s.zoom, 0.32), 0.48, 2.15);
          const r = baseR * (isSelected ? 1.48 : isHovered ? 1.32 : 1);
          const twinkle = reducedMotion ? 1 : 0.84 + 0.16 * Math.sin(timeSec * LAST_POINT_STAR.twinkleSpeed);
          const alpha = clamp(LAST_POINT_STAR.baseAlpha * twinkle * skyOpacity, 0, 1);
          if (alpha > 0.01) {
            const closeDetailBoost = 1 + smoothstep(1.5, 5.5, s.zoom) * 0.42;
            const haloR = r * 5.6 * closeDetailBoost;
            ctx.globalAlpha = alpha * (isHovered || isSelected ? 0.78 : 0.52);
            const haloSprite = getHaloSprite(LAST_POINT_STAR.glowColor);
            ctx.drawImage(haloSprite, sx - haloR, sy - haloR, haloR * 2, haloR * 2);

            drawDiffractionRays(
              ctx,
              sx,
              sy,
              r * 4.6,
              alpha * (s.zoom > 2.4 ? 0.72 : 0.58),
              LAST_POINT_STAR.color,
              LAST_POINT_STAR.rayCount || 4,
            );

            ctx.globalAlpha = alpha;
            ctx.fillStyle = LAST_POINT_STAR.color;
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();

            if (isSelected) {
              const ringPulse = reducedMotion ? 1 : 1 + 0.06 * Math.sin(timeSec * 2.1);
              ctx.globalAlpha = alpha * 0.68;
              ctx.strokeStyle = LAST_POINT_STAR.color;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.arc(sx, sy, (r + 8) * ringPulse, 0, Math.PI * 2);
              ctx.stroke();
            }

            const breath = reducedMotion ? 1 : 1 + 0.08 * Math.sin(timeSec * 1.4);
            const ringR = Math.max(9, r * 3.1) * breath;
            ctx.globalAlpha = alpha * 0.52;
            ctx.strokeStyle = '#E8EDF6';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
      }

      // Layer 4.5: THE APSHAN CONSTELLATION (Blends naturally across wide/default zooms; traces ONLY at deep zoom)
      if (s.stage !== 'last_light' && s.stage !== 'transforming') {
        const timeSec = now * 0.001;
        const apshanLeft = worldToScreenX(APSHAN_CONSTELLATION.bounds.minX - 45);
        const apshanRight = worldToScreenX(APSHAN_CONSTELLATION.bounds.maxX + 45);
        const apshanTop = worldToScreenY(APSHAN_CONSTELLATION.bounds.minY - 45);
        const apshanBot = worldToScreenY(APSHAN_CONSTELLATION.bounds.maxY + 45);

        if (
          apshanRight >= -60 &&
          apshanLeft <= viewW + 60 &&
          apshanBot >= -60 &&
          apshanTop <= viewH + 60
        ) {
          const isApshanHovered =
            apshanEdgeProgress > 0.12 && s.hoveredConstellationId === APSHAN_CONSTELLATION_ID;
          const isApshanSelected =
            apshanEdgeProgress > 0.12 && s.selectedConstellationId === APSHAN_CONSTELLATION_ID;

          // 1. Delicate Deep-Zoom Trace-Back Filaments (strictly hidden across wider zoom levels)
          if (apshanEdgeProgress > 0.008) {
            const totalEdges = APSHAN_EDGES.length;
            const traceHead = apshanEdgeProgress * totalEdges;

            for (const edge of APSHAN_EDGES) {
              const startT = (edge.revealOrder / totalEdges) * 0.72;
              const segProg = smoothstep(startT, startT + 0.28, apshanEdgeProgress);
              if (segProg <= 0.01) continue;

              const x1 = worldToScreenX(edge.x1);
              const y1 = worldToScreenY(edge.y1);
              const targetX2 = worldToScreenX(edge.x2);
              const targetY2 = worldToScreenY(edge.y2);
              const x2 = x1 + (targetX2 - x1) * segProg;
              const y2 = y1 + (targetY2 - y1) * segProg;

              // Subtle leading glint strictly while tracing outward
              const tipProximity =
                !reducedMotion && apshanEdgeProgress < 0.98
                  ? Math.exp(-Math.pow((edge.revealOrder - traceHead) / 2.4, 2)) * 0.34
                  : 0;

              const baseLineAlpha =
                (0.5 +
                  tipProximity +
                  (isApshanSelected ? 0.26 : isApshanHovered ? 0.16 : 0)) *
                apshanEdgeProgress *
                skyOpacity;

              if (baseLineAlpha <= 0.01) continue;

              // Faint celestial chart glow
              ctx.globalAlpha = baseLineAlpha * 0.28;
              ctx.strokeStyle = '#9BB7E0';
              ctx.lineWidth = isApshanSelected ? 2.8 : 2.1;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();

              // Crisp hair-thin astrometric trace filament
              ctx.globalAlpha = clamp(baseLineAlpha, 0, 0.88);
              ctx.strokeStyle = tipProximity > 0.18 ? '#FBEBC2' : '#CFE3FF';
              ctx.lineWidth = isApshanSelected ? 1.3 : 1.0;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          }

          // 2. Micro-scale stars (optically indistinguishable from surrounding field stars until deep trace activates)
          for (const star of APSHAN_STARS) {
            const emerge = apshanStarProgress;
            if (emerge <= 0.01) continue;

            const lodFade = smoothstep(star.minZoom * 0.65, star.minZoom * 1.25, s.zoom);
            if (lodFade <= 0.01) continue;

            const sx = worldToScreenX(star.x);
            const sy = worldToScreenY(star.y);
            if (sx < -44 || sx > viewW + 44 || sy < -44 || sy > viewH + 44) continue;

            const isHovered = s.hoveredStarId === star.id;
            const isSelected = s.selectedStarId === star.id;

            // Identical scale-aware optical sizing formula to Layer 4 micro background stars
            const zoomScale =
              star.tier === 'micro'
                ? Math.pow(s.zoom, 0.22)
                : Math.pow(s.zoom, 0.34);
            const baseR = star.radius * clamp(zoomScale, 0.48, 2.15);
            const traceLuminanceBoost = 1 + apshanEdgeProgress * 0.16;
            const r =
              baseR *
              traceLuminanceBoost *
              (isSelected ? 1.48 : isHovered ? 1.32 : isApshanSelected ? 1.12 : 1);

            const twinkle = reducedMotion
              ? 1
              : 0.78 + 0.22 * Math.sin(timeSec * star.twinkleSpeed + star.twinklePhase);

            const alpha = clamp(
              star.baseAlpha *
                emerge *
                lodFade *
                twinkle *
                skyOpacity *
                (isHovered || isSelected ? 1.2 : 1),
              0,
              1,
            );
            if (alpha <= 0.01) continue;

            // Identical halo falloff to Layer 4 stars (no spotlight halo before trace)
            if (
              star.tier === 'prominent' ||
              isHovered ||
              isSelected ||
              (apshanEdgeProgress > 0.25 && star.isIntersection)
            ) {
              const closeDetailBoost = 1 + smoothstep(1.5, 5.5, s.zoom) * 0.42;
              const haloR =
                r *
                (isSelected ? 5.2 : isHovered ? 4.4 : 3.1) *
                closeDetailBoost;
              ctx.globalAlpha =
                alpha * (isHovered || isSelected ? 0.74 : 0.4);
              const haloSprite = getHaloSprite(star.glowColor);
              ctx.drawImage(haloSprite, sx - haloR, sy - haloR, haloR * 2, haloR * 2);
            }

            if (isSelected) {
              drawDiffractionRays(
                ctx,
                sx,
                sy,
                r * 4.2,
                alpha * 0.72,
                star.color,
                4,
              );
            }

            // Crisp luminous core
            ctx.globalAlpha = alpha;
            ctx.fillStyle = star.color;
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();

            // Astrometric trace node crosshair ring exclusively when deep zoom trace is active
            if (apshanEdgeProgress > 0.2 && star.isIntersection) {
              ctx.globalAlpha = alpha * apshanEdgeProgress * 0.34;
              ctx.strokeStyle = '#9BB7E0';
              ctx.lineWidth = 0.8;
              ctx.beginPath();
              ctx.arc(sx, sy, r + 4.2, 0, Math.PI * 2);
              ctx.stroke();
            }

            if (isSelected) {
              const ringPulse = reducedMotion ? 1 : 1 + 0.06 * Math.sin(timeSec * 2.1);
              ctx.globalAlpha = alpha * 0.68;
              ctx.strokeStyle = star.color;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.arc(sx, sy, (r + 8) * ringPulse, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;
        }
      }

      // Layer 5: Hero Transition Beacon for Phase 1 & Phase 2
      if (s.stage === 'last_light' || s.stage === 'transforming') {
        const isPhase1 = s.stage === 'last_light';
        const pT = isPhase1
          ? clamp(elapsedSec / 0.9, 0, 1)
          : clamp(elapsedSec / 1.1, 0, 1);

        const pulseRadius = isPhase1
          ? 8 + easeOutCubic(pT) * 58
          : 12 + easeOutCubic(pT) * 86;
        const pulseAlpha = isPhase1 ? (1 - pT) * 0.65 : (1 - pT) * 0.42;

        ctx.save();
        ctx.globalAlpha = pulseAlpha;
        ctx.strokeStyle = '#EEF2FA';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(anchorScreenX, anchorScreenY, pulseRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const haloR = isPhase1 ? 26 + pT * 18 : 42 + pT * 12;
        ctx.save();
        ctx.globalAlpha = isPhase1 ? 0.55 + pT * 0.35 : 0.9;
        const g = ctx.createRadialGradient(
          anchorScreenX,
          anchorScreenY,
          0,
          anchorScreenX,
          anchorScreenY,
          haloR,
        );
        g.addColorStop(0, '#FFFFFF');
        g.addColorStop(0.32, 'rgba(226, 234, 248, 0.72)');
        g.addColorStop(1, 'rgba(226, 234, 248, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(anchorScreenX, anchorScreenY, haloR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (!isPhase1) {
          drawDiffractionRays(
            ctx,
            anchorScreenX,
            anchorScreenY,
            14 + pT * 24,
            easeOutCubic(pT) * 0.8,
            '#F6F8FC',
            4,
          );

          for (const pt of s.particles) {
            const dist = easeOutCubic(pT) * pt.speed * 1.45;
            const px = anchorScreenX + Math.cos(pt.angle) * dist;
            const py = anchorScreenY + Math.sin(pt.angle) * dist;
            ctx.save();
            ctx.globalAlpha = pt.alpha * (1 - pT * 0.75);
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(px, py, pt.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        ctx.save();
        ctx.fillStyle = '#F6F8FC';
        ctx.beginPath();
        ctx.arc(
          anchorScreenX,
          anchorScreenY,
          isPhase1 ? 5.5 + pT * 1.5 : 7 - pT * 1.2,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();
      }

      // Layer 6: Selection Ripple Effects
      if (s.ripples.length > 0) {
        const nextRipples: RippleEffect[] = [];
        for (const rp of s.ripples) {
          const age = (now - rp.startTime) / 1000;
          if (age >= 1.15) continue;
          nextRipples.push(rp);
          const sx = worldToScreenX(rp.worldX);
          const sy = worldToScreenY(rp.worldY);
          const r = 6 + easeOutCubic(age / 1.15) * 62;
          ctx.save();
          ctx.globalAlpha = (1 - age / 1.15) * 0.65;
          ctx.strokeStyle = rp.color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        s.ripples = nextRipples;
      }

      // Layer 7: Ultra-rare distant shooting star
      if (!reducedMotion && s.stage === 'exploring') {
        if (!s.shootingStar && now >= s.nextShootingStarAt) {
          const startX = viewW * (0.18 + Math.random() * 0.64);
          const startY = viewH * (0.12 + Math.random() * 0.35);
          const angle = 0.32 + Math.random() * 0.45;
          const speed = 340 + Math.random() * 140;
          s.shootingStar = {
            x: startX,
            y: startY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0,
            maxLife: 0.78,
          };
          s.nextShootingStarAt = now + 15000 + Math.random() * 11000;
        }
        if (s.shootingStar) {
          const st = s.shootingStar;
          st.life += dt;
          st.x += st.vx * dt;
          st.y += st.vy * dt;
          if (st.life >= st.maxLife) {
            s.shootingStar = null;
          } else {
            const fade = Math.sin((st.life / st.maxLife) * Math.PI);
            const tailX = st.x - st.vx * 0.14;
            const tailY = st.y - st.vy * 0.14;
            ctx.save();
            ctx.globalAlpha = fade * 0.52;
            const lg = ctx.createLinearGradient(tailX, tailY, st.x, st.y);
            lg.addColorStop(0, 'rgba(220,235,255,0)');
            lg.addColorStop(1, 'rgba(244,248,255,0.95)');
            ctx.strokeStyle = lg;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(st.x, st.y);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Layer 8: Subtle directional beacon toward The Last Point (0, 0) when offscreen
      if (s.stage === 'exploring') {
        const ox = worldToScreenX(0);
        const oy = worldToScreenY(0);
        if (ox < 12 || ox > viewW - 12 || oy < 12 || oy > viewH - 12) {
          const angle = Math.atan2(oy - viewH * 0.5, ox - viewW * 0.5);
          const margin = 22;
          const maxRx = viewW * 0.5 - margin;
          const maxRy = viewH * 0.5 - margin;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const scaleEdge = Math.min(
            Math.abs(cos) > 1e-4 ? maxRx / Math.abs(cos) : Infinity,
            Math.abs(sin) > 1e-4 ? maxRy / Math.abs(sin) : Infinity,
          );
          const bx = viewW * 0.5 + cos * scaleEdge;
          const by = viewH * 0.5 + sin * scaleEdge;
          ctx.save();
          ctx.globalAlpha = 0.52;
          ctx.strokeStyle = '#DCEBFF';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
      const isTraceAnimating = (s.deepTraceActive && s.apshanInView)
        ? s.deepTraceProgress < 0.995
        : s.deepTraceProgress > 0.005;
      const isActiveMotion =
        s.stage !== 'exploring' ||
        s.isDragging ||
        s.targetCamX !== null ||
        s.targetZoom !== null ||
        Math.abs(s.velX) > 0.01 ||
        Math.abs(s.velY) > 0.01 ||
        s.ripples.length > 0 ||
        s.shootingStar !== null ||
        isTraceAnimating ||
        s.pendingSettleCommit;

      if (isActiveMotion) {
        animationFrameId = window.requestAnimationFrame(renderFrame);
      } else {
        idleTimerId = window.setTimeout(() => {
          idleTimerId = 0;
          animationFrameId = window.requestAnimationFrame(renderFrame);
        }, 95);
      }
    };

    const wakeLoop = () => {
      if (idleTimerId) {
        window.clearTimeout(idleTimerId);
        idleTimerId = 0;
        if (!animationFrameId) {
          lastFrameTime = performance.now();
          animationFrameId = window.requestAnimationFrame(renderFrame);
        }
      }
    };

    window.addEventListener('pointerdown', wakeLoop, { passive: true });
    window.addEventListener('wheel', wakeLoop, { passive: true });
    window.addEventListener('keydown', wakeLoop, { passive: true });
    canvas.addEventListener('pointermove', wakeLoop, { passive: true });
    canvas.addEventListener('touchstart', wakeLoop, { passive: true });

    animationFrameId = window.requestAnimationFrame(renderFrame);

    return () => {
      if (idleTimerId) window.clearTimeout(idleTimerId);
      if (animationFrameId) window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener('pointerdown', wakeLoop);
      window.removeEventListener('wheel', wakeLoop);
      window.removeEventListener('keydown', wakeLoop);
      canvas.removeEventListener('pointermove', wakeLoop);
      canvas.removeEventListener('touchstart', wakeLoop);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [
    originPoint,
    pushHistorySnapshot,
    recordWaypoint,
    reducedMotion,
  ]);

  // -------------------------------------------------------------------------
  // POINTER, WHEEL (CURSOR-ANCHORED), DOUBLE-CLICK/TAP & PINCH HANDLERS
  // -------------------------------------------------------------------------
  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const s = simRef.current;
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    return {
      x: (clientX - viewW * 0.5) / s.zoom + s.camX,
      y: (clientY - viewH * 0.5) / s.zoom + s.camY,
    };
  }, []);

  const inspectAtScreenPoint = useCallback(
    (clientX: number, clientY: number, isClickOrTap: boolean) => {
      const s = simRef.current;
      if (s.stage !== 'exploring') return;
      const world = screenToWorld(clientX, clientY);
      const visible = getVisibleChunks(
        s.camX,
        s.camY,
        window.innerWidth,
        window.innerHeight,
        s.zoom,
      );
      const hit = findNearestInteractiveStar(world.x, world.y, s.zoom, visible);

      if (hit) {
        const allowApshanReveal = s.deepTraceActive || s.zoom >= DEEP_TRACE_ENTER_ZOOM;
        const maskedConstellation =
          hit.constellation?.id === APSHAN_CONSTELLATION_ID && !allowApshanReveal
            ? undefined
            : hit.constellation;

        if (isClickOrTap) {
          applyFocusStar(hit.star, maskedConstellation, true, true);
        } else {
          s.hoveredStarId = hit.star.id;
          s.hoveredConstellationId = maskedConstellation?.id || null;
          setHoveredDescriptor(formatStarDescriptor(hit.star, allowApshanReveal));
        }
      } else if (isClickOrTap) {
        s.selectedStarId = null;
        s.selectedConstellationId = null;
        s.focusMode = 'none';
        setFocusMode('none');
        setInspectedStar(null);
        setInspectedConstellation(null);
      } else {
        s.hoveredStarId = null;
        s.hoveredConstellationId = null;
        setHoveredDescriptor(null);
      }
    },
    [applyFocusStar, screenToWorld],
  );

  const zoomTowardScreenPoint = useCallback(
    (clientX: number, clientY: number, factor: number) => {
      const s = simRef.current;
      if (s.stage !== 'exploring') return;
      dismissIntroEarly();
      interruptManualControl();

      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      const worldX = (clientX - viewW * 0.5) / s.zoom + s.camX;
      const worldY = (clientY - viewH * 0.5) / s.zoom + s.camY;
      const baseTarget = s.targetZoom ?? s.zoom;
      const nextZoom = clamp(baseTarget * factor, MIN_ZOOM, MAX_ZOOM);

      s.zoomAnchor = {
        worldX,
        worldY,
        screenX: clientX,
        screenY: clientY,
      };
      s.targetZoom = nextZoom;
      s.pendingSettleCommit = true;
      s.lastInteractionAt = performance.now();
    },
    [dismissIntroEarly, interruptManualControl],
  );

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    interruptManualControl();
    s.isDragging = true;
    s.dragMoved = false;
    s.lastPointerX = e.clientX;
    s.lastPointerY = e.clientY;
    s.velX = 0;
    s.velY = 0;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;

    if (s.isDragging) {
      const dx = e.clientX - s.lastPointerX;
      const dy = e.clientY - s.lastPointerY;
      if (Math.hypot(dx, dy) > 3) {
        s.dragMoved = true;
        dismissIntroEarly();
      }
      const speedMult = e.shiftKey ? 1.35 : 1;
      const worldDx = (-dx * speedMult) / s.zoom;
      const worldDy = (-dy * speedMult) / s.zoom;
      s.camX += worldDx;
      s.camY += worldDy;
      s.velX = worldDx * 0.72;
      s.velY = worldDy * 0.72;
      s.lastPointerX = e.clientX;
      s.lastPointerY = e.clientY;
      s.pendingSettleCommit = true;
      s.lastInteractionAt = performance.now();
      return;
    }

    inspectAtScreenPoint(e.clientX, e.clientY, false);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (!s.isDragging) return;
    const wasClick = !s.dragMoved;
    s.isDragging = false;
    if (wasClick) {
      inspectAtScreenPoint(e.clientX, e.clientY, true);
    } else {
      s.pendingSettleCommit = true;
      s.lastInteractionAt = performance.now();
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    zoomTowardScreenPoint(e.clientX, e.clientY, 1.9);
  };

  // Non-passive wheel listener for cursor-anchored smooth mouse wheel & trackpad pinch
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = simRef.current;
      if (s.stage !== 'exploring') return;
      dismissIntroEarly();
      interruptManualControl();

      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      const worldX = (e.clientX - viewW * 0.5) / s.zoom + s.camX;
      const worldY = (e.clientY - viewH * 0.5) / s.zoom + s.camY;

      const sensitivity = e.ctrlKey ? 0.0085 : 0.00145;
      const factor = Math.exp(-e.deltaY * sensitivity);
      const baseZoom = s.targetZoom ?? s.zoom;
      const nextZoom = clamp(baseZoom * factor, MIN_ZOOM, MAX_ZOOM);

      s.zoomAnchor = {
        worldX,
        worldY,
        screenX: e.clientX,
        screenY: e.clientY,
      };
      s.targetZoom = nextZoom;
      s.pendingSettleCommit = true;
      s.lastInteractionAt = performance.now();
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [dismissIntroEarly, interruptManualControl]);

  // Touch drag, double-tap & pinch-to-zoom handlers
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    interruptManualControl();
    s.targetZoom = null;

    for (let i = 0; i < e.changedTouches.length; i += 1) {
      const t = e.changedTouches[i];
      s.activeTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    if (s.activeTouches.size === 1) {
      const first = e.touches[0];
      s.isDragging = true;
      s.dragMoved = false;
      s.lastPointerX = first.clientX;
      s.lastPointerY = first.clientY;
      s.velX = 0;
      s.velY = 0;
    } else if (s.activeTouches.size >= 2) {
      s.isDragging = false;
      const pts = Array.from(s.activeTouches.values());
      s.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      s.pinchStartZoom = s.zoom;
      s.lastPointerX = (pts[0].x + pts[1].x) * 0.5;
      s.lastPointerY = (pts[0].y + pts[1].y) * 0.5;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    for (let i = 0; i < e.changedTouches.length; i += 1) {
      const t = e.changedTouches[i];
      s.activeTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }

    if (s.activeTouches.size === 1) {
      const only = Array.from(s.activeTouches.values())[0];
      const dx = only.x - s.lastPointerX;
      const dy = only.y - s.lastPointerY;
      if (Math.hypot(dx, dy) > 6) {
        s.dragMoved = true;
        dismissIntroEarly();
      }
      const worldDx = -dx / s.zoom;
      const worldDy = -dy / s.zoom;
      s.camX += worldDx;
      s.camY += worldDy;
      s.velX = worldDx * 0.72;
      s.velY = worldDy * 0.72;
      s.lastPointerX = only.x;
      s.lastPointerY = only.y;
      s.pendingSettleCommit = true;
      s.lastInteractionAt = performance.now();
    } else if (s.activeTouches.size >= 2) {
      dismissIntroEarly();
      const pts = Array.from(s.activeTouches.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;

      // Preserve world coordinate under previous midpoint while adjusting zoom to new midpoint
      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      const worldMidX = (s.lastPointerX - viewW * 0.5) / s.zoom + s.camX;
      const worldMidY = (s.lastPointerY - viewH * 0.5) / s.zoom + s.camY;

      if (s.pinchStartDist > 10) {
        const nextZoom = clamp(
          s.pinchStartZoom * (dist / s.pinchStartDist),
          MIN_ZOOM,
          MAX_ZOOM,
        );
        s.zoom = nextZoom;
        s.camX = worldMidX - (midX - viewW * 0.5) / nextZoom;
        s.camY = worldMidY - (midY - viewH * 0.5) / nextZoom;
      }
      s.lastPointerX = midX;
      s.lastPointerY = midY;
      s.pendingSettleCommit = true;
      s.lastInteractionAt = performance.now();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    for (let i = 0; i < e.changedTouches.length; i += 1) {
      const t = e.changedTouches[i];
      s.activeTouches.delete(t.identifier);
    }
    if (s.activeTouches.size === 0) {
      const wasTap = !s.dragMoved && e.changedTouches.length === 1;
      s.isDragging = false;
      if (wasTap && s.stage === 'exploring') {
        const tap = e.changedTouches[0];
        const now = performance.now();
        const dtTap = now - s.lastTapTime;
        const distTap = Math.hypot(tap.clientX - s.lastTapX, tap.clientY - s.lastTapY);

        if (dtTap < 310 && distTap < 34) {
          // Double-tap zooms cleanly toward tapped coordinate
          s.lastTapTime = 0;
          zoomTowardScreenPoint(tap.clientX, tap.clientY, 1.9);
        } else {
          s.lastTapTime = now;
          s.lastTapX = tap.clientX;
          s.lastTapY = tap.clientY;
          inspectAtScreenPoint(tap.clientX, tap.clientY, true);
        }
      } else {
        s.pendingSettleCommit = true;
        s.lastInteractionAt = performance.now();
      }
    } else if (s.activeTouches.size === 1) {
      const rem = Array.from(s.activeTouches.values())[0];
      s.lastPointerX = rem.x;
      s.lastPointerY = rem.y;
      s.isDragging = true;
      s.dragMoved = true;
    }
  };

  const handleOverviewClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const s = simRef.current;
    const size = 148;
    const pts = exploredWaypointsRef.current;
    let maxExtent = Math.max(
      950,
      Math.hypot(s.camX, s.camY) + Math.max(window.innerWidth, window.innerHeight) / (2 * s.zoom),
    );
    for (const p of pts) {
      maxExtent = Math.max(maxExtent, Math.hypot(p.x, p.y) * 1.18);
    }
    const centerX = s.camX * 0.25;
    const centerY = s.camY * 0.25;
    const mapRadius = size * 0.5 - 8;
    const scale = mapRadius / maxExtent;

    const clickX = ((e.clientX - rect.left) / rect.width) * size;
    const clickY = ((e.clientY - rect.top) / rect.height) * size;
    const targetX = (clickX - size * 0.5) / scale + centerX;
    const targetY = (clickY - size * 0.5) / scale + centerY;

    s.velX = 0;
    s.velY = 0;
    s.zoomAnchor = null;
    s.targetCamX = targetX;
    s.targetCamY = targetY;
    pushHistorySnapshot({
      camX: targetX,
      camY: targetY,
      zoom: s.zoom,
      selectedStar: inspectedStar,
      selectedConstellation: inspectedConstellation,
    });
  };

  const isApshanRevealed =
    isDeepTraceActive &&
    (isApshanInView || inspectedConstellation?.id === APSHAN_CONSTELLATION_ID);

  const activeCaptionText = inspectedStar
    ? `${formatStarDescriptor(inspectedStar, isApshanRevealed)}${
        inspectedConstellation &&
        inspectedConstellation.id !== APSHAN_CONSTELLATION_ID
          ? ` · Constellation (${inspectedConstellation.starIds.length})`
          : ''
      }`
    : inspectedConstellation?.id === APSHAN_CONSTELLATION_ID && isApshanRevealed
      ? `The Apshan Constellation · ${inspectedConstellation.starIds.length} stars`
      : hoveredDescriptor;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Beyond the Last Point — Interactive Constellation Sky"
      data-stage={stage}
      data-detail-level={detailLabel.level}
      data-apshan-trace={isApshanRevealed ? 'revealed' : 'hidden'}
      className="fixed inset-0 z-50 overflow-hidden overscroll-none select-none"
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          simRef.current.isDragging = false;
          simRef.current.hoveredStarId = null;
          simRef.current.hoveredConstellationId = null;
          setHoveredDescriptor(null);
        }}
        onDoubleClick={handleDoubleClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className={`block w-full h-full touch-none ${
          stage === 'exploring'
            ? hoveredDescriptor
              ? 'cursor-pointer'
              : 'cursor-grab active:cursor-grabbing'
            : 'cursor-default'
        }`}
      />

          {/* Brief Intro Title Overlay — fades away smoothly */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-16 sm:top-20 flex flex-col items-center text-center px-6 transition-all duration-1000 ${
          showIntroCaption && stage === 'exploring'
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 -translate-y-2'
        }`}
      >
        <p className="font-mono text-[8.5px] sm:text-xs tracking-[0.2em] sm:tracking-[0.28em] text-[#D8E1F0]/85 uppercase">
          BEYOND THE LAST POINT
        </p>
        <p className="font-serif italic text-[11px] sm:text-xl text-[#E9EEF7]/80 mt-1 sm:mt-2 max-w-md">
          Where the dated record closes, a quiet night sky stays open to wander through.
        </p>
      </div>

      {/* Minimal Floating Exploration Interface */}
      {stage === 'exploring' && (
        <>
          {/* Top Bar: Return, Exploration History, Overview Toggle & Scale Readout */}
          <div className="fixed top-[max(0.5rem,env(safe-area-inset-top))] left-2 right-2 sm:top-5 sm:left-6 sm:right-6 z-10 flex items-center justify-between gap-1.5 sm:gap-2 pointer-events-none">
            <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto min-w-0">
              <button
                type="button"
                onClick={beginReturnToTimeline}
                aria-label="Return to Timeline"
                className="inline-flex items-center gap-1 px-2 sm:px-3 py-1 sm:py-2 min-h-[24px] sm:min-h-[40px] rounded-[4px] border border-[#CBD5E1]/20 bg-[#080E20]/86 text-[9.5px] sm:text-xs text-[#E2E8F0] hover:bg-[#131E3B]/92 hover:border-[#E2E8F0]/40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span className="sm:hidden">Timeline</span>
                <span className="hidden sm:inline">Return to Timeline</span>
              </button>

              <div className="flex items-center rounded-[4px] border border-[#CBD5E1]/20 bg-[#080E20]/86 overflow-hidden">
                <button
                  type="button"
                  onClick={() => navigateHistory(-1)}
                  disabled={!historyMeta.canBack}
                  aria-label="Back to previous view"
                  title="Back to previous view"
                  className="p-1 sm:p-2.5 min-h-[24px] min-w-[24px] sm:min-h-[40px] sm:min-w-[38px] flex items-center justify-center text-[#E2E8F0] hover:bg-[#131E3B]/90 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
                <span className="w-px h-3 sm:h-4 bg-[#CBD5E1]/15" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => navigateHistory(1)}
                  disabled={!historyMeta.canForward}
                  aria-label="Forward to next view"
                  title="Forward to next view"
                  className="p-1 sm:p-2.5 min-h-[24px] min-w-[24px] sm:min-h-[40px] sm:min-w-[38px] flex items-center justify-center text-[#E2E8F0] hover:bg-[#131E3B]/90 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
              <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 sm:py-2 min-h-[24px] sm:min-h-[40px] rounded-[4px] border border-[#CBD5E1]/15 bg-[#080E20]/84 text-[9.5px] sm:text-[11px] font-mono text-[#CBD5E1]/85 whitespace-nowrap">
                <span className="text-[#93C5FD] tabular-nums">L{detailLabel.level}</span>
                <span className="hidden md:inline text-[#CBD5E1]/40">·</span>
                <span className="hidden md:inline">{detailLabel.label}</span>
                <span className="text-[#CBD5E1]/40">·</span>
                <span className="tabular-nums">{zoomPercent}%</span>
                {isApshanRevealed && (
                  <>
                    <span className="hidden sm:inline text-[#CBD5E1]/40">·</span>
                    <span className="hidden sm:inline text-[#FBEBC2]">Trace Revealed</span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setHintsOpen((v) => {
                    const next = !v;
                    if (next) setOverviewOpen(false);
                    return next;
                  });
                }}
                aria-expanded={hintsOpen}
                aria-label="Toggle exploration hints"
                title="Region hints for finding the hidden constellation"
                className={`inline-flex items-center gap-1 px-2 sm:px-3 py-1 sm:py-2 min-h-[24px] sm:min-h-[40px] rounded-[4px] border text-[9.5px] sm:text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  hintsOpen
                    ? 'border-[#FBEBC2]/50 bg-[#1B2749]/92 text-[#FFF8E7]'
                    : 'border-[#CBD5E1]/20 bg-[#080E20]/86 text-[#E2E8F0] hover:bg-[#131E3B]/92'
                }`}
              >
                <HelpCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Hints</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOverviewOpen((v) => {
                    const next = !v;
                    if (next) setHintsOpen(false);
                    return next;
                  });
                }}
                aria-expanded={overviewOpen}
                aria-label="Toggle explored sky overview"
                title="Toggle explored sky overview"
                className={`inline-flex items-center gap-1 px-2 sm:px-3 py-1 sm:py-2 min-h-[24px] sm:min-h-[40px] rounded-[4px] border text-[9.5px] sm:text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  overviewOpen
                    ? 'border-[#93C5FD]/50 bg-[#172549]/92 text-[#F1F5F9]'
                    : 'border-[#CBD5E1]/20 bg-[#080E20]/86 text-[#E2E8F0] hover:bg-[#131E3B]/92'
                }`}
              >
                <MapIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Overview</span>
              </button>
            </div>
          </div>

          {/* Optional Field Hints Popover (subtle manual exploration clues, no auto-jump) */}
          {hintsOpen && (
            <div className="fixed top-[max(2.5rem,calc(env(safe-area-inset-top)+2.15rem))] right-2 sm:top-18 sm:right-6 z-20 w-[238px] sm:w-[272px] p-2.5 sm:p-3.5 rounded-[6px] sm:rounded-[8px] border border-[#CBD5E1]/20 bg-[#070B1A]/94 shadow-xl text-left">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#CBD5E1]/12">
                <span className="font-mono text-[9px] sm:text-[10px] tracking-[0.14em] uppercase text-[#FBEBC2]/90">
                  Exploration Hints
                </span>
                <button
                  type="button"
                  onClick={() => setHintsOpen(false)}
                  aria-label="Close hints"
                  className="text-[#94A3B8] hover:text-[#E2E8F0] p-0.5 min-w-[20px] min-h-[20px] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between font-mono text-[8.5px] sm:text-[10px] text-[#94A3B8]">
                <span>Current</span>
                <span className="text-[#DCEBFF] tabular-nums">{currentSector}</span>
              </div>

              {hasDiscoveredApshan ? (
                <p className="mt-2.5 text-[10.5px] sm:text-xs leading-relaxed text-[#E2E8F0]/90 font-serif italic">
                  You found the hidden arc inside {APSHAN_SECTOR_LABEL}. Zoom in to Level 2 (375%+) whenever you wish to see its lines again.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2 text-[10px] sm:text-[11.5px] leading-relaxed text-[#DCE4F0]/90">
                  <div>
                    <p className="font-mono text-[8px] sm:text-[9px] uppercase tracking-[0.12em] text-[#93C5FD]/85">
                      1 · Direction
                    </p>
                    <p className="mt-0.5">
                      Drift upward and to the right of The Last Point, toward the northeast sky.
                    </p>
                  </div>

                  {hintStep >= 2 && (
                    <div>
                      <p className="font-mono text-[8px] sm:text-[9px] uppercase tracking-[0.12em] text-[#93C5FD]/85">
                        2 · Region
                      </p>
                      <p className="mt-0.5">
                        Search inside <span className="font-mono text-[#FBEBC2]">{APSHAN_SECTOR_LABEL}</span>, just beyond the upper-right edge of the starting view.
                      </p>
                    </div>
                  )}

                  {hintStep >= 3 && (
                    <div>
                      <p className="font-mono text-[8px] sm:text-[9px] uppercase tracking-[0.12em] text-[#93C5FD]/85">
                        3 · Depth
                      </p>
                      <p className="mt-0.5">
                        The pattern stays faint from afar. Once there, zoom in deeply to <span className="font-mono text-[#FBEBC2]">Level 2 (375%+)</span> to trace the lines.
                      </p>
                    </div>
                  )}

                  {hintStep < 3 && (
                    <button
                      type="button"
                      onClick={() => setHintStep((s) => (s === 1 ? 2 : 3))}
                      className="mt-1 inline-flex items-center px-2 py-1 rounded-[4px] border border-[#CBD5E1]/20 bg-[#0F1936]/90 font-mono text-[8.5px] sm:text-[9.5px] uppercase tracking-[0.08em] text-[#DCEBFF] hover:bg-[#192852] transition-colors cursor-pointer"
                    >
                      {hintStep === 1 ? 'Reveal region hint' : 'Reveal depth hint'}
                    </button>
                  )}

                  {currentSector === APSHAN_SECTOR_LABEL && !isDeepTraceActive && (
                    <p className="pt-1.5 border-t border-[#CBD5E1]/12 font-serif italic text-[10px] sm:text-[11px] text-[#FBEBC2]/90">
                      You are in the right sector — zoom in closer (375%+) to reveal it.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Optional Compact Circular Explored-Region Overview */}
          {overviewOpen && (
            <div className="fixed top-[max(2.5rem,calc(env(safe-area-inset-top)+2.15rem))] right-2 sm:top-18 sm:right-6 z-20 p-1.5 sm:p-2.5 rounded-[6px] sm:rounded-[8px] border border-[#CBD5E1]/20 bg-[#070B1A]/92 shadow-xl flex flex-col items-center gap-1 sm:gap-1.5">
              <div className="w-full flex items-center justify-between px-0.5 sm:px-1">
                <span className="font-mono text-[8px] sm:text-[10px] tracking-[0.1em] sm:tracking-[0.12em] uppercase text-[#94A3B8]">
                  Explored Region
                </span>
                <button
                  type="button"
                  onClick={() => setOverviewOpen(false)}
                  aria-label="Close overview"
                  className="text-[#94A3B8] hover:text-[#E2E8F0] p-0.5 sm:p-1 min-w-[20px] min-h-[20px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
              <canvas
                ref={overviewCanvasRef}
                onClick={handleOverviewClick}
                title="Click to jump to explored region"
                className="w-[78px] h-[78px] sm:w-[148px] sm:h-[148px] rounded-full border border-[#CBD5E1]/20 cursor-crosshair"
              />
              <span className="font-mono text-[8px] sm:text-[10px] text-[#94A3B8]/80 tabular-nums">
                {currentSector} · Tap to pan
              </span>
            </div>
          )}

          {/* Subtle Dedication Label — visible ONLY once deep-zoom trace reveals Apshan in view */}
          {isApshanRevealed && (
              <div className="pointer-events-none fixed top-[max(2.75rem,calc(env(safe-area-inset-top)+2.25rem))] sm:top-24 inset-x-0 z-10 flex justify-center px-2.5 sm:px-3">
                <div className="px-2.5 py-1.5 sm:px-5 sm:py-3 rounded-[5px] sm:rounded-[6px] border border-[#DCEBFF]/20 bg-[#070C1D]/88 text-center shadow-lg max-w-[88vw]">
                  <p className="font-mono text-[8.5px] sm:text-xs tracking-[0.16em] sm:tracking-[0.26em] text-[#EEF4FF] uppercase">
                    THE APSHAN CONSTELLATION
                  </p>
                  <p className="font-serif italic text-[9.5px] sm:text-sm text-[#D8E1F0]/85 mt-0.5 sm:mt-1">
                    A quiet arc of stars mapped in his name inside the deep sky.
                  </p>
                </div>
              </div>
            )}

          {/* Unobtrusive Focus / Hover Micro-Indicator */}
          {(activeCaptionText || focusMode !== 'none') && (
            <div className="pointer-events-none fixed bottom-[max(3rem,calc(env(safe-area-inset-bottom)+2.65rem))] sm:bottom-20 inset-x-0 z-10 flex justify-center px-2.5 sm:px-3">
              <div className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 rounded-[4px] border border-[#CBD5E1]/20 bg-[#080E20]/88 max-w-[92vw]">
                <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-[#DCEBFF] shrink-0" />
                <p className="font-mono text-[9px] sm:text-[11px] tracking-[0.03em] sm:tracking-[0.04em] text-[#DCE6F7]/95 truncate">
                  {activeCaptionText || 'Focused View'}
                </p>
                {focusMode !== 'none' && (
                  <button
                    type="button"
                    onClick={handleExploreFreely}
                    className="text-[8.5px] sm:text-[10px] font-mono uppercase tracking-[0.08em] text-[#93C5FD] hover:text-[#E2E8F0] pl-1.5 border-l border-[#CBD5E1]/20 cursor-pointer whitespace-nowrap"
                  >
                    Release
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Minimal Floating Navigation Control Bar (single-row scrollable on phones to keep sky clear) */}
          <div className="fixed bottom-[max(0.45rem,env(safe-area-inset-bottom))] inset-x-0 z-10 flex justify-center px-2 pointer-events-none">
            <div
              role="toolbar"
              aria-label="Constellation Navigation Controls"
              className="pointer-events-auto flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-1 sm:gap-1.5 px-1 sm:px-2 py-1 sm:py-1.5 rounded-[5px] sm:rounded-[6px] border border-[#CBD5E1]/20 bg-[#070C1E]/88 shadow-lg w-fit max-w-full overflow-x-auto"
            >
              {/* Zoom - / + */}
              <div className="flex items-center rounded-[4px] border border-[#CBD5E1]/15 bg-[#0D1630]/75 overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepZoom(0.72)}
                  aria-label="Zoom out"
                  title="Zoom Out (-)"
                  className="p-1 sm:p-2 min-h-[24px] min-w-[24px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center text-[#E2E8F0] hover:bg-[#19284E] transition-colors cursor-pointer"
                >
                  <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
                <span className="px-1 sm:px-1.5 font-mono text-[8.5px] sm:text-[11px] tabular-nums text-[#CBD5E1]/80 select-none">
                  {zoomPercent}%
                </span>
                <button
                  type="button"
                  onClick={() => stepZoom(1.38)}
                  aria-label="Zoom in"
                  title="Zoom In (+)"
                  className="p-1 sm:p-2 min-h-[24px] min-w-[24px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center text-[#E2E8F0] hover:bg-[#19284E] transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>

              {/* Focus Selected Star */}
              <button
                type="button"
                onClick={handleFocusSelectedStarAction}
                title="Focus Selected Star"
                className={`inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-1 sm:py-2 min-h-[24px] sm:min-h-[38px] rounded-[4px] border text-[9px] sm:text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  focusMode === 'star'
                    ? 'border-[#93C5FD]/55 bg-[#19294F] text-[#F8FAFC]'
                    : 'border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[#DCE4F0] hover:bg-[#19284E]'
                }`}
              >
                <Crosshair className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Focus Star</span>
              </button>

              {/* Focus Selected Constellation */}
              <button
                type="button"
                onClick={handleFocusSelectedConstellationAction}
                title="Focus Selected Constellation (F)"
                className={`inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-1 sm:py-2 min-h-[24px] sm:min-h-[38px] rounded-[4px] border text-[9px] sm:text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  focusMode === 'constellation'
                    ? 'border-[#93C5FD]/55 bg-[#19294F] text-[#F8FAFC]'
                    : 'border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[#DCE4F0] hover:bg-[#19284E]'
                }`}
              >
                <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden md:inline">Focus Constellation</span>
              </button>

              {/* Zoom to Fit */}
              <button
                type="button"
                onClick={handleZoomToFitAction}
                title="Zoom to Fit Constellation"
                className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-1 sm:py-2 min-h-[24px] sm:min-h-[38px] rounded-[4px] border border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[9px] sm:text-[11px] text-[#DCE4F0] hover:bg-[#19284E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden lg:inline">Zoom to Fit</span>
              </button>

              {/* Return to Original Last Point */}
              <button
                type="button"
                onClick={returnToLastPoint}
                title="Return to Original Last Point (0)"
                className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-1 sm:py-2 min-h-[24px] sm:min-h-[38px] rounded-[4px] border border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[9px] sm:text-[11px] text-[#DCE4F0] hover:bg-[#19284E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Last Point</span>
              </button>

              {/* Reset View */}
              <button
                type="button"
                onClick={resetViewToOverview}
                title="Reset View (R)"
                className="inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-1 sm:py-2 min-h-[24px] sm:min-h-[38px] rounded-[4px] border border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[9px] sm:text-[11px] text-[#DCE4F0] hover:bg-[#19284E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden lg:inline">Reset</span>
              </button>

              {/* Explore Freely */}
              <button
                type="button"
                onClick={handleExploreFreely}
                title="Explore Freely — release focus lock (Esc)"
                className={`inline-flex items-center gap-1 px-1.5 sm:px-2.5 py-1 sm:py-2 min-h-[24px] sm:min-h-[38px] rounded-[4px] border text-[9px] sm:text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  focusMode === 'none'
                    ? 'border-[#CBD5E1]/35 bg-[#162242] text-[#F1F5F9]'
                    : 'border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[#DCE4F0] hover:bg-[#19284E]'
                }`}
              >
                <Move className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Explore Freely</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
