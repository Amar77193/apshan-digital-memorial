/**
 * Full-page "drop falling into water" canvas overlay.
 *
 * Self-contained singleton effect that obeys the site's existing "Water motion"
 * control via `subscribeWaterState` from `./livingWaterEngine`.
 * To remove: delete this file and remove `import './lib/waterRipple';` from `src/main.tsx`.
 */

import { getWaterEngineState, subscribeWaterState } from './livingWaterEngine';

export const WATER_RIPPLE_CONFIG = {
  intensity: 0.6,
  maxRadius: 140,
  duration: 1400,
  droplets: 7,
  dragRipples: true,
  scrollRipples: true,
} as const;

const MAX_LIVE_RIPPLES = 14;
const MAX_DPR = 1.5;
const TAP_MAX_MOVE_PX = 10;
const TAP_MAX_DURATION_MS = 400;
const DRAG_WAKE_STEP_PX = 50;
const DRAG_WAKE_RADIUS = 45;
const DRAG_WAKE_DURATION = 700;
const SCROLL_RIPPLE_COOLDOWN_MS = 200;
const SCROLL_OUTER_BAND_RATIO = 0.18;
const SCROLL_RADIUS_MIN = 40;
const SCROLL_RADIUS_MAX = 70;
const SCROLL_RIPPLE_DURATION = 950;
const REBOUND_DELAY_MS = 420;
const REBOUND_RADIUS = 50;
const REBOUND_DURATION = 900;
const DIMPLE_DURATION_MS = 150;
const DROPLET_DURATION_MS = 450;
const RING_DELAYS_MS = [0, 130, 280] as const;
const RING_START_RADIUS = 4;
const TEAL_SHADOW_RGB = '62, 127, 138';

const EXCLUDED_SELECTOR =
  'input, textarea, select, option, video, audio, [role="slider"], [contenteditable="true"], [data-no-water-ripple]';

interface DropletSeed {
  angle: number;
  distance: number;
  peakRadius: number;
  arcLift: number;
  delayMs: number;
}

interface WaterRipple {
  kind: 'splash' | 'wake' | 'scroll';
  x: number;
  y: number;
  startTime: number;
  maxRadius: number;
  duration: number;
  alphaScale: number;
  droplets?: DropletSeed[];
}

interface PointerTrack {
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  startTime: number;
  lastWakeX: number;
  lastWakeY: number;
  movedTooFar: boolean;
  excluded: boolean;
}

let initialized = false;
let cleanupFn: (() => void) | null = null;

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function isExcludedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest(EXCLUDED_SELECTOR) !== null;
}

function createDroplets(count: number): DropletSeed[] {
  const out: DropletSeed[] = [];
  if (count <= 0) return out;
  const baseStep = (Math.PI * 2) / count;
  for (let i = 0; i < count; i += 1) {
    const jitterAngle = (Math.random() - 0.5) * baseStep * 0.55;
    out.push({
      angle: i * baseStep + jitterAngle,
      distance: 20 + Math.random() * 25,
      peakRadius: 1.9 + Math.random() * 1.4,
      arcLift: 6 + Math.random() * 8,
      delayMs: Math.random() * 45,
    });
  }
  return out;
}

function drawRaisedRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  lineWidth: number,
  alpha: number,
  includeGlow: boolean,
): void {
  if (alpha <= 0.004 || radius <= 0.5) return;

  if (includeGlow && radius > 6) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.14})`);
    glow.addColorStop(0.55, `rgba(${TEAL_SHADOW_RGB}, ${alpha * 0.06})`);
    glow.addColorStop(0.88, `rgba(255, 255, 255, ${alpha * 0.12})`);
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();
  }

  // Outer teal shadow line (#3E7F8A) gives the raised-water crest depth on cream surfaces
  const shadowOffset = Math.max(0.75, lineWidth * 0.65);
  ctx.beginPath();
  ctx.arc(x, y, radius + shadowOffset, 0, Math.PI * 2);
  ctx.lineWidth = lineWidth * 0.95;
  ctx.strokeStyle = `rgba(${TEAL_SHADOW_RGB}, ${Math.min(1, alpha * 0.72)})`;
  ctx.stroke();

  // Inner bright white highlight line reads cleanly over dark cards and pairs with the teal shadow
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(1, alpha * 0.92)})`;
  ctx.stroke();
}

