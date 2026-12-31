import type { LifeChapter, LifeEvent } from '../types/memorial.ts';

const DATE_PATTERN = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;

/**
 * Matches phrases such as "Completed Higher Education", "Higher Education Completed",
 * "Finished Higher Education", or minor typos like "Complted Higher Education".
 */
const STRONG_HIGHER_ED_COMPLETION_RE =
  /\b(compl[ae]?t(?:ed|ing|ion)?|finish(?:ed|ing)?|done|pass(?:ed)?|graduat(?:ed|ion))\b[^.!?\n]{0,40}\bhigher\s+(?:ed(?:ucation)?|studies)\b|\bhigher\s+(?:ed(?:ucation)?|studies)\b[^.!?\n]{0,40}\b(compl[ae]?t(?:ed|ing|ion)?|finish(?:ed|ing)?|done|pass(?:ed)?|graduat(?:ed|ion))\b/i;

const HIGHER_ED_PHRASE_RE = /\bhigher\s+(?:ed(?:ucation)?|studies)\b/i;

const EDUCATION_COMPLETION_FALLBACK_RE =
  /\b(graduat(?:ed|ion)|bachelor(?:'s)?|master(?:'s)?|university|college|degree|diploma|higher\s+secondary|\+2|plus\s+two|b\.?\s?(?:e|tech|sc|a|com|ca|ba|it)\b|m\.?\s?(?:e|tech|sc|a|com|ba|it)\b)\b/i;

export interface TimelineBlurLockState {
  /** Whether a higher-education cutoff milestone was found. */
  hasCutoff: boolean;
  /** ID of the cutoff milestone (inclusive: this event and everything before it are locked). */
  cutoffEventId: string | null;
  /** Display title of the cutoff milestone (for admin indicators). */
  cutoffTitle: string;
  /** Year label of the cutoff milestone if dated. */
  cutoffYear: number | null;
  /** All dated event IDs that are chronologically at or before the cutoff milestone. */
  lockedEventIds: Set<string>;
  /** Chapter keys where every event is within the locked range (so the chapter card blurs too). */
  lockedChapterKeys: Set<string>;
  /** Total number of locked dated events. */
  lockedCount: number;
}

export type MinimalTimelineEvent = Pick<
  LifeEvent,
  'id' | 'title' | 'description' | 'category' | 'chapterId' | 'dateStart' | 'datePrecision' | 'displayOrder'
>;

export type MinimalTimelineChapter = Pick<LifeChapter, 'id' | 'title'> & {
  endYearHint?: number | null;
};

