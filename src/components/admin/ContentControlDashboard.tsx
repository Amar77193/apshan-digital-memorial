import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  History,
  LayoutGrid,
  Menu as MenuIcon,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  AlertTriangle,
  FileWarning,
  X,
} from 'lucide-react';
import {
  invalidateExtendedAdminCache,
  loadExtendedAdminData,
  type ExtendedAdminData,
} from '../../lib/archiveService';
import {
  MENU_GROUP_LABELS,
  MISSING_GROUP_META,
  PUBLICATION_STATUS_META,
  RECORD_COLLECTION_LABELS,
  WEBSITE_MODE_META,
  analyzeContentReadiness,
  createDefaultPublicVisibilityConfig,
  createDefaultVisibilityAdminState,
  evaluatePageAccess,
  isRecordPubliclyEligible,
  resolveNavigationMenu,
  resolveNoticeForTarget,
} from '../../lib/contentVisibility';
import { loadLifeTimeline } from '../../lib/lifeTimelineService';
import {
  invalidateAdminWorkspaceCache,
  invalidatePublicArchiveCache,
  loadAdminWorkspace,
  type AdminWorkspaceData,
} from '../../lib/memorialService';
import {
  invalidatePublicVisibilityConfigCache,
  loadPublicVisibilityConfig,
  loadVisibilityAdminState,
  loadVisibilityAuditLog,
  logVisibilityAudit,
  savePublicVisibilityConfig,
  saveVisibilityAdminState,
} from '../../lib/visibilityService';
import type { LifeEvent, MemorialArchiveData, SectionId } from '../../types/memorial';
import type {
  EmptyStatePolicy,
  MenuGroupKey,
  MenuItemConfig,
  MenuVisibilityMode,
  MissingMaterialGroup,
  MissingMaterialPriority,
  PageVisibilityRule,
  PublicContentVisibilityConfig,
  PublicationPolicy,
  PublicationStatus,
  RecordCollectionKey,
  VisibilityAdminState,
  VisibilityAuditEntry,
  VisibilityTargetKey,
  WebsiteVisibilityMode,
} from '../../types/visibility';

type ControlSubTab = 'overview' | 'pages' | 'readiness' | 'demo_records' | 'menu' | 'audit';

interface ContentControlDashboardProps {
  onFlash: (msg: string) => void;
  onVisibilityUpdated: (config: PublicContentVisibilityConfig) => void;
  onOpenAdminTab?: (tab: string) => void;
  onPreviewAsVisitor?: (section?: SectionId) => void;
}

const ALL_STATUSES: PublicationStatus[] = [
  'draft',
  'missing_materials',
  'under_development',
  'ready_for_review',
  'demo_preview',
  'published',
  'hidden',
  'archived',
];

const MENU_MODES: { value: MenuVisibilityMode; label: string }[] = [
  { value: 'visible', label: 'Visible' },
  { value: 'public_demo', label: 'Public Demo' },
  { value: 'published', label: 'Published' },
  { value: 'under_development', label: 'Under Dev' },
  { value: 'preview_only', label: 'Preview Only' },
  { value: 'hidden', label: 'Hidden' },
];

const EMPTY_POLICIES: { value: EmptyStatePolicy; label: string }[] = [
  { value: 'hide', label: 'Hide completely' },
  { value: 'compact_message', label: 'Compact message' },
  { value: 'intro_only', label: 'Show intro only' },
  { value: 'keep_visible', label: 'Keep visible' },
];

interface NormalizedRecordRow {
  collection: RecordCollectionKey;
  id: string;
  title: string;
  meta: string;
  eligible: boolean;
  dbStatus: string;
  isPrivate: boolean;
}

function buildArchiveSnapshot(
  workspace: AdminWorkspaceData,
  ext: ExtendedAdminData,
): MemorialArchiveData {
  return {
    config: workspace.config,
    rooms: workspace.rooms,
    museumItems: workspace.museumItems,
    audioRecordings: workspace.audioRecordings,
    memories: workspace.memories,
    quiltTiles: workspace.quiltTiles,
    gardenPlants: workspace.gardenPlants,
    gardenEvents: workspace.gardenEvents,
    memorialCandles: workspace.memorialCandles,
    candleHolderLocks: workspace.candleHolderLocks,
    candleVarieties: workspace.candleVarieties,
    legacyInitiatives: workspace.legacyInitiatives,
    tableEntries: workspace.tableEntries,
    reflections: workspace.reflections,
    conversations: ext.conversations,
    socialPosts: ext.socialPosts,
    sharedLinks: ext.sharedLinks,
    mediaItems: ext.mediaItems,
    favorites: ext.favorites,
    places: ext.places,
    documents: ext.documents,
    people: ext.people,
    memoryLinks: [],
  };
}

function extractRecordRows(
  archive: MemorialArchiveData,
  lifeEvents: LifeEvent[],
): NormalizedRecordRow[] {
  const rows: NormalizedRecordRow[] = [];

  const push = <T extends { id: string }>(
    collection: RecordCollectionKey,
    list: T[],
    getTitle: (item: T) => string,
    getMeta: (item: T) => string,
  ) => {
    for (const item of list) {
      const rec = item as unknown as Record<string, unknown>;
      const isPrivate = rec.isPrivate === true || rec.isPublic === false || rec.visibility === 'private';
      const dbStatus =
        typeof rec.status === 'string'
          ? rec.status
          : typeof rec.visibility === 'string'
            ? rec.visibility
            : rec.isPublic === false
              ? 'hidden'
              : 'approved';
      rows.push({
        collection,
        id: item.id,
        title: getTitle(item) || 'Untitled record',
        meta: getMeta(item),
        eligible: isRecordPubliclyEligible(item),
        dbStatus,
        isPrivate,
      });
    }
  };

  push('memories', archive.memories, (m) => m.title, (m) => m.contributorName || m.dateLabel || 'Memory');
  push('mediaItems', archive.mediaItems, (m) => m.title, (m) => `${m.mediaType} · ${m.originalDate || m.album || 'Media'}`);
  push('audioRecordings', archive.audioRecordings, (a) => a.title, (a) => a.category || 'Audio');
  push('conversations', archive.conversations, (c) => c.title, (c) => `${c.platform} · ${c.dateStart || ''}`);
  push('socialPosts', archive.socialPosts, (s) => s.title || s.caption?.slice(0, 60), (s) => s.platform);
  push('sharedLinks', archive.sharedLinks, (l) => l.title, (l) => l.platform || 'Link');
  push('favorites', archive.favorites, (f) => f.title, (f) => f.kind);
  push('places', archive.places, (p) => p.name, (p) => p.visitDate || p.description?.slice(0, 40) || 'Place');
  push('documents', archive.documents, (d) => d.title, (d) => d.collectionType);
  push('people', archive.people, (p) => p.displayName, (p) => p.relationship || p.category);
  push('museumRooms', archive.rooms, (r) => r.title, (r) => `Room #${r.orderIndex}`);
  push('museumItems', archive.museumItems, (it) => it.title, (it) => it.kind);
  push('quiltTiles', archive.quiltTiles, (q) => q.title || q.meaningfulWord || 'Quilt tile', (q) => q.contributorName || q.tileType);
  push('gardenPlants', archive.gardenPlants, (p) => p.dedication || p.contributorName || 'Garden plant', (p) => p.species);
  push('gardenEvents', archive.gardenEvents, (e) => e.title, (e) => e.dateLabel || 'Event');
  push('memorialCandles', archive.memorialCandles || [], (c) => c.dedicationTitle || c.contributorName || 'Candle', (c) => c.candleType || 'Candle');
  push('legacyInitiatives', archive.legacyInitiatives, (l) => l.title, (l) => l.statusLabel || 'Initiative');
  push('tableEntries', archive.tableEntries, (t) => t.title, (t) => t.category);
  push('reflections', archive.reflections, (r) => r.title, (r) => r.pauseNote || 'Reflection');
  push('lifeEvents', lifeEvents, (e) => e.title, (e) => e.dateStart || e.category);

  return rows;
}

