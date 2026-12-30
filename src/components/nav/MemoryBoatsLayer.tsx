import { useEffect, useRef, useState } from 'react';
import { LIVING_WATER_CONFIG, resolveWaterTimeTheme } from '../../lib/livingWaterConfig';
import { getWaterEngineState } from '../../lib/livingWaterEngine';

export type MemoryBoatVariant = 'auto' | 'paper' | 'diyo';

export interface LaunchBoatOptions {
  variant?: MemoryBoatVariant;
}

interface ActiveBoat {
  id: number;
  variant: 'paper' | 'diyo';
  /** Slight vertical wave offset in px */
  waveOffsetY: number;
  /** Subtle scale variance for natural hand-made feel */
  scale: number;
  durationMs: number;
}

type BoatListener = (opts: LaunchBoatOptions) => void;

const boatListeners = new Set<BoatListener>();

/**
 * Pure helper to cap concurrent boats cleanly at `maxActive`.
 */
export function enforceBoatLimit<T>(boats: T[], next: T, maxActive: number): T[] {
  const cap = Math.max(1, maxActive);
  return [...boats, next].slice(-cap);
}

/**
 * Launch a small paper boat (or a glowing diyo at night / dark water) across
 * the navbar waves for ~12s with a thin trailing wake. Safe to call from anywhere.
 */
export function launchBoat(options: LaunchBoatOptions = {}): void {
  if (!LIVING_WATER_CONFIG.boats.enabled) return;
  if (typeof window === 'undefined') return;
  if (getWaterEngineState().reducedMotion) return;

  boatListeners.forEach((fn) => fn(options));
}

declare global {
  interface Window {
    launchBoat?: (options?: LaunchBoatOptions) => void;
  }
}

function PaperBoatSvg() {
  return (
    <svg
      width="32"
      height="20"
      viewBox="0 0 32 20"
      fill="none"
      aria-hidden="true"
      className="block drop-shadow-[0_2px_3px_rgba(20,52,60,0.2)]"
    >
      {/* Center folded sail */}
      <path d="M16 2.5L22.5 13H9.5L16 2.5Z" fill="#F7F5EF" stroke="#14343C" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M16 2.5L18.6 13H16V2.5Z" fill="#DDEDEC" opacity="0.85" />
      {/* Hull */}
      <path d="M2 12.2H30L25.2 17.5H6.8L2 12.2Z" fill="#F7F5EF" stroke="#14343C" strokeWidth="0.95" strokeLinejoin="round" />
      <path d="M6.8 17.5L16 12.2L25.2 17.5H6.8Z" fill="#DDEDEC" opacity="0.65" />
      {/* Soft center fold crease */}
      <path d="M16 12.2V17.5" stroke="#3E7F8A" strokeWidth="0.7" opacity="0.65" />
    </svg>
  );
}

function DiyoSvg() {
  return (
    <svg
      width="28"
      height="22"
      viewBox="0 0 28 22"
      fill="none"
      aria-hidden="true"
      className="block"
    >
      {/* Soft warm glow halo */}
      <ellipse cx="14" cy="9.5" rx="9" ry="7" fill="rgba(246, 223, 152, 0.3)" />
      {/* Subtle flickering golden flame */}
      <g className="water-diyo-flame" style={{ transformOrigin: '14px 12px' }}>
        <path
          d="M14 3.2C16 6.2 17.2 8.2 17.2 9.9C17.2 11.7 15.8 12.9 14 12.9C12.2 12.9 10.8 11.7 10.8 9.9C10.8 8.2 12 6.2 14 3.2Z"
          fill="#E8A04C"
        />
        <path
          d="M14 5.8C15.1 7.6 15.7 8.9 15.7 9.9C15.7 11 14.9 11.7 14 11.7C13.1 11.7 12.3 11 12.3 9.9C12.3 8.9 12.9 7.6 14 5.8Z"
          fill="#F9E7A8"
        />
      </g>
      {/* Hand-shaped clay diyo bowl */}
      <path
        d="M4.5 13C4.5 12.4 5.2 12 6 12H22C22.8 12 23.5 12.4 23.5 13C23.5 16.2 19.6 18.6 14 18.6C8.4 18.6 4.5 16.2 4.5 13Z"
        fill="#A46246"
        stroke="#6B3B28"
        strokeWidth="0.9"
      />
      <path
        d="M6.8 12.8H21.2C20.2 14.2 17.4 15 14 15C10.6 15 7.8 14.2 6.8 12.8Z"
        fill="#D68D5E"
        opacity="0.72"
      />
      {/* Warm reflection shimmer on the water directly beneath */}
      <ellipse cx="14" cy="20" rx="8.5" ry="1.4" fill="rgba(246, 223, 152, 0.34)" />
    </svg>
  );
}

