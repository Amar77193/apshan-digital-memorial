export type AccessGateScope = 'item' | 'group';

export type AccessGateAppearance = 'public_plus_close' | 'close_preview_only';

export type AccessGateSensitivity = 'strict' | 'balanced' | 'generous';

export type AccessGateCollectionKey =
  | 'memories'
  | 'mediaItems'
  | 'documents'
  | 'audioRecordings'
  | 'museumItems'
  | 'conversations'
  | 'places'
  | 'people'
  | 'favorites'
  | 'socialPosts'
  | 'sharedLinks'
  | 'quiltTiles'
  | 'gardenPlants'
  | 'gardenEvents'
  | 'legacyInitiatives'
  | 'tableEntries'
  | 'reflections'
  | 'lifeEvents';

export const TIMELINE_EARLY_LIFE_RECORD_ID = 'timeline-early-life';

export interface CloseFriendGatePublic {
  id: string;
  label: string;
  scope: AccessGateScope;
  groupKey: string;
  question: string;
  hint: string;
  noticeTitle: string;
  noticeBody: string;
  cooldownSeconds: number;
  maxAttempts: number;
  allowAiCheck: boolean;
  active: boolean;
  updatedAt: string;
}

export interface CloseFriendGateSecretBundle {
  primaryAnswer: string;
  acceptedVariants: string[];
  keywords: string[];
  sensitivity: AccessGateSensitivity;
  aiContextNote?: string;
}

export interface CloseFriendAttachment {
  id: string;
  type: 'photo' | 'video' | 'audio' | 'document' | 'link';
  title: string;
  url: string;
  caption?: string;
  date?: string;
}

export interface CloseFriendDecryptedPayload {
  extendedStory: string;
  personalNotes: string;
  dateLabel?: string;
  locationLabel?: string;
  attachments: CloseFriendAttachment[];
  batchId?: string;
  batchLabel?: string;
}

export interface CloseFriendPayloadPublic {
  id: string;
  collection: AccessGateCollectionKey;
  recordId: string;
  gateId: string;
  appearance: AccessGateAppearance;
  teaserSummary: string;
  protectedCount: number;
  active: boolean;
  updatedAt: string;
}

export interface AccessGatePublicMetaResponse {
  ok: boolean;
  configured: boolean;
  gates: CloseFriendGatePublic[];
  payloads: CloseFriendPayloadPublic[];
}

export interface AccessGateVerifyResponse {
  ok: boolean;
  unlocked: boolean;
  gateId: string;
  groupKey?: string;
  scope?: AccessGateScope;
  matchMethod?: 'exact' | 'variant' | 'keyword' | 'fuzzy' | 'ai_match' | 'ai_close';
  reason: string;
  token?: string;
  expiresAt?: number;
  cooldownActive?: boolean;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
}

export interface AccessGatePayloadResponse {
  ok: boolean;
  payloadId: string;
  collection: AccessGateCollectionKey;
  recordId: string;
  gateId: string;
  content: CloseFriendDecryptedPayload;
}

export interface AccessGateTestMatchResponse {
  ok: boolean;
  matched: boolean;
  matchMethod: 'exact' | 'variant' | 'keyword' | 'fuzzy' | 'ai_match' | 'ai_close' | 'none';
  score: number;
  reason: string;
  usedAi: boolean;
}

export const ACCESS_GATE_COLLECTIONS: { key: AccessGateCollectionKey; label: string }[] = [
  { key: 'memories', label: 'Memories' },
  { key: 'mediaItems', label: 'Photos & Videos' },
  { key: 'documents', label: 'Documents & Files' },
  { key: 'audioRecordings', label: 'Voice & Audio' },
  { key: 'museumItems', label: 'Museum Objects' },
  { key: 'conversations', label: 'Conversations' },
  { key: 'places', label: 'Places' },
  { key: 'people', label: 'People & Family' },
  { key: 'favorites', label: 'Favorites' },
  { key: 'socialPosts', label: 'Social Posts' },
  { key: 'sharedLinks', label: 'Shared Links' },
  { key: 'quiltTiles', label: 'Memory Quilt' },
  { key: 'gardenPlants', label: 'Garden Plants' },
  { key: 'gardenEvents', label: 'Garden Events' },
  { key: 'legacyInitiatives', label: 'Legacy Initiatives' },
  { key: 'tableEntries', label: 'Table Entries' },
  { key: 'reflections', label: 'Reflections' },
  { key: 'lifeEvents', label: 'Life Timeline' },
];

export function makeAccessPayloadKey(collection: AccessGateCollectionKey, recordId: string): string {
  return `${collection}:${recordId}`;
}

export function makeAccessPayloadDocId(collection: AccessGateCollectionKey, recordId: string): string {
  const safeCol = collection.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeRec = recordId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
  return `${safeCol}__${safeRec}`.slice(0, 128);
}

export function buildTeaserSummary(content: CloseFriendDecryptedPayload): {
  summary: string;
  protectedCount: number;
} {
  const counts: Record<CloseFriendAttachment['type'], number> = {
    photo: 0,
    video: 0,
    audio: 0,
    document: 0,
    link: 0,
  };
  for (const att of content.attachments || []) {
    counts[att.type] = (counts[att.type] || 0) + 1;
  }
  const parts: string[] = [];
  if (content.extendedStory.trim()) parts.push('extended note');
  if (content.personalNotes.trim()) parts.push('personal context');
  if (counts.photo > 0) parts.push(`${counts.photo} photo${counts.photo === 1 ? '' : 's'}`);
  if (counts.video > 0) parts.push(`${counts.video} video${counts.video === 1 ? '' : 's'}`);
  if (counts.audio > 0) parts.push(`${counts.audio} audio clip${counts.audio === 1 ? '' : 's'}`);
  if (counts.document > 0) parts.push(`${counts.document} document${counts.document === 1 ? '' : 's'}`);
  if (counts.link > 0) parts.push(`${counts.link} link${counts.link === 1 ? '' : 's'}`);

  const protectedCount =
    (content.extendedStory.trim() ? 1 : 0) +
    (content.personalNotes.trim() ? 1 : 0) +
    (content.attachments?.length || 0);

  return {
    summary: parts.length > 0 ? parts.join(' · ') : 'Protected details',
    protectedCount,
  };
}
