import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Layers,
  LayoutGrid,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DEFAULT_CONTINUING_TIME_CONFIG,
  SPIRAL_HOURS_PER_TURN,
  buildMarkerInfo,
  computeCalendarMilestones,
  computeDailyRingSpecs,
  computeElapsedSnapshot,
  computeRadialSpokeSpecs,
  formatKathmanduDateTime,
  getSpiralPoint,
  getSpiralRadius,
  kathmanduDateTimeToUtcMs,
  type MarkerTier,
  type SpiralMarkerInfo,
} from '../lib/continuingTime';
import {
  DEFAULT_LAYER_VISIBILITY,
  createConicalSpiralScene,
  type SpiralHoverInfo,
  type SpiralLayerVisibility,
  type SpiralSceneController,
  type SpiralViewMode,
} from '../lib/continuingTime3D';
import { fetchContinuingTimeConfig, saveContinuingTimeConfig } from '../lib/memorialService';
import type { ContinuingTimeConfig } from '../types/memorial';

interface ContinuingTimeSectionProps {
  personName?: string;
  isAdmin?: boolean;
  onConfigureInAdmin?: () => void;
}

const TIER_LABELS: Record<MarkerTier, string> = {
  origin: 'Origin Point',
  hour: 'Hourly Position',
  day: 'Daily Revolution · 24h',
  month: 'Monthly Milestone',
  year: 'Annual Milestone',
  current: 'Present Moment',
};

const LAYER_META: Array<{ key: keyof SpiralLayerVisibility; label: string; detail: string }> = [
  { key: 'mainSpiral', label: 'Main Spiral', detail: 'Trajectory, highlight & glow' },
  { key: 'wireframeCone', label: 'Wireframe Cone', detail: 'Axis & envelope guides' },
  { key: 'dailyRings', label: 'Daily Rings', detail: 'Aligned 24h horizons' },
  { key: 'radialDivisions', label: 'Radial Divisions', detail: '24 × 15° angular spokes' },
  { key: 'longitudinalGuides', label: 'Meridian Guides', detail: 'Conical longitudinal lines' },
  { key: 'hourlyMarkers', label: 'Hourly Markers', detail: 'Nodes & radial ticks' },
  { key: 'backgroundGrid', label: 'Reference Grid', detail: 'Base plane polar grid' },
  { key: 'coneSurface', label: 'Cone Envelope', detail: 'Subtle translucent shell' },
];

const RADIAL_SPOKES = computeRadialSpokeSpecs();

function projectMiniPerspective(x: number, y: number, z: number, maxR: number, maxH: number): [number, number] {
  // Lightweight orthographic 3/4 isometric projection for synchronized mini-preview
  const nx = x / maxR;
  const nz = z / maxR;
  const ny = y / maxH;
  const az = 0.68;
  const rx = nx * Math.cos(az) - nz * Math.sin(az);
  const rz = nx * Math.sin(az) + nz * Math.cos(az);
  const sx = 80 + rx * 52;
  const sy = 104 - ny * 74 + rz * 16;
  return [sx, sy];
}

