/**
 * Compute reading progress in [0, 1] from scroll metrics.
 */
export function computeScrollProgress(
  scrollY: number,
  scrollHeight: number,
  viewportHeight: number,
): number {
  const maxScroll = Math.max(0, scrollHeight - viewportHeight);
  if (maxScroll <= 0) return 0;
  return Math.min(1, Math.max(0, scrollY / maxScroll));
}

/**
 * Determine whether the navbar should condense into a floating glass capsule.
 * - Condenses after scrolling downward past `thresholdPx` (default 80px).
 * - Expands back smoothly when scrolling up by at least `upDeltaPx` or near the top.
 */
export function computeNextCapsuleState(
  prevCapsule: boolean,
  scrollY: number,
  prevScrollY: number,
  thresholdPx = 80,
  upDeltaPx = 10,
): boolean {
  if (scrollY <= Math.min(24, thresholdPx * 0.4)) return false;
  const delta = scrollY - prevScrollY;
  if (scrollY > thresholdPx && delta > 4) return true;
  if (delta < -upDeltaPx) return false;
  return prevCapsule;
}
