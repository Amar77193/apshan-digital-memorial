import type {
  LifeEvent,
  MemorialArchiveData,
  SectionId,
} from '../types/memorial';
import type {
  CombinedVisibilityState,
  ComputedReadinessLevel,
  MenuGroupKey,
  MenuItemConfig,
  MissingMaterialGroup,
  MissingMaterialItem,
  PageAccessDecision,
  PageReadinessReport,
  PageVisibilityRule,
  PublicContentVisibilityConfig,
  PublicationStatus,
  RecordCollectionKey,
  ResolvedMenuItem,
  SiteReadinessSummary,
  UnderDevelopmentNoticeConfig,
  VisibilityAdminState,
  VisibilityTargetKey,
  WebsiteVisibilityMode,
} from '../types/visibility';

export const RECORD_COLLECTION_LABELS: Record<RecordCollectionKey, string> = {
  memories: 'Memories',
  mediaItems: 'Photographs & Videos',
  audioRecordings: 'Voice & Audio',
  conversations: 'Conversations',
  socialPosts: 'Social Media Posts',
  sharedLinks: 'Shared Links',
  favorites: 'Music & Entertainment',
  places: 'Places & Travel',
  documents: 'Personal Documents',
  people: 'People & Relationships',
  museumRooms: 'Museum Rooms',
  museumItems: 'Museum Exhibits',
  quiltTiles: 'Memory Quilt Tiles',
  gardenPlants: 'Garden Plants',
  gardenEvents: 'Garden Gatherings',
  memorialCandles: 'Remembrance Candles',
  legacyInitiatives: 'Legacy Initiatives',
  tableEntries: 'Table of Memories',
  reflections: 'Reflections',
  lifeEvents: 'Life Timeline Events',
};

export const PUBLICATION_STATUS_META: Record<
  PublicationStatus,
  { label: string; tone: string; description: string }
> = {
  draft: {
    label: 'Draft',
    tone: 'bg-[#F0ECE4] text-[#5E584F] border-[#D8D1C6]',
    description: 'Work in progress; hidden from public visitors.',
  },
  missing_materials: {
    label: 'Missing Materials',
    tone: 'bg-[#F8ECE8] text-[#7D2614] border-[#DEC1B8]',
    description: 'Required records, media, or configuration have not yet been supplied.',
  },
  under_development: {
    label: 'Under Development',
    tone: 'bg-[#F5EFE2] text-[#6E5B4A] border-[#D9C8AA]',
    description: 'Shows an editorial Under Development notice when linked or visited.',
  },
  ready_for_review: {
    label: 'Ready for Review',
    tone: 'bg-[#E8EEF4] text-[#2F4B66] border-[#C1D1E0]',
    description: 'Content is complete and awaiting administrator approval.',
  },
  demo_preview: {
    label: 'Demo Preview',
    tone: 'bg-[#E7F0E9] text-[#2F4A36] border-[#B9CEBE]',
    description: 'Visible to visitors when the site is in Public Demo Mode.',
  },
  published: {
    label: 'Published',
    tone: 'bg-[#E2ECE3] text-[#26422C] border-[#9EB8A2]',
    description: 'Approved and publicly visible in Full Public Mode (and Demo when selected).',
  },
  hidden: {
    label: 'Hidden',
    tone: 'bg-[#ECEAE5] text-[#5A544B] border-[#CFC9BE]',
    description: 'Explicitly removed from public navigation, pages, and search.',
  },
  archived: {
    label: 'Archived',
    tone: 'bg-[#E8E6E1] text-[#6B655D] border-[#CBC5BA]',
    description: 'Preserved internally and excluded from active public display.',
  },
};

export const WEBSITE_MODE_META: Record<
  WebsiteVisibilityMode,
  { label: string; shortLabel: string; description: string }
> = {
  development_private: {
    label: 'Development / Private Mode',
    shortLabel: 'Private',
    description:
      'Public visitors see only a private preparation notice on unfinished areas while administrators work privately. Individual ready pages can still be allowed via Private without leaving Private Mode.',
  },
  public_demo: {
    label: 'Public Demo Mode',
    shortLabel: 'Public Demo',
    description:
      'Visitors opening the public link see only the sections and records explicitly selected for demonstration. Unfinished or empty pages stay hidden or show an Under Development notice.',
  },
  full_public: {
    label: 'Full Public Mode',
    shortLabel: 'Full Public',
    description:
      'All administrator-approved published pages and records are visible publicly. Draft, hidden, missing, and private items remain protected.',
  },
  original: {
    label: 'Original Site Mode',
    shortLabel: 'Original',
    description:
      'Shows the full website exactly as originally built, including all navigation links, features, approved content, and empty sections. Saved visibility rules are preserved, and private or pending submissions remain protected.',
  },
};

export const MISSING_GROUP_META: Record<
  MissingMaterialGroup,
  { label: string; description: string }
> = {
  text_records: {
    label: 'Text & Records',
    description: 'Biography copy, timeline events, memories, reflections, and entries.',
  },
  photos_images: {
    label: 'Photographs & Images',
    description: 'Frontispiece portrait, albums, exhibit images, and visual previews.',
  },
  video_audio: {
    label: 'Video & Audio',
    description: 'Voice recordings, oral histories, videos, and background music tracks.',
  },
  documents_digital: {
    label: 'Documents & Digital Records',
    description: 'Conversations, social posts, personal documents, links, and people profiles.',
  },
  interactive_features: {
    label: 'Interactive Features',
    description: 'Contribution form integration, Memory Companion, music, and search readiness.',
  },
  garden_3d_assets: {
    label: '3D Garden & Scene Assets',
    description: 'Memorial park flowers, remembrance candles, varieties, and community gatherings.',
  },
};

export const MENU_GROUP_LABELS: Record<MenuGroupKey, string> = {
  essential: 'Essential Views',
  saved_records: 'Saved Records',
  memorial_spaces: 'Memorial Spaces',
  reflections_care: 'Reflections & Care',
};

/** Context-specific default Under Development notices (zero invented dates or claims). */
export const DEFAULT_UNDER_DEV_NOTICES: Record<string, UnderDevelopmentNoticeConfig> = {
  default: {
    heading: 'This Section Is Being Prepared',
    message:
      'Materials for this part of the archive are still being carefully gathered, reviewed, and organized. Please explore the sections that are currently available.',
    statusLabel: 'Under Development',
    expectedDate: '',
    contactNote: '',
  },
  wall: {
    heading: 'Memory Archive Wall Is Being Prepared',
    message:
      'Photographs, conversations, stories, and keepsakes are being gathered and reviewed before being arranged on the public wall.',
    statusLabel: 'Gathering Archive Materials',
    expectedDate: '',
    contactNote: '',
  },
  timeline: {
    heading: 'Life Timeline Is Being Compiled',
    message:
      'Biographical milestones, dates, and life chapters are being carefully verified before appearing publicly in chronological order.',
    statusLabel: 'Awaiting Verified Records',
    expectedDate: '',
    contactNote: '',
  },
  companion: {
    heading: 'Memory Companion Is Not Yet Available',
    message:
      'The Memory Companion answers strictly from verified and published archive records. It will open publicly once sufficient archive materials have been approved.',
    statusLabel: 'Pending Archive Records',
    expectedDate: '',
    contactNote: '',
  },
  garden: {
    heading: 'Living Remembrance Garden Is Being Prepared',
    message:
      'The memorial park landscape, flower beds, and candle remembrance terrace are being prepared for public visitation.',
    statusLabel: 'Under Development',
    expectedDate: '',
    contactNote: '',
  },
  media: {
    heading: 'Photographs & Videos Archive Is Being Curated',
    message:
      'Images and video recordings are still being collected, organized into albums, and reviewed for privacy before publication.',
    statusLabel: 'Awaiting Media',
    expectedDate: '',
    contactNote: '',
  },
  conversations: {
    heading: 'Conversations Archive Is Being Organized',
    message:
      'Saved message threads are being reviewed for privacy and context before being made visible.',
    statusLabel: 'Under Review',
    expectedDate: '',
    contactNote: '',
  },
  voices: {
    heading: 'Voice & Audio Archive Is Being Prepared',
    message:
      'Spoken stories, family recordings, and oral histories are being gathered and transcribed before opening publicly.',
    statusLabel: 'Awaiting Audio Recordings',
    expectedDate: '',
    contactNote: '',
  },
  documents: {
    heading: 'Personal Documents Are Being Cataloged',
    message:
      'Written notes, certificates, and keepsakes are being digitized and reviewed prior to public release.',
    statusLabel: 'Under Development',
    expectedDate: '',
    contactNote: '',
  },
  museum: {
    heading: 'The Museum Is Being Curated',
    message:
      'Exhibition rooms, objects, and milestones are being arranged carefully before opening to visitors.',
    statusLabel: 'Under Development',
    expectedDate: '',
    contactNote: '',
  },
  quilt: {
    heading: 'Memory Quilt Is Waiting for Contributions',
    message:
      'Each tile in the quilt holds a word, photograph, or short remembrance shared by friends and family.',
    statusLabel: 'Gathering Tiles',
    expectedDate: '',
    contactNote: '',
  },
  legacy: {
    heading: 'Living Legacy Projects Are Being Prepared',
    message:
      'Community acts, scholarships, and ongoing initiatives in remembrance are being organized for display.',
    statusLabel: 'Under Development',
    expectedDate: '',
    contactNote: '',
  },
  table: {
    heading: 'Table of Memories Is Being Prepared',
    message:
      'Shared reflections and familiar notes gathered around the table are still being collected and reviewed.',
    statusLabel: 'Under Development',
    expectedDate: '',
    contactNote: '',
  },
  time: {
    heading: 'The Time That Continues Is Being Prepared',
    message:
      'The interactive 3D conical time spiral and chronological milestones are being calibrated prior to public display.',
    statusLabel: 'Under Development',
    expectedDate: '',
    contactNote: '',
  },
};

