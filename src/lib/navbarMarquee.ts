/**
 * Pure math and configuration helpers for continuous navbar link-row rotation
 * and administrator speed control (0–60 px/s, integer steps, default 25).
 */

export const DEFAULT_NAVBAR_SPEED = 25;
export const MIN_NAVBAR_SPEED = 0;
export const MAX_NAVBAR_SPEED = 60;
export const NAVBAR_SPEED_STEP = 5;
export const NAVBAR_RESUME_DELAY_MS = 3000;
export const NAVBAR_MAX_FRAME_DT_S = 0.05;

export const NAVBAR_SPEED_PRESETS = [
  { id: 'slow', label: 'Slow', value: 15 },
  { id: 'normal', label: 'Normal', value: 25 },
  { id: 'fast', label: 'Fast', value: 40 },
] as const;

/**
 * Returns true only for finite whole numbers within [0, 60].
 */
export function isValidNavbarSpeedInput(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= MIN_NAVBAR_SPEED &&
    value <= MAX_NAVBAR_SPEED
  );
}

/**
 * Normalizes a candidate speed value strictly to an integer in [0, 60],
 * returning the fallback (default 25) when invalid.
 */
export function normalizeNavbarSpeed(
  value: unknown,
  fallback: number = DEFAULT_NAVBAR_SPEED,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value)) {
    return fallback;
  }
  if (value < MIN_NAVBAR_SPEED || value > MAX_NAVBAR_SPEED) {
    return fallback;
  }
  return value;
}

/**
 * Advances continuous marquee float position for a frame, capping elapsed time
 * at 0.05s so background tab switches never produce a jump, and wrapping cleanly
 * around loopWidth.
 */
export function advanceMarqueePosition(params: {
  position: number;
  speedPxPerSec: number;
  dtMs: number;
  loopWidth: number;
}): number {
  const { position, speedPxPerSec, dtMs, loopWidth } = params;
  if (!(loopWidth > 0) || speedPxPerSec <= 0 || dtMs <= 0) {
    return wrapMarqueePosition(position, loopWidth);
  }
  const elapsedSec = Math.min(NAVBAR_MAX_FRAME_DT_S, Math.max(0, dtMs / 1000));
  const next = position + speedPxPerSec * elapsedSec;
  return wrapMarqueePosition(next, loopWidth);
}

/**
 * Keeps float position strictly inside [0, loopWidth).
 */
export function wrapMarqueePosition(position: number, loopWidth: number): number {
  if (!(loopWidth > 0) || !Number.isFinite(position)) {
    return 0;
  }
  let wrapped = position % loopWidth;
  if (wrapped < 0) {
    wrapped += loopWidth;
  }
  return wrapped;
}

/**
 * Seamless bidirectional swipe helper: if the user swipes backward to 0 (or <= 0),
 * shifts into the equivalent position inside the copied segment so backward
 * momentum scrolling never hits a hard stop.
 */
export function wrapBackwardSwipePosition(scrollLeft: number, loopWidth: number): number {
  if (!(loopWidth > 0) || !Number.isFinite(scrollLeft)) {
    return scrollLeft;
  }
  if (scrollLeft <= 1) {
    return scrollLeft + loopWidth;
  }
  if (scrollLeft >= loopWidth) {
    return scrollLeft % loopWidth;
  }
  return scrollLeft;
}
