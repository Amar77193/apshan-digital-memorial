import type { SectionId } from './memorial';

export type WebsiteVisibilityMode = 'development_private' | 'public_demo' | 'full_public' | 'original';

export type PublicationStatus =
  | 'draft'
  | 'missing_materials'
  | 'under_development'
  | 'ready_for_review'
  | 'demo_preview'
  | 'published'
  | 'hidden'
  | 'archived';

export type EmptyStatePolicy = 'hide' | 'compact_message' | 'intro_only' | 'keep_visible';

export type PublicationPolicy = 'manual' | 'auto_low_risk';

export type MenuVisibilityMode =
  | 'visible'
  | 'hidden'
  | 'public_demo'
  | 'under_development'
  | 'published'
  | 'preview_only';

export type MenuGroupKey =
  | 'essential'
  | 'saved_records'
  | 'memorial_spaces'
  | 'reflections_care';

export type MissingMaterialGroup =
  | 'text_records'
  | 'photos_images'
  | 'video_audio'
  | 'documents_digital'
  | 'interactive_features'
  | 'garden_3d_assets';

export type MissingMaterialPriority = 'high' | 'medium' | 'low';

/** All controllable pages and sub-features in A Life, Preserved. */
export type VisibilityTargetKey =
  | SectionId
  | 'companion'
  | 'candles'
  | 'garden_expanded_districts'
  | 'music_system'
  | 'home_hero_collage'
  | 'home_dimensions_chain'
  | 'home_philosophy'
  | 'home_memorial_spaces';

/** Archive collections that support individual record-level visibility control. */
export type RecordCollectionKey =
  | 'memories'
  | 'mediaItems'
  | 'audioRecordings'
  | 'conversations'
  | 'socialPosts'
  | 'sharedLinks'
  | 'favorites'
  | 'places'
  | 'documents'
  | 'people'
  | 'museumRooms'
  | 'museumItems'
  | 'quiltTiles'
  | 'gardenPlants'
  | 'gardenEvents'
  | 'memorialCandles'
  | 'legacyInitiatives'
  | 'tableEntries'
  | 'reflections'
  | 'lifeEvents';

export interface UnderDevelopmentNoticeConfig {
  heading: string;
  message: string;
  statusLabel: string;
  expectedDate: string; // Optional; never invented. Leave empty if unknown.
  contactNote: string;
}

export interface PageVisibilityRule {
  key: VisibilityTargetKey;
  label: string;
  kind: 'page' | 'feature' | 'section';
  parentPage?: SectionId;
  status: PublicationStatus;
  includeInDemo: boolean;
  allowInPrivate?: boolean;
  emptyPolicy: EmptyStatePolicy;
  publicationPolicy: PublicationPolicy;
  allowAutoPublishLowRisk: boolean;
  showInFooter: boolean;
  notice?: Partial<UnderDevelopmentNoticeConfig>;
}

export interface MenuItemConfig {
  id: SectionId;
  label: string;
  shortLabel: string;
  description: string;
  group: MenuGroupKey;
  mode: MenuVisibilityMode;
  orderIndex: number;
  showDesktop: boolean;
  showMobile: boolean;
  showInPrimaryBar: boolean;
  showInMobileQuickNav: boolean;
  showInFooter: boolean;
}

/**
 * Public-safe configuration document (`contentVisibility/main_config`).
 * MUST NEVER contain admin notes, private records, or hidden/draft record IDs.
 */
