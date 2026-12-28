import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AdminDashboard } from './components/AdminDashboard';
import {
  DocumentsSection,
  FavoritesSection,
  PeopleSection,
  PlacesSection,
  SharedLinksSection,
  SocialArchiveSection,
} from './components/ArchiveCollectionsSection';
import { ContributeArchiveSection } from './components/ContributeArchiveSection';
import { ContributeModal } from './components/ContributeModal';
import { MusicControllerBar } from './components/music/MusicControllerBar';
import { ConversationsSection } from './components/ConversationsSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GardenSection } from './components/GardenSection';
import { HomeSection } from './components/HomeSection';
import { LegacySection } from './components/LegacySection';
import { MediaLibrarySection } from './components/MediaLibrarySection';
import { MemoryArchiveWall } from './components/MemoryArchiveWall';
import { MemoryCollectionSection } from './components/MemoryCollectionSection';
import { MemoryCompanion } from './components/MemoryCompanion';
import { MemoryDetailViewer } from './components/MemoryDetailViewer';
import { MuseumSection } from './components/MuseumSection';
import { Navigation } from './components/Navigation';
import { QuiltSection } from './components/QuiltSection';
import { ReflectionSection } from './components/ReflectionSection';
import { AboutSection, LifeRememberedSection } from './components/RememberedAndAbout';
import { TableSection } from './components/TableSection';
import { LifeInTimeSection } from './components/LifeInTimeSection';
import { SearchAndDiscoverySection } from './components/TimelineAndDiscovery';
import { VoiceArchiveSection } from './components/VoiceArchiveSection';
import { VisitorLocationPrompt } from './components/VisitorLocationPrompt';
import {
  DEFAULT_MUSEUM_ROOMS,
  DEFAULT_REFLECTIONS,
  DEFAULT_SITE_CONFIG,
} from './lib/defaults';
import { auth, testConnection } from './lib/firebase';
import { buildWallItems, type WallMemoryItem } from './lib/memoryWall';
import { checkIsUserAdmin, loadPublicArchive } from './lib/memorialService';
import type { ContributionTarget, MemorialArchiveData, SectionId } from './types/memorial';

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
  const [archive, setArchive] = useState<MemorialArchiveData>(EMPTY_ARCHIVE);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [contributeOpen, setContributeOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [autoOpenTarget, setAutoOpenTarget] = useState<ContributionTarget | null>(null);
  const [searchQuerySeed, setSearchQuerySeed] = useState('');
  const [companionContextItem, setCompanionContextItem] = useState<WallMemoryItem | null>(null);
  const [companionOpenedItem, setCompanionOpenedItem] = useState<WallMemoryItem | null>(null);

  const wallItems = useMemo(() => buildWallItems(archive), [archive]);

  const refreshArchive = useCallback(async () => {
    setLoadError('');
    try {
      const data = await loadPublicArchive();
      setArchive(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the memorial archive database right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
      } else {
        checkIsUserAdmin(nextUser.uid, nextUser.email, nextUser.emailVerified)
          .then((ok) => setIsAdmin(ok))
          .catch(() => setIsAdmin(false));
      }
    });
    const onOnline = () => {
      refreshArchive();
    };
    window.addEventListener('online', onOnline);
    refreshArchive();
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
    };
  }, [refreshArchive]);

  const navigateTo = useCallback((section: SectionId) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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

  const darkHeader = activeSection === 'voices';

  return (
    <MotionConfig reducedMotion="user">
      <div className={`min-h-dvh flex flex-col overflow-x-clip ${darkHeader ? 'bg-[#181816]' : 'bg-[#F5F1E9]'}`}>
        <Navigation
          activeSection={activeSection}
          onNavigate={navigateTo}
          onOpenContribute={() => setContributeOpen(true)}
          darkHeader={darkHeader}
        />

        {loadError && (
          <div className="bg-[#F7E8E4] border-b border-[#D8B4AB] px-5 py-2.5 flex flex-wrap items-center justify-center gap-3 text-center text-xs text-[#7D2614]">
            <span>
              Archive connection notice: showing default framework while database access initializes.
            </span>
            <button
              type="button"
              onClick={() => refreshArchive()}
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
                {activeSection === 'home' && (
                  <HomeSection
                    data={archive}
                    onNavigate={navigateTo}
                    onOpenContribute={() => setContributeOpen(true)}
                  />
                )}
                {activeSection === 'wall' && (
                  <MemoryArchiveWall
                    data={archive}
                    initialQuery={searchQuerySeed}
                    isAdmin={isAdmin}
                    onConsumeInitialQuery={() => setSearchQuerySeed('')}
                    onNavigate={navigateTo}
                    onRefreshArchive={refreshArchive}
                    onSelectedMemoryChange={setCompanionContextItem}
                  />
                )}
                {activeSection === 'conversations' && (
                  <ConversationsSection
                    conversations={archive.conversations}
                    onNavigate={navigateTo}
                  />
                )}
                {activeSection === 'media' && (
                  <MediaLibrarySection
                    items={archive.mediaItems}
                    onNavigate={navigateTo}
                    onSearchPerson={handleSearchPerson}
                  />
                )}
                {activeSection === 'social' && (
                  <SocialArchiveSection posts={archive.socialPosts} onNavigate={navigateTo} />
                )}
                {activeSection === 'links' && (
                  <SharedLinksSection links={archive.sharedLinks} onNavigate={navigateTo} />
                )}
                {activeSection === 'favorites' && (
                  <FavoritesSection items={archive.favorites} onNavigate={navigateTo} />
                )}
                {activeSection === 'places' && (
                  <PlacesSection
                    places={archive.places}
                    onNavigate={navigateTo}
                    onSearchPerson={handleSearchPerson}
                  />
                )}
                {activeSection === 'documents' && (
                  <DocumentsSection documents={archive.documents} onNavigate={navigateTo} />
                )}
                {activeSection === 'people' && (
                  <PeopleSection
                    people={archive.people}
                    onNavigate={navigateTo}
                    onSearchPerson={handleSearchPerson}
                  />
                )}
                {activeSection === 'timeline' && (
                  <LifeInTimeSection
                    isAdmin={isAdmin}
                    userUid={user?.uid || ''}
                    personName={archive.config.personFullName}
                    lifeDatesLabel={archive.config.lifeDatesLabel}
                    onNavigate={navigateTo}
                    onSearchArchive={handleSearchPerson}
                  />
                )}
                {activeSection === 'search' && (
                  <SearchAndDiscoverySection
                    data={archive}
                    initialQuery={searchQuerySeed}
                    onConsumeInitialQuery={() => setSearchQuerySeed('')}
                    onNavigate={navigateTo}
                  />
                )}
                {activeSection === 'museum' && (
                  <MuseumSection data={archive} onNavigate={navigateTo} />
                )}
                {activeSection === 'voices' && (
                  <VoiceArchiveSection
                    recordings={archive.audioRecordings}
                    autoOpenRecorder={autoOpenTarget === 'voice'}
                    onConsumeAutoOpen={() => setAutoOpenTarget(null)}
                  />
                )}
                {activeSection === 'memories' && (
                  <MemoryCollectionSection
                    memories={archive.memories}
                    autoOpenForm={autoOpenTarget === 'memory'}
                    onConsumeAutoOpen={() => setAutoOpenTarget(null)}
                  />
                )}
                {activeSection === 'quilt' && <QuiltSection tiles={archive.quiltTiles} />}
                {activeSection === 'garden' && (
                  <GardenSection
                    plants={archive.gardenPlants}
                    events={archive.gardenEvents}
                    candles={archive.memorialCandles}
                    candleHolderLocks={archive.candleHolderLocks}
                    candleVarieties={archive.candleVarieties}
                    autoOpenForm={autoOpenTarget === 'garden'}
                    onConsumeAutoOpen={() => setAutoOpenTarget(null)}
                  />
                )}
                {activeSection === 'legacy' && (
                  <LegacySection initiatives={archive.legacyInitiatives} />
                )}
                {activeSection === 'table' && (
                  <TableSection
                    entries={archive.tableEntries}
                    autoOpen={autoOpenTarget === 'table'}
                    onConsumeAutoOpen={() => setAutoOpenTarget(null)}
                  />
                )}
                {activeSection === 'reflection' && (
                  <ReflectionSection passages={archive.reflections} onNavigate={navigateTo} />
                )}
                {activeSection === 'remembered' && (
                  <LifeRememberedSection data={archive} onNavigate={navigateTo} />
                )}
                {activeSection === 'about' && (
                  <AboutSection data={archive} onNavigate={navigateTo} />
                )}
                {activeSection === 'contribute' && (
                  <ContributeArchiveSection
                    curatorDriveEmail={archive.curatorDriveEmail}
                    contributionConfig={archive.contributionConfig}
                    isAdmin={isAdmin}
                    onNavigate={navigateTo}
                  />
                )}
                {activeSection === 'admin' && (
                  <AdminDashboard
                    user={user}
                    onArchiveUpdated={refreshArchive}
                    onNavigate={navigateTo}
                  />
                )}
              </motion.div>
            </AnimatePresence>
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
              <button type="button" onClick={() => navigateTo('wall')} className="py-1.5 hover:underline cursor-pointer">
                Memory Wall
              </button>
              <button type="button" onClick={() => navigateTo('timeline')} className="py-1.5 hover:underline cursor-pointer">
                Life Timeline
              </button>
              <button type="button" onClick={() => navigateTo('search')} className="py-1.5 hover:underline cursor-pointer">
                Search Archive
              </button>
              <button type="button" onClick={() => navigateTo('legacy')} className="py-1.5 hover:underline cursor-pointer">
                Legacy Project
              </button>
              <button type="button" onClick={() => navigateTo('table')} className="py-1.5 hover:underline cursor-pointer">
                Table of Memories
              </button>
              <button type="button" onClick={() => navigateTo('reflection')} className="py-1.5 hover:underline cursor-pointer">
                Reflections
              </button>
              <button type="button" onClick={() => navigateTo('remembered')} className="py-1.5 hover:underline cursor-pointer">
                A Life Remembered
              </button>
              <button type="button" onClick={() => navigateTo('contribute')} className="py-1.5 hover:underline cursor-pointer">
                Contribute
              </button>
              <button type="button" onClick={() => navigateTo('about')} className="py-1.5 hover:underline cursor-pointer">
                About & Privacy
              </button>
              <button type="button" onClick={() => navigateTo('admin')} className="py-1.5 hover:underline cursor-pointer">
                Administrator
              </button>
            </div>
          </div>
        </footer>

        <ContributeModal
          open={contributeOpen}
          onClose={() => setContributeOpen(false)}
          onChoose={handleChooseContribution}
        />

        <VisitorLocationPrompt activeSection={activeSection} />

        <MusicControllerBar
          activeSection={activeSection}
          pageSettings={archive.pageMusicSettings || []}
          audioAssets={archive.audioAssets || []}
          youtubeTracks={archive.youtubeMusicTracks || []}
        />

        <MemoryCompanion
          personName={archive.config.personFullName}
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

        <MemoryDetailViewer
          item={companionOpenedItem}
          allItems={wallItems}
          manualLinks={archive.memoryLinks || []}
          isAdmin={isAdmin}
          onClose={() => setCompanionOpenedItem(null)}
          onSelectItem={(next) => setCompanionOpenedItem(next)}
          onNavigateSection={(sec) => {
            setCompanionOpenedItem(null);
            navigateTo(sec);
          }}
          onLinksChanged={refreshArchive}
        />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MemorialShell />
    </ErrorBoundary>
  );
}
