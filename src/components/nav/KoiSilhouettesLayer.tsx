import { useEffect, useRef } from 'react';
import { LIVING_WATER_CONFIG } from '../../lib/livingWaterConfig';
import { subscribeWaterFrame, type LivingWaterEngineState } from '../../lib/livingWaterEngine';

interface KoiState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseSpeed: number;
  phase: number;
  dartTimer: number;
  size: number;
}

interface KoiSilhouettesLayerProps {
  headerRef: React.RefObject<HTMLElement | null>;
  engineState: LivingWaterEngineState;
  darkSurface?: boolean;
}

/**
 * Feature 7: Two delicate, low-opacity swimming koi silhouettes gliding behind
 * the navbar glass layer. Uses the shared rAF engine loop, gently darts away
 * from pointer/tap, and disables completely in Lite or reduced-motion mode.
 */
export function KoiSilhouettesLayer({
  headerRef,
  engineState,
  darkSurface = false,
}: KoiSilhouettesLayerProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const fishRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tailRefs = useRef<(SVGPathElement | null)[]>([]);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -999,
    y: -999,
    active: false,
  });

  const enabled =
    LIVING_WATER_CONFIG.koi.enabled &&
    !engineState.liteMode &&
    !engineState.reducedMotion;

  useEffect(() => {
    if (!enabled) return;

    const headerEl = headerRef.current;
    const layerEl = layerRef.current;
    if (!layerEl) return;

    const width = () => Math.max(320, layerEl.clientWidth || window.innerWidth);
    const height = () => Math.max(48, layerEl.clientHeight || 64);

    const w0 = width();
    const h0 = height();
    const koi: KoiState[] = [
      {
        x: w0 * 0.24,
        y: h0 * 0.42,
        vx: 16,
        vy: 1.4,
        baseSpeed: 15,
        phase: 0.4,
        dartTimer: 0,
        size: 1,
      },
      {
        x: w0 * 0.72,
        y: h0 * 0.62,
        vx: -13,
        vy: -1.1,
        baseSpeed: 12.5,
        phase: 2.3,
        dartTimer: 0,
        size: 0.86,
      },
    ];

    const onPointerMove = (e: PointerEvent) => {
      const rect = layerEl.getBoundingClientRect();
      pointerRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      };
    };

    const onPointerLeave = () => {
      pointerRef.current.active = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      const rect = layerEl.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (const f of koi) {
        const dx = f.x - px;
        const dy = f.y - py;
        const dist = Math.hypot(dx, dy);
        if (dist < 160 && dist > 1) {
          const boost = 64 * (1 - dist / 160) + 28;
          f.vx = (dx / dist) * boost;
          f.vy = (dy / dist) * (boost * 0.55);
          f.dartTimer = 1.25;
        }
      }
    };

    headerEl?.addEventListener('pointermove', onPointerMove, { passive: true });
    headerEl?.addEventListener('pointerleave', onPointerLeave, { passive: true });
    headerEl?.addEventListener('pointerdown', onPointerDown, { passive: true });

    const speedMul = Math.max(0.4, LIVING_WATER_CONFIG.koi.speed);

    const unsubscribe = subscribeWaterFrame((now, dtMs) => {
      const dt = Math.min(0.05, dtMs / 1000) * speedMul;
      const w = width();
      const h = height();
      const ptr = pointerRef.current;

      koi.forEach((f, idx) => {
        // Gentle dart away when pointer passes close
        if (ptr.active) {
          const dx = f.x - ptr.x;
          const dy = f.y - ptr.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 105 && dist > 1) {
            const push = (1 - dist / 105) * 95 * dt;
            f.vx += (dx / dist) * push;
            f.vy += (dy / dist) * push * 0.65;
            f.dartTimer = Math.max(f.dartTimer, 0.7);
          }
        }

        if (f.dartTimer > 0) {
          f.dartTimer = Math.max(0, f.dartTimer - dt);
        }

        // Smoothly steer back toward tranquil cruising speed
        const speed = Math.hypot(f.vx, f.vy) || 1;
        const targetSpeed = f.dartTimer > 0 ? Math.min(72, f.baseSpeed * 3.1) : f.baseSpeed;
        const blendedSpeed = speed + (targetSpeed - speed) * Math.min(1, dt * 1.9);
        f.vx = (f.vx / speed) * blendedSpeed;
        f.vy = (f.vy / speed) * blendedSpeed + Math.sin(now * 0.001 + f.phase) * 1.2 * dt;

        // Soft vertical bounce inside navbar water band
        const marginY = 12;
        if (f.y < marginY) {
          f.vy = Math.abs(f.vy) + 4 * dt;
          f.y = marginY;
        } else if (f.y > h - marginY) {
          f.vy = -Math.abs(f.vy) - 4 * dt;
          f.y = h - marginY;
        }

        f.x += f.vx * dt;
        f.y += f.vy * dt;

        // Wrap gently horizontally past the edges
        if (f.x > w + 48) f.x = -46;
        if (f.x < -48) f.x = w + 46;

        const angleDeg = (Math.atan2(f.vy, f.vx) * 180) / Math.PI;
        const el = fishRefs.current[idx];
        if (el) {
          el.style.transform = `translate3d(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${angleDeg.toFixed(1)}deg) scale(${f.size})`;
        }

        const tail = tailRefs.current[idx];
        if (tail) {
          const wagFreq = f.dartTimer > 0 ? 0.014 : 0.0046;
          const wagAmp = f.dartTimer > 0 ? 4.8 : 2.6;
          const wag = Math.sin(now * wagFreq + f.phase) * wagAmp;
          tail.setAttribute(
            'd',
            `M11,10 C6,${(10 + wag * 0.5).toFixed(1)} 3,${(4 + wag).toFixed(1)} 1.5,${(2.5 + wag).toFixed(1)} L4.5,${(10 + wag * 0.4).toFixed(1)} L1.5,${(17.5 + wag).toFixed(1)} C3,${(16 + wag).toFixed(1)} 6,${(10 + wag * 0.5).toFixed(1)} 11,10 Z`,
          );
        }
      });
    });

    return () => {
      unsubscribe();
      headerEl?.removeEventListener('pointermove', onPointerMove);
      headerEl?.removeEventListener('pointerleave', onPointerLeave);
      headerEl?.removeEventListener('pointerdown', onPointerDown);
    };
  }, [enabled, headerRef]);

  if (!enabled) return null;

  const baseOpacity = Math.min(0.36, Math.max(0.12, LIVING_WATER_CONFIG.koi.intensity));
  const fishColors = darkSurface
    ? ['#D8E5EE', '#E4C8AE']
    : ['#3E7F8A', '#B87A62'];

  return (
    <div ref={layerRef} className="water-koi-layer" aria-hidden="true">
      {fishColors.map((fill, idx) => (
        <div
          key={idx}
          ref={(el) => {
            fishRefs.current[idx] = el;
          }}
          className="water-koi-fish"
          style={{ opacity: idx === 0 ? baseOpacity : baseOpacity * 0.88 }}
        >
          <svg width="42" height="20" viewBox="0 0 42 20" fill="none" aria-hidden="true" focusable="false">
            {/* Soft tail fin */}
            <path
              ref={(el) => {
                tailRefs.current[idx] = el;
              }}
              d="M11,10 C6,10 3,4 1.5,2.5 L4.5,10 L1.5,17.5 C3,16 6,10 11,10 Z"
              fill={fill}
              opacity="0.72"
            />
            {/* Delicate pectoral fins */}
            <path d="M25,7.2 C23,3 19.5,2 18,3.6 C19.5,5.8 21.5,7 25,7.2 Z" fill={fill} opacity="0.58" />
            <path d="M25,12.8 C23,17 19.5,18 18,16.4 C19.5,14.2 21.5,13 25,12.8 Z" fill={fill} opacity="0.58" />
            {/* Slender koi silhouette body */}
            <path
              d="M9.5,10 C13.5,6.2 22.5,4.2 31.5,6.2 C36,7.2 39.2,8.5 39.5,10 C39.2,11.5 36,12.8 31.5,13.8 C22.5,15.8 13.5,13.8 9.5,10 Z"
              fill={fill}
            />
          </svg>
        </div>
      ))}
    </div>
  );
}
