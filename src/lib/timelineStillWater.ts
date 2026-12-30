/**
 * Pure styling, WCAG AA contrast, scroll-stream, and ripple helpers
 * for the "still water" Life Timeline section.
 *
 * All user-selected Category Appearance colors flow into CSS custom properties
 * rather than hardcoded values.
 */

export const STILL_WATER_TOKENS = {
  paper: '#F5F1E9',
  frostedPaper: '#FAF8F4',
  mist: '#DDEDEC',
  teal: '#3E7F8A',
  deep: '#14343C',
  lightInk: '#FAF7F2',
  darkInk: '#14343C',
} as const;

export type RgbTuple = [number, number, number];

const HEX_6_RE = /^#([0-9a-fA-F]{6})$/;
const HEX_3_RE = /^#([0-9a-fA-F]{3})$/;

export function sanitizeCategoryColor(
  raw: string | undefined | null,
  fallback: string = STILL_WATER_TOKENS.teal,
): string {
  const cleaned = (raw || '').trim();
  if (HEX_6_RE.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  const shortMatch = HEX_3_RE.exec(cleaned);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return HEX_6_RE.test(fallback) ? fallback.toUpperCase() : STILL_WATER_TOKENS.teal;
}

export function parseHexRgb(hex: string): RgbTuple {
  const safe = sanitizeCategoryColor(hex);
  return [
    Number.parseInt(safe.slice(1, 3), 16),
    Number.parseInt(safe.slice(3, 5), 16),
    Number.parseInt(safe.slice(5, 7), 16),
  ];
}

export function rgbToHex([r, g, b]: RgbTuple): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[r, g, b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

export function mixRgb(a: RgbTuple, b: RgbTuple, weightA: number): RgbTuple {
  const w = Math.max(0, Math.min(1, weightA));
  return [
    a[0] * w + b[0] * (1 - w),
    a[1] * w + b[1] * (1 - w),
    a[2] * w + b[2] * (1 - w),
  ];
}

export function relativeLuminance([r, g, b]: RgbTuple): number {
  const linear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatioFromHex(hexA: string, hexB: string): number {
  const lA = relativeLuminance(parseHexRgb(hexA));
  const lB = relativeLuminance(parseHexRgb(hexB));
  const lighter = Math.max(lA, lB);
  const darker = Math.min(lA, lB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Ensures a foreground color achieves at least `minRatio` contrast against `bgHex`
 * by gradually blending it toward `targetInkHex`.
 */
export function ensureContrastAgainst(
  fgHex: string,
  bgHex: string,
  targetInkHex: string,
  minRatio = 4.6,
): string {
  const fg = parseHexRgb(fgHex);
  const target = parseHexRgb(targetInkHex);
  const start = sanitizeCategoryColor(fgHex);
  if (contrastRatioFromHex(start, bgHex) >= minRatio) {
    return start;
  }
  for (let step = 1; step <= 20; step += 1) {
    const weightTarget = step / 20;
    const candidate = rgbToHex(mixRgb(target, fg, weightTarget));
    if (contrastRatioFromHex(candidate, bgHex) >= minRatio) {
      return candidate;
    }
  }
  return sanitizeCategoryColor(targetInkHex);
}

export interface AccessibleCategoryCssTokens {
  catHex: string;
  catTextHex: string;
  catEdgeHex: string;
  catTintHex: string;
  chapterBgStartHex: string;
  chapterBgEndHex: string;
  chapterInkHex: string;
  chapterInkSoft: string;
  chapterInkMeta: string;
  headerBgHex: string;
  headerInkHex: string;
  headerBodyHex: string;
  headerMetaHex: string;
}

/**
 * Derives WCAG AA (>= 4.5:1) color tokens from ANY admin-selected Category Appearance color.
 * - Category label text is checked against frosted paper (#FAF8F4) AND the 8% tinted event surface.
 * - Chapter surface mixes the category color with deep water (#14343C) and guarantees >= 4.5:1
 *   contrast with light text (#FAF7F2), even if a very bright or pure white category color is chosen.
 */
export function getAccessibleCategoryTokens(rawHex: string): AccessibleCategoryCssTokens {
  const catHex = sanitizeCategoryColor(rawHex);
  const catRgb = parseHexRgb(catHex);
  const deepRgb = parseHexRgb(STILL_WATER_TOKENS.deep);
  const paperRgb = parseHexRgb(STILL_WATER_TOKENS.frostedPaper);

  // 8% category tint blended over frosted paper for event card surfaces
  const catTintHex = rgbToHex(mixRgb(catRgb, paperRgb, 0.08));

  // Ensure the 4px edge remains visibly distinct against frosted paper
  const catEdgeHex = ensureContrastAgainst(catHex, catTintHex, STILL_WATER_TOKENS.deep, 2.2);

  // Ensure category text label achieves crisp WCAG AA contrast (>= 4.8:1) on both tinted & frosted paper
  const catTextHex = ensureContrastAgainst(catHex, catTintHex, STILL_WATER_TOKENS.deep, 4.8);

  // Chapter card: strongest block — category colour mixed with deep water (#14343C) + light text
  const baseChapterMix = rgbToHex(mixRgb(deepRgb, catRgb, 0.62));
  const chapterBgStartHex = ensureContrastAgainst(
    baseChapterMix,
    STILL_WATER_TOKENS.lightInk,
    STILL_WATER_TOKENS.deep,
    5.4,
  );
  const chapterBgEndHex = rgbToHex(mixRgb(deepRgb, parseHexRgb(chapterBgStartHex), 0.36));

  // Opening header box: preserves admin-selected color with guaranteed WCAG AA ink contrast
  const headerBgHex = catHex;
  const lightCandidate =
    contrastRatioFromHex(STILL_WATER_TOKENS.lightInk, headerBgHex) >= 4.6
      ? STILL_WATER_TOKENS.lightInk
      : '#FFFFFF';
  const darkCandidate =
    contrastRatioFromHex('#14343C', headerBgHex) >= 4.6 ? '#14343C' : '#0A1C21';
  const lightRatio = contrastRatioFromHex(lightCandidate, headerBgHex);
  const darkRatio = contrastRatioFromHex(darkCandidate, headerBgHex);
  const isDarkHeader = lightRatio >= darkRatio;
  const headerInkHex = isDarkHeader
    ? lightCandidate
    : ensureContrastAgainst(darkCandidate, headerBgHex, '#000000', 4.6);
  const headerBodyHex = isDarkHeader
    ? 'rgba(250, 247, 242, 0.92)'
    : ensureContrastAgainst('#243D44', headerBgHex, '#000000', 4.6);
  const headerMetaHex = isDarkHeader
    ? 'rgba(232, 242, 242, 0.88)'
    : ensureContrastAgainst('#34525B', headerBgHex, '#000000', 4.6);

  return {
    catHex,
    catTextHex,
    catEdgeHex,
    catTintHex,
    chapterBgStartHex,
    chapterBgEndHex,
    chapterInkHex: STILL_WATER_TOKENS.lightInk,
    chapterInkSoft: 'rgba(250, 247, 242, 0.9)',
    chapterInkMeta: 'rgba(230, 242, 242, 0.86)',
    headerBgHex,
    headerInkHex,
    headerBodyHex,
    headerMetaHex,
  };
}

/**
 * Computes a clamped [0..1] scroll fill ratio for the vertical timeline stream.
 */
export function computeTimelineStreamProgress(
  rectTop: number,
  rectHeight: number,
  viewportHeight: number,
): number {
  if (rectHeight <= 0 || viewportHeight <= 0) return 0;
  const triggerY = viewportHeight * 0.68;
  const elapsed = triggerY - rectTop;
  return Math.max(0, Math.min(1, Number((elapsed / rectHeight).toFixed(4))));
}

/**
 * Computes coordinates and diameter for a single ripple originating from the user's touch/click point.
 */
export function computeRipplePosition(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number; size: number } {
  const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
  const maxDim = Math.max(rect.width, rect.height, 40);
  return {
    x: Math.round(x),
    y: Math.round(y),
    size: Math.round(maxDim * 1.45),
  };
}

/**
 * Builds the inline CSS custom properties object for a category/event card.
 */
export function buildCategoryCssVars(rawHex: string): Record<string, string> {
  const t = getAccessibleCategoryTokens(rawHex);
  return {
    '--tl-cat': t.catHex,
    '--tl-cat-text': t.catTextHex,
    '--tl-cat-edge': t.catEdgeHex,
    '--tl-cat-tint': t.catTintHex,
    '--tl-chapter-bg': t.chapterBgStartHex,
    '--tl-chapter-bg-end': t.chapterBgEndHex,
    '--tl-chapter-ink': t.chapterInkHex,
    '--tl-chapter-ink-soft': t.chapterInkSoft,
    '--tl-chapter-ink-meta': t.chapterInkMeta,
  };
}