export function resolveNoticeForTarget(
  key: VisibilityTargetKey,
  rule?: PageVisibilityRule,
): UnderDevelopmentNoticeConfig {
  const base = DEFAULT_UNDER_DEV_NOTICES[key] || DEFAULT_UNDER_DEV_NOTICES.default;
  const custom = rule?.notice;
  return {
    heading: custom?.heading?.trim() || base.heading,
    message: custom?.message?.trim() || base.message,
    statusLabel: custom?.statusLabel?.trim() || base.statusLabel,
    expectedDate: custom?.expectedDate?.trim() || base.expectedDate,
    contactNote: custom?.contactNote?.trim() || base.contactNote,
  };
}

export const DEFAULT_MENU_ITEMS: MenuItemConfig[] = [
  {
    id: 'home',
    label: 'Home',
    shortLabel: 'Home',
    description: 'Memorial frontispiece & overview',
    group: 'essential',
    mode: 'public_demo',
    orderIndex: 1,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: true,
    showInMobileQuickNav: true,
    showInFooter: false,
  },
  {
    id: 'wall',
    label: 'Memory Wall',
    shortLabel: 'Memory Wall',
    description: 'Unified gallery of every record',
    group: 'essential',
    mode: 'published',
    orderIndex: 2,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: true,
    showInMobileQuickNav: true,
    showInFooter: true,
  },
  {
    id: 'timeline',
    label: 'Life Timeline',
    shortLabel: 'Timeline',
    description: 'Chronological biographical record',
    group: 'essential',
    mode: 'published',
    orderIndex: 3,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: true,
    showInMobileQuickNav: true,
    showInFooter: true,
  },
  {
    id: 'search',
    label: 'Search Archive',
    shortLabel: 'Search',
    description: 'Filter, keyword & random memory',
    group: 'essential',
    mode: 'published',
    orderIndex: 4,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: true,
  },
  {
    id: 'conversations',
    label: 'Conversations',
    shortLabel: 'Chats',
    description: 'Messenger, WhatsApp, Viber & SMS threads',
    group: 'saved_records',
    mode: 'published',
    orderIndex: 5,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'media',
    label: 'Media Library',
    shortLabel: 'Media',
    description: 'Albums, photographs & videos',
    group: 'saved_records',
    mode: 'published',
    orderIndex: 6,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'voices',
    label: 'Voice Archive',
    shortLabel: 'Voices',
    description: 'Recordings, stories & audio',
    group: 'saved_records',
    mode: 'published',
    orderIndex: 7,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'social',
    label: 'Social Media',
    shortLabel: 'Social',
    description: 'Facebook, Instagram & public posts',
    group: 'saved_records',
    mode: 'published',
    orderIndex: 8,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'links',
    label: 'Shared Links',
    shortLabel: 'Links',
    description: 'Articles, videos & digital footprints',
    group: 'saved_records',
    mode: 'published',
    orderIndex: 9,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'favorites',
    label: 'Music & Favorites',
    shortLabel: 'Favorites',
    description: 'Songs, films, games & interests',
    group: 'saved_records',
    mode: 'published',
    orderIndex: 10,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'places',
    label: 'Places & Travel',
    shortLabel: 'Places',
    description: 'Map, trips & familiar spots',
    group: 'saved_records',
    mode: 'published',
    orderIndex: 11,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'documents',
    label: 'Personal Documents',
    shortLabel: 'Documents',
    description: 'Education, writing & keepsakes',
    group: 'saved_records',
    mode: 'published',
    orderIndex: 12,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'people',
    label: 'People',
    shortLabel: 'People',
    description: 'Family, friends & relationships',
    group: 'saved_records',
    mode: 'published',
    orderIndex: 13,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'museum',
    label: 'The Museum',
    shortLabel: 'Museum',
    description: 'Exhibitions, rooms & objects',
    group: 'memorial_spaces',
    mode: 'published',
    orderIndex: 14,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'memories',
    label: 'Shared Memories',
    shortLabel: 'Memories',
    description: 'Written notes from others',
    group: 'memorial_spaces',
    mode: 'published',
    orderIndex: 15,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'quilt',
    label: 'Memory Quilt',
    shortLabel: 'Quilt',
    description: 'Tapestry of short remembrances',
    group: 'memorial_spaces',
    mode: 'published',
    orderIndex: 16,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: false,
  },
  {
    id: 'garden',
    label: 'Remembrance Garden',
    shortLabel: 'Garden',
    description: 'Interactive 3D park & candles',
    group: 'memorial_spaces',
    mode: 'public_demo',
    orderIndex: 17,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: true,
    showInMobileQuickNav: true,
    showInFooter: true,
  },
  {
    id: 'time',
    label: 'The Time That Continues',
    shortLabel: 'Time',
    description: 'Expanding 3D conical spiral of elapsed hours',
    group: 'memorial_spaces',
    mode: 'public_demo',
    orderIndex: 18,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: true,
    showInMobileQuickNav: true,
    showInFooter: true,
  },
  {
    id: 'legacy',
    label: 'Legacy Project',
    shortLabel: 'Legacy',
    description: 'Ongoing good acts & projects',
    group: 'memorial_spaces',
    mode: 'published',
    orderIndex: 19,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: true,
  },
  {
    id: 'table',
    label: 'Table of Memories',
    shortLabel: 'Table',
    description: 'Notes left at a familiar seat',
    group: 'memorial_spaces',
    mode: 'published',
    orderIndex: 20,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: true,
  },
  {
    id: 'reflection',
    label: 'Reflections',
    shortLabel: 'Reflections',
    description: 'Passages on life & remembrance',
    group: 'reflections_care',
    mode: 'public_demo',
    orderIndex: 21,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: true,
  },
  {
    id: 'remembered',
    label: 'A Life Remembered',
    shortLabel: 'Remembered',
    description: 'Quiet closing tribute',
    group: 'reflections_care',
    mode: 'public_demo',
    orderIndex: 22,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: true,
  },
  {
    id: 'contribute',
    label: 'Contribute Archive',
    shortLabel: 'Contribute',
    description: 'Share files via private Google Form',
    group: 'reflections_care',
    mode: 'public_demo',
    orderIndex: 23,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: true,
  },
  {
    id: 'about',
    label: 'About & Privacy',
    shortLabel: 'About',
    description: 'Purpose, consent & stewardship',
    group: 'reflections_care',
    mode: 'public_demo',
    orderIndex: 24,
    showDesktop: true,
    showMobile: true,
    showInPrimaryBar: false,
    showInMobileQuickNav: false,
    showInFooter: true,
  },
];

function makePageRule(
  key: VisibilityTargetKey,
  label: string,
  overrides: Partial<PageVisibilityRule> = {},
): PageVisibilityRule {
  return {
    key,
    label,
    kind: 'page',
    status: 'published',
    includeInDemo: false,
    allowInPrivate: false,
    emptyPolicy: 'hide',
    publicationPolicy: 'manual',
    allowAutoPublishLowRisk: false,
    showInFooter: false,
    ...overrides,
  };
}

