import { LIVING_WATER_CONFIG } from './livingWaterConfig';
import { getWaterEngineState } from './livingWaterEngine';

export interface InkOrigin {
  x: number;
  y: number;
}

let lastOrigin: InkOrigin | null = null;

/**
 * Remember the pointer coordinates of the most recent navbar link click
 * so the View Transitions ink-drop expands from that exact spot.
 */
export function setLastInkOrigin(x: number, y: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  lastOrigin = { x, y };
}

/**
 * Compute the minimum circle radius (px) from `(x, y)` to cover the entire viewport.
 */
export function computeInkMaxRadius(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
): number {
  const dx = Math.max(x, Math.max(0, viewportWidth - x));
  const dy = Math.max(y, Math.max(0, viewportHeight - y));
  return Math.ceil(Math.hypot(dx, dy));
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
};

/**
 * Feature 5: Wrap a section navigation update in a calm 500–700ms ink-drop
 * View Transition. Gracefully falls back to instant navigation when unsupported,
 * paused, or reduced motion is enabled.
 */
export function runInkDropTransition(updateDom: () => void, explicitOrigin?: InkOrigin): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    updateDom();
    return;
  }

  const state = getWaterEngineState();
  const doc = document as ViewTransitionDocument;

  if (
    !LIVING_WATER_CONFIG.inkTransition.enabled ||
    state.paused ||
    state.reducedMotion ||
    state.liteMode ||
    typeof doc.startViewTransition !== 'function'
  ) {
    lastOrigin = null;
    updateDom();
    return;
  }

  const origin = explicitOrigin ?? lastOrigin ?? { x: window.innerWidth * 0.5, y: 40 };
  lastOrigin = null;

  const durationMs = Math.min(
    700,
    Math.max(500, Math.round(LIVING_WATER_CONFIG.inkTransition.durationMs / Math.max(0.5, LIVING_WATER_CONFIG.inkTransition.speed))),
  );
  const maxRadius = computeInkMaxRadius(origin.x, origin.y, window.innerWidth, window.innerHeight);

  const root = document.documentElement;
  root.style.setProperty('--ink-origin-x', `${Math.round(origin.x)}px`);
  root.style.setProperty('--ink-origin-y', `${Math.round(origin.y)}px`);
  root.style.setProperty('--ink-max-radius', `${maxRadius}px`);
  root.style.setProperty('--ink-duration', `${durationMs}ms`);
  root.dataset.inkTransition = 'active';

  const cleanup = () => {
    delete root.dataset.inkTransition;
  };
  const safetyTimer = window.setTimeout(cleanup, durationMs + 220);

  try {
    const transition = doc.startViewTransition(() => {
      updateDom();
    });
    transition.finished.finally(() => {
      window.clearTimeout(safetyTimer);
      cleanup();
    });
  } catch {
    window.clearTimeout(safetyTimer);
    cleanup();
    updateDom();
  }
}