function MultiViewGeometryPanel({
  config,
  nowMs,
  activeViewMode,
  selectedMarker,
  onSelectViewMode,
}: {
  config: ContinuingTimeConfig;
  nowMs: number;
  activeViewMode: SpiralViewMode;
  selectedMarker: SpiralMarkerInfo | null;
  onSelectViewMode: (mode: SpiralViewMode) => void;
}) {
  const snapshot = useMemo(() => computeElapsedSnapshot(config, nowMs), [config, nowMs]);
  const totalH = Math.max(0.25, snapshot.totalHoursExact);
  const maxR = Math.max(2.2, getSpiralRadius(totalH));
  const tip = getSpiralPoint(totalH);
  const maxH = Math.max(3, tip.y);

  const pathPts = useMemo(() => {
    const steps = 260;
    const arr: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i <= steps; i += 1) {
      const p = getSpiralPoint((totalH * i) / steps);
      arr.push({ x: p.x, y: p.y, z: p.z });
    }
    return arr;
  }, [totalH]);

  const dailyRings = useMemo(() => computeDailyRingSpecs(totalH, 24, 16), [totalH]);

  const perspPath = useMemo(
    () =>
      pathPts
        .map((p, i) => {
          const [sx, sy] = projectMiniPerspective(p.x, p.y, p.z, maxR, maxH);
          return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' '),
    [pathPts, maxR, maxH],
  );

  const sidePath = useMemo(
    () =>
      pathPts
        .map((p, i) => {
          const sx = 80 + (p.x / maxR) * 56;
          const sy = 104 - (p.y / maxH) * 84;
          return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' '),
    [pathPts, maxR, maxH],
  );

  const topPath = useMemo(
    () =>
      pathPts
        .map((p, i) => {
          const sx = 80 + (p.x / maxR) * 46;
          const sy = 60 + (p.z / maxR) * 46;
          return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' '),
    [pathPts, maxR],
  );

  const tipPersp = projectMiniPerspective(tip.x, tip.y, tip.z, maxR, maxH);
  const tipSide: [number, number] = [80 + (tip.x / maxR) * 56, 104 - (tip.y / maxH) * 84];
  const tipTop: [number, number] = [80 + (tip.x / maxR) * 46, 60 + (tip.z / maxR) * 46];

  const selPt = selectedMarker ? getSpiralPoint(selectedMarker.hours) : null;
  const selPersp = selPt ? projectMiniPerspective(selPt.x, selPt.y, selPt.z, maxR, maxH) : null;
  const selSide: [number, number] | null = selPt
    ? [80 + (selPt.x / maxR) * 56, 104 - (selPt.y / maxH) * 84]
    : null;
  const selTop: [number, number] | null = selPt
    ? [80 + (selPt.x / maxR) * 46, 60 + (selPt.z / maxR) * 46]
    : null;

  return (
    <div className="space-y-2.5">
      <div className="text-[10px] uppercase tracking-[0.14em] text-[#8E9EB8]">
        Click any preview to switch main view
      </div>

      {/* Perspective Mini */}
      <button
        type="button"
        onClick={() => onSelectViewMode('perspective')}
        className={`w-full text-left border transition-colors cursor-pointer bg-[#060911] p-1 ${
          activeViewMode === 'perspective' || activeViewMode === 'wireframe'
            ? 'border-[#C9A761]'
            : 'border-[#1C263B] hover:border-[#485B7A]'
        }`}
      >
        <div className="flex justify-between px-1 text-[9px] uppercase tracking-[0.1em] text-[#8FA0BA]">
          <span>Perspective</span>
          <span className="text-[#C9A761]">3D</span>
        </div>
        <svg viewBox="0 0 160 116" className="w-full h-auto block">
          <line x1="80" y1="104" x2="28" y2="30" stroke="#26344C" strokeWidth="0.8" />
          <line x1="80" y1="104" x2="132" y2="30" stroke="#26344C" strokeWidth="0.8" />
          <line x1="80" y1="104" x2="80" y2="14" stroke="#30405A" strokeDasharray="2 2" strokeWidth="0.8" />
          <path d={perspPath} fill="none" stroke="#C9A761" strokeWidth="1.2" strokeOpacity="0.9" />
          {selPersp && (
            <circle cx={selPersp[0]} cy={selPersp[1]} r="3.4" fill="none" stroke="#FFF4D6" strokeWidth="1.2" />
          )}
          <circle cx={tipPersp[0]} cy={tipPersp[1]} r="2.6" fill="#FFFBF0" />
        </svg>
      </button>

      {/* Side Elevation Mini */}
      <button
        type="button"
        onClick={() => onSelectViewMode('side')}
        className={`w-full text-left border transition-colors cursor-pointer bg-[#060911] p-1 ${
          activeViewMode === 'side'
            ? 'border-[#C9A761]'
            : 'border-[#1C263B] hover:border-[#485B7A]'
        }`}
      >
        <div className="flex justify-between px-1 text-[9px] uppercase tracking-[0.1em] text-[#8FA0BA]">
          <span>Side Elevation</span>
          <span className="text-[#6E86AB]">Ortho</span>
        </div>
        <svg viewBox="0 0 160 116" className="w-full h-auto block">
          <line x1="80" y1="104" x2="24" y2="20" stroke="#2C3D59" strokeWidth="0.8" />
          <line x1="80" y1="104" x2="136" y2="20" stroke="#2C3D59" strokeWidth="0.8" />
          <line x1="80" y1="104" x2="80" y2="12" stroke="#344663" strokeDasharray="2 2" strokeWidth="0.8" />
          {dailyRings.map((ring) => {
            const ry = 104 - (ring.y / maxH) * 84;
            const rw = (ring.r / maxR) * 56;
            return (
              <line
                key={`ms-${ring.day}`}
                x1={80 - rw}
                y1={ry}
                x2={80 + rw}
                y2={ry}
                stroke={ring.isMajor ? '#3E5375' : '#1F2B40'}
                strokeWidth="0.6"
              />
            );
          })}
          <path d={sidePath} fill="none" stroke="#C9A761" strokeWidth="1.2" strokeOpacity="0.9" />
          {selSide && (
            <circle cx={selSide[0]} cy={selSide[1]} r="3.4" fill="none" stroke="#FFF4D6" strokeWidth="1.2" />
          )}
          <circle cx={tipSide[0]} cy={tipSide[1]} r="2.6" fill="#FFFBF0" />
        </svg>
      </button>

      {/* Top Plan Mini */}
      <button
        type="button"
        onClick={() => onSelectViewMode('top')}
        className={`w-full text-left border transition-colors cursor-pointer bg-[#060911] p-1 ${
          activeViewMode === 'top'
            ? 'border-[#C9A761]'
            : 'border-[#1C263B] hover:border-[#485B7A]'
        }`}
      >
        <div className="flex justify-between px-1 text-[9px] uppercase tracking-[0.1em] text-[#8FA0BA]">
          <span>Top Plan</span>
          <span className="text-[#6E86AB]">24×15°</span>
        </div>
        <svg viewBox="0 0 160 120" className="w-full h-auto block">
          {RADIAL_SPOKES.map((s) => (
            <line
              key={`mr-${s.hourIndex}`}
              x1="80"
              y1="60"
              x2={80 + Math.cos(s.angleRad) * 48}
              y2={60 + Math.sin(s.angleRad) * 48}
              stroke={
                s.tier === 'origin'
                  ? '#6980A3'
                  : s.tier === 'cardinal'
                    ? '#354866'
                    : '#1C2638'
              }
              strokeWidth={s.tier === 'origin' ? 0.9 : 0.6}
            />
          ))}
          {dailyRings.map((ring) => (
            <circle
              key={`mt-${ring.day}`}
              cx="80"
              cy="60"
              r={(ring.r / maxR) * 46}
              fill="none"
              stroke={ring.isMajor ? '#3E5375' : '#1E2A3F'}
              strokeWidth="0.6"
            />
          ))}
          <path d={topPath} fill="none" stroke="#C9A761" strokeWidth="1.2" strokeOpacity="0.9" />
          {selTop && (
            <circle cx={selTop[0]} cy={selTop[1]} r="3.4" fill="none" stroke="#FFF4D6" strokeWidth="1.2" />
          )}
          <circle cx={tipTop[0]} cy={tipTop[1]} r="2.6" fill="#FFFBF0" />
        </svg>
      </button>
    </div>
  );
}

function FallbackDualProjection({
  config,
  nowMs,
  selectedMarker,
  onSelectMarker,
}: {
  config: ContinuingTimeConfig;
  nowMs: number;
  selectedMarker: SpiralMarkerInfo | null;
  onSelectMarker: (m: SpiralMarkerInfo | null) => void;
}) {
  const snapshot = useMemo(() => computeElapsedSnapshot(config, nowMs), [config, nowMs]);
  const totalH = Math.max(0.25, snapshot.totalHoursExact);
  const maxR = Math.max(2.2, getSpiralRadius(totalH));
  const tip = getSpiralPoint(totalH);
  const milestones = useMemo(
    () => computeCalendarMilestones(snapshot.anchorMs, snapshot.totalHoursExact, snapshot.isExactTime),
    [snapshot.anchorMs, snapshot.totalHoursExact, snapshot.isExactTime],
  );
  const dailyRings = useMemo(() => computeDailyRingSpecs(totalH, 60, 32), [totalH]);

  const pathPoints = useMemo(() => {
    const steps = 420;
    const pts: { x: number; y: number; z: number; h: number }[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const h = (totalH * i) / steps;
      const p = getSpiralPoint(h);
      pts.push({ x: p.x, y: p.y, z: p.z, h });
    }
    return pts;
  }, [totalH]);

  const maxH = Math.max(3, tip.y);

  const sidePath = useMemo(() => {
    return pathPoints
      .map((p, idx) => {
        const sx = 160 + (p.x / maxR) * 124;
        const sy = 250 - (p.y / maxH) * 210;
        return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
      })
      .join(' ');
  }, [pathPoints, maxR, maxH]);

  const topPath = useMemo(() => {
    return pathPoints
      .map((p, idx) => {
        const tx = 160 + (p.x / maxR) * 116;
        const ty = 140 + (p.z / maxR) * 116;
        return `${idx === 0 ? 'M' : 'L'}${tx.toFixed(1)},${ty.toFixed(1)}`;
      })
      .join(' ');
  }, [pathPoints, maxR]);

  const tipSideX = 160 + (tip.x / maxR) * 124;
  const tipSideY = 250 - (tip.y / maxH) * 210;
  const tipTopX = 160 + (tip.x / maxR) * 116;
  const tipTopY = 140 + (tip.z / maxR) * 116;

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#060911] p-5 md:p-8 gap-5 overflow-y-auto">
      <div className="text-center max-w-xl space-y-1">
        <p className="text-xs uppercase tracking-[0.16em] text-[#D9B66C]">
          Dual Orthographic Technical Projection
        </p>
        <p className="text-xs text-[#9C978D]">
          WebGL acceleration is unavailable on this browser; displaying synchronized Side Cone and Top Spiral engineering projections with 24-hour radial divisions.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl">
        <div className="border border-[#1E293D] bg-[#0B101B] p-4 flex flex-col items-center">
          <div className="w-full flex items-center justify-between text-[11px] text-[#9FB0C9] mb-2">
            <span>Side Elevation (Ortho)</span>
            <span>Ascending Circular Cone</span>
          </div>
          <svg viewBox="0 0 320 280" className="w-full max-w-[320px] h-auto">
            {/* Cone silhouette diagonals */}
            <line x1="160" y1="250" x2="36" y2="40" stroke="#30405A" strokeWidth="1" />
            <line x1="160" y1="250" x2="284" y2="40" stroke="#30405A" strokeWidth="1" />
            <line x1="160" y1="24" x2="160" y2="256" stroke="#3D5275" strokeDasharray="3 3" />
            <line x1="28" y1="250" x2="292" y2="250" stroke="#30405A" />
            {/* Aligned daily horizontal rings */}
            {dailyRings.map((ring) => {
              const ry = 250 - (ring.y / maxH) * 210;
              const rw = (ring.r / maxR) * 124;
              return (
                <line
                  key={`fs-${ring.day}`}
                  x1={160 - rw}
                  y1={ry}
                  x2={160 + rw}
                  y2={ry}
                  stroke={ring.isMajor ? '#455C82' : '#202D42'}
                  strokeWidth={ring.isMajor ? 0.9 : 0.6}
                />
              );
            })}
            <path d={sidePath} fill="none" stroke="#C9A761" strokeWidth="1.5" strokeOpacity="0.92" />
            <circle
              cx="160"
              cy="250"
              r="4.5"
              fill="#F4EAD5"
              className="cursor-pointer"
              onClick={() =>
                onSelectMarker(buildMarkerInfo('origin', 0, snapshot.anchorMs, snapshot.isExactTime))
              }
            />
            {milestones.slice(0, 24).map((m) => {
              const p = getSpiralPoint(m.hours);
              const mx = 160 + (p.x / maxR) * 124;
              const my = 250 - (p.y / maxH) * 210;
              return (
                <circle
                  key={`side-${m.id}`}
                  cx={mx}
                  cy={my}
                  r={m.tier === 'year' ? 4.5 : 3}
                  fill={m.tier === 'year' ? '#FFF5DC' : '#D9B66C'}
                  className="cursor-pointer"
                  onClick={() =>
                    onSelectMarker(
                      buildMarkerInfo(m.tier, m.hours, snapshot.anchorMs, snapshot.isExactTime),
                    )
                  }
                />
              );
            })}
            <circle
              cx={tipSideX}
              cy={tipSideY}
              r="5.5"
              fill="#FFFDF6"
              className="cursor-pointer"
              onClick={() =>
                onSelectMarker(
                  buildMarkerInfo('current', totalH, snapshot.anchorMs, snapshot.isExactTime),
                )
              }
            />
          </svg>
        </div>

        <div className="border border-[#1E293D] bg-[#0B101B] p-4 flex flex-col items-center">
          <div className="w-full flex items-center justify-between text-[11px] text-[#9FB0C9] mb-2">
            <span>Top Plan (Ortho)</span>
            <span>24 × 15° Hourly Divisions</span>
          </div>
          <svg viewBox="0 0 320 280" className="w-full max-w-[320px] h-auto">
            {RADIAL_SPOKES.map((s) => (
              <line
                key={`ft-${s.hourIndex}`}
                x1="160"
                y1="140"
                x2={160 + Math.cos(s.angleRad) * 122}
                y2={140 + Math.sin(s.angleRad) * 122}
                stroke={
                  s.tier === 'origin'
                    ? '#7F96BA'
                    : s.tier === 'cardinal'
                      ? '#43587C'
                      : '#1F2B40'
                }
                strokeWidth={s.tier === 'origin' ? 1.1 : s.tier === 'cardinal' ? 0.9 : 0.6}
              />
            ))}
            {dailyRings.map((ring) => (
              <circle
                key={`fr-${ring.day}`}
                cx="160"
                cy="140"
                r={(ring.r / maxR) * 116}
                fill="none"
                stroke={ring.isMajor ? '#455C82' : '#202D42'}
                strokeWidth={ring.isMajor ? 0.9 : 0.6}
              />
            ))}
            <circle cx="160" cy="140" r="116" fill="none" stroke="#30405A" strokeWidth="1" />
            <path d={topPath} fill="none" stroke="#C9A761" strokeWidth="1.5" strokeOpacity="0.92" />
            <circle
              cx="160"
              cy="140"
              r="4.5"
              fill="#F4EAD5"
              className="cursor-pointer"
              onClick={() =>
                onSelectMarker(buildMarkerInfo('origin', 0, snapshot.anchorMs, snapshot.isExactTime))
              }
            />
            <circle
              cx={tipTopX}
              cy={tipTopY}
              r="5.5"
              fill="#FFFDF6"
              className="cursor-pointer"
              onClick={() =>
                onSelectMarker(
                  buildMarkerInfo('current', totalH, snapshot.anchorMs, snapshot.isExactTime),
                )
              }
            />
          </svg>
        </div>
      </div>
      {selectedMarker && (
        <p className="text-xs text-[#D9B66C] tabular-nums">
          Selected: {selectedMarker.title} — {selectedMarker.dateLabel} · {selectedMarker.angleDegrees.toFixed(1)}°
        </p>
      )}
    </div>
  );
}

export function ContinuingTimeSection({
  personName = 'Apshan Thapa Magar',
  isAdmin = false,
  onConfigureInAdmin,
}: ContinuingTimeSectionProps) {
  const [config, setConfig] = useState<ContinuingTimeConfig>(DEFAULT_CONTINUING_TIME_CONFIG);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [viewMode, setViewMode] = useState<SpiralViewMode>('perspective');
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [drawerTab, setDrawerTab] = useState<'none' | 'layers' | 'views' | 'guide' | 'marker'>(
    'none',
  );
  const [layers, setLayers] = useState<SpiralLayerVisibility>(DEFAULT_LAYER_VISIBILITY);
  const [webglError, setWebglError] = useState('');
  const [selectedMarker, setSelectedMarker] = useState<SpiralMarkerInfo | null>(null);
  const [hoverInfo, setHoverInfo] = useState<SpiralHoverInfo | null>(null);
  const [zoomMeta, setZoomMeta] = useState<{ ratio: number; hourlyCount: number }>({
    ratio: 1.25,
    hourlyCount: 0,
  });

  // Inline Admin Timestamp Editor state
  const [adminEditorOpen, setAdminEditorOpen] = useState(false);
  const [draftDate, setDraftDate] = useState(DEFAULT_CONTINUING_TIME_CONFIG.startDate);
  const [draftTime, setDraftTime] = useState('');
  const [draftPrecision, setDraftPrecision] = useState<'date_only' | 'exact'>('date_only');
  const [draftNote, setDraftNote] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminSaveMsg, setAdminSaveMsg] = useState('');
  const [adminSaveErr, setAdminSaveErr] = useState('');

  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const sceneCtrlRef = useRef<SpiralSceneController | null>(null);

  useEffect(() => {
    let active = true;
    void fetchContinuingTimeConfig().then((loaded) => {
      if (!active) return;
      setConfig(loaded);
      setDraftDate(loaded.startDate);
      setDraftTime(loaded.startTime);
      setDraftPrecision(loaded.startPrecision);
      setDraftNote(loaded.note);
      sceneCtrlRef.current?.updateConfig(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const container = canvasWrapRef.current;
    if (!container || webglError) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) setAutoOrbit(false);

    const ctrl = createConicalSpiralScene(
      container,
      config,
      {
        onSelectMarker: (m) => {
          setSelectedMarker(m);
          if (m) {
            setDrawerTab('marker');
          } else {
            setDrawerTab((prev) => (prev === 'marker' ? 'none' : prev));
          }
        },
        onHoverMarker: (h) => setHoverInfo(h),
        onWebGLUnavailable: (reason) => setWebglError(reason),
        onUserCameraInteraction: () => setAutoOrbit(false),
        onZoomLevelChange: (ratio, hourlyCount) => {
          setZoomMeta((prev) =>
            Math.abs(prev.ratio - ratio) > 0.08 || prev.hourlyCount !== hourlyCount
              ? { ratio, hourlyCount }
              : prev,
          );
        },
      },
      { reducedMotion: prefersReduced, initialLayers: layers },
    );
    sceneCtrlRef.current = ctrl;

    return () => {
      ctrl.dispose();
      sceneCtrlRef.current = null;
    };
    // Initialize once; config & layer updates are dispatched via controller methods
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglError]);

  useEffect(() => {
    sceneCtrlRef.current?.updateConfig(config);
  }, [config]);

  const snapshot = useMemo(() => computeElapsedSnapshot(config, nowMs), [config, nowMs]);

  const handleViewMode = useCallback((mode: SpiralViewMode, focusHours?: number | null) => {
    setViewMode(mode);
    sceneCtrlRef.current?.setViewMode(mode, focusHours);
  }, []);

  const handleToggleLayer = useCallback((key: keyof SpiralLayerVisibility) => {
    setLayers((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      sceneCtrlRef.current?.setLayerVisibility({ [key]: next[key] });
      return next;
    });
  }, []);

  const handleApplyLayerPreset = useCallback((preset: 'sculpture' | 'technical') => {
    const next: SpiralLayerVisibility =
      preset === 'technical'
        ? {
            mainSpiral: true,
            wireframeCone: true,
            coneSurface: true,
            dailyRings: true,
            radialDivisions: true,
            longitudinalGuides: true,
            hourlyMarkers: true,
            backgroundGrid: true,
          }
        : {
            ...DEFAULT_LAYER_VISIBILITY,
          };
    setLayers(next);
    sceneCtrlRef.current?.setLayerVisibility(next);
    if (preset === 'technical') {
      setViewMode('wireframe');
      sceneCtrlRef.current?.setViewMode('wireframe');
    }
  }, []);

  const handleToggleAutoOrbit = useCallback(() => {
    setAutoOrbit((prev) => {
      const next = !prev;
      sceneCtrlRef.current?.setAutoOrbit(next);
      return next;
    });
  }, []);

  const handleFocusLiveEndpoint = useCallback(() => {
    setViewMode('perspective');
    sceneCtrlRef.current?.focusCurrentMoment();
  }, []);

  const handleFocusOrigin = useCallback(() => {
    setViewMode('perspective');
    sceneCtrlRef.current?.focusOrigin();
  }, []);

  const handleResetFull = useCallback(() => {
    setViewMode('perspective');
    setSelectedMarker(null);
    setDrawerTab((prev) => (prev === 'marker' ? 'none' : prev));
    sceneCtrlRef.current?.resetFullStructure();
  }, []);

  const handleToggleDrawerTab = useCallback((tab: 'layers' | 'views' | 'guide' | 'marker') => {
    setDrawerTab((prev) => (prev === tab ? 'none' : tab));
  }, []);

  const previewUtcIso = useMemo(() => {
    if (draftPrecision !== 'exact' || !draftTime.trim()) return '';
    const ms = kathmanduDateTimeToUtcMs(draftDate, draftTime);
    return ms !== null ? new Date(ms).toISOString() : '';
  }, [draftDate, draftTime, draftPrecision]);

  const handleSaveAdminTimestamp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingAdmin) return;
    setAdminSaveMsg('');
    setAdminSaveErr('');
    if (draftPrecision === 'exact' && !previewUtcIso) {
      setAdminSaveErr(
        'Enter a valid 24-hour time (HH:MM or HH:MM:SS) in Nepal Time, or choose Date Only.',
      );
      return;
    }
    setSavingAdmin(true);
    try {
      const saved = await saveContinuingTimeConfig({
        startDate: draftDate,
        startTime: draftPrecision === 'exact' ? draftTime : '',
        startPrecision: draftPrecision,
        timezone: 'Asia/Kathmandu',
        startTimestampIso: previewUtcIso,
        note: draftNote,
      });
      setConfig(saved);
      setAdminSaveMsg('Origin time configuration saved and synchronized.');
      setTimeout(() => setAdminEditorOpen(false), 900);
    } catch (err) {
      setAdminSaveErr(err instanceof Error ? err.message : 'Unable to save configuration.');
    } finally {
      setSavingAdmin(false);
    }
  };

  const completedRevolutions = Math.floor(snapshot.totalHoursExact / SPIRAL_HOURS_PER_TURN);
  const currentTurnProgressPct = Math.min(
    100,
    ((snapshot.totalHoursExact % SPIRAL_HOURS_PER_TURN) / SPIRAL_HOURS_PER_TURN) * 100,
  );
  const currentAngleDeg = (currentTurnProgressPct / 100) * 360;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#060911] text-[#ECE6D8] border-t border-[#182235]">
      {/* Quiet Editorial Header & Live Elapsed Telemetry Strip */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-4 border-b border-[#182235]">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#C9A761]">
              Chronological Geometry · {personName}
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl lg:text-[36px] text-[#F7F2E8] leading-tight">
              The Time That Continues
            </h1>
            <p className="text-sm text-[#9DA3AE] leading-relaxed">
              An ascending conical helix tracing every hour since{' '}
              <span className="text-[#E6DEC8]">{snapshot.startDateFormatted}</span> (Nepal Time).
              Each 24-hour revolution expands upward and outward across 24 radial divisions of 15°.
            </p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-2">
            <div className="text-xs px-3 py-1.5 border border-[#24314A] bg-[#0B101B] text-[#D8D1C2]">
              {snapshot.isExactTime ? (
                <span>
                  Verified Origin:{' '}
                  <strong className="font-medium text-[#F5EAD3]">{snapshot.anchorFormatted}</strong>
                </span>
              ) : (
                <span>
                  Confirmed Date:{' '}
                  <strong className="font-medium text-[#F5EAD3]">
                    {snapshot.startDateFormatted} (NPT)
                  </strong>
                  <span className="text-[#8E96A5]"> · Exact passing time pending confirmation</span>
                </span>
              )}
            </div>
            {isAdmin && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAdminSaveErr('');
                    setAdminSaveMsg('');
                    setAdminEditorOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 border border-[#423823] bg-[#17130D] text-[#E6C987] hover:bg-[#241D13] cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>
                    {adminEditorOpen ? 'Close Anchor Settings' : 'Configure Passing Timestamp'}
                  </span>
                </button>
                {onConfigureInAdmin && (
                  <button
                    type="button"
                    onClick={onConfigureInAdmin}
                    className="text-xs px-2.5 py-1.5 border border-[#273146] text-[#B8B2A5] hover:text-[#ECE6D8] cursor-pointer"
                  >
                    Open Admin
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Synchronized Tabular Elapsed Metrics Grid */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
          <div className="border border-[#1C263B] bg-[#0A0E18] p-3.5 sm:p-4">
            <div className="text-[11px] uppercase tracking-[0.12em] text-[#7E8EA8]">
              Days Elapsed
            </div>
            <div className="mt-1 font-serif text-2xl sm:text-3xl text-[#FAF5E9] tabular-nums">
              {snapshot.completedDays.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[11px] text-[#9AA5B8] tabular-nums">
              Rev {completedRevolutions + 1} · {currentAngleDeg.toFixed(1)}°
            </div>
          </div>

          <div className="border border-[#1C263B] bg-[#0A0E18] p-3.5 sm:p-4">
            <div className="text-[11px] uppercase tracking-[0.12em] text-[#7E8EA8]">
              Total Hours
            </div>
            <div className="mt-1 font-serif text-2xl sm:text-3xl text-[#E6D3A3] tabular-nums">
              {snapshot.isExactTime
                ? snapshot.totalHoursExact.toFixed(2)
                : snapshot.completedHours.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[11px] text-[#9AA5B8] tabular-nums">
              {snapshot.isExactTime ? 'Exact hourly progression' : 'Since 00:00 NPT date anchor'}
            </div>
          </div>

          <div className="border border-[#1C263B] bg-[#0A0E18] p-3.5 sm:p-4 col-span-2 sm:col-span-2">
            <div className="text-[11px] uppercase tracking-[0.12em] text-[#7E8EA8]">
              Calendar Progression (Nepal Time)
            </div>
            <div className="mt-1 font-serif text-xl sm:text-2xl text-[#FAF5E9] tabular-nums">
              {snapshot.calendar.years > 0 && `${snapshot.calendar.years}y `}
              {snapshot.calendar.months > 0 && `${snapshot.calendar.months}m `}
              {snapshot.calendar.days}d ·{' '}
              {String(snapshot.dayHours).padStart(2, '0')}:
              {String(snapshot.dayMinutes).padStart(2, '0')}:
              {String(snapshot.daySeconds).padStart(2, '0')}
            </div>
            <div className="mt-0.5 text-[11px] text-[#9AA5B8] tabular-nums">
              Current NPT: {snapshot.nowFormatted}
            </div>
          </div>

          <div className="border border-[#1C263B] bg-[#0A0E18] p-3.5 sm:p-4 col-span-2 lg:col-span-1">
            <div className="text-[11px] uppercase tracking-[0.12em] text-[#7E8EA8]">
              Angular Resolution
            </div>
            <div className="mt-1 font-serif text-xl sm:text-2xl text-[#DFD7C8] tabular-nums">
              1h = 15°
            </div>
            <div className="mt-0.5 text-[11px] text-[#9AA5B8] tabular-nums">
              {zoomMeta.hourlyCount.toLocaleString()} hourly ticks active
            </div>
          </div>
        </div>

        {/* Inline Administrator Anchor Time Configuration Drawer */}
        {isAdmin && adminEditorOpen && (
          <form
            onSubmit={handleSaveAdminTimestamp}
            className="mt-5 border border-[#423823] bg-[#0D111C] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293D] pb-3">
              <div>
                <h2 className="font-serif text-xl text-[#F5EAD3]">
                  Administrator Origin Timestamp Calibration
                </h2>
                <p className="text-xs text-[#9CA3B0]">
                  All times use fixed Nepal Time (Asia/Kathmandu · UTC+05:45). Leave precision as Date Only if exact passing time is not yet confirmed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdminEditorOpen(false)}
                className="p-1.5 text-[#8E96A5] hover:text-[#ECE6D8] cursor-pointer"
                aria-label="Close settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="block space-y-1 text-xs text-[#C7C0B2]">
                <span>Precision Mode</span>
                <select
                  value={draftPrecision}
                  onChange={(e) => setDraftPrecision(e.target.value as 'date_only' | 'exact')}
                  className="w-full bg-[#060911] border border-[#2C354A] px-3 py-2 text-sm text-[#F4EFE4]"
                >
                  <option value="date_only">Confirmed Date Only (20 Dec 2026)</option>
                  <option value="exact">Exact Confirmed Passing Time (NPT)</option>
                </select>
              </label>

              <label className="block space-y-1 text-xs text-[#C7C0B2]">
                <span>Confirmed Anchor Date (YYYY-MM-DD)</span>
                <input
                  type="date"
                  required
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="w-full bg-[#060911] border border-[#2C354A] px-3 py-2 text-sm text-[#F4EFE4]"
                />
              </label>

              <label className="block space-y-1 text-xs text-[#C7C0B2]">
                <span>Time of Day in Nepal Time (HH:MM:SS)</span>
                <input
                  type="time"
                  step={1}
                  disabled={draftPrecision === 'date_only'}
                  value={draftTime}
                  onChange={(e) => setDraftTime(e.target.value)}
                  placeholder="HH:MM:SS"
                  className="w-full bg-[#060911] border border-[#2C354A] px-3 py-2 text-sm text-[#F4EFE4] disabled:opacity-45"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs text-[#C7C0B2]">
              <span>Curator Context Note (optional, visible publicly only if entered)</span>
              <input
                type="text"
                maxLength={400}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="e.g. Verified family record in Kathmandu"
                className="w-full bg-[#060911] border border-[#2C354A] px-3 py-2 text-sm text-[#F4EFE4]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-[#9D978A] tabular-nums">
                {draftPrecision === 'exact' && previewUtcIso ? (
                  <span>
                    Converted UTC ISO: <code className="text-[#D9B66C]">{previewUtcIso}</code> ·{' '}
                    {formatKathmanduDateTime(Date.parse(previewUtcIso), true, true)}
                  </span>
                ) : (
                  <span>Date-only mode does not invent or display a passing hour/minute.</span>
                )}
              </div>
              <button
                type="submit"
                disabled={savingAdmin}
                className="px-4 py-2 bg-[#C9A761] text-[#0A0D14] font-medium text-xs hover:bg-[#DFBE75] cursor-pointer disabled:opacity-50"
              >
                {savingAdmin ? 'Saving...' : 'Save Anchor Configuration'}
              </button>
            </div>
            {adminSaveMsg && <p className="text-xs text-[#8CC497]">{adminSaveMsg}</p>}
            {adminSaveErr && <p className="text-xs text-[#E48C7C]">{adminSaveErr}</p>}
          </form>
        )}

        {config.note && (
          <p className="mt-3 text-xs italic text-[#9C9688]">Archive note: {config.note}</p>
        )}
      </section>

      {/* Slim External Command Toolbar (zero overlap with 3D canvas) */}
      {!webglError && (
        <div className="bg-[#080C15] border-b border-[#182235]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-2 flex flex-wrap items-center justify-between gap-2">
            {/* Left: Primary Viewing Modes */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <div className="flex items-center border border-[#1E293D] bg-[#060911]">
                {(
                  [
                    { id: 'perspective', label: 'Perspective' },
                    { id: 'side', label: 'Side' },
                    { id: 'top', label: 'Top' },
                    { id: 'wireframe', label: 'Wireframe' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleViewMode(m.id)}
                    className={`px-2.5 sm:px-3 py-1.5 text-[11px] uppercase tracking-[0.06em] cursor-pointer transition-colors ${
                      viewMode === m.id
                        ? 'bg-[#C9A761] text-[#0A0D14] font-medium'
                        : 'text-[#C4BEB0] hover:bg-[#121B2B]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="hidden sm:flex items-center gap-1 pl-2 border-l border-[#1C263B]">
                <button
                  type="button"
                  onClick={handleResetFull}
                  title="Frame complete conical spiral"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] text-[#CFC9BC] hover:bg-[#121B2B] cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Full</span>
                </button>
                <button
                  type="button"
                  onClick={handleFocusOrigin}
                  title="Focus starting origin"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] text-[#CFC9BC] hover:bg-[#121B2B] cursor-pointer"
                >
                  <Compass className="w-3 h-3" />
                  <span>Origin</span>
                </button>
                <button
                  type="button"
                  onClick={handleFocusLiveEndpoint}
                  title="Focus live moving endpoint"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] text-[#E6D3A3] hover:bg-[#121B2B] cursor-pointer"
                >
                  <Crosshair className="w-3 h-3" />
                  <span>Present</span>
                </button>
              </div>
            </div>

            {/* Right: Zoom, Orbit & Collapsible Drawer Toggles (ALL collapsed by default) */}
            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
              <div className="flex items-center border-r border-[#1C263B] pr-1.5 mr-0.5">
                <button
                  type="button"
                  onClick={() => sceneCtrlRef.current?.zoomBy(0.76)}
                  aria-label="Zoom in"
                  title="Zoom in"
                  className="p-1.5 text-[#CFC9BC] hover:bg-[#121B2B] cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => sceneCtrlRef.current?.zoomBy(1.32)}
                  aria-label="Zoom out"
                  title="Zoom out"
                  className="p-1.5 text-[#CFC9BC] hover:bg-[#121B2B] cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleAutoOrbit}
                  title={autoOrbit ? 'Pause gentle auto-orbit' : 'Resume gentle auto-orbit'}
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] text-[#CFC9BC] hover:bg-[#121B2B] cursor-pointer"
                >
                  {autoOrbit ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span className="hidden xl:inline">{autoOrbit ? 'Orbit On' : 'Paused'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetFull}
                  aria-label="Reset camera view"
                  title="Reset camera view"
                  className="p-1.5 text-[#CFC9BC] hover:bg-[#121B2B] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleToggleDrawerTab('layers')}
                aria-expanded={drawerTab === 'layers'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] border cursor-pointer transition-colors ${
                  drawerTab === 'layers'
                    ? 'bg-[#172133] border-[#C9A761] text-[#F5EAD3]'
                    : 'bg-[#060911] border-[#1E293D] text-[#C4BEB0] hover:border-[#3D5070]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Layers</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleDrawerTab('views')}
                aria-expanded={drawerTab === 'views'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] border cursor-pointer transition-colors ${
                  drawerTab === 'views'
                    ? 'bg-[#172133] border-[#C9A761] text-[#F5EAD3]'
                    : 'bg-[#060911] border-[#1E293D] text-[#C4BEB0] hover:border-[#3D5070]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Multi-View</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleDrawerTab('guide')}
                aria-expanded={drawerTab === 'guide'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] border cursor-pointer transition-colors ${
                  drawerTab === 'guide'
                    ? 'bg-[#172133] border-[#C9A761] text-[#F5EAD3]'
                    : 'bg-[#060911] border-[#1E293D] text-[#C4BEB0] hover:border-[#3D5070]'
                }`}
              >
                {drawerTab === 'guide' ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Guide</span>
              </button>

              {selectedMarker && (
                <button
                  type="button"
                  onClick={() => handleToggleDrawerTab('marker')}
                  aria-expanded={drawerTab === 'marker'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] border cursor-pointer transition-colors ${
                    drawerTab === 'marker'
                      ? 'bg-[#221D12] border-[#C9A761] text-[#F5EAD3]'
                      : 'bg-[#12100B] border-[#52452B] text-[#E6D3A3] hover:border-[#C9A761]'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Details</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Primary Unobstructed 3D Stage + Docked Collapsible Side Drawer */}
      <section className="relative w-full bg-[#060911] border-b border-[#182235]">
        <div className="flex flex-col lg:flex-row w-full">
          {/* 100% Unobstructed WebGL / Fallback Canvas Area */}
          <div className="relative w-full h-[70vh] min-h-[460px] md:h-[78vh] max-h-[920px] lg:flex-1 lg:min-w-0 bg-[#060911] overflow-hidden select-none">
            {webglError ? (
              <FallbackDualProjection
                config={config}
                nowMs={nowMs}
                selectedMarker={selectedMarker}
                onSelectMarker={(m) => {
                  setSelectedMarker(m);
                  if (m) setDrawerTab('marker');
                }}
              />
            ) : (
              <div ref={canvasWrapRef} className="absolute inset-0 w-full h-full" />
            )}

            {/* Transient Hover Tooltip only while actively pointing at a node */}
            {hoverInfo && !webglError && (
              <div
                className="pointer-events-none fixed z-30 px-2.5 py-1.5 bg-[#0A0E18]/95 border border-[#423823] text-[11px] text-[#F5EAD3] shadow-lg"
                style={{
                  left: Math.min(window.innerWidth - 230, hoverInfo.clientX + 14),
                  top: Math.max(12, hoverInfo.clientY - 46),
                }}
              >
                <div className="font-medium text-[#E6D3A3]">{hoverInfo.marker.title}</div>
                <div className="text-[#CFC9BC] tabular-nums">
                  {hoverInfo.marker.dateLabel} · {hoverInfo.marker.angleDegrees.toFixed(1)}°
                </div>
              </div>
            )}
          </div>

          {/* Docked Collapsible Side Panel (outside canvas on desktop, below on mobile) */}
          {drawerTab !== 'none' && (
            <aside className="w-full lg:w-[290px] xl:w-[310px] shrink-0 bg-[#090D16] border-t lg:border-t-0 lg:border-l border-[#1C263B] p-4 flex flex-col gap-4 max-h-[520px] lg:max-h-[920px] lg:h-[78vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#1A2438] pb-2.5">
                <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.12em]">
                  <span className="text-[#C9A761] font-medium">
                    {drawerTab === 'layers' && 'Geometry Layers'}
                    {drawerTab === 'views' && 'Synced Multi-View'}
                    {drawerTab === 'guide' && 'Reading Guide'}
                    {drawerTab === 'marker' && 'Node Inspection'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerTab('none')}
                  aria-label="Collapse side panel"
                  className="p-1 text-[#8E96A5] hover:text-[#FAF5E9] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {drawerTab === 'layers' && (
                <div className="space-y-3 text-[11px] text-[#C8C2B5]">
                  <div className="flex items-center justify-between text-[10px] text-[#8E9EB8]">
                    <span>Toggle individual elements</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleApplyLayerPreset('sculpture')}
                        className="text-[#C9A761] hover:underline cursor-pointer"
                      >
                        Clean
                      </button>
                      <span className="text-[#3C4B66]">·</span>
                      <button
                        type="button"
                        onClick={() => handleApplyLayerPreset('technical')}
                        className="text-[#9FB8DC] hover:underline cursor-pointer"
                      >
                        Technical
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {LAYER_META.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 p-2 border border-[#172133] bg-[#060911] cursor-pointer hover:border-[#304261]"
                      >
                        <input
                          type="checkbox"
                          checked={layers[item.key]}
                          onChange={() => handleToggleLayer(item.key)}
                          className="mt-0.5 accent-[#C9A761]"
                        />
                        <span className="leading-tight">
                          <span className="block text-[#E5DEC9]">{item.label}</span>
                          <span className="block text-[10px] text-[#7E8EA8] mt-0.5">
                            {item.detail}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {drawerTab === 'views' && (
                <MultiViewGeometryPanel
                  config={config}
                  nowMs={nowMs}
                  activeViewMode={viewMode}
                  selectedMarker={selectedMarker}
                  onSelectViewMode={(mode) => handleViewMode(mode)}
                />
              )}

              {drawerTab === 'guide' && (
                <div className="space-y-3 text-xs text-[#C8C2B5]">
                  <div className="space-y-2 p-3 border border-[#172133] bg-[#060911]">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FFFDF6] inline-block border border-[#C9A761] shrink-0" />
                      <span>Present moment (live reticle)</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rotate-45 bg-[#FFF5DC] inline-block shrink-0" />
                      <span>Yearly / Monthly boundaries</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rotate-45 bg-[#D9B66C] inline-block shrink-0" />
                      <span>Daily revolution rings (24h)</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#B5A68C] inline-block shrink-0" />
                      <span>Hourly ticks & nodes (15°)</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-[#F4EAD5] inline-block shrink-0" />
                      <span>Origin point (bottom center)</span>
                    </div>
                  </div>
                  <div className="space-y-1.5 text-[11px] text-[#9AA5B8] leading-relaxed">
                    <p>
                      <strong className="text-[#E5DEC9] font-medium">Side View:</strong> Orthographic elevation revealing the exact ascending cone silhouette and flat daily datum lines.
                    </p>
                    <p>
                      <strong className="text-[#E5DEC9] font-medium">Top View:</strong> Orthographic plan dividing each 24-hour revolution into twenty-four 15° angular sectors.
                    </p>
                    <p>
                      <strong className="text-[#E5DEC9] font-medium">Wireframe:</strong> Rotatable technical construction mode with live bounding calipers (H, R).
                    </p>
                  </div>
                </div>
              )}

              {drawerTab === 'marker' && selectedMarker && (
                <div className="space-y-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-[#C9A761]">
                      {TIER_LABELS[selectedMarker.tier]}
                    </div>
                    <h3 className="font-serif text-xl text-[#FAF5E9] leading-snug mt-0.5">
                      {selectedMarker.title}
                    </h3>
                    <p className="text-xs text-[#8E96A5]">{selectedMarker.subtitle}</p>
                  </div>

                  <div className="border-t border-[#1A2438] pt-3 space-y-2 text-xs tabular-nums">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7E8EA8]">Nepal Time Date</span>
                      <span className="text-[#EFE9DC]">{selectedMarker.dateLabel}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7E8EA8]">Time Context</span>
                      <span className="text-[#EFE9DC] text-right">{selectedMarker.timeLabel}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7E8EA8]">Elapsed</span>
                      <span className="text-[#E6D3A3]">{selectedMarker.elapsedLabel}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7E8EA8]">Revolution</span>
                      <span className="text-[#CFC9BC]">
                        Turn #{selectedMarker.revolutionNumber + 1}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7E8EA8]">Angular Position</span>
                      <span className="text-[#9FB8DC]">
                        {selectedMarker.angleDegrees.toFixed(1)}° (
                        {selectedMarker.hourWithinDay.toFixed(1)}h / 24h)
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#1A2438] grid grid-cols-2 gap-1.5">
                    {selectedMarker.tier !== 'current' && !webglError && (
                      <button
                        type="button"
                        onClick={() => sceneCtrlRef.current?.focusHours(selectedMarker.hours)}
                        className="px-2.5 py-1.5 text-[11px] border border-[#2C364D] bg-[#101624] text-[#DFD8C8] hover:border-[#C9A761]/60 cursor-pointer"
                      >
                        Focus Point
                      </button>
                    )}
                    {!webglError && (
                      <button
                        type="button"
                        onClick={() => handleViewMode('top', selectedMarker.hours)}
                        className="px-2.5 py-1.5 text-[11px] border border-[#2C364D] bg-[#101624] text-[#9FB8DC] hover:border-[#6F89B0] cursor-pointer"
                      >
                        Inspect Top
                      </button>
                    )}
                    {!webglError && (
                      <button
                        type="button"
                        onClick={() => handleViewMode('side', selectedMarker.hours)}
                        className="px-2.5 py-1.5 text-[11px] border border-[#2C364D] bg-[#101624] text-[#9FB8DC] hover:border-[#6F89B0] cursor-pointer"
                      >
                        Inspect Side
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleFocusLiveEndpoint}
                      className="px-2.5 py-1.5 text-[11px] bg-[#C9A761] text-[#0A0D14] font-medium hover:bg-[#DFBE75] cursor-pointer col-span-2"
                    >
                      Return to Present Moment
                    </button>
                  </div>
                </div>
              )}

              {/* Mobile Focus Shortcuts inside drawer */}
              <div className="sm:hidden pt-3 border-t border-[#1A2438] flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleResetFull}
                  className="px-2.5 py-1.5 text-[11px] border border-[#1E293D] text-[#CFC9BC] cursor-pointer"
                >
                  Full Cone
                </button>
                <button
                  type="button"
                  onClick={handleFocusOrigin}
                  className="px-2.5 py-1.5 text-[11px] border border-[#1E293D] text-[#CFC9BC] cursor-pointer"
                >
                  Origin
                </button>
                <button
                  type="button"
                  onClick={handleFocusLiveEndpoint}
                  className="px-2.5 py-1.5 text-[11px] border border-[#423823] text-[#E6D3A3] cursor-pointer"
                >
                  Present
                </button>
              </div>
            </aside>
          )}
        </div>

        {/* Quiet Single-Line Interaction Hint Strip Beneath Stage */}
        {!webglError && (
          <div className="bg-[#070B13] border-t border-[#141C2B] px-4 sm:px-6 lg:px-10 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#78859C]">
            <span>Drag to orbit · Right-drag to pan · Scroll or pinch to zoom · Click any node to inspect</span>
            <span className="tabular-nums text-[#8E9BB2]">
              Active view: <strong className="uppercase text-[#C9A761] font-medium">{viewMode}</strong>
              {selectedMarker ? ` · Selected: ${selectedMarker.title}` : ''}
            </span>
          </div>
        )}
      </section>

      {/* Quiet Editorial Key Beneath Stage */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 border-t border-[#182235] grid grid-cols-1 md:grid-cols-4 gap-6 text-xs text-[#9AA5B8] leading-relaxed">
        <div>
          <h2 className="font-serif text-base text-[#EAE3D3] mb-1">Side Elevation (Orthographic)</h2>
          <p>
            True parallel projection reveals the exact ascending cone silhouette and aligns every completed 24-hour ring as a flat horizontal datum line.
          </p>
        </div>
        <div>
          <h2 className="font-serif text-base text-[#EAE3D3] mb-1">Top Plan (24 × 15°)</h2>
          <p>
            Directly overhead, each hour progresses exactly 15° clockwise around the central axis; 6h = 90°, 12h = 180°, and 24h completes one full outward turn.
          </p>
        </div>
        <div>
          <h2 className="font-serif text-base text-[#EAE3D3] mb-1">Technical Wireframe</h2>
          <p>
            Rotatable construction view emphasizing longitudinal meridians, radial divisions, daily rings, hourly ticks, and live bounding calipers (H, R).
          </p>
        </div>
        <div>
          <h2 className="font-serif text-base text-[#EAE3D3] mb-1">Continuous Retention</h2>
          <p>
            Historical turns fade quietly for visual depth without disappearing; every past hour, day, month, and year remains anchored to the starting point.
          </p>
        </div>
      </section>
    </div>
  );
}