function drawSplash(
  ctx: CanvasRenderingContext2D,
  ripple: WaterRipple,
  now: number,
  intensity: number,
): boolean {
  const elapsed = now - ripple.startTime;
  let alive = false;

  // 1. Impact dimple with bright rim (0 -> 150ms)
  if (elapsed >= 0 && elapsed < DIMPLE_DURATION_MS) {
    alive = true;
    const t = elapsed / DIMPLE_DURATION_MS;
    const r = Math.max(0.6, 8 * (1 - easeOutCubic(t)));
    const a = (1 - t) * (1 - t) * intensity;

    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${TEAL_SHADOW_RGB}, ${a * 0.28})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, r, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(0.6, 1.8 * (1 - t * 0.6));
    ctx.strokeStyle = `rgba(255, 255, 255, ${a * 0.9})`;
    ctx.stroke();
  }

  // 2. Seven tiny droplets flying outward, rising & falling (0 -> 450ms)
  if (ripple.droplets && elapsed >= 0 && elapsed < DROPLET_DURATION_MS + 60) {
    for (let i = 0; i < ripple.droplets.length; i += 1) {
      const d = ripple.droplets[i];
      const dt = elapsed - d.delayMs;
      if (dt < 0) {
        alive = true;
        continue;
      }
      if (dt >= DROPLET_DURATION_MS) continue;
      alive = true;

      const t = dt / DROPLET_DURATION_MS;
      const horiz = d.distance * easeOutCubic(t);
      const lift = Math.sin(Math.PI * t) * d.arcLift;
      const dx = ripple.x + Math.cos(d.angle) * horiz;
      const dy = ripple.y + Math.sin(d.angle) * horiz - lift;
      const r = Math.max(0.45, d.peakRadius * Math.sin(Math.PI * t));
      const a = Math.sin(Math.PI * t) * intensity * 0.95;

      // Shadow bead under droplet for clarity on cream backgrounds
      ctx.beginPath();
      ctx.arc(dx, dy + 0.6, r + 0.35, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${TEAL_SHADOW_RGB}, ${a * 0.55})`;
      ctx.fill();

      // White specular droplet
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${a * 0.95})`;
      ctx.fill();
    }
  }

  // 3. Three concentric expanding rings starting at 0, 130, 280ms
  for (let i = 0; i < RING_DELAYS_MS.length; i += 1) {
    const rt = elapsed - RING_DELAYS_MS[i];
    if (rt < 0) {
      alive = true;
      continue;
    }
    if (rt >= ripple.duration) continue;
    alive = true;

    const t = rt / ripple.duration;
    const radius = RING_START_RADIUS + (ripple.maxRadius - RING_START_RADIUS) * easeOutCubic(t);
    const tierFactor = i === 0 ? 1 : i === 1 ? 0.82 : 0.66;
    const alpha = (1 - t) * (1 - t) * intensity * tierFactor * ripple.alphaScale;
    const lineWidth = 3 - 2.5 * t;
    drawRaisedRing(ctx, ripple.x, ripple.y, radius, lineWidth, alpha, i === 0);
  }

  // 4. Rebound drop landing at 420ms with one small 50px ring
  const reboundElapsed = elapsed - REBOUND_DELAY_MS;
  if (reboundElapsed < 0) {
    alive = true;
  } else {
    if (reboundElapsed < 110) {
      alive = true;
      const t = reboundElapsed / 110;
      const r = Math.max(0.6, 4.2 * (1 - easeOutCubic(t)));
      const a = (1 - t) * intensity * 0.9;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, r + 0.5, 0, Math.PI * 2);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = `rgba(${TEAL_SHADOW_RGB}, ${a * 0.65})`;
      ctx.stroke();
    }

    if (reboundElapsed < REBOUND_DURATION) {
      alive = true;
      const t = reboundElapsed / REBOUND_DURATION;
      const radius = 3 + (REBOUND_RADIUS - 3) * easeOutCubic(t);
      const alpha = (1 - t) * (1 - t) * intensity * 0.72 * ripple.alphaScale;
      const lineWidth = 2.2 - 1.7 * t;
      drawRaisedRing(ctx, ripple.x, ripple.y, radius, lineWidth, alpha, false);
    }
  }

  return alive;
}

