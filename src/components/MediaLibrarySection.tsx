import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  Film,
  LayoutGrid,
  Lock,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  X,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { CloseFriendsGatePanel, ItemAccessGateShell } from './access/CloseFriendsGateView';
import { useAccessGate } from '../context/AccessGateContext';
import { isEmbedVideoUrl, VideoPlayer, VideoThumbnail } from './VideoEmbed';
import { ARCHIVE_IMAGES } from '../lib/assets';
import type { MediaItem, SectionId } from '../types/memorial';

interface MediaLibrarySectionProps {
  items: MediaItem[];
  onNavigate: (section: SectionId) => void;
  onSearchPerson: (name: string) => void;
}

type ViewMode = 'all' | 'albums' | 'chronological' | 'shared' | 'featured';
type StageLayout = 'loop' | 'filmstrip' | 'exploded' | 'gallery';
type LoopPhase = 'filmstrip' | 'exploded';

const REEL_PHASE_MS = 10000;
const EXPLODE_PHASE_MS = 7500;
const EXPLODE_BATCH_SIZE = 12;

const MODE_LABELS: { id: ViewMode; label: string }[] = [
  { id: 'all', label: 'All memories' },
  { id: 'albums', label: 'Albums' },
  { id: 'chronological', label: 'Chronological' },
  { id: 'shared', label: 'Shared media' },
  { id: 'featured', label: 'Featured' },
];

// -----------------------------------------------------------------------------
// 3D Tactile Gallery Plate — Pointer-reactive tilt + warm darkroom sheen
// -----------------------------------------------------------------------------
interface TiltGalleryPlateProps {
  item: MediaItem;
  index: number;
  isDimmed: boolean;
  isLockedPreview: boolean;
  hasCloseFriendsTab: boolean;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  onOpen: () => void;
}

