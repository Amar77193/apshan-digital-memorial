import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STILL_WATER_TOKENS,
  buildCategoryCssVars,
  computeRipplePosition,
  computeTimelineStreamProgress,
  contrastRatioFromHex,
  getAccessibleCategoryTokens,
  sanitizeCategoryColor,
} from './timelineStillWater';

const EXTREME_CATEGORY_COLORS = [
  '#FFFFFF',
  '#FEF08A',
  '#DDEDEC',
  '#F5F1E9',
  '#94B4B8',
  '#3E7F8A',
  '#829B82',
  '#D4A373',
  '#B45309',
  '#14343C',
  '#0F172A',
  '#000000',
  '#FF00FF',
  '#22C55E',
];

test('sanitizeCategoryColor normalizes 3- and 6-digit hex and falls back safely', () => {
  assert.equal(sanitizeCategoryColor('#3e7f8a'), '#3E7F8A');
  assert.equal(sanitizeCategoryColor('#abc'), '#AABBCC');
  assert.equal(sanitizeCategoryColor('not-a-color'), '#3E7F8A');
  assert.equal(sanitizeCategoryColor('', '#14343C'), '#14343C');
});

test('getAccessibleCategoryTokens guarantees WCAG AA contrast (>= 4.5:1) for light and dark category colors', () => {
  for (const hex of EXTREME_CATEGORY_COLORS) {
    const tokens = getAccessibleCategoryTokens(hex);

    const catTextOnTint = contrastRatioFromHex(tokens.catTextHex, tokens.catTintHex);
    const catTextOnPaper = contrastRatioFromHex(tokens.catTextHex, STILL_WATER_TOKENS.frostedPaper);
    assert.ok(
      catTextOnTint >= 4.5,
      `Expected category text ${tokens.catTextHex} on tinted surface ${tokens.catTintHex} (source ${hex}) >= 4.5:1, got ${catTextOnTint}`,
    );
    assert.ok(
      catTextOnPaper >= 4.5,
      `Expected category text ${tokens.catTextHex} on paper ${STILL_WATER_TOKENS.frostedPaper} (source ${hex}) >= 4.5:1, got ${catTextOnPaper}`,
    );

    const lightInkOnChapter = contrastRatioFromHex(tokens.chapterInkHex, tokens.chapterBgStartHex);
    assert.ok(
      lightInkOnChapter >= 4.5,
      `Expected light ink ${tokens.chapterInkHex} on chapter ${tokens.chapterBgStartHex} (source ${hex}) >= 4.5:1, got ${lightInkOnChapter}`,
    );

    const headerRatio = contrastRatioFromHex(tokens.headerInkHex, tokens.headerBgHex);
    assert.ok(
      headerRatio >= 4.5,
      `Expected header ink ${tokens.headerInkHex} on header ${tokens.headerBgHex} >= 4.5:1, got ${headerRatio}`,
    );
  }
});

test('buildCategoryCssVars feeds user-selected color into CSS variables', () => {
  const vars = buildCategoryCssVars('#7a9e9f');
  assert.equal(vars['--tl-cat'], '#7A9E9F');
  assert.ok(vars['--tl-cat-text'].startsWith('#'));
  assert.ok(vars['--tl-chapter-bg'].startsWith('#'));
  assert.ok(vars['--tl-chapter-bg-end'].startsWith('#'));
});

test('computeTimelineStreamProgress clamps between 0 and 1', () => {
  assert.equal(computeTimelineStreamProgress(1200, 1000, 800), 0);
  assert.equal(computeTimelineStreamProgress(-2000, 1000, 800), 1);
  const mid = computeTimelineStreamProgress(44, 1000, 800);
  assert.ok(mid > 0.45 && mid < 0.55, `Expected ~0.5 mid ratio, got ${mid}`);
});

test('computeRipplePosition stays inside card bounds and scales diameter', () => {
  const r = computeRipplePosition(140, 60, { left: 100, top: 20, width: 300, height: 120 });
  assert.equal(r.x, 40);
  assert.equal(r.y, 40);
  assert.ok(r.size >= 300);

  const clamped = computeRipplePosition(10, 999, { left: 100, top: 20, width: 300, height: 120 });
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, 120);
});
