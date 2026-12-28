import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  LayoutGrid,
  Moon,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { ExploreCanvas } from './ExploreCanvas';
import { MemoryDetailViewer } from './MemoryDetailViewer';
import { WallGalleryView, WallTimelineView } from './MemoryWallViews';
import { ARCHIVE_IMAGES } from '../lib/assets';
import {
  buildWallItems,
  computeWallStats,
  WALL_CATEGORY_TABS,
  type WallCategory,
  type WallMemoryItem,
  type WallViewMode,
} from '../lib/memoryWall';
import type { MemorialArchiveData, SectionId } from '../types/memorial';

interface MemoryArchiveWallProps {
  data: MemorialArchiveData;
  initialMode?: WallViewMode;
  initialQuery?: string;
  isAdmin?: boolean;
  onConsumeInitialQuery?: () => void;
  onNavigate: (section: SectionId) => void;
  onRefreshArchive?: () => Promise<void>;
  onSelectedMemoryChange?: (item: WallMemoryItem | null) => void;
}

export function MemoryArchiveWall({
  data,
  initialMode,
  initialQuery = '',
  isAdmin = false,
  onConsumeInitialQuery,
  onNavigate,
  onRefreshArchive,
  onSelectedMemoryChange,
}: MemoryArchiveWallProps) {
  const [viewMode, setViewMode] = useState<WallViewMode>(() => {
    if (initialMode) return initialMode;
    try {
      const saved = window.localStorage.getItem('memory_wall_view_v1');
      if (saved === 'gallery' || saved === 'explore' || saved === 'timeline') return saved;
    } catch {
      // ignore storage errors
    }
    return 'gallery';
  });

  const [darkMode, setDarkMode] = useState(false);
  const [category, setCategory] = useState<WallCategory>('all');
  const [queryText, setQueryText] = useState(initialQuery);
  const [showFilters, setShowFilters] = useState(false);
  const [yearFilter, setYearFilter] = useState('all');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [personFilter, setPersonFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [contributorFilter, setContributorFilter] = useState('all');
  const [selectedItem, setSelectedItem] = useState<WallMemoryItem | null>(null);
  const [discoveredItem, setDiscoveredItem] = useState<WallMemoryItem | null>(null);
  const [focusCanvasKey, setFocusCanvasKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialMode) setViewMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    onSelectedMemoryChange?.(selectedItem);
  }, [selectedItem, onSelectedMemoryChange]);

  useEffect(() => {
    if (initialQuery) {
      setQueryText(initialQuery);
      onConsumeInitialQuery?.();
    }
  }, [initialQuery, onConsumeInitialQuery]);

  const changeViewMode = (mode: WallViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem('memory_wall_view_v1', mode);
    } catch {
      // ignore storage errors
    }
  };

  const allItems = useMemo(() => buildWallItems(data), [data]);
  const stats = useMemo(() => computeWallStats(allItems), [allItems]);
  const manualLinks = data.memoryLinks || [];

  const filterOptions = useMemo(() => {
    const years = new Set<string>();
    const platforms = new Set<string>();
    const people = new Set<string>();
    const locations = new Set<string>();
    const contributors = new Set<string>();
    for (const it of allItems) {
      if (it.year) years.add(it.year);
      if (it.platform) platforms.add(it.platform);
      if (it.location) locations.add(it.location);
      if (it.contributor) contributors.add(it.contributor);
      it.people.forEach((p) => {
        if (p.trim()) people.add(p.trim());
      });
    }
    return {
      years: Array.from(years).sort().reverse(),
      platforms: Array.from(platforms).sort(),
      people: Array.from(people).sort(),
      locations: Array.from(locations).sort(),
      contributors: Array.from(contributors).sort(),
    };
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const needle = queryText.trim().toLowerCase();
    return allItems.filter((it) => {
      if (category !== 'all' && it.category !== category) return false;
      if (yearFilter !== 'all' && it.year !== yearFilter) return false;
      if (platformFilter !== 'all' && it.platform !== platformFilter) return false;
      if (locationFilter !== 'all' && it.location !== locationFilter) return false;
      if (contributorFilter !== 'all' && it.contributor !== contributorFilter) return false;
      if (personFilter !== 'all' && !it.people.some((p) => p.trim() === personFilter)) {
        return false;
      }
      if (!needle) return true;
      const haystack = [
        it.title,
        it.subtitle,
        it.description,
        it.typeLabel,
        it.platform,
        it.dateLabel,
        it.location,
        it.contributor,
        it.sourceLabel,
        ...it.people,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [
    allItems,
    category,
    queryText,
    yearFilter,
    platformFilter,
    personFilter,
    locationFilter,
    contributorFilter,
  ]);

  const activeFilterCount =
    (yearFilter !== 'all' ? 1 : 0) +
    (platformFilter !== 'all' ? 1 : 0) +
    (personFilter !== 'all' ? 1 : 0) +
    (locationFilter !== 'all' ? 1 : 0) +
    (contributorFilter !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    setQueryText('');
    setCategory('all');
    setYearFilter('all');
    setPlatformFilter('all');
    setPersonFilter('all');
    setLocationFilter('all');
    setContributorFilter('all');
  };

  const discoverMemory = useCallback(() => {
    const pool = filteredItems.length > 0 ? filteredItems : allItems;
    if (pool.length === 0) return;
    if (pool.length === 1) {
      setDiscoveredItem(pool[0]);
      return;
    }
    let next = pool[Math.floor(Math.random() * pool.length)];
    if (discoveredItem && next.key === discoveredItem.key) {
      next = pool[(pool.indexOf(next) + 1) % pool.length];
    }
    setDiscoveredItem(next);
  }, [filteredItems, allItems, discoveredItem]);

  const heroPortrait = data.config.portraitUrl || ARCHIVE_IMAGES.heroLight;
  const mutedText = darkMode ? 'text-[#A9A295]' : 'text-[#77736C]';
  const borderCol = darkMode ? 'border-[#2E2C27]' : 'border-[#E4E0D8]';
  const inputBg = darkMode
    ? 'bg-[#1D1C19] border-[#34312A] text-[#F5F2EC] placeholder:text-[#8E877B]'
    : 'bg-[#FFFFFF] border-[#E4E0D8] text-[#252525] placeholder:text-[#8B867D]';

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        darkMode ? 'bg-[#141311] text-[#F5F2EC]' : 'bg-[#F5F2EC] text-[#252525]'
      }`}
    >
      {/* A. Compact Introductory Header */}
      <section className={`border-b ${borderCol}`}>
        <div className="max-w-[1400px] mx-auto px-3 sm:px-5 md:px-10 py-3 sm:py-8 md:py-10 flex flex-col md:flex-row items-center justify-between gap-2.5 sm:gap-6 text-center md:text-left">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-5 min-w-0">
            <div
              className={`w-8 h-8 sm:w-16 sm:h-16 md:w-20 md:h-20 shrink-0 overflow-hidden border ${borderCol} ${
                darkMode ? 'bg-[#1F1E1A]' : 'bg-[#E9E1D5]'
              }`}
            >
              <ArchiveImage
                src={heroPortrait}
                alt={data.config.personFullName}
                dark={darkMode}
                loading="eager"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-0.5 sm:space-y-1 min-w-0">
              <h1 className="font-serif text-[15px] sm:text-[clamp(1.8rem,4vw,2.9rem)] leading-[1.08] tracking-[-0.01em] mobile-safe-text">
                THE MEMORY ARCHIVE
              </h1>
              <p className={`font-serif italic text-[9.5px] sm:text-base md:text-lg leading-snug line-clamp-2 sm:line-clamp-none ${mutedText}`}>
                Ordinary messages, familiar photos, voice notes, and small traces kept together so they remain close.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center md:justify-end gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('contribute')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-2 min-h-[26px] sm:min-h-[40px] text-[9.5px] sm:text-xs border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                darkMode
                  ? 'border-[#3A3730] bg-[#1D1C19] text-[#F5F2EC] hover:border-[#F5F2EC]'
                  : 'border-[#B8B3AA] bg-[#FAF7F2] text-[#232323] hover:border-[#445648] hover:bg-[#E8EFE9]'
              }`}
            >
              Contribute to the Archive
            </button>
            <button
              type="button"
              onClick={discoverMemory}
              disabled={allItems.length === 0}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-1 sm:py-2 min-h-[26px] sm:min-h-[40px] text-[9.5px] sm:text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                darkMode
                  ? 'bg-[#788574] text-[#F5F2EC] hover:bg-[#667362]'
                  : 'bg-[#788574] text-[#FFFFFF] hover:bg-[#647160]'
              }`}
            >
              <Shuffle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              Discover a Memory
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-2 min-h-[26px] sm:min-h-[40px] text-[9.5px] sm:text-xs border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                darkMode
                  ? 'border-[#3A3730] bg-[#1D1C19] text-[#F5F2EC] hover:border-[#F5F2EC]'
                  : 'border-[#D8D1C6] bg-[#FFFFFF] text-[#252525] hover:border-[#252525]'
              }`}
            >
              {darkMode ? <Sun className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Moon className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
              {darkMode ? 'Warm Museum' : 'Dark Mode'}
            </button>
          </div>
        </div>

        {/* B. Dynamic Archive Overview Strip */}
        <div className={`border-t ${borderCol} ${darkMode ? 'bg-[#181714]' : 'bg-[#EFECE5]'}`}>
          <div className="max-w-[1400px] mx-auto px-3 sm:px-5 md:px-10 py-1.5 sm:py-3 flex items-center justify-center md:justify-start gap-x-2 sm:gap-x-6 gap-y-0.5 flex-wrap text-[8.5px] sm:text-xs tabular-nums text-center md:text-left">
            <span>
              <strong className="font-medium">{stats.total}</strong>{' '}
              <span className={mutedText}>Total memories</span>
            </span>
            <span className={mutedText} aria-hidden="true">·</span>
            <span>
              <strong className="font-medium">{stats.photos}</strong>{' '}
              <span className={mutedText}>Photographs</span>
            </span>
            <span className={mutedText} aria-hidden="true">·</span>
            <span>
              <strong className="font-medium">{stats.conversations}</strong>{' '}
              <span className={mutedText}>Conversations</span>
            </span>
            <span className={mutedText} aria-hidden="true">·</span>
            <span>
              <strong className="font-medium">{stats.videos}</strong>{' '}
              <span className={mutedText}>Videos</span>
            </span>
            <span className={mutedText} aria-hidden="true">·</span>
            <span>
              <strong className="font-medium">{stats.audio}</strong>{' '}
              <span className={mutedText}>Audio</span>
            </span>
            <span className={mutedText} aria-hidden="true">·</span>
            <span>
              <strong className="font-medium">{stats.links}</strong>{' '}
              <span className={mutedText}>Shared links</span>
            </span>
            <span className={mutedText} aria-hidden="true">·</span>
            <span>
              <strong className="font-medium">{stats.documents}</strong>{' '}
              <span className={mutedText}>Documents</span>
            </span>
          </div>
        </div>
      </section>

      {/* C & D. Search, View Mode Switcher & Category Navigation */}
      <section className={`border-b ${borderCol}`}>
        <div className="max-w-[1400px] mx-auto px-3.5 sm:px-5 md:px-10 py-3 sm:py-5 space-y-3 sm:space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search Field + Advanced Filter Trigger */}
            <div className="flex items-center gap-2 flex-1 w-full max-w-2xl mx-auto lg:mx-0">
              <div className="relative flex-1">
                <Search
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${mutedText}`}
                  strokeWidth={1.5}
                />
                <input
                  type="search"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Search memories, conversations, people, places or dates..."
                  className={`w-full pl-10 pr-4 py-2.5 border text-sm focus:outline-none focus:border-[#9A846E] ${inputBg}`}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 border text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  showFilters || activeFilterCount > 0
                    ? darkMode
                      ? 'border-[#C9B39A] bg-[#24211C] text-[#F5F2EC]'
                      : 'border-[#9A846E] bg-[#EAE3D8] text-[#252525]'
                    : inputBg
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </button>
            </div>

            {/* Three Distinct Viewing Modes */}
            <div
              role="tablist"
              aria-label="Memory archive view mode"
              className={`inline-flex items-center p-1 border self-center lg:self-auto ${
                darkMode ? 'bg-[#1D1C19] border-[#302D27]' : 'bg-[#ECE7DD] border-[#DED8CC]'
              }`}
            >
              {(
                [
                  { id: 'gallery', label: 'Gallery', icon: LayoutGrid },
                  { id: 'explore', label: 'Explore', icon: Compass },
                  { id: 'timeline', label: 'Timeline', icon: null },
                ] as const
              ).map(({ id, label }) => {
                const active = viewMode === id;
                return (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => changeViewMode(id)}
                    className={`px-4 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? darkMode
                          ? 'bg-[#F5F2EC] text-[#141311]'
                          : 'bg-[#FFFFFF] text-[#252525] shadow-xs'
                        : darkMode
                          ? 'text-[#B8B1A4] hover:text-[#F5F2EC]'
                          : 'text-[#666159] hover:text-[#252525]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Expandable Advanced Filters */}
          {showFilters && (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 p-4 border ${
                darkMode ? 'border-[#302D27] bg-[#1A1916]' : 'border-[#E4E0D8] bg-[#FFFFFF]'
              }`}
            >
              <select
                aria-label="Filter by year"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className={`px-3 py-2 border text-xs ${inputBg}`}
              >
                <option value="all">All dates / years</option>
                {filterOptions.years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <select
                aria-label="Filter by source platform"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className={`px-3 py-2 border text-xs ${inputBg}`}
              >
                <option value="all">All platforms / types</option>
                {filterOptions.platforms.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                aria-label="Filter by related person"
                value={personFilter}
                onChange={(e) => setPersonFilter(e.target.value)}
                className={`px-3 py-2 border text-xs ${inputBg}`}
              >
                <option value="all">All people</option>
                {filterOptions.people.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                aria-label="Filter by related location"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className={`px-3 py-2 border text-xs ${inputBg}`}
              >
                <option value="all">All locations</option>
                {filterOptions.locations.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
              <select
                aria-label="Filter by contributor"
                value={contributorFilter}
                onChange={(e) => setContributorFilter(e.target.value)}
                className={`px-3 py-2 border text-xs ${inputBg}`}
              >
                <option value="all">All contributors</option>
                {filterOptions.contributors.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}

          {/* Category Navigation Tabs */}
          <div className="w-fit max-w-full mx-auto lg:mx-0 flex items-center gap-1.5 overflow-x-auto pb-1">
            {WALL_CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-3 py-1.5 text-xs whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? darkMode
                        ? 'border-[#F5F2EC] text-[#F5F2EC] font-medium'
                        : 'border-[#252525] text-[#252525] font-medium'
                      : darkMode
                        ? 'border-transparent text-[#9F988B] hover:text-[#F5F2EC]'
                        : 'border-transparent text-[#77736C] hover:text-[#252525]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
            {(queryText || activeFilterCount > 0 || category !== 'all') && (
              <button
                type="button"
                onClick={resetAllFilters}
                className={`ml-auto text-xs underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer ${mutedText}`}
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main Content Workspace */}
      <section className="max-w-[1400px] mx-auto px-3.5 sm:px-5 md:px-10 py-4 sm:py-8 md:py-10 space-y-4 sm:space-y-6">
        {/* Discover a Memory Reveal Card */}
        {discoveredItem && (
          <div
            className={`border p-3.5 sm:p-5 md:p-6 flex flex-col sm:flex-row items-center gap-3 sm:gap-5 text-center sm:text-left ${
              darkMode
                ? 'border-[#788574] bg-[#1C211B] text-[#F5F2EC]'
                : 'border-[#788574] bg-[#EDF2EB] text-[#252525]'
            }`}
          >
            {discoveredItem.thumbnailUrl && (
              <div className="w-16 h-16 sm:w-24 sm:h-24 shrink-0 overflow-hidden bg-[#262420]/15 mx-auto sm:mx-0">
                <ArchiveImage
                  src={discoveredItem.thumbnailUrl}
                  alt={discoveredItem.title}
                  dark={darkMode}
                  className="w-full h-full object-cover object-top"
                />
              </div>
            )}
            <div className="flex-1 min-w-0 space-y-0.5 sm:space-y-1">
              <div className={`text-[11px] uppercase tracking-[0.1em] sm:tracking-[0.12em] ${darkMode ? 'text-[#B2C2AD]' : 'text-[#4F614A]'}`}>
                Discovered Memory · {discoveredItem.typeLabel}
                {discoveredItem.dateLabel ? ` · ${discoveredItem.dateLabel}` : ''}
              </div>
              <h2 className="font-serif text-[1.2rem] sm:text-2xl md:text-3xl leading-tight mobile-safe-text">{discoveredItem.title}</h2>
              {discoveredItem.description && (
                <p className="text-[13px] sm:text-sm opacity-80 line-clamp-2">
                  {discoveredItem.description}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedItem(discoveredItem)}
                className={`px-4 py-2 text-xs font-medium cursor-pointer ${
                  darkMode ? 'bg-[#F5F2EC] text-[#141311]' : 'bg-[#252525] text-[#FFFFFF]'
                }`}
              >
                Open memory
              </button>
              <button
                type="button"
                onClick={discoverMemory}
                className={`px-3.5 py-2 text-xs border cursor-pointer ${
                  darkMode ? 'border-[#8FA08A] text-[#E6EDE4]' : 'border-[#5F705B] text-[#354432]'
                }`}
              >
                Discover Another
              </button>
              <button
                type="button"
                onClick={() => setDiscoveredItem(null)}
                aria-label="Dismiss discovered memory"
                className="p-2 opacity-65 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active View Mode */}
        {viewMode === 'gallery' && (
          <WallGalleryView
            items={filteredItems}
            dark={darkMode}
            onSelectItem={setSelectedItem}
          />
        )}
        {viewMode === 'explore' && (
          <ExploreCanvas
            items={filteredItems}
            manualLinks={manualLinks}
            dark={darkMode}
            focusItemKey={focusCanvasKey}
            onConsumeFocusItem={() => setFocusCanvasKey(null)}
            onToggleDark={() => setDarkMode((d) => !d)}
            onReturnGallery={() => changeViewMode('gallery')}
            onSelectItem={setSelectedItem}
          />
        )}
        {viewMode === 'timeline' && (
          <WallTimelineView
            items={filteredItems}
            dark={darkMode}
            onSelectItem={setSelectedItem}
          />
        )}
      </section>

      {/* Memory Detail Viewer */}
      <MemoryDetailViewer
        item={selectedItem}
        allItems={allItems}
        manualLinks={manualLinks}
        dark={darkMode}
        isAdmin={isAdmin}
        onClose={() => setSelectedItem(null)}
        onSelectItem={(next) => setSelectedItem(next)}
        onNavigateSection={onNavigate}
        onHighlightRelated={(target) => {
          setSelectedItem(null);
          changeViewMode('explore');
          setFocusCanvasKey(target.key);
        }}
        onLinksChanged={onRefreshArchive}
      />
    </div>
  );
}