function drawSimpleRipple(
  ctx: CanvasRenderingContext2D,
  ripple: WaterRipple,
  now: number,
  intensity: number,
): boolean {
  const elapsed = now - ripple.startTime;
  if (elapsed < 0) return true;
  if (elapsed >= ripple.duration) return false;

  const t = elapsed / ripple.duration;
  const radius = RING_START_RADIUS + (ripple.maxRadius - RING_START_RADIUS) * easeOutCubic(t);
  const alpha = (1 - t) * (1 - t) * intensity * ripple.alphaScale;
  const lineWidth = (ripple.kind === 'wake' ? 2.1 : 1.9) * (1 - t) + 0.5 * t;
  drawRaisedRing(ctx, ripple.x, ripple.y, radius, lineWidth, alpha, ripple.kind === 'wake' && t < 0.35);
  return true;
}

export function initWaterRipple(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  if (initialized && cleanupFn) {
    return cleanupFn;
  }
  initialized = true;

  const existing = document.querySelector<HTMLCanvasElement>('canvas[data-water-ripple-canvas="true"]');
  if (existing) existing.remove();

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('data-water-ripple-canvas', 'true');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.zIndex = '9999';
  canvas.style.pointerEvents = 'none';
  canvas.style.background = 'transparent';
  canvas.style.display = 'block';
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    canvas.remove();
    initialized = false;
    return () => {};
  }

  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

  const resizeCanvas = () => {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    canvas.width = Math.max(1, Math.round(viewW * dpr));
    canvas.height = Math.max(1, Math.round(viewH * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resizeCanvas();

  let ripples: WaterRipple[] = [];
  let rafId: number | null = null;
  let motionAllowed = false;

  const activePointers = new Map<number, PointerTrack>();
  const activeTouchIds = new Set<number>();

  let lastScrollY = window.scrollY;
  let lastScrollTime = performance.now();
  let lastScrollRippleTime = -Infinity;
  let scrollSideToggle = 0;

  const isAllowedNow = (): boolean => {
    if (!motionAllowed) return false;
    if (document.hidden) return false;
    const s = getWaterEngineState();
    return !s.paused && !s.reducedMotion && !s.tabHidden;
  };

  const stopAndClear = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    ripples = [];
    ctx.clearRect(0, 0, viewW, viewH);
  };

  const renderFrame = (now: number) => {
    rafId = null;
    if (!isAllowedNow()) {
      stopAndClear();
      return;
    }

    ctx.clearRect(0, 0, viewW, viewH);

    const next: WaterRipple[] = [];
    for (let i = 0; i < ripples.length; i += 1) {
      const r = ripples[i];
      const keep =
        r.kind === 'splash'
          ? drawSplash(ctx, r, now, WATER_RIPPLE_CONFIG.intensity)
          : drawSimpleRipple(ctx, r, now, WATER_RIPPLE_CONFIG.intensity);
      if (keep) next.push(r);
    }
    ripples = next;

    if (ripples.length > 0) {
      rafId = window.requestAnimationFrame(renderFrame);
    }
  };

  const ensureLoop = () => {
    if (rafId === null && ripples.length > 0 && isAllowedNow()) {
      rafId = window.requestAnimationFrame(renderFrame);
    }
  };

  const pushRipple = (ripple: WaterRipple) => {
    if (!isAllowedNow()) return;
    if (ripples.length >= MAX_LIVE_RIPPLES) {
      ripples.shift();
    }
    ripples.push(ripple);
    ensureLoop();
  };

  const spawnSplash = (x: number, y: number) => {
    pushRipple({
      kind: 'splash',
      x,
      y,
      startTime: performance.now(),
      maxRadius: WATER_RIPPLE_CONFIG.maxRadius,
      duration: WATER_RIPPLE_CONFIG.duration,
      alphaScale: 1,
      droplets: createDroplets(WATER_RIPPLE_CONFIG.droplets),
    });
  };

  const spawnWake = (x: number, y: number) => {
    pushRipple({
      kind: 'wake',
      x,
      y,
      startTime: performance.now(),
      maxRadius: DRAG_WAKE_RADIUS,
      duration: DRAG_WAKE_DURATION,
      alphaScale: 0.72,
    });
  };

  const spawnScrollRipple = (speedPxPerMs: number) => {
    const bandWidth = Math.max(16, viewW * SCROLL_OUTER_BAND_RATIO);
    const onRight = scrollSideToggle % 2 === 1;
    scrollSideToggle += 1;

    const minPad = 14;
    const x = onRight
      ? viewW - minPad - Math.random() * Math.max(8, bandWidth - minPad)
      : minPad + Math.random() * Math.max(8, bandWidth - minPad);
    const y = viewH * (0.2 + Math.random() * 0.62);

    const speedNorm = Math.min(1, Math.max(0, (speedPxPerMs - 0.15) / 1.8));
    const radius = SCROLL_RADIUS_MIN + (SCROLL_RADIUS_MAX - SCROLL_RADIUS_MIN) * speedNorm;

    pushRipple({
      kind: 'scroll',
      x,
      y,
      startTime: performance.now(),
      maxRadius: radius,
      duration: SCROLL_RIPPLE_DURATION,
      alphaScale: 0.48 + speedNorm * 0.14,
    });
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (isTouch) activeTouchIds.add(e.pointerId);

    const excluded = isExcludedTarget(e.target);
    activePointers.set(e.pointerId, {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      lastWakeX: e.clientX,
      lastWakeY: e.clientY,
      movedTooFar: false,
      excluded,
    });
  };

  const onPointerMove = (e: PointerEvent) => {
    const track = activePointers.get(e.pointerId);
    if (!track) return;

    const dxStart = e.clientX - track.startX;
    const dyStart = e.clientY - track.startY;
    if (dxStart * dxStart + dyStart * dyStart >= TAP_MAX_MOVE_PX * TAP_MAX_MOVE_PX) {
      track.movedTooFar = true;
    }

    if (
      WATER_RIPPLE_CONFIG.dragRipples &&
      !track.excluded &&
      (e.pointerType === 'touch' || e.pointerType === 'pen') &&
      isAllowedNow()
    ) {
      const dx = e.clientX - track.lastWakeX;
      const dy = e.clientY - track.lastWakeY;
      if (dx * dx + dy * dy >= DRAG_WAKE_STEP_PX * DRAG_WAKE_STEP_PX) {
        track.lastWakeX = e.clientX;
        track.lastWakeY = e.clientY;
        spawnWake(e.clientX, e.clientY);
      }
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    const track = activePointers.get(e.pointerId);
    activePointers.delete(e.pointerId);
    activeTouchIds.delete(e.pointerId);
    if (!track || track.excluded) return;

    const dx = e.clientX - track.startX;
    const dy = e.clientY - track.startY;
    const movedPx = Math.hypot(dx, dy);
    const elapsedMs = performance.now() - track.startTime;

    if (!track.movedTooFar && movedPx < TAP_MAX_MOVE_PX && elapsedMs < TAP_MAX_DURATION_MS) {
      spawnSplash(e.clientX, e.clientY);
    }
  };

  const onPointerCancel = (e: PointerEvent) => {
    activePointers.delete(e.pointerId);
    activeTouchIds.delete(e.pointerId);
  };

  const onWindowScroll = () => {
    const currentY = window.scrollY;
    const now = performance.now();
    const deltaY = currentY - lastScrollY;
    const dt = Math.max(8, now - lastScrollTime);
    lastScrollY = currentY;
    lastScrollTime = now;

    if (!WATER_RIPPLE_CONFIG.scrollRipples) return;
    if (Math.abs(deltaY) < 2) return;
    if (activeTouchIds.size > 0) return;
    if (!isAllowedNow()) return;
    if (now - lastScrollRippleTime < SCROLL_RIPPLE_COOLDOWN_MS) return;

    lastScrollRippleTime = now;
    spawnScrollRipple(Math.abs(deltaY) / dt);
  };

  const onWindowBlur = () => {
    activePointers.clear();
    activeTouchIds.clear();
  };

  const unsubscribeState = subscribeWaterState((s) => {
    const nextAllowed = !s.paused && !s.reducedMotion && !s.tabHidden;
    motionAllowed = nextAllowed;
    if (!nextAllowed) {
      stopAndClear();
    }
  });

  window.addEventListener('resize', resizeCanvas, { passive: true });
  window.addEventListener('scroll', onWindowScroll, { passive: true });
  window.addEventListener('blur', onWindowBlur, { passive: true });
  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerup', onPointerUp, { passive: true });
  document.addEventListener('pointercancel', onPointerCancel, { passive: true });

  cleanupFn = () => {
    unsubscribeState();
    window.removeEventListener('resize', resizeCanvas);
    window.removeEventListener('scroll', onWindowScroll);
    window.removeEventListener('blur', onWindowBlur);
    document.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', onPointerCancel);
    stopAndClear();
    canvas.remove();
    cleanupFn = null;
    initialized = false;
  };

  return cleanupFn;
}

initWaterRipple();
