import {
  collection,
  deleteDoc,
  doc,
  enableNetwork,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  DEFAULT_CONTINUING_TIME_CONFIG,
  normalizeContinuingTimeConfig,
} from './continuingTime';
import {
  DEFAULT_MUSEUM_ROOMS,
  DEFAULT_REFLECTIONS,
  DEFAULT_SITE_CONFIG,
} from './defaults';
import { loadExtendedPublicArchive, runWithConcurrency } from './archiveService';
import { COLLECTION_TO_PAGE_KEY, isFeatureVisible } from './contentVisibility';
import type { PublicContentVisibilityConfig, RecordCollectionKey } from '../types/visibility';
import { uploadImageToFirestore } from './freeMediaStore';
import {
  fetchContributionConfig,
  fetchPublicAudioAssets,
  fetchPublicPageMusicSettings,
  fetchPublicYoutubeTracks,
} from './musicService';
import { encodeLegacyGardenMeta, parseGardenPlant } from './gardenCatalog';
import {
  auth,
  createDocumentId,
  db,
  handleFirestoreError,
  isOfflineFirestoreError,
  OperationType,
  sanitizeUrl,
  storage,
} from './firebase';
import {
  CANDLE_MESSAGE_MAX_LEN,
  CANDLE_NAME_MAX_LEN,
  CANDLE_TERRACE_AREA_MAIN,
  CANDLE_TERRACE_WING_EAST,
  CANDLE_TERRACE_WING_WEST,
  CANDLE_TITLE_MAX_LEN,
  DEFAULT_CANDLE_VARIETIES,
  getCandleHolderById,
  normalizeCandleVarieties,
  resolveCandleVariety,
} from './candleCatalog';
import { parkGroundHeightAt } from './parkLayout';
import type {
  AdminUser,
  AudioCategory,
  AudioRecording,
  CandleHolderLock,
  CandleVarietyConfig,
  ConsentRecord,
  ContinuingTimeConfig,
  GardenEvent,
  GardenPlant,
  GardenSpecies,
  LegacyInitiative,
  MemorialArchiveData,
  MemorialCandle,
  MemoryEntry,
  MemoryFormat,
  MemoryPromptKey,
  ModerationStatus,
  MuseumItem,
  MuseumItemKind,
  MuseumRoom,
  QuiltIllustrationKey,
  QuiltTextureTheme,
  QuiltTile,
  QuiltTileType,
  ReflectionPassage,
  SiteConfig,
  TableCategory,
  TableEntry,
  VolunteerSubmission,
  VolunteerSubmissionType,
} from '../types/memorial';

// Allowed media MIME types and max byte limits
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;

export function validateMediaFile(
  file: File,
  kind: 'image' | 'audio' | 'video',
): { valid: boolean; error?: string } {
  if (kind === 'image') {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      return { valid: false, error: 'Please select a JPEG, PNG, WebP, or GIF image.' };
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return { valid: false, error: 'Images must be 8 MB or smaller.' };
    }
  } else if (kind === 'audio') {
    if (!file.type.startsWith('audio/')) {
      return { valid: false, error: 'Please select or record a valid audio file.' };
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return { valid: false, error: 'Audio recordings must be 20 MB or smaller.' };
    }
  } else {
    if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)) {
      return { valid: false, error: 'Please select an MP4, WebM, or MOV video file.' };
    }
    if (file.size > MAX_VIDEO_BYTES) {
      return { valid: false, error: 'Videos must be 40 MB or smaller.' };
    }
  }
  return { valid: true };
}

let storageUnavailableThisSession = false;

export async function uploadMediaFile(
  file: File | Blob,
  folder: string,
  filenameHint: string,
  kind: 'image' | 'audio' | 'video',
): Promise<string> {
  if (file instanceof File) {
    const check = validateMediaFile(file, kind);
    if (!check.valid) throw new Error(check.error);
  }

  // If Firebase Storage is on the Spark plan (unavailable), handle immediately without retrying 404.
  if (storageUnavailableThisSession) {
    if (kind === 'image' && file instanceof File) {
      if (!auth.currentUser?.emailVerified) {
        throw new Error(
          'Sign in as an administrator to upload photos from your device on the free plan, or paste an https:// image link instead.',
        );
      }
      return await uploadImageToFirestore(file);
    }
    throw new Error(
      `STORAGE_NOT_ENABLED: Uploading ${kind} files directly requires Firebase Blaze Storage. Paste a YouTube, Vimeo, Google Drive, or direct https:// link instead—it will play right inside the archive.`,
    );
  }

  const safeName = filenameHint.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `memorial/${folder}/${Date.now()}_${safeName}`);
  try {
    const snapshot = await uploadBytes(storageRef, file, {
      contentType: file.type || (kind === 'audio' ? 'audio/webm' : 'application/octet-stream'),
    });
    return await getDownloadURL(snapshot.ref);
  } catch (error) {
    const errObj = error as { code?: string; message?: string; customData?: { serverResponse?: string } };
    const code = errObj?.code || '';
    const serverResp = errObj?.customData?.serverResponse || '';
    const rawMsg = error instanceof Error ? error.message : String(error);
    const detail = [code, serverResp ? serverResp.slice(0, 180) : ''].filter(Boolean).join(' · ');

    const isMissingBucket =
      code === 'storage/unknown' ||
      code === 'storage/bucket-not-found' ||
      serverResp.includes('404') ||
      serverResp.toLowerCase().includes('not found');

    if (isMissingBucket) {
      storageUnavailableThisSession = true;
      if (kind === 'image' && file instanceof File) {
        if (!auth.currentUser?.emailVerified) {
          throw new Error(
            'Sign in as an administrator to upload photos directly on the free plan (or paste an https:// link instead).',
          );
        }
        return await uploadImageToFirestore(file);
      }
      throw new Error(
        `STORAGE_NOT_ENABLED: Uploading ${kind} files directly requires Firebase Blaze Storage (${detail || rawMsg}). Paste a YouTube, Vimeo, Google Drive, or direct https:// link instead—it will play right inside the archive.`,
      );
    }
    if (code === 'storage/unauthorized' || code === 'storage/unauthenticated') {
      throw new Error(
        `STORAGE_UNAUTHORIZED: Firebase Storage blocked this upload (${detail || rawMsg}). Sign in as a verified administrator and confirm your Storage security rules allow verified writes to /memorial/{folder}/{fileName}, or paste an https:// link instead.`,
      );
    }
    if (code === 'storage/retry-limit-exceeded') {
      throw new Error(
        `Upload timed out (${detail || rawMsg}). Check your connection or Storage CORS settings and try again, or paste an https:// link instead.`,
      );
    }
    throw new Error(
      `Media upload could not complete (${detail || rawMsg}). Check Firebase Storage setup and rules, or paste a direct https:// media link instead.`,
    );
  }
}

export function formatContributor(name: string, isAnonymous: boolean): string {
  if (isAnonymous) return 'Anonymous contributor';
  return name.trim() || 'A friend';
}

export function formatTimestamp(value: unknown): string {
  if (!value) return 'Just now';
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  if (typeof value === 'string') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }
    return value;
  }
  return 'Archived';
}