export function ContentControlDashboard({
  onFlash,
  onVisibilityUpdated,
  onOpenAdminTab,
  onPreviewAsVisitor,
}: ContentControlDashboardProps) {
  const [subTab, setSubTab] = useState<ControlSubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [publicConfig, setPublicConfig] = useState<PublicContentVisibilityConfig>(
    createDefaultPublicVisibilityConfig,
  );
  const [adminState, setAdminState] = useState<VisibilityAdminState>(
    createDefaultVisibilityAdminState,
  );
  const [auditLog, setAuditLog] = useState<VisibilityAuditEntry[]>([]);
  const [archiveSnapshot, setArchiveSnapshot] = useState<MemorialArchiveData | null>(null);
  const [lifeEvents, setLifeEvents] = useState<LifeEvent[]>([]);

  // Detail & filter state
  const [selectedPageKey, setSelectedPageKey] = useState<VisibilityTargetKey | null>(null);
  const [readinessGroupFilter, setReadinessGroupFilter] = useState<MissingMaterialGroup | 'all'>('all');
  const [readinessPriorityFilter, setReadinessPriorityFilter] = useState<MissingMaterialPriority | 'all'>('all');
  const [recordCollectionFilter, setRecordCollectionFilter] = useState<RecordCollectionKey | 'all'>('all');
  const [recordSearch, setRecordSearch] = useState('');
  const [recordEligibleOnly, setRecordEligibleOnly] = useState(false);
  const [selectedRecordKeys, setSelectedRecordKeys] = useState<string[]>([]);
  const [batchAction, setBatchAction] = useState<
    'demo_include' | 'demo_exclude' | 'publish' | 'hide' | 'draft' | 'ready_for_review' | 'under_development' | 'archive'
  >('demo_include');
  const [confirmBatchOpen, setConfirmBatchOpen] = useState(false);

  const loadAll = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg('');
    try {
      if (forceRefresh) {
        invalidatePublicVisibilityConfigCache();
        invalidateAdminWorkspaceCache();
        invalidateExtendedAdminCache();
      }
      const [cfg, st, logs, workspace, ext, timeline] = await Promise.all([
        loadPublicVisibilityConfig({ forceRefresh }),
        loadVisibilityAdminState(),
        loadVisibilityAuditLog(80),
        loadAdminWorkspace({ forceRefresh }),
        loadExtendedAdminData({ forceRefresh }),
        loadLifeTimeline(true).catch(() => ({ chapters: [], events: [] as LifeEvent[] })),
      ]);
      setPublicConfig(cfg);
      setAdminState(st);
      setAuditLog(logs);
      setArchiveSnapshot(buildArchiveSnapshot(workspace, ext));
      setLifeEvents(timeline.events || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load visibility control data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const readiness = useMemo(() => {
    if (!archiveSnapshot) return null;
    return analyzeContentReadiness(archiveSnapshot, lifeEvents, {
      publicConfig,
      adminState,
    });
  }, [archiveSnapshot, lifeEvents, publicConfig, adminState]);

  const allRecordRows = useMemo(() => {
    if (!archiveSnapshot) return [];
    return extractRecordRows(archiveSnapshot, lifeEvents);
  }, [archiveSnapshot, lifeEvents]);

  const filteredRecordRows = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    return allRecordRows.filter((row) => {
      if (recordCollectionFilter !== 'all' && row.collection !== recordCollectionFilter) return false;
      if (recordEligibleOnly && !row.eligible) return false;
      if (q && !row.title.toLowerCase().includes(q) && !row.meta.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allRecordRows, recordCollectionFilter, recordEligibleOnly, recordSearch]);

  const persistConfig = async (
    nextConfig: PublicContentVisibilityConfig,
    audit?: Omit<VisibilityAuditEntry, 'id' | 'actorUid' | 'actorEmail' | 'createdAt'>,
    nextAdminState?: VisibilityAdminState,
  ): Promise<boolean> => {
    setSaving(true);
    setErrorMsg('');
    try {
      await savePublicVisibilityConfig(nextConfig);
      invalidatePublicArchiveCache();
      setPublicConfig(nextConfig);
      setHasUnsavedChanges(false);
      onVisibilityUpdated(nextConfig);
      if (nextAdminState) {
        await saveVisibilityAdminState(nextAdminState);
        setAdminState(nextAdminState);
      }
      if (audit) {
        await logVisibilityAudit(audit);
        const refreshedLogs = await loadVisibilityAuditLog(80);
        setAuditLog(refreshedLogs);
      }
      onFlash(audit?.summary || 'Visibility settings saved.');
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save visibility settings.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleKeepTopMenuToggle = async (checked: boolean) => {
    const nextConfig: PublicContentVisibilityConfig = {
      ...publicConfig,
      keepTopMenuVisible: checked,
    };
    setPublicConfig(nextConfig);
    await persistConfig(nextConfig, {
      action: 'toggle_keep_top_menu',
      targetType: 'policy',
      targetKey: 'keepTopMenuVisible',
      previousValue: String(Boolean(publicConfig.keepTopMenuVisible)),
      newValue: String(checked),
      summary: checked
        ? 'Enabled keeping top menu headings visible across modes (restricted items show notices only).'
        : 'Disabled keeping restricted top menu headings visible across modes.',
    });
  };

  const handlePreviewWithSync = async (section: SectionId) => {
    if (!onPreviewAsVisitor) return;
    if (hasUnsavedChanges) {
      const ok = await persistConfig(publicConfig, {
        action: 'save_before_preview',
        targetType: 'menu',
        targetKey: 'navigation',
        previousValue: 'unsaved',
        newValue: 'saved',
        summary: 'Saved pending visibility and menu changes before opening Visitor Preview.',
      });
      if (!ok) return;
    } else {
      onVisibilityUpdated(publicConfig);
    }
    onPreviewAsVisitor(section);
  };

  const handleModeChange = async (nextMode: WebsiteVisibilityMode) => {
    if (nextMode === publicConfig.siteMode) return;
    const prevMode = publicConfig.siteMode;
    const nextConfig: PublicContentVisibilityConfig = {
      ...publicConfig,
      siteMode: nextMode,
    };
    await persistConfig(nextConfig, {
      action: 'change_site_mode',
      targetType: 'site_mode',
      targetKey: 'siteMode',
      previousValue: prevMode,
      newValue: nextMode,
      summary: `Switched website mode from ${WEBSITE_MODE_META[prevMode].shortLabel} to ${WEBSITE_MODE_META[nextMode].shortLabel}.`,
    });
  };

  const updatePageRuleLocal = (key: VisibilityTargetKey, patch: Partial<PageVisibilityRule>) => {
    setHasUnsavedChanges(true);
    setPublicConfig((prev) => {
      const existing = prev.pages[key];
      if (!existing) return prev;
      return {
        ...prev,
        pages: {
          ...prev.pages,
          [key]: { ...existing, ...patch },
        },
      };
    });
  };

  const updateMenuItemLocal = (id: SectionId, patch: Partial<MenuItemConfig>) => {
    setHasUnsavedChanges(true);
    setPublicConfig((prev) => ({
      ...prev,
      menuItems: prev.menuItems.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
  };

  const moveMenuOrder = (id: SectionId, delta: -1 | 1) => {
    setHasUnsavedChanges(true);
    setPublicConfig((prev) => {
      const sorted = [...prev.menuItems].sort((a, b) => a.orderIndex - b.orderIndex);
      const idx = sorted.findIndex((m) => m.id === id);
      const targetIdx = idx + delta;
      if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return prev;
      const tmp = sorted[idx];
      sorted[idx] = sorted[targetIdx];
      sorted[targetIdx] = tmp;
      return {
        ...prev,
        menuItems: sorted.map((m, i) => ({ ...m, orderIndex: i + 1 })),
      };
    });
  };

  const isInDemoAllowlist = (collection: RecordCollectionKey, id: string): boolean => {
    return Boolean(publicConfig.demoAllowedIds[collection]?.includes(id));
  };

  const toggleRecordDemo = async (row: NormalizedRecordRow) => {
    if (!row.eligible) {
      setErrorMsg('Only approved, non-private records can be included in Public Demo Mode. Approve the record first in its manager tab.');
      return;
    }
    const existing = publicConfig.demoAllowedIds[row.collection] || [];
    const included = existing.includes(row.id);
    const nextList = included ? existing.filter((x) => x !== row.id) : [...existing, row.id];
    const nextConfig: PublicContentVisibilityConfig = {
      ...publicConfig,
      demoAllowedIds: {
        ...publicConfig.demoAllowedIds,
        [row.collection]: nextList,
      },
    };
    await persistConfig(nextConfig, {
      action: included ? 'demo_exclude' : 'demo_include',
      targetType: 'record',
      targetKey: `${row.collection}:${row.id}`,
      previousValue: included ? 'included' : 'excluded',
      newValue: included ? 'excluded' : 'included',
      summary: `${included ? 'Removed' : 'Included'} "${row.title}" (${RECORD_COLLECTION_LABELS[row.collection]}) ${included ? 'from' : 'in'} Public Demo.`,
    });
  };

  const setRecordStatusOverride = async (row: NormalizedRecordRow, status: PublicationStatus) => {
    const key = `${row.collection}:${row.id}`;
    const prevStatus = adminState.recordStatuses[key] || (row.eligible ? 'published' : 'draft');
    const nextAdminState: VisibilityAdminState = {
      ...adminState,
      recordStatuses: {
        ...adminState.recordStatuses,
        [key]: status,
      },
      lastReviewedAt: {
        ...adminState.lastReviewedAt,
        [key]: new Date().toISOString().slice(0, 10),
      },
    };

    // If marking hidden/archived/draft/under_development, also remove from public demo allowlist.
    let nextConfig = publicConfig;
    if (status === 'hidden' || status === 'archived' || status === 'draft' || status === 'under_development') {
      const existing = publicConfig.demoAllowedIds[row.collection] || [];
      if (existing.includes(row.id)) {
        nextConfig = {
          ...publicConfig,
          demoAllowedIds: {
            ...publicConfig.demoAllowedIds,
            [row.collection]: existing.filter((x) => x !== row.id),
          },
        };
      }
    }

    await persistConfig(
      nextConfig,
      {
        action: 'record_status_change',
        targetType: 'record',
        targetKey: key,
        previousValue: prevStatus,
        newValue: status,
        summary: `Set "${row.title}" to ${PUBLICATION_STATUS_META[status].label}.`,
      },
      nextAdminState,
    );
  };

  const executeBatchAction = async () => {
    if (selectedRecordKeys.length === 0) return;
    setConfirmBatchOpen(false);

    const nextDemo: Partial<Record<RecordCollectionKey, string[]>> = {
      ...publicConfig.demoAllowedIds,
    };
    const nextStatuses = { ...adminState.recordStatuses };
    const nextReviewed = { ...adminState.lastReviewedAt };
    const today = new Date().toISOString().slice(0, 10);

    let applied = 0;
    let skippedPrivate = 0;

    for (const fullKey of selectedRecordKeys) {
      const [colStr, id] = fullKey.split(':');
      const col = colStr as RecordCollectionKey;
      const row = allRecordRows.find((r) => r.collection === col && r.id === id);
      if (!row) continue;

      if (batchAction === 'demo_include') {
        if (!row.eligible) {
          skippedPrivate += 1;
          continue;
        }
        const set = new Set(nextDemo[col] || []);
        set.add(id);
        nextDemo[col] = Array.from(set);
        nextStatuses[fullKey] = 'demo_preview';
        applied += 1;
      } else if (batchAction === 'demo_exclude') {
        nextDemo[col] = (nextDemo[col] || []).filter((x) => x !== id);
        applied += 1;
      } else if (batchAction === 'publish') {
        if (!row.eligible) {
          skippedPrivate += 1;
          continue;
        }
        nextStatuses[fullKey] = 'published';
        applied += 1;
      } else if (batchAction === 'hide') {
        nextDemo[col] = (nextDemo[col] || []).filter((x) => x !== id);
        nextStatuses[fullKey] = 'hidden';
        applied += 1;
      } else if (batchAction === 'draft') {
        nextDemo[col] = (nextDemo[col] || []).filter((x) => x !== id);
        nextStatuses[fullKey] = 'draft';
        applied += 1;
      } else if (batchAction === 'ready_for_review') {
        nextStatuses[fullKey] = 'ready_for_review';
        applied += 1;
      } else if (batchAction === 'under_development') {
        nextDemo[col] = (nextDemo[col] || []).filter((x) => x !== id);
        nextStatuses[fullKey] = 'under_development';
        applied += 1;
      } else if (batchAction === 'archive') {
        nextDemo[col] = (nextDemo[col] || []).filter((x) => x !== id);
        nextStatuses[fullKey] = 'archived';
        applied += 1;
      }
      nextReviewed[fullKey] = today;
    }

    const nextConfig: PublicContentVisibilityConfig = {
      ...publicConfig,
      demoAllowedIds: nextDemo,
    };
    const nextAdminState: VisibilityAdminState = {
      ...adminState,
      recordStatuses: nextStatuses,
      lastReviewedAt: nextReviewed,
    };

    await persistConfig(
      nextConfig,
      {
        action: `batch_${batchAction}`,
        targetType: 'batch',
        targetKey: `${applied}_records`,
        previousValue: `${selectedRecordKeys.length} selected`,
        newValue: batchAction,
        summary: `Batch action "${batchAction}" applied to ${applied} record(s)${
          skippedPrivate > 0 ? ` (${skippedPrivate} private/pending skipped)` : ''
        }.`,
      },
      nextAdminState,
    );
    setSelectedRecordKeys([]);
  };

  const selectedPageRule = selectedPageKey ? publicConfig.pages[selectedPageKey] : null;
  const selectedPageReport = selectedPageKey && readiness ? readiness.pages[selectedPageKey] : null;

  const groupedMissing = useMemo(() => {
    const items = (readiness?.missingMaterials || []).filter((m) => {
      if (readinessGroupFilter !== 'all' && m.group !== readinessGroupFilter) return false;
      if (readinessPriorityFilter !== 'all' && m.priority !== readinessPriorityFilter) return false;
      return true;
    });
    const map = new Map<MissingMaterialGroup, typeof items>();
    for (const item of items) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [readiness, readinessGroupFilter, readinessPriorityFilter]);

  if (loading) {
    return (
      <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-10 text-center space-y-2">
        <p className="font-serif text-2xl text-[#232323]">Inspecting archive readiness...</p>
        <p className="text-xs text-[#6E5B4A]">Scanning pages, records, media, and visibility rules.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header & Global Mode Switch */}
      <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-6 md:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#E5DFD3] pb-5">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#6E5B4A]">
              Content &amp; Publication Control
            </p>
            <h2 className="font-serif text-3xl text-[#232323]">
              Website Visibility &amp; Public Demo Mode
            </h2>
            <p className="text-xs text-[#5E584F] max-w-2xl leading-relaxed">
              Only content explicitly approved and enabled appears publicly. Missing, empty, draft, and private materials stay organized here and protected from visitors.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onPreviewAsVisitor && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handlePreviewWithSync('home')}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#445648] bg-[#E8EFE9] text-[#2F4533] text-xs font-medium hover:bg-[#DCE7DE] cursor-pointer disabled:opacity-60"
              >
                <Eye className="w-3.5 h-3.5" />
                {hasUnsavedChanges ? 'Save & Preview as Visitor' : 'Preview as Visitor'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAll(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D8D1C6] bg-[#F5F1E9] text-xs text-[#232323] hover:border-[#232323] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Recalculate Readiness
            </button>
          </div>
        </div>

        {hasUnsavedChanges && (
          <div className="border border-[#D9C8AA] bg-[#F5EFE2] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5B4A]">
            <span>You have unsaved visibility or menu changes. Save them or click <strong>Save &amp; Preview as Visitor</strong> to apply them immediately.</span>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                persistConfig(publicConfig, {
                  action: 'save_all_visibility',
                  targetType: 'batch',
                  targetKey: 'visibility_config',
                  previousValue: 'unsaved',
                  newValue: 'saved',
                  summary: 'Saved pending page and navigation menu visibility changes.',
                })
              }
              className="px-3 py-1 bg-[#232323] text-[#F5F1E9] cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="border border-[#A44835] bg-[#F7E8E4] px-4 py-3 text-xs text-[#7D2614]">
            {errorMsg}
          </div>
        )}

        {/* Mode Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {(
            ['development_private', 'public_demo', 'full_public', 'original'] as WebsiteVisibilityMode[]
          ).map(
            (mode) => {
              const active = publicConfig.siteMode === mode;
              const meta = WEBSITE_MODE_META[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={saving}
                  onClick={() => handleModeChange(mode)}
                  className={`text-left p-4 border transition-colors cursor-pointer space-y-2 ${
                    active
                      ? 'border-[#445648] bg-[#E9F0EA]'
                      : 'border-[#D8D1C6] bg-[#F5F1E9] hover:border-[#8B7460]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-lg text-[#232323]">{meta.label}</span>
                    {active && (
                      <span className="inline-flex items-center gap-1 text-[10.5px] uppercase tracking-[0.1em] text-[#2F4533] font-medium">
                        <Check className="w-3.5 h-3.5" /> Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-[#5E584F]">{meta.description}</p>
                </button>
              );
            },
          )}
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap items-center gap-4 border-t border-[#E5DFD3] pt-4 text-xs">
          {(
            [
              { id: 'overview', label: 'Overview & KPIs', icon: LayoutGrid },
              { id: 'pages', label: 'Page & Feature Controls', icon: ShieldCheck },
              {
                id: 'readiness',
                label: `Missing Materials (${readiness?.counts.totalMissingRequired || 0})`,
                icon: FileWarning,
              },
              { id: 'demo_records', label: 'Public Demo & Records', icon: Eye },
              { id: 'menu', label: 'Menu & Navigation', icon: MenuIcon },
              { id: 'audit', label: 'Audit Log', icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 pb-1.5 border-b-2 transition-colors cursor-pointer ${
                  subTab === t.id
                    ? 'border-[#232323] text-[#232323] font-medium'
                    : 'border-transparent text-[#6E675E] hover:text-[#232323]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. OVERVIEW & KPIS */}
      {subTab === 'overview' && readiness && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Total Pages', value: readiness.counts.totalPages },
              { label: 'Published Pages', value: readiness.counts.publishedPages },
              { label: 'Demo Pages', value: readiness.counts.demoPages },
              { label: 'Under Development', value: readiness.counts.underDevPages },
              { label: 'Hidden / Draft', value: readiness.counts.hiddenPages + readiness.counts.draftPages },
              { label: 'Missing Materials', value: readiness.counts.missingMaterialsPages },
              { label: 'Public Records', value: readiness.counts.totalPublicRecords },
              { label: 'Demo Selected Items', value: readiness.counts.totalDemoSelectedRecords },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-[#FAF7F2] border border-[#D8D1C6] p-4 space-y-1">
                <p className="text-[11px] uppercase tracking-[0.08em] text-[#6E5B4A]">{kpi.label}</p>
                <p className="font-serif text-3xl text-[#232323] tabular-nums">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-6 space-y-4">
            <h3 className="font-serif text-2xl text-[#232323]">Global Visibility Safeguards</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#3E3A35]">
              <label className="flex items-start gap-3 p-3 border border-[#E5DFD3] bg-[#F5F1E9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={publicConfig.hideEmptySectionsByDefault}
                  onChange={(e) =>
                    setPublicConfig({
                      ...publicConfig,
                      hideEmptySectionsByDefault: e.target.checked,
                    })
                  }
                  className="mt-0.5 accent-[#445648]"
                />
                <span>
                  <strong className="block text-[#232323]">Hide empty sections automatically</strong>
                  Prevent blank galleries, zero-count grids, and empty headings from appearing on the public website.
                </span>
              </label>
              <label className="flex items-start gap-3 p-3 border border-[#E5DFD3] bg-[#F5F1E9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={publicConfig.noindexUnfinishedPages}
                  onChange={(e) =>
                    setPublicConfig({
                      ...publicConfig,
                      noindexUnfinishedPages: e.target.checked,
                    })
                  }
                  className="mt-0.5 accent-[#445648]"
                />
                <span>
                  <strong className="block text-[#232323]">Exclude unfinished pages from search indexing</strong>
                  Adds noindex meta tags whenever visitors view Under Development notices or restricted demo pages.
                </span>
              </label>
              <label className="flex items-start gap-3 p-3 border border-[#E5DFD3] bg-[#F5F1E9] cursor-pointer md:col-span-2">
                <input
                  type="checkbox"
                  disabled={saving}
                  checked={Boolean(publicConfig.keepTopMenuVisible)}
                  onChange={(e) => handleKeepTopMenuToggle(e.target.checked)}
                  className="mt-0.5 accent-[#445648]"
                />
                <span>
                  <strong className="block text-[#232323]">Keep top menu headings visible across all modes</strong>
                  Keep menu links such as Memory Wall, Life Timeline, and Garden visible in the header even in Private, Public Demo, or Full Public mode. Saves immediately on toggle. Non-public items show a subtle <em>Soon</em> label, and clicking them opens whatever notice applies to the active mode—never the restricted content. Links explicitly set to Hidden in Menu &amp; Navigation stay hidden.
                </span>
              </label>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                persistConfig(publicConfig, {
                  action: 'update_global_safeguards',
                  targetType: 'policy',
                  targetKey: 'global',
                  previousValue: 'updated',
                  newValue: `hideEmpty=${publicConfig.hideEmptySectionsByDefault}, keepMenu=${Boolean(publicConfig.keepTopMenuVisible)}, noindex=${publicConfig.noindexUnfinishedPages}`,
                  summary: 'Updated global empty-section hiding, menu heading visibility, and search indexing safeguards.',
                })
              }
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Safeguards
            </button>
          </div>
        </div>
      )}

      {/* 2. PAGE & FEATURE CONTROLS */}
      {subTab === 'pages' && readiness && (
        <div className="space-y-4">
          {/* Active Mode Notice + Quick Publish Toolbar */}
          <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <p className="font-medium text-[#232323]">
                Active mode: <span className="text-[#445648]">{WEBSITE_MODE_META[publicConfig.siteMode].label}</span>
              </p>
              <p className="text-[#5E584F]">
                {publicConfig.siteMode === 'original'
                  ? 'Original Site Mode is active. The public site shows all pages, features, approved records, and empty sections exactly as originally built without altering your saved rules below.'
                  : publicConfig.siteMode === 'development_private'
                    ? 'In Development / Private Mode, everything is locked by default (top menu headings show notices). To allow ONLY specific menus/pages while staying in Private Mode, check Private (with Status set to Published) or click "Allow in Private" on any ready row.'
                    : publicConfig.siteMode === 'public_demo'
                      ? 'In Public Demo Mode, ONLY pages with Status set to Published or Demo Preview AND Demo checked show their content. All other sections stay restricted as Soon / Notice.'
                      : 'In Full Public Mode, every page with Status set to Published (or Demo Preview) and ready content appears to visitors.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {publicConfig.siteMode === 'development_private' && (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleModeChange('public_demo')}
                    className="px-3.5 py-2 border border-[#445648] bg-[#E8EFE9] text-[#2F4533] font-medium cursor-pointer"
                  >
                    Switch to Public Demo
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleModeChange('full_public')}
                    className="px-3.5 py-2 bg-[#445648] text-[#F5F1E9] font-medium cursor-pointer"
                  >
                    Switch to Full Public
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  const nextPages = { ...publicConfig.pages };
                  let publishedCount = 0;
                  for (const [key, rule] of Object.entries(nextPages)) {
                    if (key === 'admin') continue;
                    const rep = readiness.pages[key];
                    if (rep && rep.readiness === 'ready') {
                      nextPages[key] = {
                        ...rule,
                        status: 'published',
                        includeInDemo: true,
                      };
                      publishedCount += 1;
                    }
                  }
                  const nextConfig: PublicContentVisibilityConfig = {
                    ...publicConfig,
                    siteMode:
                      publicConfig.siteMode === 'development_private'
                        ? 'full_public'
                        : publicConfig.siteMode,
                    pages: nextPages,
                  };
                  await persistConfig(nextConfig, {
                    action: 'publish_all_ready',
                    targetType: 'batch',
                    targetKey: 'all_ready_pages',
                    previousValue: publicConfig.siteMode,
                    newValue: `${publishedCount} ready pages published`,
                    summary: `Published ${publishedCount} ready page(s)/feature(s) and enabled them in Demo.`,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#445648] bg-[#E8EFE9] text-[#2F4533] font-medium hover:bg-[#DCE7DE] cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Publish All Ready Pages
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  persistConfig(publicConfig, {
                    action: 'save_page_rules',
                    targetType: 'page',
                    targetKey: 'all_pages',
                    previousValue: 'previous',
                    newValue: 'updated',
                    summary: 'Saved page & feature visibility rules.',
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#232323] text-[#F5F1E9] font-medium cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save All Page Rules
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_350px] gap-6 items-start">
            <div className="bg-[#FAF7F2] border border-[#D8D1C6] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D8D1C6] bg-[#EFE9DD] text-[#5E584F]">
                    <th className="py-3 px-4 font-medium">Page / Feature</th>
                    <th className="py-3 px-3 font-medium">Readiness</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-3 font-medium text-center">Private</th>
                    <th className="py-3 px-3 font-medium text-center">Demo</th>
                    <th className="py-3 px-3 font-medium">Public Result</th>
                    <th className="py-3 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]">
                  {Object.values(publicConfig.pages)
                    .filter((rule) => rule.key !== 'admin')
                    .map((rule) => {
                      const rep = readiness.pages[rule.key];
                      const selected = selectedPageKey === rule.key;
                      const stMeta = PUBLICATION_STATUS_META[rule.status];
                      const canQuickPublish =
                        rep?.readiness === 'ready' && rep?.effectivePublicVisibility !== 'visible';
                      return (
                        <tr
                          key={rule.key}
                          className={`${selected ? 'bg-[#ECE6D8]' : 'hover:bg-[#F5F1E9]/70'}`}
                        >
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#232323]">{rule.label}</div>
                            <div className="text-[10.5px] text-[#6E5B4A] capitalize">
                              {rule.kind}
                              {rep ? ` · ${rep.publicRecords} public / ${rep.totalRecords} total` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`text-[10.5px] uppercase tracking-[0.06em] ${
                                rep?.readiness === 'ready'
                                  ? 'text-[#2F4533]'
                                  : rep?.readiness === 'partial'
                                    ? 'text-[#7A5B22]'
                                    : 'text-[#7D2614]'
                              }`}
                            >
                              {rep?.readiness.replace('_', ' ') || 'ready'}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <select
                              value={rule.status}
                              onChange={(e) => {
                                const nextStatus = e.target.value as PublicationStatus;
                                updatePageRuleLocal(rule.key, {
                                  status: nextStatus,
                                  ...(nextStatus === 'demo_preview' ? { includeInDemo: true } : {}),
                                });
                              }}
                              className={`border px-2 py-1 text-[11px] bg-[#FAF7F2] ${stMeta.tone}`}
                            >
                              {ALL_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {PUBLICATION_STATUS_META[st].label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(rule.allowInPrivate)}
                              onChange={(e) =>
                                updatePageRuleLocal(rule.key, { allowInPrivate: e.target.checked })
                              }
                              className="accent-[#445648] cursor-pointer"
                              aria-label={`Allow ${rule.label} in Private Mode`}
                            />
                          </td>
                          <td className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={rule.includeInDemo}
                              onChange={(e) =>
                                updatePageRuleLocal(rule.key, { includeInDemo: e.target.checked })
                              }
                              className="accent-[#445648] cursor-pointer"
                              aria-label={`Include ${rule.label} in Public Demo`}
                            />
                          </td>
                          <td className="py-3 px-3">
                            <div
                              className={`text-[11px] font-medium ${
                                rep?.effectivePublicVisibility === 'visible'
                                  ? 'text-[#2F4533]'
                                  : rep?.effectivePublicVisibility === 'under_development'
                                    ? 'text-[#7A5B22]'
                                    : 'text-[#5E584F]'
                              }`}
                            >
                              {rep?.effectivePublicVisibility === 'visible'
                                ? 'Visible'
                                : rep?.effectivePublicVisibility === 'under_development'
                                  ? 'Notice'
                                  : 'Hidden'}
                            </div>
                            {rep && rep.effectivePublicVisibility !== 'visible' && (
                              <div className="text-[10px] text-[#8B7460] max-w-[170px] leading-snug">
                                {rep.reason}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canQuickPublish && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={async () => {
                                    const inPrivate = publicConfig.siteMode === 'development_private';
                                    const nextConfig: PublicContentVisibilityConfig = {
                                      ...publicConfig,
                                      menuItems: inPrivate
                                        ? publicConfig.menuItems.map((mi) =>
                                            mi.id === rule.key &&
                                            (mi.mode === 'under_development' ||
                                              mi.mode === 'hidden' ||
                                              mi.mode === 'preview_only')
                                              ? { ...mi, mode: 'published' }
                                              : mi,
                                          )
                                        : publicConfig.menuItems,
                                      pages: {
                                        ...publicConfig.pages,
                                        [rule.key]: {
                                          ...rule,
                                          status: 'published',
                                          ...(inPrivate
                                            ? { allowInPrivate: true }
                                            : { includeInDemo: true }),
                                        },
                                      },
                                    };
                                    await persistConfig(nextConfig, {
                                      action: inPrivate ? 'allow_in_private' : 'quick_publish_page',
                                      targetType: rule.kind === 'feature' ? 'section' : rule.kind,
                                      targetKey: rule.key,
                                      previousValue: rule.status,
                                      newValue: inPrivate ? 'published (allowInPrivate)' : 'published',
                                      summary: inPrivate
                                        ? `Allowed "${rule.label}" while staying in Development / Private Mode.`
                                        : `Published "${rule.label}" and enabled it in Demo.`,
                                    });
                                  }}
                                  className="px-2.5 py-1 border border-[#445648] bg-[#E8EFE9] text-[#2F4533] hover:bg-[#DCE7DE] cursor-pointer"
                                >
                                  {publicConfig.siteMode === 'development_private' ? 'Allow in Private' : 'Publish'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedPageKey(rule.key)}
                                className="px-2.5 py-1 border border-[#D8D1C6] bg-[#F5F1E9] hover:border-[#232323] cursor-pointer"
                              >
                                Configure
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
              <div className="p-4 border-t border-[#D8D1C6] bg-[#F5F1E9] flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    persistConfig(publicConfig, {
                      action: 'save_page_rules',
                      targetType: 'page',
                      targetKey: 'all_pages',
                      previousValue: 'previous',
                      newValue: 'updated',
                      summary: 'Saved page & feature visibility rules.',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save All Page Rules
                </button>
              </div>
            </div>

            {/* Individual Page Control Panel */}
            <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-5 space-y-5">
            {!selectedPageRule ? (
              <div className="py-12 text-center space-y-2 text-xs text-[#6E5B4A]">
                <p className="font-serif text-xl text-[#232323]">Individual Page Control</p>
                <p>Select any row and click Configure to edit its empty-state policy, publication workflow, Under Development notice, or admin-only notes.</p>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2 border-b border-[#E5DFD3] pb-3">
                  <div>
                    <p className="text-[10.5px] uppercase tracking-[0.12em] text-[#6E5B4A]">
                      {selectedPageRule.kind}
                    </p>
                    <h3 className="font-serif text-2xl text-[#232323]">{selectedPageRule.label}</h3>
                    {selectedPageReport && (
                      <p className="text-[11px] text-[#5E584F] mt-0.5">{selectedPageReport.reason}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPageKey(null)}
                    className="p-1 text-[#6E5B4A] hover:text-[#232323] cursor-pointer"
                    aria-label="Close detail panel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <label className="block space-y-1">
                    <span className="text-[#5E584F]">Empty-section policy</span>
                    <select
                      value={selectedPageRule.emptyPolicy}
                      onChange={(e) =>
                        updatePageRuleLocal(selectedPageRule.key, {
                          emptyPolicy: e.target.value as EmptyStatePolicy,
                        })
                      }
                      className="w-full border border-[#D8D1C6] bg-[#F5F1E9] px-2.5 py-2"
                    >
                      {EMPTY_POLICIES.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[#5E584F]">Publication policy</span>
                    <select
                      value={selectedPageRule.publicationPolicy}
                      onChange={(e) =>
                        updatePageRuleLocal(selectedPageRule.key, {
                          publicationPolicy: e.target.value as PublicationPolicy,
                        })
                      }
                      className="w-full border border-[#D8D1C6] bg-[#F5F1E9] px-2.5 py-2"
                    >
                      <option value="manual">Manual Approval Required (Recommended)</option>
                      <option value="auto_low_risk">Auto-publish low-risk approved additions</option>
                    </select>
                  </label>

                  <div className="border-t border-[#E5DFD3] pt-3 space-y-2.5">
                    <p className="font-medium text-[#232323]">Under Development Notice Copy</p>
                    {(() => {
                      const defaults = resolveNoticeForTarget(selectedPageRule.key);
                      const cur = selectedPageRule.notice || {};
                      return (
                        <>
                          <input
                            placeholder={defaults.statusLabel}
                            value={cur.statusLabel ?? ''}
                            onChange={(e) =>
                              updatePageRuleLocal(selectedPageRule.key, {
                                notice: { ...cur, statusLabel: e.target.value },
                              })
                            }
                            className="w-full border border-[#D8D1C6] bg-[#F5F1E9] px-2.5 py-1.5"
                          />
                          <input
                            placeholder={defaults.heading}
                            value={cur.heading ?? ''}
                            onChange={(e) =>
                              updatePageRuleLocal(selectedPageRule.key, {
                                notice: { ...cur, heading: e.target.value },
                              })
                            }
                            className="w-full border border-[#D8D1C6] bg-[#F5F1E9] px-2.5 py-1.5"
                          />
                          <textarea
                            rows={3}
                            placeholder={defaults.message}
                            value={cur.message ?? ''}
                            onChange={(e) =>
                              updatePageRuleLocal(selectedPageRule.key, {
                                notice: { ...cur, message: e.target.value },
                              })
                            }
                            className="w-full border border-[#D8D1C6] bg-[#F5F1E9] px-2.5 py-1.5"
                          />
                          <input
                            placeholder="Expected availability (optional — leave blank if unknown)"
                            value={cur.expectedDate ?? ''}
                            onChange={(e) =>
                              updatePageRuleLocal(selectedPageRule.key, {
                                notice: { ...cur, expectedDate: e.target.value },
                              })
                            }
                            className="w-full border border-[#D8D1C6] bg-[#F5F1E9] px-2.5 py-1.5"
                          />
                          <input
                            placeholder="Optional contact or contribution note"
                            value={cur.contactNote ?? ''}
                            onChange={(e) =>
                              updatePageRuleLocal(selectedPageRule.key, {
                                notice: { ...cur, contactNote: e.target.value },
                              })
                            }
                            className="w-full border border-[#D8D1C6] bg-[#F5F1E9] px-2.5 py-1.5"
                          />
                        </>
                      );
                    })()}
                  </div>

                  <div className="border-t border-[#E5DFD3] pt-3 space-y-1.5">
                    <p className="font-medium text-[#232323]">Admin-Only Internal Note</p>
                    <p className="text-[10.5px] text-[#6E5B4A]">
                      Stored separately in an admin-only collection. Never visible to visitors.
                    </p>
                    <textarea
                      rows={2}
                      value={adminState.adminNotes[`page:${selectedPageRule.key}`] || ''}
                      onChange={(e) =>
                        setAdminState({
                          ...adminState,
                          adminNotes: {
                            ...adminState.adminNotes,
                            [`page:${selectedPageRule.key}`]: e.target.value,
                          },
                        })
                      }
                      placeholder="Private planning note..."
                      className="w-full border border-[#D8D1C6] bg-[#F5F1E9] px-2.5 py-1.5"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        persistConfig(
                          publicConfig,
                          {
                            action: 'update_page_detail',
                            targetType: selectedPageRule.kind === 'feature' ? 'section' : selectedPageRule.kind,
                            targetKey: selectedPageRule.key,
                            previousValue: 'updated',
                            newValue: selectedPageRule.status,
                            summary: `Updated visibility settings and notice copy for ${selectedPageRule.label}.`,
                          },
                          adminState,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#232323] text-[#F5F1E9] cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Page Control
                    </button>
                    {onPreviewAsVisitor && selectedPageRule.kind === 'page' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handlePreviewWithSync(selectedPageRule.key as SectionId)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#445648] text-[#445648] cursor-pointer disabled:opacity-60"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          </div>
        </div>
      )}

      {/* 3. CONTENT READINESS & MISSING MATERIALS */}
      {subTab === 'readiness' && readiness && (
        <div className="space-y-6">
          <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={readinessGroupFilter}
                onChange={(e) => setReadinessGroupFilter(e.target.value as MissingMaterialGroup | 'all')}
                className="border border-[#D8D1C6] bg-[#F5F1E9] px-3 py-1.5"
              >
                <option value="all">All 6 Categories</option>
                {(Object.keys(MISSING_GROUP_META) as MissingMaterialGroup[]).map((g) => (
                  <option key={g} value={g}>
                    {MISSING_GROUP_META[g].label}
                  </option>
                ))}
              </select>
              <select
                value={readinessPriorityFilter}
                onChange={(e) => setReadinessPriorityFilter(e.target.value as MissingMaterialPriority | 'all')}
                className="border border-[#D8D1C6] bg-[#F5F1E9] px-3 py-1.5"
              >
                <option value="all">All Priorities</option>
                <option value="high">High priority</option>
                <option value="medium">Medium priority</option>
                <option value="low">Low priority</option>
              </select>
            </div>
            <div className="text-[#5E584F] tabular-nums">
              {readiness.counts.totalMissingRequired} required · {readiness.counts.totalMissingOptional} optional missing
            </div>
          </div>

          {groupedMissing.length === 0 ? (
            <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-10 text-center space-y-2">
              <p className="font-serif text-2xl text-[#2F4533]">All tracked materials are ready</p>
              <p className="text-xs text-[#5E584F]">No missing items match the current filter.</p>
            </div>
          ) : (
            groupedMissing.map(([groupKey, items]) => (
              <div key={groupKey} className="bg-[#FAF7F2] border border-[#D8D1C6] overflow-hidden">
                <div className="px-5 py-3.5 bg-[#EFE9DD] border-b border-[#D8D1C6]">
                  <h3 className="font-serif text-xl text-[#232323]">{MISSING_GROUP_META[groupKey].label}</h3>
                  <p className="text-[11px] text-[#6E5B4A]">{MISSING_GROUP_META[groupKey].description}</p>
                </div>
                <div className="divide-y divide-[#E5DFD3]">
                  {items.map((item) => (
                    <div key={item.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                      <div className="space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[#232323]">{item.pageLabel}</span>
                          <span className="text-[#8B7460]">·</span>
                          <span className={`uppercase text-[10px] tracking-[0.08em] ${
                            item.priority === 'high' ? 'text-[#7D2614]' : item.priority === 'medium' ? 'text-[#7A5B22]' : 'text-[#5E584F]'
                          }`}>
                            {item.priority} priority
                          </span>
                          <span className="text-[10px] text-[#6E5B4A]">
                            ({item.required ? 'Required' : 'Optional'})
                          </span>
                        </div>
                        <p className="text-[#3E3A35]">{item.description}</p>
                        <p className="text-[11px] text-[#6E5B4A]">{item.suggestedAction}</p>
                        <input
                          type="text"
                          value={adminState.adminNotes[`missing:${item.id}`] || ''}
                          onChange={(e) =>
                            setAdminState({
                              ...adminState,
                              adminNotes: {
                                ...adminState.adminNotes,
                                [`missing:${item.id}`]: e.target.value,
                              },
                            })
                          }
                          placeholder="Add admin-only note..."
                          className="mt-1 w-full max-w-md border border-[#E5DFD3] bg-[#F5F1E9] px-2.5 py-1 text-[11px]"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await saveVisibilityAdminState({
                              ...adminState,
                              lastReviewedAt: {
                                ...adminState.lastReviewedAt,
                                [item.id]: new Date().toISOString().slice(0, 10),
                              },
                            });
                            onFlash('Admin note saved privately.');
                          }}
                          className="px-3 py-1.5 border border-[#D8D1C6] bg-[#F5F1E9] cursor-pointer"
                        >
                          Save Note
                        </button>
                        {onOpenAdminTab && (
                          <button
                            type="button"
                            onClick={() => onOpenAdminTab(item.adminTab)}
                            className="px-3 py-1.5 border border-[#445648] text-[#445648] cursor-pointer"
                          >
                            Manage Content
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 4. PUBLIC DEMO CONTENT & RECORD-LEVEL CONTROL */}
      {subTab === 'demo_records' && (
        <div className="space-y-4">
          <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8B7460] absolute left-2.5 top-2" />
                  <input
                    value={recordSearch}
                    onChange={(e) => setRecordSearch(e.target.value)}
                    placeholder="Search records..."
                    className="pl-8 pr-3 py-1.5 border border-[#D8D1C6] bg-[#F5F1E9] w-56"
                  />
                </div>
                <select
                  value={recordCollectionFilter}
                  onChange={(e) => setRecordCollectionFilter(e.target.value as RecordCollectionKey | 'all')}
                  className="border border-[#D8D1C6] bg-[#F5F1E9] px-3 py-1.5"
                >
                  <option value="all">All Collections ({allRecordRows.length})</option>
                  {(Object.keys(RECORD_COLLECTION_LABELS) as RecordCollectionKey[]).map((col) => (
                    <option key={col} value={col}>
                      {RECORD_COLLECTION_LABELS[col]}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#4E4840]">
                  <input
                    type="checkbox"
                    checked={recordEligibleOnly}
                    onChange={(e) => setRecordEligibleOnly(e.target.checked)}
                    className="accent-[#445648]"
                  />
                  Approved public-eligible only
                </label>
              </div>
              <span className="text-[#6E5B4A] tabular-nums">
                Showing {filteredRecordRows.length} of {allRecordRows.length} records
              </span>
            </div>

            {selectedRecordKeys.length > 0 && (
              <div className="pt-3 border-t border-[#E5DFD3] flex flex-wrap items-center gap-2.5">
                <span className="font-medium text-[#232323]">{selectedRecordKeys.length} selected:</span>
                <select
                  value={batchAction}
                  onChange={(e) => setBatchAction(e.target.value as typeof batchAction)}
                  className="border border-[#D8D1C6] bg-[#F5F1E9] px-2.5 py-1.5"
                >
                  <option value="demo_include">Include in Public Demo</option>
                  <option value="demo_exclude">Exclude from Public Demo</option>
                  <option value="publish">Mark Published</option>
                  <option value="ready_for_review">Mark Ready for Review</option>
                  <option value="under_development">Mark Under Development</option>
                  <option value="draft">Mark Draft</option>
                  <option value="hide">Hide from Public</option>
                  <option value="archive">Archive</option>
                </select>
                <button
                  type="button"
                  onClick={() => setConfirmBatchOpen(true)}
                  className="px-3.5 py-1.5 bg-[#232323] text-[#F5F1E9] cursor-pointer"
                >
                  Apply Batch Action
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRecordKeys([])}
                  className="px-2.5 py-1.5 text-[#6E5B4A] cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="bg-[#FAF7F2] border border-[#D8D1C6] overflow-x-auto">
            {filteredRecordRows.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#6E5B4A]">
                No records found matching this filter. Add content in the manager tabs to curate Public Demo selections.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D8D1C6] bg-[#EFE9DD] text-[#5E584F]">
                    <th className="py-2.5 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={
                          filteredRecordRows.length > 0 &&
                          filteredRecordRows.every((r) => selectedRecordKeys.includes(`${r.collection}:${r.id}`))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedRecordKeys(filteredRecordRows.map((r) => `${r.collection}:${r.id}`));
                          } else {
                            setSelectedRecordKeys([]);
                          }
                        }}
                        className="accent-[#445648]"
                      />
                    </th>
                    <th className="py-2.5 px-3 font-medium">Record</th>
                    <th className="py-2.5 px-3 font-medium">Collection</th>
                    <th className="py-2.5 px-3 font-medium">DB Status</th>
                    <th className="py-2.5 px-3 font-medium">Visibility Label</th>
                    <th className="py-2.5 px-3 font-medium text-right">Public Demo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]">
                  {filteredRecordRows.slice(0, 150).map((row) => {
                    const key = `${row.collection}:${row.id}`;
                    const checked = selectedRecordKeys.includes(key);
                    const inDemo = isInDemoAllowlist(row.collection, row.id);
                    const curStatus: PublicationStatus =
                      adminState.recordStatuses[key] || (row.eligible ? (inDemo ? 'demo_preview' : 'published') : 'draft');
                    return (
                      <tr key={key} className="hover:bg-[#F5F1E9]/60">
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedRecordKeys((prev) =>
                                e.target.checked ? [...prev, key] : prev.filter((x) => x !== key),
                              )
                            }
                            className="accent-[#445648]"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#232323] truncate max-w-[260px]">{row.title}</div>
                          <div className="text-[10.5px] text-[#6E5B4A]">{row.meta}</div>
                        </td>
                        <td className="py-2.5 px-3 text-[#4E4840]">{RECORD_COLLECTION_LABELS[row.collection]}</td>
                        <td className="py-2.5 px-3">
                          {row.eligible ? (
                            <span className="text-[#2F4533]">{row.dbStatus}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#7D2614]">
                              <EyeOff className="w-3 h-3" /> {row.isPrivate ? 'private' : row.dbStatus}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={curStatus}
                            onChange={(e) => setRecordStatusOverride(row, e.target.value as PublicationStatus)}
                            className="border border-[#D8D1C6] bg-[#F5F1E9] px-2 py-1 text-[11px]"
                          >
                            {ALL_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {PUBLICATION_STATUS_META[st].label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={!row.eligible || saving}
                            onClick={() => toggleRecordDemo(row)}
                            className={`px-2.5 py-1 border text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              inDemo
                                ? 'border-[#445648] bg-[#E2ECE3] text-[#26422C]'
                                : 'border-[#D8D1C6] bg-[#F5F1E9] text-[#4E4840]'
                            }`}
                          >
                            {inDemo ? 'In Demo' : 'Include in Demo'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* 5. DYNAMIC MENU MANAGER */}
      {subTab === 'menu' && (
        <div className="space-y-4">
          <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
            <label className="flex items-start gap-3 cursor-pointer max-w-3xl">
              <input
                type="checkbox"
                disabled={saving}
                checked={Boolean(publicConfig.keepTopMenuVisible)}
                onChange={(e) => handleKeepTopMenuToggle(e.target.checked)}
                className="mt-0.5 accent-[#445648]"
              />
              <span className="space-y-1">
                <strong className="block text-[#232323]">
                  Keep top menu headings visible in {WEBSITE_MODE_META[publicConfig.siteMode].label} (never unlocks restricted content)
                </strong>
                <span className="block text-[#5E584F] leading-relaxed">
                  Headings with <strong>Top Bar</strong> checked stay visible across modes. Whenever the active site mode or page status restricts a section, it shows <em>Soon</em> and opens its notice on click. Click <strong>Allow Content</strong> on any ready row to open ONLY that tab’s content while keeping all other menus as <em>Soon</em>—even while staying in <strong>Development / Private Mode</strong>.
                </span>
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {publicConfig.siteMode === 'development_private' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleModeChange('public_demo')}
                  className="px-3.5 py-2 border border-[#445648] bg-[#E8EFE9] text-[#2F4533] text-xs font-medium cursor-pointer"
                >
                  Switch to Public Demo
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  persistConfig(publicConfig, {
                    action: 'save_menu_config',
                    targetType: 'menu',
                    targetKey: 'navigation',
                    previousValue: 'previous',
                    newValue: `${publicConfig.menuItems.length} items, keepVisible=${Boolean(publicConfig.keepTopMenuVisible)}`,
                    summary: 'Updated navigation menu order, labels, top-bar visibility, and keep-visible setting.',
                  })
                }
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#232323] text-[#F5F1E9] text-xs font-medium cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Navigation Menu
              </button>
            </div>
          </div>
          <div className="bg-[#FAF7F2] border border-[#D8D1C6] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
              <tr className="border-b border-[#D8D1C6] bg-[#EFE9DD] text-[#5E584F]">
                <th className="py-3 px-3 font-medium">Order</th>
                <th className="py-3 px-3 font-medium">Label</th>
                <th className="py-3 px-3 font-medium">Group</th>
                <th className="py-3 px-3 font-medium">Mode</th>
                <th className="py-3 px-2 font-medium text-center">Desktop</th>
                <th className="py-3 px-2 font-medium text-center">Mobile</th>
                <th className="py-3 px-2 font-medium text-center">Top Bar</th>
                <th className="py-3 px-2 font-medium text-center">Footer</th>
                <th className="py-3 px-3 font-medium">Active Mode Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DFD3]">
              {(() => {
                const visitorMenuMap = archiveSnapshot
                  ? new Map(
                      resolveNavigationMenu(archiveSnapshot, publicConfig, readiness, {
                        isAdmin: false,
                        lifeEventsCount: lifeEvents.length,
                      }).map((rm) => [rm.id, rm]),
                    )
                  : new Map();
                return [...publicConfig.menuItems]
                  .sort((a, b) => a.orderIndex - b.orderIndex)
                  .map((m) => {
                    const resolved = visitorMenuMap.get(m.id);
                    const access = archiveSnapshot
                      ? evaluatePageAccess(m.id, archiveSnapshot, publicConfig, {
                          isAdmin: false,
                          lifeEventsCount: lifeEvents.length,
                        })
                      : null;
                    const resultText = !resolved
                      ? 'Hidden'
                      : resolved.effectiveAction === 'open' && access?.access === 'allow'
                        ? access.showDemoBadge && m.id !== 'home'
                          ? 'Open (Demo)'
                          : 'Open'
                        : access && access.access !== 'allow'
                          ? `Soon → ${access.notice.statusLabel || 'Under Development'}`
                          : 'Soon → Notice';
                    const resultTone = !resolved
                      ? 'text-[#6E675E]'
                      : resolved.effectiveAction === 'open' && access?.access === 'allow'
                        ? 'text-[#2F4533] font-medium'
                        : 'text-[#7A5B22] font-medium';
                    return (
                  <tr key={m.id} className="hover:bg-[#F5F1E9]/60">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveMenuOrder(m.id, -1)}
                          className="p-1 border border-[#D8D1C6] bg-[#F5F1E9] cursor-pointer"
                          aria-label={`Move ${m.label} up`}
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveMenuOrder(m.id, 1)}
                          className="p-1 border border-[#D8D1C6] bg-[#F5F1E9] cursor-pointer"
                          aria-label={`Move ${m.label} down`}
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        value={m.label}
                        onChange={(e) => updateMenuItemLocal(m.id, { label: e.target.value })}
                        className="border border-[#D8D1C6] bg-[#F5F1E9] px-2 py-1 w-40"
                      />
                      {m.shortLabel && m.shortLabel !== m.label && (
                        <div className="text-[10px] text-[#6E5B4A] mt-0.5">
                          Header label: {m.shortLabel}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={m.group}
                        onChange={(e) => updateMenuItemLocal(m.id, { group: e.target.value as MenuGroupKey })}
                        className="border border-[#D8D1C6] bg-[#F5F1E9] px-2 py-1"
                      >
                        {(Object.keys(MENU_GROUP_LABELS) as MenuGroupKey[]).map((gk) => (
                          <option key={gk} value={gk}>
                            {MENU_GROUP_LABELS[gk]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={m.mode}
                        onChange={(e) => updateMenuItemLocal(m.id, { mode: e.target.value as MenuVisibilityMode })}
                        className="border border-[#D8D1C6] bg-[#F5F1E9] px-2 py-1"
                      >
                        {MENU_MODES.map((mm) => (
                          <option key={mm.value} value={mm.value}>
                            {mm.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={m.showDesktop}
                        onChange={(e) => updateMenuItemLocal(m.id, { showDesktop: e.target.checked })}
                        className="accent-[#445648]"
                      />
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={m.showMobile}
                        onChange={(e) => updateMenuItemLocal(m.id, { showMobile: e.target.checked })}
                        className="accent-[#445648]"
                      />
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={m.showInPrimaryBar}
                        onChange={(e) => updateMenuItemLocal(m.id, { showInPrimaryBar: e.target.checked })}
                        className="accent-[#445648]"
                      />
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <input
                        type="checkbox"
                        checked={m.showInFooter}
                        onChange={(e) => updateMenuItemLocal(m.id, { showInFooter: e.target.checked })}
                        className="accent-[#445648]"
                      />
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className={resultTone}>{resultText}</span>
                        {publicConfig.siteMode !== 'original' &&
                          m.id !== 'admin' &&
                          (resolved?.effectiveAction === 'open' && access?.access === 'allow' ? (
                            m.id !== 'home' && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={async () => {
                                  const curRule = publicConfig.pages[m.id];
                                  if (!curRule) return;
                                  const nextConfig: PublicContentVisibilityConfig = {
                                    ...publicConfig,
                                    menuItems: publicConfig.menuItems.map((mi) =>
                                      mi.id === m.id ? { ...mi, mode: 'under_development' } : mi,
                                    ),
                                    pages: {
                                      ...publicConfig.pages,
                                      [m.id]: {
                                        ...curRule,
                                        allowInPrivate: false,
                                        includeInDemo: false,
                                        status:
                                          publicConfig.siteMode === 'full_public'
                                            ? 'under_development'
                                            : curRule.status,
                                      },
                                    },
                                  };
                                  await persistConfig(nextConfig, {
                                    action: 'restrict_menu_to_notice',
                                    targetType: 'menu',
                                    targetKey: m.id,
                                    previousValue: 'open',
                                    newValue: 'under_development',
                                    summary: `Restricted "${m.label}" to notice while keeping its menu heading visible.`,
                                  });
                                }}
                                className="px-2 py-0.5 border border-[#D8D1C6] bg-[#F5F1E9] text-[10px] text-[#5E584F] hover:border-[#232323] cursor-pointer"
                              >
                                Keep Notice
                              </button>
                            )
                          ) : (
                            readiness?.pages[m.id]?.readiness !== 'missing_materials' &&
                            readiness?.pages[m.id]?.readiness !== 'not_configured' && (
                              <button
                                type="button"
                                disabled={saving}
                                onClick={async () => {
                                  const curRule = publicConfig.pages[m.id];
                                  if (!curRule) return;
                                  const inPrivate = publicConfig.siteMode === 'development_private';
                                  const nextStatus: PublicationStatus =
                                    publicConfig.siteMode === 'public_demo' ? 'demo_preview' : 'published';
                                  const nextMenuMode: MenuVisibilityMode =
                                    publicConfig.siteMode === 'public_demo' ? 'public_demo' : 'published';
                                  const nextConfig: PublicContentVisibilityConfig = {
                                    ...publicConfig,
                                    menuItems: publicConfig.menuItems.map((mi) =>
                                      mi.id === m.id ? { ...mi, mode: nextMenuMode } : mi,
                                    ),
                                    pages: {
                                      ...publicConfig.pages,
                                      [m.id]: {
                                        ...curRule,
                                        status: nextStatus,
                                        ...(inPrivate
                                          ? { allowInPrivate: true }
                                          : { includeInDemo: true }),
                                      },
                                    },
                                  };
                                  await persistConfig(nextConfig, {
                                    action: 'allow_menu_content',
                                    targetType: 'menu',
                                    targetKey: m.id,
                                    previousValue: curRule.status,
                                    newValue: `${publicConfig.siteMode}:${nextStatus}`,
                                    summary: inPrivate
                                      ? `Allowed "${m.label}" content while staying in Development / Private Mode and keeping other menus restricted.`
                                      : `Allowed "${m.label}" content while keeping unapproved menus as notices.`,
                                  });
                                }}
                                className="px-2 py-0.5 border border-[#445648] bg-[#E8EFE9] text-[10px] text-[#2F4533] hover:bg-[#DCE7DE] cursor-pointer"
                              >
                                Allow Content
                              </button>
                            )
                          ))}
                      </div>
                    </td>
                  </tr>
                    );
                  });
              })()}
            </tbody>
          </table>
          <div className="p-4 border-t border-[#D8D1C6] bg-[#F5F1E9] flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                persistConfig(publicConfig, {
                  action: 'save_menu_config',
                  targetType: 'menu',
                targetKey: 'navigation',
                  previousValue: 'previous',
                  newValue: `${publicConfig.menuItems.length} items, keepVisible=${Boolean(publicConfig.keepTopMenuVisible)}`,
                  summary: 'Updated navigation menu order, labels, top-bar visibility, and keep-visible setting.',
                })
              }
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Navigation Menu
            </button>
          </div>
        </div>
        </div>
      )}

      {/* 6. AUDIT LOG */}
      {subTab === 'audit' && (
        <div className="bg-[#FAF7F2] border border-[#D8D1C6] divide-y divide-[#E5DFD3] text-xs">
          {auditLog.length === 0 ? (
            <div className="p-10 text-center text-[#6E5B4A]">
              No visibility changes have been recorded yet.
            </div>
          ) : (
            auditLog.map((entry) => (
              <div key={entry.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-[#232323] font-medium">{entry.summary}</p>
                  <p className="text-[11px] text-[#6E5B4A]">
                    {entry.targetType} · {entry.targetKey} · {entry.previousValue} → {entry.newValue}
                  </p>
                </div>
                <div className="text-[10.5px] text-[#8B7460] shrink-0">
                  {entry.actorEmail || 'Admin'}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Batch Confirmation Modal */}
      {confirmBatchOpen && (
        <div className="fixed inset-0 z-50 bg-[#1B1A17]/60 flex items-center justify-center p-4">
          <div className="bg-[#FAF7F2] border border-[#D8D1C6] max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#7A5B22] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="font-serif text-2xl text-[#232323]">Confirm batch action</h3>
                <p className="text-xs text-[#4E4840] leading-relaxed">
                  Apply <strong>{batchAction.replace(/_/g, ' ')}</strong> to{' '}
                  <strong>{selectedRecordKeys.length}</strong> selected record(s)? Private or pending records will never be made public automatically.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmBatchOpen(false)}
                className="px-4 py-2 border border-[#D8D1C6] text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={executeBatchAction}
                className="px-4 py-2 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer"
              >
                Confirm &amp; Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
