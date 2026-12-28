import { useMemo, useState } from 'react';
import { Compass, Footprints, MapPin, Navigation, X } from 'lucide-react';
import {
  CREEK_POINTS,
  HILLTOP_ANCHOR,
  PARK_BOUNDS,
  PARK_BRIDGES,
  PARK_PATHS,
  PARK_ROUTES,
  PARK_ZONES,
  sampleLakeShoreline,
  type MeasuredParkRoute,
  type ParkZoneId,
} from '../../lib/parkLayout';
import { GARDEN_BEDS } from '../../lib/gardenCatalog';

interface ParkMapModalProps {
  open: boolean;
  onClose: () => void;
  playerPos: { x: number; z: number; yaw: number };
  activeZone: ParkZoneId;
  onJumpToZone: (zone: ParkZoneId) => void;
  onStartGuidedWalk?: (zone: ParkZoneId) => void;
  activeGuideWaypoints?: { x: number; z: number }[];
  highContrastMarkers?: boolean;
}

const SVG_SIZE = 600;
const PAD = 24;
const SPAN = PARK_BOUNDS.maxX - PARK_BOUNDS.minX; // 376 m

function worldToSvg(x: number, z: number): { sx: number; sy: number } {
  const inner = SVG_SIZE - PAD * 2;
  const sx = PAD + ((x - PARK_BOUNDS.minX) / SPAN) * inner;
  const sy = PAD + ((z - PARK_BOUNDS.minZ) / SPAN) * inner;
  return { sx, sy };
}

function polylinePath(pts: { x: number; z: number }[], closed = false): string {
  if (pts.length === 0) return '';
  const cmds = pts.map((p, idx) => {
    const { sx, sy } = worldToSvg(p.x, p.z);
    return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
  });
  if (closed) cmds.push('Z');
  return cmds.join(' ');
}

