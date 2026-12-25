import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  createDocumentId,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type {
  CategoryAppearanceOverride,
  CustomLifeCategoryConfig,
  LifeCategoryAppearanceMap,
  LifeCategoryAppearanceState,
  LifeChapter,
  LifeEvent,
  LifeEventCategory,
  LifeEventDatePrecision,
  LifeEventImportance,
  LifeEventSourceType,
  LifeEventVerification,
  LifeEventVisibility,
  LifeMarkerIconKey,
  LifeMarkerShape,
  StandardLifeCategoryId,
} from '../types/memorial';

export interface LifeEventCategoryMeta {
  id: LifeEventCategory;
  label: string;
  color: string;
  shape: LifeMarkerShape;
  icon: LifeMarkerIconKey;
  meaning: string;
  shortNote: string;
}

export const LIFE_EVENT_CATEGORIES: Record<LifeEventCategory, LifeEventCategoryMeta> = {
  life_beginning: {
    id: 'life_beginning',
    label: 'Birth / Beginning of Life',
    color: '#829B82',
    shape: 'circle',
    icon: 'sunrise',
    meaning: 'Origin, beginning, renewal',
    shortNote: 'The opening milestone of a life',
  },
  childhood: {
    id: 'childhood',
    label: 'Childhood',
    color: '#C99470',
    shape: 'petal',
    icon: 'feather',
    meaning: 'Early life, growth, innocence',
    shortNote: 'Early years and formative home life',
  },
  education: {
    id: 'education',
    label: 'Education',
    color: '#718FAF',
    shape: 'diamond',
    icon: 'book',
    meaning: 'Learning, knowledge, development',
    shortNote: 'Schools, studies, and learning milestones',
  },
  career: {
    id: 'career',
    label: 'Career / Profession',
    color: '#548A83',
    shape: 'hexagon',
    icon: 'briefcase',
    meaning: 'Work, responsibility, direction',
    shortNote: 'Work, vocations, and professional growth',
  },
  achievements: {
    id: 'achievements',
    label: 'Achievements',
    color: '#B58D45',
    shape: 'crest',
    icon: 'award',
    meaning: 'Accomplishment, success, recognition',
    shortNote: 'Recognitions, accomplishments, and turning points',
  },
  experiences: {
    id: 'experiences',
    label: 'Experiences / Travel',
    color: '#63949A',
    shape: 'shield',
    icon: 'compass',
    meaning: 'Exploration, movement, change',
    shortNote: 'Travels, discoveries, and defining moments',
  },
  relationships: {
    id: 'relationships',
    label: 'Relationships / Family',
    color: '#B77F8C',
    shape: 'twin_rings',
    icon: 'users',
    meaning: 'Connection, love, shared life',
    shortNote: 'Family bonds, friendships, and community',
  },
  personal_milestone: {
    id: 'personal_milestone',
    label: 'Personal Milestones',
    color: '#8B7AA7',
    shape: 'pentagon',
    icon: 'gem',
    meaning: 'Reflection, individuality, inner change',
    shortNote: 'Personal decisions, transitions, and growth',
  },
  other: {
    id: 'other',
    label: 'General Life Events',
    color: '#B87860',
    shape: 'square',
    icon: 'none',
    meaning: 'Everyday significance, continuity',
    shortNote: 'Documented life events',
  },
  end_of_life: {
    id: 'end_of_life',
    label: 'End of Life',
    color: '#66566C',
    shape: 'circle',
    icon: 'circle',
    meaning: 'Completion, remembrance, quiet dignity',
    shortNote: 'The closing chapter and final milestone',
  },
  custom: {
    id: 'custom',
    label: 'Custom Category',
    color: '#7B766D',
    shape: 'hexagon',
    icon: 'waypoints',
    meaning: 'Administrator-defined theme',
    shortNote: 'Administrator-defined category',
  },
};

export const STANDARD_LIFE_CATEGORIES: StandardLifeCategoryId[] = [
  'life_beginning',
  'childhood',
  'education',
  'career',
  'achievements',
  'experiences',
  'relationships',
  'personal_milestone',
  'other',
  'end_of_life',
];

export const LIFE_CATEGORY_OPTIONS: LifeEventCategoryMeta[] = [
  ...STANDARD_LIFE_CATEGORIES.map((id) => LIFE_EVENT_CATEGORIES[id]),
  LIFE_EVENT_CATEGORIES.custom,
];

/** Curated muted archival color presets validated against warm parchment (#FCFBF8). */
export const CURATED_MUSEUM_PALETTE: Array<{ name: string; hex: string }> = [
  { name: 'Soft Sage', hex: '#829B82' },
  { name: 'Warm Apricot', hex: '#C99470' },
  { name: 'Muted Blue', hex: '#718FAF' },
  { name: 'Deep Teal', hex: '#548A83' },
  { name: 'Antique Gold', hex: '#B58D45' },
  { name: 'Muted Terracotta', hex: '#B87860' },
  { name: 'Dusty Turquoise', hex: '#63949A' },
  { name: 'Dusty Rose', hex: '#B77F8C' },
  { name: 'Muted Violet', hex: '#8B7AA7' },
  { name: 'Deep Muted Plum', hex: '#66566C' },
  { name: 'Slate Indigo', hex: '#5E6C84' },
  { name: 'Bronze Ochre', hex: '#9A7848' },
];