async function fetchPublicQuery<T>(
  collectionName: string,
  constraints: ReturnType<typeof where>[],
  maxDocs: number,
): Promise<T[]> {
  try {
    const q = query(collection(db, collectionName), ...constraints, limit(maxDocs));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

const ARCHIVE_CACHE_TTL_MS = 20_000;
let cachedSiteConfig: { data: SiteConfig; ts: number } | null = null;
let inFlightSiteConfig: Promise<SiteConfig> | null = null;

const publicArchiveCache = new Map<string, { data: MemorialArchiveData; ts: number }>();
const inFlightPublicArchive = new Map<string, Promise<MemorialArchiveData>>();

const adminWorkspaceCache: { data: AdminWorkspaceData | null; ts: number } = { data: null, ts: 0 };
let inFlightAdminWorkspace: Promise<AdminWorkspaceData> | null = null;
let cachedContinuingTimeConfig: { data: ContinuingTimeConfig; ts: number } | null = null;
let inFlightContinuingTimeConfig: Promise<ContinuingTimeConfig> | null = null;

export function invalidatePublicArchiveCache(): void {
  cachedSiteConfig = null;
  cachedContinuingTimeConfig = null;
  publicArchiveCache.clear();
}

export function invalidateAdminWorkspaceCache(): void {
  cachedSiteConfig = null;
  cachedContinuingTimeConfig = null;
  adminWorkspaceCache.data = null;
  adminWorkspaceCache.ts = 0;
}

export async function fetchContinuingTimeConfig(
  options: { forceRefresh?: boolean } = {},
): Promise<ContinuingTimeConfig> {
  const now = Date.now();
  if (
    !options.forceRefresh &&
    cachedContinuingTimeConfig &&
    now - cachedContinuingTimeConfig.ts < ARCHIVE_CACHE_TTL_MS
  ) {
    return cachedContinuingTimeConfig.data;
  }
  if (!options.forceRefresh && inFlightContinuingTimeConfig) {
    return inFlightContinuingTimeConfig;
  }

  const task = (async (): Promise<ContinuingTimeConfig> => {
    try {
      const snap = await getDoc(doc(db, 'continuingTimeConfig', 'main'));
      const cfg = snap.exists()
        ? normalizeContinuingTimeConfig(snap.data() as Partial<ContinuingTimeConfig>)
        : { ...DEFAULT_CONTINUING_TIME_CONFIG };
      cachedContinuingTimeConfig = { data: cfg, ts: Date.now() };
      return cfg;
    } catch {
      // Fall back to confirmed default date_only config if doc does not exist or network is unreachable
      return { ...DEFAULT_CONTINUING_TIME_CONFIG };
    } finally {
      inFlightContinuingTimeConfig = null;
    }
  })();

  inFlightContinuingTimeConfig = task;
  return task;
}

export async function fetchPublicSiteConfig(
  options: { forceRefresh?: boolean } = {},
): Promise<SiteConfig> {
  const now = Date.now();
  if (!options.forceRefresh && cachedSiteConfig && now - cachedSiteConfig.ts < ARCHIVE_CACHE_TTL_MS) {
    return cachedSiteConfig.data;
  }
  if (!options.forceRefresh && inFlightSiteConfig) {
    return inFlightSiteConfig;
  }

  const task = (async () => {
    let config: SiteConfig = DEFAULT_SITE_CONFIG;
    try {
      const configSnap = await getDoc(doc(db, 'siteConfig', 'main'));
      if (configSnap.exists()) {
        config = { ...DEFAULT_SITE_CONFIG, ...(configSnap.data() as Partial<SiteConfig>) };
      }
      cachedSiteConfig = { data: config, ts: Date.now() };
      return config;
    } catch (error) {
      if (isOfflineFirestoreError(error)) {
        try {
          await enableNetwork(db);
          const retrySnap = await getDoc(doc(db, 'siteConfig', 'main'));
          if (retrySnap.exists()) {
            config = { ...DEFAULT_SITE_CONFIG, ...(retrySnap.data() as Partial<SiteConfig>) };
          }
          cachedSiteConfig = { data: config, ts: Date.now() };
          return config;
        } catch (retryError) {
          handleFirestoreError(retryError, OperationType.GET, 'siteConfig/main');
        }
      } else {
        handleFirestoreError(error, OperationType.GET, 'siteConfig/main');
      }
    } finally {
      inFlightSiteConfig = null;
    }
  })();

  inFlightSiteConfig = task;
  return task;
}

function isOwningPageFetchable(
  pageKey: string,
  config: PublicContentVisibilityConfig,
): boolean {
  if (config.siteMode === 'original') return true;
  const menuItem = config.menuItems.find((m) => m.id === pageKey);
  if (
    menuItem &&
    (menuItem.mode === 'hidden' ||
      menuItem.mode === 'preview_only' ||
      menuItem.mode === 'under_development')
  ) {
    return false;
  }
  const rule = config.pages[pageKey];
  if (!rule) return false;
  if (
    rule.status === 'hidden' ||
    rule.status === 'archived' ||
    rule.status === 'draft' ||
    rule.status === 'under_development' ||
    rule.status === 'missing_materials' ||
    rule.status === 'ready_for_review'
  ) {
    return false;
  }
  if (config.siteMode === 'development_private') {
    return Boolean(rule.allowInPrivate);
  }
  if (config.siteMode === 'public_demo') {
    return Boolean(rule.includeInDemo && (rule.status === 'demo_preview' || rule.status === 'published'));
  }
  return rule.status === 'published' || rule.status === 'demo_preview';
}

function computeNeededCollections(
  visibilityConfig?: PublicContentVisibilityConfig,
  isAdmin = false,
): Set<string> | null {
  if (isAdmin || !visibilityConfig || visibilityConfig.siteMode === 'original') {
    return null; // null => load all collections
  }

  const needed = new Set<string>();
  const allCols = Object.keys(COLLECTION_TO_PAGE_KEY) as RecordCollectionKey[];
  for (const col of allCols) {
    const pageKey = COLLECTION_TO_PAGE_KEY[col];
    const hasExplicitDemoIds =
      visibilityConfig.siteMode === 'public_demo' &&
      Array.isArray(visibilityConfig.demoAllowedIds[col]) &&
      visibilityConfig.demoAllowedIds[col]!.length > 0;
    const rule = visibilityConfig.pages[pageKey];
    const notBlocked =
      rule &&
      rule.status !== 'hidden' &&
      rule.status !== 'archived' &&
      rule.status !== 'draft' &&
      rule.status !== 'under_development' &&
      rule.status !== 'missing_materials' &&
      rule.status !== 'ready_for_review';
    if (isOwningPageFetchable(pageKey, visibilityConfig) || (hasExplicitDemoIds && notBlocked)) {
      needed.add(col);
    }
  }

  if (isOwningPageFetchable('garden', visibilityConfig) || needed.has('memorialCandles')) {
    needed.add('gardenExtras');
  }
  if (isOwningPageFetchable('contribute', visibilityConfig) || isOwningPageFetchable('home', visibilityConfig)) {
    needed.add('contributionConfig');
  }
  if (isFeatureVisible('music_system', visibilityConfig, { isAdmin })) {
    needed.add('music');
  }
  if (needed.size > 0) {
    needed.add('memoryLinks');
  }

  return needed;
}

export async function loadPublicArchive(
  options: {
    visibilityConfig?: PublicContentVisibilityConfig;
    isAdmin?: boolean;
    forceRefresh?: boolean;
  } = {},
): Promise<MemorialArchiveData> {
  const needed = computeNeededCollections(options.visibilityConfig, Boolean(options.isAdmin));
  const cacheKey = needed === null ? '__all__' : Array.from(needed).sort().join(',') || '__none__';

  const now = Date.now();
  if (!options.forceRefresh) {
    const fullCached = publicArchiveCache.get('__all__');
    if (fullCached && now - fullCached.ts < ARCHIVE_CACHE_TTL_MS) {
      return fullCached.data;
    }
    const cached = publicArchiveCache.get(cacheKey);
    if (cached && now - cached.ts < ARCHIVE_CACHE_TTL_MS) {
      return cached.data;
    }
    const existingFlight = inFlightPublicArchive.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }
  }

  const task = (async (): Promise<MemorialArchiveData> => {
    try {
      const config = await fetchPublicSiteConfig({ forceRefresh: options.forceRefresh });
      const need = (key: string) => needed === null || needed.has(key);

      const tasks: (() => Promise<unknown>)[] = [
        () => (need('museumRooms') ? fetchPublicQuery<MuseumRoom>('museumRooms', [where('isPublic', '==', true)], 50) : Promise.resolve([])),
        () => (need('museumItems') ? fetchPublicQuery<MuseumItem>('museumItems', [where('isPublic', '==', true)], 200) : Promise.resolve([])),
        () =>
          need('audioRecordings')
            ? fetchPublicQuery<AudioRecording>(
                'audioRecordings',
                [where('status', '==', 'approved'), where('isPrivate', '==', false)],
                100,
              )
            : Promise.resolve([]),
        () =>
          need('memories')
            ? fetchPublicQuery<MemoryEntry>(
                'memories',
                [where('status', '==', 'approved'), where('isPrivate', '==', false)],
                150,
              )
            : Promise.resolve([]),
        () =>
          need('quiltTiles')
            ? fetchPublicQuery<QuiltTile>(
                'quiltTiles',
                [where('status', '==', 'approved'), where('isPrivate', '==', false)],
                144,
              )
            : Promise.resolve([]),
        () =>
          need('gardenPlants')
            ? fetchPublicQuery<GardenPlant>(
                'gardenPlants',
                [where('status', '==', 'approved'), where('isPrivate', '==', false)],
                120,
              )
            : Promise.resolve([]),
        () =>
          need('gardenEvents')
            ? fetchPublicQuery<GardenEvent>('gardenEvents', [where('isPublic', '==', true)], 40)
            : Promise.resolve([]),
        () =>
          need('legacyInitiatives')
            ? fetchPublicQuery<LegacyInitiative>('legacyInitiatives', [where('isPublic', '==', true)], 40)
            : Promise.resolve([]),
        () =>
          need('tableEntries')
            ? fetchPublicQuery<TableEntry>(
                'tableEntries',
                [where('status', '==', 'approved'), where('isPrivate', '==', false)],
                120,
              )
            : Promise.resolve([]),
        () =>
          need('reflections')
            ? fetchPublicQuery<ReflectionPassage>('reflections', [where('isPublic', '==', true)], 40)
            : Promise.resolve([]),
        () =>
          need('memorialCandles')
            ? fetchPublicQuery<MemorialCandle>(
                'memorialCandles',
                [where('status', '==', 'approved'), where('isPrivate', '==', false)],
                64,
              ).catch(() => [] as MemorialCandle[])
            : Promise.resolve([] as MemorialCandle[]),
        () =>
          need('gardenExtras') || need('memorialCandles')
            ? fetchCandleHolderLocks().catch(() => [] as CandleHolderLock[])
            : Promise.resolve([] as CandleHolderLock[]),
        () =>
          need('gardenExtras') || need('memorialCandles')
            ? fetchCandleVarieties().catch(() => DEFAULT_CANDLE_VARIETIES)
            : Promise.resolve(DEFAULT_CANDLE_VARIETIES),
        () =>
          need('contributionConfig')
            ? fetchContributionConfig().catch(() => null)
            : Promise.resolve(null),
        () =>
          need('music')
            ? fetchPublicAudioAssets().catch(() => [])
            : Promise.resolve([]),
        () =>
          need('music')
            ? fetchPublicPageMusicSettings().catch(() => [])
            : Promise.resolve([]),
        () =>
          need('music')
            ? fetchPublicYoutubeTracks().catch(() => [])
            : Promise.resolve([]),
      ];

      const [coreResults, extended] = await Promise.all([
        runWithConcurrency(tasks, 5),
        loadExtendedPublicArchive(needed ?? undefined),
      ]);

      const [
        roomsRaw,
        museumItemsRaw,
        audioRecordings,
        memories,
        quiltTiles,
        gardenPlants,
        gardenEvents,
        legacyInitiatives,
        tableEntries,
        reflectionsRaw,
        memorialCandles,
        candleHolderLocks,
        candleVarieties,
        contributionConfig,
        audioAssets,
        pageMusicSettings,
        youtubeMusicTracks,
      ] = coreResults as [
        MuseumRoom[],
        MuseumItem[],
        AudioRecording[],
        MemoryEntry[],
        QuiltTile[],
        GardenPlant[],
        GardenEvent[],
        LegacyInitiative[],
        TableEntry[],
        ReflectionPassage[],
        MemorialCandle[],
        CandleHolderLock[],
        CandleVarietyConfig[],
        Awaited<ReturnType<typeof fetchContributionConfig>>,
        Awaited<ReturnType<typeof fetchPublicAudioAssets>>,
        Awaited<ReturnType<typeof fetchPublicPageMusicSettings>>,
        Awaited<ReturnType<typeof fetchPublicYoutubeTracks>>,
      ];

      const rooms = (roomsRaw.length > 0 ? roomsRaw : DEFAULT_MUSEUM_ROOMS).sort(
        (a, b) => a.orderIndex - b.orderIndex,
      );
      const museumItems = museumItemsRaw.sort((a, b) => a.orderIndex - b.orderIndex);
      const reflections = (reflectionsRaw.length > 0 ? reflectionsRaw : DEFAULT_REFLECTIONS).sort(
        (a, b) => a.orderIndex - b.orderIndex,
      );

      const archive: MemorialArchiveData = {
        config,
        rooms,
        museumItems,
        audioRecordings,
        memories,
        quiltTiles,
        gardenPlants: gardenPlants.map(parseGardenPlant),
        gardenEvents,
        legacyInitiatives,
        tableEntries,
        reflections,
        memorialCandles,
        candleHolderLocks,
        candleVarieties,
        curatorDriveEmail: contributionConfig?.curatorDriveEmail || '',
        contributionConfig: contributionConfig || undefined,
        audioAssets,
        pageMusicSettings,
        youtubeMusicTracks,
        ...extended,
      };
      publicArchiveCache.set(cacheKey, { data: archive, ts: Date.now() });
      return archive;
    } finally {
      inFlightPublicArchive.delete(cacheKey);
    }
  })();

  inFlightPublicArchive.set(cacheKey, task);
  return task;
}

export async function fetchCandleHolderLocks(): Promise<CandleHolderLock[]> {
  try {
    const q = query(
      collection(db, 'candleHolderLocks'),
      where('areaId', 'in', [
        CANDLE_TERRACE_AREA_MAIN,
        CANDLE_TERRACE_WING_WEST,
        CANDLE_TERRACE_WING_EAST,
      ]),
      limit(64),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as CandleHolderLock), holderId: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'candleHolderLocks');
  }
}

