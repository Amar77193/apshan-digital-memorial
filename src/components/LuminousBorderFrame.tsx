import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

interface LuminousBorderFrameProps {
  /** Dominant event/chapter category hex color blended into the luminous gradient. */
  accentColor: string;
  /** Optional contrasting core tint (auto-derived from box contrast tokens). */
  contrastColor?: string;
  isHovered?: boolean;
  isTracing?: boolean;
  reducedMotion?: boolean;
  importance?: 'major' | 'important' | 'minor';
  borderRadius?: number;
  staggerIndex?: number;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  className?: string;
  children: React.ReactNode;
}

const VALID_HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Renders a luminous light-chasing border beam that continuously circulates around
 * the exact ResizeObserver-measured rounded-rectangle perimeter of any card.
 *
 * - Keeps the card interior 100% opaque and untouched so text remains crisp.
 * - Uses phased layers sharing a single seamless pathLength=1000 loop.
 * - Pauses automatically when scrolled offscreen and uses a lighter single-pass
 *   glow on smartphone viewports to preserve battery and frame rate.
 * - Respects prefers-reduced-motion with a static soft gradient border.
 */
export function LuminousBorderFrame({
  accentColor,
  contrastColor = '#FFFFFF',
  isHovered = false,
  isTracing = false,
  reducedMotion = false,
  importance = 'important',
  borderRadius = 7,
  staggerIndex = 0,
  onMouseEnter,
  onMouseLeave,
  className = '',
  children,
}: LuminousBorderFrameProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [isVisible, setIsVisible] = useState(true);
  const [isCompactViewport, setIsCompactViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768,
  );
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const cleanAccent = VALID_HEX.test(accentColor.trim()) ? accentColor.trim() : '#548A83';
  const cleanCore = VALID_HEX.test(contrastColor.trim()) ? contrastColor.trim() : '#FFFFFF';

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsCompactViewport(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { rootMargin: '140px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      setSize((prev) =>
        prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH },
      );
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    let rafId: number | null = null;
    const ro = new ResizeObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        measure();
      });
    });
    ro.observe(el);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const durationSec = importance === 'major' ? 7.4 : importance === 'minor' ? 6.2 : 6.8;
  const negativeDelaySec = -(((staggerIndex * 1.15) % durationSec)).toFixed(2);
  const paddingClass =
    importance === 'major'
      ? 'p-[1px] sm:p-[2.5px]'
      : importance === 'minor'
        ? 'p-[1px] sm:p-[1.5px]'
        : 'p-[1px] sm:p-[2px]';

  const bleed = isCompactViewport ? 4 : 12;
  const hasMeasured = size.width > 8 && size.height > 8;
  const svgW = size.width + bleed * 2;
  const svgH = size.height + bleed * 2;
  const rectX = bleed + 1;
  const rectY = bleed + 1;
  const rectW = Math.max(size.width - 2, 4);
  const rectH = Math.max(size.height - 2, 4);
  const rectRx = Math.max((isCompactViewport ? Math.round(borderRadius * 0.65) : borderRadius) - 1, 2);

  const gradSpectrumId = `life-spectrum-${safeId}`;
  const gradCoreId = `life-core-${safeId}`;
  const blurOuterId = `life-blur-outer-${safeId}`;
  const blurMidId = `life-blur-mid-${safeId}`;

  const boosted = isHovered || isTracing;

  // Ambient shadow + hover elevation kept outside the box (lighter on mobile GPUs)
  const ambientBoxShadow = isCompactViewport
    ? isTracing
      ? `0 6px 16px -8px rgba(24, 24, 22, 0.24), 0 0 8px -4px ${cleanAccent}44`
      : `0 3px 10px -8px rgba(24, 24, 22, 0.16)`
    : isHovered
      ? `0 16px 38px -12px rgba(24, 24, 22, 0.34), 0 0 22px -4px ${cleanAccent}66, 0 0 16px -6px rgba(34, 211, 238, 0.45)`
      : isTracing
        ? `0 14px 32px -14px rgba(24, 24, 22, 0.28), 0 0 16px -5px ${cleanAccent}52`
        : importance === 'major'
          ? `0 10px 26px -14px rgba(24, 24, 22, 0.24), 0 0 12px -6px ${cleanAccent}33`
          : `0 6px 18px -12px rgba(24, 24, 22, 0.18), 0 0 10px -6px ${cleanAccent}26`;

  const staticBorderGradient = `linear-gradient(135deg, ${cleanAccent}, #22D3EE 22%, #2DD4BF 38%, #60A5FA 54%, #8B5CF6 70%, #E879F9 86%, #F59E0B)`;

  return (
    <div
      ref={frameRef}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`relative ${paddingClass} transition-[transform,box-shadow] duration-300 ease-out ${
        isHovered && !isCompactViewport ? '-translate-y-0.5' : ''
      } ${!isVisible ? 'luminous-paused' : ''} ${className}`}
      style={
        {
          borderRadius: `${borderRadius}px`,
          boxShadow: ambientBoxShadow,
          background: reducedMotion
            ? staticBorderGradient
            : `linear-gradient(135deg, color-mix(in srgb, ${cleanAccent} 58%, rgba(34, 211, 238, 0.28)), color-mix(in srgb, ${cleanAccent} 46%, rgba(139, 92, 246, 0.24)), color-mix(in srgb, ${cleanAccent} 55%, rgba(245, 158, 11, 0.25)))`,
          '--life-beam-duration': `${durationSec}s`,
          '--life-beam-delay': `${negativeDelaySec}s`,
        } as React.CSSProperties
      }
    >
      {/* OUTER GLOW & SECONDARY TRAIL SVG (desktop/tablet only; skipped on narrow mobile to avoid costly feGaussianBlur overdraw) */}
      {!reducedMotion && hasMeasured && !isCompactViewport && (
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="pointer-events-none absolute -inset-[12px] w-[calc(100%+24px)] h-[calc(100%+24px)] z-0 overflow-visible transition-opacity duration-300"
          style={{
            filter: isHovered
              ? 'saturate(1.38) brightness(1.18)'
              : isTracing
                ? 'saturate(1.2) brightness(1.08)'
                : 'saturate(1.08) brightness(1)',
          }}
        >
          <defs>
            <linearGradient id={gradSpectrumId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={cleanAccent} />
              <stop offset="16%" stopColor="#22D3EE" />
              <stop offset="34%" stopColor="#2DD4BF" />
              <stop offset="50%" stopColor="#60A5FA" />
              <stop offset="68%" stopColor="#8B5CF6" />
              <stop offset="84%" stopColor="#E879F9" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <filter id={blurOuterId} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation={isHovered ? '6.5' : '4.5'} />
            </filter>
            <filter id={blurMidId} x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur stdDeviation={isHovered ? '2.8' : '2'} />
            </filter>
          </defs>

          {/* Subtle ambient illumination hugging the perimeter */}
          <rect
            x={rectX}
            y={rectY}
            width={rectW}
            height={rectH}
            rx={rectRx}
            ry={rectRx}
            fill="none"
            stroke={`url(#${gradSpectrumId})`}
            strokeWidth={isHovered ? 4 : 2.5}
            strokeOpacity={isHovered ? 0.36 : isTracing ? 0.24 : 0.16}
            filter={`url(#${blurMidId})`}
          />

          {/* Layer 1: Wide fading soft outer glow trail */}
          <rect
            x={rectX}
            y={rectY}
            width={rectW}
            height={rectH}
            rx={rectRx}
            ry={rectRx}
            fill="none"
            stroke={`url(#${gradSpectrumId})`}
            strokeWidth={isHovered ? 7.5 : 5.5}
            strokeLinecap="round"
            pathLength={1000}
            strokeDasharray="320 680"
            strokeOpacity={isHovered ? 0.88 : isTracing ? 0.7 : 0.54}
            filter={`url(#${blurOuterId})`}
            className="life-beam-layer life-beam-trail-outer"
          />

          {/* Layer 2: Secondary luminous blurred ribbon */}
          <rect
            x={rectX}
            y={rectY}
            width={rectW}
            height={rectH}
            rx={rectRx}
            ry={rectRx}
            fill="none"
            stroke={`url(#${gradSpectrumId})`}
            strokeWidth={isHovered ? 4.4 : 3.2}
            strokeLinecap="round"
            pathLength={1000}
            strokeDasharray="220 780"
            strokeOpacity={isHovered ? 0.96 : isTracing ? 0.82 : 0.68}
            filter={`url(#${blurMidId})`}
            className="life-beam-layer life-beam-trail-mid"
          />
        </svg>
      )}

      {/* OPAQUE INNER CARD CONTENT (protected from glow/gradients so text is always crisp) */}
      <div className="relative z-10 w-full min-w-0">{children}</div>

      {/* CRISP PERIMETER TRACK & HIGH-LUMINANCE CENTRAL LIGHT STREAK (rides directly on border path) */}
      {!reducedMotion && hasMeasured && (
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${svgW} ${svgH}`}
          className={`pointer-events-none absolute z-20 overflow-visible ${
            isCompactViewport
              ? '-inset-[4px] w-[calc(100%+8px)] h-[calc(100%+8px)]'
              : '-inset-[12px] w-[calc(100%+24px)] h-[calc(100%+24px)] transition-all duration-300'
          }`}
          style={{
            filter: !isCompactViewport
              ? isHovered
                ? 'saturate(1.35) brightness(1.16)'
                : isTracing
                  ? 'saturate(1.18) brightness(1.06)'
                  : 'none'
              : 'none',
          }}
        >
          <defs>
            <linearGradient id={gradCoreId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={cleanAccent} />
              <stop offset="18%" stopColor="#22D3EE" />
              <stop offset="36%" stopColor="#2DD4BF" />
              <stop offset="52%" stopColor="#60A5FA" />
              <stop offset="70%" stopColor="#8B5CF6" />
              <stop offset="86%" stopColor="#E879F9" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>

          {/* Persistent fine border track */}
          <rect
            x={rectX}
            y={rectY}
            width={rectW}
            height={rectH}
            rx={rectRx}
            ry={rectRx}
            fill="none"
            stroke={`url(#${gradCoreId})`}
            strokeWidth={1}
            strokeOpacity={boosted ? 0.56 : 0.34}
          />

          {/* Layer 3: Flowing colorful energy stream along border */}
          <rect
            x={rectX}
            y={rectY}
            width={rectW}
            height={rectH}
            rx={rectRx}
            ry={rectRx}
            fill="none"
            stroke={`url(#${gradCoreId})`}
            strokeWidth={isHovered ? 2.6 : 2}
            strokeLinecap="round"
            pathLength={1000}
            strokeDasharray="120 880"
            strokeOpacity={isHovered ? 1 : 0.9}
            className="life-beam-layer life-beam-body"
          />

          {/* Layer 4: Bright central streak */}
          <rect
            x={rectX}
            y={rectY}
            width={rectW}
            height={rectH}
            rx={rectRx}
            ry={rectRx}
            fill="none"
            stroke={`url(#${gradCoreId})`}
            strokeWidth={isHovered ? 2.2 : 1.7}
            strokeLinecap="round"
            pathLength={1000}
            strokeDasharray="55 945"
            strokeOpacity={1}
            className="life-beam-layer life-beam-core"
          />

          {/* Layer 5: Luminous leading tip glint */}
          <rect
            x={rectX}
            y={rectY}
            width={rectW}
            height={rectH}
            rx={rectRx}
            ry={rectRx}
            fill="none"
            stroke={cleanCore}
            strokeWidth={isHovered ? 2.2 : 1.5}
            strokeLinecap="round"
            pathLength={1000}
            strokeDasharray="16 984"
            strokeOpacity={isHovered ? 0.98 : 0.78}
            className="life-beam-layer life-beam-tip"
          />
        </svg>
      )}
    </div>
  );
}