export function ParkMapModal({
  open,
  onClose,
  playerPos,
  activeZone,
  onJumpToZone,
  onStartGuidedWalk,
  activeGuideWaypoints = [],
  highContrastMarkers = false,
}: ParkMapModalProps) {
  const [selectedRoute, setSelectedRoute] = useState<MeasuredParkRoute | null>(null);
  const [focusedZoneId, setFocusedZoneId] = useState<ParkZoneId>(activeZone);
  const guidePathD = useMemo(
    () => (activeGuideWaypoints.length > 1 ? polylinePath(activeGuideWaypoints, false) : ''),
    [activeGuideWaypoints],
  );

  const lakePathD = useMemo(() => polylinePath(sampleLakeShoreline(48, 1), true), []);
  const creekPathD = useMemo(() => polylinePath(CREEK_POINTS, false), []);

  const focusedZone = useMemo(
    () => PARK_ZONES.find((z) => z.id === focusedZoneId) || PARK_ZONES[0],
    [focusedZoneId],
  );

  const playerSvg = worldToSvg(playerPos.x, playerPos.z);
  const distToFocused = Math.round(
    Math.hypot(focusedZone.spawn.x - playerPos.x, focusedZone.spawn.z - playerPos.z),
  );

  if (!open) return null;

  const coreIds = new Set<ParkZoneId>([
    'entrance',
    'memorial',
    'candles',
    'community',
    'woodland',
    'lawn',
    'sanctuary',
    'outer_loop',
  ]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F241F]/65 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Full Park Exploration Map"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-lg border border-[#D4CCC0] bg-[#FAF6EE] shadow-2xl flex flex-col lg:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Interactive SVG Map Panel */}
        <div className="flex-1 p-4 sm:p-5 bg-[#F2EDE2] border-b lg:border-b-0 lg:border-r border-[#DDD5C7]">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-serif text-lg sm:text-xl text-[#273128]">
                Apshan Thapa Magar Memorial Park
              </h2>
              <p className="text-xs text-[#5E635A]">
                376 m × 376 m Explorable Grounds · 19 Connected Districts
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden p-1.5 rounded border border-[#D4CCC0] bg-[#FAF6EE] text-[#353D34]"
              aria-label="Close map"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative aspect-square w-full max-w-[540px] mx-auto rounded border border-[#CFC6B8] bg-[#E8E6DA] overflow-hidden shadow-inner">
            <svg viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`} className="w-full h-full select-none">
              {/* Subtle core park boundary ring */}
              <circle
                cx={SVG_SIZE / 2}
                cy={SVG_SIZE / 2}
                r={(56 / SPAN) * (SVG_SIZE - PAD * 2)}
                fill="#DFE3D2"
                stroke="#B8BBA7"
                strokeDasharray="4 4"
                strokeWidth="1.2"
              />

              {/* Hilltop contour hint */}
              {(() => {
                const h = worldToSvg(HILLTOP_ANCHOR.x, HILLTOP_ANCHOR.z);
                return (
                  <g>
                    <circle cx={h.sx} cy={h.sy} r={62} fill="#D5D7C3" opacity={0.55} />
                    <circle cx={h.sx} cy={h.sy} r={38} fill="#C9CCB6" opacity={0.55} />
                    <circle cx={h.sx} cy={h.sy} r={18} fill="#BDC0A8" opacity={0.7} />
                  </g>
                );
              })()}

              {/* Flowing Creek */}
              <path
                d={creekPathD}
                fill="none"
                stroke="#6C9EA9"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Naturalistic Lake */}
              <path
                d={lakePathD}
                fill="#6C9EA9"
                stroke="#4F7C86"
                strokeWidth="2"
              />

              {/* All Walking Paths */}
              {PARK_PATHS.map((path) => {
                const isHighlighted = selectedRoute?.pathIds.includes(path.id);
                return (
                  <path
                    key={path.id}
                    d={polylinePath(path.points, path.closed)}
                    fill="none"
                    stroke={isHighlighted ? selectedRoute!.colorHex : '#D2C6B0'}
                    strokeWidth={isHighlighted ? 5.5 : path.id === 'grand-outer-loop' ? 3.8 : 2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={selectedRoute && !isHighlighted ? 0.35 : 0.96}
                  />
                );
              })}

              {/* Active Guided Navigation Route */}
              {guidePathD && (
                <path
                  d={guidePathD}
                  fill="none"
                  stroke="#2B6B44"
                  strokeWidth="4.6"
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Raised Flower Beds in Community & Memorial Core */}
              {GARDEN_BEDS.map((bed) => {
                const p = worldToSvg(bed.centerX, bed.centerZ);
                return (
                  <circle
                    key={bed.id}
                    cx={p.sx}
                    cy={p.sy}
                    r={3.2}
                    fill="#9D6B5A"
                    opacity={0.78}
                  />
                );
              })}

              {/* Pedestrian Bridges */}
              {PARK_BRIDGES.map((b) => {
                const p = worldToSvg(b.x, b.z);
                return (
                  <rect
                    key={b.id}
                    x={p.sx - 5}
                    y={p.sy - 3}
                    width={10}
                    height={6}
                    rx={1}
                    fill="#6E553D"
                    stroke="#FAF6EE"
                    strokeWidth="0.9"
                  />
                );
              })}

              {/* District Interactive Pins */}
              {PARK_ZONES.filter((z) => z.id !== 'outer_loop').map((z) => {
                const p = worldToSvg(z.spawn.x, z.spawn.z);
                const isCore = coreIds.has(z.id);
                const isSel = z.id === focusedZoneId;
                return (
                  <g
                    key={z.id}
                    className="cursor-pointer"
                    onClick={() => setFocusedZoneId(z.id)}
                  >
                    <circle
                      cx={p.sx}
                      cy={p.sy}
                      r={isSel ? (highContrastMarkers ? 11 : 9) : highContrastMarkers ? 8 : isCore ? 5.5 : 6.5}
                      fill={isSel ? '#1E2C21' : isCore ? '#3F5A45' : '#7A5B36'}
                      stroke={highContrastMarkers ? '#FFFFFF' : '#FAF6EE'}
                      strokeWidth={isSel || highContrastMarkers ? 2.6 : 1.4}
                    />
                    <text
                      x={p.sx}
                      y={p.sy - (isSel ? 12 : 9)}
                      textAnchor="middle"
                      fontSize={isSel ? 11 : 9.2}
                      fontWeight={isSel ? 700 : 500}
                      fill="#232B24"
                      style={{ paintOrder: 'stroke', stroke: '#FAF6EE', strokeWidth: 3 }}
                    >
                      {z.shortLabel}
                    </text>
                  </g>
                );
              })}

              {/* Live Visitor Location Marker */}
              <g transform={`translate(${playerSvg.sx}, ${playerSvg.sy})`}>
                <circle r={11} fill="#B84B3E" opacity={0.22} />
                <circle r={5.2} fill="#B84B3E" stroke="#FAF6EE" strokeWidth={1.8} />
                <line
                  x1={0}
                  y1={0}
                  x2={-Math.sin(playerPos.yaw) * 14}
                  y2={-Math.cos(playerPos.yaw) * 14}
                  stroke="#B84B3E"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              </g>

              {/* Compass Rose */}
              <g transform="translate(556, 44)">
                <circle r={18} fill="#FAF6EE" opacity={0.85} stroke="#C7BEB0" />
                <text y={-4} textAnchor="middle" fontSize={10} fontWeight={700} fill="#344036">
                  N
                </text>
                <text y={12} textAnchor="middle" fontSize={9} fill="#6C7066">
                  S
                </text>
              </g>
            </svg>

            {/* Legend */}
            <div className="absolute bottom-2 left-2 flex flex-wrap gap-2 rounded bg-[#FAF6EE]/90 border border-[#D4CCC0] px-2.5 py-1 text-[10px] text-[#4B5149]">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#B84B3E]" /> You
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#4F6553]" /> Original Core
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#7A5B36]" /> New Districts
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#6C9EA9]" /> Lake & Creek
              </span>
            </div>
          </div>
        </div>

        {/* Side Guide Panel: Focused District & Walking Routes */}
        <div className="w-full lg:w-[330px] p-4 sm:p-5 flex flex-col gap-4">
          <div className="hidden lg:flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded border border-[#D4CCC0] bg-[#FAF6EE] hover:bg-[#EFE9DC] text-[#353D34]"
              aria-label="Close map"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Selected District Card */}
          <div className="rounded border border-[#D6CEC2] bg-[#FFFFFF] p-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#6D7268] flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> Selected Location
                </div>
                <h3 className="font-serif text-base text-[#232D24] mt-0.5">{focusedZone.label}</h3>
              </div>
              <span className="text-xs font-medium text-[#526052] whitespace-nowrap">
                {distToFocused} m away
              </span>
            </div>
            <p className="text-xs text-[#595F56] mt-1.5 leading-relaxed">
              {focusedZone.description}
            </p>
            <div className="mt-3 flex flex-col gap-1.5">
              {onStartGuidedWalk && focusedZone.id !== 'outer_loop' && (
                <button
                  type="button"
                  onClick={() => {
                    onStartGuidedWalk(focusedZone.id);
                    onClose();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded bg-[#36493A] hover:bg-[#2A3B2D] text-[#FAF6EE] text-xs font-medium py-2 px-3 transition-colors cursor-pointer"
                >
                  <Footprints className="w-3.5 h-3.5" />
                  Guide Walk to {focusedZone.shortLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onJumpToZone(focusedZone.id);
                  onClose();
                }}
                className={`w-full inline-flex items-center justify-center gap-1.5 rounded text-xs font-medium py-2 px-3 transition-colors cursor-pointer ${
                  onStartGuidedWalk && focusedZone.id !== 'outer_loop'
                    ? 'border border-[#C9C1B3] bg-[#F5F1E9] hover:bg-[#E8E1D4] text-[#2F3B31]'
                    : 'bg-[#36493A] hover:bg-[#2A3B2D] text-[#FAF6EE]'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                Visit {focusedZone.shortLabel}
              </button>
            </div>
          </div>

          {/* Measured Walking Routes */}
          <div className="flex-1 overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <div className="text-[11px] uppercase tracking-wider text-[#6D7268] flex items-center gap-1">
                <Footprints className="w-3 h-3" /> Walking Routes
              </div>
              {selectedRoute && (
                <button
                  type="button"
                  onClick={() => setSelectedRoute(null)}
                  className="text-[11px] text-[#5C665A] underline"
                >
                  Clear highlight
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              {PARK_ROUTES.map((route) => {
                const active = selectedRoute?.id === route.id;
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => setSelectedRoute(active ? null : route)}
                    className={`w-full text-left rounded border p-2.5 transition-colors ${
                      active
                        ? 'border-[#3B4E3F] bg-[#EFECE3]'
                        : 'border-[#DFD8CC] bg-[#FAF8F2] hover:bg-[#F3EFE6]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2B352C]">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: route.colorHex }}
                        />
                        {route.name}
                      </span>
                      <span className="text-[11px] text-[#555D53] whitespace-nowrap">
                        {route.lengthM} m
                      </span>
                    </div>
                    <p className="text-[11px] text-[#666C63] mt-1 leading-snug">
                      {route.description}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-[#757A71]">
                      <span>~{route.estimatedMinutes} min walk</span>
                      <span>·</span>
                      <span>{route.difficulty}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-1 border-t border-[#DFD8CC] flex items-center justify-between text-[11px] text-[#686E65]">
            <span className="inline-flex items-center gap-1">
              <Compass className="w-3.5 h-3.5" /> Live visitor marker
            </span>
            <button
              type="button"
              onClick={() => {
                onJumpToZone('outer_loop');
                onClose();
              }}
              className="underline hover:text-[#2D382E]"
            >
              Aerial Park Overview
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