export async function fetchCandleVarieties(): Promise<CandleVarietyConfig[]> {
  try {
    const snap = await getDoc(doc(db, 'candleConfig', 'main'));
    if (snap.exists()) {
      const data = snap.data() as { varietiesJson?: string; varieties?: CandleVarietyConfig[] };
      if (typeof data.varietiesJson === 'string') {
        const parsed = JSON.parse(data.varietiesJson) as CandleVarietyConfig[];
        return normalizeCandleVarieties(parsed);
      }
      return normalizeCandleVarieties(data.varieties);
    }
    return DEFAULT_CANDLE_VARIETIES;
  } catch {
    return DEFAULT_CANDLE_VARIETIES;
  }
}

// -----------------------------------------------------------------------------
// Public Visitor Submissions (Always created as 'pending' + consent audit log)
// -----------------------------------------------------------------------------
async function writeConsentRecord(
  submissionType: string,
  submissionRefId: string,
  contributorLabel: string,
  isPrivate: boolean,
  consentStatement: string,
): Promise<void> {
  const recordId = createDocumentId('consent');
  try {
    await setDoc(doc(db, 'consentRecords', recordId), {
      submissionType: submissionType.slice(0, 60),
      submissionRefId: submissionRefId.slice(0, 128),
      contributorLabel: contributorLabel.slice(0, 120),
      consentStatement: consentStatement.slice(0, 400),
      isPrivate,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `consentRecords/${recordId}`);
  }
}

export async function submitMemoryEntry(input: {
  promptKey: MemoryPromptKey;
  format: MemoryFormat;
  title: string;
  body: string;
  contributorName: string;
  isAnonymous: boolean;
  category: string;
  mediaUrl: string;
  dateLabel: string;
  isPrivate: boolean;
  consentGiven: boolean;
}): Promise<string> {
  if (!input.consentGiven) throw new Error('Explicit consent is required before submitting.');
  const id = createDocumentId('mem');
  const payload = {
    promptKey: input.promptKey,
    format: input.format,
    title: input.title.trim().slice(0, 160),
    body: input.body.trim().slice(0, 4000),
    contributorName: input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100),
    isAnonymous: input.isAnonymous,
    category: (input.category.trim() || 'Shared memory').slice(0, 60),
    mediaUrl: sanitizeUrl(input.mediaUrl),
    dateLabel: input.dateLabel.trim().slice(0, 60),
    status: 'pending' as ModerationStatus,
    isPrivate: input.isPrivate,
    consentGiven: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'memories', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `memories/${id}`);
  }
  await writeConsentRecord(
    'memory',
    id,
    formatContributor(input.contributorName, input.isAnonymous),
    input.isPrivate,
    'Contributor consented to archival storage and moderation review for this memory.',
  );
  return id;
}

