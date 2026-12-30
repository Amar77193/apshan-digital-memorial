import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  NAVBAR_RESUME_DELAY_MS,
  advanceMarqueePosition,
  wrapBackwardSwipePosition,
} from '../../lib/navbarMarquee';

export interface UseContinuousNavMarqueeOptions {
  scrollRef: React.RefObject<HTMLElement | null>;
  list1Ref: React.RefObject<HTMLDivElement | null>;
  copyListRef: React.RefObject<HTMLDivElement | null>;
  firstPrimaryBtnRef: React.RefObject<HTMLButtonElement | null>;
  firstCopyBtnRef: React.RefObject<HTMLButtonElement | null>;
  speedPxPerSec: number;
  stopped: boolean;
  enabled?: boolean;
  itemSignature: string;
}

export interface ContinuousNavMarqueeResult {
  /** True when list 1 is wider than the scroll container and duplicate list 2 should stay active */
  canRotate: boolean;
  /** Call to keep position aligned if code programmatically snaps scrollLeft */
  syncPositionFromDom: () => void;
}

/**
 * Drives seamless continuous right-to-left rotation via requestAnimationFrame,
 * writing subpixel float progression directly to container.scrollLeft.
 *
 * - Runs only when `enabled` is true and List 1 overflows the visible container.
 * - Recalculates geometry strictly when horizontal widths change (ignores height changes)
 *   and never resets scroll position on recalculation.
 * - Cancels any prior animation frame and removes prior listeners before re-initializing.
 * - Caps frame dt at 0.05s to avoid jumps after tab switches.
 * - Pauses immediately on touch, wheel, momentum scroll, mouse-only hover, or focus.
 * - Resumes 3 seconds after the last interaction (including momentum scroll) from current scrollLeft.
 */
