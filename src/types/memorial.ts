export type SectionId =
  | 'home'
  | 'wall'
  | 'conversations'
  | 'media'
  | 'voices'
  | 'social'
  | 'links'
  | 'favorites'
  | 'places'
  | 'documents'
  | 'people'
  | 'timeline'
  | 'search'
  | 'museum'
  | 'memories'
  | 'quilt'
  | 'garden'
  | 'time'
  | 'legacy'
  | 'table'
  | 'reflection'
  | 'remembered'
  | 'about'
  | 'contribute'
  | 'admin';

export type ModerationStatus = 'pending' | 'approved' | 'rejected';

export type MuseumItemKind = 'milestone' | 'object' | 'person' | 'dream' | 'photo' | 'video';

export type AudioCategory = 'friends' | 'family' | 'funny' | 'remembered' | 'personal' | 'music';

export type MemoryPromptKey =
  | 'remember_most'
  | 'never_forget'
  | 'made_you_smile'
  | 'others_remember'
  | 'general';

export type MemoryFormat = 'text' | 'photo' | 'video' | 'audio' | 'note';

export type QuiltTileType = 'photo' | 'memory' | 'word' | 'illustration' | 'handwritten';
export type QuiltTextureTheme = 'ivory' | 'cream' | 'forest' | 'earth' | 'stone' | 'charcoal';
export type QuiltIllustrationKey = 'none' | 'leaf' | 'horizon' | 'wave' | 'branch' | 'compass' | 'star';

export type LegacyGardenSpecies = 'olive' | 'cypress' | 'oak' | 'fern' | 'wildflower' | 'sage';
export type FlowerSpecies = 'rose' | 'marigold' | 'chrysanthemum' | 'cosmos' | 'zinnia' | 'pansy';
export type GardenSpecies = LegacyGardenSpecies | FlowerSpecies;

export type BuiltinCandleType = 'ivory_white' | 'warm_cream' | 'natural_beeswax';
export type CandleType = BuiltinCandleType | string;

export interface CandleVarietyConfig {
  id: string;
  label: string;
  description: string;
  waxHex: string;
  waxSubsurfaceHex: string;
  heightCm: number;
  diameterCm: number;
  holderStyle: 'stone' | 'ceramic' | 'bronze';
  enabled: boolean;
}

export interface MemorialCandle {
  id: string;
  candleType: CandleType;
  colorHex: string;
  holderId: string;
  areaId: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  rotation: number;
  dedicationTitle: string;
  memoryMessage: string;
  contributorName: string;
  isAnonymous: boolean;
  isPrivate: boolean;
  status: ModerationStatus;
  consentGiven: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  litAt?: unknown;
  approvedAt?: unknown;
  approvedBy?: string;
  /** Local-only flag used strictly in the submitter's browser before admin approval */
  isLocalPending?: boolean;
}

export interface CandleHolderLock {
  holderId: string;
  candleRefId: string;
  areaId: string;
  createdAt?: unknown;
}

export type TableCategory =
  | 'funny'
  | 'conversation'
  | 'unforgettable'
  | 'unsaid'
  | 'appreciated'
  | 'future';

export type VolunteerSubmissionType = 'volunteer' | 'interest' | 'suggestion' | 'completion';

export interface SiteConfig {
  siteTitle: string;
  siteTagline: string;
  personFullName: string;
  lifeDatesLabel: string;
  portraitUrl: string;
  heroIntro: string;
  biography: string;
  interestsNote: string;
  centralPhilosophy: string;
  aboutPurpose: string;
  contributorsNote: string;
  closingMessage: string;
  updatedAt?: unknown;
}