export async function submitAudioRecording(input: {
  title: string;
  contributorName: string;
  isAnonymous: boolean;
  category: AudioCategory;
  description: string;
  durationSeconds: number;
  audioUrl: string;
  relatedPhotoUrl: string;
  transcript: string;
  isPrivate: boolean;
  consentGiven: boolean;
}): Promise<string> {
  if (!input.consentGiven) throw new Error('Explicit consent is required before submitting a voice recording.');
  const id = createDocumentId('aud');
  const payload = {
    title: input.title.trim().slice(0, 160),
    contributorName: input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100),
    isAnonymous: input.isAnonymous,
    category: input.category,
    description: input.description.trim().slice(0, 1200),
    durationSeconds: Math.max(0, Math.min(7200, Math.round(input.durationSeconds))),
    audioUrl: sanitizeUrl(input.audioUrl),
    relatedPhotoUrl: sanitizeUrl(input.relatedPhotoUrl),
    transcript: input.transcript.trim().slice(0, 4000),
    status: 'pending' as ModerationStatus,
    isPrivate: input.isPrivate,
    consentGiven: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'audioRecordings', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audioRecordings/${id}`);
  }
  await writeConsentRecord(
    'audio_recording',
    id,
    formatContributor(input.contributorName, input.isAnonymous),
    input.isPrivate,
    'Contributor explicitly consented to recording, archival storage, and moderation before display.',
  );
  return id;
}

export async function submitQuiltTile(input: {
  slotIndex: number;
  tileType: QuiltTileType;
  title: string;
  memoryText: string;
  meaningfulWord: string;
  contributorName: string;
  isAnonymous: boolean;
  mediaUrl: string;
  textureTheme: QuiltTextureTheme;
  illustrationKey: QuiltIllustrationKey;
  isPrivate: boolean;
  consentGiven: boolean;
}): Promise<string> {
  if (!input.consentGiven) throw new Error('Explicit consent is required before submitting a quilt tile.');
  const id = createDocumentId('tile');
  const payload = {
    slotIndex: Math.max(0, Math.min(143, Math.floor(input.slotIndex))),
    tileType: input.tileType,
    title: input.title.trim().slice(0, 100),
    memoryText: input.memoryText.trim().slice(0, 800),
    meaningfulWord: input.meaningfulWord.trim().slice(0, 40),
    contributorName: input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100),
    isAnonymous: input.isAnonymous,
    mediaUrl: sanitizeUrl(input.mediaUrl),
    textureTheme: input.textureTheme,
    illustrationKey: input.illustrationKey,
    status: 'pending' as ModerationStatus,
    isPrivate: input.isPrivate,
    consentGiven: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'quiltTiles', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `quiltTiles/${id}`);
  }
  await writeConsentRecord(
    'quilt_tile',
    id,
    formatContributor(input.contributorName, input.isAnonymous),
    input.isPrivate,
    'Contributor consented to placing this patch in the collaborative quilt after moderation.',
  );
  return id;
}

export async function submitGardenPlant(input: {
  species: GardenSpecies;
  variety?: string;
  colorHex?: string;
  bedId?: string;
  posX: number;
  posY: number;
  worldX?: number;
  worldZ?: number;
  dedication: string;
  memoryText: string;
  contributorName: string;
  isAnonymous: boolean;
  photoUrl: string;
  plantingDate: string;
  isPrivate: boolean;
  consentGiven: boolean;
}): Promise<string> {
  if (!input.consentGiven) throw new Error('Explicit consent is required before planting a flower.');
  const id = createDocumentId('plant');
  const trimmedDedication = input.dedication.trim().slice(0, 180) || 'In quiet remembrance';
  const trimmedMemory = input.memoryText.trim().slice(0, 1600);
  const safePosX = Math.max(4, Math.min(96, Math.round(input.posX)));
  const safePosY = Math.max(12, Math.min(92, Math.round(input.posY)));
  const safeContributor = input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100);
  const safePhotoUrl = sanitizeUrl(input.photoUrl);
  const safeDate = (input.plantingDate.trim() || new Date().toISOString().slice(0, 10)).slice(0, 40);

  const fullPayload: Record<string, unknown> = {
    species: input.species,
    posX: safePosX,
    posY: safePosY,
    dedication: trimmedDedication,
    memoryText: trimmedMemory,
    contributorName: safeContributor,
    isAnonymous: input.isAnonymous,
    photoUrl: safePhotoUrl,
    plantingDate: safeDate,
    status: 'pending' as ModerationStatus,
    isPrivate: input.isPrivate,
    consentGiven: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.variety) {
    fullPayload.variety = input.variety.trim().slice(0, 60);
  }
  if (input.colorHex && /^#[0-9a-fA-F]{6}$/.test(input.colorHex.trim())) {
    fullPayload.colorHex = input.colorHex.trim();
  }
  if (input.bedId) {
    fullPayload.bedId = input.bedId.trim().slice(0, 64);
  }
  if (typeof input.worldX === 'number' && Number.isFinite(input.worldX)) {
    fullPayload.worldX = Math.max(-90, Math.min(90, Math.round(input.worldX * 100) / 100));
  }
  if (typeof input.worldZ === 'number' && Number.isFinite(input.worldZ)) {
    fullPayload.worldZ = Math.max(-90, Math.min(90, Math.round(input.worldZ * 100) / 100));
  }

  try {
    await setDoc(doc(db, 'gardenPlants', id), fullPayload);
  } catch (primaryError) {
    const code = (primaryError as { code?: string })?.code || '';
    const msg = primaryError instanceof Error ? primaryError.message : String(primaryError);
    const isPermissionMismatch =
      code === 'permission-denied' || /Missing or insufficient permissions/i.test(msg);

    if (!isPermissionMismatch) {
      handleFirestoreError(primaryError, OperationType.CREATE, `gardenPlants/${id}`);
    }

    // Fallback for environments still running the legacy `isValidGardenPlant` Firestore rule
    // (restricted to the 14 base fields and original 6 species names).
    const legacySpecies: GardenSpecies = ['olive', 'cypress', 'oak', 'fern', 'wildflower', 'sage'].includes(
      input.species,
    )
      ? input.species
      : 'wildflower';

    const legacyPayload = {
      species: legacySpecies,
      posX: safePosX,
      posY: safePosY,
      dedication: trimmedDedication,
      memoryText: encodeLegacyGardenMeta(trimmedMemory, {
        species: input.species,
        variety: input.variety,
        colorHex: input.colorHex,
        bedId: input.bedId,
        worldX: input.worldX,
        worldZ: input.worldZ,
      }),
      contributorName: safeContributor,
      isAnonymous: input.isAnonymous,
      photoUrl: safePhotoUrl,
      plantingDate: safeDate,
      status: 'pending' as ModerationStatus,
      isPrivate: input.isPrivate,
      consentGiven: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'gardenPlants', id), legacyPayload);
    } catch (fallbackError) {
      handleFirestoreError(fallbackError, OperationType.CREATE, `gardenPlants/${id}`);
    }
  }
  await writeConsentRecord(
    'garden_plant',
    id,
    formatContributor(input.contributorName, input.isAnonymous),
    input.isPrivate,
    'Contributor consented to placing this digital flower in the memorial garden pending review.',
  );
  return id;
}

export async function submitMemorialCandle(input: {
  candleType: string;
  colorHex?: string;
  holderId: string;
  title?: string;
  message?: string;
  contributorName?: string;
  isAnonymous: boolean;
  isPrivate: boolean;
  consentGiven: boolean;
}): Promise<{ id: string; candle: MemorialCandle }> {
  if (!input.consentGiven) {
    throw new Error('Explicit consent is required before lighting a candle.');
  }
  const holder = getCandleHolderById(input.holderId);
  if (!holder) {
    throw new Error('The selected candle holder could not be found.');
  }

  const id = createDocumentId('candle');
  const safeCandleType = (input.candleType.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'ivory_white').slice(0, 60);
  const rawHex = typeof input.colorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.colorHex)
    ? input.colorHex
    : resolveCandleVariety(safeCandleType).waxHex;
  const safeColorHex = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex : '#F2EFE6';
  const safeTitle = (input.title || '').trim().slice(0, CANDLE_TITLE_MAX_LEN);
  const safeMessage = (input.message || '').trim().slice(0, CANDLE_MESSAGE_MAX_LEN);
  const safeContributor = input.isAnonymous ? '' : (input.contributorName || '').trim().slice(0, CANDLE_NAME_MAX_LEN);
  const worldY = Math.round((parkGroundHeightAt(holder.worldX, holder.worldZ) + holder.surfaceOffsetY) * 1000) / 1000;
  const isoNow = new Date().toISOString();

  const candlePayload = {
    candleType: safeCandleType,
    colorHex: safeColorHex,
    holderId: holder.id,
    areaId: holder.areaId,
    worldX: holder.worldX,
    worldY,
    worldZ: holder.worldZ,
    rotation: holder.rotation,
    dedicationTitle: safeTitle,
    memoryMessage: safeMessage,
    contributorName: safeContributor,
    isAnonymous: Boolean(input.isAnonymous),
    status: 'pending' as ModerationStatus,
    isPrivate: Boolean(input.isPrivate),
    consentGiven: true,
    createdAt: serverTimestamp(),
    litAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const lockPayload = {
    holderId: holder.id,
    candleRefId: id,
    areaId: holder.areaId,
    createdAt: serverTimestamp(),
  };

  const candleRef = doc(db, 'memorialCandles', id);
  const lockRef = doc(db, 'candleHolderLocks', holder.id);

  try {
    await runTransaction(db, async (tx) => {
      const existingLock = await tx.get(lockRef);
      if (existingLock.exists()) {
        const err = new Error('This candle holder was just lit by another visitor. Please choose an open holder.');
        (err as { code?: string }).code = 'holder-taken';
        throw err;
      }
      tx.set(lockRef, lockPayload);
      tx.set(candleRef, candlePayload);
    });
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    if (code === 'holder-taken') throw error;
    handleFirestoreError(error, OperationType.CREATE, `memorialCandles/${id}`);
  }

  // Non-blocking consent audit log (must not undo an already committed candle transaction)
  writeConsentRecord(
    'memorial_candle',
    id,
    formatContributor(safeContributor, Boolean(input.isAnonymous)),
    Boolean(input.isPrivate),
    'Contributor consented to placing this remembrance candle in the garden pending review.',
  ).catch(() => {});

  const localCandle: MemorialCandle = {
    id,
    candleType: safeCandleType,
    colorHex: safeColorHex,
    holderId: holder.id,
    areaId: holder.areaId,
    worldX: holder.worldX,
    worldY,
    worldZ: holder.worldZ,
    rotation: holder.rotation,
    dedicationTitle: safeTitle,
    memoryMessage: safeMessage,
    contributorName: safeContributor,
    isAnonymous: Boolean(input.isAnonymous),
    status: 'pending',
    isPrivate: Boolean(input.isPrivate),
    consentGiven: true,
    createdAt: isoNow,
    litAt: isoNow,
    isLocalPending: true,
  };

  return { id, candle: localCandle };
}

export async function submitTableEntry(input: {
  category: TableCategory;
  title: string;
  body: string;
  contributorName: string;
  isAnonymous: boolean;
  isPrivate: boolean;
  consentGiven: boolean;
}): Promise<string> {
  if (!input.consentGiven) throw new Error('Explicit consent is required before submitting a story.');
  const id = createDocumentId('tbl');
  const payload = {
    category: input.category,
    title: input.title.trim().slice(0, 160),
    body: input.body.trim().slice(0, 3000),
    contributorName: input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100),
    isAnonymous: input.isAnonymous,
    status: 'pending' as ModerationStatus,
    isPrivate: input.isPrivate,
    consentGiven: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'tableEntries', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tableEntries/${id}`);
  }
  await writeConsentRecord(
    'table_entry',
    id,
    formatContributor(input.contributorName, input.isAnonymous),
    input.isPrivate,
    'Contributor consented to saving this story for The Table of Memories after review.',
  );
  return id;
}