export function extractTimelineYear(dateStr: string): number | null {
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

export function computeTimelineEventSortKey(event: MinimalTimelineEvent): number {
  if (event.datePrecision === 'unknown' || !event.dateStart) {
    return Number.MAX_SAFE_INTEGER - 10000 + (event.displayOrder || 0);
  }
  const parts = parseDateNumericParts(event.dateStart);
  if (!parts) return Number.MAX_SAFE_INTEGER - 10000 + (event.displayOrder || 0);
  const [y, m, d] = parts;
  const roleBias = event.category === 'life_beginning' ? 0 : event.category === 'end_of_life' ? 2 : 1;
  return y * 1000000 + m * 10000 + d * 100 + roleBias;
}

export function sortTimelineEventsChronologically<T extends MinimalTimelineEvent>(events: T[]): T[] {
  return [...events].sort((a, b) => {
    const diff = computeTimelineEventSortKey(a) - computeTimelineEventSortKey(b);
    if (diff !== 0) return diff;
    const orderDiff = (a.displayOrder || 0) - (b.displayOrder || 0);
    if (orderDiff !== 0) return orderDiff;
    return a.title.localeCompare(b.title);
  });
}

/**
 * Pure, dependency-free cutoff computation shared by both the Timeline UI
 * and the server-side Memory Companion lock policy so both enforce the exact
 * same early-life boundary up through "Completed Higher Education".
 */
export function computeTimelineBlurLockCore(
  events: MinimalTimelineEvent[],
  chapters: MinimalTimelineChapter[],
): TimelineBlurLockState {
  const datedSorted = sortTimelineEventsChronologically(
    events.filter((ev) => ev.datePrecision !== 'unknown' && Boolean(ev.dateStart)),
  );

  if (datedSorted.length === 0) {
    return {
      hasCutoff: false,
      cutoffEventId: null,
      cutoffTitle: '',
      cutoffYear: null,
      lockedEventIds: new Set(),
      lockedChapterKeys: new Set(),
      lockedCount: 0,
    };
  }

  let cutoffIdx = -1;

  // Priority 1: explicit "completed higher education" (or variant) in event title or description
  for (let i = 0; i < datedSorted.length; i++) {
    const ev = datedSorted[i];
    if (ev.category === 'end_of_life') continue;
    const text = `${ev.title}\n${ev.description || ''}`;
    if (STRONG_HIGHER_ED_COMPLETION_RE.test(text)) {
      cutoffIdx = i;
    }
  }

  // Priority 2: "higher education" mentioned in event title or assigned chapter title
  if (cutoffIdx === -1) {
    const higherEdChapterIds = new Set(
      chapters.filter((ch) => HIGHER_ED_PHRASE_RE.test(ch.title || '')).map((ch) => ch.id),
    );
    for (let i = 0; i < datedSorted.length; i++) {
      const ev = datedSorted[i];
      if (ev.category === 'end_of_life') continue;
      if (
        HIGHER_ED_PHRASE_RE.test(ev.title || '') ||
        (ev.chapterId && higherEdChapterIds.has(ev.chapterId))
      ) {
        cutoffIdx = i;
      }
    }
  }

  // Priority 3: "higher education" anywhere in event description
  if (cutoffIdx === -1) {
    for (let i = 0; i < datedSorted.length; i++) {
      const ev = datedSorted[i];
      if (ev.category === 'end_of_life') continue;
      if (HIGHER_ED_PHRASE_RE.test(ev.description || '')) {
        cutoffIdx = i;
      }
    }
  }

  // Priority 4: latest education-category graduation / degree milestone
  if (cutoffIdx === -1) {
    for (let i = 0; i < datedSorted.length; i++) {
      const ev = datedSorted[i];
      if (ev.category !== 'education') continue;
      if (EDUCATION_COMPLETION_FALLBACK_RE.test(ev.title || '')) {
        cutoffIdx = i;
      }
    }
  }

  if (cutoffIdx === -1) {
    return {
      hasCutoff: false,
      cutoffEventId: null,
      cutoffTitle: '',
      cutoffYear: null,
      lockedEventIds: new Set(),
      lockedChapterKeys: new Set(),
      lockedCount: 0,
    };
  }

  const cutoffEvent = datedSorted[cutoffIdx];
  const cutoffSortKey = computeTimelineEventSortKey(cutoffEvent);
  const cutoffYear = extractTimelineYear(cutoffEvent.dateStart);

  const lockedEventIds = new Set<string>();
  for (let i = 0; i <= cutoffIdx; i++) {
    const ev = datedSorted[i];
    if (ev.category === 'end_of_life') continue;
    lockedEventIds.add(ev.id);
  }
  for (const ev of datedSorted) {
    if (ev.category === 'end_of_life') continue;
    if (computeTimelineEventSortKey(ev) < cutoffSortKey) {
      lockedEventIds.add(ev.id);
    }
  }

  const birthEvent = datedSorted.find((ev) => ev.category === 'life_beginning') || null;
  const endEvent = [...datedSorted].reverse().find((ev) => ev.category === 'end_of_life') || null;
  const pathwayEvents = datedSorted.filter(
    (ev) => ev.id !== birthEvent?.id && ev.id !== endEvent?.id,
  );

  const lockedChapterKeys = new Set<string>();
  const chapterEventMap = new Map<string, MinimalTimelineEvent[]>();
  const uncategorized: MinimalTimelineEvent[] = [];

  for (const ev of pathwayEvents) {
    if (ev.chapterId && chapters.some((c) => c.id === ev.chapterId)) {
      const list = chapterEventMap.get(ev.chapterId) || [];
      list.push(ev);
      chapterEventMap.set(ev.chapterId, list);
    } else {
      uncategorized.push(ev);
    }
  }

  for (const ch of chapters) {
    const list = chapterEventMap.get(ch.id) || [];
    if (list.length > 0) {
      if (list.every((ev) => lockedEventIds.has(ev.id))) {
        lockedChapterKeys.add(ch.id);
      }
    } else if (cutoffYear && ch.endYearHint && ch.endYearHint <= cutoffYear) {
      lockedChapterKeys.add(ch.id);
    }
  }

  if (uncategorized.length > 0 && uncategorized.every((ev) => lockedEventIds.has(ev.id))) {
    lockedChapterKeys.add('__chronological__');
  }

  return {
    hasCutoff: true,
    cutoffEventId: cutoffEvent.id,
    cutoffTitle: cutoffEvent.title,
    cutoffYear,
    lockedEventIds,
    lockedChapterKeys,
    lockedCount: lockedEventIds.size,
  };
}
