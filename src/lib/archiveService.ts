import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  createDocumentId,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeUrl,
} from './firebase';
import type { ParsedConversation } from './archiveImporters';
import type {
  ArchivedConversation,
  ArchivedMessage,
  ChatPlatform,
  DatePrecision,
  DocumentCollectionType,
  FavoriteItem,
  FavoriteKind,
  LinkAvailability,
  MediaItem,
  MemoryLink,
  ModerationStatus,
  PersonalDocument,
  PersonCategory,
  PersonProfile,
  PlaceMemory,
  PrivateArchiveRecord,
  SharedLink,
  SocialPlatform,
  SocialPost,
} from '../types/memorial';

async function fetchPublic<T>(name: string, maxDocs = 150): Promise<T[]> {
  try {
    const q = query(
      collection(db, name),
      where('status', '==', 'approved'),
      where('isPrivate', '==', false),
      limit(maxDocs),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, name);
  }
}

async function fetchAdminAll<T>(name: string, maxDocs = 200): Promise<T[]> {
  try {
    const snap = await getDocs(query(collection(db, name), limit(maxDocs)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, name);
  }
}

async function fetchPublicMemoryLinks(maxDocs = 200): Promise<MemoryLink[]> {
  try {
    const q = query(
      collection(db, 'memoryLinks'),
      where('isPublic', '==', true),
      limit(maxDocs),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as MemoryLink);
  } catch {
    // Gracefully return empty if rules are still propagating or collection is empty
    return [];
  }
}

export async function saveMemoryLink(input: {
  sourceKey: string;
  targetKey: string;
  note: string;
  isPublic?: boolean;
}): Promise<string> {
  const sourceKey = input.sourceKey.trim().slice(0, 160);
  const targetKey = input.targetKey.trim().slice(0, 160);
  if (!/^[a-z]+:[a-zA-Z0-9_-]+$/.test(sourceKey) || !/^[a-z]+:[a-zA-Z0-9_-]+$/.test(targetKey)) {
    throw new Error('Please choose two valid archive records to connect.');
  }
  if (sourceKey === targetKey) {
    throw new Error('Cannot connect a memory to itself.');
  }
  const id = createDocumentId('lnkrel');
  try {
    await setDoc(doc(db, 'memoryLinks', id), {
      sourceKey,
      targetKey,
      note: input.note.trim().slice(0, 300),
      isPublic: input.isPublic !== false,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `memoryLinks/${id}`);
  }
}

export async function deleteMemoryLink(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'memoryLinks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `memoryLinks/${id}`);
  }
}

export async function runWithConcurrency<T>(
  tasks: (() => Promise<T>)[],
  concurrency = 5,
): Promise<T[]> {
  if (tasks.length === 0) return [];
  const results = new Array<T>(tasks.length);
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= tasks.length) return;
      results[idx] = await tasks[idx]();
    }
  });
  await Promise.all(workers);
  return results;
}

export async function loadExtendedPublicArchive(
  neededCollections?: Set<string>,
) {
  const need = (col: string) => !neededCollections || neededCollections.has(col);
  const [
    conversations,
    socialPosts,
    sharedLinks,
    mediaItems,
    favorites,
    places,
    documents,
    people,
    memoryLinks,
  ] = await runWithConcurrency<unknown>(
    [
      () => (need('conversations') ? fetchPublic<ArchivedConversation>('conversations', 100) : Promise.resolve([])),
      () => (need('socialPosts') ? fetchPublic<SocialPost>('socialPosts', 100) : Promise.resolve([])),
      () => (need('sharedLinks') ? fetchPublic<SharedLink>('sharedLinks', 120) : Promise.resolve([])),
      () => (need('mediaItems') ? fetchPublic<MediaItem>('mediaItems', 180) : Promise.resolve([])),
      () => (need('favorites') ? fetchPublic<FavoriteItem>('favorites', 100) : Promise.resolve([])),
      () => (need('places') ? fetchPublic<PlaceMemory>('places', 100) : Promise.resolve([])),
      () => (need('documents') ? fetchPublic<PersonalDocument>('documents', 120) : Promise.resolve([])),
      () => (need('people') ? fetchPublic<PersonProfile>('people', 100) : Promise.resolve([])),
      () => (need('memoryLinks') ? fetchPublicMemoryLinks(200) : Promise.resolve([])),
    ],
    5,
  );

  return {
    conversations: conversations as ArchivedConversation[],
    socialPosts: socialPosts as SocialPost[],
    sharedLinks: sharedLinks as SharedLink[],
    mediaItems: mediaItems as MediaItem[],
    favorites: favorites as FavoriteItem[],
    places: places as PlaceMemory[],
    documents: documents as PersonalDocument[],
    people: people as PersonProfile[],
    memoryLinks: memoryLinks as MemoryLink[],
  };
}