export async function submitVolunteerForm(input: {
  initiativeId: string;
  submissionType: VolunteerSubmissionType;
  name: string;
  email: string;
  message: string;
  photoUrl: string;
  consentGiven: boolean;
}): Promise<string> {
  if (!input.consentGiven) throw new Error('Explicit consent is required before submitting.');
  const id = createDocumentId('vol');
  const payload = {
    initiativeId: input.initiativeId.trim().slice(0, 128),
    submissionType: input.submissionType,
    name: input.name.trim().slice(0, 120),
    email: input.email.trim().slice(0, 200),
    message: input.message.trim().slice(0, 2000),
    photoUrl: sanitizeUrl(input.photoUrl),
    consentGiven: true,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'volunteerSubmissions', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `volunteerSubmissions/${id}`);
  }
  await writeConsentRecord(
    'volunteer_submission',
    id,
    input.name.trim().slice(0, 120),
    true,
    'Contributor consented to private contact/review for this legacy initiative submission.',
  );
  return id;
}

// -----------------------------------------------------------------------------
// Administrator Operations (Protected by verified admin Firestore rules)
// -----------------------------------------------------------------------------
export interface AdminWorkspaceData {
  config: SiteConfig;
  rooms: MuseumRoom[];
  museumItems: MuseumItem[];
  audioRecordings: AudioRecording[];
  memories: MemoryEntry[];
  quiltTiles: QuiltTile[];
  gardenPlants: GardenPlant[];
  gardenEvents: GardenEvent[];
  memorialCandles: MemorialCandle[];
  candleHolderLocks: CandleHolderLock[];
  candleVarieties: CandleVarietyConfig[];
  legacyInitiatives: LegacyInitiative[];
  volunteerSubmissions: VolunteerSubmission[];
  tableEntries: TableEntry[];
  consentRecords: ConsentRecord[];
  reflections: ReflectionPassage[];
  admins: AdminUser[];
  continuingTimeConfig: ContinuingTimeConfig;
}

