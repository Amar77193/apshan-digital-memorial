import React, { useCallback, useEffect, useRef, useState } from 'react';
import { computeRipplePosition } from '../../lib/timelineStillWater';

interface TimelineSurfacingCardProps {
  /** Called once when the card arrives into view (used to trigger the droplet ripple once). */
  onArrive?: () => void;
  /** True when prefers-reduced-motion, Pause motion, or hidden tab is active. */
  still?: boolean;
  /** Extra stagger delay in ms (capped so cards surface briskly). */
  delayMs?: number;
  className?: string;
  children: React.ReactNode;
}

interface TouchRipple {
  id: number;
  x: number;
  y: number;
  size: number;
}

/**
 * Wraps a Timeline card with:
 * 1. "A memory surfacing" entrance: CSS + IntersectionObserver only.
 *    Cards are visible by default if JS fails or IntersectionObserver is unavailable.
 *    Only cards confirmed below the fold transition from blurred + 12px low to sharp
 *    over 600ms, once only.
 * 2. Gentle hover/tap lift (2px), soft reflection below, and one ripple originating
 *    from the pointer/touch point.
 */
export function TimelineSurfacingCard({
  onArrive,
  still = false,
  delayMs = 0,
  className = '',
  children,
}: TimelineSurfacingCardProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const arrivedRef = useRef(false);
  const rippleCounterRef = useRef(0);
  const cleanupTimersRef = useRef<number[]>([]);
  const [revealState, setRevealState] = useState<'idle' | 'pending' | 'revealed'>('idle');
  const [ripple, setRipple] = useState<TouchRipple | null>(null);

  const markArrived = useCallback(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    setRevealState('revealed');
    onArrive?.();
  }, [onArrive]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || arrivedRef.current) return;

    if (still || typeof IntersectionObserver === 'undefined') {
      markArrived();
      return;
    }

    const rect = el.getBoundingClientRect();
    const viewH = window.innerHeight || document.documentElement.clientHeight || 800;

    // Cards already in view or above the fold appear immediately without blurring
    if (rect.top <= viewH * 0.94) {
      markArrived();
      return;
    }

    setRevealState('pending');

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting || entry.boundingClientRect.top < viewH * 0.94) {
          markArrived();
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' },
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [still, markArrived]);

  useEffect(() => {
    const timers = cleanupTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      cleanupTimersRef.current = [];
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (still || !hostRef.current) return;
    const rect = hostRef.current.getBoundingClientRect();
    const { x, y, size } = computeRipplePosition(e.clientX, e.clientY, rect);
    rippleCounterRef.current += 1;
    const nextId = rippleCounterRef.current;
    setRipple({ id: nextId, x, y, size });

    const timerId = window.setTimeout(() => {
      setRipple((prev) => (prev && prev.id === nextId ? null : prev));
    }, 680);
    cleanupTimersRef.current.push(timerId);
  };

  return (
    <div
      ref={hostRef}
      data-reveal={still ? 'revealed' : revealState}
      onPointerDown={handlePointerDown}
      className={`tl-surface tl-hover-card ${className}`}
      style={
        delayMs > 0
          ? ({ '--tl-reveal-delay': `${Math.min(delayMs, 160)}ms` } as React.CSSProperties)
          : undefined
      }
    >
      {children}
      {ripple && !still && (
        <span aria-hidden="true" className="tl-ripple-clip">
          <span
            key={ripple.id}
            className="tl-touch-ripple"
            style={{
              left: `${ripple.x}px`,
              top: `${ripple.y}px`,
              width: `${ripple.size}px`,
              height: `${ripple.size}px`,
            }}
          />
        </span>
      )}
    </div>
  );
}
