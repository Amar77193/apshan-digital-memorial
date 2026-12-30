import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { Check, Copy, Eye, EyeOff, Lock, LogOut, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { MediaInput } from './MediaInput';
import { NavbarSpeedAdminCard } from './nav/NavbarSpeedControl';
import { invalidateExtendedAdminCache } from '../lib/archiveService';
import { encodeMemoryBodyWithMeta, getReviewTierLabel, parseMemoryEntry } from '../lib/personalMemoryMeta';
import { queryGpsPermissionState, recordVisitorLog, requestBrowserGps } from '../lib/visitorLogService';
import {
  addCuratorAudio,
  checkIsUserAdmin,
  deleteMemorialCandle,
  formatContributor,
  formatTimestamp,
  initializeDefaultStructure,
  invalidateAdminWorkspaceCache,
  invalidatePublicArchiveCache,
  loadAdminWorkspace,
  moderateMemorialCandle,
  moderateRecord,
  removeDocument,
  saveAdminRecord,
  saveCandleVarietiesConfig,
  saveContinuingTimeConfig,
  saveGardenEvent,
  saveLegacyInitiative,
  saveMuseumItem,
  saveMuseumRoom,
  saveReflectionPassage,
  saveSiteConfig,
  updateAudioRecordingDetails,
  updateGardenPlantDetails,
  updateMemorialCandleDetails,
  updateMemoryDetails,
  updateQuiltTileDetails,
  updateTableEntryDetails,
  type AdminWorkspaceData,
} from '../lib/memorialService';
import {
  DEFAULT_CONTINUING_TIME_CONFIG,
  formatKathmanduDateTime,
  kathmanduDateTimeToUtcMs,
} from '../lib/continuingTime';
import { GARDEN_BEDS, resolvePlantWorldPos, worldToLegacyPercent } from '../lib/gardenCatalog';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../lib/firebase';
import { AUDIO_CATEGORY_LABELS } from '../lib/defaults';
import type {
  AudioCategory,
  ContinuingTimeConfig,
  GardenPlant,
  MemoryFormat,
  MemoryPromptKey,
  ModerationStatus,
  MuseumItemKind,
  QuiltIllustrationKey,
  QuiltTextureTheme,
  QuiltTileType,
  SectionId,
  SiteConfig,
  TableCategory,
} from '../types/memorial';

import type { PublicContentVisibilityConfig } from '../types/visibility';

const ArchiveAdminPanel = lazy(() =>
  import('./ArchiveAdminPanel').then((m) => ({ default: m.ArchiveAdminPanel })),
);
const CompanionAdminTab = lazy(() =>
  import('./CompanionAdminTab').then((m) => ({ default: m.CompanionAdminTab })),
);
const ContributionReviewTab = lazy(() =>
  import('./admin/ContributionReviewTab').then((m) => ({ default: m.ContributionReviewTab })),
);
const ContributionSettingsTab = lazy(() =>
  import('./admin/ContributionSettingsTab').then((m) => ({ default: m.ContributionSettingsTab })),
);
const ContentControlDashboard = lazy(() =>
  import('./admin/ContentControlDashboard').then((m) => ({ default: m.ContentControlDashboard })),
);
const MusicManagerTab = lazy(() =>
  import('./admin/MusicManagerTab').then((m) => ({ default: m.MusicManagerTab })),
);
const CandlesAdminPanel = lazy(() =>
  import('./garden/CandlesAdminPanel').then((m) => ({ default: m.CandlesAdminPanel })),
);
const PersonalMemoriesImportPanel = lazy(() =>
  import('./PersonalMemoriesImportPanel').then((m) => ({ default: m.PersonalMemoriesImportPanel })),
);
const VisitorLogsTab = lazy(() =>
  import('./VisitorLogsTab').then((m) => ({ default: m.VisitorLogsTab })),
);
const AccessGatesAdminTab = lazy(() =>
  import('./admin/AccessGatesAdminTab').then((m) => ({ default: m.AccessGatesAdminTab })),
);

interface AdminDashboardProps {
  user: User | null;
  onArchiveUpdated: () => Promise<void>;
  onNavigate?: (section: SectionId) => void;
  onVisibilityUpdated?: (config?: PublicContentVisibilityConfig) => Promise<void> | void;
  onPreviewAsVisitor?: (section?: SectionId) => void;
}

type AdminTab =
  | 'visibility'
  | 'profile'
  | 'archive'
  | 'contributions'
  | 'contribution_settings'
  | 'moderation'
  | 'museum'
  | 'audio'
  | 'music'
  | 'quilt'
  | 'garden'
  | 'legacy'
  | 'reflections'
  | 'companion'
  | 'access_gates'
  | 'visitors'
  | 'privacy';

const TABS: { id: AdminTab; label: string }[] = [
  { id: 'visibility', label: 'Content & Visibility' },
  { id: 'profile', label: 'Profile & Writing' },
  { id: 'archive', label: 'Archive & Importers' },
  { id: 'contributions', label: 'Contribution Review' },
  { id: 'contribution_settings', label: 'Contribution Settings' },
  { id: 'moderation', label: 'Memory Moderation' },
  { id: 'museum', label: 'Museum & Photos' },
  { id: 'audio', label: 'Voice Archive' },
  { id: 'music', label: 'Music & Sound' },
  { id: 'quilt', label: 'Quilt Manager' },
  { id: 'garden', label: 'Garden Manager' },
  { id: 'legacy', label: 'Legacy & Volunteers' },
  { id: 'reflections', label: 'Reflections' },
  { id: 'companion', label: 'Memory Companion' },
  { id: 'access_gates', label: 'Access & Questions' },
  { id: 'visitors', label: 'Visitor Logs' },
  { id: 'privacy', label: 'Privacy & Admins' },
];

export function AdminDashboard({
  user,
  onArchiveUpdated,
  onNavigate,
  onVisibilityUpdated,
  onPreviewAsVisitor,
}: AdminDashboardProps) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [workspace, setWorkspace] = useState<AdminWorkspaceData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('visibility');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Editable Profile draft
  const [profileDraft, setProfileDraft] = useState<SiteConfig | null>(null);
  const [timeConfigDraft, setTimeConfigDraft] = useState<ContinuingTimeConfig>(
    DEFAULT_CONTINUING_TIME_CONFIG,
  );
  const [savingTimeConfig, setSavingTimeConfig] = useState(false);

  // Room & Museum Item creation/editing drafts
  const museumFormRef = useRef<HTMLFormElement | null>(null);
  const roomFormRef = useRef<HTMLFormElement | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [newRoom, setNewRoom] = useState({ roomKey: '', title: '', subtitle: '', description: '', orderIndex: 6, isPublic: true });
  const [newItem, setNewItem] = useState({
    roomId: 'early-years',
    kind: 'milestone' as MuseumItemKind,
    title: '',
    subtitle: '',
    description: '',
    category: '',
    dateLabel: '',
    mediaUrl: '',
    objectIcon: 'sparkles',
    orderIndex: 1,
  });

  const resetRoomDraft = () => {
    setEditingRoomId(null);
    setNewRoom({
      roomKey: '',
      title: '',
      subtitle: '',
      description: '',
      orderIndex: (workspace?.rooms.length ?? 5) + 1,
      isPublic: true,
    });
  };

  const resetMuseumItemDraft = () => {
    setEditingItemId(null);
    setNewItem((prev) => ({
      roomId: workspace?.rooms[0]?.id || prev.roomId || 'early-years',
      kind: 'milestone',
      title: '',
      subtitle: '',
      description: '',
      category: '',
      dateLabel: '',
      mediaUrl: '',
      objectIcon: 'sparkles',
      orderIndex: 1,
    }));
  };

  // Curator Audio draft
  const audioFormRef = useRef<HTMLFormElement | null>(null);
  const [editingAudioId, setEditingAudioId] = useState<string | null>(null);
  const [newAudio, setNewAudio] = useState({
    title: '',
    contributorName: '',
    isAnonymous: false,
    category: 'family' as AudioCategory,
    description: '',
    durationSeconds: 0,
    audioUrl: '',
    relatedPhotoUrl: '',
    transcript: '',
    status: 'approved' as ModerationStatus,
    isPrivate: false,
  });
  const resetAudioDraft = () => {
    setEditingAudioId(null);
    setNewAudio({
      title: '',
      contributorName: '',
      isAnonymous: false,
      category: 'family',
      description: '',
      durationSeconds: 0,
      audioUrl: '',
      relatedPhotoUrl: '',
      transcript: '',
      status: 'approved',
      isPrivate: false,
    });
  };

  // Inline Memory, Table & Quilt Editing drafts
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [savingMemory, setSavingMemory] = useState(false);
  const [memoryDraft, setMemoryDraft] = useState({
    promptKey: 'general' as MemoryPromptKey,
    format: 'text' as MemoryFormat,
    title: '',
    body: '',
    contributorName: '',
    isAnonymous: false,
    category: '',
    mediaUrl: '',
    dateLabel: '',
    status: 'approved' as ModerationStatus,
    isPrivate: false,
  });

  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [savingTable, setSavingTable] = useState(false);
  const [tableDraft, setTableDraft] = useState({
    category: 'unforgettable' as TableCategory,
    title: '',
    body: '',
    contributorName: '',
    isAnonymous: false,
    status: 'approved' as ModerationStatus,
    isPrivate: false,
  });

  const [editingQuiltId, setEditingQuiltId] = useState<string | null>(null);
  const [savingQuilt, setSavingQuilt] = useState(false);
  const [quiltDraft, setQuiltDraft] = useState({
    slotIndex: 0,
    tileType: 'memory' as QuiltTileType,
    title: '',
    memoryText: '',
    meaningfulWord: '',
    contributorName: '',
    isAnonymous: false,
    mediaUrl: '',
    textureTheme: 'ivory' as QuiltTextureTheme,
    illustrationKey: 'none' as QuiltIllustrationKey,
    status: 'approved' as ModerationStatus,
    isPrivate: false,
  });

  // Garden Event draft
  const eventFormRef = useRef<HTMLFormElement | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [newEvent, setNewEvent] = useState({
    title: '',
    dateLabel: '',
    location: '',
    description: '',
    progressReport: '',
    photoUrl: '',
    isPublic: true,
  });
  const resetEventDraft = () => {
    setEditingEventId(null);
    setNewEvent({
      title: '',
      dateLabel: '',
      location: '',
      description: '',
      progressReport: '',
      photoUrl: '',
      isPublic: true,
    });
  };

  // Legacy Initiative draft
  const initiativeFormRef = useRef<HTMLFormElement | null>(null);
  const [editingInitiativeId, setEditingInitiativeId] = useState<string | null>(null);
  const [newInitiative, setNewInitiative] = useState({
    title: '',
    category: 'Community service',
    purpose: '',
    description: '',
    location: '',
    plannedDate: '',
    progressPercent: 0,
    statusLabel: 'Planning',
    completedActivities: '',
    photoUrl: '',
    isPublic: true,
  });
  const resetInitiativeDraft = () => {
    setEditingInitiativeId(null);
    setNewInitiative({
      title: '',
      category: 'Community service',
      purpose: '',
      description: '',
      location: '',
      plannedDate: '',
      progressPercent: 0,
      statusLabel: 'Planning',
      completedActivities: '',
      photoUrl: '',
      isPublic: true,
    });
  };

  // Reflection draft
  const reflectionFormRef = useRef<HTMLFormElement | null>(null);
  const [editingReflectionId, setEditingReflectionId] = useState<string | null>(null);
  const [newReflection, setNewReflection] = useState({
    orderIndex: 5,
    title: '',
    body: '',
    pauseNote: '',
    isPublic: true,
  });
  const resetReflectionDraft = () => {
    setEditingReflectionId(null);
    setNewReflection({
      orderIndex: (workspace?.reflections.length ?? 4) + 1,
      title: '',
      body: '',
      pauseNote: '',
      isPublic: true,
    });
  };

  // Admin account draft
  const [newAdmin, setNewAdmin] = useState({
    uid: '',
    email: '',
    displayName: '',
    role: 'curator' as 'owner' | 'curator',
  });
  const [copiedUid, setCopiedUid] = useState(false);
  const [confirmRemoveAdminUid, setConfirmRemoveAdminUid] = useState<string | null>(null);

  const refreshWorkspace = useCallback(
    async (options: { syncPublic?: boolean; forceRefresh?: boolean } = {}) => {
      const { syncPublic = true, forceRefresh = true } = options;
      setLoadingData(true);
      setErrorMsg('');
      try {
        if (forceRefresh) {
          invalidateAdminWorkspaceCache();
          invalidatePublicArchiveCache();
          invalidateExtendedAdminCache();
        }
        const data = await loadAdminWorkspace({ forceRefresh });
        setWorkspace(data);
        setProfileDraft(data.config);
        setTimeConfigDraft(data.continuingTimeConfig || DEFAULT_CONTINUING_TIME_CONFIG);
        if (data.rooms[0]) {
          setNewItem((prev) => ({ ...prev, roomId: prev.roomId || data.rooms[0].id }));
        }
        if (syncPublic) {
          await onArchiveUpdated();
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load admin workspace.');
      } finally {
        setLoadingData(false);
      }
    },
    [onArchiveUpdated],
  );

  useEffect(() => {
    let active = true;
    const verify = async () => {
      if (!user) {
        setIsAdmin(false);
        setWorkspace(null);
        return;
      }
      setCheckingRole(true);
      const ok = await checkIsUserAdmin(user.uid, user.email, user.emailVerified);
      if (!active) return;
      setIsAdmin(ok);
      setCheckingRole(false);
      if (ok) {
        await refreshWorkspace({ syncPublic: false, forceRefresh: false });
      }
    };
    verify();
    return () => {
      active = false;
    };
  }, [user, refreshWorkspace]);

  const handleSignIn = async () => {
    setErrorMsg('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const signedUser = cred.user;
      if (signedUser) {
        const isAuthorized = await checkIsUserAdmin(
          signedUser.uid,
          signedUser.email,
          signedUser.emailVerified,
        );
        if (isAuthorized) {
          const perm = await queryGpsPermissionState();
          const gps =
            perm === 'granted'
              ? await requestBrowserGps(6000)
              : {
                  status: (perm === 'denied' ? 'denied' : perm === 'unsupported' ? 'unavailable' : 'skipped') as
                    | 'denied'
                    | 'unavailable'
                    | 'skipped',
                  hasGps: false,
                  lat: 0,
                  lng: 0,
                  accuracy: 0,
                };
          void recordVisitorLog({
            eventType: 'admin_login',
            gps,
            activeSection: 'admin',
            authUid: signedUser.uid,
            authEmail: signedUser.email || '',
          });
        }
      }
    } catch (err) {
      const code = (err as { code?: unknown })?.code;
      if (code === 'auth/unauthorized-domain') {
        const host = window.location.hostname;
        setErrorMsg(
          `This domain (${host}) is not authorized for Google Sign-In. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, then try again.`,
        );
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in was canceled or blocked.');
    }
  };

  const flash = (msg: string) => {
    setNotice(msg);
    setErrorMsg('');
    window.setTimeout(() => setNotice(''), 4000);
  };

  if (!user) {
    return (
      <div className="bg-[#F5F1E9] min-h-[75vh] flex items-center justify-center px-5 py-16">
        <div className="max-w-md w-full border border-[#D8D1C6] bg-[#FAF7F2] p-9 space-y-6 text-center">
          <Lock className="w-6 h-6 mx-auto text-[#617565]" strokeWidth={1.5} />
          <div className="space-y-2">
            <h1 className="font-serif text-3xl">Administrator access</h1>
            <p className="text-sm text-[#5E584F] leading-relaxed">
              Sign in with an authorized Google administrator account to curate exhibits, edit text, review private submissions, and moderate public contributions.
            </p>
          </div>
          {errorMsg && <p className="text-xs text-[#8C2D19]">{errorMsg}</p>}
          <button
            type="button"
            onClick={handleSignIn}
            className="w-full px-5 py-3 bg-[#232323] text-[#F5F1E9] text-sm font-medium hover:bg-[#3A3834] cursor-pointer"
          >
            Sign in with Google
          </button>
          <p className="text-[11px] text-[#7A7368]">
            Ordinary visitors never need to sign in to explore or contribute.
          </p>
        </div>
      </div>
    );
  }

  if (checkingRole) {
    return (
      <div className="bg-[#F5F1E9] min-h-[60vh] flex items-center justify-center text-sm text-[#5E584F]">
        Verifying administrator permissions...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="bg-[#F5F1E9] min-h-[75vh] flex items-center justify-center px-5 py-16">
        <div className="max-w-md w-full border border-[#D8D1C6] bg-[#FAF7F2] p-9 space-y-5 text-center">
          <ShieldCheck className="w-6 h-6 mx-auto text-[#8B7460]" strokeWidth={1.5} />
          <h1 className="font-serif text-3xl">Access restricted</h1>
          <p className="text-sm text-[#5E584F] leading-relaxed">
            Signed in as <span className="font-medium text-[#232323]">{user.email}</span>, which is not listed as a verified memorial administrator.
          </p>
          {!user.emailVerified && (
            <p className="text-xs text-[#7D2614] bg-[#F5E4DF] border border-[#D8B4AB] px-3 py-2">
              This account&apos;s email is not verified yet. Sign in with Google to verify automatically.
            </p>
          )}
          <div className="border border-[#D8D1C6] bg-[#F5F1E9] p-3 text-left space-y-1.5">
            <div className="text-[11px] uppercase tracking-[0.08em] text-[#6E5B4A]">
              Your Firebase Auth UID
            </div>
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs text-[#232323] break-all select-all">{user.uid}</code>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(user.uid);
                    setCopiedUid(true);
                    window.setTimeout(() => setCopiedUid(false), 2000);
                  } catch {
                    setCopiedUid(false);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#8B7460] bg-[#FAF7F2] text-[11px] text-[#232323] hover:bg-[#E7DFD2] shrink-0 cursor-pointer"
              >
                {copiedUid ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedUid ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-[11px] text-[#6E675D] leading-relaxed">
              Share this UID with <span className="font-medium text-[#232323]">{BOOTSTRAPPED_ADMIN_EMAIL}</span> so they can add you under <span className="font-medium">Admin Dashboard → Privacy &amp; Admins</span>. Then refresh this page.
            </p>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="px-5 py-2.5 border border-[#B8B3AA] text-sm hover:border-[#232323] cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const pendingMemories = workspace?.memories.filter((m) => m.status === 'pending').length || 0;
  const pendingTable = workspace?.tableEntries.filter((t) => t.status === 'pending').length || 0;
  const pendingAudio = workspace?.audioRecordings.filter((a) => a.status === 'pending').length || 0;
  const pendingQuilt = workspace?.quiltTiles.filter((q) => q.status === 'pending').length || 0;
  const pendingPlants = workspace?.gardenPlants.filter((g) => g.status === 'pending').length || 0;

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="border-b border-[#D8D1C6] bg-[#EFE9DE]">
        <div className="max-w-[1320px] mx-auto px-5 md:px-10 py-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">Curator workspace</p>
            <h1 className="font-serif text-3xl md:text-4xl mt-0.5">Administrator Dashboard</h1>
            <p className="text-xs text-[#5E584F] mt-1 tabular-nums">
              Pending review: {pendingMemories} memories · {pendingTable} table stories · {pendingAudio} voices · {pendingQuilt} quilt patches · {pendingPlants} plants
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                try {
                  await initializeDefaultStructure();
                  await refreshWorkspace();
                  flash('Default memorial structure initialized in Firestore.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Initialization failed.');
                }
              }}
              className="px-4 py-2 border border-[#617565] text-[#445648] text-xs font-medium hover:bg-[#E2ECE3] cursor-pointer"
            >
              Initialize default rooms & copy
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </div>

        {/* Dashboard Tabs */}
        <div className="max-w-[1320px] mx-auto px-5 md:px-10 overflow-x-auto">
          <div className="flex items-center gap-5 min-w-max pb-0">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`py-3 text-xs border-b-2 whitespace-nowrap cursor-pointer ${
                  activeTab === t.id
                    ? 'border-[#232323] text-[#232323] font-medium'
                    : 'border-transparent text-[#665F55] hover:text-[#232323]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-5 md:px-10 py-10 space-y-6">
        {notice && <div className="border border-[#617565] bg-[#E8EFE9] px-4 py-3 text-xs text-[#2F4533]">{notice}</div>}
        {errorMsg && <div className="border border-[#A44835] bg-[#F7E8E4] px-4 py-3 text-xs text-[#7D2614]">{errorMsg}</div>}
        {loadingData && <p className="text-xs text-[#5E584F]">Refreshing archive records...</p>}

        <Suspense
          fallback={
            <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-8 text-xs text-[#5E584F]">
              Loading workspace tab...
            </div>
          }
        >
        {/* 0. Content Visibility, Public Demo Mode & Development Control */}
        {activeTab === 'visibility' && (
          <div className="space-y-6">
            <ContentControlDashboard
              onFlash={flash}
              onVisibilityUpdated={(nextConfig) => {
                if (onVisibilityUpdated) onVisibilityUpdated(nextConfig);
              }}
              onOpenAdminTab={(tabId) => setActiveTab(tabId as AdminTab)}
              onPreviewAsVisitor={onPreviewAsVisitor}
            />
            <NavbarSpeedAdminCard onFlash={flash} />
          </div>
        )}

        {/* A. Profile & Writing */}
        {activeTab === 'profile' && profileDraft && (
          <div className="space-y-8 max-w-3xl">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await saveSiteConfig(profileDraft);
                await refreshWorkspace();
                flash('Memorial profile and narrative copy saved.');
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Could not save profile.');
              }
            }}
            className="space-y-5 bg-[#FAF7F2] border border-[#D8D1C6] p-7"
          >
            <h2 className="font-serif text-3xl">Personal profile & editorial text</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span>Archive title</span>
                <input value={profileDraft.siteTitle} onChange={(e) => setProfileDraft({ ...profileDraft, siteTitle: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              </label>
              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span>Tagline</span>
                <input value={profileDraft.siteTagline} onChange={(e) => setProfileDraft({ ...profileDraft, siteTagline: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              </label>
              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span>Full name of person remembered</span>
                <input value={profileDraft.personFullName} onChange={(e) => setProfileDraft({ ...profileDraft, personFullName: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              </label>
              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span>Dates label (where appropriate)</span>
                <input value={profileDraft.lifeDatesLabel} onChange={(e) => setProfileDraft({ ...profileDraft, lifeDatesLabel: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              </label>
            </div>
            <MediaInput
              label="Portrait / frontispiece photograph"
              value={profileDraft.portraitUrl}
              onChange={(portraitUrl) => setProfileDraft({ ...profileDraft, portraitUrl })}
              kind="image"
              folder="portraits"
            />
            <label className="block space-y-1 text-xs text-[#5E584F]">
              <span>Homepage introduction</span>
              <textarea rows={3} value={profileDraft.heroIntro} onChange={(e) => setProfileDraft({ ...profileDraft, heroIntro: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
            </label>
            <label className="block space-y-1 text-xs text-[#5E584F]">
              <span>Central philosophy quote</span>
              <textarea rows={3} value={profileDraft.centralPhilosophy} onChange={(e) => setProfileDraft({ ...profileDraft, centralPhilosophy: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
            </label>
            <label className="block space-y-1 text-xs text-[#5E584F]">
              <span>Biography (verified details only)</span>
              <textarea rows={4} value={profileDraft.biography} onChange={(e) => setProfileDraft({ ...profileDraft, biography: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
            </label>
            <label className="block space-y-1 text-xs text-[#5E584F]">
              <span>Closing message (A Life Remembered)</span>
              <textarea rows={5} value={profileDraft.closingMessage} onChange={(e) => setProfileDraft({ ...profileDraft, closingMessage: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
            </label>
            <button type="submit" className="px-6 py-3 bg-[#232323] text-[#F5F1E9] text-sm cursor-pointer">
              Save profile & copy
            </button>
          </form>

          {/* The Time That Continues — Origin Date & Verified Passing Timestamp (Asia/Kathmandu) */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingTimeConfig) return;
              setErrorMsg('');
              if (timeConfigDraft.startPrecision === 'exact' && !timeConfigDraft.startTime.trim()) {
                setErrorMsg('Please enter a valid 24-hour time (HH:MM or HH:MM:SS) in Nepal Time, or select Date Only.');
                return;
              }
              setSavingTimeConfig(true);
              try {
                const saved = await saveContinuingTimeConfig(timeConfigDraft);
                setTimeConfigDraft(saved);
                await refreshWorkspace();
                flash('The Time That Continues anchor configuration saved.');
              } catch (err) {
                setErrorMsg(
                  err instanceof Error ? err.message : 'Could not save time configuration.',
                );
              } finally {
                setSavingTimeConfig(false);
              }
            }}
            className="space-y-4 bg-[#FAF7F2] border border-[#D8D1C6] p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl">The Time That Continues · Origin Timestamp</h2>
                <p className="text-xs text-[#5E584F] mt-0.5">
                  Confirmed date is anchored in fixed Nepal Time (Asia/Kathmandu · UTC+05:45). Keep Date Only until an exact time of day is verified.
                </p>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('time')}
                  className="px-3 py-1.5 border border-[#445648] text-xs text-[#2E4234] hover:bg-[#EDE6DA] cursor-pointer"
                >
                  Open 3D Time Spiral →
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span>Precision mode</span>
                <select
                  value={timeConfigDraft.startPrecision}
                  onChange={(e) =>
                    setTimeConfigDraft({
                      ...timeConfigDraft,
                      startPrecision: e.target.value as 'date_only' | 'exact',
                    })
                  }
                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm"
                >
                  <option value="date_only">Confirmed Date Only (20 Dec 2026)</option>
                  <option value="exact">Exact Confirmed Time (Nepal Time)</option>
                </select>
              </label>
              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span>Confirmed date (YYYY-MM-DD)</span>
                <input
                  type="date"
                  required
                  value={timeConfigDraft.startDate}
                  onChange={(e) =>
                    setTimeConfigDraft({ ...timeConfigDraft, startDate: e.target.value })
                  }
                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span>Time of day · NPT (HH:MM:SS)</span>
                <input
                  type="time"
                  step={1}
                  disabled={timeConfigDraft.startPrecision === 'date_only'}
                  value={timeConfigDraft.startTime}
                  onChange={(e) =>
                    setTimeConfigDraft({ ...timeConfigDraft, startTime: e.target.value })
                  }
                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm disabled:opacity-45"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs text-[#5E584F]">
              <span>Optional verification note</span>
              <input
                type="text"
                maxLength={400}
                value={timeConfigDraft.note}
                onChange={(e) =>
                  setTimeConfigDraft({ ...timeConfigDraft, note: e.target.value })
                }
                placeholder="Shown subtly on The Time That Continues page if filled"
                className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#5E584F]">
              <span className="tabular-nums">
                {(() => {
                  if (timeConfigDraft.startPrecision === 'exact' && timeConfigDraft.startTime) {
                    const ms = kathmanduDateTimeToUtcMs(
                      timeConfigDraft.startDate,
                      timeConfigDraft.startTime,
                    );
                    if (ms !== null) {
                      return `Active timestamp: ${formatKathmanduDateTime(ms, true, true)} · UTC: ${new Date(ms).toISOString()}`;
                    }
                  }
                  return 'Date-only anchor: no exact time of day assumed or displayed.';
                })()}
              </span>
              <button
                type="submit"
                disabled={savingTimeConfig}
                className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
              >
                {savingTimeConfig ? 'Saving...' : 'Save time spiral anchor'}
              </button>
            </div>
          </form>
          </div>
        )}

        {/* Archive & Importers */}
        {activeTab === 'archive' && (
          <ArchiveAdminPanel onArchiveUpdated={refreshWorkspace} onNavigate={onNavigate} />
        )}

        {/* Visitor Google Drive Contribution Review */}
        {activeTab === 'contributions' && (
          <ContributionReviewTab
            onArchiveUpdated={onArchiveUpdated}
            onFlash={flash}
            onOpenSettings={() => setActiveTab('contribution_settings')}
          />
        )}

        {/* Contribution Settings (Google Form + Private Drive/Sheets Sync) */}
        {activeTab === 'contribution_settings' && (
          <ContributionSettingsTab
            onArchiveUpdated={onArchiveUpdated}
            onFlash={flash}
            onOpenReviewQueue={() => setActiveTab('contributions')}
          />
        )}

        {/* Music & Sound Management */}
        {activeTab === 'music' && (
          <MusicManagerTab onArchiveUpdated={onArchiveUpdated} onFlash={flash} />
        )}

        {/* E. Memory & Table Moderation */}
        {activeTab === 'moderation' && workspace && (
          <div className="space-y-10">
            <PersonalMemoriesImportPanel
              existingMemories={workspace.memories}
              onImported={refreshWorkspace}
              onFlash={flash}
            />
            <ModerationTable
              title="Memory Collection submissions"
              items={workspace.memories.map((m) => {
                const parsed = parseMemoryEntry(m);
                const metaParts = [
                  parsed.meta?.entryCode,
                  parsed.meta?.memoryType || m.format,
                  m.category,
                  parsed.meta?.location,
                  formatContributor(m.contributorName, m.isAnonymous),
                  m.dateLabel || formatTimestamp(m.createdAt),
                  parsed.meta ? getReviewTierLabel(parsed.meta.reviewTier) : '',
                ].filter(Boolean);
                return {
                  id: m.id,
                  title: m.title,
                  meta: metaParts.join(' · '),
                  body: parsed.cleanBody,
                  status: m.status,
                  isPrivate: m.isPrivate,
                };
              })}
              onEdit={(id) => {
                if (editingMemoryId === id) {
                  setEditingMemoryId(null);
                  return;
                }
                const target = workspace.memories.find((m) => m.id === id);
                if (!target) return;
                const parsed = parseMemoryEntry(target);
                setEditingMemoryId(target.id);
                setMemoryDraft({
                  promptKey: target.promptKey,
                  format: target.format,
                  title: target.title || '',
                  body: parsed.cleanBody || '',
                  contributorName: target.contributorName || '',
                  isAnonymous: Boolean(target.isAnonymous),
                  category: target.category || '',
                  mediaUrl: target.mediaUrl || '',
                  dateLabel: target.dateLabel || '',
                  status: target.status,
                  isPrivate: Boolean(target.isPrivate),
                });
              }}
              renderEditor={(id) => {
                if (editingMemoryId !== id) return null;
                const original = workspace.memories.find((m) => m.id === id);
                if (!original) return null;
                const parsedOrig = parseMemoryEntry(original);
                const hasMeta = Object.keys(parsedOrig.meta).length > 0;
                return (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (savingMemory) return;
                      setSavingMemory(true);
                      setErrorMsg('');
                      try {
                        const finalBody = hasMeta
                          ? encodeMemoryBodyWithMeta(memoryDraft.body, parsedOrig.meta)
                          : memoryDraft.body;
                        await updateMemoryDetails(id, {
                          ...memoryDraft,
                          body: finalBody,
                        });
                        setEditingMemoryId(null);
                        await refreshWorkspace();
                        flash('Memory updated.');
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Could not update memory.',
                        );
                      } finally {
                        setSavingMemory(false);
                      }
                    }}
                    className="border border-[#D8D1C6] bg-[#F5F1E9] p-4 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        placeholder="Title *"
                        value={memoryDraft.title}
                        onChange={(e) => setMemoryDraft({ ...memoryDraft, title: e.target.value })}
                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                      />
                      <input
                        placeholder="Category"
                        value={memoryDraft.category}
                        onChange={(e) =>
                          setMemoryDraft({ ...memoryDraft, category: e.target.value })
                        }
                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                      />
                      <input
                        placeholder="Date label"
                        value={memoryDraft.dateLabel}
                        onChange={(e) =>
                          setMemoryDraft({ ...memoryDraft, dateLabel: e.target.value })
                        }
                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                      />
                      <select
                        value={memoryDraft.format}
                        onChange={(e) =>
                          setMemoryDraft({
                            ...memoryDraft,
                            format: e.target.value as MemoryFormat,
                          })
                        }
                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                      >
                        <option value="text">Text</option>
                        <option value="photo">Photo</option>
                        <option value="video">Video</option>
                        <option value="audio">Audio</option>
                        <option value="note">Note</option>
                      </select>
                      <input
                        placeholder="Contributor name"
                        value={memoryDraft.contributorName}
                        disabled={memoryDraft.isAnonymous}
                        onChange={(e) =>
                          setMemoryDraft({ ...memoryDraft, contributorName: e.target.value })
                        }
                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs disabled:opacity-50"
                      />
                      <select
                        value={memoryDraft.promptKey}
                        onChange={(e) =>
                          setMemoryDraft({
                            ...memoryDraft,
                            promptKey: e.target.value as MemoryPromptKey,
                          })
                        }
                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                      >
                        <option value="general">General</option>
                        <option value="remember_most">Remember most</option>
                        <option value="never_forget">Never forget</option>
                        <option value="made_you_smile">Made you smile</option>
                        <option value="others_remember">Others should remember</option>
                      </select>
                    </div>
                    <MediaInput
                      label="Attached photo / media (optional)"
                      value={memoryDraft.mediaUrl}
                      onChange={(mediaUrl) => setMemoryDraft({ ...memoryDraft, mediaUrl })}
                      kind="any"
                      folder="memories"
                    />
                    <textarea
                      required
                      rows={4}
                      placeholder="Memory text *"
                      value={memoryDraft.body}
                      onChange={(e) => setMemoryDraft({ ...memoryDraft, body: e.target.value })}
                      className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={memoryDraft.isAnonymous}
                          onChange={(e) =>
                            setMemoryDraft({ ...memoryDraft, isAnonymous: e.target.checked })
                          }
                        />
                        Anonymous
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={memoryDraft.isPrivate}
                          onChange={(e) =>
                            setMemoryDraft({ ...memoryDraft, isPrivate: e.target.checked })
                          }
                        />
                        Private
                      </label>
                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => setEditingMemoryId(null)}
                          className="px-3 py-1.5 border border-[#B8B3AA] text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingMemory}
                          className="px-4 py-1.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
                        >
                          {savingMemory ? 'Saving...' : 'Save changes'}
                        </button>
                      </div>
                    </div>
                  </form>
                );
              }}
              onUpdate={async (id, updates) => {
                await moderateRecord('memories', id, updates);
                await refreshWorkspace();
                flash('Memory updated.');
              }}
              onDelete={async (id) => {
                await removeDocument('memories', id);
                if (editingMemoryId === id) setEditingMemoryId(null);
                await refreshWorkspace();
                flash('Memory deleted.');
              }}
            />
            <ModerationTable
              title="Table of Memories submissions"
              items={workspace.tableEntries.map((t) => ({
                id: t.id,
                title: t.title,
                meta: `${t.category} · ${formatContributor(t.contributorName, t.isAnonymous)} · ${formatTimestamp(t.createdAt)}`,
                body: t.body,
                status: t.status,
                isPrivate: t.isPrivate,
              }))}
              onEdit={(id) => {
                if (editingTableId === id) {
                  setEditingTableId(null);
                  return;
                }
                const target = workspace.tableEntries.find((t) => t.id === id);
                if (!target) return;
                setEditingTableId(target.id);
                setTableDraft({
                  category: target.category,
                  title: target.title || '',
                  body: target.body || '',
                  contributorName: target.contributorName || '',
                  isAnonymous: Boolean(target.isAnonymous),
                  status: target.status,
                  isPrivate: Boolean(target.isPrivate),
                });
              }}
              renderEditor={(id) => {
                if (editingTableId !== id) return null;
                return (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (savingTable) return;
                      setSavingTable(true);
                      setErrorMsg('');
                      try {
                        await updateTableEntryDetails(id, tableDraft);
                        setEditingTableId(null);
                        await refreshWorkspace();
                        flash('Table story updated.');
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : 'Could not update table story.',
                        );
                      } finally {
                        setSavingTable(false);
                      }
                    }}
                    className="border border-[#D8D1C6] bg-[#F5F1E9] p-4 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        required
                        placeholder="Title *"
                        value={tableDraft.title}
                        onChange={(e) => setTableDraft({ ...tableDraft, title: e.target.value })}
                        className="sm:col-span-2 bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                      />
                      <select
                        value={tableDraft.category}
                        onChange={(e) =>
                          setTableDraft({
                            ...tableDraft,
                            category: e.target.value as TableCategory,
                          })
                        }
                        className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                      >
                        <option value="funny">Funny</option>
                        <option value="conversation">Conversation</option>
                        <option value="unforgettable">Unforgettable</option>
                        <option value="unsaid">Unsaid</option>
                        <option value="appreciated">Appreciated</option>
                        <option value="future">Future</option>
                      </select>
                    </div>
                    <input
                      placeholder="Contributor name"
                      value={tableDraft.contributorName}
                      disabled={tableDraft.isAnonymous}
                      onChange={(e) =>
                        setTableDraft({ ...tableDraft, contributorName: e.target.value })
                      }
                      className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs disabled:opacity-50"
                    />
                    <textarea
                      required
                      rows={3}
                      placeholder="Story text *"
                      value={tableDraft.body}
                      onChange={(e) => setTableDraft({ ...tableDraft, body: e.target.value })}
                      className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tableDraft.isAnonymous}
                          onChange={(e) =>
                            setTableDraft({ ...tableDraft, isAnonymous: e.target.checked })
                          }
                        />
                        Anonymous
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tableDraft.isPrivate}
                          onChange={(e) =>
                            setTableDraft({ ...tableDraft, isPrivate: e.target.checked })
                          }
                        />
                        Private
                      </label>
                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => setEditingTableId(null)}
                          className="px-3 py-1.5 border border-[#B8B3AA] text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingTable}
                          className="px-4 py-1.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
                        >
                          {savingTable ? 'Saving...' : 'Save changes'}
                        </button>
                      </div>
                    </div>
                  </form>
                );
              }}
              onUpdate={async (id, updates) => {
                await moderateRecord('tableEntries', id, updates);
                await refreshWorkspace();
                flash('Table story updated.');
              }}
              onDelete={async (id) => {
                await removeDocument('tableEntries', id);
                if (editingTableId === id) setEditingTableId(null);
                await refreshWorkspace();
                flash('Table story deleted.');
              }}
            />
          </div>
        )}

        {/* B & C. Museum & Photo/Video Manager */}
        {activeTab === 'museum' && workspace && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-6">
              <form
                ref={museumFormRef}
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await saveMuseumItem(editingItemId, { ...newItem, isPublic: true });
                    if (editingItemId) {
                      resetMuseumItemDraft();
                      await refreshWorkspace();
                      flash('Exhibit updated.');
                    } else {
                      setNewItem({ ...newItem, title: '', subtitle: '', description: '', mediaUrl: '', dateLabel: '' });
                      await refreshWorkspace();
                      flash('Exhibit added to museum.');
                    }
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Could not save exhibit.');
                  }
                }}
                className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif text-2xl">
                    {editingItemId ? 'Edit museum exhibit or photo' : 'Add museum exhibit or photo'}
                  </h2>
                  {editingItemId && (
                    <button
                      type="button"
                      onClick={resetMuseumItemDraft}
                      className="px-2.5 py-1 border border-[#B8B3AA] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs text-[#5E584F] space-y-1">
                    <span>Room</span>
                    <select value={newItem.roomId} onChange={(e) => setNewItem({ ...newItem, roomId: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-2.5 py-2 text-xs">
                      {(workspace.rooms.length > 0 ? workspace.rooms : [{ id: 'early-years', title: 'Early Years' }, { id: 'the-little-things', title: 'The Little Things' }, { id: 'the-people', title: 'The People' }, { id: 'dreams', title: 'Dreams' }, { id: 'photographs', title: 'Photographs' }]).map((r) => (
                        <option key={r.id} value={r.id}>{r.title}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-[#5E584F] space-y-1">
                    <span>Kind</span>
                    <select value={newItem.kind} onChange={(e) => setNewItem({ ...newItem, kind: e.target.value as MuseumItemKind })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-2.5 py-2 text-xs">
                      {(['milestone', 'object', 'person', 'dream', 'photo', 'video'] as MuseumItemKind[]).map((k) => (
                        <option key={k} value={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <input required placeholder="Title *" value={newItem.title} onChange={(e) => setNewItem({ ...newItem, title: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
                <input placeholder="Subtitle (optional)" value={newItem.subtitle} onChange={(e) => setNewItem({ ...newItem, subtitle: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input placeholder="Category (e.g. Family)" value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                  <input placeholder="Date label" value={newItem.dateLabel} onChange={(e) => setNewItem({ ...newItem, dateLabel: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                </div>
                <MediaInput
                  label={newItem.kind === 'video' ? 'Exhibit video' : 'Exhibit photograph / media'}
                  value={newItem.mediaUrl}
                  onChange={(mediaUrl) => setNewItem({ ...newItem, mediaUrl })}
                  kind={newItem.kind === 'video' ? 'video' : 'any'}
                  folder="museum"
                />
                <textarea required rows={3} placeholder="Description / story *" value={newItem.description} onChange={(e) => setNewItem({ ...newItem, description: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer">
                    <Plus className="w-3.5 h-3.5" /> {editingItemId ? 'Save changes' : 'Add exhibit'}
                  </button>
                  {editingItemId && (
                    <button
                      type="button"
                      onClick={resetMuseumItemDraft}
                      className="px-4 py-2.5 border border-[#B8B3AA] text-xs text-[#4A4640] hover:border-[#232323] cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <form
                ref={roomFormRef}
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await saveMuseumRoom(editingRoomId, newRoom);
                    if (editingRoomId) {
                      resetRoomDraft();
                      await refreshWorkspace();
                      flash('Exhibition room updated.');
                    } else {
                      resetRoomDraft();
                      await refreshWorkspace();
                      flash('Exhibition room created.');
                    }
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Could not save room.');
                  }
                }}
                className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-xl">
                    {editingRoomId ? 'Edit exhibition room' : 'Create custom exhibition room'}
                  </h3>
                  {editingRoomId && (
                    <button
                      type="button"
                      onClick={resetRoomDraft}
                      className="px-2.5 py-1 border border-[#B8B3AA] text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <input required placeholder="Room key (letters/hyphens)" value={newRoom.roomKey} onChange={(e) => setNewRoom({ ...newRoom, roomKey: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <input required placeholder="Room title" value={newRoom.title} onChange={(e) => setNewRoom({ ...newRoom, title: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <input placeholder="Subtitle" value={newRoom.subtitle} onChange={(e) => setNewRoom({ ...newRoom, subtitle: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <textarea rows={2} placeholder="Description (optional)" value={newRoom.description} onChange={(e) => setNewRoom({ ...newRoom, description: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <input type="number" min={0} placeholder="Order" value={newRoom.orderIndex} onChange={(e) => setNewRoom({ ...newRoom, orderIndex: Number(e.target.value) })} className="w-24 bg-[#F5F1E9] border border-[#D8D1C6] px-2.5 py-1.5 text-xs tabular-nums" />
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={newRoom.isPublic} onChange={(e) => setNewRoom({ ...newRoom, isPublic: e.target.checked })} />
                    Public room
                  </label>
                </div>
                <button type="submit" className="px-4 py-2 border border-[#232323] text-xs cursor-pointer">
                  {editingRoomId ? 'Save room' : 'Add room'}
                </button>
              </form>

              {workspace.rooms.length > 0 && (
                <div className="border border-[#D8D1C6] bg-[#FAF7F2] divide-y divide-[#DDD6C9]">
                  <div className="px-4 py-2.5 text-xs uppercase tracking-[0.08em] text-[#6E5B4A]">
                    Exhibition rooms ({workspace.rooms.length})
                  </div>
                  {workspace.rooms.map((rm) => (
                    <div key={rm.id} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-[#232323] truncate">{rm.orderIndex}. {rm.title}</div>
                        <div className="text-[#6E5B4A] truncate">{rm.roomKey} · {rm.isPublic ? 'Public' : 'Hidden'}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRoomId(rm.id);
                            setNewRoom({
                              roomKey: rm.roomKey || rm.id,
                              title: rm.title || '',
                              subtitle: rm.subtitle || '',
                              description: rm.description || '',
                              orderIndex: rm.orderIndex ?? 0,
                              isPublic: Boolean(rm.isPublic),
                            });
                            roomFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#8B7460] text-[#232323] hover:bg-[#EFE9DD] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeDocument('museumRooms', rm.id);
                            if (editingRoomId === rm.id) resetRoomDraft();
                            await refreshWorkspace();
                            flash('Exhibition room removed.');
                          }}
                          className="p-1.5 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                          aria-label={`Delete ${rm.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-serif text-2xl">Published exhibits ({workspace.museumItems.length})</h2>
              <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
                {workspace.museumItems.length === 0 ? (
                  <p className="p-6 text-xs text-[#635D54]">No exhibits added yet.</p>
                ) : (
                  workspace.museumItems.map((it) => (
                    <div key={it.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        {it.mediaUrl && it.kind !== 'video' && (
                          <div className="w-12 h-12 shrink-0 overflow-hidden border border-[#D8D1C6] bg-[#E9E1D5]">
                            <ArchiveImage
                              src={it.mediaUrl}
                              alt={it.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-serif text-xl truncate">{it.title}</div>
                          <div className="text-xs text-[#6E5B4A]">{it.roomId} · {it.kind} · {it.dateLabel || 'Undated'}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItemId(it.id);
                            setNewItem({
                              roomId: it.roomId,
                              kind: it.kind,
                              title: it.title || '',
                              subtitle: it.subtitle || '',
                              description: it.description || '',
                              category: it.category || '',
                              dateLabel: it.dateLabel || '',
                              mediaUrl: it.mediaUrl || '',
                              objectIcon: it.objectIcon || 'sparkles',
                              orderIndex: it.orderIndex ?? 1,
                            });
                            museumFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#8B7460] text-xs text-[#232323] hover:bg-[#EFE9DD] cursor-pointer"
                          aria-label="Edit exhibit"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeDocument('museumItems', it.id);
                            if (editingItemId === it.id) resetMuseumItemDraft();
                            await refreshWorkspace();
                            flash('Exhibit removed.');
                          }}
                          className="p-2 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                          aria-label="Delete exhibit"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* D. Audio Manager */}
        {activeTab === 'audio' && workspace && (
          <div className="space-y-8">
            <form
              ref={audioFormRef}
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  if (editingAudioId) {
                    await updateAudioRecordingDetails(editingAudioId, newAudio);
                    resetAudioDraft();
                    await refreshWorkspace();
                    flash('Audio recording updated.');
                  } else {
                    await addCuratorAudio(newAudio);
                    resetAudioDraft();
                    await refreshWorkspace();
                    flash('Approved audio recording added.');
                  }
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Could not save audio.');
                }
              }}
              className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-4 max-w-3xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-2xl">
                  {editingAudioId ? 'Edit audio recording' : 'Add curated audio recording'}
                </h2>
                {editingAudioId && (
                  <button
                    type="button"
                    onClick={resetAudioDraft}
                    className="px-3 py-1 border border-[#B8B3AA] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                  >
                    Cancel editing
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input required placeholder="Title *" value={newAudio.title} onChange={(e) => setNewAudio({ ...newAudio, title: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
                <select value={newAudio.category} onChange={(e) => setNewAudio({ ...newAudio, category: e.target.value as AudioCategory })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm">
                  {Object.entries(AUDIO_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input placeholder="Contributor name" disabled={newAudio.isAnonymous} value={newAudio.contributorName} onChange={(e) => setNewAudio({ ...newAudio, contributorName: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm disabled:opacity-50" />
                <input type="number" min={0} placeholder="Duration (seconds)" value={newAudio.durationSeconds} onChange={(e) => setNewAudio({ ...newAudio, durationSeconds: Number(e.target.value) })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm tabular-nums" />
              </div>
              <MediaInput
                label="Audio file"
                value={newAudio.audioUrl}
                onChange={(audioUrl) => setNewAudio({ ...newAudio, audioUrl })}
                kind="audio"
                folder="audio"
              />
              <MediaInput
                label="Related photograph (optional)"
                value={newAudio.relatedPhotoUrl}
                onChange={(relatedPhotoUrl) => setNewAudio({ ...newAudio, relatedPhotoUrl })}
                kind="image"
                folder="audio-photos"
              />
              <textarea rows={2} placeholder="Description" value={newAudio.description} onChange={(e) => setNewAudio({ ...newAudio, description: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              <textarea rows={2} placeholder="Transcript" value={newAudio.transcript} onChange={(e) => setNewAudio({ ...newAudio, transcript: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={newAudio.isAnonymous} onChange={(e) => setNewAudio({ ...newAudio, isAnonymous: e.target.checked })} />
                  Anonymous
                </label>
                {editingAudioId && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={newAudio.isPrivate} onChange={(e) => setNewAudio({ ...newAudio, isPrivate: e.target.checked })} />
                    Private
                  </label>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer">
                  {editingAudioId ? 'Save changes' : 'Publish audio recording'}
                </button>
                {editingAudioId && (
                  <button
                    type="button"
                    onClick={resetAudioDraft}
                    className="px-4 py-2.5 border border-[#B8B3AA] text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <ModerationTable
              title="Voice Archive submissions"
              items={workspace.audioRecordings.map((a) => ({
                id: a.id,
                title: a.title,
                meta: `${AUDIO_CATEGORY_LABELS[a.category]} · ${formatContributor(a.contributorName, a.isAnonymous)} · ${a.durationSeconds}s`,
                body: a.description || a.transcript,
                status: a.status,
                isPrivate: a.isPrivate,
              }))}
              onEdit={(id) => {
                const target = workspace.audioRecordings.find((a) => a.id === id);
                if (!target) return;
                setEditingAudioId(target.id);
                setNewAudio({
                  title: target.title || '',
                  contributorName: target.contributorName || '',
                  isAnonymous: Boolean(target.isAnonymous),
                  category: target.category,
                  description: target.description || '',
                  durationSeconds: target.durationSeconds ?? 0,
                  audioUrl: target.audioUrl || '',
                  relatedPhotoUrl: target.relatedPhotoUrl || '',
                  transcript: target.transcript || '',
                  status: target.status,
                  isPrivate: Boolean(target.isPrivate),
                });
                audioFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              onUpdate={async (id, updates) => {
                await moderateRecord('audioRecordings', id, updates);
                await refreshWorkspace();
                flash('Audio status updated.');
              }}
              onDelete={async (id) => {
                await removeDocument('audioRecordings', id);
                if (editingAudioId === id) resetAudioDraft();
                await refreshWorkspace();
                flash('Audio recording deleted.');
              }}
            />
          </div>
        )}

        {/* F. Quilt Manager */}
        {activeTab === 'quilt' && workspace && (
          <ModerationTable
            title="Quilt of Memories tiles"
            items={workspace.quiltTiles.map((q) => ({
              id: q.id,
              title: q.title || q.meaningfulWord || `Patch #${q.slotIndex + 1}`,
              meta: `Slot ${q.slotIndex + 1} · ${q.tileType} · ${formatContributor(q.contributorName, q.isAnonymous)}`,
              body: q.memoryText,
              status: q.status,
              isPrivate: q.isPrivate,
            }))}
            onEdit={(id) => {
              if (editingQuiltId === id) {
                setEditingQuiltId(null);
                return;
              }
              const target = workspace.quiltTiles.find((q) => q.id === id);
              if (!target) return;
              setEditingQuiltId(target.id);
              setQuiltDraft({
                slotIndex: target.slotIndex ?? 0,
                tileType: target.tileType,
                title: target.title || '',
                memoryText: target.memoryText || '',
                meaningfulWord: target.meaningfulWord || '',
                contributorName: target.contributorName || '',
                isAnonymous: Boolean(target.isAnonymous),
                mediaUrl: target.mediaUrl || '',
                textureTheme: target.textureTheme,
                illustrationKey: target.illustrationKey,
                status: target.status,
                isPrivate: Boolean(target.isPrivate),
              });
            }}
            renderEditor={(id) => {
              if (editingQuiltId !== id) return null;
              return (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (savingQuilt) return;
                    setSavingQuilt(true);
                    setErrorMsg('');
                    try {
                      await updateQuiltTileDetails(id, quiltDraft);
                      setEditingQuiltId(null);
                      await refreshWorkspace();
                      flash('Quilt patch updated.');
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : 'Could not update quilt patch.',
                      );
                    } finally {
                      setSavingQuilt(false);
                    }
                  }}
                  className="border border-[#D8D1C6] bg-[#F5F1E9] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      placeholder="Patch title"
                      value={quiltDraft.title}
                      onChange={(e) => setQuiltDraft({ ...quiltDraft, title: e.target.value })}
                      className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                    />
                    <input
                      placeholder="Meaningful word"
                      value={quiltDraft.meaningfulWord}
                      onChange={(e) =>
                        setQuiltDraft({ ...quiltDraft, meaningfulWord: e.target.value })
                      }
                      className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      max={143}
                      placeholder="Slot (0-143)"
                      value={quiltDraft.slotIndex}
                      onChange={(e) =>
                        setQuiltDraft({ ...quiltDraft, slotIndex: Number(e.target.value) })
                      }
                      className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      value={quiltDraft.tileType}
                      onChange={(e) =>
                        setQuiltDraft({ ...quiltDraft, tileType: e.target.value as QuiltTileType })
                      }
                      className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                    >
                      <option value="memory">Memory</option>
                      <option value="photo">Photo</option>
                      <option value="word">Word</option>
                      <option value="illustration">Illustration</option>
                      <option value="handwritten">Handwritten</option>
                    </select>
                    <select
                      value={quiltDraft.textureTheme}
                      onChange={(e) =>
                        setQuiltDraft({
                          ...quiltDraft,
                          textureTheme: e.target.value as QuiltTextureTheme,
                        })
                      }
                      className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                    >
                      <option value="ivory">Ivory</option>
                      <option value="cream">Cream</option>
                      <option value="forest">Forest</option>
                      <option value="earth">Earth</option>
                      <option value="stone">Stone</option>
                      <option value="charcoal">Charcoal</option>
                    </select>
                    <select
                      value={quiltDraft.illustrationKey}
                      onChange={(e) =>
                        setQuiltDraft({
                          ...quiltDraft,
                          illustrationKey: e.target.value as QuiltIllustrationKey,
                        })
                      }
                      className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                    >
                      <option value="none">No motif</option>
                      <option value="leaf">Leaf</option>
                      <option value="horizon">Horizon</option>
                      <option value="wave">Wave</option>
                      <option value="branch">Branch</option>
                      <option value="compass">Compass</option>
                      <option value="star">Star</option>
                    </select>
                  </div>
                  <input
                    placeholder="Contributor name"
                    disabled={quiltDraft.isAnonymous}
                    value={quiltDraft.contributorName}
                    onChange={(e) =>
                      setQuiltDraft({ ...quiltDraft, contributorName: e.target.value })
                    }
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs disabled:opacity-50"
                  />
                  <MediaInput
                    label="Patch photo (optional)"
                    value={quiltDraft.mediaUrl}
                    onChange={(mediaUrl) => setQuiltDraft({ ...quiltDraft, mediaUrl })}
                    kind="image"
                    folder="quilt"
                  />
                  <textarea
                    rows={3}
                    placeholder="Memory text"
                    value={quiltDraft.memoryText}
                    onChange={(e) => setQuiltDraft({ ...quiltDraft, memoryText: e.target.value })}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={quiltDraft.isAnonymous}
                        onChange={(e) =>
                          setQuiltDraft({ ...quiltDraft, isAnonymous: e.target.checked })
                        }
                      />
                      Anonymous
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={quiltDraft.isPrivate}
                        onChange={(e) =>
                          setQuiltDraft({ ...quiltDraft, isPrivate: e.target.checked })
                        }
                      />
                      Private
                    </label>
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => setEditingQuiltId(null)}
                        className="px-3 py-1.5 border border-[#B8B3AA] text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingQuilt}
                        className="px-4 py-1.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-50"
                      >
                        {savingQuilt ? 'Saving...' : 'Save changes'}
                      </button>
                    </div>
                  </div>
                </form>
              );
            }}
            onUpdate={async (id, updates) => {
              await moderateRecord('quiltTiles', id, updates);
              await refreshWorkspace();
              flash('Quilt patch updated.');
            }}
            onDelete={async (id) => {
              await removeDocument('quiltTiles', id);
              if (editingQuiltId === id) setEditingQuiltId(null);
              await refreshWorkspace();
              flash('Quilt patch deleted.');
            }}
          />
        )}

        {/* G. Garden Manager */}
        {activeTab === 'garden' && workspace && (
          <div className="space-y-8">
            <form
              ref={eventFormRef}
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await saveGardenEvent(editingEventId, newEvent);
                  const wasEdit = Boolean(editingEventId);
                  resetEventDraft();
                  await refreshWorkspace();
                  flash(wasEdit ? 'Planting event updated.' : 'Real-world planting event published.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Could not publish event.');
                }
              }}
              className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-2xl">
                  {editingEventId ? 'Edit real-world planting event' : 'Post real-world planting event'}
                </h2>
                {editingEventId && (
                  <button
                    type="button"
                    onClick={resetEventDraft}
                    className="px-3 py-1 border border-[#B8B3AA] text-xs cursor-pointer"
                  >
                    Cancel editing
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input required placeholder="Event title *" value={newEvent.title} onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <input placeholder="Date label" value={newEvent.dateLabel} onChange={(e) => setNewEvent({ ...newEvent, dateLabel: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <input placeholder="Location" value={newEvent.location} onChange={(e) => setNewEvent({ ...newEvent, location: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
              </div>
              <textarea required rows={2} placeholder="Description *" value={newEvent.description} onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              <input placeholder="Progress report (optional)" value={newEvent.progressReport} onChange={(e) => setNewEvent({ ...newEvent, progressReport: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
              <MediaInput
                label="Event photograph (optional)"
                value={newEvent.photoUrl}
                onChange={(photoUrl) => setNewEvent({ ...newEvent, photoUrl })}
                kind="image"
                folder="garden-events"
              />
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input type="checkbox" checked={newEvent.isPublic} onChange={(e) => setNewEvent({ ...newEvent, isPublic: e.target.checked })} />
                Public event
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className="px-5 py-2.5 bg-[#445648] text-[#F5F1E9] text-xs cursor-pointer">
                  {editingEventId ? 'Save changes' : 'Publish event'}
                </button>
                {editingEventId && (
                  <button type="button" onClick={resetEventDraft} className="px-4 py-2.5 border border-[#B8B3AA] text-xs cursor-pointer">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="space-y-3">
              <h3 className="font-serif text-2xl">Published real-world planting events ({workspace.gardenEvents.length})</h3>
              <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
                {workspace.gardenEvents.length === 0 ? (
                  <p className="p-5 text-xs text-[#635D54]">No real-world stewardship records published yet.</p>
                ) : (
                  workspace.gardenEvents.map((ev) => (
                    <div key={ev.id} className="p-4 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="font-medium text-sm">{ev.title}</div>
                        <div className="text-xs text-[#6E5B4A]">{ev.dateLabel} · {ev.location} · {ev.isPublic ? 'Public' : 'Hidden'}</div>
                        <p className="text-xs text-[#4A4640]">{ev.description}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEventId(ev.id);
                            setNewEvent({
                              title: ev.title || '',
                              dateLabel: ev.dateLabel || '',
                              location: ev.location || '',
                              description: ev.description || '',
                              progressReport: ev.progressReport || '',
                              photoUrl: ev.photoUrl || '',
                              isPublic: Boolean(ev.isPublic),
                            });
                            eventFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#8B7460] text-xs text-[#232323] hover:bg-[#EFE9DD] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeDocument('gardenEvents', ev.id);
                            if (editingEventId === ev.id) resetEventDraft();
                            await refreshWorkspace();
                            flash('Real-world planting event removed.');
                          }}
                          aria-label={`Delete ${ev.title}`}
                          className="p-2 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 space-y-3">
              <h3 className="font-serif text-xl">Planting bed capacity</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {GARDEN_BEDS.map((bed) => {
                  const used = workspace.gardenPlants.filter(
                    (p) => resolvePlantWorldPos(p).bedId === bed.id,
                  ).length;
                  return (
                    <div
                      key={bed.id}
                      className="border border-[#DDD6C9] bg-[#F5F1E9] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-[#232323] font-medium truncate">{bed.name}</span>
                      <span className="tabular-nums text-[#6E5B4A] shrink-0">
                        {used} / {bed.capacity}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <GardenPlantsAdminList
              plants={workspace.gardenPlants}
              onUpdate={async (id, updates) => {
                await moderateRecord('gardenPlants', id, updates);
                await refreshWorkspace();
                flash('Garden flower updated.');
              }}
              onSaveDetails={async (plant, details) => {
                await updateGardenPlantDetails(plant, details);
                await refreshWorkspace();
                flash('Garden flower details saved.');
              }}
              onDelete={async (id) => {
                await removeDocument('gardenPlants', id);
                await refreshWorkspace();
                flash('Garden flower deleted.');
              }}
            />

            <CandlesAdminPanel
              candles={workspace.memorialCandles}
              locks={workspace.candleHolderLocks}
              varieties={workspace.candleVarieties}
              onModerate={async (candle, updates) => {
                await moderateMemorialCandle(candle, updates);
                await refreshWorkspace();
                flash(
                  updates.status === 'rejected'
                    ? 'Candle rejected and holder reopened.'
                    : 'Candle updated.',
                );
              }}
              onUpdateDetails={async (candle, updates) => {
                await updateMemorialCandleDetails(candle, updates);
                await refreshWorkspace();
                flash('Candle dedication updated.');
              }}
              onDelete={async (candle) => {
                await deleteMemorialCandle(candle);
                await refreshWorkspace();
                flash('Candle removed and holder reopened.');
              }}
              onSaveVarieties={async (varieties) => {
                await saveCandleVarietiesConfig(varieties);
                await refreshWorkspace();
                flash('Candle varieties saved.');
              }}
            />
          </div>
        )}

        {/* H. Legacy Initiatives & Volunteer Submissions */}
        {activeTab === 'legacy' && workspace && (
          <div className="space-y-8">
            <form
              ref={initiativeFormRef}
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await saveLegacyInitiative(editingInitiativeId, newInitiative);
                  const wasEdit = Boolean(editingInitiativeId);
                  resetInitiativeDraft();
                  await refreshWorkspace();
                  flash(wasEdit ? 'Legacy initiative updated.' : 'Legacy initiative created.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Could not save initiative.');
                }
              }}
              className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-2xl">
                  {editingInitiativeId ? 'Edit legacy initiative' : 'Create legacy initiative'}
                </h2>
                {editingInitiativeId && (
                  <button
                    type="button"
                    onClick={resetInitiativeDraft}
                    className="px-3 py-1 border border-[#B8B3AA] text-xs cursor-pointer"
                  >
                    Cancel editing
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input required placeholder="Initiative title *" value={newInitiative.title} onChange={(e) => setNewInitiative({ ...newInitiative, title: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
                <input placeholder="Category" value={newInitiative.category} onChange={(e) => setNewInitiative({ ...newInitiative, category: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
                <input placeholder="Location" value={newInitiative.location} onChange={(e) => setNewInitiative({ ...newInitiative, location: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <input placeholder="Planned date" value={newInitiative.plannedDate} onChange={(e) => setNewInitiative({ ...newInitiative, plannedDate: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
              </div>
              <input placeholder="Purpose statement" value={newInitiative.purpose} onChange={(e) => setNewInitiative({ ...newInitiative, purpose: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
              <textarea required rows={3} placeholder="Description *" value={newInitiative.description} onChange={(e) => setNewInitiative({ ...newInitiative, description: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              <textarea rows={2} placeholder="Completed activities (optional)" value={newInitiative.completedActivities} onChange={(e) => setNewInitiative({ ...newInitiative, completedActivities: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="number" min={0} max={100} placeholder="Progress %" value={newInitiative.progressPercent} onChange={(e) => setNewInitiative({ ...newInitiative, progressPercent: Number(e.target.value) })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs tabular-nums" />
                <input placeholder="Status label" value={newInitiative.statusLabel} onChange={(e) => setNewInitiative({ ...newInitiative, statusLabel: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
              </div>
              <MediaInput
                label="Initiative photograph (optional)"
                value={newInitiative.photoUrl}
                onChange={(photoUrl) => setNewInitiative({ ...newInitiative, photoUrl })}
                kind="image"
                folder="legacy"
              />
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input type="checkbox" checked={newInitiative.isPublic} onChange={(e) => setNewInitiative({ ...newInitiative, isPublic: e.target.checked })} />
                Public initiative
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className="px-5 py-2.5 bg-[#445648] text-[#F5F1E9] text-xs cursor-pointer">
                  {editingInitiativeId ? 'Save changes' : 'Publish initiative'}
                </button>
                {editingInitiativeId && (
                  <button type="button" onClick={resetInitiativeDraft} className="px-4 py-2.5 border border-[#B8B3AA] text-xs cursor-pointer">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="space-y-3">
              <h3 className="font-serif text-2xl">Published legacy initiatives ({workspace.legacyInitiatives.length})</h3>
              <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
                {workspace.legacyInitiatives.length === 0 ? (
                  <p className="p-6 text-xs text-[#635D54]">No legacy initiatives published yet.</p>
                ) : (
                  workspace.legacyInitiatives.map((init) => (
                    <div key={init.id} className="p-5 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="font-serif text-xl">{init.title}</div>
                        <div className="text-xs text-[#6E5B4A] tabular-nums">
                          {init.category} · {init.statusLabel} · {init.progressPercent}% · {init.isPublic ? 'Public' : 'Hidden'}
                        </div>
                        <p className="text-xs text-[#4A4640] line-clamp-2">{init.description}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingInitiativeId(init.id);
                            setNewInitiative({
                              title: init.title || '',
                              category: init.category || 'Community service',
                              purpose: init.purpose || '',
                              description: init.description || '',
                              location: init.location || '',
                              plannedDate: init.plannedDate || '',
                              progressPercent: init.progressPercent ?? 0,
                              statusLabel: init.statusLabel || 'Planning',
                              completedActivities: init.completedActivities || '',
                              photoUrl: init.photoUrl || '',
                              isPublic: Boolean(init.isPublic),
                            });
                            initiativeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#8B7460] text-xs text-[#232323] hover:bg-[#EFE9DD] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await removeDocument('legacyInitiatives', init.id);
                            if (editingInitiativeId === init.id) resetInitiativeDraft();
                            await refreshWorkspace();
                            flash('Legacy initiative deleted.');
                          }}
                          aria-label={`Delete ${init.title}`}
                          className="p-2 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-serif text-2xl">Private volunteer & suggestion submissions ({workspace.volunteerSubmissions.length})</h3>
              <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
                {workspace.volunteerSubmissions.length === 0 ? (
                  <p className="p-6 text-xs text-[#635D54]">No private volunteer submissions yet.</p>
                ) : (
                  workspace.volunteerSubmissions.map((v) => (
                    <div key={v.id} className="p-5 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="font-medium text-sm">{v.name} {v.email ? `(${v.email})` : ''}</div>
                        <div className="text-xs text-[#6E5B4A]">{v.submissionType} · {formatTimestamp(v.createdAt)}</div>
                        <p className="text-sm text-[#4A4640]">{v.message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await removeDocument('volunteerSubmissions', v.id);
                          await refreshWorkspace();
                          flash('Volunteer submission deleted.');
                        }}
                        className="p-2 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* I. Reflections Manager */}
        {activeTab === 'reflections' && workspace && (
          <div className="space-y-6">
            <form
              ref={reflectionFormRef}
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await saveReflectionPassage(editingReflectionId, newReflection);
                  const wasEdit = Boolean(editingReflectionId);
                  resetReflectionDraft();
                  await refreshWorkspace();
                  flash(wasEdit ? 'Reflection passage updated.' : 'Reflection passage added.');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Could not save reflection.');
                }
              }}
              className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3 max-w-3xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-2xl">
                  {editingReflectionId ? 'Edit reflection passage' : 'Add reflection passage'}
                </h2>
                {editingReflectionId && (
                  <button
                    type="button"
                    onClick={resetReflectionDraft}
                    className="px-3 py-1 border border-[#B8B3AA] text-xs cursor-pointer"
                  >
                    Cancel editing
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input type="number" min={0} value={newReflection.orderIndex} onChange={(e) => setNewReflection({ ...newReflection, orderIndex: Number(e.target.value) })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs tabular-nums" />
                <input required placeholder="Title *" value={newReflection.title} onChange={(e) => setNewReflection({ ...newReflection, title: e.target.value })} className="sm:col-span-3 bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              </div>
              <textarea required rows={4} placeholder="Passage text *" value={newReflection.body} onChange={(e) => setNewReflection({ ...newReflection, body: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm" />
              <input placeholder="Pause note (optional italic line)" value={newReflection.pauseNote} onChange={(e) => setNewReflection({ ...newReflection, pauseNote: e.target.value })} className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input type="checkbox" checked={newReflection.isPublic} onChange={(e) => setNewReflection({ ...newReflection, isPublic: e.target.checked })} />
                Public passage
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer">
                  {editingReflectionId ? 'Save changes' : 'Save passage'}
                </button>
                {editingReflectionId && (
                  <button type="button" onClick={resetReflectionDraft} className="px-4 py-2.5 border border-[#B8B3AA] text-xs cursor-pointer">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
              {workspace.reflections.map((r) => (
                <div key={r.id} className="p-5 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="font-serif text-2xl">{r.orderIndex}. {r.title}</div>
                    <p className="text-xs text-[#4A4640] line-clamp-2">{r.body}</p>
                    <div className="text-[11px] text-[#6E5B4A]">{r.isPublic ? 'Public' : 'Hidden'}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReflectionId(r.id);
                        setNewReflection({
                          orderIndex: r.orderIndex ?? 0,
                          title: r.title || '',
                          body: r.body || '',
                          pauseNote: r.pauseNote || '',
                          isPublic: Boolean(r.isPublic),
                        });
                        reflectionFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#8B7460] text-xs text-[#232323] hover:bg-[#EFE9DD] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await removeDocument('reflections', r.id);
                        if (editingReflectionId === r.id) resetReflectionDraft();
                        await refreshWorkspace();
                        flash('Reflection passage removed.');
                      }}
                      className="p-2 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* J. Privacy, Consent & Admins */}
        {activeTab === 'privacy' && workspace && (
          <div className="space-y-8">
            <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-4 max-w-2xl">
              <h2 className="font-serif text-2xl">Administrator accounts</h2>
              <p className="text-xs text-[#5E584F]">
                Primary owner: <span className="font-medium text-[#232323]">{BOOTSTRAPPED_ADMIN_EMAIL}</span> (verified Google login). Additional curators can be added by their Firebase Auth UID below.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await saveAdminRecord(newAdmin);
                    setNewAdmin({ uid: '', email: '', displayName: '', role: 'curator' });
                    await refreshWorkspace();
                    flash('Administrator account recorded.');
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Only the primary owner can manage administrators.');
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <input required placeholder="Firebase Auth UID" value={newAdmin.uid} onChange={(e) => setNewAdmin({ ...newAdmin, uid: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <input required type="email" placeholder="Email" value={newAdmin.email} onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <input placeholder="Display name" value={newAdmin.displayName} onChange={(e) => setNewAdmin({ ...newAdmin, displayName: e.target.value })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs" />
                <select value={newAdmin.role} onChange={(e) => setNewAdmin({ ...newAdmin, role: e.target.value as 'owner' | 'curator' })} className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs">
                  <option value="curator">Curator</option>
                  <option value="owner">Owner</option>
                </select>
                <button type="submit" className="sm:col-span-2 px-4 py-2 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer">
                  Grant administrator role
                </button>
              </form>

              <div className="pt-4 border-t border-[#E4DDD1] space-y-2.5">
                <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-[#6E5B4A]">
                  Added administrators ({workspace.admins.length})
                </h3>
                {workspace.admins.length === 0 ? (
                  <p className="text-xs text-[#635D54]">
                    No extra administrators added yet. Only {BOOTSTRAPPED_ADMIN_EMAIL} currently has access.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4DDD1] border border-[#E4DDD1] bg-[#F5F1E9]">
                    {workspace.admins.map((admin) => (
                      <div
                        key={admin.uid}
                        className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-medium text-[#232323]">
                            {admin.displayName || admin.email} · <span className="uppercase text-[10px] tracking-[0.08em] text-[#6E5B4A]">{admin.role}</span>
                          </div>
                          <div className="text-[#5E584F]">{admin.email}</div>
                          <div className="text-[11px] text-[#7A7368] font-mono break-all">UID: {admin.uid}</div>
                        </div>
                        {user.email === BOOTSTRAPPED_ADMIN_EMAIL && admin.uid !== user.uid && (
                          confirmRemoveAdminUid === admin.uid ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await removeDocument('admins', admin.uid);
                                    setConfirmRemoveAdminUid(null);
                                    await refreshWorkspace();
                                    flash('Administrator access removed.');
                                  } catch (err) {
                                    setErrorMsg(
                                      err instanceof Error
                                        ? err.message
                                        : 'Could not remove administrator.',
                                    );
                                  }
                                }}
                                className="px-2.5 py-1 bg-[#7D2614] text-[#F5F1E9] cursor-pointer"
                              >
                                Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveAdminUid(null)}
                                className="px-2.5 py-1 border border-[#B8B3AA] bg-[#FAF7F2] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveAdminUid(admin.uid)}
                              className="p-1.5 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                              aria-label={`Remove ${admin.email}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-serif text-2xl">Consent audit records ({workspace.consentRecords.length})</h3>
              <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
                {workspace.consentRecords.length === 0 ? (
                  <p className="p-6 text-xs text-[#635D54]">No consent records logged yet.</p>
                ) : (
                  workspace.consentRecords.map((c) => (
                    <div key={c.id} className="p-4 flex items-start justify-between gap-4">
                      <div className="space-y-0.5 text-xs">
                        <div className="font-medium text-[#232323]">{c.submissionType} · {c.contributorLabel} · {c.isPrivate ? 'Private' : 'Public review'}</div>
                        <div className="text-[#5E584F]">{c.consentStatement}</div>
                        <div className="text-[#8B7460] tabular-nums">Ref: {c.submissionRefId} · {formatTimestamp(c.createdAt)}</div>
                      </div>
                      <button type="button" onClick={async () => { await removeDocument('consentRecords', c.id); await refreshWorkspace(); }} className="p-2 text-[#7D2614] cursor-pointer" aria-label="Delete consent log">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'companion' && <CompanionAdminTab />}

        {activeTab === 'access_gates' && (
          <AccessGatesAdminTab workspace={workspace} onFlash={flash} />
        )}

        {activeTab === 'visitors' && <VisitorLogsTab />}
        </Suspense>
      </section>
    </div>
  );
}

function ModerationTable({
  title,
  items,
  onEdit,
  renderEditor,
  onUpdate,
  onDelete,
}: {
  title: string;
  items: {
    id: string;
    title: string;
    meta: string;
    body: string;
    status: ModerationStatus;
    isPrivate: boolean;
  }[];
  onEdit?: (id: string) => void;
  renderEditor?: (id: string) => ReactNode;
  onUpdate: (id: string, updates: { status?: ModerationStatus; isPrivate?: boolean }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">{title} ({items.length})</h2>
      <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
        {items.length === 0 ? (
          <p className="p-6 text-xs text-[#635D54]">No submissions yet.</p>
        ) : (
          items.map((item) => {
            const editorNode = renderEditor ? renderEditor(item.id) : null;
            return (
              <div key={item.id} className="p-5 space-y-3">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="font-serif text-xl">{item.title}</div>
                    <div className="text-xs text-[#6E5B4A] tabular-nums">
                      {item.meta} · Status: {item.status} · {item.isPrivate ? 'Private' : 'Public eligible'}
                    </div>
                    {item.body && <p className="text-sm text-[#4A4640] leading-relaxed">{item.body}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onEdit && (
                      <button
                        type="button"
                        onClick={() => onEdit(item.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#8B7460] text-xs text-[#232323] hover:bg-[#EFE9DD] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onUpdate(item.id, { status: 'approved' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#445648] text-[#F5F1E9] text-xs cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate(item.id, { status: 'rejected' })}
                      className="px-3 py-1.5 border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate(item.id, { isPrivate: !item.isPrivate })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#B8B3AA] text-xs cursor-pointer"
                    >
                      {item.isPrivate ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {item.isPrivate ? 'Make public' : 'Make private'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      className="p-1.5 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                      aria-label="Delete item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {editorNode}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function GardenPlantsAdminList({
  plants,
  onUpdate,
  onSaveDetails,
  onDelete,
}: {
  plants: GardenPlant[];
  onUpdate: (id: string, updates: { status?: ModerationStatus; isPrivate?: boolean }) => Promise<void>;
  onSaveDetails: (
    plant: GardenPlant,
    details: {
      dedication: string;
      memoryText: string;
      bedId: string;
      worldX: number;
      worldZ: number;
      posX: number;
      posY: number;
    },
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    dedication: '',
    memoryText: '',
    bedId: 'new-south',
    worldX: 0,
    worldZ: 0,
  });

  const startEdit = (p: GardenPlant) => {
    const pos = resolvePlantWorldPos(p);
    setEditingId(p.id);
    setDraft({
      dedication: p.dedication || '',
      memoryText: p.memoryText || '',
      bedId: p.bedId || pos.bedId,
      worldX: Number(pos.x.toFixed(2)),
      worldZ: Number(pos.z.toFixed(2)),
    });
  };

  return (
    <div className="space-y-3">
      <h2 className="font-serif text-2xl">Digital garden flower plantings ({plants.length})</h2>
      <div className="divide-y divide-[#DDD6C9] border border-[#D8D1C6] bg-[#FAF7F2]">
        {plants.length === 0 ? (
          <p className="p-6 text-xs text-[#635D54]">No flower plantings yet.</p>
        ) : (
          plants.map((p) => {
            const isEditing = editingId === p.id;
            const pos = resolvePlantWorldPos(p);
            return (
              <div key={p.id} className="p-5 space-y-3">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="font-serif text-xl">{p.dedication || p.species}</div>
                    <div className="text-xs text-[#6E5B4A] tabular-nums">
                      {p.species}
                      {p.variety ? ` (${p.variety})` : ''} · {p.bedId || pos.bedId} ({pos.x.toFixed(1)}, {pos.z.toFixed(1)}) ·{' '}
                      {p.plantingDate} · {formatContributor(p.contributorName, p.isAnonymous)} · Status: {p.status} ·{' '}
                      {p.isPrivate ? 'Private' : 'Public eligible'}
                    </div>
                    {p.memoryText && <p className="text-sm text-[#4A4640] leading-relaxed">{p.memoryText}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingId(null) : startEdit(p))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#B8B3AA] text-xs cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" /> {isEditing ? 'Close edit' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate(p.id, { status: 'approved' })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#445648] text-[#F5F1E9] text-xs cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate(p.id, { status: 'rejected' })}
                      className="px-3 py-1.5 border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdate(p.id, { isPrivate: !p.isPrivate })}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#B8B3AA] text-xs cursor-pointer"
                    >
                      {p.isPrivate ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {p.isPrivate ? 'Make public' : 'Make private'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(p.id)}
                      className="p-1.5 text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                      aria-label="Delete flower"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const legacyPct = worldToLegacyPercent(draft.worldX, draft.worldZ);
                      await onSaveDetails(p, {
                        ...draft,
                        posX: legacyPct.posX,
                        posY: legacyPct.posY,
                      });
                      setEditingId(null);
                    }}
                    className="border-t border-[#E4DDD1] pt-3 space-y-2.5 max-w-2xl"
                  >
                    <input
                      value={draft.dedication}
                      onChange={(e) => setDraft({ ...draft, dedication: e.target.value })}
                      placeholder="Dedication heading"
                      maxLength={180}
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
                    />
                    <textarea
                      value={draft.memoryText}
                      onChange={(e) => setDraft({ ...draft, memoryText: e.target.value })}
                      placeholder="Remembrance message"
                      rows={2}
                      maxLength={1600}
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={draft.bedId}
                        onChange={(e) => setDraft({ ...draft, bedId: e.target.value })}
                        className="bg-[#F5F1E9] border border-[#D8D1C6] px-2.5 py-2 text-xs"
                      >
                        {GARDEN_BEDS.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.1"
                        min={-13.5}
                        max={13.5}
                        value={draft.worldX}
                        onChange={(e) => setDraft({ ...draft, worldX: Number(e.target.value) || 0 })}
                        aria-label="World X coordinate"
                        className="bg-[#F5F1E9] border border-[#D8D1C6] px-2.5 py-2 text-xs tabular-nums"
                      />
                      <input
                        type="number"
                        step="0.1"
                        min={-10.5}
                        max={10.5}
                        value={draft.worldZ}
                        onChange={(e) => setDraft({ ...draft, worldZ: Number(e.target.value) || 0 })}
                        aria-label="World Z coordinate"
                        className="bg-[#F5F1E9] border border-[#D8D1C6] px-2.5 py-2 text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="px-4 py-1.5 bg-[#445648] text-[#F5F1E9] text-xs cursor-pointer"
                      >
                        Save changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 text-xs text-[#5E584F] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
