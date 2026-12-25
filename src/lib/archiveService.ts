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

export async function loadExtendedPublicArchive() {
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
  ] = await Promise.all([
    fetchPublic<ArchivedConversation>('conversations', 100),
    fetchPublic<SocialPost>('socialPosts', 100),
    fetchPublic<SharedLink>('sharedLinks', 120),
    fetchPublic<MediaItem>('mediaItems', 180),
    fetchPublic<FavoriteItem>('favorites', 100),
    fetchPublic<PlaceMemory>('places', 100),
    fetchPublic<PersonalDocument>('documents', 120),
    fetchPublic<PersonProfile>('people', 100),
    fetchPublicMemoryLinks(200),
  ]);

  return {
    conversations,
    socialPosts,
    sharedLinks,
    mediaItems,
    favorites,
    places,
    documents,
    people,
    memoryLinks,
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
  const id = createDocumentId('soc');
  try {
    await setDoc(doc(db, 'socialPosts', id), {
      platform: input.platform,
      title: input.title.trim().slice(0, 160),
      originalUrl: sanitizeUrl(input.originalUrl),
      publicationDate: input.publicationDate.trim().slice(0, 60),
      datePrecision: input.datePrecision,
      caption: input.caption.trim().slice(0, 3000),
      mediaUrl: sanitizeUrl(input.mediaUrl),
      commentsContext: input.commentsContext.trim().slice(0, 2000),
      sourceLabel: input.sourceLabel.trim().slice(0, 160),
      status: input.status,
      isPrivate: input.isPrivate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `socialPosts/${id}`);
  }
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
  const safeUrl = sanitizeUrl(input.url);
  if (!safeUrl || !safeUrl.startsWith('https://')) {
    throw new Error('Please enter a valid https:// URL.');
  }
  const id = createDocumentId('lnk');
  try {
    await setDoc(doc(db, 'sharedLinks', id), {
      url: safeUrl,
      platform: input.platform.trim().slice(0, 80),
      title: input.title.trim().slice(0, 180),
      previewUrl: sanitizeUrl(input.previewUrl),
      sharedDate: input.sharedDate.trim().slice(0, 60),
      datePrecision: input.datePrecision,
      sharedBy: input.sharedBy.trim().slice(0, 100),
      conversationRef: input.conversationRef.trim().slice(0, 160),
      description: input.description.trim().slice(0, 1600),
      availability: input.availability,
      status: input.status,
      isPrivate: input.isPrivate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `sharedLinks/${id}`);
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
  const id = createDocumentId('plc');
  try {
    await setDoc(doc(db, 'places', id), {
      name: input.name.trim().slice(0, 160),
      lat: Math.max(-90, Math.min(90, Number(input.lat) || 0)),
      lng: Math.max(-180, Math.min(180, Number(input.lng) || 0)),
      visitDate: input.visitDate.trim().slice(0, 60),
      datePrecision: input.datePrecision,
      description: input.description.trim().slice(0, 1600),
      memoryNotes: input.memoryNotes.trim().slice(0, 1600),
      photoUrl: sanitizeUrl(input.photoUrl),
      mapsUrl: sanitizeUrl(input.mapsUrl),
      relatedPeople: input.relatedPeople.map((p) => p.trim().slice(0, 120)).filter(Boolean).slice(0, 12),
      status: input.status,
      isPrivate: input.isPrivate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `places/${id}`);
  }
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
  const id = createDocumentId('doc');
  try {
    await setDoc(doc(db, 'documents', id), {
      collectionType: input.collectionType,
      title: input.title.trim().slice(0, 160),
      description: input.description.trim().slice(0, 2400),
      originalDate: input.originalDate.trim().slice(0, 60),
      datePrecision: input.datePrecision,
      mediaUrl: sanitizeUrl(input.mediaUrl),
      relatedNote: input.relatedNote.trim().slice(0, 1200),
      status: input.status,
      isPrivate: input.isPrivate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `documents/${id}`);
  }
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
  const id = createDocumentId('per');
  try {
    await setDoc(doc(db, 'people', id), {
      displayName: input.displayName.trim().slice(0, 120),
      relationship: input.relationship.trim().slice(0, 120),
      category: input.category,
      description: input.description.trim().slice(0, 1600),
      photoUrl: sanitizeUrl(input.photoUrl),
      sharedMemoriesNote: input.sharedMemoriesNote.trim().slice(0, 1600),
      consentRecorded: input.consentRecorded,
      status: input.status,
      isPrivate: input.isPrivate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `people/${id}`);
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

export async function loadExtendedAdminData(): Promise<ExtendedAdminData> {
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
  ] = await Promise.all([
    fetchAdminAll<ArchivedConversation>('conversations', 150),
    fetchAdminAll<SocialPost>('socialPosts', 150),
    fetchAdminAll<SharedLink>('sharedLinks', 150),
    fetchAdminAll<MediaItem>('mediaItems', 200),
    fetchAdminAll<FavoriteItem>('favorites', 150),
    fetchAdminAll<PlaceMemory>('places', 150),
    fetchAdminAll<PersonalDocument>('documents', 150),
    fetchAdminAll<PersonProfile>('people', 150),
    fetchAdminAll<PrivateArchiveRecord>('privateArchive', 150),
  ]);

  return {
    conversations,
    socialPosts,
    sharedLinks,
    mediaItems,
    favorites,
    places,
    documents,
    people,
    privateArchive,
  };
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