export interface PublicContentVisibilityConfig {
  siteMode: WebsiteVisibilityMode;
  hideEmptySectionsByDefault: boolean;
  keepTopMenuVisible?: boolean;
  noindexUnfinishedPages: boolean;
  pages: Record<string, PageVisibilityRule>;
  menuItems: MenuItemConfig[];
  /** Approved public record IDs explicitly selected for Public Demo Mode, keyed by collection. */
  demoAllowedIds: Partial<Record<RecordCollectionKey, string[]>>;
  /**
   * Approved public record IDs explicitly hidden from public site even in Full Public Mode.
   * Note: We keep this optional and strictly empty/minimal — full draft/hidden overrides live
   * in the admin-only `visibilityAdminState/main` document. For server/client safety on public
   * read, we store ONLY `publishedAllowedIds` when a collection uses strict allowlisting.
   */
  strictAllowlistCollections: RecordCollectionKey[];
  publishedAllowedIds: Partial<Record<RecordCollectionKey, string[]>>;
  updatedAt?: unknown;
  updatedBy?: string;
}

/**
 * Strictly admin-only visibility metadata (`visibilityAdminState/main`).
 * Never exposed to anonymous visitors or non-admin users.
 */
export interface VisibilityAdminState {
  /** Per-record publication status overrides keyed by `${collection}:${id}`. */
  recordStatuses: Record<string, PublicationStatus>;
  /** Admin-only internal notes keyed by target key (`page:wall`, `record:memories:abc`, `missing:...`). */
  adminNotes: Record<string, string>;
  /** Optional custom last-updated timestamps per target key. */
  lastReviewedAt: Record<string, string>;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface CombinedVisibilityState {
  publicConfig: PublicContentVisibilityConfig;
  adminState: VisibilityAdminState;
}

export interface VisibilityAuditEntry {
  id: string;
  action: string;
  targetType: 'site_mode' | 'page' | 'section' | 'menu' | 'record' | 'batch' | 'notice' | 'policy';
  targetKey: string;
  previousValue: string;
  newValue: string;
  summary: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export type ComputedReadinessLevel =
  | 'ready'
  | 'partial'
  | 'missing_materials'
  | 'not_configured';

export interface MissingMaterialItem {
  id: string;
  pageKey: VisibilityTargetKey;
  pageLabel: string;
  group: MissingMaterialGroup;
  description: string;
  required: boolean;
  priority: MissingMaterialPriority;
  status: 'missing' | 'partial' | 'unconfigured' | 'ready';
  suggestedAction: string;
  adminTab: string;
  countCurrent: number;
  countTarget: number;
  lastUpdated?: string;
}

export interface PageReadinessReport {
  key: VisibilityTargetKey;
  label: string;
  kind: 'page' | 'feature' | 'section';
  readiness: ComputedReadinessLevel;
  totalRecords: number;
  publicRecords: number;
  pendingOrPrivateRecords: number;
  missingRequiredCount: number;
  missingOptionalCount: number;
  effectivePublicVisibility: 'visible' | 'under_development' | 'hidden';
  reason: string;
  suggestedStatus: PublicationStatus;
  missingItems: MissingMaterialItem[];
}

export interface SiteReadinessSummary {
  pages: Record<string, PageReadinessReport>;
  missingMaterials: MissingMaterialItem[];
  counts: {
    totalPages: number;
    publishedPages: number;
    demoPages: number;
    underDevPages: number;
    hiddenPages: number;
    draftPages: number;
    readyForReviewPages: number;
    missingMaterialsPages: number;
    archivedPages: number;
    totalMissingRequired: number;
    totalMissingOptional: number;
    totalPublicRecords: number;
    totalDemoSelectedRecords: number;
    totalDraftOrHiddenRecords: number;
  };
}

export type PageAccessDecision =
  | { access: 'allow'; showDemoBadge: boolean; isPreview: boolean }
  | { access: 'under_development'; notice: UnderDevelopmentNoticeConfig; isPreview: boolean }
  | { access: 'hidden'; notice: UnderDevelopmentNoticeConfig; isPreview: boolean };

export interface ResolvedMenuItem extends MenuItemConfig {
  effectiveAction: 'open' | 'under_development' | 'hide';
  effectiveBadge?: 'Demo' | 'In Progress' | 'Admin Preview' | 'Hidden';
  readiness: ComputedReadinessLevel;
  recordCount: number;
}
