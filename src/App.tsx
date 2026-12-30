import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeSection } from './components/HomeSection';
import { MemoryCompanion } from './components/MemoryCompanion';
import { Navigation } from './components/Navigation';
import { UnderDevelopmentNotice } from './components/UnderDevelopmentNotice';
import { VisitorLocationPrompt } from './components/VisitorLocationPrompt';
import { AccessGateProvider } from './context/AccessGateContext';
import {
  createDefaultPublicVisibilityConfig,
  evaluatePageAccess,
  isFeatureVisible,
  resolveFooterLinks,
  resolveNavigationMenu,
  resolvePublicArchiveView,
  WEBSITE_MODE_META,
} from './lib/contentVisibility';
import {
  DEFAULT_MUSEUM_ROOMS,
  DEFAULT_REFLECTIONS,
  DEFAULT_SITE_CONFIG,
} from './lib/defaults';
import { invalidateExtendedAdminCache } from './lib/archiveService';
import { auth, testConnection } from './lib/firebase';
import { promoteGardenPreload, scheduleGardenIdlePreload } from './lib/gardenStartup';
import { runInkDropTransition } from './lib/inkDropTransition';
import { buildWallItems, type WallMemoryItem } from './lib/memoryWall';
import {
  checkIsUserAdmin,
  fetchPublicSiteConfig,
  invalidatePublicArchiveCache,
  loadPublicArchive,
} from './lib/memorialService';
import {
  invalidatePublicVisibilityConfigCache,
  loadPublicVisibilityConfig,
} from './lib/visibilityService';
import type { ContributionTarget, MemorialArchiveData, SectionId } from './types/memorial';
import type { PublicContentVisibilityConfig } from './types/visibility';

const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);
const DocumentsSection = lazy(() =>
  import('./components/ArchiveCollectionsSection').then((m) => ({ default: m.DocumentsSection })),
);
const FavoritesSection = lazy(() =>
  import('./components/ArchiveCollectionsSection').then((m) => ({ default: m.FavoritesSection })),
);
const PeopleSection = lazy(() =>
  import('./components/ArchiveCollectionsSection').then((m) => ({ default: m.PeopleSection })),
);
const PlacesSection = lazy(() =>
  import('./components/ArchiveCollectionsSection').then((m) => ({ default: m.PlacesSection })),
);
const SharedLinksSection = lazy(() =>
  import('./components/ArchiveCollectionsSection').then((m) => ({ default: m.SharedLinksSection })),
);
const SocialArchiveSection = lazy(() =>
  import('./components/ArchiveCollectionsSection').then((m) => ({ default: m.SocialArchiveSection })),
);
const ContributeArchiveSection = lazy(() =>
  import('./components/ContributeArchiveSection').then((m) => ({ default: m.ContributeArchiveSection })),
);
const ContributeModal = lazy(() =>
  import('./components/ContributeModal').then((m) => ({ default: m.ContributeModal })),
);
const MusicControllerBar = lazy(() =>
  import('./components/music/MusicControllerBar').then((m) => ({ default: m.MusicControllerBar })),
);
const ConversationsSection = lazy(() =>
  import('./components/ConversationsSection').then((m) => ({ default: m.ConversationsSection })),
);
const GardenSection = lazy(() =>
  import('./components/GardenSection').then((m) => ({ default: m.GardenSection })),
);
const ContinuingTimeSection = lazy(() =>
  import('./components/ContinuingTimeSection').then((m) => ({ default: m.ContinuingTimeSection })),
);
const LegacySection = lazy(() =>
  import('./components/LegacySection').then((m) => ({ default: m.LegacySection })),
);
const MediaLibrarySection = lazy(() =>
  import('./components/MediaLibrarySection').then((m) => ({ default: m.MediaLibrarySection })),
);
const MemoryArchiveWall = lazy(() =>
  import('./components/MemoryArchiveWall').then((m) => ({ default: m.MemoryArchiveWall })),
);
const MemoryCollectionSection = lazy(() =>
  import('./components/MemoryCollectionSection').then((m) => ({ default: m.MemoryCollectionSection })),
);
const MemoryDetailViewer = lazy(() =>
  import('./components/MemoryDetailViewer').then((m) => ({ default: m.MemoryDetailViewer })),
);
const MuseumSection = lazy(() =>
  import('./components/MuseumSection').then((m) => ({ default: m.MuseumSection })),
);
const QuiltSection = lazy(() =>
  import('./components/QuiltSection').then((m) => ({ default: m.QuiltSection })),
);
const ReflectionSection = lazy(() =>
  import('./components/ReflectionSection').then((m) => ({ default: m.ReflectionSection })),
);
const AboutSection = lazy(() =>
  import('./components/RememberedAndAbout').then((m) => ({ default: m.AboutSection })),
);
const LifeRememberedSection = lazy(() =>
  import('./components/RememberedAndAbout').then((m) => ({ default: m.LifeRememberedSection })),
);
const TableSection = lazy(() =>
  import('./components/TableSection').then((m) => ({ default: m.TableSection })),
);
const LifeInTimeSection = lazy(() =>
  import('./components/LifeInTimeSection').then((m) => ({ default: m.LifeInTimeSection })),
);
const SearchAndDiscoverySection = lazy(() =>
  import('./components/TimelineAndDiscovery').then((m) => ({ default: m.SearchAndDiscoverySection })),
);
const VoiceArchiveSection = lazy(() =>
  import('./components/VoiceArchiveSection').then((m) => ({ default: m.VoiceArchiveSection })),
);