function TiltGalleryPlate({
  item,
  index,
  isDimmed,
  isLockedPreview,
  hasCloseFriendsTab,
  onHoverStart,
  onHoverEnd,
  onOpen,
}: TiltGalleryPlateProps) {
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const rawX = useMotionValue(0.5);
  const rawY = useMotionValue(0.5);

  const springCfg = { stiffness: 240, damping: 24, mass: 0.55 };
  const smoothX = useSpring(rawX, springCfg);
  const smoothY = useSpring(rawY, springCfg);

  const rotateX = useTransform(smoothY, [0, 1], [6, -6]);
  const rotateY = useTransform(smoothX, [0, 1], [-6, 6]);
  const mediaX = useTransform(smoothX, [0, 1], [8, -8]);
  const mediaY = useTransform(smoothY, [0, 1], [6, -6]);
  const sheenX = useTransform(smoothX, [0, 1], ['0%', '100%']);
  const sheenY = useTransform(smoothY, [0, 1], ['0%', '100%']);
  const sheenBg = useMotionTemplate`radial-gradient(circle at ${sheenX} ${sheenY}, rgba(250, 247, 242, 0.36), rgba(250, 247, 242, 0) 62%)`;

  const handleMouseMove = (e: ReactMouseEvent<HTMLButtonElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    rawX.set((e.clientX - rect.left) / rect.width);
    rawY.set((e.clientY - rect.top) / rect.height);
  };

  const handleLeave = () => {
    rawX.set(0.5);
    rawY.set(0.5);
    onHoverEnd();
  };

  return (
    <motion.div
      layout
      initial={{
        opacity: 0,
        y: 28,
        scale: 0.96,
        clipPath: 'inset(10% 0% 0% 0%)',
      }}
      whileInView={{
        opacity: 1,
        y: 0,
        scale: 1,
        clipPath: 'inset(0% 0% 0% 0%)',
      }}
      viewport={{ once: true, amount: 0.14 }}
      exit={{ opacity: 0, scale: 0.95, y: 14 }}
      transition={{
        duration: 0.62,
        delay: Math.min((index % 6) * 0.055, 0.28),
        ease: [0.16, 1, 0.3, 1],
      }}
      style={{ perspective: 1100 }}
      className="break-inside-avoid mb-6"
    >
      <motion.button
        ref={cardRef}
        type="button"
        onClick={onOpen}
        onMouseEnter={onHoverStart}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleLeave}
        onFocus={onHoverStart}
        onBlur={handleLeave}
        animate={{ opacity: isDimmed ? 0.46 : 1, scale: isDimmed ? 0.985 : 1 }}
        transition={{ duration: 0.26, ease: 'easeOut' }}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className="relative block w-full border border-[#D8D1C6] bg-[#FAF7F2] p-3 text-center sm:text-left group cursor-pointer transition-shadow duration-300 hover:shadow-[0_26px_52px_-26px_rgba(35,35,35,0.42)] hover:border-[#617565]"
      >
        <div className="relative overflow-hidden bg-[#E9E1D5]">
          {isLockedPreview ? (
            <div className="aspect-[4/3] w-full flex flex-col items-center justify-center gap-2 bg-[#EFE9DF] px-4 text-center">
              <Lock className="w-6 h-6 text-[#8B7460]" strokeWidth={1.6} />
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#8B7460] font-medium">
                Close Friends Only
              </p>
              <p className="text-xs text-[#5E584F]">Click to answer &amp; unlock</p>
            </div>
          ) : (
            <motion.div style={{ x: mediaX, y: mediaY }} className="scale-[1.06]">
              {item.mediaType === 'video' && item.mediaUrl ? (
                <VideoThumbnail
                  src={item.mediaUrl}
                  title={item.title}
                  className="w-full max-h-80 object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              ) : (
                <ArchiveImage
                  src={item.mediaUrl || ARCHIVE_IMAGES.galleryRoad}
                  alt={item.title}
                  className="w-full h-auto max-h-96 object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              )}
            </motion.div>
          )}

          {/* Moving warm darkroom sheen */}
          <motion.div
            aria-hidden="true"
            style={{ background: sheenBg }}
            className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          />

          {/* Subtle archival frame number */}
          <span className="pointer-events-none absolute top-2.5 left-2.5 px-1.5 py-0.5 bg-[#1C1B18]/72 text-[#F5F1E9] text-[10px] tracking-[0.12em] uppercase tabular-nums opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            {String(index + 1).padStart(2, '0')} · {item.mediaType === 'video' ? 'Reel' : 'Plate'}
          </span>

          {hasCloseFriendsTab && !isLockedPreview && (
            <span
              title="Has Close Friends & Relatives content"
              className="pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#1C1B18]/72 text-[#FAF7F2] text-[10px] tracking-[0.06em]"
            >
              <Lock className="w-2.5 h-2.5" />
            </span>
          )}
        </div>

        <div className="pt-3 px-1 space-y-1">
          <div className="flex flex-col sm:flex-row items-center sm:items-baseline justify-center sm:justify-between gap-0.5 sm:gap-2">
            <div className="font-serif text-xl text-[#232323] group-hover:text-[#445648] transition-colors truncate max-w-full">
              {item.title}
            </div>
            <span className="text-[10.5px] uppercase tracking-[0.08em] text-[#8B7460] shrink-0 tabular-nums">
              {item.mediaType === 'video' ? 'Video' : `#${String(index + 1).padStart(2, '0')}`}
            </span>
          </div>
          <div className="text-xs text-[#6E675E] tabular-nums">
            {item.album} · {item.originalDate || 'Date unknown'}
            {item.datePrecision === 'approximate' ? ' (approx.)' : ''}
          </div>
        </div>
      </motion.button>
    </motion.div>
  );
}

// -----------------------------------------------------------------------------
// Continuous Counter-Gliding & Manually Scrubbable Filmstrip Reel
// -----------------------------------------------------------------------------
const REEL_IDLE_RESUME_MS = 1500;
const REEL_DRAG_THRESHOLD_PX = 6;

function wrapReelPosition(pos: number, loopWidth: number): number {
  if (loopWidth <= 0) return 0;
  const mod = pos % loopWidth;
  return mod < 0 ? mod + loopWidth : mod;
}

function FilmstripRow({
  rowItems,
  direction,
  paused,
  speedSeconds,
  isItemLockedPreview,
  onOpen,
  onHoverChange,
  onScrubChange,
}: {
  rowItems: { item: MediaItem; globalIdx: number }[];
  direction: 'left' | 'right';
  paused: boolean;
  speedSeconds: number;
  isItemLockedPreview: (id: string) => boolean;
  onOpen: (idx: number) => void;
  onHoverChange: (hovered: boolean) => void;
  onScrubChange?: (scrubbing: boolean) => void;
}) {
  const canLoop = rowItems.length >= 2;
  const repeated = canLoop ? [...rowItems, ...rowItems] : rowItems;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const firstCopyStartRef = useRef<HTMLButtonElement | null>(null);
  const secondCopyStartRef = useRef<HTMLButtonElement | null>(null);

  const posRef = useRef(0);
  const loopWidthRef = useRef(0);
  const initializedRightRef = useRef(false);
  const isDraggingRef = useRef(false);
  const velocityRef = useRef(0);
  const scrubCooldownUntilRef = useRef(0);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const scrubEndTimerRef = useRef<number | null>(null);
  const reducedMotionRef = useRef(false);

  const pausedRef = useRef(paused);
  const directionRef = useRef(direction);
  const speedSecondsRef = useRef(speedSeconds);
  const onScrubChangeRef = useRef(onScrubChange);
  pausedRef.current = paused;
  directionRef.current = direction;
  speedSecondsRef.current = speedSeconds;
  onScrubChangeRef.current = onScrubChange;

  const applyTransform = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transform = `translate3d(${-posRef.current}px, 0, 0)`;
  }, []);

  const clearScrubEndTimer = useCallback(() => {
    if (scrubEndTimerRef.current !== null) {
      window.clearTimeout(scrubEndTimerRef.current);
      scrubEndTimerRef.current = null;
    }
  }, []);

  const scheduleScrubRelease = useCallback(
    (delayMs = REEL_IDLE_RESUME_MS) => {
      clearScrubEndTimer();
      scrubEndTimerRef.current = window.setTimeout(() => {
        scrubEndTimerRef.current = null;
        if (!isDraggingRef.current && Math.abs(velocityRef.current) <= 0.02) {
          onScrubChangeRef.current?.(false);
        }
      }, delayMs);
    },
    [clearScrubEndTimer],
  );

  // Respect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Measure exact pixel period between copy 1 and copy 2
  useEffect(() => {
    const track = trackRef.current;
    if (!track || !canLoop) {
      loopWidthRef.current = 0;
      posRef.current = 0;
      if (track) track.style.transform = 'translate3d(0px, 0, 0)';
      return;
    }

    const measure = () => {
      const first = firstCopyStartRef.current;
      const second = secondCopyStartRef.current;
      let width = 0;
      if (first && second && second.offsetLeft > first.offsetLeft) {
        width = second.offsetLeft - first.offsetLeft;
      } else {
        width = track.scrollWidth / 2;
      }
      if (width > 0) {
        loopWidthRef.current = width;
        if (directionRef.current === 'right' && !initializedRightRef.current) {
          posRef.current = width * 0.5;
          initializedRightRef.current = true;
        } else {
          posRef.current = wrapReelPosition(posRef.current, width);
        }
        applyTransform();
      }
    };

    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(track);
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [canLoop, rowItems.length, applyTransform]);

  // Unified rAF loop for inertia coast + seamless idle automatic drift
  useEffect(() => {
    if (!canLoop) return;
    let rafId: number | null = null;
    let lastTs: number | null = null;
    let cancelled = false;

    const tick = (now: number) => {
      if (cancelled) return;
      if (lastTs === null) {
        lastTs = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dtMs = Math.min(50, Math.max(0, now - lastTs));
      lastTs = now;
      const loopWidth = loopWidthRef.current;

      if (loopWidth > 0 && !isDraggingRef.current) {
        if (Math.abs(velocityRef.current) > 0.02) {
          posRef.current = wrapReelPosition(posRef.current + velocityRef.current * dtMs, loopWidth);
          applyTransform();
          velocityRef.current *= Math.exp(-dtMs / 260);
          if (Math.abs(velocityRef.current) <= 0.02) {
            velocityRef.current = 0;
            scrubCooldownUntilRef.current = now + REEL_IDLE_RESUME_MS;
            scheduleScrubRelease(REEL_IDLE_RESUME_MS);
          }
        } else if (
          !pausedRef.current &&
          !reducedMotionRef.current &&
          now >= scrubCooldownUntilRef.current &&
          speedSecondsRef.current > 0
        ) {
          const speedPxPerSec = loopWidth / speedSecondsRef.current;
          const dirSign = directionRef.current === 'left' ? 1 : -1;
          posRef.current = wrapReelPosition(
            posRef.current + dirSign * speedPxPerSec * (dtMs / 1000),
            loopWidth,
          );
          applyTransform();
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [canLoop, applyTransform, scheduleScrubRelease]);

  // Pointer drag (touch, mouse, pen) + horizontal/Shift wheel scrub
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !canLoop) return;

    let activeDragCleanup: (() => void) | null = null;

    const clearSuppressClick = () => {
      suppressClickRef.current = false;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
    };

    const onWheel = (e: WheelEvent) => {
      const isHorizontalWheel = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!isHorizontalWheel && !e.shiftKey) return;

      const loopWidth = loopWidthRef.current;
      if (loopWidth <= 0) return;

      const rawDelta = isHorizontalWheel ? e.deltaX : e.deltaY;
      const multiplier = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.clientWidth : 1;
      const deltaPx = rawDelta * multiplier;
      if (Math.abs(deltaPx) < 0.1) return;

      e.preventDefault();
      velocityRef.current = 0;
      posRef.current = wrapReelPosition(posRef.current + deltaPx, loopWidth);
      applyTransform();

      scrubCooldownUntilRef.current = performance.now() + REEL_IDLE_RESUME_MS;
      onScrubChangeRef.current?.(true);
      scheduleScrubRelease(REEL_IDLE_RESUME_MS);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (loopWidthRef.current <= 0) return;

      activeDragCleanup?.();
      clearSuppressClick();

      const startX = e.clientX;
      const startY = e.clientY;
      const startPos = posRef.current;
      let lastX = e.clientX;
      let lastTs = performance.now();
      let velocity = 0;
      let mode: 'pending' | 'horizontal' | 'vertical' = 'pending';

      // Stop prior inertia immediately when grabbing the reel
      velocityRef.current = 0;

      const onWindowPointerMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== e.pointerId || mode === 'vertical') return;
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;

        if (mode === 'pending') {
          if (e.pointerType !== 'mouse' && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
            mode = 'vertical';
            detach();
            return;
          }
          if (Math.abs(dx) < REEL_DRAG_THRESHOLD_PX) return;
          if (e.pointerType !== 'mouse' && Math.abs(dx) < Math.abs(dy)) {
            mode = 'vertical';
            detach();
            return;
          }
          mode = 'horizontal';
          isDraggingRef.current = true;
          clearScrubEndTimer();
          onScrubChangeRef.current?.(true);
        }

        moveEvent.preventDefault();
        const now = performance.now();
        const dt = Math.max(1, now - lastTs);
        const stepVel = (lastX - moveEvent.clientX) / dt;
        velocity = velocity * 0.45 + stepVel * 0.55;
        lastX = moveEvent.clientX;
        lastTs = now;

        posRef.current = wrapReelPosition(startPos - dx, loopWidthRef.current);
        applyTransform();
      };

      const detach = () => {
        window.removeEventListener('pointermove', onWindowPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        activeDragCleanup = null;
        isDraggingRef.current = false;
      };

      const onPointerUp = (endEvent: PointerEvent) => {
        if (endEvent.pointerId !== e.pointerId) return;
        const wasDragging = mode === 'horizontal';
        detach();

        if (!wasDragging) return;

        suppressClickRef.current = true;
        suppressTimerRef.current = window.setTimeout(clearSuppressClick, 180);

        const clampedVel = Math.max(-2.6, Math.min(2.6, velocity));
        if (Math.abs(clampedVel) > 0.04) {
          velocityRef.current = clampedVel;
        } else {
          velocityRef.current = 0;
          scrubCooldownUntilRef.current = performance.now() + REEL_IDLE_RESUME_MS;
          scheduleScrubRelease(REEL_IDLE_RESUME_MS);
        }
      };

      activeDragCleanup = detach;
      window.addEventListener('pointermove', onWindowPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    };

    const onClickCapture = (e: MouseEvent) => {
      if (!suppressClickRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      clearSuppressClick();
    };

    viewport.addEventListener('wheel', onWheel, { passive: false });
    viewport.addEventListener('pointerdown', onPointerDown);
    viewport.addEventListener('click', onClickCapture, true);

    return () => {
      activeDragCleanup?.();
      clearSuppressClick();
      clearScrubEndTimer();
      viewport.removeEventListener('wheel', onWheel);
      viewport.removeEventListener('pointerdown', onPointerDown);
      viewport.removeEventListener('click', onClickCapture, true);
      onScrubChangeRef.current?.(false);
    };
  }, [canLoop, applyTransform, clearScrubEndTimer, scheduleScrubRelease]);

  return (
    <div
      ref={viewportRef}
      style={{ touchAction: 'pan-y' }}
      className={`relative overflow-hidden py-3 select-none ${
        canLoop ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* Subtle perforation guide rail */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-[#D8D1C6]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[1px] bg-[#D8D1C6]"
      />

      <div
        ref={trackRef}
        className="flex gap-5 w-max will-change-transform px-2"
      >
        {repeated.map(({ item, globalIdx }, dupIdx) => (
          <motion.button
            key={`reel-${item.id}-${dupIdx}`}
            ref={
              dupIdx === 0
                ? firstCopyStartRef
                : canLoop && dupIdx === rowItems.length
                ? secondCopyStartRef
                : undefined
            }
            type="button"
            draggable={false}
            onClick={() => onOpen(globalIdx)}
            whileHover={{ y: -8, scale: 1.045, rotate: dupIdx % 2 === 0 ? -0.6 : 0.6 }}
            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
            className="w-[270px] sm:w-[320px] shrink-0 text-left bg-[#FAF7F2] border border-[#D8D1C6] p-2.5 shadow-[0_14px_30px_-20px_rgba(35,35,35,0.34)] hover:border-[#445648] hover:shadow-[0_24px_44px_-22px_rgba(35,35,35,0.46)] cursor-pointer group"
          >
            <div className="flex items-center justify-between text-[10px] tracking-[0.14em] uppercase text-[#8B7460] pb-1.5 tabular-nums">
              <span>FRAME {String(globalIdx + 1).padStart(2, '0')}</span>
              <span>{item.mediaType === 'video' ? 'REEL' : 'STILL'}</span>
            </div>
            <div className="aspect-[16/10] w-full overflow-hidden bg-[#E9E1D5] border border-[#E4DDD1]">
              {isItemLockedPreview(item.id) ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-[#EFE9DF] px-3 text-center">
                  <Lock className="w-5 h-5 text-[#8B7460]" strokeWidth={1.6} />
                  <span className="text-[10px] uppercase tracking-[0.12em] text-[#8B7460]">
                    Close Friends Only
                  </span>
                </div>
              ) : item.mediaType === 'video' && item.mediaUrl ? (
                <VideoThumbnail
                  src={item.mediaUrl}
                  title={item.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ArchiveImage
                  src={item.mediaUrl || ARCHIVE_IMAGES.galleryRoad}
                  alt={item.title}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
                />
              )}
            </div>
            <div className="pt-2.5 space-y-0.5">
              <div className="font-serif text-lg text-[#232323] truncate group-hover:text-[#445648] transition-colors">
                {item.title}
              </div>
              <div className="text-[11px] text-[#6E675E] truncate tabular-nums">
                {item.album} · {item.originalDate || 'Date unknown'}
              </div>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Exploded View Constellation — Frames burst outward from a center stack
// -----------------------------------------------------------------------------
function ExplodedConstellation({
  items,
  batchOffset,
  isItemLockedPreview,
  onOpen,
  onHoverChange,
}: {
  items: MediaItem[];
  batchOffset: number;
  isItemLockedPreview: (id: string) => boolean;
  onOpen: (globalIdx: number) => void;
  onHoverChange: (hovered: boolean) => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 1000, height: 600 });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      if (nextW > 0 && nextH > 0) {
        setSize((prev) =>
          prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH },
        );
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    let rafId: number | null = null;
    const ro = new ResizeObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        update();
      });
    });
    ro.observe(el);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const visibleEntries = useMemo(() => {
    const total = items.length;
    const count = Math.min(total, EXPLODE_BATCH_SIZE);
    const out: { item: MediaItem; globalIdx: number }[] = [];
    for (let i = 0; i < count; i += 1) {
      const globalIdx = (batchOffset + i) % total;
      out.push({ item: items[globalIdx], globalIdx });
    }
    return out;
  }, [items, batchOffset]);

  const cardWidth = size.width < 520 ? 132 : size.width < 820 ? 174 : 210;
  const maxX = Math.max(40, size.width / 2 - cardWidth * 0.62);
  const maxY = Math.max(36, size.height / 2 - cardWidth * 0.56);

  const placements = useMemo(() => {
    const n = visibleEntries.length;
    const goldenAngle = 2.399963229728653;
    const rotShift = (batchOffset * 0.37) % (Math.PI * 2);

    return visibleEntries.map((_, i) => {
      if (n === 1) {
        return { x: 0, y: 0, rotate: 0, scale: 1.18, zIndex: 20 };
      }
      // Spread frames harmoniously across elliptical rings with golden-angle spacing
      const t = (i + 0.5) / n;
      const ringFactor = n <= 4 ? 0.66 : 0.36 + 0.62 * Math.sqrt(t);
      const angle = i * goldenAngle + rotShift;
      const x = Math.cos(angle) * maxX * ringFactor;
      const y = Math.sin(angle) * maxY * ringFactor;
      const rotate = ((i % 2 === 0 ? 1 : -1) * (3 + ((i * 5) % 9)));
      const scale = i === 0 ? 1.04 : 0.84 + (1 - ringFactor) * 0.16;
      return { x, y, rotate, scale, zIndex: 10 + (n - i) };
    });
  }, [visibleEntries, batchOffset, maxX, maxY]);

  return (
    <div
      ref={stageRef}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => {
        setHoveredIdx(null);
        onHoverChange(false);
      }}
      className="relative w-full h-[460px] sm:h-[560px] lg:h-[620px] overflow-hidden flex items-center justify-center"
    >
      {/* Quiet center archival stamp */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: hoveredIdx === null ? 0.9 : 0.25, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={{ duration: 0.45 }}
        aria-hidden="true"
        className="pointer-events-none select-none flex flex-col items-center justify-center text-center"
      >
        <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-[#D8D1C6] bg-[#FAF7F2]/40 flex flex-col items-center justify-center gap-1">
          <span className="text-[10px] uppercase tracking-[0.2em] text-[#8B7460]">
            Exploded View
          </span>
          <span className="font-serif italic text-xl text-[#4A4640] tabular-nums">
            {visibleEntries.length} / {items.length}
          </span>
        </div>
      </motion.div>

      {/* Exploding frames bursting from unified center stack */}
      {visibleEntries.map(({ item, globalIdx }, i) => {
        const p = placements[i];
        const isHovered = hoveredIdx === i;
        const isDimmed = hoveredIdx !== null && !isHovered;
        const stackRot = (i - visibleEntries.length / 2) * 2.8;

        return (
          <motion.button
            key={`explode-${item.id}-${batchOffset}`}
            type="button"
            onClick={() => onOpen(globalIdx)}
            onMouseEnter={() => setHoveredIdx(i)}
            onMouseLeave={() => setHoveredIdx(null)}
            onFocus={() => {
              setHoveredIdx(i);
              onHoverChange(true);
            }}
            onBlur={() => {
              setHoveredIdx(null);
              onHoverChange(false);
            }}
            initial={{
              x: 0,
              y: 0,
              scale: 0.46,
              rotate: stackRot,
              opacity: 0,
            }}
            animate={{
              x: p.x,
              y: p.y,
              scale: isHovered ? 1.2 : isDimmed ? p.scale * 0.94 : p.scale,
              rotate: isHovered ? 0 : p.rotate,
              opacity: isDimmed ? 0.42 : 1,
            }}
            exit={{
              x: 0,
              y: 0,
              scale: 0.42,
              rotate: -stackRot,
              opacity: 0,
            }}
            transition={{
              type: 'spring',
              stiffness: isHovered ? 240 : 108,
              damping: isHovered ? 22 : 17,
              mass: 0.9,
              delay: isHovered ? 0 : Math.min(i * 0.032, 0.36),
            }}
            style={{
              width: cardWidth,
              zIndex: isHovered ? 80 : p.zIndex,
            }}
            className="absolute text-left bg-[#FAF7F2] border border-[#D8D1C6] p-2 shadow-[0_20px_42px_-20px_rgba(35,35,35,0.4)] hover:border-[#445648] hover:shadow-[0_32px_64px_-24px_rgba(35,35,35,0.52)] cursor-pointer group"
          >
            <div className="aspect-[4/3] w-full overflow-hidden bg-[#E9E1D5] border border-[#E4DDD1]">
              {isItemLockedPreview(item.id) ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1 bg-[#EFE9DF] px-2 text-center">
                  <Lock className="w-4 h-4 text-[#8B7460]" strokeWidth={1.6} />
                  <span className="text-[9px] uppercase tracking-[0.1em] text-[#8B7460]">
                    Locked
                  </span>
                </div>
              ) : item.mediaType === 'video' && item.mediaUrl ? (
                <VideoThumbnail
                  src={item.mediaUrl}
                  title={item.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ArchiveImage
                  src={item.mediaUrl || ARCHIVE_IMAGES.galleryRoad}
                  alt={item.title}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
                />
              )}
            </div>
            <div className="pt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-serif text-xs sm:text-sm text-[#232323] truncate group-hover:text-[#445648] transition-colors">
                {item.title}
              </span>
              <span className="text-[9.5px] text-[#8B7460] shrink-0 tabular-nums">
                {String(globalIdx + 1).padStart(2, '0')}
              </span>
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Main Media Library Section
// -----------------------------------------------------------------------------
export function MediaLibrarySection({
  items,
  onNavigate,
  onSearchPerson,
}: MediaLibrarySectionProps) {
  const [mode, setMode] = useState<ViewMode>('all');
  const [stageLayout, setStageLayout] = useState<StageLayout>('loop');
  const [loopPhase, setLoopPhase] = useState<LoopPhase>('filmstrip');
  const [loopCycle, setLoopCycle] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stageHovered, setStageHovered] = useState(false);
  const [stageScrubbing, setStageScrubbing] = useState(false);
  const [selectedAlbum, setSelectedAlbum] = useState<string>('all');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();
  const isItemLockedPreview = useCallback(
    (id: string) => {
      const p = getPayloadForItem('mediaItems', id);
      if (!p || p.appearance !== 'close_preview_only') return false;
      const g = getGateById(p.gateId);
      if (!g) return false;
      return !isGateUnlocked(g.id);
    },
    [getPayloadForItem, getGateById, isGateUnlocked],
  );
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [lightboxDir, setLightboxDir] = useState<1 | -1>(1);
  const [zoom, setZoom] = useState(1);

  const albums = useMemo(() => {
    const s = new Set<string>();
    items.forEach((i) => s.add(i.album || 'Everyday moments'));
    return ['all', ...Array.from(s)];
  }, [items]);

  const displayed = useMemo(() => {
    let list = [...items];
    if (mode === 'shared') list = list.filter((i) => i.isSharedFromChat);
    if (mode === 'featured') list = list.filter((i) => i.isFeatured);
    if (mode === 'albums' && selectedAlbum !== 'all') {
      list = list.filter((i) => (i.album || 'Everyday moments') === selectedAlbum);
    }
    if (mode === 'chronological') {
      list.sort((a, b) => (a.originalDate || '9999').localeCompare(b.originalDate || '9999'));
    }
    return list;
  }, [items, mode, selectedAlbum]);

  const reelRows = useMemo(() => {
    const indexed = displayed.map((item, globalIdx) => ({ item, globalIdx }));
    if (indexed.length < 6) return { top: indexed, bottom: [] };
    const top: typeof indexed = [];
    const bottom: typeof indexed = [];
    indexed.forEach((entry, i) => {
      if (i % 2 === 0) top.push(entry);
      else bottom.push(entry);
    });
    return { top, bottom };
  }, [displayed]);

  const effectivePhase: LoopPhase =
    stageLayout === 'exploded'
      ? 'exploded'
      : stageLayout === 'filmstrip'
      ? 'filmstrip'
      : loopPhase;

  const currentPhaseDurationMs =
    effectivePhase === 'filmstrip' ? REEL_PHASE_MS : EXPLODE_PHASE_MS;

  const isLoopTicking =
    stageLayout === 'loop' &&
    displayed.length > 0 &&
    !paused &&
    !stageHovered &&
    !stageScrubbing &&
    lightboxIdx === null;

  const isReelPaused = paused || stageHovered || lightboxIdx !== null;

  // Seamless pause-aware timer merging Filmstrip Reel -> Exploded View -> Filmstrip loop
  const remainingRef = useRef<number>(REEL_PHASE_MS);
  const startedAtRef = useRef<number>(0);

  // Reset phase clock whenever phase, filter, or loop mode resets
  useEffect(() => {
    remainingRef.current = loopPhase === 'filmstrip' ? REEL_PHASE_MS : EXPLODE_PHASE_MS;
    startedAtRef.current = Date.now();
  }, [loopPhase, mode, selectedAlbum, stageLayout]);

  useEffect(() => {
    if (!isLoopTicking) {
      if (startedAtRef.current > 0) {
        const elapsed = Date.now() - startedAtRef.current;
        remainingRef.current = Math.max(400, remainingRef.current - elapsed);
        startedAtRef.current = 0;
      }
      return;
    }

    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      if (loopPhase === 'filmstrip') {
        setLoopPhase('exploded');
      } else {
        setLoopCycle((c) => c + 1);
        setLoopPhase('filmstrip');
      }
    }, remainingRef.current);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isLoopTicking, loopPhase, mode, selectedAlbum, stageLayout]);

  const explodeBatchOffset = useMemo(() => {
    if (displayed.length <= EXPLODE_BATCH_SIZE) return 0;
    return (loopCycle * EXPLODE_BATCH_SIZE) % displayed.length;
  }, [displayed.length, loopCycle]);

  const stepLightbox = useCallback(
    (delta: 1 | -1) => {
      if (displayed.length <= 1) return;
      setLightboxDir(delta);
      setLightboxIdx((i) => (i === null ? null : (i + delta + displayed.length) % displayed.length));
      setZoom(1);
    },
    [displayed.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (lightboxIdx === null) return;
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') stepLightbox(1);
      if (e.key === 'ArrowLeft') stepLightbox(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, stepLightbox]);

  const active = lightboxIdx !== null ? displayed[lightboxIdx] : null;
  const openLightbox = useCallback((idx: number) => {
    setLightboxDir(1);
    setLightboxIdx(idx);
    setZoom(1);
  }, []);

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl mx-auto lg:mx-0">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Media Archive
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              Photographs & Short Clips
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Albums, dated prints, group snapshots, and shared chat media kept together.
            </p>
          </div>
          <p className="text-[11px] sm:text-xs text-[#5E584F] tabular-nums">{items.length} preserved items</p>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-8">
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2.5">
            {MODE_LABELS.map((m) => {
              const isActive = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMode(m.id);
                    setSelectedAlbum('all');
                  }}
                  className={`relative pb-1.5 text-xs whitespace-nowrap cursor-pointer transition-colors ${
                    isActive
                      ? 'text-[#232323] font-medium'
                      : 'text-[#6E675E] hover:text-[#232323]'
                  }`}
                >
                  {m.label}
                  {isActive && (
                    <motion.span
                      layoutId="media-mode-rail"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#445648]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {displayed.length > 0 && (
            <div className="flex flex-wrap items-center justify-center lg:justify-end gap-3 shrink-0">
              {stageLayout !== 'gallery' && (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? 'Resume animation' : 'Pause animation'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D8D1C6] bg-[#FAF7F2] text-xs text-[#232323] hover:border-[#445648] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {paused ? (
                    <>
                      <Play className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span>Play</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span>{stageHovered ? 'Holding' : 'Pause'}</span>
                    </>
                  )}
                </button>
              )}

              <div
                className="inline-flex border border-[#D8D1C6] bg-[#FAF7F2]"
                role="group"
                aria-label="Gallery presentation style"
              >
                <button
                  type="button"
                  onClick={() => setStageLayout('loop')}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    stageLayout === 'loop'
                      ? 'bg-[#232323] text-[#F5F1E9]'
                      : 'text-[#6E675E] hover:text-[#232323]'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Auto Loop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStageLayout('filmstrip')}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    stageLayout === 'filmstrip'
                      ? 'bg-[#232323] text-[#F5F1E9]'
                      : 'text-[#6E675E] hover:text-[#232323]'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Filmreel</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStageLayout('exploded')}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    stageLayout === 'exploded'
                      ? 'bg-[#232323] text-[#F5F1E9]'
                      : 'text-[#6E675E] hover:text-[#232323]'
                  }`}
                >
                  <Expand className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Exploded</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStageLayout('gallery')}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    stageLayout === 'gallery'
                      ? 'bg-[#232323] text-[#F5F1E9]'
                      : 'text-[#6E675E] hover:text-[#232323]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Gallery</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {mode === 'albums' && albums.length > 1 && (
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-5">
            {albums.map((alb) => (
              <button
                key={alb}
                type="button"
                onClick={() => setSelectedAlbum(alb)}
                className={`px-3 py-1 text-xs cursor-pointer transition-colors ${
                  selectedAlbum === alb
                    ? 'bg-[#617565] text-[#F5F1E9]'
                    : 'bg-[#EDE6DA] text-[#5E584F] hover:text-[#232323]'
                }`}
              >
                {alb === 'all' ? 'All albums' : alb}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12">
        {displayed.length === 0 ? (
          <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 sm:p-10 md:p-14 text-center space-y-3 sm:space-y-4">
            <h2 className="font-serif text-[12px] sm:text-3xl leading-tight">Visual archive ready for photographs & videos</h2>
            <p className="text-[9.5px] sm:text-sm text-[#5E584F] max-w-xl mx-auto leading-relaxed">
              Add verified photographs, videos, album assignments, original dates (exact, approximate, or unknown), locations, and tagged people from the Administrator Dashboard.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-sm cursor-pointer"
            >
              Manage Photographs & Videos
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {stageLayout === 'gallery' ? (
              <motion.div
                key={`gallery-${mode}-${selectedAlbum}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="columns-1 sm:columns-2 lg:columns-3 gap-6"
              >
                <AnimatePresence mode="popLayout">
                  {displayed.map((item, idx) => (
                    <TiltGalleryPlate
                      key={item.id}
                      item={item}
                      index={idx}
                      isDimmed={hoveredId !== null && hoveredId !== item.id}
                      isLockedPreview={isItemLockedPreview(item.id)}
                      hasCloseFriendsTab={Boolean(getPayloadForItem('mediaItems', item.id))}
                      onHoverStart={() => setHoveredId(item.id)}
                      onHoverEnd={() => setHoveredId(null)}
                      onOpen={() => openLightbox(idx)}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            ) : (
              <div className="relative bg-[#EDE6DA]/60 border border-[#D8D1C6] pt-5 pb-7 overflow-hidden">
                <div className="px-5 md:px-6 pb-4 flex flex-wrap items-baseline justify-center sm:justify-between gap-3 text-[11px] uppercase tracking-[0.14em] text-[#6E5B4A] text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                    <span className="font-medium text-[#232323]">
                      {effectivePhase === 'filmstrip' ? 'Filmreel Sequence' : 'Exploded Constellation'}
                    </span>
                    {effectivePhase === 'filmstrip' && displayed.length >= 2 && (
                      <span className="normal-case tracking-normal text-[#8B7460]">
                        · Drag or swipe to browse
                      </span>
                    )}
                    {stageLayout === 'loop' && (
                      <span className="normal-case tracking-normal text-[#8B7460]">
                        · Loops automatically to {effectivePhase === 'filmstrip' ? 'Exploded View' : 'Filmreel'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-4 tabular-nums">
                    {stageLayout === 'loop' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (loopPhase === 'filmstrip') {
                            setLoopPhase('exploded');
                          } else {
                            setLoopCycle((c) => c + 1);
                            setLoopPhase('filmstrip');
                          }
                        }}
                        className="normal-case tracking-normal underline underline-offset-4 text-[#445648] hover:text-[#232323] cursor-pointer"
                      >
                        Switch now →
                      </button>
                    )}
                    <span className="text-[#8B7460]">
                      {displayed.length} frames
                    </span>
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  {effectivePhase === 'filmstrip' ? (
                    <motion.div
                      key={`filmstrip-${mode}-${selectedAlbum}-${loopCycle}`}
                      initial={{ opacity: 0, y: 18, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -14, scale: 0.975 }}
                      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-6"
                    >
                      <FilmstripRow
                        rowItems={reelRows.top}
                        direction="left"
                        paused={isReelPaused}
                        speedSeconds={Math.max(24, reelRows.top.length * 6.5)}
                        isItemLockedPreview={isItemLockedPreview}
                        onOpen={openLightbox}
                        onHoverChange={setStageHovered}
                        onScrubChange={setStageScrubbing}
                      />

                      {reelRows.bottom.length > 0 && (
                        <FilmstripRow
                          rowItems={reelRows.bottom}
                          direction="right"
                          paused={isReelPaused}
                          speedSeconds={Math.max(28, reelRows.bottom.length * 7.2)}
                          isItemLockedPreview={isItemLockedPreview}
                          onOpen={openLightbox}
                          onHoverChange={setStageHovered}
                          onScrubChange={setStageScrubbing}
                        />
                      )}
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`exploded-${mode}-${selectedAlbum}-${loopCycle}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.38 }}
                    >
                      <ExplodedConstellation
                        items={displayed}
                        batchOffset={explodeBatchOffset}
                        isItemLockedPreview={isItemLockedPreview}
                        onOpen={openLightbox}
                        onHoverChange={setStageHovered}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Synced progress hairline showing phase countdown in Auto Loop */}
                {stageLayout === 'loop' && (
                  <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#D8D1C6]/70">
                    <div
                      key={`phase-bar-${effectivePhase}-${loopCycle}-${mode}-${selectedAlbum}`}
                      className="reel-progress-bar h-full w-full bg-[#445648]"
                      style={{
                        animationDuration: `${currentPhaseDurationMs}ms`,
                        animationPlayState: isLoopTicking ? 'running' : 'paused',
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </AnimatePresence>
        )}
      </section>

      <AnimatePresence>
        {active && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 h-dvh z-50 bg-[#141412]/96 text-[#F5F1E9] flex flex-col backdrop-blur-sm pb-safe"
          >
            <div className="px-3.5 sm:px-6 pt-safe min-h-[56px] border-b border-[#2C2B27] flex items-center justify-between gap-2 sm:gap-4 shrink-0">
              <div className="flex items-baseline gap-2 sm:gap-3 min-w-0">
                <span className="text-[11px] text-[#B8A98E] tabular-nums shrink-0">
                  {String((lightboxIdx ?? 0) + 1).padStart(2, '0')} / {String(displayed.length).padStart(2, '0')}
                </span>
                <span className="font-serif text-lg sm:text-xl truncate">{active.title}</span>
              </div>
              <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
                {!isItemLockedPreview(active.id) && (
                  <>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(1, z - 0.35))}
                      aria-label="Zoom out"
                      className="min-w-[24px] sm:min-w-[38px] min-h-[24px] sm:min-h-[38px] flex items-center justify-center hover:bg-[#2A2925] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="hidden sm:inline-block text-xs tabular-nums w-12 text-center">{Math.round(zoom * 100)}%</span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(3, z + 0.35))}
                      aria-label="Zoom in"
                      className="min-w-[24px] sm:min-w-[38px] min-h-[24px] sm:min-h-[38px] flex items-center justify-center hover:bg-[#2A2925] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom(1)}
                      aria-label="Reset zoom"
                      className="min-w-[24px] sm:min-w-[38px] min-h-[24px] sm:min-h-[38px] flex items-center justify-center hover:bg-[#2A2925] cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  aria-label="Close viewer"
                  className="min-w-[42px] min-h-[42px] flex items-center justify-center hover:bg-[#2A2925] sm:ml-2 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 relative flex items-center justify-center p-6 overflow-hidden">
              {displayed.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => stepLightbox(-1)}
                    aria-label="Previous item"
                    className="absolute left-4 z-10 p-3 bg-[#1F1E1B]/80 hover:bg-[#32312C] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepLightbox(1)}
                    aria-label="Next item"
                    className="absolute right-4 z-10 p-3 bg-[#1F1E1B]/80 hover:bg-[#32312C] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              <AnimatePresence mode="wait" custom={lightboxDir}>
                <motion.div
                  key={active.id}
                  custom={lightboxDir}
                  initial={{ opacity: 0, x: lightboxDir * 44, scale: 0.96 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -lightboxDir * 44, scale: 0.96 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="flex items-center justify-center w-full max-w-2xl overflow-y-auto max-h-full"
                >
                  {(() => {
                    const activePayload = getPayloadForItem('mediaItems', active.id);
                    const activeGate = activePayload ? getGateById(activePayload.gateId) : null;
                    const activeLocked =
                      Boolean(
                        activePayload &&
                          activeGate &&
                          activePayload.appearance === 'close_preview_only' &&
                          !isGateUnlocked(activeGate.id),
                      );
                    if (activeLocked && activePayload && activeGate) {
                      return (
                        <div className="w-full text-[#232323] text-left">
                          <CloseFriendsGatePanel
                            gate={activeGate}
                            payload={activePayload}
                            onUnlocked={() => {
                              // AccessGateContext updates unlocked state reactively, revealing media.
                            }}
                            onReturnPublic={() => setLightboxIdx(null)}
                          />
                        </div>
                      );
                    }
                    return active.mediaType === 'video' && active.mediaUrl ? (
                      <VideoPlayer
                        src={active.mediaUrl}
                        title={active.title}
                        className={
                          isEmbedVideoUrl(active.mediaUrl)
                            ? 'w-[min(85vw,960px)]'
                            : 'max-h-[68vh] max-w-[85vw]'
                        }
                      />
                    ) : (
                      <div
                        className="transition-transform duration-200 origin-center"
                        style={{ transform: `scale(${zoom})` }}
                      >
                        <ArchiveImage
                          src={active.mediaUrl || ARCHIVE_IMAGES.galleryRoad}
                          alt={active.title}
                          dark
                          className="max-h-[68vh] max-w-[85vw] object-contain"
                        />
                      </div>
                    );
                  })()}
                </motion.div>
              </AnimatePresence>
            </div>

            {!isItemLockedPreview(active.id) && (
              <div className="px-4 sm:px-6 md:px-10 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-[#2C2B27] bg-[#181816] space-y-2 shrink-0 text-center sm:text-left max-h-[45vh] overflow-y-auto">
                <div className="text-xs text-[#C9BEA9] tabular-nums">
                  {active.album} · Source: {active.source || 'Archive'} · {active.originalDate || 'Date unknown'}
                  {active.locationName ? ` · ${active.locationName}` : ''}
                </div>
                {active.caption && <p className="text-sm text-[#EAE4D9] max-w-3xl mx-auto sm:mx-0">{active.caption}</p>}
                {active.peopleTags.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-[#B8B3AA]">
                    <span>People:</span>
                    {active.peopleTags.map((person) => (
                      <button
                        key={person}
                        type="button"
                        onClick={() => {
                          setLightboxIdx(null);
                          onSearchPerson(person);
                        }}
                        className="underline underline-offset-4 hover:text-[#F5F1E9] cursor-pointer"
                      >
                        {person}
                      </button>
                    ))}
                  </div>
                )}
                {getPayloadForItem('mediaItems', active.id) && (
                  <div className="bg-[#FAF7F2] text-[#232323] p-3 sm:p-4 mt-2 text-left">
                    <ItemAccessGateShell collection="mediaItems" recordId={active.id}>
                      <p className="text-xs text-[#5E584F]">
                        Showing public photo details. Switch to Close Friends &amp; Relatives to unlock personal context and extra files.
                      </p>
                    </ItemAccessGateShell>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
