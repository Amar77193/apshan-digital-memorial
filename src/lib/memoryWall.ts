import type {
  ArchivedConversation,
  AudioRecording,
  DatePrecision,
  FavoriteItem,
  MemorialArchiveData,
  MemoryEntry,
  MemoryLink,
  MediaItem,
  MuseumItem,
  PersonalDocument,
  PersonProfile,
  PlaceMemory,
  SectionId,
  SharedLink,
  SocialPost,
  TableEntry,
} from '../types/memorial';
import { parseVideoSource } from '../components/VideoEmbed';
import { parseMemoryEntry } from './personalMemoryMeta';
import { sanitizeArchiveUrl, sanitizeExternalUrl } from './urlSecurity';
import type { AccessGateCollectionKey } from '../types/accessGate';

export type WallCategory =
  | 'all'
  | 'photo'
  | 'conversation'
  | 'video'
  | 'audio'
  | 'music'
  | 'social'
  | 'link'
  | 'document'
  | 'collection';

export type WallViewMode = 'gallery' | 'explore' | 'timeline';

export type WallClusterId =
  | 'photographs'
  | 'conversations'
  | 'travel'
  | 'music'
  | 'social'
  | 'documents'
  | 'friends'
  | 'undated';

export interface WallClusterMeta {
  id: WallClusterId;
  label: string;
  subtitle: string;
}

export const WALL_CLUSTERS: WallClusterMeta[] = [
  { id: 'photographs', label: 'Photographs & Videos', subtitle: 'Saved photos, albums, and clips' },
  { id: 'conversations', label: 'Conversations', subtitle: 'Real messages and chat threads' },
  { id: 'friends', label: 'Friendship Memories', subtitle: 'Voices, recollections, and people' },
  { id: 'travel', label: 'Travel & Experiences', subtitle: 'Places visited and outings shared' },
  { id: 'music', label: 'Music & Entertainment', subtitle: 'Favorite songs, films, and pastimes' },
  { id: 'social', label: 'Social Media & Links', subtitle: 'Saved posts and shared pages' },
  { id: 'documents', label: 'Personal Documents', subtitle: 'Notes, papers, and keepsakes' },
  { id: 'undated', label: 'Undated Memories', subtitle: 'Entries without an exact date' },
];