/**
 * Feature 2: Decorative layer floating small paper boats (or diyos on dark/night water)
 * across the navbar bottom waves. Max 3 concurrent boats, ~12s voyage with trailing wake.
 */
export function MemoryBoatsLayer({ darkSurface = false }: { darkSurface?: boolean }) {
  const [boats, setBoats] = useState<ActiveBoat[]>([]);
  const nextIdRef = useRef(0);
  const timersRef = useRef<Map<number, number>>(new Map());
  const darkSurfaceRef = useRef(darkSurface);
  darkSurfaceRef.current = darkSurface;

  useEffect(() => {
    if (!LIVING_WATER_CONFIG.boats.enabled) return;

    const handleLaunch: BoatListener = (options) => {
      if (getWaterEngineState().reducedMotion) return;

      const isNight =
        typeof window !== 'undefined' &&
        resolveWaterTimeTheme(new Date(), window.location.search) === 'night';

      const variant: 'paper' | 'diyo' =
        options.variant === 'paper'
          ? 'paper'
          : options.variant === 'diyo'
            ? 'diyo'
            : darkSurfaceRef.current || isNight
              ? 'diyo'
              : 'paper';

      const id = ++nextIdRef.current;
      const baseDuration = LIVING_WATER_CONFIG.boats.durationMs;
      const speed = Math.max(0.25, LIVING_WATER_CONFIG.boats.speed);
      const durationMs = Math.round(baseDuration / speed);
      const boat: ActiveBoat = {
        id,
        variant,
        waveOffsetY: (id % 3) * 2 - 2,
        scale: 0.94 + (id % 3) * 0.05,
        durationMs,
      };

      setBoats((prev) => {
        const next = enforceBoatLimit(prev, boat, LIVING_WATER_CONFIG.boats.maxActive);
        // Clean up timer for any evicted oldest boat
        const activeIds = new Set(next.map((b) => b.id));
        timersRef.current.forEach((timerId, existingId) => {
          if (!activeIds.has(existingId)) {
            window.clearTimeout(timerId);
            timersRef.current.delete(existingId);
          }
        });
        return next;
      });

      const timerId = window.setTimeout(() => {
        setBoats((prev) => prev.filter((b) => b.id !== id));
        timersRef.current.delete(id);
      }, durationMs + 300);
      timersRef.current.set(id, timerId);
    };

    boatListeners.add(handleLaunch);
    window.launchBoat = launchBoat;

    return () => {
      boatListeners.delete(handleLaunch);
      if (window.launchBoat === launchBoat) {
        delete window.launchBoat;
      }
      timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      timersRef.current.clear();
    };
  }, []);

  if (!LIVING_WATER_CONFIG.boats.enabled || boats.length === 0) return null;

  return (
    <div className="water-boats-layer" aria-hidden="true">
      {boats.map((boat) => (
        <div
          key={boat.id}
          className="water-boat-voyage"
          data-variant={boat.variant}
          style={{
            bottom: `${9 + boat.waveOffsetY}px`,
            animationDuration: `${boat.durationMs}ms`,
          }}
        >
          <div style={{ transform: `scale(${boat.scale})`, transformOrigin: 'bottom center' }}>
            <div className="water-boat-bob">
              {/* Thin trailing wake gliding behind the hull */}
              <span className="water-boat-wake" />
              {boat.variant === 'diyo' ? <DiyoSvg /> : <PaperBoatSvg />}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