export async function loadConversationMessages(convId: string): Promise<ArchivedMessage[]> {
  const path = `conversations/${convId}/messages`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ArchivedMessage)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function logPrivateArchiveRecord(input: {
  sourceType: string;
  filename: string;
  platform: string;
  byteSize: number;
  recordCount: number;
  notes: string;
}): Promise<string> {
  const id = createDocumentId('priv');
  try {
    await setDoc(doc(db, 'privateArchive', id), {
      sourceType: input.sourceType.slice(0, 80),
      filename: input.filename.slice(0, 200),
      platform: input.platform.slice(0, 80),
      byteSize: Math.max(0, Math.round(input.byteSize)),
      recordCount: Math.max(0, Math.round(input.recordCount)),
      notes: input.notes.slice(0, 2000),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `privateArchive/${id}`);
  }
}

export async function importParsedConversation(
  parsed: ParsedConversation,
  meta: {
    platform: ChatPlatform;
    groupType: ArchivedConversation['groupType'];
    sourceFilename: string;
    byteSize: number;
    description: string;
    isPrivate: boolean;
    approveImmediately: boolean;
  },
): Promise<{ convId: string; importedCount: number }> {
  const convId = createDocumentId('conv');
  const maxMessagesToStore = 200;
  const slice = parsed.messages.slice(0, maxMessagesToStore);

  try {
    await setDoc(doc(db, 'conversations', convId), {
      platform: meta.platform,
      title: parsed.title.slice(0, 160),
      groupType: meta.groupType,
      participants: parsed.participants.slice(0, 20).map((p) => p.slice(0, 120)),
      sourceLabel: meta.sourceFilename.slice(0, 160),
      dateStart: parsed.dateStart.slice(0, 60),
      dateEnd: parsed.dateEnd.slice(0, 60),
      description: meta.description.slice(0, 1200),
      messageCount: slice.length,
      status: (meta.approveImmediately ? 'approved' : 'pending') as ModerationStatus,
      isPrivate: meta.isPrivate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const batchSize = 40;
    for (let i = 0; i < slice.length; i += batchSize) {
      const batch = writeBatch(db);
      const chunk = slice.slice(i, i + batchSize);
      for (const msg of chunk) {
        const msgId = `m_${String(msg.sortOrder).padStart(5, '0')}`;
        batch.set(doc(db, `conversations/${convId}/messages`, msgId), {
          senderName: msg.senderName.slice(0, 120) || 'Unknown',
          text: msg.text.slice(0, 4000),
          timestampLabel: msg.timestampLabel.slice(0, 80),
          sortOrder: msg.sortOrder,
          attachmentUrl: sanitizeUrl(msg.attachmentUrl),
          attachmentType: msg.attachmentType,
          reactionLabel: msg.reactionLabel.slice(0, 120),
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    await logPrivateArchiveRecord({
      sourceType: 'conversation_export',
      filename: meta.sourceFilename,
      platform: meta.platform,
      byteSize: meta.byteSize,
      recordCount: parsed.messages.length,
      notes:
        parsed.messages.length > maxMessagesToStore
          ? `Stored first ${maxMessagesToStore} of ${parsed.messages.length} parsed messages in conversation ${convId}. Keep the full original file in offline backup.`
          : `Imported all ${slice.length} parsed messages into conversation ${convId}.`,
    });

    return { convId, importedCount: slice.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function updateConversationMeta(
  id: string,
  input: {
    platform: ChatPlatform;
    title: string;
    groupType: ArchivedConversation['groupType'];
    participants: string[];
    sourceLabel: string;
    dateStart: string;
    dateEnd: string;
    description: string;
    isPrivate: boolean;
    status: ModerationStatus;
  },
) {
  const safeTitle = input.title.trim().slice(0, 160);
  if (!safeTitle) {
    throw new Error('Please enter a conversation title.');
  }
  const safeParticipants = input.participants
    .map((p) => p.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 20);
  try {
    await updateDoc(doc(db, 'conversations', id), {
      platform: input.platform,
      title: safeTitle,
      groupType: input.groupType,
      participants: safeParticipants,
      sourceLabel: input.sourceLabel.trim().slice(0, 160),
      dateStart: input.dateStart.trim().slice(0, 60),
      dateEnd: input.dateEnd.trim().slice(0, 60),
      description: input.description.trim().slice(0, 1200),
      status: input.status,
      isPrivate: Boolean(input.isPrivate),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${id}`);
  }
}

export async function updateConversationMessage(
  convId: string,
  msgId: string,
  input: {
    senderName: string;
    text: string;
    timestampLabel: string;
    reactionLabel: string;
  },
) {
  const safeSender = input.senderName.trim().slice(0, 120);
  if (!safeSender) {
    throw new Error('Sender name cannot be empty.');
  }
  try {
    await updateDoc(doc(db, `conversations/${convId}/messages`, msgId), {
      senderName: safeSender,
      text: input.text.slice(0, 4000),
      timestampLabel: input.timestampLabel.trim().slice(0, 80),
      reactionLabel: input.reactionLabel.trim().slice(0, 120),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${convId}/messages/${msgId}`);
  }
}

function buildSocialPostPayload(input: {
  platform: SocialPlatform;
  title: string;
  originalUrl: string;
  publicationDate: string;
  datePrecision: DatePrecision;
  caption: string;
  mediaUrl: string;
  commentsContext: string;
  sourceLabel: string;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const safeTitle = input.title.trim().slice(0, 160);
  if (!safeTitle) {
    throw new Error('Please enter a title for this social post.');
  }
  const rawOriginal = input.originalUrl.trim();
  const safeOriginalUrl = sanitizeUrl(rawOriginal);
  if (rawOriginal && !safeOriginalUrl) {
    throw new Error('Please enter a valid https:// original URL.');
  }
  const rawMedia = input.mediaUrl.trim();
  const safeMediaUrl = sanitizeUrl(rawMedia);
  if (rawMedia && !safeMediaUrl) {
    throw new Error('Please enter a valid https:// media URL or upload a file.');
  }
  return {
    platform: input.platform,
    title: safeTitle,
    originalUrl: safeOriginalUrl,
    publicationDate: input.publicationDate.trim().slice(0, 60),
    datePrecision: input.datePrecision,
    caption: input.caption.trim().slice(0, 3000),
    mediaUrl: safeMediaUrl,
    commentsContext: input.commentsContext.trim().slice(0, 2000),
    sourceLabel: input.sourceLabel.trim().slice(0, 160),
    status: input.status,
    isPrivate: Boolean(input.isPrivate),
  };
}

export async function saveSocialPost(input: {
  platform: SocialPlatform;
  title: string;
  originalUrl: string;
  publicationDate: string;
  datePrecision: DatePrecision;
  caption: string;
  mediaUrl: string;
  commentsContext: string;
  sourceLabel: string;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const payload = buildSocialPostPayload(input);
  const id = createDocumentId('soc');
  try {
    await setDoc(doc(db, 'socialPosts', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `socialPosts/${id}`);
  }
}

export async function updateSocialPost(
  id: string,
  input: {
    platform: SocialPlatform;
    title: string;
    originalUrl: string;
    publicationDate: string;
    datePrecision: DatePrecision;
    caption: string;
    mediaUrl: string;
    commentsContext: string;
    sourceLabel: string;
    isPrivate: boolean;
    status: ModerationStatus;
  },
) {
  const payload = buildSocialPostPayload(input);
  try {
    await updateDoc(doc(db, 'socialPosts', id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `socialPosts/${id}`);
  }
}

function buildSharedLinkPayload(input: {
  url: string;
  platform: string;
  title: string;
  previewUrl: string;
  sharedDate: string;
  datePrecision: DatePrecision;
  sharedBy: string;
  conversationRef: string;
  description: string;
  availability: LinkAvailability;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const safeUrl = sanitizeUrl(input.url);
  if (!safeUrl || !safeUrl.startsWith('https://')) {
    throw new Error('Please enter a valid https:// URL.');
  }
  const safeTitle = input.title.trim().slice(0, 180);
  if (!safeTitle) {
    throw new Error('Please enter a title for this shared link.');
  }
  const rawPreview = input.previewUrl.trim();
  const safePreviewUrl = sanitizeUrl(rawPreview);
  if (rawPreview && !safePreviewUrl) {
    throw new Error('Please enter a valid https:// preview URL.');
  }
  return {
    url: safeUrl,
    platform: input.platform.trim().slice(0, 80),
    title: safeTitle,
    previewUrl: safePreviewUrl,
    sharedDate: input.sharedDate.trim().slice(0, 60),
    datePrecision: input.datePrecision,
    sharedBy: input.sharedBy.trim().slice(0, 100),
    conversationRef: input.conversationRef.trim().slice(0, 160),
    description: input.description.trim().slice(0, 1600),
    availability: input.availability,
    status: input.status,
    isPrivate: Boolean(input.isPrivate),
  };
}

export async function saveSharedLink(input: {
  url: string;
  platform: string;
  title: string;
  previewUrl: string;
  sharedDate: string;
  datePrecision: DatePrecision;
  sharedBy: string;
  conversationRef: string;
  description: string;
  availability: LinkAvailability;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const payload = buildSharedLinkPayload(input);
  const id = createDocumentId('lnk');
  try {
    await setDoc(doc(db, 'sharedLinks', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sharedLinks/${id}`);
  }
}

export async function updateSharedLink(
  id: string,
  input: {
    url: string;
    platform: string;
    title: string;
    previewUrl: string;
    sharedDate: string;
    datePrecision: DatePrecision;
    sharedBy: string;
    conversationRef: string;
    description: string;
    availability: LinkAvailability;
    isPrivate: boolean;
    status: ModerationStatus;
  },
) {
  const payload = buildSharedLinkPayload(input);
  try {
    await updateDoc(doc(db, 'sharedLinks', id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sharedLinks/${id}`);
  }
}

function buildMediaItemPayload(input: {
  mediaType: 'photo' | 'video';
  album: string;
  source: string;
  title: string;
  caption: string;
  originalDate: string;
  datePrecision: DatePrecision;
  locationName: string;
  peopleTags: string[];
  mediaUrl: string;
  isFeatured: boolean;
  isSharedFromChat: boolean;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const safeTitle = input.title.trim().slice(0, 160);
  if (!safeTitle) {
    throw new Error('Please enter a title for this photograph or video.');
  }
  const rawUrl = input.mediaUrl.trim();
  const safeMediaUrl = sanitizeUrl(rawUrl);
  if (rawUrl && !safeMediaUrl) {
    throw new Error(
      'Please enter a valid https:// link (such as YouTube, Vimeo, or Google Drive) or upload a photo from your device.',
    );
  }
  const safeMediaType: 'photo' | 'video' = input.mediaType === 'video' ? 'video' : 'photo';
  const safePrecision: DatePrecision =
    input.datePrecision === 'exact' ||
    input.datePrecision === 'approximate' ||
    input.datePrecision === 'unknown'
      ? input.datePrecision
      : 'exact';
  const safeStatus: ModerationStatus =
    input.status === 'pending' || input.status === 'approved' || input.status === 'rejected'
      ? input.status
      : 'approved';

  return {
    mediaType: safeMediaType,
    album: (input.album.trim() || 'Everyday moments').slice(0, 80),
    source: input.source.trim().slice(0, 120),
    title: safeTitle,
    caption: input.caption.trim().slice(0, 2000),
    originalDate: input.originalDate.trim().slice(0, 60),
    datePrecision: safePrecision,
    locationName: input.locationName.trim().slice(0, 160),
    peopleTags: input.peopleTags
      .map((t) => t.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 12),
    mediaUrl: safeMediaUrl,
    isFeatured: Boolean(input.isFeatured),
    isSharedFromChat: Boolean(input.isSharedFromChat),
    status: safeStatus,
    isPrivate: Boolean(input.isPrivate),
  };
}

export async function saveMediaItem(input: {
  mediaType: 'photo' | 'video';
  album: string;
  source: string;
  title: string;
  caption: string;
  originalDate: string;
  datePrecision: DatePrecision;
  locationName: string;
  peopleTags: string[];
  mediaUrl: string;
  isFeatured: boolean;
  isSharedFromChat: boolean;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const payload = buildMediaItemPayload(input);
  const id = createDocumentId('med');
  try {
    await setDoc(doc(db, 'mediaItems', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `mediaItems/${id}`);
  }
}

export async function updateMediaItem(
  id: string,
  input: {
    mediaType: 'photo' | 'video';
    album: string;
    source: string;
    title: string;
    caption: string;
    originalDate: string;
    datePrecision: DatePrecision;
    locationName: string;
    peopleTags: string[];
    mediaUrl: string;
    isFeatured: boolean;
    isSharedFromChat: boolean;
    isPrivate: boolean;
    status: ModerationStatus;
  },
) {
  const payload = buildMediaItemPayload(input);
  try {
    await updateDoc(doc(db, 'mediaItems', id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mediaItems/${id}`);
  }
}

const VALID_FAVORITE_KINDS: FavoriteKind[] = [
  'song',
  'playlist',
  'artist',
  'movie',
  'show',
  'game',
  'sport',
  'other',
];

function buildFavoritePayload(input: {
  kind: FavoriteKind;
  title: string;
  creator: string;
  sourceUrl: string;
  associatedMemory: string;
  reasonAdded: string;
  relatedMediaUrl: string;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const safeTitle = input.title.trim().slice(0, 160);
  if (!safeTitle) {
    throw new Error('Please enter a title for this entry.');
  }
  const rawSourceUrl = input.sourceUrl.trim();
  const safeSourceUrl = sanitizeUrl(rawSourceUrl);
  if (rawSourceUrl && !safeSourceUrl) {
    throw new Error('Please enter a valid https:// external URL.');
  }
  const rawMediaUrl = input.relatedMediaUrl.trim();
  const safeRelatedMediaUrl = sanitizeUrl(rawMediaUrl);
  if (rawMediaUrl && !safeRelatedMediaUrl) {
    throw new Error(
      'Please enter a valid https:// image link or upload a cover photo from your device.',
    );
  }
  const safeKind: FavoriteKind = VALID_FAVORITE_KINDS.includes(input.kind) ? input.kind : 'song';
  const safeStatus: ModerationStatus =
    input.status === 'pending' || input.status === 'approved' || input.status === 'rejected'
      ? input.status
      : 'approved';

  return {
    kind: safeKind,
    title: safeTitle,
    creator: input.creator.trim().slice(0, 140),
    sourceUrl: safeSourceUrl,
    associatedMemory: input.associatedMemory.trim().slice(0, 1600),
    reasonAdded: input.reasonAdded.trim().slice(0, 600),
    relatedMediaUrl: safeRelatedMediaUrl,
    status: safeStatus,
    isPrivate: Boolean(input.isPrivate),
  };
}

export async function saveFavoriteItem(input: {
  kind: FavoriteKind;
  title: string;
  creator: string;
  sourceUrl: string;
  associatedMemory: string;
  reasonAdded: string;
  relatedMediaUrl: string;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const payload = buildFavoritePayload(input);
  const id = createDocumentId('fav');
  try {
    await setDoc(doc(db, 'favorites', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `favorites/${id}`);
  }
}

export async function updateFavoriteItem(
  id: string,
  input: {
    kind: FavoriteKind;
    title: string;
    creator: string;
    sourceUrl: string;
    associatedMemory: string;
    reasonAdded: string;
    relatedMediaUrl: string;
    isPrivate: boolean;
    status: ModerationStatus;
  },
) {
  const payload = buildFavoritePayload(input);
  try {
    await updateDoc(doc(db, 'favorites', id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `favorites/${id}`);
  }
}

export async function batchAddFavoriteItems(
  items: { kind: FavoriteKind; title: string; creator: string; relatedMediaUrl?: string }[],
  existing: FavoriteItem[],
): Promise<number> {
  const existingKeys = new Set(
    existing.map((item) => `${item.kind}::${item.title.trim().toLowerCase()}`),
  );
  const toAdd = items.filter((item) => {
    const key = `${item.kind}::${item.title.trim().toLowerCase()}`;
    if (existingKeys.has(key)) return false;
    existingKeys.add(key);
    return true;
  });

  if (toAdd.length === 0) return 0;

  const chunkSize = 35;
  for (let i = 0; i < toAdd.length; i += chunkSize) {
    const chunk = toAdd.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const id = createDocumentId('fav');
      const rawThumb = (item.relatedMediaUrl || '').trim();
      const jpgThumb = /^https:\/\/[^\s]+\.jpg$/i.test(rawThumb) ? rawThumb : '';
      const payload = buildFavoritePayload({
        kind: item.kind,
        title: item.title,
        creator: item.creator,
        sourceUrl: '',
        associatedMemory: '',
        reasonAdded: 'Starter suggestion — keep, edit, or remove',
        relatedMediaUrl: jpgThumb,
        isPrivate: true,
        status: 'pending',
      });
      batch.set(doc(db, 'favorites', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'favorites');
    }
  }
  return toAdd.length;
}

export async function batchFillFavoriteThumbnails(
  existing: FavoriteItem[],
  resolveThumb: (item: FavoriteItem) => string,
): Promise<number> {
  const updates = existing
    .filter((item) => !item.relatedMediaUrl?.trim())
    .map((item) => {
      const candidate = resolveThumb(item).trim();
      if (!/^https:\/\/[^\s]+\.jpg$/i.test(candidate)) return null;
      return { id: item.id, url: sanitizeUrl(candidate) };
    })
    .filter((u): u is { id: string; url: string } => Boolean(u && u.url));

  if (updates.length === 0) return 0;

  const chunkSize = 35;
  for (let i = 0; i < updates.length; i += chunkSize) {
    const chunk = updates.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const entry of chunk) {
      batch.update(doc(db, 'favorites', entry.id), {
        relatedMediaUrl: entry.url,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'favorites');
    }
  }
  return updates.length;
}

export async function batchDeleteFavorites(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const chunkSize = 35;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.delete(doc(db, 'favorites', id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'favorites');
    }
  }
  return ids.length;
}

function buildPlaceMemoryPayload(input: {
  name: string;
  lat: number;
  lng: number;
  visitDate: string;
  datePrecision: DatePrecision;
  description: string;
  memoryNotes: string;
  photoUrl: string;
  mapsUrl: string;
  relatedPeople: string[];
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const safeName = input.name.trim().slice(0, 160);
  if (!safeName) {
    throw new Error('Please enter a place name.');
  }
  const rawPhoto = input.photoUrl.trim();
  const safePhotoUrl = sanitizeUrl(rawPhoto);
  if (rawPhoto && !safePhotoUrl) {
    throw new Error('Please enter a valid https:// photo URL or upload a photo.');
  }
  const rawMaps = input.mapsUrl.trim();
  const safeMapsUrl = sanitizeUrl(rawMaps);
  if (rawMaps && !safeMapsUrl) {
    throw new Error('Please enter a valid https:// Maps URL.');
  }
  return {
    name: safeName,
    lat: Math.max(-90, Math.min(90, Number(input.lat) || 0)),
    lng: Math.max(-180, Math.min(180, Number(input.lng) || 0)),
    visitDate: input.visitDate.trim().slice(0, 60),
    datePrecision: input.datePrecision,
    description: input.description.trim().slice(0, 1600),
    memoryNotes: input.memoryNotes.trim().slice(0, 1600),
    photoUrl: safePhotoUrl,
    mapsUrl: safeMapsUrl,
    relatedPeople: input.relatedPeople
      .map((p) => p.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 12),
    status: input.status,
    isPrivate: Boolean(input.isPrivate),
  };
}

export async function savePlaceMemory(input: {
  name: string;
  lat: number;
  lng: number;
  visitDate: string;
  datePrecision: DatePrecision;
  description: string;
  memoryNotes: string;
  photoUrl: string;
  mapsUrl: string;
  relatedPeople: string[];
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const payload = buildPlaceMemoryPayload(input);
  const id = createDocumentId('plc');
  try {
    await setDoc(doc(db, 'places', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `places/${id}`);
  }
}

export async function updatePlaceMemory(
  id: string,
  input: {
    name: string;
    lat: number;
    lng: number;
    visitDate: string;
    datePrecision: DatePrecision;
    description: string;
    memoryNotes: string;
    photoUrl: string;
    mapsUrl: string;
    relatedPeople: string[];
    isPrivate: boolean;
    status: ModerationStatus;
  },
) {
  const payload = buildPlaceMemoryPayload(input);
  try {
    await updateDoc(doc(db, 'places', id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `places/${id}`);
  }
}

function buildPersonalDocumentPayload(input: {
  collectionType: DocumentCollectionType;
  title: string;
  description: string;
  originalDate: string;
  datePrecision: DatePrecision;
  mediaUrl: string;
  relatedNote: string;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const safeTitle = input.title.trim().slice(0, 160);
  if (!safeTitle) {
    throw new Error('Please enter a document title.');
  }
  const rawMedia = input.mediaUrl.trim();
  const safeMediaUrl = sanitizeUrl(rawMedia);
  if (rawMedia && !safeMediaUrl) {
    throw new Error('Please enter a valid https:// scan URL or upload a photo.');
  }
  return {
    collectionType: input.collectionType,
    title: safeTitle,
    description: input.description.trim().slice(0, 2400),
    originalDate: input.originalDate.trim().slice(0, 60),
    datePrecision: input.datePrecision,
    mediaUrl: safeMediaUrl,
    relatedNote: input.relatedNote.trim().slice(0, 1200),
    status: input.status,
    isPrivate: Boolean(input.isPrivate),
  };
}

export async function savePersonalDocument(input: {
  collectionType: DocumentCollectionType;
  title: string;
  description: string;
  originalDate: string;
  datePrecision: DatePrecision;
  mediaUrl: string;
  relatedNote: string;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const payload = buildPersonalDocumentPayload(input);
  const id = createDocumentId('doc');
  try {
    await setDoc(doc(db, 'documents', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `documents/${id}`);
  }
}

export async function updatePersonalDocument(
  id: string,
  input: {
    collectionType: DocumentCollectionType;
    title: string;
    description: string;
    originalDate: string;
    datePrecision: DatePrecision;
    mediaUrl: string;
    relatedNote: string;
    isPrivate: boolean;
    status: ModerationStatus;
  },
) {
  const payload = buildPersonalDocumentPayload(input);
  try {
    await updateDoc(doc(db, 'documents', id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `documents/${id}`);
  }
}

function buildPersonProfilePayload(input: {
  displayName: string;
  relationship: string;
  category: PersonCategory;
  description: string;
  photoUrl: string;
  sharedMemoriesNote: string;
  consentRecorded: boolean;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const safeName = input.displayName.trim().slice(0, 120);
  if (!safeName) {
    throw new Error('Please enter a display name.');
  }
  const rawPhoto = input.photoUrl.trim();
  const safePhotoUrl = sanitizeUrl(rawPhoto);
  if (rawPhoto && !safePhotoUrl) {
    throw new Error('Please enter a valid https:// portrait URL or upload a photo.');
  }
  return {
    displayName: safeName,
    relationship: input.relationship.trim().slice(0, 120),
    category: input.category,
    description: input.description.trim().slice(0, 1600),
    photoUrl: safePhotoUrl,
    sharedMemoriesNote: input.sharedMemoriesNote.trim().slice(0, 1600),
    consentRecorded: Boolean(input.consentRecorded),
    status: input.status,
    isPrivate: Boolean(input.isPrivate),
  };
}

export async function savePersonProfile(input: {
  displayName: string;
  relationship: string;
  category: PersonCategory;
  description: string;
  photoUrl: string;
  sharedMemoriesNote: string;
  consentRecorded: boolean;
  isPrivate: boolean;
  status: ModerationStatus;
}) {
  const payload = buildPersonProfilePayload(input);
  const id = createDocumentId('per');
  try {
    await setDoc(doc(db, 'people', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `people/${id}`);
  }
}

export async function updatePersonProfile(
  id: string,
  input: {
    displayName: string;
    relationship: string;
    category: PersonCategory;
    description: string;
    photoUrl: string;
    sharedMemoriesNote: string;
    consentRecorded: boolean;
    isPrivate: boolean;
    status: ModerationStatus;
  },
) {
  const payload = buildPersonProfilePayload(input);
  try {
    await updateDoc(doc(db, 'people', id), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `people/${id}`);
  }
}

export async function updateArchiveVisibility(
  col:
    | 'conversations'
    | 'socialPosts'
    | 'sharedLinks'
    | 'mediaItems'
    | 'favorites'
    | 'places'
    | 'documents'
    | 'people',
  id: string,
  updates: { status?: ModerationStatus; isPrivate?: boolean },
) {
  try {
    await updateDoc(doc(db, col, id), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${col}/${id}`);
  }
}

export async function deleteArchiveItem(col: string, id: string) {
  try {
    await deleteDoc(doc(db, col, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${col}/${id}`);
  }
}

export interface ExtendedAdminData {
  conversations: ArchivedConversation[];
  socialPosts: SocialPost[];
  sharedLinks: SharedLink[];
  mediaItems: MediaItem[];
  favorites: FavoriteItem[];
  places: PlaceMemory[];
  documents: PersonalDocument[];
  people: PersonProfile[];
  privateArchive: PrivateArchiveRecord[];
}

const EXT_ADMIN_CACHE_TTL_MS = 20_000;
let cachedExtendedAdmin: { data: ExtendedAdminData; ts: number } | null = null;
let inFlightExtendedAdmin: Promise<ExtendedAdminData> | null = null;

export function invalidateExtendedAdminCache(): void {
  cachedExtendedAdmin = null;
}

export async function loadExtendedAdminData(
  options: { forceRefresh?: boolean } = {},
): Promise<ExtendedAdminData> {
  const now = Date.now();
  if (!options.forceRefresh && cachedExtendedAdmin && now - cachedExtendedAdmin.ts < EXT_ADMIN_CACHE_TTL_MS) {
    return cachedExtendedAdmin.data;
  }
  if (!options.forceRefresh && inFlightExtendedAdmin) {
    return inFlightExtendedAdmin;
  }

  const task = (async () => {
    try {
      const [
        conversations,
        socialPosts,
        sharedLinks,
        mediaItems,
        favorites,
        places,
        documents,
        people,
        privateArchive,
      ] = await runWithConcurrency<unknown>(
        [
          () => fetchAdminAll<ArchivedConversation>('conversations', 150),
          () => fetchAdminAll<SocialPost>('socialPosts', 150),
          () => fetchAdminAll<SharedLink>('sharedLinks', 150),
          () => fetchAdminAll<MediaItem>('mediaItems', 200),
          () => fetchAdminAll<FavoriteItem>('favorites', 150),
          () => fetchAdminAll<PlaceMemory>('places', 150),
          () => fetchAdminAll<PersonalDocument>('documents', 150),
          () => fetchAdminAll<PersonProfile>('people', 150),
          () => fetchAdminAll<PrivateArchiveRecord>('privateArchive', 150),
        ],
        5,
      );

      const result: ExtendedAdminData = {
        conversations: conversations as ArchivedConversation[],
        socialPosts: socialPosts as SocialPost[],
        sharedLinks: sharedLinks as SharedLink[],
        mediaItems: mediaItems as MediaItem[],
        favorites: favorites as FavoriteItem[],
        places: places as PlaceMemory[],
        documents: documents as PersonalDocument[],
        people: people as PersonProfile[],
        privateArchive: privateArchive as PrivateArchiveRecord[],
      };
      cachedExtendedAdmin = { data: result, ts: Date.now() };
      return result;
    } finally {
      inFlightExtendedAdmin = null;
    }
  })();

  inFlightExtendedAdmin = task;
  return task;
}

export function downloadJsonBackup(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
