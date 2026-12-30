/**
 * Accessible color tokens and active-link scroll helper for the compact mobile navbar.
 */

export const MOBILE_NAV_COLORS = {
  light: {
    normal: '#2B4E56',
    active: '#14343C',
    /** Lighter slate-teal for "soon" items; passes WCAG AA >= 4.5:1 on paper, dawn, mist, and dusk. */
    soonInactive: '#38626B',
    soonActive: '#234C54',
  },
  dark: {
    normal: '#C7D8E5',
    active: '#F2F5F8',
    /** Softer mist-blue for "soon" items on dark header; passes WCAG AA >= 4.5:1 on #14343C. */
    soonInactive: '#8CAEC0',
    soonActive: '#E2EEF5',
  },
} as const;

/**
 * Computes clamped horizontal scrollLeft so an active nav item sits comfortably in view.
 */
export function computeActiveLinkScrollLeft(
  itemLeft: number,
  itemWidth: number,
  containerWidth: number,
  scrollWidth: number,
): number {
  const maxScroll = Math.max(0, scrollWidth - containerWidth);
  if (maxScroll <= 0 || containerWidth <= 0) return 0;
  const target = itemLeft - (containerWidth - itemWidth) / 2;
  return Math.max(0, Math.min(maxScroll, Math.round(target)));
}
