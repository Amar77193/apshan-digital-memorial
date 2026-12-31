import {
  TIMELINE_EARLY_LIFE_RECORD_ID,
  type AccessGateCollectionKey,
} from '../src/types/accessGate.ts';
import {
  computeTimelineBlurLockCore,
  type MinimalTimelineChapter,
  type MinimalTimelineEvent,
} from '../src/lib/timelineLockCore.ts';
import type { LifeEventCategory, LifeEventDatePrecision } from '../src/types/memorial.ts';

export const COMPANION_GATE_FETCH_LIMIT = 300;
export const COMPANION_PAYLOAD_FETCH_LIMIT = 1000;

/**
 * Exhaustive 1-to-1 mapping of all 18 Access & Questions collection keys to
 * the record key prefixes used by the Memory Companion search index.
 */
export const COMPANION_COLLECTION_TO_KEY_PREFIX: Record<AccessGateCollectionKey, string> = {
  memories: 'memory',
  mediaItems: 'media',
  documents: 'document',
  audioRecordings: 'audio',
  museumItems: 'museum',
  conversations: 'conversation',
  places: 'place',
  people: 'person',
  favorites: 'favorite',
  socialPosts: 'social',
  sharedLinks: 'link',
  quiltTiles: 'quilt',
  gardenPlants: 'plant',
  gardenEvents: 'gardenevent',
  legacyInitiatives: 'legacy',
  tableEntries: 'table',
  reflections: 'reflection',
  lifeEvents: 'event',
};

export interface RawFsDoc {
  id: string;
  data: Record<string, unknown>;
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v.trim() : fallback;
}

function asNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function inferDatePrecision(rawPrecision: string, dateStart: string): LifeEventDatePrecision {
  if (
    rawPrecision === 'exact' ||
    rawPrecision === 'month_year' ||
    rawPrecision === 'year' ||
    rawPrecision === 'approximate' ||
    rawPrecision === 'range' ||
    rawPrecision === 'unknown'
  ) {
    return rawPrecision;
  }
  if (!dateStart) return 'unknown';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStart)) return 'exact';
  if (/^\d{4}-\d{2}$/.test(dateStart)) return 'month_year';
  if (/^\d{4}$/.test(dateStart)) return 'year';
  return 'unknown';
}

export function assertLockFetchSafe(count: number, maxLimit: number, label: string): void {
  if (count >= maxLimit) {
    const err = new Error(
      `Unable to verify all ${label} rules safely right now. Please try again shortly.`,
    );
    Object.assign(err, { statusCode: 503, privacyCheckFailed: true });
    throw err;
  }
}

export interface CompanionLockedState {
  activeGateIds: Set<string>;
  lockedPreviewKeys: Set<string>;
  timelineEarlyLifeLocked: boolean;
  lockedEventIds: Set<string>;
  lockedChapterIds: Set<string>;
}

/**
 * Computes the complete set of record keys that must NEVER enter the Memory
 * Companion index, entity tables, chapter maps, link graphs, or prompts:
 *   1. Any item across all 18 collections linked as `close_preview_only` to an active gate.
 *   2. Every timeline event and chapter covered by the early-life blur lock
 *      (`lifeEvents` / `timeline-early-life`) whenever linked to an active gate,
 *      regardless of the payload's visual appearance setting.
 */
export function computeLockedCompanionKeys(params: {
  closeGateDocs: RawFsDoc[];
  closePayloadDocs: RawFsDoc[];
  lifeEventDocs: RawFsDoc[];
  lifeChapterDocs: RawFsDoc[];
}): CompanionLockedState {
  const { closeGateDocs, closePayloadDocs, lifeEventDocs, lifeChapterDocs } = params;

  const activeGateIds = new Set<string>(
    closeGateDocs
      .filter(({ data }) => data.active !== false)
      .map(({ id, data }) => asString(data.id, id))
      .filter(Boolean),
  );

  const lockedPreviewKeys = new Set<string>();
  let timelineEarlyLifeLocked = false;

  for (const { data } of closePayloadDocs) {
    if (data.active === false) continue;
    const gateId = asString(data.gateId);
    if (!gateId || !activeGateIds.has(gateId)) continue;

    const collection = asString(data.collection) as AccessGateCollectionKey;
    const recordId = asString(data.recordId);
    if (!collection || !recordId) continue;

    // Early-life timeline blur lock applies whenever linked to an active gate,
    // regardless of whether appearance is public_plus_close or close_preview_only.
    if (collection === 'lifeEvents' && recordId === TIMELINE_EARLY_LIFE_RECORD_ID) {
      timelineEarlyLifeLocked = true;
      continue;
    }

    if (asString(data.appearance) !== 'close_preview_only') continue;
    const colPrefix = COMPANION_COLLECTION_TO_KEY_PREFIX[collection];
    if (colPrefix) {
      lockedPreviewKeys.add(`${colPrefix}:${recordId}`);
    }
  }

  const lockedEventIds = new Set<string>();
  const lockedChapterIds = new Set<string>();

  if (timelineEarlyLifeLocked) {
    const minEvents: MinimalTimelineEvent[] = lifeEventDocs.map(({ id, data }) => {
      const dateStart = asString(data.dateStart);
      return {
        id: asString(data.id, id),
        title: asString(data.title),
        description: asString(data.description),
        category: asString(data.category, 'other') as LifeEventCategory,
        chapterId: asString(data.chapterId),
        dateStart,
        datePrecision: inferDatePrecision(asString(data.datePrecision), dateStart),
        displayOrder: asNumber(data.displayOrder),
      };
    });

    const minChapters: MinimalTimelineChapter[] = lifeChapterDocs.map(({ id, data }) => ({
      id: asString(data.id, id),
      title: asString(data.title),
      endYearHint: typeof data.endYearHint === 'number' ? data.endYearHint : undefined,
    }));

    const lockResult = computeTimelineBlurLockCore(minEvents, minChapters);
    for (const evId of lockResult.lockedEventIds) {
      lockedEventIds.add(evId);
      lockedPreviewKeys.add(`event:${evId}`);
    }
    for (const chKey of lockResult.lockedChapterKeys) {
      if (chKey && chKey !== '__chronological__') {
        lockedChapterIds.add(chKey);
        lockedPreviewKeys.add(`chapter:${chKey}`);
      }
    }
  }

  return {
    activeGateIds,
    lockedPreviewKeys,
    timelineEarlyLifeLocked,
    lockedEventIds,
    lockedChapterIds,
  };
}

export function filterMemoryLinks<T extends { sourceKey: string; targetKey: string }>(
  links: T[],
  blockedKeys: Set<string>,
  validKeys?: Set<string>,
): T[] {
  return links.filter((link) => {
    if (!link.sourceKey || !link.targetKey) return false;
    if (blockedKeys.has(link.sourceKey) || blockedKeys.has(link.targetKey)) return false;
    if (validKeys && (!validKeys.has(link.sourceKey) || !validKeys.has(link.targetKey))) return false;
    return true;
  });
}