export interface MuseumRoom {
  id: string;
  roomKey: string;
  title: string;
  subtitle: string;
  description: string;
  orderIndex: number;
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MuseumItem {
  id: string;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AudioRecording {
  id: string;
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
  consentGiven: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemoryEntry {
  id: string;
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
  consentGiven: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuiltTile {
  id: string;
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
  consentGiven: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GardenPlant {
  id: string;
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
  status: ModerationStatus;
  isPrivate: boolean;
  consentGiven: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GardenEvent {
  id: string;
  title: string;
  dateLabel: string;
  location: string;
  description: string;
  progressReport: string;
  photoUrl: string;
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LegacyInitiative {
  id: string;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VolunteerSubmission {
  id: string;
  initiativeId: string;
  submissionType: VolunteerSubmissionType;
  name: string;
  email: string;
  message: string;
  photoUrl: string;
  consentGiven: boolean;
  createdAt?: unknown;
}

export interface TableEntry {
  id: string;
  category: TableCategory;
  title: string;
  body: string;
  contributorName: string;
  isAnonymous: boolean;
  status: ModerationStatus;
  isPrivate: boolean;
  consentGiven: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConsentRecord {
  id: string;
  submissionType: string;
  submissionRefId: string;
  contributorLabel: string;
  consentStatement: string;
  isPrivate: boolean;
  createdAt?: unknown;
}

export interface ReflectionPassage {
  id: string;
  orderIndex: number;
  title: string;
  body: string;
  pauseNote: string;
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'owner' | 'curator';
  createdAt?: unknown;
}

export type DatePrecision = 'exact' | 'approximate' | 'unknown';
export type ChatPlatform = 'messenger' | 'whatsapp' | 'viber' | 'instagram' | 'sms' | 'other';
export type SocialPlatform = 'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'other';
export type LinkAvailability = 'live' | 'unavailable' | 'archived_copy';
export type FavoriteKind = 'song' | 'playlist' | 'artist' | 'movie' | 'show' | 'game' | 'sport' | 'other';
export type DocumentCollectionType = 'education' | 'writing' | 'achievement' | 'travel' | 'object';
export type PersonCategory = 'family' | 'childhood' | 'school' | 'college' | 'work' | 'neighbour' | 'other';

export interface ArchivedConversation {
  id: string;
  platform: ChatPlatform;
  title: string;
  groupType: 'private' | 'group' | 'school' | 'college' | 'personal' | 'planning';
  participants: string[];
  sourceLabel: string;
  dateStart: string;
  dateEnd: string;
  description: string;
  messageCount: number;
  status: ModerationStatus;
  isPrivate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ArchivedMessage {
  id: string;
  senderName: string;
  text: string;
  timestampLabel: string;
  sortOrder: number;
  attachmentUrl: string;
  attachmentType: 'none' | 'image' | 'video' | 'audio' | 'file' | 'link';
  reactionLabel: string;
  createdAt?: unknown;
}

export interface SocialPost {
  id: string;
  platform: SocialPlatform;
  title: string;
  originalUrl: string;
  publicationDate: string;
  datePrecision: DatePrecision;
  caption: string;
  mediaUrl: string;
  commentsContext: string;
  sourceLabel: string;
  status: ModerationStatus;
  isPrivate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedLink {
  id: string;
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
  status: ModerationStatus;
  isPrivate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MediaItem {
  id: string;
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
  status: ModerationStatus;
  isPrivate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FavoriteItem {
  id: string;
  kind: FavoriteKind;
  title: string;
  creator: string;
  sourceUrl: string;
  associatedMemory: string;
  reasonAdded: string;
  relatedMediaUrl: string;
  status: ModerationStatus;
  isPrivate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlaceMemory {
  id: string;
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
  status: ModerationStatus;
  isPrivate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PersonalDocument {
  id: string;
  collectionType: DocumentCollectionType;
  title: string;
  description: string;
  originalDate: string;
  datePrecision: DatePrecision;
  mediaUrl: string;
  relatedNote: string;
  status: ModerationStatus;
  isPrivate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PersonProfile {
  id: string;
  displayName: string;
  relationship: string;
  category: PersonCategory;
  description: string;
  photoUrl: string;
  sharedMemoriesNote: string;
  consentRecorded: boolean;
  status: ModerationStatus;
  isPrivate: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateArchiveRecord {
  id: string;
  sourceType: string;
  filename: string;
  platform: string;
  byteSize: number;
  recordCount: number;
  notes: string;
  createdAt?: unknown;
}

export interface MemoryLink {
  id: string;
  sourceKey: string;
  targetKey: string;
  note: string;
  isPublic: boolean;
  createdAt?: unknown;
}

export interface MemorialArchiveData {
  config: SiteConfig;
  rooms: MuseumRoom[];
  museumItems: MuseumItem[];
  audioRecordings: AudioRecording[];
  memories: MemoryEntry[];
  quiltTiles: QuiltTile[];
  gardenPlants: GardenPlant[];
  gardenEvents: GardenEvent[];
  legacyInitiatives: LegacyInitiative[];
  tableEntries: TableEntry[];
  reflections: ReflectionPassage[];
  conversations: ArchivedConversation[];
  socialPosts: SocialPost[];
  sharedLinks: SharedLink[];
  mediaItems: MediaItem[];
  favorites: FavoriteItem[];
  places: PlaceMemory[];
  documents: PersonalDocument[];
  people: PersonProfile[];
  memoryLinks?: MemoryLink[];
  memorialCandles?: MemorialCandle[];
  candleHolderLocks?: CandleHolderLock[];
  candleVarieties?: CandleVarietyConfig[];
  curatorDriveEmail?: string;
  contributionConfig?: ContributionConfig;
  audioAssets?: AudioAsset[];
  pageMusicSettings?: PageMusicSettings[];
  youtubeMusicTracks?: YoutubeMusicTrack[];
  continuingTimeConfig?: ContinuingTimeConfig;
}

export interface ContinuingTimeConfig {
  configId: 'main';
  startDate: string;
  startTime: string;
  startPrecision: 'date_only' | 'exact';
  timezone: 'Asia/Kathmandu';
  startTimestampIso: string;
  note: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export type ContributionTarget = 'drive' | 'memory' | 'voice' | 'quilt' | 'garden' | 'table';

export type CompanionCategoryKey =
  | 'profile'
  | 'timeline'
  | 'media'
  | 'conversations'
  | 'audio'
  | 'favorites'
  | 'social'
  | 'links'
  | 'documents'
  | 'places'
  | 'people'
  | 'museum'
  | 'memories'
  | 'quilt'
  | 'garden'
  | 'legacy'
  | 'table'
  | 'reflections';

export interface CompanionConfig {
  enabled: boolean;
  modelName: string;
  includedCategories: CompanionCategoryKey[];
  excludedKeys: string[];
  updatedAt?: unknown;
}

export interface CompanionSource {
  key: string;
  sourceCollection: string;
  category: string;
  typeLabel: string;
  title: string;
  subtitle: string;
  snippet: string;
  dateLabel: string;
  thumbnailUrl: string;
  externalUrl: string;
  targetSection: SectionId;
  evidenceLabel?: string;
  matchReason?: string;
}

export type CompanionIntentClass =
  | 'greeting'
  | 'thanks'
  | 'farewell'
  | 'acknowledgement'
  | 'meta_about_bot'
  | 'chitchat'
  | 'off_topic'
  | 'ambiguous'
  | 'archive_overview'
  | 'archive_search';

export type CompanionResponseMode =
  | 'conversational'
  | 'clarifying'
  | 'off_topic'
  | 'grounded'
  | 'partial_confidence'
  | 'no_match';

export type CompanionClassifierSource = 'rule_guardrail' | 'ai_classifier' | 'rule_fallback';

export type CompanionQueryIntent =
  | 'factual'
  | 'preference'
  | 'personality'
  | 'specific_memory'
  | 'people'
  | 'place'
  | 'comparison'
  | 'collection'
  | 'overview'
  | 'profile'
  | 'timeline'
  | 'conversation'
  | 'photo'
  | 'video'
  | 'audio'
  | 'music_links'
  | 'reflection'
  | 'date'
  | 'related'
  | 'complex'
  | 'conversational'
  | 'clarifying'
  | 'off_topic'
  | 'general';

export interface CompanionTiming {
  timestamp: string;
  intent: CompanionQueryIntent;
  intentClass?: CompanionIntentClass;
  responseMode?: CompanionResponseMode;
  classifierSource?: CompanionClassifierSource;
  modelName: string;
  thinkingLevel: 'minimal' | 'low' | 'medium';
  cacheHit: boolean;
  sourceCount: number;
  classifyMs: number;
  dbRetrievalMs: number;
  searchMs: number;
  contextPrepMs: number;
  geminiInitMs: number;
  ttftMs: number;
  generationMs: number;
  totalMs: number;
}

export interface CompanionPerformanceReport {
  sampleCount: number;
  avgClassifyMs: number;
  avgDbRetrievalMs: number;
  avgSearchMs: number;
  avgContextPrepMs: number;
  avgGeminiInitMs: number;
  avgTtftMs: number;
  avgGenerationMs: number;
  avgTotalMs: number;
  cacheHitRate: number;
  classifierFallbackRate?: number;
  indexBuildMs: number;
  queryCacheSize: number;
  dossierActive?: boolean;
  dossierChars?: number;
  byIntent: Record<string, { count: number; avgTtftMs: number; avgTotalMs: number }>;
  byIntentClass?: Record<string, number>;
  recent: CompanionTiming[];
}

export interface CompanionThinkingStep {
  id: string;
  stage: string;
  label: string;
  detail?: string;
  status: 'active' | 'done';
  durationMs?: number;
}

export interface CompanionChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: CompanionSource[];
  relatedMemories?: CompanionSource[];
  responseMode?: CompanionResponseMode;
  confidenceNote?: string;
  toolsUsed?: string[];
  createdAt: string;
  error?: boolean;
  stopped?: boolean;
  streaming?: boolean;
  statusLabel?: string;
  thinkingSteps?: CompanionThinkingStep[];
  thinkingSummary?: string;
  thinkingDurationMs?: number;
  thinkingStartedAt?: number;
  retryPrompt?: string;
}

export interface CompanionStatus {
  configured: boolean;
  enabled: boolean;
  modelName: string;
  lastIndexedAt: string | null;
  indexBuildMs?: number;
  totalIndexed: number;
  totalMessagesCount?: number;
  dossierActive?: boolean;
  dossierChars?: number;
  countsByCategory: Record<string, number>;
  availableCategories: CompanionCategoryKey[];
  includedCategories: CompanionCategoryKey[];
  excludedKeys: string[];
  metrics: {
    questionsAsked: number;
    groundedReplies: number;
    unansweredReplies: number;
    cacheHits?: number;
  };
}

export type LifeEventImportance = 'major' | 'important' | 'minor';

export type LifeEventDatePrecision =
  | 'exact'
  | 'month_year'
  | 'year'
  | 'approximate'
  | 'range'
  | 'unknown';

export type LifeEventVerification =
  | 'verified'
  | 'partially_verified'
  | 'awaiting_verification';

export type LifeEventVisibility = 'public' | 'private' | 'admin_only';

export type LifeEventSourceType =
  | 'family'
  | 'personal_document'
  | 'educational_record'
  | 'official_record'
  | 'friend_recollection'
  | 'public_source'
  | 'other';

export type LifeEventCategory =
  | 'life_beginning'
  | 'childhood'
  | 'education'
  | 'career'
  | 'achievements'
  | 'experiences'
  | 'relationships'
  | 'personal_milestone'
  | 'other'
  | 'end_of_life'
  | 'custom';

export interface LifeChapter {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  orderIndex: number;
  startYearHint: number;
  endYearHint: number;
  accentColor: string;
  isPublic: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LifeEvent {
  id: string;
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
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LifeEventAdminNote {
  note: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export type LifeMarkerShape =
  | 'circle'
  | 'petal'
  | 'diamond'
  | 'hexagon'
  | 'crest'
  | 'shield'
  | 'twin_rings'
  | 'pentagon'
  | 'square';

export type LifeMarkerIconKey =
  | 'auto'
  | 'none'
  | 'sunrise'
  | 'feather'
  | 'book'
  | 'graduation'
  | 'briefcase'
  | 'award'
  | 'trophy'
  | 'compass'
  | 'plane'
  | 'map_pin'
  | 'home'
  | 'users'
  | 'heart'
  | 'gem'
  | 'circle'
  | 'waypoints';

export type StandardLifeCategoryId = Exclude<LifeEventCategory, 'custom'>;

export interface CategoryAppearanceOverride {
  label: string;
  color: string;
  shape: LifeMarkerShape;
  icon: LifeMarkerIconKey;
}

export interface CustomLifeCategoryConfig {
  id: string;
  label: string;
  color: string;
  shape: LifeMarkerShape;
  icon: LifeMarkerIconKey;
}

export type LifeCategoryAppearanceMap = Record<
  StandardLifeCategoryId,
  CategoryAppearanceOverride
>;

export interface LifeCategoryAppearanceState {
  headerColor?: string;
  categories: LifeCategoryAppearanceMap;
  customCategories: CustomLifeCategoryConfig[];
  updatedBy?: string;
  updatedAt?: unknown;
}

export type VisitorEventType = 'visit' | 'gps_granted' | 'admin_login';

export type VisitorGpsStatus = 'granted' | 'denied' | 'skipped' | 'unavailable';

export interface VisitorLogEntry {
  id: string;
  sessionId: string;
  eventType: VisitorEventType;
  ip: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  timezone: string;
  gpsStatus: VisitorGpsStatus;
  hasGps: boolean;
  gpsLat: number;
  gpsLng: number;
  gpsAccuracy: number;
  authUid: string;
  authEmail: string;
  userAgent: string;
  activeSection: string;
  createdAt?: unknown;
}

// -----------------------------------------------------------------------------
// Visitor Contributions (Google Drive Link Submissions Only)
// -----------------------------------------------------------------------------
export type ContributionContentType =
  | 'photograph'
  | 'video'
  | 'audio_recording'
  | 'voice_message'
  | 'conversation'
  | 'document'
  | 'personal_record'
  | 'other';

export type ContributionRelationship =
  | 'friend'
  | 'family'
  | 'acquaintance'
  | 'other'
  | 'prefer_not_to_say';

export type ContributionDisplayPreference = 'show_name' | 'anonymous';

export type ContributionStatus =
  | 'pending_review'
  | 'awaiting_access'
  | 'needs_info'
  | 'approved'
  | 'published'
  | 'unpublished'
  | 'rejected';

export type ContributionSourceType = 'drive_link' | 'google_form';

export type ContributionPublicationMethod = 'website_storage' | 'google_drive' | 'link_only' | '';

export type ContributionConnectionStatus =
  | 'not_configured'
  | 'configuration_required'
  | 'connected'
  | 'connection_error';

export interface ContributionConsentFlags {
  permission: boolean;
  review: boolean;
  publicDisplay: boolean;
  driveOnly: boolean;
  privacyPolicy: boolean;
}

export interface ContentSubmission {
  id: string;
  submissionId: string;
  sourceType?: ContributionSourceType;
  googleFormResponseId?: string;
  title: string;
  driveUrl: string;
  driveFileId: string;
  driveFileIds?: string[];
  driveFileNames?: string[];
  driveFileUrls?: string[];
  contentType: ContributionContentType;
  description: string;
  approximateDate: string;
  contributorName: string;
  relationship: ContributionRelationship;
  contactEmail: string;
  displayPreference: ContributionDisplayPreference;
  consent: ContributionConsentFlags;
  status: ContributionStatus;
  publicationMethod?: ContributionPublicationMethod;
  submittedAt?: unknown;
  updatedAt?: unknown;
  reviewedAt?: unknown;
  reviewedBy?: string;
  adminNotes?: string;
  publishedArchiveCollection?: string;
  publishedArchiveId?: string;
}

export interface ContributionConfig {
  curatorDriveEmail: string;
  googleFormUrl?: string;
  googleFormEmbedUrl?: string;
  uploadInstructions?: string;
  acceptedCategories?: ContributionContentType[];
  maxFiles?: number;
  maxFileSizeMb?: number;
  contactInfo?: string;
  isFormEnabled?: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface ContributionAdminSettings {
  spreadsheetUrl: string;
  spreadsheetId: string;
  sheetTabName: string;
  driveFolderUrl: string;
  driveFolderId: string;
  connectionStatus: ContributionConnectionStatus;
  lastSyncAt?: unknown;
  lastSyncSummary: string;
  lastErrorMessage: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

// -----------------------------------------------------------------------------
// Music & Sound Management System
// -----------------------------------------------------------------------------
export type MusicPageKey =
  | 'home'
  | 'timeline'
  | 'wall'
  | 'companion'
  | 'constellation'
  | 'garden'
  | 'candles'
  | 'time'
  | 'voices'
  | 'memories'
  | 'media'
  | 'conversations'
  | 'museum'
  | 'quilt'
  | 'table'
  | 'legacy'
  | 'reflection'
  | 'remembered'
  | 'about'
  | 'contribute'
  | 'favorites'
  | 'places'
  | 'documents'
  | 'people'
  | 'social'
  | 'links'
  | 'search';

export type PagePlaybackMode = 'none' | 'uploaded' | 'youtube' | 'both';

export type AudioAssetStatus = 'enabled' | 'disabled';

export interface AudioAsset {
  id: string;
  audioAssetId: string;
  title: string;
  storageUrl: string;
  storagePath: string;
  fileName: string;
  fileSize: number;
  duration: number;
  mimeType: string;
  uploadedAt?: unknown;
  uploadedBy: string;
  status: AudioAssetStatus;
  rightsInformation: string;
  defaultStartTime: number;
  defaultEndTime: number;
  updatedAt?: unknown;
}

export interface PageTrackOption {
  assetId: string;
  label: string;
  startTime: number;
  endTime: number;
  loopEnabled: boolean;
}

export interface PageMusicSettings {
  pageKey: MusicPageKey;
  enabled: boolean;
  isPublic: boolean;
  playbackMode: PagePlaybackMode;
  defaultTrackId: string;
  availableTracksJson: string;
  visitorSelectionEnabled: boolean;
  volume: number;
  loopEnabled: boolean;
  startTime: number;
  endTime: number;
  fadeInDuration: number;
  fadeOutDuration: number;
  youtubeTrackId: string;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface YoutubeMusicTrack {
  id: string;
  trackId: string;
  title: string;
  youtubeVideoId: string;
  youtubeUrl: string;
  thumbnailUrl: string;
  channelName: string;
  startTime: number;
  endTime: number;
  pageAssignmentsJson: string;
  enabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}