export const WALL_CATEGORY_TABS: { id: WallCategory; label: string }[] = [
  { id: 'all', label: 'All Memories' },
  { id: 'photo', label: 'Photographs' },
  { id: 'conversation', label: 'Conversations' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
  { id: 'music', label: 'Music' },
  { id: 'social', label: 'Social Media' },
  { id: 'link', label: 'Shared Links' },
  { id: 'document', label: 'Documents' },
  { id: 'collection', label: 'Personal Collections' },
];

export interface WallMemoryItem {
  /** Stable key across views and Firestore memoryLinks (e.g. `media:med_123`). */
  key: string;
  sourceId: string;
  sourceCollection:
    | 'media'
    | 'conversation'
    | 'audio'
    | 'social'
    | 'link'
    | 'favorite'
    | 'place'
    | 'document'
    | 'person'
    | 'museum'
    | 'memory'
    | 'table';
  category: Exclude<WallCategory, 'all'>;
  clusterId: WallClusterId;
  typeLabel: string;
  title: string;
  subtitle: string;
  description: string;
  thumbnailUrl: string;
  mediaUrl: string;
  externalUrl: string;
  dateRaw: string;
  dateLabel: string;
  datePrecision: DatePrecision;
  year: string;
  month: string;
  sortDateKey: string;
  platform: string;
  contributor: string;
  people: string[];
  location: string;
  sourceLabel: string;
  durationSeconds?: number;
  messageCount?: number;
  isFeatured: boolean;
  targetSection: SectionId;
  /** Original typed payload for rich type-specific detail viewers. */
  raw:
    | { kind: 'media'; data: MediaItem }
    | { kind: 'conversation'; data: ArchivedConversation }
    | { kind: 'audio'; data: AudioRecording }
    | { kind: 'social'; data: SocialPost }
    | { kind: 'link'; data: SharedLink }
    | { kind: 'favorite'; data: FavoriteItem }
    | { kind: 'place'; data: PlaceMemory }
    | { kind: 'document'; data: PersonalDocument }
    | { kind: 'person'; data: PersonProfile }
    | { kind: 'museum'; data: MuseumItem }
    | { kind: 'memory'; data: MemoryEntry }
    | { kind: 'table'; data: TableEntry };
}

export interface WallStats {
  total: number;
  photos: number;
  conversations: number;
  videos: number;
  audio: number;
  links: number;
  documents: number;
  music: number;
  social: number;
  collections: number;
  undated: number;
}

export interface WallRelation {
  target: WallMemoryItem;
  reason: string;
  source: 'manual' | 'person' | 'location' | 'date' | 'conversation';
  linkId?: string;
}

export function extractDomain(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function parseDateParts(
  raw: string,
  declaredPrecision?: DatePrecision,
): {
  year: string;
  month: string;
  sortDateKey: string;
  datePrecision: DatePrecision;
  exactDayKey: string;
} {
  const clean = (raw || '').trim();
  if (!clean) {
    return {
      year: '',
      month: '',
      sortDateKey: '',
      datePrecision: 'unknown',
      exactDayKey: '',
    };
  }
  const fullIso = clean.match(/\b((?:19|20)\d{2})-(\d{2})-(\d{2})\b/);
  if (fullIso) {
    const precision: DatePrecision = declaredPrecision || 'exact';
    return {
      year: fullIso[1],
      month: fullIso[2],
      sortDateKey: `${fullIso[1]}-${fullIso[2]}-${fullIso[3]}`,
      datePrecision: precision,
      exactDayKey: precision === 'exact' ? `${fullIso[1]}-${fullIso[2]}-${fullIso[3]}` : '',
    };
  }
  const ym = clean.match(/\b((?:19|20)\d{2})-(\d{2})\b/);
  if (ym) {
    return {
      year: ym[1],
      month: ym[2],
      sortDateKey: `${ym[1]}-${ym[2]}-00`,
      datePrecision: declaredPrecision === 'exact' ? 'approximate' : declaredPrecision || 'approximate',
      exactDayKey: '',
    };
  }
  const yr = clean.match(/\b((?:19|20)\d{2})\b/);
  if (yr) {
    return {
      year: yr[1],
      month: '',
      sortDateKey: `${yr[1]}-00-00`,
      datePrecision: declaredPrecision === 'exact' ? 'approximate' : declaredPrecision || 'approximate',
      exactDayKey: '',
    };
  }
  return {
    year: '',
    month: '',
    sortDateKey: '',
    datePrecision: 'unknown',
    exactDayKey: '',
  };
}

function getVideoThumb(url: string): string {
  const parsed = parseVideoSource(url);
  if (parsed?.type === 'iframe' && parsed.thumbnailUrl) return parsed.thumbnailUrl;
  return '';
}

function formatDateRange(start: string, end: string): string {
  if (!start) return '';
  if (end && end !== start) return `${start} – ${end}`;
  return start;
}

export function buildWallItems(data: MemorialArchiveData): WallMemoryItem[] {
  const items: WallMemoryItem[] = [];

  // 1. Photographs & Videos
  for (const m of data.mediaItems) {
    const isVideo = m.mediaType === 'video';
    const d = parseDateParts(m.originalDate, m.datePrecision);
    const thumb = isVideo ? getVideoThumb(m.mediaUrl) : m.mediaUrl;
    items.push({
      key: `media:${m.id}`,
      sourceId: m.id,
      sourceCollection: 'media',
      category: isVideo ? 'video' : 'photo',
      clusterId: !d.year ? (m.isFeatured ? 'photographs' : 'undated') : 'photographs',
      typeLabel: isVideo ? 'Video' : 'Photograph',
      title: m.title,
      subtitle: m.album || (isVideo ? 'Video archive' : 'Photo archive'),
      description: m.caption || '',
      thumbnailUrl: sanitizeArchiveUrl(thumb),
      mediaUrl: sanitizeArchiveUrl(m.mediaUrl),
      externalUrl: isVideo ? sanitizeExternalUrl(m.mediaUrl) : '',
      dateRaw: m.originalDate,
      dateLabel: m.originalDate,
      datePrecision: d.datePrecision,
      year: d.year,
      month: d.month,
      sortDateKey: d.sortDateKey,
      platform: m.source || (isVideo ? 'video' : 'photo'),
      contributor: '',
      people: m.peopleTags || [],
      location: m.locationName || '',
      sourceLabel: m.source || m.album || 'Media Library',
      isFeatured: Boolean(m.isFeatured),
      targetSection: 'media',
      raw: { kind: 'media', data: m },
    });
  }

  // 2. Archived Conversations
  for (const c of data.conversations) {
    const d = parseDateParts(c.dateStart);
    items.push({
      key: `conversation:${c.id}`,
      sourceId: c.id,
      sourceCollection: 'conversation',
      category: 'conversation',
      clusterId: d.year ? 'conversations' : 'undated',
      typeLabel: `${c.platform.charAt(0).toUpperCase()}${c.platform.slice(1)} conversation`,
      title: c.title,
      subtitle: c.participants.length > 0 ? c.participants.join(', ') : c.groupType,
      description: c.description || '',
      thumbnailUrl: '',
      mediaUrl: '',
      externalUrl: '',
      dateRaw: c.dateStart,
      dateLabel: formatDateRange(c.dateStart, c.dateEnd),
      datePrecision: d.datePrecision,
      year: d.year,
      month: d.month,
      sortDateKey: d.sortDateKey,
      platform: c.platform,
      contributor: '',
      people: c.participants || [],
      location: '',
      sourceLabel: c.sourceLabel || c.platform,
      messageCount: c.messageCount,
      isFeatured: false,
      targetSection: 'conversations',
      raw: { kind: 'conversation', data: c },
    });
  }

  // 3. Voice & Audio Recordings
  for (const a of data.audioRecordings) {
    items.push({
      key: `audio:${a.id}`,
      sourceId: a.id,
      sourceCollection: 'audio',
      category: 'audio',
      clusterId: 'friends',
      typeLabel: 'Voice recording',
      title: a.title,
      subtitle: a.isAnonymous ? 'Anonymous voice' : a.contributorName || a.category,
      description: a.description || a.transcript || '',
      thumbnailUrl: a.relatedPhotoUrl || '',
      mediaUrl: a.audioUrl || '',
      externalUrl: '',
      dateRaw: '',
      dateLabel: '',
      datePrecision: 'unknown',
      year: '',
      month: '',
      sortDateKey: '',
      platform: a.category || 'voice',
      contributor: a.isAnonymous ? 'Anonymous' : a.contributorName,
      people: a.isAnonymous ? [] : [a.contributorName].filter(Boolean),
      location: '',
      sourceLabel: 'Voice Archive',
      durationSeconds: a.durationSeconds,
      isFeatured: false,
      targetSection: 'voices',
      raw: { kind: 'audio', data: a },
    });
  }

  // 4. Music & Entertainment
  for (const f of data.favorites) {
    const kindLabel = f.kind.charAt(0).toUpperCase() + f.kind.slice(1);
    items.push({
      key: `favorite:${f.id}`,
      sourceId: f.id,
      sourceCollection: 'favorite',
      category: 'music',
      clusterId: 'music',
      typeLabel: kindLabel,
      title: f.title,
      subtitle: f.creator || kindLabel,
      description: f.associatedMemory || f.reasonAdded || '',
      thumbnailUrl: sanitizeArchiveUrl(f.relatedMediaUrl),
      mediaUrl: sanitizeArchiveUrl(f.relatedMediaUrl),
      externalUrl: sanitizeExternalUrl(f.sourceUrl),
      dateRaw: '',
      dateLabel: '',
      datePrecision: 'unknown',
      year: '',
      month: '',
      sortDateKey: '',
      platform: f.kind,
      contributor: '',
      people: [],
      location: '',
      sourceLabel: 'Music & Entertainment',
      isFeatured: false,
      targetSection: 'favorites',
      raw: { kind: 'favorite', data: f },
    });
  }

  // 5. Social Media Posts
  for (const s of data.socialPosts) {
    const d = parseDateParts(s.publicationDate, s.datePrecision);
    const platLabel = s.platform.charAt(0).toUpperCase() + s.platform.slice(1);
    const ytThumb = getVideoThumb(s.originalUrl);
    items.push({
      key: `social:${s.id}`,
      sourceId: s.id,
      sourceCollection: 'social',
      category: 'social',
      clusterId: d.year ? 'social' : 'undated',
      typeLabel: `${platLabel} post`,
      title: s.title,
      subtitle: platLabel,
      description: s.caption || s.commentsContext || '',
      thumbnailUrl: sanitizeArchiveUrl(s.mediaUrl || ytThumb),
      mediaUrl: sanitizeArchiveUrl(s.mediaUrl),
      externalUrl: sanitizeExternalUrl(s.originalUrl),
      dateRaw: s.publicationDate,
      dateLabel: s.publicationDate,
      datePrecision: d.datePrecision,
      year: d.year,
      month: d.month,
      sortDateKey: d.sortDateKey,
      platform: s.platform,
      contributor: '',
      people: [],
      location: '',
      sourceLabel: s.sourceLabel || platLabel,
      isFeatured: false,
      targetSection: 'social',
      raw: { kind: 'social', data: s },
    });
  }

  // 6. Shared Links
  for (const l of data.sharedLinks) {
    const d = parseDateParts(l.sharedDate, l.datePrecision);
    const domain = extractDomain(l.url);
    const ytThumb = getVideoThumb(l.url);
    items.push({
      key: `link:${l.id}`,
      sourceId: l.id,
      sourceCollection: 'link',
      category: 'link',
      clusterId: d.year ? 'social' : 'undated',
      typeLabel: 'Shared link',
      title: l.title || domain || l.url,
      subtitle: domain || l.platform || 'Web reference',
      description: l.description || '',
      thumbnailUrl: sanitizeArchiveUrl(l.previewUrl || ytThumb),
      mediaUrl: sanitizeArchiveUrl(l.previewUrl),
      externalUrl: sanitizeExternalUrl(l.url),
      dateRaw: l.sharedDate,
      dateLabel: l.sharedDate,
      datePrecision: d.datePrecision,
      year: d.year,
      month: d.month,
      sortDateKey: d.sortDateKey,
      platform: l.platform || domain || 'web',
      contributor: l.sharedBy || '',
      people: l.sharedBy ? [l.sharedBy] : [],
      location: '',
      sourceLabel: l.conversationRef || domain || 'Shared Links',
      isFeatured: false,
      targetSection: 'links',
      raw: { kind: 'link', data: l },
    });
  }

  // 7. Personal Documents
  for (const docItem of data.documents) {
    const d = parseDateParts(docItem.originalDate, docItem.datePrecision);
    const docLabel = docItem.collectionType.charAt(0).toUpperCase() + docItem.collectionType.slice(1);
    items.push({
      key: `document:${docItem.id}`,
      sourceId: docItem.id,
      sourceCollection: 'document',
      category: 'document',
      clusterId: docItem.collectionType === 'travel' ? 'travel' : 'documents',
      typeLabel: docLabel,
      title: docItem.title,
      subtitle: `${docLabel} record`,
      description: docItem.description || docItem.relatedNote || '',
      thumbnailUrl: docItem.mediaUrl || '',
      mediaUrl: docItem.mediaUrl || '',
      externalUrl: '',
      dateRaw: docItem.originalDate,
      dateLabel: docItem.originalDate,
      datePrecision: d.datePrecision,
      year: d.year,
      month: d.month,
      sortDateKey: d.sortDateKey,
      platform: docItem.collectionType,
      contributor: '',
      people: [],
      location: '',
      sourceLabel: 'Personal Documents',
      isFeatured: false,
      targetSection: 'documents',
      raw: { kind: 'document', data: docItem },
    });
  }

  // 8. Places & Travel Memories
  for (const p of data.places) {
    const d = parseDateParts(p.visitDate, p.datePrecision);
    items.push({
      key: `place:${p.id}`,
      sourceId: p.id,
      sourceCollection: 'place',
      category: 'collection',
      clusterId: 'travel',
      typeLabel: 'Place',
      title: p.name,
      subtitle:
        p.lat || p.lng
          ? `${p.lat.toFixed(3)}, ${p.lng.toFixed(3)}`
          : 'Meaningful place',
      description: p.description || p.memoryNotes || '',
      thumbnailUrl: sanitizeArchiveUrl(p.photoUrl),
      mediaUrl: sanitizeArchiveUrl(p.photoUrl),
      externalUrl: sanitizeExternalUrl(p.mapsUrl),
      dateRaw: p.visitDate,
      dateLabel: p.visitDate,
      datePrecision: d.datePrecision,
      year: d.year,
      month: d.month,
      sortDateKey: d.sortDateKey,
      platform: 'place',
      contributor: '',
      people: p.relatedPeople || [],
      location: p.name,
      sourceLabel: 'Places & Experiences',
      isFeatured: false,
      targetSection: 'places',
      raw: { kind: 'place', data: p },
    });
  }

  // 9. Museum Exhibits & Objects
  for (const mi of data.museumItems) {
    const d = parseDateParts(mi.dateLabel);
    const isVideo = mi.kind === 'video';
    const isPhoto = mi.kind === 'photo';
    const cat: Exclude<WallCategory, 'all'> = isVideo
      ? 'video'
      : isPhoto
        ? 'photo'
        : mi.kind === 'object'
          ? 'document'
          : 'collection';
    items.push({
      key: `museum:${mi.id}`,
      sourceId: mi.id,
      sourceCollection: 'museum',
      category: cat,
      clusterId: isPhoto || isVideo ? 'photographs' : 'documents',
      typeLabel: `Museum · ${mi.kind}`,
      title: mi.title,
      subtitle: mi.subtitle || mi.category || 'Exhibition item',
      description: mi.description || '',
      thumbnailUrl: sanitizeArchiveUrl(isVideo ? getVideoThumb(mi.mediaUrl) : mi.mediaUrl),
      mediaUrl: sanitizeArchiveUrl(mi.mediaUrl),
      externalUrl: isVideo ? sanitizeExternalUrl(mi.mediaUrl) : '',
      dateRaw: mi.dateLabel,
      dateLabel: mi.dateLabel,
      datePrecision: d.datePrecision,
      year: d.year,
      month: d.month,
      sortDateKey: d.sortDateKey,
      platform: 'museum',
      contributor: '',
      people: [],
      location: '',
      sourceLabel: 'The Museum',
      isFeatured: false,
      targetSection: 'museum',
      raw: { kind: 'museum', data: mi },
    });
  }

  // 10. People & Relationships
  for (const per of data.people) {
    items.push({
      key: `person:${per.id}`,
      sourceId: per.id,
      sourceCollection: 'person',
      category: 'collection',
      clusterId: 'friends',
      typeLabel: 'Person',
      title: per.displayName,
      subtitle: per.relationship || per.category,
      description: per.description || per.sharedMemoriesNote || '',
      thumbnailUrl: per.photoUrl || '',
      mediaUrl: per.photoUrl || '',
      externalUrl: '',
      dateRaw: '',
      dateLabel: '',
      datePrecision: 'unknown',
      year: '',
      month: '',
      sortDateKey: '',
      platform: per.category,
      contributor: '',
      people: [per.displayName],
      location: '',
      sourceLabel: 'People & Relationships',
      isFeatured: false,
      targetSection: 'people',
      raw: { kind: 'person', data: per },
    });
  }

  // 11. Shared Memories from Others
  for (const mem of data.memories) {
    const parsed = parseMemoryEntry(mem);
    const meta = parsed.meta;
    const d = parseDateParts(mem.dateLabel);
    const isVideo = mem.format === 'video';
    const isAudio = mem.format === 'audio';
    const cat: Exclude<WallCategory, 'all'> = isVideo
      ? 'video'
      : isAudio
        ? 'audio'
        : mem.format === 'photo'
          ? 'photo'
          : 'collection';
    const contributorLabel = mem.isAnonymous ? 'Anonymous' : mem.contributorName;
    const people = Array.from(
      new Set([
        ...(mem.isAnonymous ? [] : [mem.contributorName].filter(Boolean)),
        ...(meta?.relatedPeople || []),
      ]),
    );
    items.push({
      key: `memory:${mem.id}`,
      sourceId: mem.id,
      sourceCollection: 'memory',
      category: cat,
      clusterId: d.year ? 'friends' : 'undated',
      typeLabel: meta?.memoryType || 'Shared memory',
      title: mem.title,
      subtitle:
        meta?.subtitle ||
        (mem.isAnonymous ? 'Anonymous' : mem.contributorName || mem.category || 'Friend'),
      description: parsed.cleanBody,
      thumbnailUrl: sanitizeArchiveUrl(isVideo ? getVideoThumb(mem.mediaUrl) : !isAudio ? mem.mediaUrl : ''),
      mediaUrl: sanitizeArchiveUrl(mem.mediaUrl),
      externalUrl: isVideo ? sanitizeExternalUrl(mem.mediaUrl) : '',
      dateRaw: mem.dateLabel,
      dateLabel: mem.dateLabel,
      datePrecision: d.datePrecision,
      year: d.year,
      month: d.month,
      sortDateKey: d.sortDateKey,
      platform: mem.format,
      contributor: contributorLabel,
      people,
      location: meta?.location || '',
      sourceLabel: 'Memories from Others',
      isFeatured: false,
      targetSection: 'memories',
      raw: { kind: 'memory', data: mem },
    });
  }

  // 12. Table of Memories
  for (const t of data.tableEntries) {
    items.push({
      key: `table:${t.id}`,
      sourceId: t.id,
      sourceCollection: 'table',
      category: 'collection',
      clusterId: 'friends',
      typeLabel: 'Table story',
      title: t.title,
      subtitle: t.isAnonymous ? 'Anonymous' : t.contributorName || t.category,
      description: t.body || '',
      thumbnailUrl: '',
      mediaUrl: '',
      externalUrl: '',
      dateRaw: '',
      dateLabel: '',
      datePrecision: 'unknown',
      year: '',
      month: '',
      sortDateKey: '',
      platform: t.category,
      contributor: t.isAnonymous ? 'Anonymous' : t.contributorName,
      people: t.isAnonymous ? [] : [t.contributorName].filter(Boolean),
      location: '',
      sourceLabel: 'Table of Memories',
      isFeatured: false,
      targetSection: 'table',
      raw: { kind: 'table', data: t },
    });
  }

  // Sort featured first, then dated newest first, then stable title order
  return items.sort((a, b) => {
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    if (a.sortDateKey && b.sortDateKey) return b.sortDateKey.localeCompare(a.sortDateKey);
    if (a.sortDateKey) return -1;
    if (b.sortDateKey) return 1;
    return a.title.localeCompare(b.title);
  });
}

export function computeWallStats(items: WallMemoryItem[]): WallStats {
  const stats: WallStats = {
    total: items.length,
    photos: 0,
    conversations: 0,
    videos: 0,
    audio: 0,
    links: 0,
    documents: 0,
    music: 0,
    social: 0,
    collections: 0,
    undated: 0,
  };
  for (const it of items) {
    if (!it.year) stats.undated++;
    if (it.category === 'photo') stats.photos++;
    else if (it.category === 'conversation') stats.conversations++;
    else if (it.category === 'video') stats.videos++;
    else if (it.category === 'audio') stats.audio++;
    else if (it.category === 'link') stats.links++;
    else if (it.category === 'document') stats.documents++;
    else if (it.category === 'music') stats.music++;
    else if (it.category === 'social') stats.social++;
    else if (it.category === 'collection') stats.collections++;
  }
  return stats;
}

/**
 * Computes strictly verified relationships:
 * 1) Explicit admin-curated `memoryLinks` records.
 * 2) Exact matching `conversationRef` on a shared link.
 * 3) Shared exact normalized person tag / participant name.
 * 4) Exact matching location name.
 * 5) Exact verified same calendar date (YYYY-MM-DD, precision === 'exact').
 * Never invents relations from fuzzy text similarity or nearby dates.
 */
export function getRelatedMemories(
  item: WallMemoryItem,
  allItems: WallMemoryItem[],
  manualLinks: MemoryLink[] = [],
): WallRelation[] {
  const byKey = new Map(allItems.map((it) => [it.key, it]));
  const result = new Map<string, WallRelation>();

  // 1. Explicit manual links first
  for (const ml of manualLinks) {
    if (ml.sourceKey === item.key && byKey.has(ml.targetKey)) {
      const target = byKey.get(ml.targetKey)!;
      result.set(target.key, {
        target,
        reason: ml.note || 'Connected by curator',
        source: 'manual',
        linkId: ml.id,
      });
    } else if (ml.targetKey === item.key && byKey.has(ml.sourceKey)) {
      const target = byKey.get(ml.sourceKey)!;
      result.set(target.key, {
        target,
        reason: ml.note || 'Connected by curator',
        source: 'manual',
        linkId: ml.id,
      });
    }
  }

  const norm = (s: string) => s.trim().toLowerCase();
  const itemPeople = new Set(item.people.map(norm).filter((s) => s.length >= 2));
  const itemLoc = norm(item.location);
  const itemExactDate =
    item.datePrecision === 'exact' && /^\d{4}-\d{2}-\d{2}$/.test(item.sortDateKey)
      ? item.sortDateKey
      : '';
  const itemConvRef =
    item.raw.kind === 'link' ? norm(item.raw.data.conversationRef || '') : '';

  for (const other of allItems) {
    if (other.key === item.key || result.has(other.key)) continue;

    // 2. Explicit conversation reference
    if (
      itemConvRef &&
      other.sourceCollection === 'conversation' &&
      (norm(other.title) === itemConvRef || norm(other.sourceId) === itemConvRef)
    ) {
      result.set(other.key, {
        target: other,
        reason: 'Referenced conversation',
        source: 'conversation',
      });
      continue;
    }
    if (
      item.sourceCollection === 'conversation' &&
      other.raw.kind === 'link' &&
      other.raw.data.conversationRef &&
      (norm(other.raw.data.conversationRef) === norm(item.title) ||
        norm(other.raw.data.conversationRef) === norm(item.sourceId))
    ) {
      result.set(other.key, {
        target: other,
        reason: 'Shared in this conversation',
        source: 'conversation',
      });
      continue;
    }

    // 3. Exact matching location
    if (itemLoc && other.location && norm(other.location) === itemLoc) {
      result.set(other.key, {
        target: other,
        reason: `Same place: ${item.location}`,
        source: 'location',
      });
      continue;
    }

    // 4. Exact matching person tag / participant
    if (itemPeople.size > 0 && other.people.length > 0) {
      const shared = other.people.find((p) => itemPeople.has(norm(p)));
      if (shared) {
        result.set(other.key, {
          target: other,
          reason: `Includes ${shared}`,
          source: 'person',
        });
        continue;
      }
    }

    // 5. Exact verified same calendar date
    if (
      itemExactDate &&
      other.datePrecision === 'exact' &&
      other.sortDateKey === itemExactDate
    ) {
      result.set(other.key, {
        target: other,
        reason: `Same date: ${itemExactDate}`,
        source: 'date',
      });
    }
  }

  return Array.from(result.values()).slice(0, 12);
}

// -----------------------------------------------------------------------------
// Deterministic Collision-Aware Cluster Layout for Explore Canvas
// -----------------------------------------------------------------------------
export interface CanvasNode {
  item: WallMemoryItem;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasClusterBox {
  id: WallClusterId;
  label: string;
  subtitle: string;
  x: number;
  y: number;
  width: number;
  height: number;
  count: number;
}

export interface ExploreLayout {
  nodes: CanvasNode[];
  clusters: CanvasClusterBox[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
}

function getCardDimensions(item: WallMemoryItem): { width: number; height: number } {
  if (item.category === 'photo') {
    return item.isFeatured ? { width: 290, height: 270 } : { width: 230, height: 230 };
  }
  if (item.category === 'video') return { width: 260, height: 215 };
  if (item.category === 'conversation') return { width: 245, height: 165 };
  if (item.category === 'music') return { width: 205, height: 235 };
  if (item.category === 'audio') return { width: 240, height: 160 };
  if (item.category === 'social') return { width: 240, height: item.thumbnailUrl ? 235 : 160 };
  if (item.category === 'link') return { width: 235, height: item.thumbnailUrl ? 210 : 145 };
  if (item.category === 'document') return { width: 215, height: 205 };
  return { width: 230, height: 190 };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

export function computeExploreLayout(items: WallMemoryItem[]): ExploreLayout {
  const grouped = new Map<WallClusterId, WallMemoryItem[]>();
  for (const it of items) {
    const arr = grouped.get(it.clusterId) || [];
    arr.push(it);
    grouped.set(it.clusterId, arr);
  }

  const activeClusters = WALL_CLUSTERS.filter((c) => (grouped.get(c.id)?.length || 0) > 0);
  const nodes: CanvasNode[] = [];
  const clusters: CanvasClusterBox[] = [];

  if (activeClusters.length === 0) {
    return {
      nodes,
      clusters,
      bounds: { minX: 0, minY: 0, maxX: 1200, maxY: 700, width: 1200, height: 700 },
    };
  }

  // Arrange clusters in a calm balanced exhibition grid (max 3 per row)
  const clusterGapX = 150;
  const clusterGapY = 140;
  const clusterPadX = 34;
  const clusterPadTop = 76;
  const clusterPadBottom = 34;
  const cardGapX = 28;
  const cardGapY = 28;

  const builtClusters: {
    meta: WallClusterMeta;
    localNodes: CanvasNode[];
    width: number;
    height: number;
  }[] = [];

  for (const meta of activeClusters) {
    const list = grouped.get(meta.id) || [];
    const cols = Math.max(2, Math.min(5, Math.ceil(Math.sqrt(list.length * 1.15))));
    const colHeights = new Array<number>(cols).fill(clusterPadTop);
    const colWidth = list.reduce((max, it) => Math.max(max, getCardDimensions(it).width), 210);
    const localNodes: CanvasNode[] = [];

    for (const it of list) {
      const dims = getCardDimensions(it);
      // Place in the shortest column to avoid overlap and keep clusters compact
      let bestCol = 0;
      for (let c = 1; c < cols; c++) {
        if (colHeights[c] < colHeights[bestCol]) bestCol = c;
      }
      const jitterX = (hashSeed(it.key) - 0.5) * 14;
      const jitterY = (hashSeed(it.key + ':y') - 0.5) * 8;
      const x = clusterPadX + bestCol * (colWidth + cardGapX) + (colWidth - dims.width) / 2 + jitterX;
      const y = colHeights[bestCol] + Math.max(0, jitterY);
      localNodes.push({
        item: it,
        x,
        y,
        width: dims.width,
        height: dims.height,
      });
      colHeights[bestCol] = y + dims.height + cardGapY;
    }

    const totalW = clusterPadX * 2 + cols * colWidth + (cols - 1) * cardGapX;
    const totalH = Math.max(...colHeights) + clusterPadBottom;
    builtClusters.push({ meta, localNodes, width: totalW, height: totalH });
  }

  const maxRowWidth = builtClusters.length <= 2 ? 2200 : 2850;
  let cursorX = 0;
  let cursorY = 0;
  let rowHeight = 0;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const bc of builtClusters) {
    if (cursorX > 0 && cursorX + bc.width > maxRowWidth) {
      cursorX = 0;
      cursorY += rowHeight + clusterGapY;
      rowHeight = 0;
    }

    clusters.push({
      id: bc.meta.id,
      label: bc.meta.label,
      subtitle: bc.meta.subtitle,
      x: cursorX,
      y: cursorY,
      width: bc.width,
      height: bc.height,
      count: bc.localNodes.length,
    });

    for (const ln of bc.localNodes) {
      const gx = cursorX + ln.x;
      const gy = cursorY + ln.y;
      nodes.push({
        ...ln,
        x: gx,
        y: gy,
      });
      minX = Math.min(minX, gx);
      minY = Math.min(minY, gy);
      maxX = Math.max(maxX, gx + ln.width);
      maxY = Math.max(maxY, gy + ln.height);
    }

    minX = Math.min(minX, cursorX);
    minY = Math.min(minY, cursorY);
    maxX = Math.max(maxX, cursorX + bc.width);
    maxY = Math.max(maxY, cursorY + bc.height);

    cursorX += bc.width + clusterGapX;
    rowHeight = Math.max(rowHeight, bc.height);
  }

  const pad = 120;
  return {
    nodes,
    clusters,
    bounds: {
      minX: minX - pad,
      minY: minY - pad,
      maxX: maxX + pad,
      maxY: maxY + pad,
      width: maxX - minX + pad * 2,
      height: maxY - minY + pad * 2,
    },
  };
}

export function resolveWallAccessTarget(
  item: WallMemoryItem,
): { collection: AccessGateCollectionKey; recordId: string } | null {
  switch (item.raw.kind) {
    case 'media':
      return { collection: 'mediaItems', recordId: item.raw.data.id };
    case 'conversation':
      return { collection: 'conversations', recordId: item.raw.data.id };
    case 'audio':
      return { collection: 'audioRecordings', recordId: item.raw.data.id };
    case 'social':
      return { collection: 'socialPosts', recordId: item.raw.data.id };
    case 'link':
      return { collection: 'sharedLinks', recordId: item.raw.data.id };
    case 'favorite':
      return { collection: 'favorites', recordId: item.raw.data.id };
    case 'place':
      return { collection: 'places', recordId: item.raw.data.id };
    case 'person':
      return { collection: 'people', recordId: item.raw.data.id };
    case 'document':
      return { collection: 'documents', recordId: item.raw.data.id };
    case 'museum':
      return { collection: 'museumItems', recordId: item.raw.data.id };
    case 'memory':
      return { collection: 'memories', recordId: item.raw.data.id };
    case 'table':
      return { collection: 'tableEntries', recordId: item.raw.data.id };
    default:
      return null;
  }
}