export function useContinuousNavMarquee({
  scrollRef,
  list1Ref,
  copyListRef,
  firstPrimaryBtnRef,
  firstCopyBtnRef,
  speedPxPerSec,
  stopped,
  enabled = true,
  itemSignature,
}: UseContinuousNavMarqueeOptions): ContinuousNavMarqueeResult {
  const [canRotate, setCanRotate] = useState(false);

  const loopWidthRef = useRef(0);
  const canRotateRef = useRef(false);
  const speedRef = useRef(speedPxPerSec);
  const stoppedRef = useRef(stopped);
  const enabledRef = useRef(enabled);
  speedRef.current = speedPxPerSec;
  stoppedRef.current = stopped;
  enabledRef.current = enabled;

  const positionRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number | null>(null);
  const expectedScrollLeftRef = useRef(0);
  const lastProgrammaticScrollAtRef = useRef(0);
  const lastObservedScrollLeftRef = useRef(0);
  const lastMeasuredWidthRef = useRef<{ containerW: number; listW: number; sig: string }>({
    containerW: -1,
    listW: -1,
    sig: '',
  });
  const interactionCleanupRef = useRef<(() => void) | null>(null);

  const interactionPausedRef = useRef(false);
  const isTouchingRef = useRef(false);
  const isMouseHoverRef = useRef(false);
  const isFocusedRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);

  const syncPositionFromDom = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;
    positionRef.current = container.scrollLeft;
    lastObservedScrollLeftRef.current = container.scrollLeft;
    expectedScrollLeftRef.current = container.scrollLeft;
    lastProgrammaticScrollAtRef.current = performance.now();
  }, [scrollRef]);

  const measureGeometry = useCallback(
    (force = false) => {
      if (!enabledRef.current) {
        canRotateRef.current = false;
        loopWidthRef.current = 0;
        setCanRotate((prev) => (prev ? false : prev));
        return;
      }

      const container = scrollRef.current;
      const list1 = list1Ref.current;
      if (!container || !list1) return;

      const containerW = container.clientWidth;
      const listW = list1.scrollWidth;
      const prev = lastMeasuredWidthRef.current;

      const widthChanged =
        prev.containerW < 0 ||
        Math.abs(containerW - prev.containerW) >= 1 ||
        Math.abs(listW - prev.listW) >= 1 ||
        prev.sig !== itemSignature;

      if (!force && !widthChanged) {
        return;
      }

      lastMeasuredWidthRef.current = { containerW, listW, sig: itemSignature };

      const overflows = containerW > 0 && listW > containerW + 2;
      canRotateRef.current = overflows;
      setCanRotate((prevState) => (prevState === overflows ? prevState : overflows));

      if (!overflows) {
        loopWidthRef.current = 0;
        // Never reset position/scrollLeft on recalculation
        return;
      }

      const firstPrimary = firstPrimaryBtnRef.current;
      const firstCopy = firstCopyBtnRef.current;
      const copyList = copyListRef.current;

      let measuredLoopWidth = 0;
      if (firstPrimary && firstCopy && firstCopy.offsetLeft > firstPrimary.offsetLeft) {
        measuredLoopWidth = firstCopy.offsetLeft - firstPrimary.offsetLeft;
      } else if (copyList && copyList.offsetLeft > list1.offsetLeft) {
        measuredLoopWidth = copyList.offsetLeft - list1.offsetLeft;
      }
      if (measuredLoopWidth > 0) {
        loopWidthRef.current = measuredLoopWidth;
        if (positionRef.current >= measuredLoopWidth) {
          positionRef.current = positionRef.current % measuredLoopWidth;
        }
      }
    },
    [scrollRef, list1Ref, copyListRef, firstPrimaryBtnRef, firstCopyBtnRef, itemSignature],
  );

  useLayoutEffect(() => {
    measureGeometry(true);
  }, [measureGeometry, enabled, canRotate]);

  useEffect(() => {
    if (!enabled) return;
    const container = scrollRef.current;
    const list1 = list1Ref.current;
    if (!container) return;

    const onWidthCheck = () => measureGeometry(false);
    window.addEventListener('resize', onWidthCheck, { passive: true });

    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) measureGeometry(false);
    });

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            onWidthCheck();
          })
        : null;
    if (ro) {
      ro.observe(container);
      if (list1) ro.observe(list1);
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', onWidthCheck);
      ro?.disconnect();
    };
  }, [enabled, scrollRef, list1Ref, measureGeometry]);

  useEffect(() => {
    // Always remove any lingering interaction listeners before re-initializing
    interactionCleanupRef.current?.();
    interactionCleanupRef.current = null;

    if (!enabled) return;
    const container = scrollRef.current;
    if (!container) return;

    const clearResumeTimer = () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
    };

    const scheduleResume = () => {
      clearResumeTimer();
      if (isTouchingRef.current || isMouseHoverRef.current || isFocusedRef.current) {
        return;
      }
      resumeTimerRef.current = window.setTimeout(() => {
        resumeTimerRef.current = null;
        if (isTouchingRef.current || isMouseHoverRef.current || isFocusedRef.current) {
          return;
        }
        interactionPausedRef.current = false;
        positionRef.current = container.scrollLeft;
        lastObservedScrollLeftRef.current = container.scrollLeft;
        expectedScrollLeftRef.current = container.scrollLeft;
        lastFrameTsRef.current = null;
      }, NAVBAR_RESUME_DELAY_MS);
    };

    const pauseNow = (scheduleAfter: boolean) => {
      interactionPausedRef.current = true;
      positionRef.current = container.scrollLeft;
      clearResumeTimer();
      if (scheduleAfter) {
        scheduleResume();
      }
    };

    const onTouchStart = () => {
      isTouchingRef.current = true;
      pauseNow(false);
    };

    const onTouchMove = () => {
      isTouchingRef.current = true;
      pauseNow(false);
    };

    const onTouchEnd = () => {
      isTouchingRef.current = false;
      pauseNow(true);
    };

    const onWheel = () => {
      pauseNow(true);
    };

    // Hover pause applies strictly to mouse pointers so touch devices never get stuck paused
    const onPointerEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      isMouseHoverRef.current = true;
      pauseNow(false);
    };

    const onPointerLeave = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      isMouseHoverRef.current = false;
      scheduleResume();
    };

    const onFocusIn = () => {
      isFocusedRef.current = true;
      pauseNow(false);
    };

    const onFocusOut = (e: FocusEvent) => {
      if (e.relatedTarget && container.contains(e.relatedTarget as Node)) {
        return;
      }
      isFocusedRef.current = false;
      scheduleResume();
    };

    const onScroll = () => {
      const current = container.scrollLeft;
      const now = performance.now();
      const prevObserved = lastObservedScrollLeftRef.current;

      // Ignore scroll events triggered by our own rAF scrollLeft write or boundary wrap
      const isExpectedProgrammatic =
        now - lastProgrammaticScrollAtRef.current < 160 &&
        Math.abs(current - expectedScrollLeftRef.current) <= 2;

      if (isExpectedProgrammatic) {
        lastObservedScrollLeftRef.current = current;
        return;
      }

      lastObservedScrollLeftRef.current = current;

      // Bidirectional seamless loop wrapping during user swipe / wheel / momentum scrolling
      const loopWidth = loopWidthRef.current;
      if (canRotateRef.current && loopWidth > 0) {
        if (current <= 1 && current < prevObserved) {
          const wrapped = wrapBackwardSwipePosition(current, loopWidth);
          if (Math.abs(wrapped - current) > 1) {
            expectedScrollLeftRef.current = wrapped;
            lastProgrammaticScrollAtRef.current = now;
            positionRef.current = wrapped;
            container.scrollLeft = wrapped;
            lastObservedScrollLeftRef.current = container.scrollLeft;
            pauseNow(!isTouchingRef.current);
            return;
          }
        } else if (current >= loopWidth + 2) {
          const wrapped = current % loopWidth;
          expectedScrollLeftRef.current = wrapped;
          lastProgrammaticScrollAtRef.current = now;
          positionRef.current = wrapped;
          container.scrollLeft = wrapped;
          lastObservedScrollLeftRef.current = container.scrollLeft;
          pauseNow(!isTouchingRef.current);
          return;
        }
      }

      // User drag or post-touchend momentum scrolling: extend the 3s resume timer
      positionRef.current = current;
      pauseNow(!isTouchingRef.current);
    };

    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: true });
    container.addEventListener('touchend', onTouchEnd, { passive: true });
    container.addEventListener('touchcancel', onTouchEnd, { passive: true });
    container.addEventListener('wheel', onWheel, { passive: true });
    container.addEventListener('pointerenter', onPointerEnter);
    container.addEventListener('pointerleave', onPointerLeave);
    container.addEventListener('focusin', onFocusIn);
    container.addEventListener('focusout', onFocusOut);
    container.addEventListener('scroll', onScroll, { passive: true });

    const cleanup = () => {
      clearResumeTimer();
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchEnd);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('pointerenter', onPointerEnter);
      container.removeEventListener('pointerleave', onPointerLeave);
      container.removeEventListener('focusin', onFocusIn);
      container.removeEventListener('focusout', onFocusOut);
      container.removeEventListener('scroll', onScroll);
    };

    interactionCleanupRef.current = cleanup;
    return () => {
      cleanup();
      if (interactionCleanupRef.current === cleanup) {
        interactionCleanupRef.current = null;
      }
    };
  }, [enabled, scrollRef]);

  useEffect(() => {
    // Always cancel any lingering animation frame before (re-)initializing
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (!enabled) {
      lastFrameTsRef.current = null;
      return;
    }

    const container = scrollRef.current;
    if (!container) return;

    if (!canRotate || stopped || speedPxPerSec <= 0) {
      lastFrameTsRef.current = null;
      positionRef.current = container.scrollLeft;
      return;
    }

    let cancelled = false;
    lastFrameTsRef.current = null;
    positionRef.current = container.scrollLeft;

    const tick = (now: number) => {
      rafIdRef.current = null;
      if (
        cancelled ||
        !enabledRef.current ||
        stoppedRef.current ||
        !canRotateRef.current ||
        speedRef.current <= 0
      ) {
        lastFrameTsRef.current = null;
        return;
      }

      if (interactionPausedRef.current) {
        lastFrameTsRef.current = now;
        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      if (lastFrameTsRef.current === null) {
        lastFrameTsRef.current = now;
        positionRef.current = container.scrollLeft;
        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      const dtMs = now - lastFrameTsRef.current;
      lastFrameTsRef.current = now;

      const loopWidth = loopWidthRef.current;
      if (loopWidth > 0) {
        const nextPos = advanceMarqueePosition({
          position: positionRef.current,
          speedPxPerSec: speedRef.current,
          dtMs,
          loopWidth,
        });
        positionRef.current = nextPos;
        expectedScrollLeftRef.current = nextPos;
        lastProgrammaticScrollAtRef.current = performance.now();
        container.scrollLeft = nextPos;
        lastObservedScrollLeftRef.current = container.scrollLeft;
      }

      if (!cancelled) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      lastFrameTsRef.current = null;
    };
  }, [enabled, scrollRef, canRotate, stopped, speedPxPerSec]);

  return { canRotate, syncPositionFromDom };
}
