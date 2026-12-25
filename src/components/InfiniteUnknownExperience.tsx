import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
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
  APSHAN_AMBIENT_PARTICLES,
  APSHAN_ATMOSPHERE_GLOWS,
  APSHAN_CONSTELLATION,
  APSHAN_CONSTELLATION_ID,
  APSHAN_EDGES,
  APSHAN_STARS,
} from '../lib/apshanConstellation';
import {
  type CelestialConstellation,
  type CelestialStar,
  findConstellationById,
  findNearestInteractiveStar,
  findNearestProminentStar,
  formatStarDescriptor,
  getDetailLevelInfo,
  getLastPointStar,
  getVisibleChunks,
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

const MIN_ZOOM = 0.045;
const MAX_ZOOM = 9.0;
const DEFAULT_EXPLORE_ZOOM = 0.92;

function getApshanOverviewZoom(viewW: number, viewH: number): number {
  const spanX = APSHAN_CONSTELLATION.bounds.maxX - APSHAN_CONSTELLATION.bounds.minX;
  const spanY = APSHAN_CONSTELLATION.bounds.maxY - APSHAN_CONSTELLATION.bounds.minY;
  return clamp(
    Math.min((viewW * 0.78) / Math.max(1, spanX), (viewH * 0.44) / Math.max(1, spanY)),
    0.24,
    1.05,
  );
}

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

function drawDiffractionRays(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  length: number,
  alpha: number,
  color: string,
  rayCount: 4 | 6 = 4,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const angles = rayCount === 6 ? [0, Math.PI / 3, (2 * Math.PI) / 3] : [0, Math.PI / 2];
  for (const ang of angles) {
    const dx = Math.cos(ang) * length;
    const dy = Math.sin(ang) * length;
    const grad = ctx.createLinearGradient(sx - dx, sy - dy, sx + dx, sy + dy);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = ang === 0 || Math.abs(ang - Math.PI / 2) < 0.05 ? 1.1 : 0.85;
    ctx.beginPath();
    ctx.moveTo(sx - dx, sy - dy);
    ctx.lineTo(sx + dx, sy + dy);
    ctx.stroke();
  }
  ctx.restore();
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
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [historyMeta, setHistoryMeta] = useState({ canBack: false, canForward: false });

  const inspectedStarRef = useRef<CelestialStar | null>(null);
  const inspectedConstellationRef = useRef<CelestialConstellation | null>(null);
  const overviewOpenRef = useRef(false);

  useEffect(() => {
    inspectedStarRef.current = inspectedStar;
  }, [inspectedStar]);

  useEffect(() => {
    inspectedConstellationRef.current = inspectedConstellation;
  }, [inspectedConstellation]);

  useEffect(() => {
    overviewOpenRef.current = overviewOpen;
  }, [overviewOpen]);

  // Exploration history & discovered coordinate waypoints
  const initialExploreZoom =
    typeof window !== 'undefined'
      ? getApshanOverviewZoom(window.innerWidth, window.innerHeight)
      : DEFAULT_EXPLORE_ZOOM;

  const historyRef = useRef<{ stack: HistorySnapshot[]; index: number }>({
    stack: [
      {
        camX: APSHAN_CONSTELLATION.centerX,
        camY: APSHAN_CONSTELLATION.centerY,
        zoom: initialExploreZoom,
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
    returnStartZoom: initialExploreZoom,
    camX: reducedMotion ? APSHAN_CONSTELLATION.centerX : 0,
    camY: reducedMotion ? APSHAN_CONSTELLATION.centerY : 0,
    zoom: reducedMotion ? initialExploreZoom : 2.15,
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
      const padMargin = Math.min(viewW, viewH) < 640 ? 0.62 : 0.66;
      const spanX = Math.max(80, constellation.bounds.maxX - constellation.bounds.minX);
      const spanY = Math.max(80, constellation.bounds.maxY - constellation.bounds.minY);
      const fitZoomX = (viewW * padMargin) / spanX;
      const fitZoomY = (viewH * padMargin) / spanY;
      const targetFitZoom = clamp(Math.min(fitZoomX, fitZoomY), MIN_ZOOM, MAX_ZOOM);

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
      applyFocusStar(nearest.star, nearest.constellation, true, true);
    }
  }, [applyFocusStar, inspectedConstellation, inspectedStar]);

  const handleFocusSelectedConstellationAction = useCallback(() => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;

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

    if (inspectedStar?.constellationId) {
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
    applyFocusStar(originStar, APSHAN_CONSTELLATION, true, true);
  }, [applyFocusStar]);

  const findApshanConstellation = useCallback(() => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    applyFocusConstellation(APSHAN_CONSTELLATION, true);
  }, [applyFocusConstellation]);

  const resetViewToOverview = useCallback(() => {
    const s = simRef.current;
    if (s.stage !== 'exploring') return;
    dismissIntroEarly();
    const fitZoom = getApshanOverviewZoom(window.innerWidth, window.innerHeight);
    s.velX = 0;
    s.velY = 0;
    s.zoomAnchor = null;
    s.targetCamX = APSHAN_CONSTELLATION.centerX;
    s.targetCamY = APSHAN_CONSTELLATION.centerY;
    s.targetZoom = fitZoom;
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
      camX: APSHAN_CONSTELLATION.centerX,
      camY: APSHAN_CONSTELLATION.centerY,
      zoom: fitZoom,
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
    let lastFrameTime = performance.now();
    let lastUiSyncTime = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };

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

      // Apshan dedicated landmark span on radar
      oCtx.strokeStyle = 'rgba(248, 236, 208, 0.72)';
      oCtx.lineWidth = 1.4;
      oCtx.beginPath();
      oCtx.moveTo(toMapX(APSHAN_CONSTELLATION.bounds.minX), toMapY(APSHAN_CONSTELLATION.centerY));
      oCtx.lineTo(toMapX(APSHAN_CONSTELLATION.bounds.maxX), toMapY(APSHAN_CONSTELLATION.centerY));
      oCtx.stroke();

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
      const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
      lastFrameTime = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      const s = simRef.current;
      const originX = originPoint ? originPoint.x : viewW * 0.5;
      const originY = originPoint ? originPoint.y : viewH * 0.72;
      const apshanFitZoom = getApshanOverviewZoom(viewW, viewH);

      // ---------------------------------------------------------------------
      // STAGE & CAMERA INTERPOLATION (5-Stage APSHAN Reveal -> Infinite Sky)
      // ---------------------------------------------------------------------
      const elapsedSec = (now - s.stageStartTime) / 1000;
      let skyOpacity = 1;
      let starRevealFactor = 1;
      let constellationRevealFactor = 1;
      let apshanStarProgress = 1;   // 0..1 progressive emergence of APSHAN stars
      let apshanEdgeProgress = 1;   // 0..1 progressive drawing of APSHAN lines
      let apshanWavePulseX: number | null = null;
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
        // Stage 1 — The First Star: Last Point glows brightly & glides to screen center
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
        // Stages 2..5: Stars Emerge -> Connecting Light -> Complete Name Pulse -> Infinite Sky
        const totalDuration = 4.45;
        const camT = easeInOutCubic(clamp(elapsedSec / 1.8, 0, 1));
        skyOpacity = 1;
        s.camX = APSHAN_CONSTELLATION.centerX * camT;
        s.camY = APSHAN_CONSTELLATION.centerY * camT;
        s.zoom = 2.15 + (apshanFitZoom - 2.15) * camT;

        apshanStarProgress = clamp((elapsedSec - 0.1) / 1.3, 0.02, 1);
        apshanEdgeProgress = clamp((elapsedSec - 1.15) / 1.45, 0, 1);

        // Stage 4: One luminous wave pulse travels gently across APSHAN once
        if (elapsedSec >= 2.5 && elapsedSec <= 3.55) {
          const pT = clamp((elapsedSec - 2.5) / 1.05, 0, 1);
          apshanWavePulseX = -110 + easeInOutCubic(pT) * 1120;
        }

        // Stage 5: Surrounding infinite sky blooms gently around APSHAN
        starRevealFactor = smoothstep(3.15, 4.35, elapsedSec);
        constellationRevealFactor = smoothstep(3.45, 4.45, elapsedSec);

        if (elapsedSec >= totalDuration) {
          s.stage = 'exploring';
          s.stageStartTime = now;
          s.camX = APSHAN_CONSTELLATION.centerX;
          s.camY = APSHAN_CONSTELLATION.centerY;
          s.zoom = apshanFitZoom;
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
        apshanEdgeProgress = 1 - smoothstep(0, 0.44, t);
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

        // 4. Auto-commit free-pan/zoom exploration milestone to history & explored overview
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

      // Layer 2: Soft cosmic nebula haze (subtle drifting atmospheric depth)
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
            ctx.save();
            ctx.globalAlpha = alpha;
            const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
            grad.addColorStop(0, neb.colorInner);
            grad.addColorStop(1, neb.colorOuter);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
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

              let lineAlpha =
                (c.scaleLayer === 'macro' ? 0.25 : c.scaleLayer === 'micro' ? 0.2 : 0.22) *
                zoomFade *
                farFade *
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

              ctx.save();
              ctx.globalAlpha = lineAlpha;
              ctx.strokeStyle = strokeColor;
              ctx.lineWidth = lineWidth;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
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
              ctx.save();
              ctx.globalAlpha =
                alpha * (isHovered || isSelected ? 0.76 : star.tier === 'medium' ? 0.26 : 0.46);
              const haloGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloRadius);
              haloGrad.addColorStop(0, star.glowColor);
              haloGrad.addColorStop(0.42, star.glowColor.replace(/[\d.]+\)$/, '0.20)'));
              haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
              ctx.fillStyle = haloGrad;
              ctx.beginPath();
              ctx.arc(sx, sy, haloRadius, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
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
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = star.color;
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Selected star subtle focus reticle ring
            if (isSelected) {
              const ringPulse = reducedMotion ? 1 : 1 + 0.06 * Math.sin(timeSec * 2.1);
              ctx.save();
              ctx.globalAlpha = alpha * 0.65;
              ctx.strokeStyle = star.color;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.arc(sx, sy, (r + 8) * ringPulse, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            // Permanent beacon ring around The Last Point origin star (0, 0)
            if (star.isLastPoint) {
              const breath = reducedMotion ? 1 : 1 + 0.08 * Math.sin(timeSec * 1.4);
              const ringR = Math.max(9, r * 3.1) * breath;
              ctx.save();
              ctx.globalAlpha = alpha * 0.48;
              ctx.strokeStyle = '#E8EDF6';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      // Layer 4.5: THE APSHAN CONSTELLATION (Dedicated Permanent Formation)
      if (s.stage !== 'last_light' && s.stage !== 'transforming') {
        const timeSec = now * 0.001;
        const apshanLeft = worldToScreenX(APSHAN_CONSTELLATION.bounds.minX - 380);
        const apshanRight = worldToScreenX(APSHAN_CONSTELLATION.bounds.maxX + 380);
        const apshanTop = worldToScreenY(APSHAN_CONSTELLATION.bounds.minY - 320);
        const apshanBot = worldToScreenY(APSHAN_CONSTELLATION.bounds.maxY + 320);

        if (
          apshanRight >= -60 &&
          apshanLeft <= viewW + 60 &&
          apshanBot >= -60 &&
          apshanTop <= viewH + 60
        ) {
          const isApshanHovered = s.hoveredConstellationId === APSHAN_CONSTELLATION_ID;
          const isApshanSelected = s.selectedConstellationId === APSHAN_CONSTELLATION_ID;
          const selAge = isApshanSelected ? (now - s.selectedAt) / 1000 : 0;

          // 1. Subtle blue, violet & champagne ambient nebula aura
          const auraAlpha = skyOpacity * clamp(apshanStarProgress * 1.1, 0, 1);
          for (const glow of APSHAN_ATMOSPHERE_GLOWS) {
            const gx = worldToScreenX(glow.x);
            const gy = worldToScreenY(glow.y);
            const gr = glow.radius * Math.max(0.25, s.zoom);
            ctx.save();
            ctx.globalAlpha = auraAlpha * (isApshanSelected ? 1.28 : 1);
            const gGrad = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
            gGrad.addColorStop(0, glow.innerColor);
            gGrad.addColorStop(1, glow.outerColor);
            ctx.fillStyle = gGrad;
            ctx.beginPath();
            ctx.arc(gx, gy, gr, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // 2. Very subtle ambient micro-particles cradling APSHAN
          if (apshanStarProgress > 0.25 && s.zoom > 0.22) {
            const pFade = smoothstep(0.22, 0.55, s.zoom) * smoothstep(0.25, 0.85, apshanStarProgress);
            for (const pt of APSHAN_AMBIENT_PARTICLES) {
              const ox = reducedMotion ? 0 : Math.cos(timeSec * pt.speed + pt.phase) * pt.driftRadius;
              const oy = reducedMotion ? 0 : Math.sin(timeSec * pt.speed * 0.85 + pt.phase) * pt.driftRadius;
              const px = worldToScreenX(pt.baseX + ox);
              const py = worldToScreenY(pt.baseY + oy);
              ctx.save();
              ctx.globalAlpha = pt.alpha * pFade * skyOpacity;
              ctx.fillStyle = pt.color;
              ctx.beginPath();
              ctx.arc(px, py, pt.radius, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

          // 3. Delicate silver-blue connecting lines forming A P S H A N
          if (apshanEdgeProgress > 0.005) {
            const totalEdges = APSHAN_EDGES.length;
            const flowHead = reducedMotion ? -1 : (timeSec * 4.5) % (totalEdges + 14);

            for (const edge of APSHAN_EDGES) {
              const startT = (edge.revealOrder / totalEdges) * 0.78;
              const segProg = smoothstep(startT, startT + 0.22, apshanEdgeProgress);
              if (segProg <= 0.01) continue;

              const x1 = worldToScreenX(edge.x1);
              const y1 = worldToScreenY(edge.y1);
              const targetX2 = worldToScreenX(edge.x2);
              const targetY2 = worldToScreenY(edge.y2);
              const x2 = x1 + (targetX2 - x1) * segProg;
              const y2 = y1 + (targetY2 - y1) * segProg;

              const midWorldX = (edge.x1 + edge.x2) * 0.5;
              const pulseBoost =
                apshanWavePulseX !== null
                  ? Math.exp(-Math.pow((midWorldX - apshanWavePulseX) / 85, 2))
                  : 0;
              const flowBoost =
                !reducedMotion && s.stage === 'exploring'
                  ? Math.exp(-Math.pow((edge.revealOrder - flowHead) / 2.2, 2)) * 0.35
                  : 0;

              const seqSelectBoost = isApshanSelected
                ? reducedMotion
                  ? 1
                  : smoothstep(edge.orderIndex * 0.035, edge.orderIndex * 0.035 + 0.22, selAge)
                : 0;

              // Visible from wide overview gently up to crisp close inspection
              const zoomLineVisibility = smoothstep(0.06, 0.22, s.zoom);
              const baseLineAlpha =
                (0.42 +
                  pulseBoost * 0.45 +
                  flowBoost * 0.35 +
                  (isApshanSelected ? 0.36 * seqSelectBoost : isApshanHovered ? 0.24 : 0)) *
                zoomLineVisibility *
                skyOpacity;

              if (baseLineAlpha <= 0.01) continue;

              // Soft outer glow stroke
              ctx.save();
              ctx.globalAlpha = baseLineAlpha * 0.36;
              ctx.strokeStyle = pulseBoost > 0.25 ? '#FBEBC2' : '#9DC2FF';
              ctx.lineWidth = isApshanSelected ? 4.2 : 3.2;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.restore();

              // Crisp inner silver-blue stroke
              ctx.save();
              ctx.globalAlpha = clamp(baseLineAlpha, 0, 0.96);
              ctx.strokeStyle = pulseBoost > 0.35 ? '#FFF7E2' : '#CFE3FF';
              ctx.lineWidth = isApshanSelected ? 1.55 : isApshanHovered ? 1.4 : 1.15;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
              ctx.restore();
            }
          }

          // 4. Primary stars forming A P S H A N (with The Last Point anchored at 0,0)
          const totalStars = APSHAN_STARS.length;
          for (const star of APSHAN_STARS) {
            const starStart = star.isLastPoint ? 0 : (star.revealOrder / totalStars) * 0.82;
            const emerge = star.isLastPoint
              ? 1
              : smoothstep(starStart, starStart + 0.18, apshanStarProgress);
            if (emerge <= 0.01) continue;

            const sx = worldToScreenX(star.x);
            const sy = worldToScreenY(star.y);
            if (sx < -44 || sx > viewW + 44 || sy < -44 || sy > viewH + 44) continue;

            const isHovered = s.hoveredStarId === star.id;
            const isSelected = s.selectedStarId === star.id;
            const pulseBoost =
              apshanWavePulseX !== null
                ? Math.exp(-Math.pow((star.x - apshanWavePulseX) / 80, 2))
                : 0;

            const zoomScale = Math.pow(s.zoom, 0.36);
            const baseR = star.radius * clamp(zoomScale, 0.45, 2.05);
            const r =
              baseR *
              (isSelected ? 1.48 : isHovered ? 1.32 : isApshanSelected ? 1.14 : 1) *
              (1 + pulseBoost * 0.28);

            const twinkle = reducedMotion
              ? 1
              : 0.82 + 0.18 * Math.sin(timeSec * star.twinkleSpeed + star.twinklePhase);

            const alpha = clamp(star.baseAlpha * emerge * twinkle * skyOpacity, 0, 1);

            // Gentle luminous halo
            const haloR = r * (star.isLastPoint ? 6.0 : star.isIntersection ? 4.4 : 3.2) * (1 + pulseBoost * 0.35);
            ctx.save();
            ctx.globalAlpha = alpha * (isApshanSelected || isHovered ? 0.72 : 0.52);
            const haloGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
            haloGrad.addColorStop(0, star.glowColor);
            haloGrad.addColorStop(0.45, star.glowColor.replace(/[\d.]+\)$/, '0.20)'));
            haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = haloGrad;
            ctx.beginPath();
            ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Delicate diffraction rays at key intersections & The Last Point
            if ((star.hasRays && s.zoom > 0.2) || isSelected || star.isLastPoint) {
              drawDiffractionRays(
                ctx,
                sx,
                sy,
                r * (star.isLastPoint ? 4.8 : isSelected ? 4.4 : 3.4),
                alpha * (star.isLastPoint ? 0.78 : 0.62),
                star.color,
                4,
              );
            }

            // Crisp core star
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = star.color;
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            if (isSelected) {
              const ringPulse = reducedMotion ? 1 : 1 + 0.06 * Math.sin(timeSec * 2.1);
              ctx.save();
              ctx.globalAlpha = alpha * 0.68;
              ctx.strokeStyle = star.color;
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.arc(sx, sy, (r + 8) * ringPulse, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            // Permanent quiet silver ring around The Last Point anchor star
            if (star.isLastPoint) {
              const breath = reducedMotion ? 1 : 1 + 0.08 * Math.sin(timeSec * 1.4);
              const ringR = Math.max(9, r * 3.1) * breath;
              ctx.save();
              ctx.globalAlpha = alpha * 0.52;
              ctx.strokeStyle = '#E8EDF6';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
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
      animationFrameId = window.requestAnimationFrame(renderFrame);
    };

    animationFrameId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resize);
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
        if (isClickOrTap) {
          applyFocusStar(hit.star, hit.constellation, true, true);
        } else {
          s.hoveredStarId = hit.star.id;
          s.hoveredConstellationId = hit.constellation?.id || null;
          setHoveredDescriptor(formatStarDescriptor(hit.star));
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

  const activeCaptionText = inspectedStar
    ? `${formatStarDescriptor(inspectedStar)}${
        inspectedConstellation
          ? ` · Constellation (${inspectedConstellation.starIds.length} nodes)`
          : ''
      }`
    : hoveredDescriptor;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Beyond the Last Point — Interactive Constellation Sky"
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
        <p className="font-mono text-[11px] sm:text-xs tracking-[0.28em] text-[#D8E1F0]/85 uppercase">
          BEYOND THE LAST POINT
        </p>
        <p className="font-serif italic text-base sm:text-xl text-[#E9EEF7]/80 mt-2 max-w-md">
          Beyond what we know, the rest remains unknown.
        </p>
      </div>

      {/* Minimal Floating Exploration Interface */}
      {stage === 'exploring' && (
        <>
          {/* Top Bar: Return, Exploration History, Overview Toggle & Scale Readout */}
          <div className="fixed top-4 left-4 right-4 sm:top-5 sm:left-6 sm:right-6 z-10 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={beginReturnToTimeline}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-[4px] border border-[#CBD5E1]/20 bg-[#080E20]/70 backdrop-blur-sm text-xs text-[#E2E8F0] hover:bg-[#131E3B]/85 hover:border-[#E2E8F0]/40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Timeline</span>
              </button>

              <div className="flex items-center rounded-[4px] border border-[#CBD5E1]/20 bg-[#080E20]/70 backdrop-blur-sm overflow-hidden">
                <button
                  type="button"
                  onClick={() => navigateHistory(-1)}
                  disabled={!historyMeta.canBack}
                  aria-label="Back to previous view"
                  title="Back to previous view"
                  className="p-2.5 min-h-[40px] min-w-[38px] flex items-center justify-center text-[#E2E8F0] hover:bg-[#131E3B]/85 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="w-px h-4 bg-[#CBD5E1]/15" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => navigateHistory(1)}
                  disabled={!historyMeta.canForward}
                  aria-label="Forward to next view"
                  title="Forward to next view"
                  className="p-2.5 min-h-[40px] min-w-[38px] flex items-center justify-center text-[#E2E8F0] hover:bg-[#131E3B]/85 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 pointer-events-auto">
              <div className="hidden md:flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-[4px] border border-[#CBD5E1]/15 bg-[#080E20]/65 backdrop-blur-sm text-[11px] font-mono text-[#CBD5E1]/85">
                <span className="text-[#93C5FD]">L{detailLabel.level}</span>
                <span className="text-[#CBD5E1]/40">·</span>
                <span>{detailLabel.label}</span>
                <span className="text-[#CBD5E1]/40">·</span>
                <span className="tabular-nums">{zoomPercent}%</span>
              </div>

              <button
                type="button"
                onClick={() => setOverviewOpen((v) => !v)}
                aria-expanded={overviewOpen}
                aria-label="Toggle explored sky overview"
                title="Toggle explored sky overview"
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-[4px] border backdrop-blur-sm text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  overviewOpen
                    ? 'border-[#93C5FD]/50 bg-[#172549]/85 text-[#F1F5F9]'
                    : 'border-[#CBD5E1]/20 bg-[#080E20]/70 text-[#E2E8F0] hover:bg-[#131E3B]/85'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Overview</span>
              </button>
            </div>
          </div>

          {/* Optional Compact Circular Explored-Region Overview */}
          {overviewOpen && (
            <div className="fixed top-16 right-4 sm:top-18 sm:right-6 z-20 p-2.5 rounded-[8px] border border-[#CBD5E1]/20 bg-[#070B1A]/85 backdrop-blur-md shadow-xl flex flex-col items-center gap-1.5">
              <div className="w-full flex items-center justify-between px-1">
                <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#94A3B8]">
                  Explored Region
                </span>
                <button
                  type="button"
                  onClick={() => setOverviewOpen(false)}
                  aria-label="Close overview"
                  className="text-[#94A3B8] hover:text-[#E2E8F0] p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <canvas
                ref={overviewCanvasRef}
                onClick={handleOverviewClick}
                title="Click to jump to explored region"
                className="w-[148px] h-[148px] rounded-full border border-[#CBD5E1]/20 cursor-crosshair"
              />
              <span className="font-mono text-[10px] text-[#94A3B8]/80">
                Origin anchored · Click to pan
              </span>
            </div>
          )}

          {/* Optional Dedication Label — visible ONLY when The Apshan Constellation is selected or focused */}
          {inspectedConstellation?.id === APSHAN_CONSTELLATION_ID &&
            (focusMode !== 'none' || inspectedStar?.constellationId === APSHAN_CONSTELLATION_ID) && (
              <div className="pointer-events-none fixed top-20 sm:top-24 inset-x-0 z-10 flex justify-center px-4">
                <div className="px-5 py-3 rounded-[6px] border border-[#DCEBFF]/20 bg-[#070C1D]/72 backdrop-blur-md text-center shadow-lg">
                  <p className="font-mono text-[11px] sm:text-xs tracking-[0.26em] text-[#EEF4FF] uppercase">
                    THE APSHAN CONSTELLATION
                  </p>
                  <p className="font-serif italic text-xs sm:text-sm text-[#D8E1F0]/85 mt-1">
                    A name preserved among the stars.
                  </p>
                </div>
              </div>
            )}

          {/* Unobtrusive Focus / Hover Micro-Indicator */}
          {(activeCaptionText || focusMode !== 'none') && (
            <div className="pointer-events-none fixed bottom-24 sm:bottom-20 inset-x-0 z-10 flex justify-center px-4">
              <div className="pointer-events-auto inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-[4px] border border-[#CBD5E1]/20 bg-[#080E20]/75 backdrop-blur-sm max-w-[92vw]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#DCEBFF] shrink-0" />
                <p className="font-mono text-[11px] tracking-[0.05em] text-[#DCE6F7]/95 truncate">
                  {activeCaptionText || 'Focused View'}
                </p>
                {focusMode !== 'none' && (
                  <button
                    type="button"
                    onClick={handleExploreFreely}
                    className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#93C5FD] hover:text-[#E2E8F0] pl-1 border-l border-[#CBD5E1]/20 cursor-pointer whitespace-nowrap"
                  >
                    Release
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Minimal Floating Navigation Control Bar */}
          <div className="fixed bottom-4 inset-x-0 z-10 flex justify-center px-3 pointer-events-none">
            <div
              role="toolbar"
              aria-label="Constellation Navigation Controls"
              className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 px-2 py-1.5 rounded-[6px] border border-[#CBD5E1]/20 bg-[#070C1E]/78 backdrop-blur-md shadow-lg max-w-full"
            >
              {/* Zoom - / + */}
              <div className="flex items-center rounded-[4px] border border-[#CBD5E1]/15 bg-[#0D1630]/75 overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepZoom(0.72)}
                  aria-label="Zoom out"
                  title="Zoom Out (-)"
                  className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center text-[#E2E8F0] hover:bg-[#19284E] transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 font-mono text-[11px] tabular-nums text-[#CBD5E1]/80 select-none">
                  {zoomPercent}%
                </span>
                <button
                  type="button"
                  onClick={() => stepZoom(1.38)}
                  aria-label="Zoom in"
                  title="Zoom In (+)"
                  className="p-2 min-h-[38px] min-w-[38px] flex items-center justify-center text-[#E2E8F0] hover:bg-[#19284E] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Permanent Dedication Reference: Find Apshan */}
              <button
                type="button"
                onClick={findApshanConstellation}
                title="Find The Apshan Constellation"
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-[4px] border text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  inspectedConstellation?.id === APSHAN_CONSTELLATION_ID && focusMode === 'constellation'
                    ? 'border-[#FBEBC2]/60 bg-[#1B2749] text-[#FFF8E7]'
                    : 'border-[#DCEBFF]/30 bg-[#101C3D]/80 text-[#EEF4FF] hover:bg-[#1A2B56]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FBEBC2]" />
                <span>Find Apshan</span>
              </button>

              {/* Focus Selected Star */}
              <button
                type="button"
                onClick={handleFocusSelectedStarAction}
                title="Focus Selected Star"
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-[4px] border text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  focusMode === 'star'
                    ? 'border-[#93C5FD]/55 bg-[#19294F] text-[#F8FAFC]'
                    : 'border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[#DCE4F0] hover:bg-[#19284E]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Focus Star</span>
              </button>

              {/* Focus Selected Constellation */}
              <button
                type="button"
                onClick={handleFocusSelectedConstellationAction}
                title="Focus Selected Constellation (F)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-[4px] border text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  focusMode === 'constellation' && inspectedConstellation?.id !== APSHAN_CONSTELLATION_ID
                    ? 'border-[#93C5FD]/55 bg-[#19294F] text-[#F8FAFC]'
                    : 'border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[#DCE4F0] hover:bg-[#19284E]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Focus Constellation</span>
              </button>

              {/* Zoom to Fit */}
              <button
                type="button"
                onClick={handleZoomToFitAction}
                title="Zoom to Fit Constellation"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-[4px] border border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[11px] text-[#DCE4F0] hover:bg-[#19284E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Zoom to Fit</span>
              </button>

              {/* Return to Original Last Point */}
              <button
                type="button"
                onClick={returnToLastPoint}
                title="Return to Original Last Point (0)"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-[4px] border border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[11px] text-[#DCE4F0] hover:bg-[#19284E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Last Point</span>
              </button>

              {/* Reset View */}
              <button
                type="button"
                onClick={resetViewToOverview}
                title="Reset View (R)"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-[4px] border border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[11px] text-[#DCE4F0] hover:bg-[#19284E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Reset</span>
              </button>

              {/* Explore Freely */}
              <button
                type="button"
                onClick={handleExploreFreely}
                title="Explore Freely — release focus lock (Esc)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-[4px] border text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  focusMode === 'none'
                    ? 'border-[#CBD5E1]/35 bg-[#162242] text-[#F1F5F9]'
                    : 'border-[#CBD5E1]/15 bg-[#0D1630]/65 text-[#DCE4F0] hover:bg-[#19284E]'
                }`}
              >
                <Move className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Explore Freely</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