export function createDefaultPublicVisibilityConfig(): PublicContentVisibilityConfig {
  const pages: Record<string, PageVisibilityRule> = {
    home: makePageRule('home', 'Landing Page', {
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'keep_visible',
    }),
    wall: makePageRule('wall', 'Memory Archive Wall', {
      status: 'under_development',
      includeInDemo: false,
      emptyPolicy: 'hide',
      showInFooter: true,
    }),
    timeline: makePageRule('timeline', 'Life Timeline', {
      status: 'under_development',
      includeInDemo: false,
      emptyPolicy: 'hide',
      showInFooter: true,
    }),
    search: makePageRule('search', 'Search & Discovery', {
      status: 'published',
      includeInDemo: false,
      emptyPolicy: 'hide',
      showInFooter: true,
    }),
    conversations: makePageRule('conversations', 'Conversations & Messages', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    media: makePageRule('media', 'Photographs & Videos', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    voices: makePageRule('voices', 'Voice & Audio Archive', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    social: makePageRule('social', 'Social Media Archive', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    links: makePageRule('links', 'Shared Links & Footprints', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    favorites: makePageRule('favorites', 'Music & Entertainment', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    places: makePageRule('places', 'Places & Travel', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    documents: makePageRule('documents', 'Personal Documents', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    people: makePageRule('people', 'People & Relationships', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    museum: makePageRule('museum', 'The Museum', {
      status: 'under_development',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    memories: makePageRule('memories', 'Shared Memories', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    quilt: makePageRule('quilt', 'Memory Quilt', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    garden: makePageRule('garden', 'Living Remembrance Garden', {
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'keep_visible',
      showInFooter: true,
    }),
    time: makePageRule('time', 'The Time That Continues', {
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'keep_visible',
      showInFooter: true,
    }),
    legacy: makePageRule('legacy', 'Legacy Project', {
      status: 'under_development',
      includeInDemo: false,
      emptyPolicy: 'hide',
      showInFooter: true,
    }),
    table: makePageRule('table', 'Table of Memories', {
      status: 'missing_materials',
      includeInDemo: false,
      emptyPolicy: 'hide',
      showInFooter: true,
    }),
    reflection: makePageRule('reflection', 'Reflections', {
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'hide',
      showInFooter: true,
    }),
    remembered: makePageRule('remembered', 'A Life Remembered', {
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'keep_visible',
      showInFooter: true,
    }),
    contribute: makePageRule('contribute', 'Contribute Archive', {
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'keep_visible',
      showInFooter: true,
    }),
    about: makePageRule('about', 'About & Privacy', {
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'keep_visible',
      showInFooter: true,
    }),
    admin: makePageRule('admin', 'Administrator Console', {
      status: 'published',
      includeInDemo: true,
      emptyPolicy: 'keep_visible',
    }),
    // Sub-features & Home sections
    companion: makePageRule('companion', 'Memory Companion', {
      kind: 'feature',
      status: 'under_development',
      includeInDemo: false,
      emptyPolicy: 'hide',
    }),
    candles: makePageRule('candles', 'Candle Remembrance Terrace', {
      kind: 'feature',
      parentPage: 'garden',
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'keep_visible',
    }),
    garden_expanded_districts: makePageRule('garden_expanded_districts', 'Expanded Memorial Park Districts', {
      kind: 'feature',
      parentPage: 'garden',
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'keep_visible',
    }),
    music_system: makePageRule('music_system', 'Background Music & Sound System', {
      kind: 'feature',
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'hide',
    }),
    home_hero_collage: makePageRule('home_hero_collage', 'Homepage Photograph Collage', {
      kind: 'section',
      parentPage: 'home',
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'hide',
    }),
    home_philosophy: makePageRule('home_philosophy', 'Homepage Philosophy Band', {
      kind: 'section',
      parentPage: 'home',
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'hide',
    }),
    home_dimensions_chain: makePageRule('home_dimensions_chain', 'Homepage Archive Dimensions Chain', {
      kind: 'section',
      parentPage: 'home',
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'hide',
    }),
    home_memorial_spaces: makePageRule('home_memorial_spaces', 'Homepage Memorial Spaces Links', {
      kind: 'section',
      parentPage: 'home',
      status: 'demo_preview',
      includeInDemo: true,
      emptyPolicy: 'hide',
    }),
  };

  return {
    siteMode: 'public_demo',
    hideEmptySectionsByDefault: true,
    keepTopMenuVisible: false,
    noindexUnfinishedPages: true,
    pages,
    menuItems: DEFAULT_MENU_ITEMS.map((m) => ({ ...m })),
    demoAllowedIds: {},
    strictAllowlistCollections: [],
    publishedAllowedIds: {},
  };
}

export function createDefaultVisibilityAdminState(): VisibilityAdminState {
  return {
    recordStatuses: {},
    adminNotes: {},
    lastReviewedAt: {},
  };
}

export function mergePublicVisibilityConfig(
  raw: Partial<PublicContentVisibilityConfig> | null | undefined,
): PublicContentVisibilityConfig {
  const defaults = createDefaultPublicVisibilityConfig();
  if (!raw) return defaults;

  const validMode: WebsiteVisibilityMode =
    raw.siteMode === 'development_private' ||
    raw.siteMode === 'public_demo' ||
    raw.siteMode === 'full_public' ||
    raw.siteMode === 'original'
      ? raw.siteMode
      : defaults.siteMode;

  const mergedPages: Record<string, PageVisibilityRule> = { ...defaults.pages };
  if (raw.pages && typeof raw.pages === 'object') {
    for (const [key, rule] of Object.entries(raw.pages)) {
      if (!rule || typeof rule !== 'object') continue;
      const base = defaults.pages[key] || makePageRule(key as VisibilityTargetKey, rule.label || key);
      mergedPages[key] = {
        ...base,
        ...rule,
        key: base.key,
        notice: { ...(base.notice || {}), ...(rule.notice || {}) },
      };
    }
  }

  let menuItems = defaults.menuItems;
  if (Array.isArray(raw.menuItems) && raw.menuItems.length > 0) {
    const byId = new Map<SectionId, MenuItemConfig>();
    for (const d of defaults.menuItems) byId.set(d.id, d);
    for (const m of raw.menuItems) {
      if (!m || !m.id || !byId.has(m.id)) continue;
      byId.set(m.id, { ...byId.get(m.id)!, ...m });
    }
    menuItems = Array.from(byId.values()).sort((a, b) => a.orderIndex - b.orderIndex);
  }

  const demoAllowedIds: Partial<Record<RecordCollectionKey, string[]>> = {};
  if (raw.demoAllowedIds && typeof raw.demoAllowedIds === 'object') {
    for (const [col, ids] of Object.entries(raw.demoAllowedIds)) {
      if (Array.isArray(ids)) {
        demoAllowedIds[col as RecordCollectionKey] = ids.filter((id) => typeof id === 'string' && id.trim().length > 0);
      }
    }
  }

  const publishedAllowedIds: Partial<Record<RecordCollectionKey, string[]>> = {};
  if (raw.publishedAllowedIds && typeof raw.publishedAllowedIds === 'object') {
    for (const [col, ids] of Object.entries(raw.publishedAllowedIds)) {
      if (Array.isArray(ids)) {
        publishedAllowedIds[col as RecordCollectionKey] = ids.filter((id) => typeof id === 'string' && id.trim().length > 0);
      }
    }
  }

  const strictAllowlistCollections = Array.isArray(raw.strictAllowlistCollections)
    ? (raw.strictAllowlistCollections.filter((c) => typeof c === 'string') as RecordCollectionKey[])
    : [];

  return {
    siteMode: validMode,
    hideEmptySectionsByDefault: raw.hideEmptySectionsByDefault !== false,
    keepTopMenuVisible: raw.keepTopMenuVisible === true,
    noindexUnfinishedPages: raw.noindexUnfinishedPages !== false,
    pages: mergedPages,
    menuItems,
    demoAllowedIds,
    strictAllowlistCollections,
    publishedAllowedIds,
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
  };
}

export function mergeVisibilityAdminState(
  raw: Partial<VisibilityAdminState> | null | undefined,
): VisibilityAdminState {
  const defaults = createDefaultVisibilityAdminState();
  if (!raw) return defaults;
  return {
    recordStatuses:
      raw.recordStatuses && typeof raw.recordStatuses === 'object' ? { ...raw.recordStatuses } : {},
    adminNotes: raw.adminNotes && typeof raw.adminNotes === 'object' ? { ...raw.adminNotes } : {},
    lastReviewedAt:
      raw.lastReviewedAt && typeof raw.lastReviewedAt === 'object' ? { ...raw.lastReviewedAt } : {},
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
  };
}

export function isRecordPubliclyEligible(record: unknown): boolean {
  if (!record || typeof record !== 'object') return false;
  const rec = record as Record<string, unknown>;
  if ('isPrivate' in rec && rec.isPrivate === true) return false;
  if ('isPublic' in rec && rec.isPublic === false) return false;
  if ('status' in rec && typeof rec.status === 'string') {
    return rec.status === 'approved' || rec.status === 'published' || rec.status === 'demo_preview';
  }
  if ('visibility' in rec && typeof rec.visibility === 'string') {
    return rec.visibility === 'public';
  }
  return true;
}

/**
 * Filter a single collection according to site mode, demo allowlist, strict allowlist,
 * and admin preview status. Never exposes private/draft/pending/rejected items to visitors.
 */
export function filterCollectionForVisibility<T extends { id: string }>(
  collectionKey: RecordCollectionKey,
  items: T[],
  config: PublicContentVisibilityConfig,
  options: { isAdmin?: boolean; previewAsVisitor?: boolean } = {},
): T[] {
  const safeList = Array.isArray(items) ? items : [];
  const viewAsAdmin = Boolean(options.isAdmin && !options.previewAsVisitor);
  if (viewAsAdmin) return safeList;

  // Baseline security filter — never allow private/rejected/pending records publicly.
  const eligible = safeList.filter((item) => isRecordPubliclyEligible(item));

  if (config.siteMode === 'development_private') {
    const owningPage = COLLECTION_TO_PAGE_KEY[collectionKey];
    const pageRule = owningPage ? config.pages[owningPage] : undefined;
    const isBlockedStatus =
      !pageRule ||
      pageRule.status === 'hidden' ||
      pageRule.status === 'archived' ||
      pageRule.status === 'draft' ||
      pageRule.status === 'under_development' ||
      pageRule.status === 'missing_materials' ||
      pageRule.status === 'ready_for_review';
    if (pageRule && pageRule.allowInPrivate && !isBlockedStatus) {
      if (config.strictAllowlistCollections.includes(collectionKey)) {
        const pubIds = new Set(config.publishedAllowedIds[collectionKey] || []);
        return eligible.filter((item) => pubIds.has(item.id));
      }
      return eligible;
    }
    return [];
  }

  // Original Site Mode restores all approved/public records without deleting saved demo or publish rules.
  if (config.siteMode === 'original') {
    return eligible;
  }

  if (config.siteMode === 'public_demo') {
    const demoIds = config.demoAllowedIds[collectionKey];
    // If admin explicitly selected specific demo IDs for this collection, restrict strictly to them.
    if (Array.isArray(demoIds) && demoIds.length > 0) {
      const set = new Set(demoIds);
      return eligible.filter((item) => set.has(item.id));
    }
    // Otherwise check page-level demo inclusion: if the owning page is included in Demo,
    // allow eligible records unless strict allowlisting is active.
    const owningPage = COLLECTION_TO_PAGE_KEY[collectionKey];
    const pageRule = owningPage ? config.pages[owningPage] : undefined;
    if (pageRule && pageRule.includeInDemo && (pageRule.status === 'demo_preview' || pageRule.status === 'published')) {
      if (config.strictAllowlistCollections.includes(collectionKey)) {
        const pubIds = new Set(config.publishedAllowedIds[collectionKey] || []);
        return eligible.filter((item) => pubIds.has(item.id));
      }
      return eligible;
    }
    // Special case: candles inside garden follow the 'candles' feature toggle.
    if (collectionKey === 'memorialCandles') {
      const candleRule = config.pages.candles;
      if (candleRule && candleRule.includeInDemo && (candleRule.status === 'demo_preview' || candleRule.status === 'published')) {
        return eligible;
      }
    }
    return [];
  }

  // Full Public Mode
  if (config.strictAllowlistCollections.includes(collectionKey)) {
    const pubIds = new Set(config.publishedAllowedIds[collectionKey] || []);
    return eligible.filter((item) => pubIds.has(item.id));
  }

  return eligible;
}

export const COLLECTION_TO_PAGE_KEY: Record<RecordCollectionKey, VisibilityTargetKey> = {
  memories: 'memories',
  mediaItems: 'media',
  audioRecordings: 'voices',
  conversations: 'conversations',
  socialPosts: 'social',
  sharedLinks: 'links',
  favorites: 'favorites',
  places: 'places',
  documents: 'documents',
  people: 'people',
  museumRooms: 'museum',
  museumItems: 'museum',
  quiltTiles: 'quilt',
  gardenPlants: 'garden',
  gardenEvents: 'garden',
  memorialCandles: 'candles',
  legacyInitiatives: 'legacy',
  tableEntries: 'table',
  reflections: 'reflection',
  lifeEvents: 'timeline',
};

/**
 * Check whether an archive section currently has zero publicly visible content.
 * Non-record utility pages (home, about, contribute, admin, search, remembered) return false
 * so they aren't mistakenly treated as empty collections.
 */
export function isSectionEffectivelyEmpty(
  sectionId: SectionId,
  data: MemorialArchiveData,
  lifeEventsCount = 0,
): boolean {
  switch (sectionId) {
    case 'conversations':
      return data.conversations.length === 0;
    case 'media':
      return data.mediaItems.length === 0;
    case 'voices':
      return data.audioRecordings.length === 0;
    case 'social':
      return data.socialPosts.length === 0;
    case 'links':
      return data.sharedLinks.length === 0;
    case 'favorites':
      return data.favorites.length === 0;
    case 'places':
      return data.places.length === 0;
    case 'documents':
      return data.documents.length === 0;
    case 'people':
      return data.people.length === 0;
    case 'museum':
      return data.museumItems.length === 0;
    case 'memories':
      return data.memories.length === 0;
    case 'quilt':
      return data.quiltTiles.length === 0;
    case 'legacy':
      return data.legacyInitiatives.length === 0;
    case 'table':
      return data.tableEntries.length === 0;
    case 'reflection':
      return data.reflections.length === 0;
    case 'timeline':
      return lifeEventsCount === 0;
    case 'wall': {
      const total =
        data.conversations.length +
        data.mediaItems.length +
        data.audioRecordings.length +
        data.socialPosts.length +
        data.sharedLinks.length +
        data.favorites.length +
        data.places.length +
        data.documents.length +
        data.people.length +
        data.memories.length +
        data.museumItems.length +
        data.quiltTiles.length +
        data.tableEntries.length;
      return total === 0;
    }
    case 'search': {
      const total =
        data.conversations.length +
        data.mediaItems.length +
        data.audioRecordings.length +
        data.socialPosts.length +
        data.sharedLinks.length +
        data.favorites.length +
        data.places.length +
        data.documents.length +
        data.people.length +
        data.memories.length +
        data.museumItems.length +
        data.tableEntries.length;
      return total === 0;
    }
    case 'garden':
    case 'time':
      // The interactive 3D memorial park and conical time visualization are always explorable.
      return false;
    case 'home':
    case 'about':
    case 'contribute':
    case 'remembered':
    case 'admin':
    default:
      return false;
  }
}

export function getSectionPublicRecordCount(
  sectionId: SectionId,
  data: MemorialArchiveData,
  lifeEventsCount = 0,
): number {
  switch (sectionId) {
    case 'conversations':
      return data.conversations.length;
    case 'media':
      return data.mediaItems.length;
    case 'voices':
      return data.audioRecordings.length;
    case 'social':
      return data.socialPosts.length;
    case 'links':
      return data.sharedLinks.length;
    case 'favorites':
      return data.favorites.length;
    case 'places':
      return data.places.length;
    case 'documents':
      return data.documents.length;
    case 'people':
      return data.people.length;
    case 'museum':
      return data.museumItems.length;
    case 'memories':
      return data.memories.length;
    case 'quilt':
      return data.quiltTiles.length;
    case 'garden':
      return data.gardenPlants.length + (data.memorialCandles?.length || 0);
    case 'legacy':
      return data.legacyInitiatives.length;
    case 'table':
      return data.tableEntries.length;
    case 'reflection':
      return data.reflections.length;
    case 'timeline':
      return lifeEventsCount;
    case 'wall':
    case 'search':
      return (
        data.conversations.length +
        data.mediaItems.length +
        data.audioRecordings.length +
        data.socialPosts.length +
        data.sharedLinks.length +
        data.favorites.length +
        data.places.length +
        data.documents.length +
        data.people.length +
        data.memories.length +
        data.museumItems.length +
        data.quiltTiles.length +
        data.tableEntries.length
      );
    default:
      return 0;
  }
}

/**
 * Central public content resolver. Returns a filtered clone of MemorialArchiveData
 * safe to pass to public components, HomeSection, Memory Wall, Search, and Memory Companion.
 */
export function resolvePublicArchiveView(
  rawArchive: MemorialArchiveData,
  config: PublicContentVisibilityConfig,
  options: { isAdmin?: boolean; previewAsVisitor?: boolean } = {},
): MemorialArchiveData {
  const viewAsAdmin = Boolean(options.isAdmin && !options.previewAsVisitor);
  if (viewAsAdmin) return rawArchive;

  const filterIfPageActive = <T extends { id: string }>(
    col: RecordCollectionKey,
    items: T[],
  ): T[] => {
    if (config.siteMode === 'original') {
      return filterCollectionForVisibility(col, items, config, options);
    }
    const owningPage = COLLECTION_TO_PAGE_KEY[col];
    const rule = config.pages[owningPage];
    const menuItem = config.menuItems.find((m) => m.id === owningPage);
    if (
      menuItem &&
      (menuItem.mode === 'hidden' ||
        menuItem.mode === 'preview_only' ||
        menuItem.mode === 'under_development')
    ) {
      return [];
    }
    // Never leak items from explicitly hidden/archived/draft/under-development pages
    // into wall, search, random memory, or companion retrieval.
    if (rule) {
      const blocked =
        rule.status === 'hidden' ||
        rule.status === 'archived' ||
        rule.status === 'draft' ||
        rule.status === 'under_development' ||
        rule.status === 'missing_materials' ||
        rule.status === 'ready_for_review';
      if (blocked) return [];
    }
    return filterCollectionForVisibility(col, items, config, options);
  };

  const rooms = filterIfPageActive('museumRooms', rawArchive.rooms);
  const museumItems = filterIfPageActive('museumItems', rawArchive.museumItems);
  const allowedRoomIds = new Set(rooms.map((r) => r.id));
  const filteredMuseumItems =
    rooms.length > 0 ? museumItems.filter((it) => !it.roomId || allowedRoomIds.has(it.roomId)) : [];

  const filteredArchive: MemorialArchiveData = {
    ...rawArchive,
    rooms,
    museumItems: filteredMuseumItems,
    audioRecordings: filterIfPageActive('audioRecordings', rawArchive.audioRecordings),
    memories: filterIfPageActive('memories', rawArchive.memories),
    quiltTiles: filterIfPageActive('quiltTiles', rawArchive.quiltTiles),
    gardenPlants: filterIfPageActive('gardenPlants', rawArchive.gardenPlants),
    gardenEvents: filterIfPageActive('gardenEvents', rawArchive.gardenEvents),
    memorialCandles: filterIfPageActive('memorialCandles', rawArchive.memorialCandles || []),
    legacyInitiatives: filterIfPageActive('legacyInitiatives', rawArchive.legacyInitiatives),
    tableEntries: filterIfPageActive('tableEntries', rawArchive.tableEntries),
    reflections: filterIfPageActive('reflections', rawArchive.reflections),
    conversations: filterIfPageActive('conversations', rawArchive.conversations),
    socialPosts: filterIfPageActive('socialPosts', rawArchive.socialPosts),
    sharedLinks: filterIfPageActive('sharedLinks', rawArchive.sharedLinks),
    mediaItems: filterIfPageActive('mediaItems', rawArchive.mediaItems),
    favorites: filterIfPageActive('favorites', rawArchive.favorites),
    places: filterIfPageActive('places', rawArchive.places),
    documents: filterIfPageActive('documents', rawArchive.documents),
    people: filterIfPageActive('people', rawArchive.people),
  };

  // Strip memory links pointing to excluded keys so no dangling/hidden record references leak.
  if (Array.isArray(rawArchive.memoryLinks) && rawArchive.memoryLinks.length > 0) {
    const validKeys = new Set<string>();
    filteredArchive.conversations.forEach((x) => validKeys.add(`conversation:${x.id}`));
    filteredArchive.mediaItems.forEach((x) => validKeys.add(`media:${x.id}`));
    filteredArchive.audioRecordings.forEach((x) => validKeys.add(`audio:${x.id}`));
    filteredArchive.socialPosts.forEach((x) => validKeys.add(`social:${x.id}`));
    filteredArchive.sharedLinks.forEach((x) => validKeys.add(`link:${x.id}`));
    filteredArchive.favorites.forEach((x) => validKeys.add(`favorite:${x.id}`));
    filteredArchive.places.forEach((x) => validKeys.add(`place:${x.id}`));
    filteredArchive.documents.forEach((x) => validKeys.add(`document:${x.id}`));
    filteredArchive.people.forEach((x) => validKeys.add(`person:${x.id}`));
    filteredArchive.museumItems.forEach((x) => validKeys.add(`museum:${x.id}`));
    filteredArchive.memories.forEach((x) => validKeys.add(`memory:${x.id}`));
    filteredArchive.tableEntries.forEach((x) => validKeys.add(`table:${x.id}`));
    filteredArchive.memoryLinks = rawArchive.memoryLinks.filter(
      (lnk) => validKeys.has(lnk.sourceKey) && validKeys.has(lnk.targetKey),
    );
  }

  // Gate music system visibility
  const musicRule = config.pages.music_system;
  const musicVisible = isFeatureVisible('music_system', config, options);
  if (!musicVisible && musicRule) {
    filteredArchive.pageMusicSettings = [];
    filteredArchive.audioAssets = [];
    filteredArchive.youtubeMusicTracks = [];
  }

  return filteredArchive;
}

export function resolvePublicLifeEvents(
  events: LifeEvent[],
  config: PublicContentVisibilityConfig,
  options: { isAdmin?: boolean; previewAsVisitor?: boolean } = {},
): LifeEvent[] {
  const viewAsAdmin = Boolean(options.isAdmin && !options.previewAsVisitor);
  if (viewAsAdmin) return events;
  if (config.siteMode === 'original') {
    return filterCollectionForVisibility('lifeEvents', events, config, options);
  }
  const timelineMenu = config.menuItems.find((m) => m.id === 'timeline');
  if (
    timelineMenu &&
    (timelineMenu.mode === 'hidden' ||
      timelineMenu.mode === 'preview_only' ||
      timelineMenu.mode === 'under_development')
  ) {
    return [];
  }
  const rule = config.pages.timeline;
  if (
    rule &&
    (rule.status === 'hidden' ||
      rule.status === 'archived' ||
      rule.status === 'draft' ||
      rule.status === 'under_development' ||
      rule.status === 'missing_materials' ||
      rule.status === 'ready_for_review')
  ) {
    return [];
  }
  return filterCollectionForVisibility('lifeEvents', events, config, options);
}

export function isFeatureVisible(
  key: VisibilityTargetKey,
  config: PublicContentVisibilityConfig,
  options: { isAdmin?: boolean; previewAsVisitor?: boolean } = {},
): boolean {
  const viewAsAdmin = Boolean(options.isAdmin && !options.previewAsVisitor);
  if (viewAsAdmin) return true;
  if (config.siteMode === 'original') return true;
  const rule = config.pages[key];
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
  if (config.siteMode === 'development_private') return Boolean(rule.allowInPrivate);
  if (config.siteMode === 'public_demo') {
    return rule.includeInDemo && (rule.status === 'demo_preview' || rule.status === 'published');
  }
  return rule.status === 'published' || rule.status === 'demo_preview';
}

export function evaluatePageAccess(
  sectionId: SectionId,
  data: MemorialArchiveData,
  config: PublicContentVisibilityConfig,
  options: { isAdmin?: boolean; previewAsVisitor?: boolean; lifeEventsCount?: number } = {},
): PageAccessDecision {
  const isPreview = Boolean(options.isAdmin && options.previewAsVisitor);
  const viewAsAdmin = Boolean(options.isAdmin && !options.previewAsVisitor);

  // Admin panel is always reachable so admins can never lock themselves out.
  if (sectionId === 'admin') {
    return { access: 'allow', showDemoBadge: false, isPreview: false };
  }

  // Real admin (not previewing as visitor) sees full workspace.
  if (viewAsAdmin) {
    return { access: 'allow', showDemoBadge: false, isPreview: false };
  }

  if (config.siteMode === 'original') {
    return { access: 'allow', showDemoBadge: false, isPreview };
  }

  const rule = config.pages[sectionId];
  const menuItem = config.menuItems.find((m) => m.id === sectionId);
  const notice = resolveNoticeForTarget(sectionId, rule);
  const hasCustomLabel = Boolean(rule?.notice?.statusLabel?.trim());

  const withFallbackLabel = (fallback: string): UnderDevelopmentNoticeConfig => ({
    ...notice,
    statusLabel: hasCustomLabel ? notice.statusLabel : fallback,
  });

  // Development / Private mode keeps non-admin pages behind a private preparation notice
  // unless the admin explicitly opted that page in with allowInPrivate.
  if (config.siteMode === 'development_private' && !rule?.allowInPrivate) {
    if (sectionId === 'home') {
      return {
        access: 'under_development',
        notice: {
          heading: 'This Archive Is Under Private Preparation',
          message:
            'A Life, Preserved is currently in private development while materials are being gathered, verified, and organized. Please check back later.',
          statusLabel: 'Private Preparation',
          expectedDate: '',
          contactNote: notice.contactNote,
        },
        isPreview,
      };
    }
    return {
      access: 'under_development',
      notice: withFallbackLabel('Private Preparation'),
      isPreview,
    };
  }

  if (menuItem && (menuItem.mode === 'hidden' || menuItem.mode === 'preview_only')) {
    return { access: 'hidden', notice: withFallbackLabel('Unavailable'), isPreview };
  }

  if (menuItem && menuItem.mode === 'under_development') {
    return { access: 'under_development', notice, isPreview };
  }

  if (!rule) {
    return { access: 'hidden', notice: withFallbackLabel('Unavailable'), isPreview };
  }

  if (rule.status === 'under_development') {
    return { access: 'under_development', notice, isPreview };
  }

  if (rule.status === 'hidden' || rule.status === 'archived') {
    return { access: 'hidden', notice: withFallbackLabel('Unavailable'), isPreview };
  }

  if (rule.status === 'draft' || rule.status === 'ready_for_review') {
    return { access: 'hidden', notice: withFallbackLabel('In Preparation'), isPreview };
  }

  if (rule.status === 'missing_materials') {
    return {
      access: 'under_development',
      notice: withFallbackLabel('Missing Materials'),
      isPreview,
    };
  }

  if (config.siteMode === 'public_demo') {
    if (!rule.includeInDemo || (rule.status !== 'demo_preview' && rule.status !== 'published')) {
      return {
        access: 'hidden',
        notice: withFallbackLabel('Not in Public Demo'),
        isPreview,
      };
    }
  }

  // Empty-section handling
  const isEmpty = isSectionEffectivelyEmpty(sectionId, data, options.lifeEventsCount || 0);
  if (isEmpty && config.hideEmptySectionsByDefault && rule.emptyPolicy === 'hide') {
    return {
      access: 'under_development',
      notice: withFallbackLabel('Awaiting Archive Materials'),
      isPreview,
    };
  }

  return {
    access: 'allow',
    showDemoBadge: config.siteMode === 'public_demo' && sectionId !== 'home',
    isPreview,
  };
}

export function resolveNavigationMenu(
  data: MemorialArchiveData,
  config: PublicContentVisibilityConfig,
  readiness: SiteReadinessSummary | null,
  options: { isAdmin?: boolean; previewAsVisitor?: boolean; lifeEventsCount?: number } = {},
): ResolvedMenuItem[] {
  const viewAsAdmin = Boolean(options.isAdmin && !options.previewAsVisitor);

  return [...config.menuItems]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((item): ResolvedMenuItem => {
      const pageRule = config.pages[item.id];
      const report = readiness?.pages[item.id];
      const recordCount = getSectionPublicRecordCount(item.id, data, options.lifeEventsCount || 0);
      const isEmpty = isSectionEffectivelyEmpty(item.id, data, options.lifeEventsCount || 0);
      const level: ComputedReadinessLevel = report?.readiness || (isEmpty ? 'missing_materials' : 'ready');

      if (viewAsAdmin) {
        const badge: ResolvedMenuItem['effectiveBadge'] =
          item.mode === 'hidden' || pageRule?.status === 'hidden'
            ? 'Hidden'
            : pageRule?.status === 'under_development' || item.mode === 'under_development'
              ? 'In Progress'
              : config.siteMode === 'public_demo' && pageRule?.includeInDemo
                ? 'Demo'
                : item.mode === 'preview_only'
                  ? 'Admin Preview'
                  : undefined;
        return {
          ...item,
          effectiveAction: 'open',
          effectiveBadge: badge,
          readiness: level,
          recordCount,
        };
      }

      if (config.siteMode === 'original') {
        return {
          ...item,
          effectiveAction: 'open',
          effectiveBadge: undefined,
          readiness: level,
          recordCount,
        };
      }

      // Public visitor or Admin Previewing as Visitor
      if (item.mode === 'hidden' || item.mode === 'preview_only') {
        return { ...item, effectiveAction: 'hide', readiness: level, recordCount };
      }

      const keepVisible = Boolean(config.keepTopMenuVisible);

      // Single source of truth: menu state always follows the active site mode + evaluatePageAccess.
      const access = evaluatePageAccess(item.id, data, config, options);

      if (config.siteMode === 'development_private' && item.id === 'home' && !pageRule?.allowInPrivate) {
        return { ...item, effectiveAction: 'open', readiness: level, recordCount };
      }

      if (access.access === 'allow') {
        if (config.siteMode === 'public_demo') {
          const demoAllowed =
            item.mode === 'public_demo' ||
            Boolean(pageRule?.includeInDemo && (pageRule.status === 'demo_preview' || pageRule.status === 'published'));
          if (!demoAllowed) {
            return keepVisible
              ? {
                  ...item,
                  effectiveAction: 'under_development',
                  effectiveBadge: 'In Progress',
                  readiness: level,
                  recordCount,
                }
              : { ...item, effectiveAction: 'hide', readiness: level, recordCount };
          }
        }

        return {
          ...item,
          effectiveAction: 'open',
          effectiveBadge: access.showDemoBadge && item.id !== 'home' ? 'Demo' : undefined,
          readiness: level,
          recordCount,
        };
      }

      // Restricted by active site mode, page status, or menu mode.
      // Keeping the heading visible ONLY shows the menu label (+ Soon) and NEVER grants content access.
      if (
        keepVisible ||
        item.mode === 'under_development' ||
        (config.siteMode !== 'development_private' && pageRule?.status === 'under_development')
      ) {
        return {
          ...item,
          effectiveAction: 'under_development',
          effectiveBadge: 'In Progress',
          readiness: level,
          recordCount,
        };
      }

      return { ...item, effectiveAction: 'hide', readiness: level, recordCount };
    })
    .filter((item) => item.effectiveAction !== 'hide');
}

export function resolveFooterLinks(menu: ResolvedMenuItem[]): ResolvedMenuItem[] {
  return menu.filter((m) => m.showInFooter && m.effectiveAction !== 'hide');
}

/**
 * Automatic Content Readiness Engine.
 * Inspects real archive records, required vs. optional assets, and configuration status.
 */
export function analyzeContentReadiness(
  archive: MemorialArchiveData,
  lifeEvents: LifeEvent[],
  state: CombinedVisibilityState,
): SiteReadinessSummary {
  const { publicConfig, adminState } = state;
  const missingMaterials: MissingMaterialItem[] = [];
  const pages: Record<string, PageReadinessReport> = {};

  const pushMissing = (item: Omit<MissingMaterialItem, 'id'>) => {
    const id = `${item.pageKey}:${item.group}:${item.description.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 42)}`;
    missingMaterials.push({ ...item, id });
    return id;
  };

  const countSplit = <T,>(items: T[]) => {
    let pub = 0;
    let priv = 0;
    for (const it of items) {
      if (isRecordPubliclyEligible(it)) pub += 1;
      else priv += 1;
    }
    return { total: items.length, pub, priv };
  };

  const buildReport = (
    key: VisibilityTargetKey,
    totalRecords: number,
    publicRecords: number,
    pendingOrPrivateRecords: number,
    items: MissingMaterialItem[],
    isUtilityAlwaysReady = false,
  ) => {
    const rule = publicConfig.pages[key] || makePageRule(key, key);
    const missingRequiredCount = items.filter((m) => m.required && m.status !== 'ready').length;
    const missingOptionalCount = items.filter((m) => !m.required && m.status !== 'ready').length;

    const hasUnconfigured = items.some((m) => m.status === 'unconfigured' && m.required);
    let readiness: ComputedReadinessLevel = 'ready';
    if (hasUnconfigured) {
      readiness = 'not_configured';
    } else if (missingRequiredCount > 0) {
      readiness = publicRecords > 0 || isUtilityAlwaysReady ? 'partial' : 'missing_materials';
    } else if (missingOptionalCount > 0 && !isUtilityAlwaysReady && publicRecords === 0) {
      readiness = 'partial';
    }

    let effectivePublicVisibility: PageReadinessReport['effectivePublicVisibility'] = 'hidden';
    let reason = '';

    if (publicConfig.siteMode === 'original') {
      effectivePublicVisibility = 'visible';
      reason = 'Original mode — shown as originally built.';
    } else if (publicConfig.siteMode === 'development_private' && !rule.allowInPrivate) {
      effectivePublicVisibility = key === 'home' ? 'under_development' : 'hidden';
      reason = 'Site is in Development / Private Mode.';
    } else if (rule.status === 'under_development') {
      effectivePublicVisibility = 'under_development';
      reason = 'Explicitly set to Under Development notice.';
    } else if (
      rule.status === 'hidden' ||
      rule.status === 'archived' ||
      rule.status === 'draft' ||
      rule.status === 'ready_for_review'
    ) {
      effectivePublicVisibility = 'hidden';
      reason = `Status is ${PUBLICATION_STATUS_META[rule.status].label}.`;
    } else if (rule.status === 'missing_materials') {
      effectivePublicVisibility = 'hidden';
      reason = 'Missing required content or media.';
    } else if (publicConfig.siteMode === 'public_demo' && !rule.includeInDemo) {
      effectivePublicVisibility = 'hidden';
      reason = 'Not selected for Public Demo Mode.';
    } else if (
      !isUtilityAlwaysReady &&
      totalRecords > -1 &&
      publicRecords === 0 &&
      rule.emptyPolicy === 'hide' &&
      publicConfig.hideEmptySectionsByDefault
    ) {
      effectivePublicVisibility = 'hidden';
      reason = 'Auto-hidden because no public records exist yet.';
    } else {
      effectivePublicVisibility = 'visible';
      reason =
        publicConfig.siteMode === 'public_demo'
          ? 'Included in Public Demo Mode.'
          : publicConfig.siteMode === 'development_private'
            ? 'Allowed in Private Mode.'
            : 'Published and publicly visible.';
    }

    const suggestedStatus: PublicationStatus =
      readiness === 'missing_materials'
        ? 'missing_materials'
        : readiness === 'not_configured'
          ? 'under_development'
          : publicRecords > 0 && pendingOrPrivateRecords === 0
            ? rule.status === 'published' || rule.status === 'demo_preview'
              ? rule.status
              : 'ready_for_review'
            : rule.status;

    pages[key] = {
      key,
      label: rule.label,
      kind: rule.kind,
      readiness,
      totalRecords,
      publicRecords,
      pendingOrPrivateRecords,
      missingRequiredCount,
      missingOptionalCount,
      effectivePublicVisibility,
      reason,
      suggestedStatus,
      missingItems: items,
    };
  };

  // --- Home & Profile ---
  {
    const items: MissingMaterialItem[] = [];
    const hasPortrait = Boolean(archive.config.portraitUrl?.trim());
    const hasBio = Boolean(archive.config.biography?.trim() && archive.config.biography.trim().length > 40);
    const hasPhilosophy = Boolean(archive.config.centralPhilosophy?.trim());
    const hasDates = Boolean(archive.config.lifeDatesLabel?.trim());

    if (!hasPortrait) {
      const id = pushMissing({
        pageKey: 'home',
        pageLabel: 'Landing Page',
        group: 'photos_images',
        description: 'Portrait / frontispiece photograph is missing',
        required: true,
        priority: 'high',
        status: 'missing',
        suggestedAction: 'Upload a verified portrait photograph in Profile & Writing.',
        adminTab: 'profile',
        countCurrent: 0,
        countTarget: 1,
      });
      items.push(missingMaterials.find((m) => m.id === id)!);
    }
    if (!hasBio) {
      const id = pushMissing({
        pageKey: 'about',
        pageLabel: 'About & Privacy',
        group: 'text_records',
        description: 'Verified biography narrative is empty or incomplete',
        required: false,
        priority: 'medium',
        status: 'partial',
        suggestedAction: 'Add verified biographical notes in Profile & Writing.',
        adminTab: 'profile',
        countCurrent: archive.config.biography?.trim().length || 0,
        countTarget: 1,
      });
      items.push(missingMaterials.find((m) => m.id === id)!);
    }
    if (!hasPhilosophy) {
      const id = pushMissing({
        pageKey: 'home_philosophy',
        pageLabel: 'Homepage Philosophy Band',
        group: 'text_records',
        description: 'Central philosophy quote is empty',
        required: false,
        priority: 'low',
        status: 'missing',
        suggestedAction: 'Add a short editorial philosophy quote in Profile & Writing.',
        adminTab: 'profile',
        countCurrent: 0,
        countTarget: 1,
      });
      items.push(missingMaterials.find((m) => m.id === id)!);
    }
    if (!hasDates) {
      const id = pushMissing({
        pageKey: 'home',
        pageLabel: 'Landing Page',
        group: 'text_records',
        description: 'Life dates label has not been entered',
        required: false,
        priority: 'low',
        status: 'missing',
        suggestedAction: 'Add life dates where appropriate in Profile & Writing.',
        adminTab: 'profile',
        countCurrent: 0,
        countTarget: 1,
      });
      items.push(missingMaterials.find((m) => m.id === id)!);
    }

    buildReport('home', hasPortrait ? 1 : 0, hasPortrait ? 1 : 0, 0, items.filter((i) => i.pageKey === 'home'), true);
    buildReport('home_hero_collage', hasPortrait ? 1 : 0, hasPortrait ? 1 : 0, 0, [], true);
    buildReport('home_philosophy', hasPhilosophy ? 1 : 0, hasPhilosophy ? 1 : 0, 0, items.filter((i) => i.pageKey === 'home_philosophy'), hasPhilosophy);
    buildReport('home_memorial_spaces', 1, 1, 0, [], true);
    buildReport('about', hasBio ? 1 : 0, hasBio ? 1 : 0, 0, items.filter((i) => i.pageKey === 'about'), true);
    buildReport('remembered', archive.config.closingMessage?.trim() ? 1 : 0, archive.config.closingMessage?.trim() ? 1 : 0, 0, [], true);
  }

  // --- Record-based archive collections ---
  const auditCollection = (
    pageKey: VisibilityTargetKey,
    pageLabel: string,
    group: MissingMaterialGroup,
    rawItems: unknown[],
    adminTab: string,
    missingDesc: string,
    suggestedAction: string,
    priority: MissingMaterialItem['priority'] = 'medium',
    extraCheck?: () => MissingMaterialItem[],
  ) => {
    const split = countSplit(rawItems);
    const items: MissingMaterialItem[] = [];
    if (split.pub === 0) {
      const id = pushMissing({
        pageKey,
        pageLabel,
        group,
        description: missingDesc,
        required: true,
        priority,
        status: split.priv > 0 ? 'partial' : 'missing',
        suggestedAction:
          split.priv > 0
            ? `${split.priv} record(s) exist privately or pending review — approve to publish.`
            : suggestedAction,
        adminTab,
        countCurrent: split.pub,
        countTarget: 1,
      });
      items.push(missingMaterials.find((m) => m.id === id)!);
    }
    if (extraCheck) {
      items.push(...extraCheck());
    }
    buildReport(pageKey, split.total, split.pub, split.priv, items);
    return split;
  };

  const convSplit = auditCollection(
    'conversations',
    'Conversations & Messages',
    'documents_digital',
    archive.conversations,
    'archive',
    'No approved conversation threads uploaded yet',
    'Import Messenger, WhatsApp, Viber, or SMS exports in Archive & Importers.',
    'medium',
  );

  const mediaSplit = auditCollection(
    'media',
    'Photographs & Videos',
    'photos_images',
    archive.mediaItems,
    'archive',
    'No approved photographs or videos in the Media Library yet',
    'Upload or import verified photos and videos in Archive & Importers.',
    'high',
    () => {
      const list: MissingMaterialItem[] = [];
      const missingUrl = archive.mediaItems.filter((m) => !m.mediaUrl?.trim()).length;
      if (missingUrl > 0) {
        const id = pushMissing({
          pageKey: 'media',
          pageLabel: 'Photographs & Videos',
          group: 'photos_images',
          description: `${missingUrl} media item(s) are missing a file URL`,
          required: true,
          priority: 'high',
          status: 'partial',
          suggestedAction: 'Add valid photo/video links or remove incomplete entries.',
          adminTab: 'archive',
          countCurrent: archive.mediaItems.length - missingUrl,
          countTarget: archive.mediaItems.length,
        });
        list.push(missingMaterials.find((m) => m.id === id)!);
      }
      return list;
    },
  );

  const voiceSplit = auditCollection(
    'voices',
    'Voice & Audio Archive',
    'video_audio',
    archive.audioRecordings,
    'audio',
    'No approved voice or audio recordings available yet',
    'Add spoken stories or audio recordings in Voice Archive.',
    'medium',
    () => {
      const list: MissingMaterialItem[] = [];
      const missingAudio = archive.audioRecordings.filter((a) => !a.audioUrl?.trim()).length;
      if (missingAudio > 0) {
        const id = pushMissing({
          pageKey: 'voices',
          pageLabel: 'Voice & Audio Archive',
          group: 'video_audio',
          description: `${missingAudio} voice recording(s) are missing an audio URL`,
          required: true,
          priority: 'high',
          status: 'partial',
          suggestedAction: 'Attach an audio URL or recording file in Voice Archive.',
          adminTab: 'audio',
          countCurrent: archive.audioRecordings.length - missingAudio,
          countTarget: archive.audioRecordings.length,
        });
        list.push(missingMaterials.find((m) => m.id === id)!);
      }
      return list;
    },
  );

  const socialSplit = auditCollection(
    'social',
    'Social Media Archive',
    'documents_digital',
    archive.socialPosts,
    'archive',
    'No approved social media posts archived yet',
    'Add saved posts and captions in Archive & Importers.',
    'low',
  );

  const linksSplit = auditCollection(
    'links',
    'Shared Links & Footprints',
    'documents_digital',
    archive.sharedLinks,
    'archive',
    'No approved shared links recorded yet',
    'Add shared articles, videos, or digital footprints in Archive & Importers.',
    'low',
  );

  const favSplit = auditCollection(
    'favorites',
    'Music & Entertainment',
    'text_records',
    archive.favorites,
    'archive',
    'No approved songs, films, or favorites saved yet',
    'Record favorite songs, films, and interests in Archive & Importers.',
    'low',
  );

  const placesSplit = auditCollection(
    'places',
    'Places & Travel',
    'text_records',
    archive.places,
    'archive',
    'No approved places or travel memories added yet',
    'Add meaningful addresses and travel memories in Archive & Importers.',
    'low',
  );

  const docsSplit = auditCollection(
    'documents',
    'Personal Documents',
    'documents_digital',
    archive.documents,
    'archive',
    'No approved personal documents or keepsakes added yet',
    'Add letters, certificates, or notes in Archive & Importers.',
    'medium',
  );

  const peopleSplit = auditCollection(
    'people',
    'People & Relationships',
    'documents_digital',
    archive.people,
    'archive',
    'No approved people profiles added yet',
    'Add family, friends, and relationship profiles in Archive & Importers.',
    'medium',
  );

  const museumSplit = auditCollection(
    'museum',
    'The Museum',
    'text_records',
    archive.museumItems,
    'museum',
    'No curated museum exhibits have been added yet',
    'Add milestones, objects, and photographs in Museum & Photos.',
    'medium',
  );

  const memSplit = auditCollection(
    'memories',
    'Shared Memories',
    'text_records',
    archive.memories,
    'moderation',
    'No approved written memories from others yet',
    'Import personal memories or approve visitor stories in Memory Moderation.',
    'high',
  );

  const quiltSplit = auditCollection(
    'quilt',
    'Memory Quilt',
    'photos_images',
    archive.quiltTiles,
    'quilt',
    'No approved memory quilt tiles yet',
    'Add or approve quilt tiles in Quilt Manager.',
    'low',
  );

  const legacySplit = auditCollection(
    'legacy',
    'Legacy Project',
    'text_records',
    archive.legacyInitiatives,
    'legacy',
    'No legacy initiatives or projects published yet',
    'Create community initiatives in Legacy & Volunteers.',
    'low',
  );

  const tableSplit = auditCollection(
    'table',
    'Table of Memories',
    'text_records',
    archive.tableEntries,
    'moderation',
    'No approved Table of Memories entries yet',
    'Review or add notes in Memory Moderation.',
    'low',
  );

  auditCollection(
    'reflection',
    'Reflections',
    'text_records',
    archive.reflections,
    'reflections',
    'No reflection passages published yet',
    'Add curated passages in Reflections.',
    'low',
  );

  const timelineSplit = auditCollection(
    'timeline',
    'Life Timeline',
    'text_records',
    lifeEvents,
    'archive',
    'No verified biographical timeline events added yet',
    'Open Life Timeline as administrator to add verified events and chapters.',
    'high',
  );

  // --- Garden & Candles ---
  {
    const plantSplit = countSplit(archive.gardenPlants);
    const candleSplit = countSplit(archive.memorialCandles || []);
    const eventSplit = countSplit(archive.gardenEvents);
    const gMissing: MissingMaterialItem[] = [];
    if (plantSplit.pub === 0) {
      const id = pushMissing({
        pageKey: 'garden',
        pageLabel: 'Living Remembrance Garden',
        group: 'garden_3d_assets',
        description: 'No visitor flower dedications planted yet (3D park itself is ready)',
        required: false,
        priority: 'low',
        status: 'partial',
        suggestedAction: 'The 3D memorial park is explorable; flower beds fill as visitors plant dedications.',
        adminTab: 'garden',
        countCurrent: 0,
        countTarget: 1,
      });
      gMissing.push(missingMaterials.find((m) => m.id === id)!);
    }
    if (candleSplit.pub === 0) {
      const id = pushMissing({
        pageKey: 'candles',
        pageLabel: 'Candle Remembrance Terrace',
        group: 'garden_3d_assets',
        description: 'No remembrance candles lit yet (terrace is active and ready)',
        required: false,
        priority: 'low',
        status: 'partial',
        suggestedAction: 'The candle terrace is open for visitors to light remembrance candles.',
        adminTab: 'garden',
        countCurrent: 0,
        countTarget: 1,
      });
      gMissing.push(missingMaterials.find((m) => m.id === id)!);
    }
    buildReport(
      'garden',
      plantSplit.total + eventSplit.total,
      plantSplit.pub + eventSplit.pub,
      plantSplit.priv + eventSplit.priv,
      gMissing.filter((m) => m.pageKey === 'garden'),
      true,
    );
    buildReport(
      'candles',
      candleSplit.total,
      candleSplit.pub,
      candleSplit.priv,
      gMissing.filter((m) => m.pageKey === 'candles'),
      true,
    );
    buildReport('garden_expanded_districts', 1, 1, 0, [], true);
    buildReport('time', 1, 1, 0, [], true);
  }

  // --- Aggregate Wall & Search ---
  const totalContentPub =
    convSplit.pub +
    mediaSplit.pub +
    voiceSplit.pub +
    socialSplit.pub +
    linksSplit.pub +
    favSplit.pub +
    placesSplit.pub +
    docsSplit.pub +
    peopleSplit.pub +
    museumSplit.pub +
    memSplit.pub +
    quiltSplit.pub +
    tableSplit.pub;
  const totalContentAll =
    convSplit.total +
    mediaSplit.total +
    voiceSplit.total +
    socialSplit.total +
    linksSplit.total +
    favSplit.total +
    placesSplit.total +
    docsSplit.total +
    peopleSplit.total +
    museumSplit.total +
    memSplit.total +
    quiltSplit.total +
    tableSplit.total;
  const totalContentPriv = totalContentAll - totalContentPub;

  {
    const wallMissing: MissingMaterialItem[] = [];
    if (totalContentPub === 0) {
      const id = pushMissing({
        pageKey: 'wall',
        pageLabel: 'Memory Archive Wall',
        group: 'text_records',
        description: 'No public archive records are available to display on the Memory Wall yet',
        required: true,
        priority: 'high',
        status: 'missing',
        suggestedAction: 'Approve records across Media, Memories, Museum, or Timeline.',
        adminTab: 'moderation',
        countCurrent: 0,
        countTarget: 1,
      });
      wallMissing.push(missingMaterials.find((m) => m.id === id)!);
    }
    buildReport('wall', totalContentAll, totalContentPub, totalContentPriv, wallMissing);
    buildReport('search', totalContentAll, totalContentPub, totalContentPriv, []);
    buildReport('home_dimensions_chain', totalContentAll, totalContentPub, totalContentPriv, []);
  }

  // --- Interactive Features ---
  {
    const hasForm = Boolean(archive.contributionConfig?.googleFormUrl?.trim());
    const contribMissing: MissingMaterialItem[] = [];
    if (!hasForm) {
      const id = pushMissing({
        pageKey: 'contribute',
        pageLabel: 'Contribute Archive',
        group: 'interactive_features',
        description: 'Google Form upload URL is not yet configured',
        required: true,
        priority: 'high',
        status: 'unconfigured',
        suggestedAction: 'Configure your Google Form URL in Contribution Settings.',
        adminTab: 'contribution_settings',
        countCurrent: 0,
        countTarget: 1,
      });
      contribMissing.push(missingMaterials.find((m) => m.id === id)!);
    }
    buildReport('contribute', hasForm ? 1 : 0, hasForm ? 1 : 0, 0, contribMissing, hasForm);
  }

  {
    const compMissing: MissingMaterialItem[] = [];
    if (totalContentPub === 0 && timelineSplit.pub === 0) {
      const id = pushMissing({
        pageKey: 'companion',
        pageLabel: 'Memory Companion',
        group: 'interactive_features',
        description: 'Memory Companion has no approved archive records to ground answers yet',
        required: true,
        priority: 'medium',
        status: 'unconfigured',
        suggestedAction: 'Publish archive memories or timeline events before enabling the Companion publicly.',
        adminTab: 'companion',
        countCurrent: 0,
        countTarget: 1,
      });
      compMissing.push(missingMaterials.find((m) => m.id === id)!);
    }
    buildReport('companion', totalContentPub, totalContentPub, totalContentPriv, compMissing);
  }

  {
    const musicAssetsCount = (archive.audioAssets?.length || 0) + (archive.youtubeMusicTracks?.length || 0);
    const musicMissing: MissingMaterialItem[] = [];
    if (musicAssetsCount === 0) {
      const id = pushMissing({
        pageKey: 'music_system',
        pageLabel: 'Background Music & Sound System',
        group: 'video_audio',
        description: 'No background audio assets or YouTube music tracks configured yet',
        required: false,
        priority: 'low',
        status: 'unconfigured',
        suggestedAction: 'Optionally add audio or YouTube tracks in Music & Sound.',
        adminTab: 'music',
        countCurrent: 0,
        countTarget: 1,
      });
      musicMissing.push(missingMaterials.find((m) => m.id === id)!);
    }
    buildReport('music_system', musicAssetsCount, musicAssetsCount, 0, musicMissing, true);
  }

  // Admin page entry
  buildReport('admin', 1, 1, 0, [], true);

  // Compute Dashboard KPI counts strictly from real data
  const pageList = Object.values(pages).filter((p) => p.key !== 'admin' && p.kind === 'page');
  let publishedPages = 0;
  let demoPages = 0;
  let underDevPages = 0;
  let hiddenPages = 0;
  let draftPages = 0;
  let readyForReviewPages = 0;
  let missingMaterialsPages = 0;
  let archivedPages = 0;

  for (const p of pageList) {
    const rule = publicConfig.pages[p.key];
    if (!rule) continue;
    if (rule.status === 'published') publishedPages += 1;
    else if (rule.status === 'demo_preview') demoPages += 1;
    else if (rule.status === 'under_development') underDevPages += 1;
    else if (rule.status === 'hidden') hiddenPages += 1;
    else if (rule.status === 'draft') draftPages += 1;
    else if (rule.status === 'ready_for_review') readyForReviewPages += 1;
    else if (rule.status === 'missing_materials') missingMaterialsPages += 1;
    else if (rule.status === 'archived') archivedPages += 1;
  }

  const totalDemoSelectedRecords = Object.values(publicConfig.demoAllowedIds).reduce(
    (sum, ids) => sum + (Array.isArray(ids) ? ids.length : 0),
    0,
  );
  const totalDraftOrHiddenRecords = Object.values(adminState.recordStatuses).filter(
    (st) => st === 'draft' || st === 'hidden' || st === 'archived' || st === 'missing_materials',
  ).length;

  return {
    pages,
    missingMaterials: missingMaterials.map((m) => ({
      ...m,
      lastUpdated: adminState.lastReviewedAt[m.id] || adminState.lastReviewedAt[m.pageKey] || undefined,
    })),
    counts: {
      totalPages: pageList.length,
      publishedPages,
      demoPages,
      underDevPages,
      hiddenPages,
      draftPages,
      readyForReviewPages,
      missingMaterialsPages,
      archivedPages,
      totalMissingRequired: missingMaterials.filter((m) => m.required && m.status !== 'ready').length,
      totalMissingOptional: missingMaterials.filter((m) => !m.required && m.status !== 'ready').length,
      totalPublicRecords: totalContentPub + timelineSplit.pub + archive.gardenPlants.length + (archive.memorialCandles?.length || 0) + legacySplit.pub,
      totalDemoSelectedRecords,
      totalDraftOrHiddenRecords,
    },
  };
}