function SectionLoadingFallback() {
  return (
    <div className="min-h-[45vh] flex flex-col items-center justify-center gap-2 text-[#6E5B4A]">
      <p className="font-serif italic text-xl">Opening section</p>
      <span className="text-xs">Loading archive view...</span>
    </div>
  );
}

const EMPTY_ARCHIVE: MemorialArchiveData = {
  config: DEFAULT_SITE_CONFIG,
  rooms: DEFAULT_MUSEUM_ROOMS,
  museumItems: [],
  audioRecordings: [],
  memories: [],
  quiltTiles: [],
  gardenPlants: [],
  gardenEvents: [],
  legacyInitiatives: [],
  tableEntries: [],
  reflections: DEFAULT_REFLECTIONS,
  conversations: [],
  socialPosts: [],
  sharedLinks: [],
  mediaItems: [],
  favorites: [],
  places: [],
  documents: [],
  people: [],
  memoryLinks: [],
};

function MemorialShell() {
  const [activeSection, setActiveSection] = useState<SectionId>('home');
  const [previousSection, setPreviousSection] = useState<SectionId | null>(null);
  const [archive, setArchive] = useState<MemorialArchiveData>(EMPTY_ARCHIVE);
  const [visibilityConfig, setVisibilityConfig] = useState<PublicContentVisibilityConfig>(
    createDefaultPublicVisibilityConfig,
  );
  const [previewAsVisitor, setPreviewAsVisitor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [contributeOpen, setContributeOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [autoOpenTarget, setAutoOpenTarget] = useState<ContributionTarget | null>(null);
  const [searchQuerySeed, setSearchQuerySeed] = useState('');
  const [companionContextItem, setCompanionContextItem] = useState<WallMemoryItem | null>(null);
  const [companionOpenedItem, setCompanionOpenedItem] = useState<WallMemoryItem | null>(null);
  const [hasVisitedGarden, setHasVisitedGarden] = useState(false);

  const isAdminRef = useRef(false);
  const visibilityConfigRef = useRef<PublicContentVisibilityConfig>(visibilityConfig);
  visibilityConfigRef.current = visibilityConfig;

  const visibleArchive = useMemo(
    () =>
      resolvePublicArchiveView(archive, visibilityConfig, {
        isAdmin,
        previewAsVisitor,
      }),
    [archive, visibilityConfig, isAdmin, previewAsVisitor],
  );

  const wallItems = useMemo(() => buildWallItems(visibleArchive), [visibleArchive]);

  const resolvedMenu = useMemo(
    () =>
      resolveNavigationMenu(visibleArchive, visibilityConfig, null, {
        isAdmin,
        previewAsVisitor,
      }),
    [visibleArchive, visibilityConfig, isAdmin, previewAsVisitor],
  );

  const footerLinks = useMemo(() => resolveFooterLinks(resolvedMenu), [resolvedMenu]);

  const visibleSections = useMemo(
    () => new Set<SectionId>(resolvedMenu.filter((m) => m.effectiveAction === 'open').map((m) => m.id)),
    [resolvedMenu],
  );

  const pageAccess = useMemo(
    () =>
      evaluatePageAccess(activeSection, visibleArchive, visibilityConfig, {
        isAdmin,
        previewAsVisitor,
      }),
    [activeSection, visibleArchive, visibilityConfig, isAdmin, previewAsVisitor],
  );

  const isOriginalMode = visibilityConfig.siteMode === 'original';

  const companionAllowed = useMemo(
    () =>
      isOriginalMode ||
      (isFeatureVisible('companion', visibilityConfig, { isAdmin, previewAsVisitor }) &&
        (isAdmin && !previewAsVisitor ? true : wallItems.length > 0)),
    [isOriginalMode, visibilityConfig, isAdmin, previewAsVisitor, wallItems.length],
  );

  const musicAllowed = useMemo(
    () => isFeatureVisible('music_system', visibilityConfig, { isAdmin, previewAsVisitor }),
    [visibilityConfig, isAdmin, previewAsVisitor],
  );

  const refreshArchive = useCallback(async (forceRefresh = false) => {
    setLoadError('');
    try {
      if (forceRefresh) {
        invalidatePublicVisibilityConfigCache();
        invalidatePublicArchiveCache();
        invalidateExtendedAdminCache();
      }
      // Stage 1: Fetch visibility policy and core site profile (2 fast doc reads) and render shell right away.
      const [cfg, siteConfig] = await Promise.all([
        loadPublicVisibilityConfig({ forceRefresh }),
        fetchPublicSiteConfig({ forceRefresh }),
      ]);
      setVisibilityConfig(cfg);
      setArchive((prev) => ({ ...prev, config: siteConfig }));
      setLoading(false);

      // Stage 2: Load only collections needed for active visible sections (or all if Admin / Original).
      const data = await loadPublicArchive({
        visibilityConfig: cfg,
        isAdmin: isAdminRef.current,
        forceRefresh,
      });
      setArchive(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the memorial archive database right now.',
      );
      setLoading(false);
    }
  }, []);

  const refreshVisibility = useCallback(async (nextConfig?: PublicContentVisibilityConfig) => {
    let cfg = nextConfig;
    if (!cfg) {
      invalidatePublicVisibilityConfigCache();
      cfg = await loadPublicVisibilityConfig({ forceRefresh: true });
    }
    setVisibilityConfig(cfg);
    // Load any newly opened collections required by the updated visibility rules.
    try {
      const data = await loadPublicArchive({
        visibilityConfig: cfg,
        isAdmin: isAdminRef.current,
      });
      setArchive(data);
    } catch {
      // Non-fatal: visibility notice already applied cleanly.
    }
  }, []);

  const handleForceRefreshArchive = useCallback(async () => {
    await refreshArchive(true);
  }, [refreshArchive]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        isAdminRef.current = false;
        setIsAdmin(false);
        setPreviewAsVisitor(false);
      } else {
        checkIsUserAdmin(nextUser.uid, nextUser.email, nextUser.emailVerified)
          .then((ok) => {
            const wasAdmin = isAdminRef.current;
            isAdminRef.current = ok;
            setIsAdmin(ok);
            if (ok && !wasAdmin) {
              void loadPublicArchive({
                visibilityConfig: visibilityConfigRef.current,
                isAdmin: true,
              })
                .then((data) => setArchive(data))
                .catch(() => {});
            }
          })
          .catch(() => {
            isAdminRef.current = false;
            setIsAdmin(false);
          });
      }
    });
    const onOnline = () => {
      void refreshArchive(true);
    };
    window.addEventListener('online', onOnline);
    void refreshArchive(false);
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
    };
  }, [refreshArchive]);

  // Silently preload the Garden chunk & procedural textures after Home renders on idle
  useEffect(() => {
    if (loading || activeSection !== 'home') return;
    return scheduleGardenIdlePreload();
  }, [loading, activeSection]);

  useEffect(() => {
    if (activeSection === 'garden' && pageAccess.access === 'allow') {
      setHasVisitedGarden(true);
    }
  }, [activeSection, pageAccess.access]);

  const navigateTo = useCallback(
    (section: SectionId) => {
      if (section === 'garden') {
        void promoteGardenPreload();
      }
      runInkDropTransition(() => {
        setActiveSection((prev) => {
          if (prev !== section) setPreviousSection(prev);
          return section;
        });
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const handleSearchPerson = useCallback(
    (name: string) => {
      setSearchQuerySeed(name);
      navigateTo('search');
    },
    [navigateTo],
  );

  const handleChooseContribution = (target: ContributionTarget) => {
    setContributeOpen(false);
    setAutoOpenTarget(target);
    if (target === 'drive') navigateTo('contribute');
    else if (target === 'memory') navigateTo('memories');
    else if (target === 'voice') navigateTo('voices');
    else if (target === 'quilt') navigateTo('quilt');
    else if (target === 'garden') navigateTo('garden');
    else if (target === 'table') navigateTo('table');
  };

  const darkHeader = activeSection === 'voices' || activeSection === 'time';

  return (
    <MotionConfig reducedMotion="user">
      <div className={`min-h-dvh flex flex-col overflow-x-clip ${darkHeader ? 'bg-[#181816]' : 'bg-[#F5F1E9]'}`}>
        {isAdmin && previewAsVisitor && (
          <div className="bg-[#2F4533] text-[#F5F1E9] px-4 py-2 flex flex-wrap items-center justify-center gap-3 text-xs">
            <span>
              Viewing as Visitor ({WEBSITE_MODE_META[visibilityConfig.siteMode].shortLabel}) — private and hidden content is masked.
            </span>
            <button
              type="button"
              onClick={() => {
                setPreviewAsVisitor(false);
                navigateTo('admin');
              }}
              className="px-2.5 py-0.5 border border-[#F5F1E9]/50 hover:bg-[#F5F1E9]/15 cursor-pointer"
            >
              Return to Admin
            </button>
          </div>
        )}

        <Navigation
          activeSection={activeSection}
          onNavigate={navigateTo}
          onOpenContribute={() => setContributeOpen(true)}
          darkHeader={darkHeader}
          menuItems={isOriginalMode ? undefined : resolvedMenu}
          showContributeButton={isOriginalMode || visibleSections.has('contribute') || (isAdmin && !previewAsVisitor)}
          isAdmin={isAdmin && !previewAsVisitor}
        />

        {loadError && (
          <div className="bg-[#F7E8E4] border-b border-[#D8B4AB] px-5 py-2.5 flex flex-wrap items-center justify-center gap-3 text-center text-xs text-[#7D2614]">
            <span>
              Archive connection notice: showing default framework while database access initializes.
            </span>
            <button
              type="button"
              onClick={() => void refreshArchive(true)}
              className="px-2.5 py-0.5 border border-[#7D2614]/40 bg-[#FAF7F2] text-[#7D2614] hover:bg-[#EFE9DD] cursor-pointer"
            >
              Retry connection
            </button>
          </div>
        )}

        <main className="flex-1">
          {loading ? (
            <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3 text-[#6E5B4A]">
              <p className="font-serif italic text-2xl">Opening the Archive</p>
              <span className="text-xs">Gathering saved records...</span>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24 }}
              >
                {pageAccess.access !== 'allow' && activeSection !== 'admin' ? (
                  <UnderDevelopmentNotice
                    notice={pageAccess.notice}
                    availableSections={resolvedMenu}
                    canGoBack={Boolean(previousSection && previousSection !== activeSection)}
                    isAdminPreview={pageAccess.isPreview}
                    onReturnHome={() => navigateTo('home')}
                    onReturnPrevious={() => {
                      if (previousSection) navigateTo(previousSection);
                      else navigateTo('home');
                    }}
                    onNavigate={navigateTo}
                    onExitPreview={() => {
                      setPreviewAsVisitor(false);
                      navigateTo('admin');
                    }}
                  />
                ) : (
                  <Suspense fallback={<SectionLoadingFallback />}>
                {activeSection === 'home' && (
                  <HomeSection
                    data={visibleArchive}
                    onNavigate={navigateTo}
                    onOpenContribute={() => setContributeOpen(true)}
                    visibilityConfig={isOriginalMode ? undefined : visibilityConfig}
                    visibleSections={isOriginalMode ? undefined : visibleSections}
                    isAdmin={isAdmin}
                    previewAsVisitor={previewAsVisitor}
                    showOriginalLayout={isOriginalMode}
                  />
                )}
                {activeSection === 'wall' && (
                  <MemoryArchiveWall
                    data={visibleArchive}
                    initialQuery={searchQuerySeed}
                    isAdmin={isAdmin && !previewAsVisitor}
                    onConsumeInitialQuery={() => setSearchQuerySeed('')}
                    onNavigate={navigateTo}
                    onRefreshArchive={handleForceRefreshArchive}
                    onSelectedMemoryChange={setCompanionContextItem}
                  />
                )}
                {activeSection === 'conversations' && (
                  <ConversationsSection
                    conversations={visibleArchive.conversations}
                    onNavigate={navigateTo}
                  />
                )}
                {activeSection === 'media' && (
                  <MediaLibrarySection
                    items={visibleArchive.mediaItems}
                    onNavigate={navigateTo}
                    onSearchPerson={handleSearchPerson}
                  />
                )}
                {activeSection === 'social' && (
                  <SocialArchiveSection posts={visibleArchive.socialPosts} onNavigate={navigateTo} />
                )}
                {activeSection === 'links' && (
                  <SharedLinksSection links={visibleArchive.sharedLinks} onNavigate={navigateTo} />
                )}
                {activeSection === 'favorites' && (
                  <FavoritesSection items={visibleArchive.favorites} onNavigate={navigateTo} />
                )}
                {activeSection === 'places' && (
                  <PlacesSection
                    places={visibleArchive.places}
                    onNavigate={navigateTo}
                    onSearchPerson={handleSearchPerson}
                  />
                )}
                {activeSection === 'documents' && (
                  <DocumentsSection documents={visibleArchive.documents} onNavigate={navigateTo} />
                )}
                {activeSection === 'people' && (
                  <PeopleSection
                    people={visibleArchive.people}
                    onNavigate={navigateTo}
                    onSearchPerson={handleSearchPerson}
                  />
                )}
                {activeSection === 'timeline' && (
                  <LifeInTimeSection
                    isAdmin={isAdmin && !previewAsVisitor}
                    userUid={user?.uid || ''}
                    personName={visibleArchive.config.personFullName}
                    lifeDatesLabel={visibleArchive.config.lifeDatesLabel}
                    onNavigate={navigateTo}
                    onSearchArchive={handleSearchPerson}
                  />
                )}
                {activeSection === 'search' && (
                  <SearchAndDiscoverySection
                    data={visibleArchive}
                    initialQuery={searchQuerySeed}
                    onConsumeInitialQuery={() => setSearchQuerySeed('')}
                    onNavigate={navigateTo}
                  />
                )}
                {activeSection === 'museum' && (
                  <MuseumSection data={visibleArchive} onNavigate={navigateTo} />
                )}
                {activeSection === 'voices' && (
                  <VoiceArchiveSection
                    recordings={visibleArchive.audioRecordings}
                    autoOpenRecorder={autoOpenTarget === 'voice'}
                    onConsumeAutoOpen={() => setAutoOpenTarget(null)}
                  />
                )}
                {activeSection === 'memories' && (
                  <MemoryCollectionSection
                    memories={visibleArchive.memories}
                    autoOpenForm={autoOpenTarget === 'memory'}
                    onConsumeAutoOpen={() => setAutoOpenTarget(null)}
                  />
                )}
                {activeSection === 'quilt' && <QuiltSection tiles={visibleArchive.quiltTiles} />}
                {activeSection === 'time' && (
                  <ContinuingTimeSection
                    personName={visibleArchive.config.personFullName}
                    isAdmin={isAdmin && !previewAsVisitor}
                    onConfigureInAdmin={() => navigateTo('admin')}
                  />
                )}
                {activeSection === 'legacy' && (
                  <LegacySection initiatives={visibleArchive.legacyInitiatives} />
                )}
                {activeSection === 'table' && (
                  <TableSection
                    entries={visibleArchive.tableEntries}
                    autoOpen={autoOpenTarget === 'table'}
                    onConsumeAutoOpen={() => setAutoOpenTarget(null)}
                  />
                )}
                {activeSection === 'reflection' && (
                  <ReflectionSection passages={visibleArchive.reflections} onNavigate={navigateTo} />
                )}
                {activeSection === 'remembered' && (
                  <LifeRememberedSection data={visibleArchive} onNavigate={navigateTo} />
                )}
                {activeSection === 'about' && (
                  <AboutSection data={visibleArchive} onNavigate={navigateTo} />
                )}
                {activeSection === 'contribute' && (
                  <ContributeArchiveSection
                    curatorDriveEmail={visibleArchive.curatorDriveEmail}
                    contributionConfig={visibleArchive.contributionConfig}
                    isAdmin={isAdmin && !previewAsVisitor}
                    onNavigate={navigateTo}
                  />
                )}
                {activeSection === 'admin' && (
                  <AdminDashboard
                    user={user}
                    onArchiveUpdated={handleForceRefreshArchive}
                    onNavigate={navigateTo}
                    onVisibilityUpdated={refreshVisibility}
                    onPreviewAsVisitor={(target) => {
                      setPreviewAsVisitor(true);
                      navigateTo(target || 'home');
                    }}
                  />
                )}
                  </Suspense>
                )}
              </motion.div>
            </AnimatePresence>
          )}
          {/* Keep the 3D Memorial Garden alive (paused at 0% CPU/GPU) once visited so returning is instant */}
          {!loading && hasVisitedGarden && (
            <div
              className={activeSection === 'garden' && pageAccess.access === 'allow' ? 'block' : 'hidden'}
              aria-hidden={!(activeSection === 'garden' && pageAccess.access === 'allow')}
            >
              <Suspense fallback={<SectionLoadingFallback />}>
                <GardenSection
                  plants={visibleArchive.gardenPlants}
                  events={visibleArchive.gardenEvents}
                  candles={visibleArchive.memorialCandles}
                  candleHolderLocks={visibleArchive.candleHolderLocks}
                  candleVarieties={visibleArchive.candleVarieties}
                  autoOpenForm={autoOpenTarget === 'garden'}
                  onConsumeAutoOpen={() => setAutoOpenTarget(null)}
                  isActive={activeSection === 'garden' && pageAccess.access === 'allow'}
                />
              </Suspense>
            </div>
          )}
        </main>

        {/* Quiet Editorial Footer */}
        <footer
          className={`border-t transition-colors ${
            darkHeader
              ? 'bg-[#141412] border-[#2C2B27] text-[#C4BDB0]'
              : 'bg-[#EDE6DA] border-[#D8D1C6] text-[#5E584F]'
          }`}
        >
          <div className="max-w-[1320px] mx-auto px-4 sm:px-5 md:px-10 pt-8 sm:pt-10 pb-[max(2.75rem,calc(env(safe-area-inset-bottom)+2.5rem))] md:pb-10 flex flex-col md:flex-row items-center text-center md:text-left justify-center md:justify-between gap-4 sm:gap-6">
            <div className="space-y-1 flex flex-col items-center md:items-start">
              <div className={`font-serif text-xl ${darkHeader ? 'text-[#F5F1E9]' : 'text-[#232323]'}`}>
                {archive.config.siteTitle}
              </div>
              <p className="font-serif italic text-sm">{archive.config.siteTagline}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-5 gap-y-1 text-xs">
              {footerLinks.map((item) => (
                <button
                  key={`footer-${item.id}`}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className="py-1.5 hover:underline cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
              <button type="button" onClick={() => navigateTo('admin')} className="py-1.5 hover:underline cursor-pointer">
                Administrator
              </button>
            </div>
          </div>
        </footer>

        {contributeOpen && (
          <Suspense fallback={null}>
            <ContributeModal
              open={contributeOpen}
              onClose={() => setContributeOpen(false)}
              onChoose={handleChooseContribution}
            />
          </Suspense>
        )}

        <VisitorLocationPrompt activeSection={activeSection} />

        {musicAllowed && (
          <Suspense fallback={null}>
            <MusicControllerBar
              activeSection={activeSection}
              pageSettings={visibleArchive.pageMusicSettings || []}
              audioAssets={visibleArchive.audioAssets || []}
              youtubeTracks={visibleArchive.youtubeMusicTracks || []}
            />
          </Suspense>
        )}

        {companionAllowed && (
          <MemoryCompanion
            enabled={companionAllowed}
            personName={visibleArchive.config.personFullName}
            activeSection={activeSection}
            allWallItems={wallItems}
            contextItem={companionContextItem}
            onDismissContext={() => setCompanionContextItem(null)}
            onOpenMemoryKey={(key, fallbackSection) => {
              const match = wallItems.find((it) => it.key === key);
              if (match) {
                setCompanionOpenedItem(match);
              } else {
                navigateTo(fallbackSection);
              }
            }}
            onNavigate={navigateTo}
          />
        )}

        {companionOpenedItem && (
          <Suspense fallback={null}>
            <MemoryDetailViewer
              item={companionOpenedItem}
              allItems={wallItems}
              manualLinks={visibleArchive.memoryLinks || []}
              isAdmin={isAdmin && !previewAsVisitor}
              onClose={() => setCompanionOpenedItem(null)}
              onSelectItem={(next) => setCompanionOpenedItem(next)}
              onNavigateSection={(sec) => {
                setCompanionOpenedItem(null);
                navigateTo(sec);
              }}
              onLinksChanged={handleForceRefreshArchive}
            />
          </Suspense>
        )}
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AccessGateProvider>
        <MemorialShell />
      </AccessGateProvider>
    </ErrorBoundary>
  );
}