/**
 * Neutral archival stone/charcoal tokens for verification indicators
 * so they remain visually distinct from semantic category colors.
 */
export const VERIFICATION_LABELS: Record<
  LifeEventVerification,
  { label: string; tone: string; dot: string }
> = {
  verified: {
    label: 'Verified',
    tone: 'text-[#2D2A26] bg-[#EAE6DF] border-[#C9C3B8]',
    dot: 'bg-[#3C3833]',
  },
  partially_verified: {
    label: 'Partially Verified',
    tone: 'text-[#524C44] bg-[#F1EDE6] border-[#D5CFC4]',
    dot: 'bg-[#7A7267]',
  },
  awaiting_verification: {
    label: 'Awaiting Verification',
    tone: 'text-[#6E675E] bg-[#F6F3ED] border-[#DED9CE]',
    dot: 'bg-[#A69F93]',
  },
};

export const SOURCE_TYPE_LABELS: Record<LifeEventSourceType, string> = {
  family: 'Family Knowledge',
  personal_document: 'Personal Document',
  educational_record: 'Educational Record',
  official_record: 'Official Record',
  friend_recollection: 'Friend Recollection',
  public_source: 'Public Source',
  other: 'Other Source',
};

export const VISIBILITY_LABELS: Record<LifeEventVisibility, string> = {
  public: 'Public',
  private: 'Private',
  admin_only: 'Admin Only',
};

export const IMPORTANCE_LABELS: Record<LifeEventImportance, string> = {
  major: 'Major Milestone',
  important: 'Important Milestone',
  minor: 'Minor Event',
};

export const DATE_PRECISION_LABELS: Record<LifeEventDatePrecision, string> = {
  exact: 'Exact date',
  month_year: 'Month and year',
  year: 'Year only',
  approximate: 'Approximate date',
  range: 'Date range / Period',
  unknown: 'Unknown date',
};

/** Optional blank chapter labels offered ONLY on explicit admin click — never auto-seeded as events. */
export const SUGGESTED_LIFE_CHAPTERS: Array<{
  title: string;
  subtitle: string;
  description: string;
  accentColor: string;
}> = [
  {
    title: 'Childhood',
    subtitle: 'The early years of life',
    description: 'Beginning of life, early milestones, and formative family years.',
    accentColor: '#C99470',
  },
  {
    title: 'School and Growing Up',
    subtitle: 'Foundations and discovery',
    description: 'Primary schooling, early interests, and transitions into youth.',
    accentColor: '#718FAF',
  },
  {
    title: 'Education and Discovery',
    subtitle: 'Higher learning and widening horizons',
    description: 'College years, examinations, graduation, and academic growth.',
    accentColor: '#718FAF',
  },
  {
    title: 'Friendship and Experiences',
    subtitle: 'Shared journeys and defining moments',
    description: 'Lasting friendships, travels, activities, and meaningful experiences.',
    accentColor: '#63949A',
  },
  {
    title: 'Career and Personal Development',
    subtitle: 'Vocation, craft, and contribution',
    description: 'Professional life, key roles, projects, and personal accomplishments.',
    accentColor: '#548A83',
  },
  {
    title: 'Later Years',
    subtitle: 'Continuity, reflection, and change',
    description: 'Documented milestones and transitions in the later seasons of life.',
    accentColor: '#8B7AA7',
  },
  {
    title: 'The Final Chapter',
    subtitle: 'Closing years and remembrance',
    description: 'The final period of life and verified closing milestones.',
    accentColor: '#66566C',
  },
];

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DATE_PATTERN = /^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$/;
const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

export const VALID_MARKER_SHAPES: LifeMarkerShape[] = [
  'circle',
  'petal',
  'diamond',
  'hexagon',
  'crest',
  'shield',
  'twin_rings',
  'pentagon',
  'square',
];

export const VALID_MARKER_ICONS: LifeMarkerIconKey[] = [
  'auto',
  'none',
  'sunrise',
  'feather',
  'book',
  'graduation',
  'briefcase',
  'award',
  'trophy',
  'compass',
  'plane',
  'map_pin',
  'home',
  'users',
  'heart',
  'gem',
  'circle',
  'waypoints',
];

export const DEFAULT_HEADER_BOX_COLOR = '#EAE3D5';

export function getDefaultCategoryAppearance(): LifeCategoryAppearanceState {
  const categories = {} as LifeCategoryAppearanceMap;
  for (const id of STANDARD_LIFE_CATEGORIES) {
    const meta = LIFE_EVENT_CATEGORIES[id];
    categories[id] = {
      label: meta.label,
      color: meta.color,
      shape: meta.shape,
      icon: meta.icon,
    };
  }
  return {
    headerColor: DEFAULT_HEADER_BOX_COLOR,
    categories,
    customCategories: [],
  };
}

