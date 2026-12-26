import type { MemoryEntry, MemoryFormat, MemoryPromptKey } from '../types/memorial';

export type MemoryReviewTier = 'standard_review' | 'extra_review' | 'family_review';

export type MemoryVerificationStatus =
  | 'unverified_recollection'
  | 'awaiting_family_review'
  | 'confirmed';

export interface PersonalMemoryMeta {
  entryCode?: string;
  subtitle?: string;
  memoryType?: string;
  location?: string;
  relatedPeople?: string[];
  relatedPlaces?: string[];
  tags?: string[];
  mediaSuitability?: string[];
  verificationStatus?: MemoryVerificationStatus;
  reviewTier?: MemoryReviewTier;
  requiresExtraReview?: boolean;
  contributorLabel?: string;
  factualNote?: string;
}

export interface ParsedMemoryEntry extends MemoryEntry {
  cleanBody: string;
  meta: PersonalMemoryMeta;
}

const META_PREFIX = '\n\n[[memmeta:';
const META_SUFFIX = ']]';

/**
 * Encodes structured non-sensitive archival metadata inside `memories.body` so
 * entries work immediately with the existing Firestore `isValidMemoryEntry` rules
 * without requiring schema changes or losing fields. Private contributor accounts
 * and sensitive review notes are NEVER encoded here — they go into admin-only
 * `privateArchive`.
 */
export function encodeMemoryBodyWithMeta(
  cleanBody: string,
  meta: PersonalMemoryMeta,
  maxTotalLength = 3950,
): string {
  const trimmed = cleanBody.trim();
  const compactMeta: Record<string, unknown> = {};
  if (meta.entryCode) compactMeta.c = meta.entryCode;
  if (meta.subtitle) compactMeta.st = meta.subtitle;
  if (meta.memoryType) compactMeta.tp = meta.memoryType;
  if (meta.location) compactMeta.lc = meta.location;
  if (meta.relatedPeople?.length) compactMeta.rp = meta.relatedPeople;
  if (meta.relatedPlaces?.length) compactMeta.pl = meta.relatedPlaces;
  if (meta.tags?.length) compactMeta.tg = meta.tags;
  if (meta.mediaSuitability?.length) compactMeta.ms = meta.mediaSuitability;
  if (meta.verificationStatus) compactMeta.vs = meta.verificationStatus;
  if (meta.reviewTier) compactMeta.rt = meta.reviewTier;
  if (typeof meta.requiresExtraReview === 'boolean') compactMeta.er = meta.requiresExtraReview;
  if (meta.contributorLabel) compactMeta.cl = meta.contributorLabel;
  if (meta.factualNote) compactMeta.fn = meta.factualNote;

  const json = JSON.stringify(compactMeta);
  if (json === '{}') return trimmed.slice(0, maxTotalLength);
  const block = `${META_PREFIX}${json}${META_SUFFIX}`;
  const availableBody = Math.max(0, maxTotalLength - block.length);
  return `${trimmed.slice(0, availableBody)}${block}`;
}

/**
 * Safely strips and parses `[[memmeta:...]]` from a `MemoryEntry`.
 * Leaves ordinary visitor memories completely unchanged byte-for-byte.
 */
export function parseMemoryEntry(entry: MemoryEntry): ParsedMemoryEntry {
  const raw = entry.body || '';
  const markerIdx = raw.lastIndexOf(META_PREFIX);
  if (markerIdx === -1 || !raw.endsWith(META_SUFFIX)) {
    return {
      ...entry,
      cleanBody: raw,
      meta: {},
    };
  }

  const jsonSlice = raw.slice(markerIdx + META_PREFIX.length, raw.length - META_SUFFIX.length);
  try {
    const parsed = JSON.parse(jsonSlice) as Record<string, unknown>;
    const toStringArray = (val: unknown): string[] | undefined =>
      Array.isArray(val) ? val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : undefined;

    const meta: PersonalMemoryMeta = {
      entryCode: typeof parsed.c === 'string' ? parsed.c : undefined,
      subtitle: typeof parsed.st === 'string' ? parsed.st : undefined,
      memoryType: typeof parsed.tp === 'string' ? parsed.tp : undefined,
      location: typeof parsed.lc === 'string' ? parsed.lc : undefined,
      relatedPeople: toStringArray(parsed.rp),
      relatedPlaces: toStringArray(parsed.pl),
      tags: toStringArray(parsed.tg),
      mediaSuitability: toStringArray(parsed.ms),
      verificationStatus:
        parsed.vs === 'unverified_recollection' ||
        parsed.vs === 'awaiting_family_review' ||
        parsed.vs === 'confirmed'
          ? parsed.vs
          : undefined,
      reviewTier:
        parsed.rt === 'standard_review' ||
        parsed.rt === 'extra_review' ||
        parsed.rt === 'family_review'
          ? parsed.rt
          : undefined,
      requiresExtraReview: typeof parsed.er === 'boolean' ? parsed.er : undefined,
      contributorLabel: typeof parsed.cl === 'string' ? parsed.cl : undefined,
      factualNote: typeof parsed.fn === 'string' ? parsed.fn : undefined,
    };

    return {
      ...entry,
      cleanBody: raw.slice(0, markerIdx).trimEnd(),
      meta,
    };
  } catch {
    return {
      ...entry,
      cleanBody: raw,
      meta: {},
    };
  }
}

export function normalizeMemoryText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface DuplicateMatch {
  existing: MemoryEntry;
  reason: 'same_id' | 'same_entry_code' | 'same_title';
}

/**
 * Checks whether a draft personal memory already exists in `existingMemories`
 * by deterministic ID, encoded entry code, or normalized title.
 */
export function findMatchingMemory(
  draft: { id: string; entryCode: string; title: string },
  existingMemories: MemoryEntry[],
): DuplicateMatch | null {
  const normTitle = normalizeMemoryText(draft.title);
  for (const existing of existingMemories) {
    if (existing.id === draft.id) {
      return { existing, reason: 'same_id' };
    }
  }
  for (const existing of existingMemories) {
    const parsed = parseMemoryEntry(existing);
    if (parsed.meta.entryCode && parsed.meta.entryCode === draft.entryCode) {
      return { existing, reason: 'same_entry_code' };
    }
  }
  for (const existing of existingMemories) {
    if (normalizeMemoryText(existing.title) === normTitle) {
      return { existing, reason: 'same_title' };
    }
  }
  return null;
}

export function getReviewTierLabel(tier?: MemoryReviewTier): string {
  if (tier === 'family_review') return 'Admin only · Family review required';
  if (tier === 'extra_review') return 'Extra review before publishing';
  return 'Standard review before publishing';
}

export function getVerificationStatusLabel(status?: MemoryVerificationStatus): string {
  if (status === 'confirmed') return 'Confirmed';
  if (status === 'awaiting_family_review') return 'Awaiting family review';
  return 'Personal recollection · To be reviewed';
}

export interface PersonalMemorySeedDraft {
  id: string;
  entryCode: string;
  promptKey: MemoryPromptKey;
  format: MemoryFormat;
  title: string;
  subtitle: string;
  category: string;
  memoryType: string;
  dateLabel: string;
  location: string;
  relatedPeople: string[];
  relatedPlaces: string[];
  tags: string[];
  description: string;
  mediaSuitability: string[];
  reviewTier: MemoryReviewTier;
  verificationStatus: MemoryVerificationStatus;
  factualNote?: string;
  /** Strictly admin-only source note saved to `/privateArchive` (never exposed publicly). */
  privateSourceNote: string;
  clarificationsNeeded: string[];
}
