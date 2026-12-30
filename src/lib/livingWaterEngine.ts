import { LIVING_WATER_CONFIG } from './livingWaterConfig';

export interface LivingWaterEngineState {
  paused: boolean;
  reducedMotion: boolean;
  tabHidden: boolean;
  offScreen: boolean;
  liteMode: boolean;
  /** True only when motion is allowed and the navbar is visible & active */
  running: boolean;
}

type FrameCallback = (now: number, dtMs: number) => void;
type StateListener = (state: LivingWaterEngineState) => void;

const frameCallbacks = new Set<FrameCallback>();
const stateListeners = new Set<StateListener>();

let initialized = false;
let rafId: number | null = null;
let lastFrameTime = 0;
let fpsSampleStart = 0;
let fpsFrameCount = 0;
let observedEl: Element | null = null;
let intersectionObserver: IntersectionObserver | null = null;

function readInitialPaused(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(LIVING_WATER_CONFIG.performance.pauseStorageKey) === '1';
  } catch {
    return false;
  }
}

function detectWeakDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const cores = navigator.hardwareConcurrency;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return Boolean((typeof cores === 'number' && cores <= 2) || (typeof mem === 'number' && mem <= 2));
}

const state: LivingWaterEngineState = {
  paused: false,
  reducedMotion: false,
  tabHidden: false,
  offScreen: false,
  liteMode: false,
  running: true,
};

function recomputeRunning() {
  state.running = !state.paused && !state.reducedMotion && !state.tabHidden && !state.offScreen;
}

function emitState() {
  recomputeRunning();
  const snapshot: LivingWaterEngineState = { ...state };
  stateListeners.forEach((fn) => fn(snapshot));
  syncLoop();
}

function tick(now: number) {
  rafId = null;
  if (!state.running || frameCallbacks.size === 0) return;

  const dtMs = lastFrameTime ? Math.min(100, now - lastFrameTime) : 16.67;
  lastFrameTime = now;

  // Measure rolling FPS to automatically switch weak devices into Lite mode (< 40fps)
  if (!state.liteMode) {
    if (!fpsSampleStart) fpsSampleStart = now;
    fpsFrameCount += 1;
    const elapsed = now - fpsSampleStart;
    if (elapsed >= LIVING_WATER_CONFIG.performance.sampleWindowMs) {
      const fps = (fpsFrameCount * 1000) / elapsed;
      fpsSampleStart = now;
      fpsFrameCount = 0;
      if (fps < LIVING_WATER_CONFIG.performance.liteFpsThreshold) {
        state.liteMode = true;
        emitState();
      }
    }
  }

  frameCallbacks.forEach((cb) => cb(now, dtMs));

  if (state.running && frameCallbacks.size > 0) {
    rafId = window.requestAnimationFrame(tick);
  }
}

function syncLoop() {
  if (typeof window === 'undefined') return;
  if (state.running && frameCallbacks.size > 0) {
    if (rafId === null) {
      lastFrameTime = 0;
      fpsSampleStart = 0;
      fpsFrameCount = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  } else if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function ensureInitialized() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  state.paused = readInitialPaused();
  state.tabHidden = typeof document !== 'undefined' ? document.hidden : false;
  state.liteMode = detectWeakDevice();

  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    state.reducedMotion = mq.matches;
    mq.addEventListener?.('change', () => {
      state.reducedMotion = mq.matches;
      emitState();
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      state.tabHidden = document.hidden;
      emitState();
    });
  }

  recomputeRunning();
}

export function getWaterEngineState(): LivingWaterEngineState {
  ensureInitialized();
  return { ...state };
}

export function subscribeWaterState(listener: StateListener): () => void {
  ensureInitialized();
  stateListeners.add(listener);
  listener({ ...state });
  return () => {
    stateListeners.delete(listener);
  };
}

export function subscribeWaterFrame(callback: FrameCallback): () => void {
  ensureInitialized();
  frameCallbacks.add(callback);
  syncLoop();
  return () => {
    frameCallbacks.delete(callback);
    syncLoop();
  };
}

export function setWaterPaused(paused: boolean): void {
  ensureInitialized();
  if (state.paused === paused) return;
  state.paused = paused;
  try {
    window.localStorage.setItem(
      LIVING_WATER_CONFIG.performance.pauseStorageKey,
      paused ? '1' : '0',
    );
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
  emitState();
}

export function registerNavbarElement(el: Element | null): () => void {
  ensureInitialized();
  if (typeof IntersectionObserver === 'undefined') return () => {};

  if (intersectionObserver) {
    intersectionObserver.disconnect();
    intersectionObserver = null;
  }
  observedEl = el;
  if (!el) {
    state.offScreen = false;
    emitState();
    return () => {};
  }

  intersectionObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextOffScreen = !entry.isIntersecting;
      if (nextOffScreen !== state.offScreen) {
        state.offScreen = nextOffScreen;
        emitState();
      }
    },
    { threshold: 0 },
  );
  intersectionObserver.observe(el);

  return () => {
    if (observedEl === el && intersectionObserver) {
      intersectionObserver.disconnect();
      intersectionObserver = null;
      observedEl = null;
    }
  };
}