async function fetchAdminCollection<T>(name: string, maxDocs = 200): Promise<T[]> {
  try {
    const snap = await getDocs(query(collection(db, name), limit(maxDocs)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, name);
  }
}

export async function loadAdminWorkspace(
  options: { forceRefresh?: boolean } = {},
): Promise<AdminWorkspaceData> {
  const now = Date.now();
  if (
    !options.forceRefresh &&
    adminWorkspaceCache.data &&
    now - adminWorkspaceCache.ts < ARCHIVE_CACHE_TTL_MS
  ) {
    return adminWorkspaceCache.data;
  }
  if (!options.forceRefresh && inFlightAdminWorkspace) {
    return inFlightAdminWorkspace;
  }

  const task = (async (): Promise<AdminWorkspaceData> => {
    try {
      const results = await runWithConcurrency<unknown>(
        [
          () =>
            getDoc(doc(db, 'siteConfig', 'main')).catch((e) =>
              handleFirestoreError(e, OperationType.GET, 'siteConfig/main'),
            ),
          () => fetchAdminCollection<MuseumRoom>('museumRooms', 60),
          () => fetchAdminCollection<MuseumItem>('museumItems', 250),
          () => fetchAdminCollection<AudioRecording>('audioRecordings', 200),
          () => fetchAdminCollection<MemoryEntry>('memories', 250),
          () => fetchAdminCollection<QuiltTile>('quiltTiles', 160),
          () => fetchAdminCollection<GardenPlant>('gardenPlants', 160),
          () => fetchAdminCollection<GardenEvent>('gardenEvents', 80),
          () => fetchAdminCollection<MemorialCandle>('memorialCandles', 120).catch(() => [] as MemorialCandle[]),
          () => fetchAdminCollection<CandleHolderLock>('candleHolderLocks', 80).catch(() => [] as CandleHolderLock[]),
          () => fetchCandleVarieties().catch(() => DEFAULT_CANDLE_VARIETIES),
          () => fetchAdminCollection<LegacyInitiative>('legacyInitiatives', 80),
          () => fetchAdminCollection<VolunteerSubmission>('volunteerSubmissions', 160),
          () => fetchAdminCollection<TableEntry>('tableEntries', 200),
          () => fetchAdminCollection<ConsentRecord>('consentRecords', 250),
          () => fetchAdminCollection<ReflectionPassage>('reflections', 60),
          () => fetchAdminCollection<AdminUser>('admins', 40),
          () => fetchContinuingTimeConfig({ forceRefresh: options.forceRefresh }).catch(() => ({ ...DEFAULT_CONTINUING_TIME_CONFIG })),
        ],
        5,
      );

      const [
        configSnap,
        rooms,
        museumItems,
        audioRecordings,
        memories,
        quiltTiles,
        gardenPlants,
        gardenEvents,
        memorialCandles,
        candleHolderLocks,
        candleVarieties,
        legacyInitiatives,
        volunteerSubmissions,
        tableEntries,
        consentRecords,
        reflections,
        admins,
        continuingTimeConfig,
      ] = results as [
        Awaited<ReturnType<typeof getDoc>>,
        MuseumRoom[],
        MuseumItem[],
        AudioRecording[],
        MemoryEntry[],
        QuiltTile[],
        GardenPlant[],
        GardenEvent[],
        MemorialCandle[],
        CandleHolderLock[],
        CandleVarietyConfig[],
        LegacyInitiative[],
        VolunteerSubmission[],
        TableEntry[],
        ConsentRecord[],
        ReflectionPassage[],
        AdminUser[],
        ContinuingTimeConfig,
      ];

      const config: SiteConfig = configSnap.exists()
        ? { ...DEFAULT_SITE_CONFIG, ...(configSnap.data() as Partial<SiteConfig>) }
        : DEFAULT_SITE_CONFIG;

      const workspaceData: AdminWorkspaceData = {
        config,
        rooms: rooms.sort((a, b) => a.orderIndex - b.orderIndex),
        museumItems: museumItems.sort((a, b) => a.orderIndex - b.orderIndex),
        audioRecordings,
        memories,
        quiltTiles,
        gardenPlants: gardenPlants.map(parseGardenPlant),
        gardenEvents,
        memorialCandles,
        candleHolderLocks,
        candleVarieties,
        legacyInitiatives,
        volunteerSubmissions,
        tableEntries,
        consentRecords,
        reflections: reflections.sort((a, b) => a.orderIndex - b.orderIndex),
        admins,
        continuingTimeConfig,
      };
      adminWorkspaceCache.data = workspaceData;
      adminWorkspaceCache.ts = Date.now();
      return workspaceData;
    } finally {
      inFlightAdminWorkspace = null;
    }
  })();

  inFlightAdminWorkspace = task;
  return task;
}

export async function initializeDefaultStructure(): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'siteConfig', 'main'), {
    siteTitle: DEFAULT_SITE_CONFIG.siteTitle,
    siteTagline: DEFAULT_SITE_CONFIG.siteTagline,
    personFullName: DEFAULT_SITE_CONFIG.personFullName,
    lifeDatesLabel: DEFAULT_SITE_CONFIG.lifeDatesLabel,
    portraitUrl: DEFAULT_SITE_CONFIG.portraitUrl,
    heroIntro: DEFAULT_SITE_CONFIG.heroIntro,
    biography: DEFAULT_SITE_CONFIG.biography,
    interestsNote: DEFAULT_SITE_CONFIG.interestsNote,
    centralPhilosophy: DEFAULT_SITE_CONFIG.centralPhilosophy,
    aboutPurpose: DEFAULT_SITE_CONFIG.aboutPurpose,
    contributorsNote: DEFAULT_SITE_CONFIG.contributorsNote,
    closingMessage: DEFAULT_SITE_CONFIG.closingMessage,
    updatedAt: serverTimestamp(),
  });
  for (const room of DEFAULT_MUSEUM_ROOMS) {
    batch.set(doc(db, 'museumRooms', room.id), {
      roomKey: room.roomKey,
      title: room.title,
      subtitle: room.subtitle,
      description: room.description,
      orderIndex: room.orderIndex,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const refItem of DEFAULT_REFLECTIONS) {
    batch.set(doc(db, 'reflections', refItem.id), {
      orderIndex: refItem.orderIndex,
      title: refItem.title,
      body: refItem.body,
      pauseNote: refItem.pauseNote,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch:initializeDefaultStructure');
  }
}

export async function saveSiteConfig(config: SiteConfig): Promise<void> {
  const payload = {
    siteTitle: config.siteTitle.trim().slice(0, 100) || 'The Human Story',
    siteTagline: config.siteTagline.trim().slice(0, 200),
    personFullName: config.personFullName.trim().slice(0, 140),
    lifeDatesLabel: config.lifeDatesLabel.trim().slice(0, 80),
    portraitUrl: sanitizeUrl(config.portraitUrl),
    heroIntro: config.heroIntro.trim().slice(0, 1200),
    biography: config.biography.trim().slice(0, 4000),
    interestsNote: config.interestsNote.trim().slice(0, 1200),
    centralPhilosophy: config.centralPhilosophy.trim().slice(0, 800),
    aboutPurpose: config.aboutPurpose.trim().slice(0, 2000),
    contributorsNote: config.contributorsNote.trim().slice(0, 1200),
    closingMessage: config.closingMessage.trim().slice(0, 2400),
    updatedAt: serverTimestamp(),
  };
  try {
    const existing = await getDoc(doc(db, 'siteConfig', 'main'));
    if (existing.exists()) {
      await updateDoc(doc(db, 'siteConfig', 'main'), payload);
    } else {
      await setDoc(doc(db, 'siteConfig', 'main'), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteConfig/main');
  }
}

export async function saveContinuingTimeConfig(
  draft: Partial<ContinuingTimeConfig>,
): Promise<ContinuingTimeConfig> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator sign-in is required to update The Time That Continues configuration.');
  }
  const normalized = normalizeContinuingTimeConfig(draft);
  const payload = {
    configId: 'main' as const,
    startDate: normalized.startDate,
    startTime: normalized.startTime,
    startPrecision: normalized.startPrecision,
    timezone: 'Asia/Kathmandu' as const,
    startTimestampIso: normalized.startTimestampIso,
    note: normalized.note,
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    const existing = await getDoc(doc(db, 'continuingTimeConfig', 'main'));
    if (existing.exists()) {
      await updateDoc(doc(db, 'continuingTimeConfig', 'main'), payload);
    } else {
      await setDoc(doc(db, 'continuingTimeConfig', 'main'), payload);
    }
    invalidatePublicArchiveCache();
    invalidateAdminWorkspaceCache();
    cachedContinuingTimeConfig = { data: normalized, ts: Date.now() };
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'continuingTimeConfig/main');
  }
}

export async function saveMuseumRoom(
  id: string | null,
  room: { roomKey: string; title: string; subtitle: string; description: string; orderIndex: number; isPublic: boolean },
): Promise<string> {
  const docId = id || room.roomKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || createDocumentId('room');
  try {
    if (id) {
      await updateDoc(doc(db, 'museumRooms', docId), {
        roomKey: room.roomKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || docId,
        title: room.title.trim().slice(0, 120),
        subtitle: room.subtitle.trim().slice(0, 240),
        description: room.description.trim().slice(0, 1200),
        orderIndex: Math.max(0, Math.min(1000, Math.round(room.orderIndex))),
        isPublic: room.isPublic,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'museumRooms', docId), {
        roomKey: room.roomKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || docId,
        title: room.title.trim().slice(0, 120),
        subtitle: room.subtitle.trim().slice(0, 240),
        description: room.description.trim().slice(0, 1200),
        orderIndex: Math.max(0, Math.min(1000, Math.round(room.orderIndex))),
        isPublic: room.isPublic,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, `museumRooms/${docId}`);
  }
}

export async function saveMuseumItem(
  id: string | null,
  item: {
    roomId: string;
    kind: MuseumItemKind;
    title: string;
    subtitle: string;
    description: string;
    category: string;
    dateLabel: string;
    mediaUrl: string;
    objectIcon: string;
    orderIndex: number;
    isPublic: boolean;
  },
): Promise<string> {
  const docId = id || createDocumentId('exhibit');
  const safeRoomId = item.roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const safeTitle = item.title.trim().slice(0, 160);
  if (!safeRoomId) {
    throw new Error('Please choose a museum room before saving this exhibit.');
  }
  if (!safeTitle) {
    throw new Error('Please enter a title for this exhibit.');
  }
  const safeOrderIndex = Number.isFinite(item.orderIndex)
    ? Math.max(0, Math.min(5000, Math.round(item.orderIndex)))
    : 0;
  const fields = {
    roomId: safeRoomId,
    kind: item.kind,
    title: safeTitle,
    subtitle: item.subtitle.trim().slice(0, 200),
    description: item.description.trim().slice(0, 3000),
    category: item.category.trim().slice(0, 80),
    dateLabel: item.dateLabel.trim().slice(0, 80),
    mediaUrl: sanitizeUrl(item.mediaUrl),
    objectIcon: (item.objectIcon.trim() || 'sparkles').slice(0, 40),
    orderIndex: safeOrderIndex,
    isPublic: Boolean(item.isPublic),
    updatedAt: serverTimestamp(),
  };
  try {
    if (id) {
      await updateDoc(doc(db, 'museumItems', docId), fields);
    } else {
      await setDoc(doc(db, 'museumItems', docId), { ...fields, createdAt: serverTimestamp() });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, `museumItems/${docId}`);
  }
}

export async function moderateRecord(
  collectionName: 'audioRecordings' | 'memories' | 'quiltTiles' | 'gardenPlants' | 'tableEntries',
  id: string,
  updates: { status?: ModerationStatus; isPrivate?: boolean },
): Promise<void> {
  try {
    await updateDoc(doc(db, collectionName, id), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${collectionName}/${id}`);
  }
}

export async function updateGardenPlantDetails(
  plant: GardenPlant,
  updates: {
    dedication: string;
    memoryText: string;
    bedId: string;
    worldX: number;
    worldZ: number;
    posX: number;
    posY: number;
  },
): Promise<void> {
  const safeDedication = updates.dedication.trim().slice(0, 180) || 'In quiet remembrance';
  const safeMemory = updates.memoryText.trim().slice(0, 1600);
  const safeX = Math.max(-90, Math.min(90, Math.round(updates.worldX * 100) / 100));
  const safeZ = Math.max(-90, Math.min(90, Math.round(updates.worldZ * 100) / 100));
  const safePosX = Math.max(4, Math.min(96, Math.round(updates.posX)));
  const safePosY = Math.max(12, Math.min(92, Math.round(updates.posY)));
  const safeBed = updates.bedId.trim().slice(0, 64) || 'new-south';

  try {
    await updateDoc(doc(db, 'gardenPlants', plant.id), {
      dedication: safeDedication,
      memoryText: safeMemory,
      bedId: safeBed,
      worldX: safeX,
      worldZ: safeZ,
      posX: safePosX,
      posY: safePosY,
      updatedAt: serverTimestamp(),
    });
  } catch (primaryError) {
    const code = (primaryError as { code?: string })?.code || '';
    const msg = primaryError instanceof Error ? primaryError.message : String(primaryError);
    if (code !== 'permission-denied' && !/Missing or insufficient permissions/i.test(msg)) {
      handleFirestoreError(primaryError, OperationType.UPDATE, `gardenPlants/${plant.id}`);
    }
    try {
      await updateDoc(doc(db, 'gardenPlants', plant.id), {
        dedication: safeDedication,
        memoryText: encodeLegacyGardenMeta(safeMemory, {
          species: plant.species,
          variety: plant.variety,
          colorHex: plant.colorHex,
          bedId: safeBed,
          worldX: safeX,
          worldZ: safeZ,
        }),
        posX: safePosX,
        posY: safePosY,
        updatedAt: serverTimestamp(),
      });
    } catch (fallbackError) {
      handleFirestoreError(fallbackError, OperationType.UPDATE, `gardenPlants/${plant.id}`);
    }
  }
}

export async function removeDocument(collectionName: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
  }
}

export async function moderateMemorialCandle(
  candle: MemorialCandle,
  updates: { status?: ModerationStatus; isPrivate?: boolean },
): Promise<void> {
  const payload: Record<string, unknown> = {
    ...updates,
    updatedAt: serverTimestamp(),
  };
  if (updates.status === 'approved') {
    payload.approvedAt = serverTimestamp();
    payload.approvedBy = (auth.currentUser?.uid || 'admin').slice(0, 128);
  }
  try {
    await updateDoc(doc(db, 'memorialCandles', candle.id), payload);
    if (updates.status === 'rejected') {
      // Reopen the physical candle holder slot when a candle is rejected
      await deleteDoc(doc(db, 'candleHolderLocks', candle.holderId)).catch(() => {});
    } else if (updates.status === 'approved') {
      // Re-ensure lock exists if an admin re-approves a previously rejected candle
      const lockSnap = await getDoc(doc(db, 'candleHolderLocks', candle.holderId));
      if (!lockSnap.exists()) {
        await setDoc(doc(db, 'candleHolderLocks', candle.holderId), {
          holderId: candle.holderId,
          candleRefId: candle.id,
          areaId: candle.areaId || CANDLE_TERRACE_AREA_MAIN,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `memorialCandles/${candle.id}`);
  }
}

export async function updateMemorialCandleDetails(
  candle: MemorialCandle,
  updates: { title: string; message: string },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'memorialCandles', candle.id), {
      dedicationTitle: updates.title.trim().slice(0, CANDLE_TITLE_MAX_LEN),
      memoryMessage: updates.message.trim().slice(0, CANDLE_MESSAGE_MAX_LEN),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `memorialCandles/${candle.id}`);
  }
}

export async function deleteMemorialCandle(candle: MemorialCandle): Promise<void> {
  try {
    await deleteDoc(doc(db, 'memorialCandles', candle.id));
    await deleteDoc(doc(db, 'candleHolderLocks', candle.holderId)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `memorialCandles/${candle.id}`);
  }
}

export async function saveCandleVarietiesConfig(varieties: CandleVarietyConfig[]): Promise<void> {
  const safeVarieties = normalizeCandleVarieties(varieties).slice(0, 12);
  try {
    await setDoc(doc(db, 'candleConfig', 'main'), {
      varietiesJson: JSON.stringify(safeVarieties),
      updatedAt: serverTimestamp(),
      updatedBy: (auth.currentUser?.uid || 'admin').slice(0, 128),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'candleConfig/main');
  }
}

export async function saveGardenEvent(
  id: string | null,
  event: {
    title: string;
    dateLabel: string;
    location: string;
    description: string;
    progressReport: string;
    photoUrl: string;
    isPublic: boolean;
  },
): Promise<string> {
  const docId = id || createDocumentId('gevent');
  const fields = {
    title: event.title.trim().slice(0, 160),
    dateLabel: event.dateLabel.trim().slice(0, 60),
    location: event.location.trim().slice(0, 160),
    description: event.description.trim().slice(0, 2000),
    progressReport: event.progressReport.trim().slice(0, 1200),
    photoUrl: sanitizeUrl(event.photoUrl),
    isPublic: event.isPublic,
    updatedAt: serverTimestamp(),
  };
  try {
    if (id) {
      await updateDoc(doc(db, 'gardenEvents', docId), fields);
    } else {
      await setDoc(doc(db, 'gardenEvents', docId), { ...fields, createdAt: serverTimestamp() });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, `gardenEvents/${docId}`);
  }
}

export async function saveLegacyInitiative(
  id: string | null,
  initiative: {
    title: string;
    category: string;
    purpose: string;
    description: string;
    location: string;
    plannedDate: string;
    progressPercent: number;
    statusLabel: string;
    completedActivities: string;
    photoUrl: string;
    isPublic: boolean;
  },
): Promise<string> {
  const docId = id || createDocumentId('legacy');
  const fields = {
    title: initiative.title.trim().slice(0, 160),
    category: initiative.category.trim().slice(0, 60),
    purpose: initiative.purpose.trim().slice(0, 300),
    description: initiative.description.trim().slice(0, 2400),
    location: initiative.location.trim().slice(0, 160),
    plannedDate: initiative.plannedDate.trim().slice(0, 80),
    progressPercent: Math.max(0, Math.min(100, Math.round(initiative.progressPercent))),
    statusLabel: initiative.statusLabel.trim().slice(0, 60),
    completedActivities: initiative.completedActivities.trim().slice(0, 1600),
    photoUrl: sanitizeUrl(initiative.photoUrl),
    isPublic: initiative.isPublic,
    updatedAt: serverTimestamp(),
  };
  try {
    if (id) {
      await updateDoc(doc(db, 'legacyInitiatives', docId), fields);
    } else {
      await setDoc(doc(db, 'legacyInitiatives', docId), { ...fields, createdAt: serverTimestamp() });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, `legacyInitiatives/${docId}`);
  }
}

export async function saveReflectionPassage(
  id: string | null,
  passage: { orderIndex: number; title: string; body: string; pauseNote: string; isPublic: boolean },
): Promise<string> {
  const docId = id || createDocumentId('ref');
  const fields = {
    orderIndex: Math.max(0, Math.min(200, Math.round(passage.orderIndex))),
    title: passage.title.trim().slice(0, 160),
    body: passage.body.trim().slice(0, 2400),
    pauseNote: passage.pauseNote.trim().slice(0, 240),
    isPublic: passage.isPublic,
    updatedAt: serverTimestamp(),
  };
  try {
    if (id) {
      await updateDoc(doc(db, 'reflections', docId), fields);
    } else {
      await setDoc(doc(db, 'reflections', docId), { ...fields, createdAt: serverTimestamp() });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, `reflections/${docId}`);
  }
}

export async function addCuratorAudio(input: {
  title: string;
  contributorName: string;
  isAnonymous: boolean;
  category: AudioCategory;
  description: string;
  durationSeconds: number;
  audioUrl: string;
  relatedPhotoUrl: string;
  transcript: string;
}): Promise<string> {
  const id = createDocumentId('aud');
  try {
    await setDoc(doc(db, 'audioRecordings', id), {
      title: input.title.trim().slice(0, 160),
      contributorName: input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100),
      isAnonymous: input.isAnonymous,
      category: input.category,
      description: input.description.trim().slice(0, 1200),
      durationSeconds: Math.max(0, Math.min(7200, Math.round(input.durationSeconds))),
      audioUrl: sanitizeUrl(input.audioUrl),
      relatedPhotoUrl: sanitizeUrl(input.relatedPhotoUrl),
      transcript: input.transcript.trim().slice(0, 4000),
      status: 'approved',
      isPrivate: false,
      consentGiven: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audioRecordings/${id}`);
  }
}

export async function updateAudioRecordingDetails(
  id: string,
  input: {
    title: string;
    contributorName: string;
    isAnonymous: boolean;
    category: AudioCategory;
    description: string;
    durationSeconds: number;
    audioUrl: string;
    relatedPhotoUrl: string;
    transcript: string;
    status: ModerationStatus;
    isPrivate: boolean;
  },
): Promise<void> {
  const safeTitle = input.title.trim().slice(0, 160);
  if (!safeTitle) {
    throw new Error('Please enter a title for this audio recording.');
  }
  const rawAudio = input.audioUrl.trim();
  const safeAudioUrl = sanitizeUrl(rawAudio);
  if (rawAudio && !safeAudioUrl) {
    throw new Error('Please enter a valid https:// audio URL or upload a file.');
  }
  const rawPhoto = input.relatedPhotoUrl.trim();
  const safePhotoUrl = sanitizeUrl(rawPhoto);
  if (rawPhoto && !safePhotoUrl) {
    throw new Error('Please enter a valid https:// photo URL or upload a photo.');
  }
  try {
    await updateDoc(doc(db, 'audioRecordings', id), {
      title: safeTitle,
      contributorName: input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100),
      isAnonymous: Boolean(input.isAnonymous),
      category: input.category,
      description: input.description.trim().slice(0, 1200),
      durationSeconds: Math.max(0, Math.min(7200, Math.round(Number(input.durationSeconds) || 0))),
      audioUrl: safeAudioUrl,
      relatedPhotoUrl: safePhotoUrl,
      transcript: input.transcript.trim().slice(0, 4000),
      status: input.status,
      isPrivate: Boolean(input.isPrivate),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `audioRecordings/${id}`);
  }
}

export async function updateMemoryDetails(
  id: string,
  input: {
    promptKey: MemoryPromptKey;
    format: MemoryFormat;
    title: string;
    body: string;
    contributorName: string;
    isAnonymous: boolean;
    category: string;
    mediaUrl: string;
    dateLabel: string;
    status: ModerationStatus;
    isPrivate: boolean;
  },
): Promise<void> {
  const safeTitle = input.title.trim().slice(0, 160);
  const safeBody = input.body.trim().slice(0, 4000);
  if (!safeTitle) {
    throw new Error('Please enter a memory title.');
  }
  if (!safeBody) {
    throw new Error('Memory text cannot be empty.');
  }
  const rawMedia = input.mediaUrl.trim();
  const safeMediaUrl = sanitizeUrl(rawMedia);
  if (rawMedia && !safeMediaUrl) {
    throw new Error('Please enter a valid https:// media URL or upload a file.');
  }
  try {
    await updateDoc(doc(db, 'memories', id), {
      promptKey: input.promptKey,
      format: input.format,
      title: safeTitle,
      body: safeBody,
      contributorName: input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100),
      isAnonymous: Boolean(input.isAnonymous),
      category: input.category.trim().slice(0, 60),
      mediaUrl: safeMediaUrl,
      dateLabel: input.dateLabel.trim().slice(0, 60),
      status: input.status,
      isPrivate: Boolean(input.isPrivate),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `memories/${id}`);
  }
}

export async function updateTableEntryDetails(
  id: string,
  input: {
    category: TableCategory;
    title: string;
    body: string;
    contributorName: string;
    isAnonymous: boolean;
    status: ModerationStatus;
    isPrivate: boolean;
  },
): Promise<void> {
  const safeTitle = input.title.trim().slice(0, 160);
  const safeBody = input.body.trim().slice(0, 3000);
  if (!safeTitle) {
    throw new Error('Please enter a story title.');
  }
  if (!safeBody) {
    throw new Error('Story text cannot be empty.');
  }
  try {
    await updateDoc(doc(db, 'tableEntries', id), {
      category: input.category,
      title: safeTitle,
      body: safeBody,
      contributorName: input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100),
      isAnonymous: Boolean(input.isAnonymous),
      status: input.status,
      isPrivate: Boolean(input.isPrivate),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tableEntries/${id}`);
  }
}

export async function updateQuiltTileDetails(
  id: string,
  input: {
    slotIndex: number;
    tileType: QuiltTileType;
    title: string;
    memoryText: string;
    meaningfulWord: string;
    contributorName: string;
    isAnonymous: boolean;
    mediaUrl: string;
    textureTheme: QuiltTextureTheme;
    illustrationKey: QuiltIllustrationKey;
    status: ModerationStatus;
    isPrivate: boolean;
  },
): Promise<void> {
  const rawMedia = input.mediaUrl.trim();
  const safeMediaUrl = sanitizeUrl(rawMedia);
  if (rawMedia && !safeMediaUrl) {
    throw new Error('Please enter a valid https:// media URL or upload a photo.');
  }
  try {
    await updateDoc(doc(db, 'quiltTiles', id), {
      slotIndex: Math.max(0, Math.min(143, Math.round(Number(input.slotIndex) || 0))),
      tileType: input.tileType,
      title: input.title.trim().slice(0, 100),
      memoryText: input.memoryText.trim().slice(0, 800),
      meaningfulWord: input.meaningfulWord.trim().slice(0, 40),
      contributorName: input.isAnonymous ? '' : input.contributorName.trim().slice(0, 100),
      isAnonymous: Boolean(input.isAnonymous),
      mediaUrl: safeMediaUrl,
      textureTheme: input.textureTheme,
      illustrationKey: input.illustrationKey,
      status: input.status,
      isPrivate: Boolean(input.isPrivate),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `quiltTiles/${id}`);
  }
}

export async function saveAdminRecord(admin: {
  uid: string;
  email: string;
  displayName: string;
  role: 'owner' | 'curator';
}): Promise<void> {
  const safeUid = admin.uid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeUid) throw new Error('Please provide a valid Firebase Auth UID.');
  try {
    await setDoc(doc(db, 'admins', safeUid), {
      uid: safeUid,
      email: admin.email.trim().slice(0, 200),
      displayName: admin.displayName.trim().slice(0, 120),
      role: admin.role,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${safeUid}`);
  }
}

export async function checkIsUserAdmin(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (!uid || !emailVerified) return false;
  if (email === 'amarrana8008@gmail.com') return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}