function hexToRgb(hex: string): [number, number, number] | null {
  if (!HEX_PATTERN.test(hex)) return null;
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return [r, g, b];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((v) => {
    const srgb = v / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function rgbToHsl(rgb: [number, number, number]): [number, number, number] {
  const r = rgb[0] / 255;
  const g = rgb[1] / 255;
  const b = rgb[2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  return [0, s, l];
}

export interface ReadableBoxTokens {
  isDarkBg: boolean;
  surfaceBg: string;
  titleColor: string;
  bodyColor: string;
  metaColor: string;
  accentRuleColor: string;
  dividerColor: string;
  badgeBg: string;
  badgeBorder: string;
  traceColor: string;
  traceSecondaryColor: string;
  dotColor: string;
}

export function getReadableBoxTokens(hex: string): ReadableBoxTokens {
  const cleanHex = HEX_PATTERN.test(hex.trim()) ? hex.trim().toUpperCase() : '#829B82';
  const rgb = hexToRgb(cleanHex) || [130, 155, 130];
  const lum = relativeLuminance(rgb);
  const isDarkBg = lum < 0.21;

  if (isDarkBg) {
    return {
      isDarkBg: true,
      surfaceBg: cleanHex,
      titleColor: '#FAF7F2',
      bodyColor: 'rgba(250, 247, 242, 0.9)',
      metaColor: 'rgba(250, 247, 242, 0.78)',
      accentRuleColor: 'rgba(250, 247, 242, 0.52)',
      dividerColor: 'rgba(250, 247, 242, 0.22)',
      badgeBg: 'rgba(250, 247, 242, 0.14)',
      badgeBorder: 'rgba(250, 247, 242, 0.34)',
      traceColor: '#FAF7F2',
      traceSecondaryColor: 'rgba(250, 247, 242, 0.65)',
      dotColor: '#FAF7F2',
    };
  }

  return {
    isDarkBg: false,
    surfaceBg: cleanHex,
    titleColor: '#1B1A17',
    bodyColor: 'rgba(27, 26, 23, 0.88)',
    metaColor: 'rgba(27, 26, 23, 0.75)',
    accentRuleColor: 'rgba(27, 26, 23, 0.45)',
    dividerColor: 'rgba(27, 26, 23, 0.16)',
    badgeBg: 'rgba(27, 26, 23, 0.08)',
    badgeBorder: 'rgba(27, 26, 23, 0.22)',
    traceColor: '#23211D',
    traceSecondaryColor: 'rgba(250, 247, 242, 0.85)',
    dotColor: '#1B1A17',
  };
}

export function validateMuseumColorContrast(hex: string): {
  valid: boolean;
  isTooLight: boolean;
  isTooNeon: boolean;
  contrastRatio: number;
  warning: string;
} {
  const rgb = hexToRgb(hex.trim());
  if (!rgb) {
    return {
      valid: false,
      isTooLight: false,
      isTooNeon: false,
      contrastRatio: 0,
      warning: 'Enter a valid 6-digit hex color (e.g., #718FAF).',
    };
  }

  const lum = relativeLuminance(rgb);
  const darkInkLum = 0.011; // #1B1A17
  const lightInkLum = 0.935; // #FAF7F2
  const textRatio =
    lum < 0.21 ? (lightInkLum + 0.05) / (lum + 0.05) : (lum + 0.05) / (darkInkLum + 0.05);
  const [, saturation, lightness] = rgbToHsl(rgb);

  const isTooLight = lum > 0.88;
  const isTooNeon = saturation > 0.78 && lightness > 0.28 && lightness < 0.78;

  if (isTooLight) {
    return {
      valid: true,
      isTooLight: true,
      isTooNeon: false,
      contrastRatio: Number(textRatio.toFixed(2)),
      warning: 'Very pale fill — dark ink and a crisp border frame will keep it legible on parchment.',
    };
  }

  if (isTooNeon) {
    return {
      valid: true,
      isTooLight: false,
      isTooNeon: true,
      contrastRatio: Number(textRatio.toFixed(2)),
      warning: 'Very high saturation — muted tones blend more gracefully with the archival palette.',
    };
  }

  return {
    valid: true,
    isTooLight: false,
    isTooNeon: false,
    contrastRatio: Number(textRatio.toFixed(2)),
    warning: '',
  };
}

export function sanitizeLifeDate(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (!DATE_PATTERN.test(value)) return '';
  return value.slice(0, 40);
}

export function sanitizeHexAccent(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  return HEX_PATTERN.test(value) ? value.toUpperCase() : '';
}

export function getCategoryMeta(
  event: Pick<LifeEvent, 'category' | 'customCategoryLabel' | 'accentColor'>,
  appearance?: LifeCategoryAppearanceState,
): {
  label: string;
  inheritedLabel: string;
  color: string;
  inheritedColor: string;
  shape: LifeMarkerShape;
  icon: LifeMarkerIconKey;
  isOverridden: boolean;
} {
  const defaults = appearance || getDefaultCategoryAppearance();
  let inheritedLabel: string;
  let inheritedColor: string;
  let shape: LifeMarkerShape;
  let icon: LifeMarkerIconKey;

  if (event.category === 'custom') {
    const customLabel = event.customCategoryLabel.trim();
    const matchedCustom = customLabel
      ? defaults.customCategories.find(
          (c) => c.label.trim().toLowerCase() === customLabel.toLowerCase(),
        )
      : undefined;
    const baseCustom = LIFE_EVENT_CATEGORIES.custom;
    inheritedLabel = matchedCustom?.label || customLabel || baseCustom.label;
    inheritedColor = matchedCustom?.color || baseCustom.color;
    shape = matchedCustom?.shape || baseCustom.shape;
    icon = matchedCustom?.icon || baseCustom.icon;
  } else {
    const configured = defaults.categories[event.category];
    const base = LIFE_EVENT_CATEGORIES[event.category] || LIFE_EVENT_CATEGORIES.other;
    inheritedLabel = configured?.label || base.label;
    inheritedColor = configured?.color || base.color;
    shape = configured?.shape || base.shape;
    icon = configured?.icon || base.icon;
  }

  const override = event.accentColor && HEX_PATTERN.test(event.accentColor) ? event.accentColor : '';
  return {
    label: inheritedLabel,
    inheritedLabel,
    color: override || inheritedColor,
    inheritedColor,
    shape,
    icon,
    isOverridden: Boolean(override),
  };
}

export function extractYear(dateStr: string): number | null {
  if (!dateStr || !/^[0-9]{4}/.test(dateStr)) return null;
  const year = Number.parseInt(dateStr.slice(0, 4), 10);
  return Number.isFinite(year) && year > 0 ? year : null;
}

function parseDateNumericParts(dateStr: string): [number, number, number] | null {
  if (!dateStr || !DATE_PATTERN.test(dateStr)) return null;
  const [yStr, mStr, dStr] = dateStr.split('-');
  const y = Number.parseInt(yStr, 10);
  const m = mStr ? Number.parseInt(mStr, 10) : 0;
  const d = dStr ? Number.parseInt(dStr, 10) : 0;
  if (!Number.isFinite(y) || y < 1) return null;
  return [y, Number.isFinite(m) ? m : 0, Number.isFinite(d) ? d : 0];
}

export function isEndDateBeforeStart(dateStart: string, dateEnd: string): boolean {
  if (!dateStart || !dateEnd) return false;
  const s = parseDateNumericParts(dateStart);
  const e = parseDateNumericParts(dateEnd);
  if (!s || !e) return false;
  if (e[0] !== s[0]) return e[0] < s[0];
  if (e[1] !== s[1]) return e[1] < s[1];
  return e[2] < s[2];
}

export function formatSingleDatePart(dateStr: string, precision: LifeEventDatePrecision): string {
  const parts = parseDateNumericParts(dateStr);
  if (!parts) return 'Date unknown';
  const [y, m, d] = parts;
  if (precision === 'year' || m === 0) return String(y);
  const monthName = MONTHS[Math.min(Math.max(m - 1, 0), 11)];
  if (precision === 'month_year' || d === 0) return `${monthName} ${y}`;
  return `${d} ${monthName} ${y}`;
}

export function formatLifeDateLabel(event: Pick<
  LifeEvent,
  'dateStart' | 'dateEnd' | 'datePrecision' | 'isDateApproximate' | 'isOpenEnded'
>): string {
  if (event.datePrecision === 'unknown' || !event.dateStart) {
    return 'Date unknown';
  }
  const approxPrefix = event.isDateApproximate || event.datePrecision === 'approximate' ? 'c. ' : '';
  const startLabel = formatSingleDatePart(
    event.dateStart,
    event.datePrecision === 'range' || event.datePrecision === 'approximate'
      ? event.dateStart.length === 4
        ? 'year'
        : event.dateStart.length === 7
          ? 'month_year'
          : 'exact'
      : event.datePrecision,
  );

  if (event.isOpenEnded) {
    return `${approxPrefix}${startLabel} — Ongoing`;
  }

  if (event.dateEnd && event.dateEnd !== event.dateStart) {
    const endPrecision: LifeEventDatePrecision =
      event.dateEnd.length === 4
        ? 'year'
        : event.dateEnd.length === 7
          ? 'month_year'
          : 'exact';
    const endLabel = formatSingleDatePart(event.dateEnd, endPrecision);
    return `${approxPrefix}${startLabel} – ${endLabel}`;
  }

  return `${approxPrefix}${startLabel}`;
}

export function computeLifeDurationLabel(
  event: Pick<LifeEvent, 'dateStart' | 'dateEnd' | 'datePrecision' | 'isDateApproximate' | 'isOpenEnded'>,
): string {
  if (event.datePrecision === 'unknown' || !event.dateStart) return '';
  if (event.isOpenEnded) return 'Ongoing';
  if (!event.dateEnd || event.dateEnd === event.dateStart) return '';

  const s = parseDateNumericParts(event.dateStart);
  const e = parseDateNumericParts(event.dateEnd);
  if (!s || !e) return '';

  const approx = event.isDateApproximate || event.datePrecision === 'approximate' ? 'Approx. ' : '';
  // Month precision if both start & end have months
  if (s[1] > 0 && e[1] > 0) {
    const totalMonths = (e[0] - s[0]) * 12 + (e[1] - s[1]);
    if (totalMonths <= 0) return '';
    const yrs = Math.floor(totalMonths / 12);
    const mos = totalMonths % 12;
    const parts: string[] = [];
    if (yrs > 0) parts.push(`${yrs} ${yrs === 1 ? 'year' : 'years'}`);
    if (mos > 0) parts.push(`${mos} ${mos === 1 ? 'month' : 'months'}`);
    return `${approx}${parts.join(', ')}`;
  }

  const yearsDiff = e[0] - s[0];
  if (yearsDiff <= 0) return '';
  return `${approx}${yearsDiff} ${yearsDiff === 1 ? 'year' : 'years'}`;
}

export function computeEventSortKey(event: LifeEvent): number {
  if (event.datePrecision === 'unknown' || !event.dateStart) {
    return Number.MAX_SAFE_INTEGER - 10000 + (event.displayOrder || 0);
  }
  const parts = parseDateNumericParts(event.dateStart);
  if (!parts) return Number.MAX_SAFE_INTEGER - 10000 + (event.displayOrder || 0);
  const [y, m, d] = parts;
  // Tie-break birth first within same date, death last
  const roleBias = event.category === 'life_beginning' ? 0 : event.category === 'end_of_life' ? 2 : 1;
  return y * 1000000 + m * 10000 + d * 100 + roleBias;
}

export function sortLifeEventsChronologically(events: LifeEvent[]): LifeEvent[] {
  return [...events].sort((a, b) => {
    const diff = computeEventSortKey(a) - computeEventSortKey(b);
    if (diff !== 0) return diff;
    const orderDiff = (a.displayOrder || 0) - (b.displayOrder || 0);
    if (orderDiff !== 0) return orderDiff;
    return a.title.localeCompare(b.title);
  });
}

export function sortLifeChapters(chapters: LifeChapter[]): LifeChapter[] {
  return [...chapters].sort((a, b) => {
    const diff = (a.orderIndex || 0) - (b.orderIndex || 0);
    if (diff !== 0) return diff;
    return (a.startYearHint || 0) - (b.startYearHint || 0);
  });
}

export function computeChapterYearRange(
  chapter: LifeChapter,
  chapterEvents: LifeEvent[],
): string {
  const years: number[] = [];
  for (const ev of chapterEvents) {
    const sy = extractYear(ev.dateStart);
    const ey = extractYear(ev.dateEnd);
    if (sy) years.push(sy);
    if (ey) years.push(ey);
  }
  const start = years.length > 0 ? Math.min(...years) : chapter.startYearHint > 0 ? chapter.startYearHint : null;
  const end = years.length > 0 ? Math.max(...years) : chapter.endYearHint > 0 ? chapter.endYearHint : null;
  const hasOpenEnded = chapterEvents.some((ev) => ev.isOpenEnded);

  if (!start && !end) return '';
  if (start && hasOpenEnded) return `${start} — Ongoing`;
  if (start && end && end > start) return `${start} – ${end}`;
  return String(start || end);
}

export function suggestChapterIdForDate(
  dateStart: string,
  chapters: LifeChapter[],
): string {
  const year = extractYear(dateStart);
  if (!year || chapters.length === 0) return '';
  const exactMatch = chapters.find(
    (c) =>
      c.startYearHint > 0 &&
      year >= c.startYearHint &&
      (c.endYearHint === 0 || year <= c.endYearHint),
  );
  return exactMatch?.id || '';
}

function normalizeChapter(id: string, raw: Record<string, unknown>): LifeChapter {
  return {
    id,
    title: typeof raw.title === 'string' ? raw.title : '',
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    orderIndex: typeof raw.orderIndex === 'number' ? raw.orderIndex : 0,
    startYearHint: typeof raw.startYearHint === 'number' ? raw.startYearHint : 0,
    endYearHint: typeof raw.endYearHint === 'number' ? raw.endYearHint : 0,
    accentColor: typeof raw.accentColor === 'string' ? raw.accentColor : '',
    isPublic: raw.isPublic === true,
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function normalizeEvent(id: string, raw: Record<string, unknown>): LifeEvent {
  return {
    id,
    title: typeof raw.title === 'string' ? raw.title : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    category: (typeof raw.category === 'string' ? raw.category : 'other') as LifeEventCategory,
    customCategoryLabel: typeof raw.customCategoryLabel === 'string' ? raw.customCategoryLabel : '',
    accentColor: typeof raw.accentColor === 'string' ? raw.accentColor : '',
    importance: (typeof raw.importance === 'string' ? raw.importance : 'important') as LifeEventImportance,
    dateStart: typeof raw.dateStart === 'string' ? raw.dateStart : '',
    dateEnd: typeof raw.dateEnd === 'string' ? raw.dateEnd : '',
    datePrecision: (typeof raw.datePrecision === 'string' ? raw.datePrecision : 'unknown') as LifeEventDatePrecision,
    isDateApproximate: raw.isDateApproximate === true,
    isOpenEnded: raw.isOpenEnded === true,
    isLifePeriod: raw.isLifePeriod === true,
    chapterId: typeof raw.chapterId === 'string' ? raw.chapterId : '',
    location: typeof raw.location === 'string' ? raw.location : '',
    sourceType: (typeof raw.sourceType === 'string' ? raw.sourceType : 'family') as LifeEventSourceType,
    sourceDescription: typeof raw.sourceDescription === 'string' ? raw.sourceDescription : '',
    verificationStatus: (typeof raw.verificationStatus === 'string'
      ? raw.verificationStatus
      : 'awaiting_verification') as LifeEventVerification,
    visibility: (typeof raw.visibility === 'string' ? raw.visibility : 'public') as LifeEventVisibility,
    displayOrder: typeof raw.displayOrder === 'number' ? raw.displayOrder : 0,
    archiveLinkLabel: typeof raw.archiveLinkLabel === 'string' ? raw.archiveLinkLabel : '',
    archiveLinkQuery: typeof raw.archiveLinkQuery === 'string' ? raw.archiveLinkQuery : '',
    createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export async function loadLifeTimeline(isAdmin: boolean): Promise<{
  chapters: LifeChapter[];
  events: LifeEvent[];
  appearance: LifeCategoryAppearanceState;
}> {
  const chaptersQuery = isAdmin
    ? query(collection(db, 'lifeChapters'), limit(60))
    : query(collection(db, 'lifeChapters'), where('isPublic', '==', true), limit(60));

  const eventsQuery = isAdmin
    ? query(collection(db, 'lifeEvents'), limit(300))
    : query(collection(db, 'lifeEvents'), where('visibility', '==', 'public'), limit(300));

  try {
    const [chapterSnap, eventSnap, appearance] = await Promise.all([
      getDocs(chaptersQuery),
      getDocs(eventsQuery),
      loadCategoryAppearance().catch(() => getDefaultCategoryAppearance()),
    ]);

    const chapters = sortLifeChapters(
      chapterSnap.docs.map((d) => normalizeChapter(d.id, d.data() as Record<string, unknown>)),
    );
    const events = sortLifeEventsChronologically(
      eventSnap.docs.map((d) => normalizeEvent(d.id, d.data() as Record<string, unknown>)),
    );
    return { chapters, events, appearance };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lifeChapters/lifeEvents');
  }
}

export interface LifeChapterInput {
  title: string;
  subtitle: string;
  description: string;
  orderIndex: number;
  startYearHint: number;
  endYearHint: number;
  accentColor: string;
  isPublic: boolean;
}

export async function createLifeChapter(
  input: LifeChapterInput,
  userUid: string,
): Promise<LifeChapter> {
  const id = createDocumentId('chapter');
  const title = input.title.trim().slice(0, 120);
  if (!title) throw new Error('Chapter title is required.');

  const payload = {
    title,
    subtitle: input.subtitle.trim().slice(0, 220),
    description: input.description.trim().slice(0, 1200),
    orderIndex: Math.min(Math.max(Math.round(input.orderIndex || 0), 0), 500),
    startYearHint: Math.min(Math.max(Math.round(input.startYearHint || 0), 0), 2200),
    endYearHint: Math.min(Math.max(Math.round(input.endYearHint || 0), 0), 2200),
    accentColor: sanitizeHexAccent(input.accentColor),
    isPublic: Boolean(input.isPublic),
    createdBy: userUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'lifeChapters', id), payload);
    return {
      id,
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lifeChapters/${id}`);
  }
}

export async function updateLifeChapter(
  id: string,
  input: LifeChapterInput,
): Promise<void> {
  const title = input.title.trim().slice(0, 120);
  if (!title) throw new Error('Chapter title is required.');

  const payload = {
    title,
    subtitle: input.subtitle.trim().slice(0, 220),
    description: input.description.trim().slice(0, 1200),
    orderIndex: Math.min(Math.max(Math.round(input.orderIndex || 0), 0), 500),
    startYearHint: Math.min(Math.max(Math.round(input.startYearHint || 0), 0), 2200),
    endYearHint: Math.min(Math.max(Math.round(input.endYearHint || 0), 0), 2200),
    accentColor: sanitizeHexAccent(input.accentColor),
    isPublic: Boolean(input.isPublic),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'lifeChapters', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `lifeChapters/${id}`);
  }
}

export async function deleteLifeChapter(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lifeChapters', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `lifeChapters/${id}`);
  }
}

export interface LifeEventInput {
  title: string;
  description: string;
  category: LifeEventCategory;
  customCategoryLabel: string;
  accentColor: string;
  importance: LifeEventImportance;
  dateStart: string;
  dateEnd: string;
  datePrecision: LifeEventDatePrecision;
  isDateApproximate: boolean;
  isOpenEnded: boolean;
  isLifePeriod: boolean;
  chapterId: string;
  location: string;
  sourceType: LifeEventSourceType;
  sourceDescription: string;
  verificationStatus: LifeEventVerification;
  visibility: LifeEventVisibility;
  displayOrder: number;
  archiveLinkLabel: string;
  archiveLinkQuery: string;
}

function buildSanitizedEventFields(input: LifeEventInput) {
  const title = input.title.trim().slice(0, 160);
  if (!title) throw new Error('Event title is required.');

  const precision = input.datePrecision;
  let dateStart = precision === 'unknown' ? '' : sanitizeLifeDate(input.dateStart);
  let dateEnd =
    precision === 'unknown' || input.isOpenEnded ? '' : sanitizeLifeDate(input.dateEnd);

  if (precision !== 'unknown' && input.dateStart.trim() && !dateStart) {
    throw new Error('Use YYYY, YYYY-MM, or YYYY-MM-DD format for the start date.');
  }
  if (!input.isOpenEnded && input.dateEnd.trim() && !dateEnd) {
    throw new Error('Use YYYY, YYYY-MM, or YYYY-MM-DD format for the end date.');
  }
  if (precision === 'unknown') {
    dateStart = '';
    dateEnd = '';
  }
  if (dateStart && dateEnd && isEndDateBeforeStart(dateStart, dateEnd)) {
    throw new Error('End date cannot be earlier than start date.');
  }

  return {
    title,
    description: input.description.trim().slice(0, 4000),
    category: input.category,
    customCategoryLabel:
      input.category === 'custom' ? input.customCategoryLabel.trim().slice(0, 60) : '',
    accentColor: sanitizeHexAccent(input.accentColor),
    importance: input.importance,
    dateStart,
    dateEnd,
    datePrecision: !dateStart ? 'unknown' : precision,
    isDateApproximate:
      precision === 'approximate' ? true : Boolean(input.isDateApproximate && dateStart),
    isOpenEnded: Boolean(input.isOpenEnded && dateStart),
    isLifePeriod: Boolean(input.isLifePeriod && dateStart),
    chapterId: input.chapterId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
    location: input.location.trim().slice(0, 200),
    sourceType: input.sourceType,
    sourceDescription: input.sourceDescription.trim().slice(0, 1000),
    verificationStatus: input.verificationStatus,
    visibility: input.visibility,
    displayOrder: Math.min(Math.max(Math.round(input.displayOrder || 0), 0), 10000),
    archiveLinkLabel: input.archiveLinkLabel.trim().slice(0, 120),
    archiveLinkQuery: input.archiveLinkQuery.trim().slice(0, 120),
  };
}

export async function createLifeEvent(
  input: LifeEventInput,
  userUid: string,
): Promise<LifeEvent> {
  const id = createDocumentId('event');
  const fields = buildSanitizedEventFields(input);

  const payload = {
    ...fields,
    createdBy: userUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'lifeEvents', id), payload);
    return {
      id,
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lifeEvents/${id}`);
  }
}

export async function updateLifeEvent(id: string, input: LifeEventInput): Promise<void> {
  const fields = buildSanitizedEventFields(input);
  try {
    await updateDoc(doc(db, 'lifeEvents', id), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `lifeEvents/${id}`);
  }
}

export async function deleteLifeEvent(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lifeEvents', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `lifeEvents/${id}`);
  }
}

export async function loadLifeEventAdminNote(eventId: string): Promise<string> {
  try {
    const snap = await getDoc(doc(db, 'lifeEvents', eventId, 'adminMeta', 'notes'));
    if (!snap.exists()) return '';
    const data = snap.data() as Record<string, unknown>;
    return typeof data.note === 'string' ? data.note : '';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `lifeEvents/${eventId}/adminMeta/notes`);
  }
}

export async function saveLifeEventAdminNote(
  eventId: string,
  note: string,
  userUid: string,
): Promise<void> {
  const trimmed = note.trim().slice(0, 2000);
  const noteRef = doc(db, 'lifeEvents', eventId, 'adminMeta', 'notes');
  try {
    if (!trimmed) {
      await deleteDoc(noteRef).catch(() => undefined);
      return;
    }
    await setDoc(noteRef, {
      note: trimmed,
      updatedBy: userUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `lifeEvents/${eventId}/adminMeta/notes`);
  }
}

function normalizeCategoryOverride(
  raw: unknown,
  fallback: CategoryAppearanceOverride,
): CategoryAppearanceOverride {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  const label =
    typeof obj.label === 'string' && obj.label.trim()
      ? obj.label.trim().slice(0, 60)
      : fallback.label;
  const color =
    typeof obj.color === 'string' && HEX_PATTERN.test(obj.color.trim())
      ? obj.color.trim().toUpperCase()
      : fallback.color;
  const shape =
    typeof obj.shape === 'string' && VALID_MARKER_SHAPES.includes(obj.shape as LifeMarkerShape)
      ? (obj.shape as LifeMarkerShape)
      : fallback.shape;
  const icon =
    typeof obj.icon === 'string' && VALID_MARKER_ICONS.includes(obj.icon as LifeMarkerIconKey)
      ? (obj.icon as LifeMarkerIconKey)
      : fallback.icon;
  return { label, color, shape, icon };
}

function normalizeCustomCategories(raw: unknown): CustomLifeCategoryConfig[] {
  if (!Array.isArray(raw)) return [];
  const result: CustomLifeCategoryConfig[] = [];
  for (let i = 0; i < Math.min(raw.length, 24); i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 60) : '';
    if (!label) continue;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 60)
        : `custom_${i + 1}`;
    const color =
      typeof obj.color === 'string' && HEX_PATTERN.test(obj.color.trim())
        ? obj.color.trim().toUpperCase()
        : '#7B766D';
    const shape =
      typeof obj.shape === 'string' && VALID_MARKER_SHAPES.includes(obj.shape as LifeMarkerShape)
        ? (obj.shape as LifeMarkerShape)
        : 'hexagon';
    const icon =
      typeof obj.icon === 'string' && VALID_MARKER_ICONS.includes(obj.icon as LifeMarkerIconKey)
        ? (obj.icon as LifeMarkerIconKey)
        : 'waypoints';
    result.push({ id, label, color, shape, icon });
  }
  return result;
}

export async function loadCategoryAppearance(): Promise<LifeCategoryAppearanceState> {
  const defaults = getDefaultCategoryAppearance();
  try {
    const snap = await getDoc(doc(db, 'lifeCategoryAppearance', 'main'));
    if (!snap.exists()) return defaults;
    const data = snap.data() as Record<string, unknown>;

    let parsedCategories: Record<string, unknown> = {};
    if (typeof data.categoriesJson === 'string') {
      try {
        const parsed = JSON.parse(data.categoriesJson);
        if (parsed && typeof parsed === 'object') {
          parsedCategories = parsed as Record<string, unknown>;
        }
      } catch {
        parsedCategories = {};
      }
    }

    let parsedCustom: unknown = [];
    if (typeof data.customCategoriesJson === 'string') {
      try {
        parsedCustom = JSON.parse(data.customCategoriesJson);
      } catch {
        parsedCustom = [];
      }
    }

    const categories = {} as LifeCategoryAppearanceMap;
    for (const id of STANDARD_LIFE_CATEGORIES) {
      categories[id] = normalizeCategoryOverride(parsedCategories[id], defaults.categories[id]);
    }

    const rawHeaderColor =
      typeof parsedCategories.__headerColor__ === 'string' &&
      HEX_PATTERN.test(parsedCategories.__headerColor__.trim())
        ? parsedCategories.__headerColor__.trim().toUpperCase()
        : DEFAULT_HEADER_BOX_COLOR;

    return {
      headerColor: rawHeaderColor,
      categories,
      customCategories: normalizeCustomCategories(parsedCustom),
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
      updatedAt: data.updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'lifeCategoryAppearance/main');
  }
}

export async function saveCategoryAppearance(
  state: LifeCategoryAppearanceState,
  userUid: string,
): Promise<LifeCategoryAppearanceState> {
  const defaults = getDefaultCategoryAppearance();
  const sanitizedCategories = {} as LifeCategoryAppearanceMap;
  for (const id of STANDARD_LIFE_CATEGORIES) {
    sanitizedCategories[id] = normalizeCategoryOverride(
      state.categories[id],
      defaults.categories[id],
    );
  }
  const sanitizedCustom = normalizeCustomCategories(state.customCategories);
  const sanitizedHeaderColor =
    typeof state.headerColor === 'string' && HEX_PATTERN.test(state.headerColor.trim())
      ? state.headerColor.trim().toUpperCase()
      : DEFAULT_HEADER_BOX_COLOR;

  const categoriesPayload: Record<string, unknown> = {
    ...sanitizedCategories,
    __headerColor__: sanitizedHeaderColor,
  };
  const categoriesJson = JSON.stringify(categoriesPayload).slice(0, 12000);
  const customCategoriesJson = JSON.stringify(sanitizedCustom).slice(0, 12000);

  try {
    await setDoc(doc(db, 'lifeCategoryAppearance', 'main'), {
      categoriesJson,
      customCategoriesJson,
      updatedBy: userUid,
      updatedAt: serverTimestamp(),
    });
    return {
      headerColor: sanitizedHeaderColor,
      categories: sanitizedCategories,
      customCategories: sanitizedCustom,
      updatedBy: userUid,
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'lifeCategoryAppearance/main');
  }
}

export async function resetCategoryAppearance(
  userUid: string,
): Promise<LifeCategoryAppearanceState> {
  const defaults = getDefaultCategoryAppearance();
  return saveCategoryAppearance(defaults, userUid);
}

export function formatUpdatedTimestamp(value: unknown): string {
  if (!value) return '';
  try {
    if (
      typeof value === 'object' &&
      value !== null &&
      'toDate' in value &&
      typeof (value as { toDate?: unknown }).toDate === 'function'
    ) {
      const d = (value as { toDate: () => Date }).toDate();
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }
    if (
      typeof value === 'object' &&
      value !== null &&
      'seconds' in value &&
      typeof (value as { seconds?: unknown }).seconds === 'number'
    ) {
      const d = new Date((value as { seconds: number }).seconds * 1000);
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }
    if (value instanceof Date) {
      return value.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }
  } catch {
    return '';
  }
  return '';
}
