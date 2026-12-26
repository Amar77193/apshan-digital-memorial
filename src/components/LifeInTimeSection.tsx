import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'framer-motion';
import {
  Check,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  EyeOff,
  Filter,
  Layers,
  Loader2,
  MapPin,
  Palette,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  CURATED_MUSEUM_PALETTE,
  DATE_PRECISION_LABELS,
  DEFAULT_HEADER_BOX_COLOR,
  IMPORTANCE_LABELS,
  LIFE_CATEGORY_OPTIONS,
  SOURCE_TYPE_LABELS,
  STANDARD_LIFE_CATEGORIES,
  VERIFICATION_LABELS,
  VISIBILITY_LABELS,
  computeChapterYearRange,
  computeLifeDurationLabel,
  deleteLifeEvent,
  extractYear,
  formatLifeDateLabel,
  formatUpdatedTimestamp,
  getCategoryMeta,
  getDefaultCategoryAppearance,
  getReadableBoxTokens,
  loadLifeEventAdminNote,
  loadLifeTimeline,
  saveCategoryAppearance,
} from '../lib/lifeTimelineService';
import type {
  LifeCategoryAppearanceState,
  LifeChapter,
  LifeEvent,
  LifeEventCategory,
  LifeEventVerification,
  SectionId,
} from '../types/memorial';
import { LifeEventIcon, LifeMarkerNode } from './LifeEventIcon';
import { LuminousBorderFrame } from './LuminousBorderFrame';
import {
  ChapterManagerModal,
  LifeEventEditorModal,
  type LifeEventEditorPreset,
} from './LifeEventEditorModal';
import { CategoryAppearanceModal } from './CategoryAppearanceModal';
import { InfiniteUnknownExperience } from './InfiniteUnknownExperience';

interface LifeInTimeSectionProps {
  isAdmin: boolean;
  userUid: string;
  personName: string;
  lifeDatesLabel: string;
  onNavigate: (section: SectionId) => void;
  onSearchArchive: (query: string) => void;
}

interface TimelineChapterGroup {
  key: string;
  chapter: LifeChapter | null;
  title: string;
  subtitle: string;
  description: string;
  accentColor: string;
  yearRange: string;
  events: LifeEvent[];
}

const CHAPTER_BG_TONES = [
  'rgba(248, 243, 234, 0.5)',
  'rgba(239, 243, 239, 0.48)',
  'rgba(244, 239, 230, 0.52)',
  'rgba(240, 239, 235, 0.52)',
  'rgba(238, 241, 237, 0.48)',
  'rgba(243, 238, 231, 0.5)',
];

function buildWaveSpinePath(steps = 16): string {
  let d = 'M 50 0';
  for (let i = 0; i < steps; i += 1) {
    const y0 = i * 100;
    const yMid = y0 + 50;
    const y1 = y0 + 100;
    const dir = i % 2 === 0 ? 1 : -1;
    const cx = 50 + dir * 20;
    d += ` C ${cx} ${yMid - 18}, ${50 - dir * 16} ${yMid + 18}, 50 ${y1}`;
  }
  return d;
}

export function LifeInTimeSection({
  isAdmin,
  userUid,
  personName,
  lifeDatesLabel,
  onNavigate,
  onSearchArchive,
}: LifeInTimeSectionProps) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [chapters, setChapters] = useState<LifeChapter[]>([]);
  const [events, setEvents] = useState<LifeEvent[]>([]);
  const [appearance, setAppearance] = useState<LifeCategoryAppearanceState>(() =>
    getDefaultCategoryAppearance(),
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // Exploration filters & collapse state
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<LifeEventCategory | 'all'>('all');
  const [verificationFilter, setVerificationFilter] = useState<LifeEventVerification | 'all'>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'non_public'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({});
  const [activeChapterKey, setActiveChapterKey] = useState<string>('');
  const [activeEventId, setActiveEventId] = useState<string>('');

  // Detail slide-over drawer
  const [selectedEvent, setSelectedEvent] = useState<LifeEvent | null>(null);
  const [selectedAdminNote, setSelectedAdminNote] = useState('');
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);
  const [deletingSelected, setDeletingSelected] = useState(false);

  // Sequential top-to-down 2D energy tracer state
  const [traceCursor, setTraceCursor] = useState(0);
  const [hoveredTraceId, setHoveredTraceId] = useState<string | null>(null);

  // Admin modals & inline header box color picker
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<LifeEvent | null>(null);
  const [editorPreset, setEditorPreset] = useState<LifeEventEditorPreset | null>(null);
  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [appearanceModalOpen, setAppearanceModalOpen] = useState(false);
  const [headerColorOpen, setHeaderColorOpen] = useState(false);
  const [headerColorDraft, setHeaderColorDraft] = useState<string | null>(null);
  const [savingHeaderColor, setSavingHeaderColor] = useState(false);

  // Refs for scroll-linked spine & chapter/event scrolling
  const timelineContainerRef = useRef<HTMLDivElement | null>(null);
  const openingRef = useRef<HTMLDivElement | null>(null);
  const chapterRefs = useRef<Record<string, HTMLElement | null>>({});
  const eventRefs = useRef<Record<string, HTMLElement | null>>({});
  const lastPointButtonRef = useRef<HTMLButtonElement | null>(null);

  // "Beyond this point" — Interactive Infinite 2D Constellation Sky state
  const [unknownSkyOpen, setUnknownSkyOpen] = useState(false);
  const [lastPointOrigin, setLastPointOrigin] = useState<{ x: number; y: number } | null>(null);

  const { scrollYProgress } = useScroll({
    target: timelineContainerRef,
    offset: ['start 75%', 'end 80%'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 95,
    damping: 28,
    restDelta: 0.001,
  });

  const wavePathD = useMemo(() => buildWaveSpinePath(16), []);

  const flashToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? '' : prev));
    }, 4200);
  }, []);

  const refreshData = useCallback(async () => {
    setLoadError('');
    try {
      const result = await loadLifeTimeline(isAdmin);
      setChapters(result.chapters);
      setEvents(result.events);
      setAppearance(result.appearance);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load the biographical timeline.',
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    setLoading(true);
    void refreshData();
  }, [refreshData]);

  useEffect(() => {
    if (!selectedEvent) return;
    const latest = events.find((e) => e.id === selectedEvent.id);
    if (!latest) {
      setSelectedEvent(null);
      return;
    }
    setSelectedEvent(latest);
  }, [events, selectedEvent]);

  useEffect(() => {
    if (!selectedEvent || !isAdmin) {
      setSelectedAdminNote('');
      return;
    }
    let cancelled = false;
    loadLifeEventAdminNote(selectedEvent.id)
      .then((note) => {
        if (!cancelled) setSelectedAdminNote(note);
      })
      .catch(() => {
        if (!cancelled) setSelectedAdminNote('');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedEvent, isAdmin]);

  // Preserve exact timeline scroll position & prevent background scroll while sky canvas is active
  useEffect(() => {
    if (!unknownSkyOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [unknownSkyOpen]);

  const handleOpenInfiniteUnknown = useCallback(() => {
    const rect = lastPointButtonRef.current?.getBoundingClientRect();
    if (rect) {
      setLastPointOrigin({
        x: rect.left + rect.width * 0.5,
        y: rect.top + rect.height * 0.5,
      });
    } else {
      setLastPointOrigin(null);
    }
    setUnknownSkyOpen(true);
  }, []);

  // Apply search/category/verification/visibility filters on real timeline records
  const filteredEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return events.filter((ev) => {
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
      if (verificationFilter !== 'all' && ev.verificationStatus !== verificationFilter) {
        return false;
      }
      if (isAdmin && visibilityFilter === 'public' && ev.visibility !== 'public') return false;
      if (isAdmin && visibilityFilter === 'non_public' && ev.visibility === 'public') return false;
      if (q) {
        const hay = `${ev.title} ${ev.description} ${ev.location} ${ev.dateStart} ${ev.dateEnd} ${ev.customCategoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, searchTerm, categoryFilter, verificationFilter, visibilityFilter, isAdmin]);

  const datedEvents = useMemo(
    () => filteredEvents.filter((ev) => ev.datePrecision !== 'unknown' && Boolean(ev.dateStart)),
    [filteredEvents],
  );
  const undatedEvents = useMemo(
    () => filteredEvents.filter((ev) => ev.datePrecision === 'unknown' || !ev.dateStart),
    [filteredEvents],
  );

  // Explicit endpoints only from actual records — never invented
  const birthEvent = useMemo(
    () => datedEvents.find((ev) => ev.category === 'life_beginning') || null,
    [datedEvents],
  );
  const endOfLifeEvent = useMemo(
    () => [...datedEvents].reverse().find((ev) => ev.category === 'end_of_life') || null,
    [datedEvents],
  );

  const pathwayEvents = useMemo(
    () => datedEvents.filter((ev) => ev.id !== birthEvent?.id && ev.id !== endOfLifeEvent?.id),
    [datedEvents, birthEvent, endOfLifeEvent],
  );

  const chapterMap = useMemo(() => {
    const map = new Map<string, LifeChapter>();
    for (const ch of chapters) map.set(ch.id, ch);
    return map;
  }, [chapters]);

  const chapterGroups = useMemo<TimelineChapterGroup[]>(() => {
    const mapByChapter = new Map<string, LifeEvent[]>();
    const uncategorized: LifeEvent[] = [];

    for (const ev of pathwayEvents) {
      if (ev.chapterId && chapters.some((c) => c.id === ev.chapterId)) {
        const list = mapByChapter.get(ev.chapterId) || [];
        list.push(ev);
        mapByChapter.set(ev.chapterId, list);
      } else {
        uncategorized.push(ev);
      }
    }

    const groups: TimelineChapterGroup[] = [];
    for (const ch of chapters) {
      const chEvents = mapByChapter.get(ch.id) || [];
      if (chEvents.length === 0 && !isAdmin) continue;
      const dominantColor =
        ch.accentColor ||
        (chEvents[0] ? getCategoryMeta(chEvents[0], appearance).color : '#548A83');
      groups.push({
        key: ch.id,
        chapter: ch,
        title: ch.title,
        subtitle: ch.subtitle,
        description: ch.description,
        accentColor: dominantColor,
        yearRange: computeChapterYearRange(ch, chEvents),
        events: chEvents,
      });
    }

    if (uncategorized.length > 0) {
      const years = uncategorized
        .flatMap((e) => [extractYear(e.dateStart), extractYear(e.dateEnd)])
        .filter((y): y is number => y !== null);
      const minY = years.length ? Math.min(...years) : null;
      const maxY = years.length ? Math.max(...years) : null;
      groups.push({
        key: '__chronological__',
        chapter: null,
        title: chapters.length === 0 ? 'Documented Chronology' : 'Additional Milestones',
        subtitle:
          chapters.length === 0
            ? 'Recorded life events ordered in time'
            : 'Milestones not yet assigned to a chapter',
        description: '',
        accentColor: getCategoryMeta(uncategorized[0], appearance).color,
        yearRange: minY && maxY && maxY > minY ? `${minY} — ${maxY}` : minY ? String(minY) : '',
        events: uncategorized,
      });
    }

    return groups;
  }, [chapters, pathwayEvents, isAdmin, appearance]);

  const birthMeta = useMemo(
    () =>
      getCategoryMeta(
        birthEvent || {
          category: 'life_beginning',
          customCategoryLabel: '',
          accentColor: '',
        },
        appearance,
      ),
    [birthEvent, appearance],
  );

  const endMeta = useMemo(
    () =>
      getCategoryMeta(
        endOfLifeEvent || {
          category: 'end_of_life',
          customCategoryLabel: '',
          accentColor: '',
        },
        appearance,
      ),
    [endOfLifeEvent, appearance],
  );

  // Visible chronological sequence (used for Prev/Next in toolbar & inside Detail Drawer)
  const orderedMilestones = useMemo(() => datedEvents, [datedEvents]);

  // Sequential top-to-down 2D tracer chain across all visible cards (starts at Opening Box)
  const sequentialTraceIds = useMemo(() => {
    const ids: string[] = ['__header__'];
    if (birthEvent) ids.push(birthEvent.id);
    for (const g of chapterGroups) {
      ids.push(`__chapter__:${g.key}`);
      if (!collapsedChapters[g.key]) {
        for (const ev of g.events) {
          ids.push(ev.id);
        }
      }
    }
    if (endOfLifeEvent) ids.push(endOfLifeEvent.id);
    return ids;
  }, [birthEvent, chapterGroups, collapsedChapters, endOfLifeEvent]);

  useEffect(() => {
    if (
      shouldReduceMotion ||
      loading ||
      sequentialTraceIds.length === 0 ||
      hoveredTraceId !== null ||
      selectedEvent !== null ||
      editorOpen ||
      chapterModalOpen ||
      appearanceModalOpen
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setTraceCursor((prev) => (prev + 1) % sequentialTraceIds.length);
    }, 2100);
    return () => window.clearInterval(timer);
  }, [
    shouldReduceMotion,
    loading,
    sequentialTraceIds.length,
    hoveredTraceId,
    selectedEvent,
    editorOpen,
    chapterModalOpen,
    appearanceModalOpen,
  ]);

  const activeTraceId = shouldReduceMotion
    ? null
    : hoveredTraceId ||
      (sequentialTraceIds.length > 0
        ? sequentialTraceIds[traceCursor % sequentialTraceIds.length]
        : null);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    for (const ev of datedEvents) {
      const y = extractYear(ev.dateStart);
      if (y) set.add(y);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [datedEvents]);

  // Track active chapter & event while scrolling
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const chapterObs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) {
          const key = visible[0].target.getAttribute('data-chapter-key');
          if (key) setActiveChapterKey(key);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: 0.05 },
    );

    const eventObs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) =>
              Math.abs(a.boundingClientRect.top - 280) -
              Math.abs(b.boundingClientRect.top - 280),
          );
        if (visible[0]) {
          const id = visible[0].target.getAttribute('data-event-id');
          if (id) setActiveEventId(id);
        }
      },
      { rootMargin: '-20% 0px -45% 0px', threshold: 0.1 },
    );

    Object.values(chapterRefs.current).forEach((el) => {
      if (el) chapterObs.observe(el);
    });
    Object.values(eventRefs.current).forEach((el) => {
      if (el) eventObs.observe(el);
    });

    return () => {
      chapterObs.disconnect();
      eventObs.disconnect();
    };
  }, [chapterGroups, datedEvents]);

  const activeChapter =
    chapterGroups.find((g) => g.key === activeChapterKey) || chapterGroups[0] || null;
  const activeEventObj = orderedMilestones.find((e) => e.id === activeEventId) || null;
  const activeYearDisplay =
    (activeEventObj && extractYear(activeEventObj.dateStart)) ||
    (availableYears.length > 0 ? availableYears[0] : null);

  // Selected drawer prev/next navigation
  const selectedDrawerIndex = useMemo(
    () => (selectedEvent ? filteredEvents.findIndex((e) => e.id === selectedEvent.id) : -1),
    [selectedEvent, filteredEvents],
  );

  const navigateDrawer = useCallback(
    (direction: -1 | 1) => {
      if (selectedDrawerIndex === -1 || filteredEvents.length === 0) return;
      const targetIdx = selectedDrawerIndex + direction;
      if (targetIdx < 0 || targetIdx >= filteredEvents.length) return;
      const next = filteredEvents[targetIdx];
      setSelectedEvent(next);
      setConfirmDeleteSelected(false);
      setActiveEventId(next.id);
    },
    [selectedDrawerIndex, filteredEvents],
  );

  // Keyboard navigation inside detail drawer (Escape / ArrowLeft / ArrowRight)
  useEffect(() => {
    if (!selectedEvent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedEvent(null);
      } else if (e.key === 'ArrowLeft') {
        navigateDrawer(-1);
      } else if (e.key === 'ArrowRight') {
        navigateDrawer(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedEvent, navigateDrawer]);

  const openCreateEvent = (preset?: LifeEventEditorPreset) => {
    setEditingEvent(null);
    setEditorPreset(preset || null);
    setEditorOpen(true);
  };

  const openEditEvent = (ev: LifeEvent) => {
    setEditingEvent(ev);
    setEditorPreset(null);
    setEditorOpen(true);
  };

  const scrollToChapter = (key: string) => {
    setCollapsedChapters((prev) => ({ ...prev, [key]: false }));
    window.setTimeout(() => {
      chapterRefs.current[key]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const scrollToYear = (year: number) => {
    const match = datedEvents.find((ev) => extractYear(ev.dateStart) === year);
    if (!match) return;
    if (match.chapterId) {
      setCollapsedChapters((prev) => ({ ...prev, [match.chapterId]: false }));
    }
    setActiveEventId(match.id);
    window.setTimeout(() => {
      eventRefs.current[match.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const stepMilestone = (direction: -1 | 1) => {
    if (orderedMilestones.length === 0) return;
    const idx = orderedMilestones.findIndex((e) => e.id === activeEventId);
    const nextIdx =
      idx === -1
        ? direction > 0
          ? 0
          : orderedMilestones.length - 1
        : Math.min(Math.max(idx + direction, 0), orderedMilestones.length - 1);
    const target = orderedMilestones[nextIdx];
    if (target.chapterId) {
      setCollapsedChapters((prev) => ({ ...prev, [target.chapterId]: false }));
    }
    setActiveEventId(target.id);
    window.setTimeout(() => {
      eventRefs.current[target.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleToggleAllChapters = () => {
    const allCollapsed =
      chapterGroups.length > 0 && chapterGroups.every((g) => collapsedChapters[g.key]);
    if (allCollapsed) {
      setCollapsedChapters({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of chapterGroups) next[g.key] = true;
      setCollapsedChapters(next);
    }
  };

  const handleDeleteSelected = async () => {
    if (!selectedEvent) return;
    setDeletingSelected(true);
    try {
      await deleteLifeEvent(selectedEvent.id);
      setSelectedEvent(null);
      setConfirmDeleteSelected(false);
      await refreshData();
      flashToast('Life event removed from the chronology.');
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Unable to delete event.');
    } finally {
      setDeletingSelected(false);
    }
  };

  const handleArchiveLink = (ev: LifeEvent) => {
    setSelectedEvent(null);
    if (ev.archiveLinkQuery.trim()) {
      onSearchArchive(ev.archiveLinkQuery.trim());
    } else {
      onNavigate('wall');
    }
  };

  const clearAllFilters = () => {
    setSearchTerm('');
    setCategoryFilter('all');
    setVerificationFilter('all');
    setVisibilityFilter('all');
  };

  const activeFiltersCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (verificationFilter !== 'all' ? 1 : 0) +
    (visibilityFilter !== 'all' ? 1 : 0) +
    (searchTerm.trim() ? 1 : 0);

  const savedHeaderColor = appearance.headerColor || DEFAULT_HEADER_BOX_COLOR;
  const activeHeaderColor =
    headerColorDraft && /^#[0-9a-fA-F]{6}$/.test(headerColorDraft)
      ? headerColorDraft
      : savedHeaderColor;
  const headerBox = getReadableBoxTokens(activeHeaderColor);
  const isHeaderTracing = activeTraceId === '__header__';
  const isHeaderHovered = hoveredTraceId === '__header__';

  const handleSaveHeaderColor = async (targetHex?: string) => {
    const chosen = (targetHex || headerColorDraft || savedHeaderColor).trim().toUpperCase();
    if (!/^#[0-9a-fA-F]{6}$/.test(chosen)) {
      flashToast('Enter a valid 6-digit hex color (e.g., #EAE3D5).');
      return;
    }
    setSavingHeaderColor(true);
    try {
      const saved = await saveCategoryAppearance(
        { ...appearance, headerColor: chosen },
        userUid,
      );
      setAppearance(saved);
      setHeaderColorDraft(null);
      setHeaderColorOpen(false);
      flashToast('Exhibition header box color saved.');
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Unable to save header box color.');
    } finally {
      setSavingHeaderColor(false);
    }
  };

  return (
    <div className="relative bg-[#F5F1E9] min-h-screen paper-grain pb-28">
      {/* Subtle toast feedback */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-[#2B332C] text-[#FAF7F2] text-xs tracking-[0.06em] shadow-md rounded-[4px] border border-[#49584B]"
            role="status"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===================================================================== */}
      {/* OPENING EXPERIENCE — COLOR-SELECTABLE FILLED EXHIBITION HEADER BOX    */}
      {/* ===================================================================== */}
      <header
        ref={openingRef}
        className="relative max-w-4xl mx-auto px-3 sm:px-8 pt-6 sm:pt-20 md:pt-28 pb-4 sm:pb-8 text-center"
      >
        <motion.div
          initial={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        >
          <LuminousBorderFrame
            accentColor={activeHeaderColor}
            contrastColor={headerBox.traceColor}
            isHovered={isHeaderHovered}
            isTracing={isHeaderTracing}
            reducedMotion={shouldReduceMotion}
            importance="major"
            borderRadius={8}
            staggerIndex={0}
            onMouseEnter={() => setHoveredTraceId('__header__')}
            onMouseLeave={() => setHoveredTraceId(null)}
          >
            <div
              className="relative rounded-[6px] px-4 py-5 sm:px-12 sm:py-12 transition-colors duration-300"
              style={{ backgroundColor: headerBox.surfaceBg }}
            >
            {/* Admin-only quick Box Color button + live popover */}
            {isAdmin && (
              <div className="sm:absolute sm:top-4 sm:right-4 mb-5 sm:mb-0 flex justify-end z-30">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (headerColorOpen) {
                        setHeaderColorOpen(false);
                        setHeaderColorDraft(null);
                      } else {
                        setHeaderColorDraft(savedHeaderColor);
                        setHeaderColorOpen(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border rounded-[4px] transition-opacity hover:opacity-85 cursor-pointer"
                    style={{
                      backgroundColor: headerBox.badgeBg,
                      borderColor: headerBox.badgeBorder,
                      color: headerBox.titleColor,
                    }}
                    title="Select fill color for this opening box"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border shrink-0"
                      style={{
                        backgroundColor: activeHeaderColor,
                        borderColor: headerBox.badgeBorder,
                      }}
                    />
                    <span>Box Color</span>
                  </button>

                  {headerColorOpen && (
                    <div
                      className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-2.5rem))] bg-[#FAF7F2] border border-[#D8D1C6] rounded-[6px] shadow-xl p-4 text-left z-40"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#685545]">
                          Header Box Fill Color
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setHeaderColorOpen(false);
                            setHeaderColorDraft(null);
                          }}
                          aria-label="Close header color picker"
                          className="p-1 text-[#6B645B] hover:text-[#232323] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 mb-3">
                        <input
                          type="color"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(headerColorDraft || activeHeaderColor)
                              ? headerColorDraft || activeHeaderColor
                              : DEFAULT_HEADER_BOX_COLOR
                          }
                          onChange={(e) =>
                            setHeaderColorDraft(e.target.value.toUpperCase())
                          }
                          aria-label="Choose opening header box color"
                          className="w-9 h-8 p-0.5 bg-[#FCFBF8] border border-[#D8D1C6] cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          maxLength={7}
                          value={headerColorDraft ?? activeHeaderColor}
                          onChange={(e) =>
                            setHeaderColorDraft(e.target.value.toUpperCase())
                          }
                          placeholder="#EAE3D5"
                          aria-label="Opening header hex color"
                          className="w-full bg-[#FCFBF8] border border-[#D8D1C6] px-2.5 py-1.5 text-xs font-mono text-[#232323] focus:outline-none focus:border-[#445648]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mb-3">
                        <button
                          type="button"
                          onClick={() => setHeaderColorDraft(DEFAULT_HEADER_BOX_COLOR)}
                          title={`Archival Cream (${DEFAULT_HEADER_BOX_COLOR})`}
                          className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                            activeHeaderColor.toUpperCase() ===
                            DEFAULT_HEADER_BOX_COLOR.toUpperCase()
                              ? 'border-[#232323] scale-115'
                              : 'border-[#D8D1C6]'
                          }`}
                          style={{ backgroundColor: DEFAULT_HEADER_BOX_COLOR }}
                        />
                        {CURATED_MUSEUM_PALETTE.map((swatch) => (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => setHeaderColorDraft(swatch.hex)}
                            title={`${swatch.name} (${swatch.hex})`}
                            className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                              activeHeaderColor.toUpperCase() === swatch.hex.toUpperCase()
                                ? 'border-[#232323] scale-115'
                                : 'border-[#D8D1C6]'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5DEC9]">
                        <button
                          type="button"
                          onClick={() => setHeaderColorDraft(DEFAULT_HEADER_BOX_COLOR)}
                          className="text-[11px] text-[#685545] underline underline-offset-4 hover:text-[#232323] cursor-pointer"
                        >
                          Default
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setHeaderColorOpen(false);
                              setHeaderColorDraft(null);
                            }}
                            className="px-2.5 py-1 text-[11px] border border-[#D8D1C6] rounded-[4px] text-[#5C554C] hover:bg-[#EFE8DC] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingHeaderColor}
                            onClick={() => void handleSaveHeaderColor()}
                            className="inline-flex items-center gap-1 px-3 py-1 text-[11px] bg-[#445648] text-[#FAF7F2] rounded-[4px] hover:bg-[#37463A] disabled:opacity-60 cursor-pointer"
                          >
                            {savingHeaderColor ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Check className="w-3 h-3" />
                            )}
                            Save
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <motion.div
              initial={shouldReduceMotion ? undefined : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.75, ease: 'easeOut' }}
            >
              <p
                className="font-mono text-[8.5px] sm:text-[11px] tracking-[0.16em] sm:tracking-[0.26em] mb-1.5 sm:mb-4"
                style={{ color: headerBox.metaColor }}
              >
                Chronological Record
              </p>
              <h1
                className="font-serif text-[18px] sm:text-6xl md:text-[4.75rem] font-normal tracking-[0.025em] sm:tracking-[0.04em] leading-[1.06]"
                style={{ color: headerBox.titleColor }}
              >
                A LIFE IN TIME
              </h1>
            </motion.div>

            <motion.div
              initial={shouldReduceMotion ? undefined : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: shouldReduceMotion ? 0 : 0.2 }}
            >
              <p
                className="font-serif italic text-[11px] sm:text-2xl mt-1.5 sm:mt-3.5"
                style={{ color: headerBox.bodyColor }}
              >
                Years, turning points, and quiet chapters placed in sequence.
              </p>
              <p
                className="editorial-prose mx-auto text-[10px] sm:text-[15px] leading-[1.35] sm:leading-[1.78] mt-2 sm:mt-6"
                style={{ color: headerBox.bodyColor }}
              >
                Setting major decisions, everyday seasons, relationships, and changes side by
                side shows how one life actually unfolded—grounded in verified records with
                nothing invented between the dates.
              </p>
              {(personName || lifeDatesLabel) && (
                <p
                  className="mt-3 sm:mt-5 font-mono tabular-nums text-[11px] sm:text-xs tracking-[0.1em] sm:tracking-[0.14em]"
                  style={{ color: headerBox.metaColor }}
                >
                  {personName}
                  {personName && lifeDatesLabel ? ' · ' : ''}
                  {lifeDatesLabel}
                </p>
              )}
            </motion.div>

            {/* Admin Primary Actions (completely hidden from public visitors) */}
            {isAdmin && (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => openCreateEvent()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs tracking-[0.08em] font-medium rounded-[4px] transition-opacity hover:opacity-90 cursor-pointer min-h-[24px] sm:min-h-[40px]"
                  style={{
                    backgroundColor: headerBox.isDarkBg ? '#FAF7F2' : '#2B352D',
                    color: headerBox.isDarkBg ? '#1B1A17' : '#FAF7F2',
                  }}
                >
                  <Plus className="w-4 h-4" />
                  Add Life Event
                </button>
                <button
                  type="button"
                  onClick={() => setChapterModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 border text-xs tracking-[0.08em] font-medium rounded-[4px] transition-opacity hover:opacity-85 cursor-pointer min-h-[24px] sm:min-h-[40px]"
                  style={{
                    backgroundColor: headerBox.badgeBg,
                    borderColor: headerBox.badgeBorder,
                    color: headerBox.titleColor,
                  }}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Manage Chapters
                </button>
                <button
                  type="button"
                  onClick={() => setAppearanceModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 border text-xs tracking-[0.08em] font-medium rounded-[4px] transition-opacity hover:opacity-85 cursor-pointer min-h-[24px] sm:min-h-[40px]"
                  style={{
                    backgroundColor: headerBox.badgeBg,
                    borderColor: headerBox.badgeBorder,
                    color: headerBox.titleColor,
                  }}
                >
                  <Palette className="w-3.5 h-3.5" />
                  Category Appearance
                </button>
              </div>
            )}
            </div>
          </LuminousBorderFrame>
        </motion.div>

        {/* Luminous Origin Point + Extending Vertical Opening Filament */}
        <div className="mt-7 flex flex-col items-center" aria-hidden="true">
          <motion.span
            initial={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: shouldReduceMotion ? 0 : 0.38 }}
            className="w-2.5 h-2.5 rounded-full"
            style={{
              backgroundColor: birthMeta.color,
              boxShadow: `0 0 12px ${birthMeta.color}B3`,
            }}
          />
          <motion.span
            initial={shouldReduceMotion ? undefined : { scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.85, delay: shouldReduceMotion ? 0 : 0.52, ease: [0.22, 1, 0.36, 1] }}
            style={{
              transformOrigin: 'top',
              background: `linear-gradient(to bottom, ${birthMeta.color}, #8B7460, #D8D1C6)`,
            }}
            className="w-[1.5px] h-12 sm:h-14"
          />
        </div>
      </header>

      {/* ===================================================================== */}
      {/* STICKY NAVIGATION & EXPLORATION BAR                                   */}
      {/* ===================================================================== */}
      <nav
        aria-label="Timeline navigation and filters"
        className="sticky top-14 md:top-16 z-30 border-y border-[#DDD5C8] bg-[#F5F1E9]/94 backdrop-blur-md"
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-8 py-2 flex flex-wrap items-center justify-center sm:justify-between gap-2">
          {/* Left: Chronological Jumps */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => openingRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 text-[9.5px] sm:text-xs text-[#4C463E] hover:text-[#232323] hover:bg-[#EAE3D8] rounded-[3px] sm:rounded-[4px] transition-colors cursor-pointer min-w-[26px] min-h-[24px] sm:min-w-[40px] sm:min-h-[38px]"
              title="Jump to Beginning"
              aria-label="Jump to Beginning"
            >
              <ArrowUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">Beginning</span>
            </button>

            {chapterGroups.length > 0 && (
              <select
                aria-label="Jump to life chapter"
                value={activeChapter?.key || ''}
                onChange={(e) => e.target.value && scrollToChapter(e.target.value)}
                className="bg-[#FCFBF8] border border-[#D8D1C6] rounded-[3px] sm:rounded-[4px] px-2 sm:px-2.5 py-1 sm:py-1.5 text-[9.5px] sm:text-xs text-[#3C3731] max-w-[112px] sm:max-w-[200px] min-h-[24px] sm:min-h-[38px] focus:outline-none focus:border-[#617565]"
              >
                {chapterGroups.map((g, idx) => (
                  <option key={g.key} value={g.key}>
                    {String(idx + 1).padStart(2, '0')}. {g.title}
                  </option>
                ))}
              </select>
            )}

            {availableYears.length > 0 && (
              <select
                aria-label="Jump to year"
                defaultValue=""
                onChange={(e) => {
                  const y = Number.parseInt(e.target.value, 10);
                  if (y) scrollToYear(y);
                }}
                className="bg-[#FCFBF8] border border-[#D8D1C6] rounded-[3px] sm:rounded-[4px] px-2 sm:px-2.5 py-1 sm:py-1.5 text-[9.5px] sm:text-xs text-[#3C3731] font-mono tabular-nums min-h-[24px] sm:min-h-[38px] focus:outline-none focus:border-[#617565]"
              >
                <option value="">Year…</option>
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Mobile/Tablet compact position cue inside toolbar (does not obscure content) */}
          {!loading && activeChapter && (
            <div className="xl:hidden hidden sm:flex items-center gap-2 text-xs text-[#685545] px-2">
              <span className="font-mono tabular-nums font-medium text-[#232323]">
                {activeYearDisplay || '—'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[140px]">{activeChapter.title}</span>
            </div>
          )}

          {/* Right: Milestone Stepping + Chapters + Filter */}
          <div className="flex items-center gap-1.5">
            {orderedMilestones.length > 1 && (
              <div className="flex items-center border border-[#D8D1C6] rounded-[4px] bg-[#FCFBF8]">
                <button
                  type="button"
                  onClick={() => stepMilestone(-1)}
                  aria-label="Previous milestone"
                  className="p-2 text-[#5C554C] hover:text-[#232323] hover:bg-[#EFE8DC] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <span className="w-px h-4 bg-[#DDD5C8]" />
                <button
                  type="button"
                  onClick={() => stepMilestone(1)}
                  aria-label="Next milestone"
                  className="p-2 text-[#5C554C] hover:text-[#232323] hover:bg-[#EFE8DC] cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {chapterGroups.length > 1 && (
              <button
                type="button"
                onClick={handleToggleAllChapters}
                className="hidden md:inline-flex items-center px-3 py-1.5 text-xs border border-[#D8D1C6] rounded-[4px] bg-[#FCFBF8] text-[#5C554C] hover:bg-[#EFE8DC] min-h-[24px] sm:min-h-[38px] cursor-pointer"
              >
                {chapterGroups.every((g) => collapsedChapters[g.key]) ? 'Expand all' : 'Collapse all'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border rounded-[4px] transition-colors min-h-[24px] sm:min-h-[38px] cursor-pointer ${
                showFilters || activeFiltersCount > 0
                  ? 'border-[#617565] bg-[#EEF2EF] text-[#3F5343]'
                  : 'border-[#D8D1C6] bg-[#FCFBF8] text-[#5C554C] hover:bg-[#EFE8DC]'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter</span>
              {activeFiltersCount > 0 && (
                <span className="font-mono tabular-nums text-[11px]">({activeFiltersCount})</span>
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => openCreateEvent()}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#445648] text-[#FAF7F2] text-xs rounded-[4px] hover:bg-[#37463A] min-h-[24px] sm:min-h-[38px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add Event</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Exploration Filter Drawer */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-[#E4DDD2] bg-[#FAF7F2]"
            >
              <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8A8276] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search events or places…"
                      className="w-full bg-[#FCFBF8] border border-[#D8D1C6] rounded-[4px] pl-8 pr-3 py-2 text-xs text-[#232323] focus:outline-none focus:border-[#617565]"
                    />
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as LifeEventCategory | 'all')}
                    aria-label="Filter by category"
                    className="bg-[#FCFBF8] border border-[#D8D1C6] rounded-[4px] px-3 py-2 text-xs text-[#232323] focus:outline-none focus:border-[#617565]"
                  >
                    <option value="all">All categories</option>
                    {LIFE_CATEGORY_OPTIONS.map((c) => {
                      const label =
                        c.id !== 'custom'
                          ? appearance.categories[c.id]?.label || c.label
                          : c.label;
                      return (
                        <option key={c.id} value={c.id}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    value={verificationFilter}
                    onChange={(e) =>
                      setVerificationFilter(e.target.value as LifeEventVerification | 'all')
                    }
                    aria-label="Filter by verification status"
                    className="bg-[#FCFBF8] border border-[#D8D1C6] rounded-[4px] px-3 py-2 text-xs text-[#232323] focus:outline-none focus:border-[#617565]"
                  >
                    <option value="all">All verification states</option>
                    {(Object.keys(VERIFICATION_LABELS) as LifeEventVerification[]).map((v) => (
                      <option key={v} value={v}>
                        {VERIFICATION_LABELS[v].label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <select
                        value={visibilityFilter}
                        onChange={(e) =>
                          setVisibilityFilter(e.target.value as 'all' | 'public' | 'non_public')
                        }
                        aria-label="Filter by visibility"
                        className="flex-1 bg-[#FCFBF8] border border-[#D8D1C6] rounded-[4px] px-3 py-2 text-xs text-[#232323] focus:outline-none focus:border-[#617565]"
                      >
                        <option value="all">All visibility</option>
                        <option value="public">Public only</option>
                        <option value="non_public">Private & Admin only</option>
                      </select>
                    )}
                    {activeFiltersCount > 0 && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="px-3 py-2 text-xs border border-[#D8D1C6] rounded-[4px] text-[#685545] hover:bg-[#EFE8DC] cursor-pointer"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                </div>

                {/* Category Color Legend & Quick Filter Swatches */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#ECE6DB]">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    className={`px-2.5 py-1 text-[11px] border rounded-[4px] transition-colors cursor-pointer ${
                      categoryFilter === 'all'
                        ? 'border-[#232323] bg-[#EAE3D8] text-[#232323] font-medium'
                        : 'border-[#DDD5C8] bg-[#FCFBF8] text-[#6B645B] hover:bg-[#EFE8DC]'
                    }`}
                  >
                    All Themes
                  </button>
                  {STANDARD_LIFE_CATEGORIES.map((id) => {
                    const cfg = appearance.categories[id];
                    const active = categoryFilter === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setCategoryFilter(active ? 'all' : id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] border rounded-[4px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FCFBF8] text-[#232323] font-medium shadow-xs'
                            : 'border-[#DDD5C8] bg-[#FCFBF8] text-[#5C554C] hover:bg-[#F3EDE3]'
                        }`}
                        style={
                          active
                            ? { borderColor: cfg.color, boxShadow: `0 0 0 1px ${cfg.color}33` }
                            : undefined
                        }
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: cfg.color }}
                          aria-hidden="true"
                        />
                        <span>{cfg.label}</span>
                      </button>
                    );
                  })}
                  {appearance.customCategories.map((c) => {
                    const active =
                      categoryFilter === 'custom' &&
                      searchTerm.trim().toLowerCase() === c.label.trim().toLowerCase();
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          if (active) {
                            setCategoryFilter('all');
                            setSearchTerm('');
                          } else {
                            setCategoryFilter('custom');
                            setSearchTerm(c.label);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] border rounded-[4px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FCFBF8] text-[#232323] font-medium shadow-xs'
                            : 'border-[#DDD5C8] bg-[#FCFBF8] text-[#5C554C] hover:bg-[#F3EDE3]'
                        }`}
                        style={
                          active
                            ? { borderColor: c.color, boxShadow: `0 0 0 1px ${c.color}33` }
                            : undefined
                        }
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: c.color }}
                          aria-hidden="true"
                        />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* Floating Desktop Current Position Indicator */}
      {!loading && activeChapter && (
        <aside
          aria-label="Current timeline position"
          className="hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-20 flex-col items-end pointer-events-none"
        >
          <div className="bg-[#FAF7F2]/92 backdrop-blur-sm border border-[#DDD5C8] rounded-[6px] px-4 py-3 text-right shadow-sm">
            <p className="font-mono text-xl text-[#232323] tabular-nums leading-none">
              {activeYearDisplay || '—'}
            </p>
            <p className="text-[11px] text-[#6E675E] mt-1.5 max-w-[160px] truncate">
              {activeChapter.title}
            </p>
          </div>
        </aside>
      )}

      {/* Compact Mobile Current Position Strip (non-obscuring) */}
      {!loading && activeChapter && (
        <div className="sm:hidden max-w-6xl mx-auto px-4 pt-4">
          <div className="flex items-center justify-center gap-2 border-b border-[#E3DBD0] pb-2 text-xs text-[#6E675E] text-center">
            <span className="truncate">{activeChapter.title}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#232323] font-medium shrink-0">
              {activeYearDisplay || '—'}
            </span>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* LIVING PATHWAY CONTAINER (always mounted so useScroll ref hydrates)   */}
      {/* ===================================================================== */}
      <div
        ref={timelineContainerRef}
        className="relative max-w-6xl mx-auto px-3 sm:px-8 pt-4 sm:pt-12"
      >
        {loading ? (
          <div className="max-w-3xl mx-auto px-4 py-16 sm:px-6 sm:py-28 text-center">
            <Loader2 className="w-6 h-6 text-[#8B7460] animate-spin mx-auto mb-3 sm:mb-4" />
            <p className="font-serif italic text-base sm:text-lg text-[#6B645B]">
              Opening the biographical chronology…
            </p>
          </div>
        ) : loadError ? (
          <div className="max-w-xl mx-auto px-4 py-12 sm:px-6 sm:py-20 text-center">
            <div className="border border-[#D6B8B1] bg-[#FAF1EE] rounded-[6px] px-4 py-5 sm:px-6 sm:py-8">
              <p className="font-serif text-xl sm:text-2xl text-[#5A2D24]">Unable to load timeline</p>
              <p className="text-sm text-[#7A5148] mt-2">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void refreshData();
                }}
                className="mt-4 px-4 py-2 text-xs border border-[#C6A29A] rounded-[4px] text-[#5A2D24] hover:bg-[#F3E4E0] cursor-pointer min-h-[24px] sm:min-h-[40px]"
              >
                Try again
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Continuous Curved Living Spine (slim left rail on mobile, centered on desktop) */}
            {(datedEvents.length > 0 || chapters.length > 0) && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-20 sm:bottom-44 left-1/2 -translate-x-1/2 sm:left-[33px] sm:translate-x-0 lg:left-1/2 lg:-translate-x-1/2 w-[10px] sm:w-[48px] overflow-hidden"
              >
                <svg
                  className="w-full h-full opacity-55"
                  viewBox="0 0 100 1600"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient id="lifeSpineIlluminated" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={birthMeta.color} />
                      <stop offset="35%" stopColor={appearance.categories.career.color} />
                      <stop offset="72%" stopColor={appearance.categories.achievements.color} />
                      <stop offset="100%" stopColor="#B8C0CC" />
                    </linearGradient>
                  </defs>
                  {/* Upcoming subdued line */}
                  <path
                    d={wavePathD}
                    fill="none"
                    stroke="#D8D1C6"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                  />
                  {/* Scroll-driven illuminated chronology */}
                  <motion.path
                    d={wavePathD}
                    fill="none"
                    stroke="url(#lifeSpineIlluminated)"
                    strokeWidth="2.4"
                    vectorEffect="non-scaling-stroke"
                    style={{ pathLength: shouldReduceMotion ? 1 : smoothProgress }}
                  />
                </svg>

                {/* Gentle drifting light particles (settle calmly near the bottom) */}
                {!shouldReduceMotion && (
                  <>
                    <motion.span
                      className="absolute left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: `${birthMeta.color}CC`,
                        boxShadow: `0 0 10px ${birthMeta.color}B3`,
                      }}
                      animate={{
                        top: ['3%', endOfLifeEvent ? '88%' : '96%'],
                        opacity: [0, 0.75, 0.75, 0],
                      }}
                      transition={{ duration: 22, repeat: Infinity, ease: 'linear' }}
                    />
                    <motion.span
                      className="absolute left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: `${appearance.categories.career.color}99`,
                        boxShadow: `0 0 8px ${appearance.categories.career.color}99`,
                      }}
                      animate={{
                        top: ['5%', endOfLifeEvent ? '86%' : '95%'],
                        opacity: [0, 0.6, 0.6, 0],
                      }}
                      transition={{ duration: 26, delay: 9, repeat: Infinity, ease: 'linear' }}
                    />
                  </>
                )}
              </div>
            )}

            {/* ================================================================= */}
            {/* BIRTH / BEGINNING OF LIFE ENDPOINT                                */}
            {/* ================================================================= */}
            <div
              ref={(el) => {
                if (birthEvent) eventRefs.current[birthEvent.id] = el;
              }}
              data-event-id={birthEvent?.id}
              className="relative z-10 flex flex-col items-center sm:items-start lg:items-center mb-5 sm:mb-20 pl-0 sm:pl-20 lg:pl-0"
            >
              <div className="relative z-10 flex items-center justify-center mb-1 sm:mb-0 lg:mb-4">
                <div className="scale-[0.46] sm:scale-100 sm:absolute sm:left-[33px] sm:translate-x-0 lg:static flex items-center justify-center -my-3 sm:my-0">
                  <LifeMarkerNode
                    category="life_beginning"
                    title={birthEvent?.title || birthMeta.label}
                    color={birthMeta.color}
                    shape={birthMeta.shape}
                    iconKey={birthMeta.icon}
                    importance="major"
                    isTracing={Boolean(birthEvent && activeTraceId === birthEvent.id)}
                    isHovered={Boolean(birthEvent && hoveredTraceId === birthEvent.id)}
                  />
                </div>
              </div>

              {birthEvent ? (
                (() => {
                  const birthBox = getReadableBoxTokens(birthMeta.color);
                  return (
                    <motion.div
                      initial={shouldReduceMotion ? undefined : { opacity: 0, y: -12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.75, delay: 0.15 }}
                      className="w-full max-w-xl min-w-0"
                    >
                      <LuminousBorderFrame
                        accentColor={birthMeta.color}
                        contrastColor={birthBox.traceColor}
                        isHovered={hoveredTraceId === birthEvent.id}
                        isTracing={activeTraceId === birthEvent.id}
                        reducedMotion={shouldReduceMotion}
                        importance="major"
                        borderRadius={7}
                        staggerIndex={1}
                        onMouseEnter={() => setHoveredTraceId(birthEvent.id)}
                        onMouseLeave={() => setHoveredTraceId(null)}
                      >
                        <article
                          onClick={() => {
                            setSelectedEvent(birthEvent);
                            setConfirmDeleteSelected(false);
                          }}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedEvent(birthEvent);
                              setConfirmDeleteSelected(false);
                            }
                          }}
                          className="group relative w-full text-center sm:text-left lg:text-center rounded-[5px] px-3.5 py-3 sm:px-9 sm:py-8 cursor-pointer transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#232323]"
                          style={{ backgroundColor: birthBox.surfaceBg }}
                        >
                          <p
                            className="font-mono text-[8.5px] sm:text-[11px] tracking-[0.08em] sm:tracking-[0.14em] font-medium mb-1 sm:mb-2"
                            style={{ color: birthBox.metaColor }}
                          >
                            {birthMeta.label} · {formatLifeDateLabel(birthEvent)}
                          </p>
                          <h2
                            className="font-serif text-[12.5px] sm:text-4xl transition-opacity group-hover:opacity-90 leading-tight mobile-safe-text"
                            style={{ color: birthBox.titleColor }}
                          >
                            {birthEvent.title}
                          </h2>
                          {birthEvent.description && (
                            <p
                              className="mt-1.5 sm:mt-3.5 text-[10px] sm:text-sm leading-snug sm:leading-relaxed line-clamp-2 mx-auto sm:mx-0 lg:mx-auto"
                              style={{ color: birthBox.bodyColor }}
                            >
                              {birthEvent.description}
                            </p>
                          )}
                          <div
                            className="mt-2.5 sm:mt-4 flex flex-wrap items-center justify-center sm:justify-start lg:justify-center gap-x-2 gap-y-1 text-[11px] sm:text-xs"
                            style={{ color: birthBox.metaColor }}
                          >
                            {birthEvent.location && (
                              <>
                                <span>{birthEvent.location}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{VERIFICATION_LABELS[birthEvent.verificationStatus].label}</span>
                            {isAdmin && birthEvent.visibility !== 'public' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{VISIBILITY_LABELS[birthEvent.visibility]}</span>
                              </>
                            )}
                          </div>
                        </article>
                      </LuminousBorderFrame>
                    </motion.div>
                  );
                })()
              ) : (
                <div className="w-full max-w-lg text-center sm:text-left lg:text-center bg-[#FAF7F2] border border-[#DDD5C8] rounded-[6px] px-3.5 py-3 sm:px-6 sm:py-5">
                  <h2 className="font-serif text-[11px] sm:text-2xl text-[#232323]">Opening Date</h2>
                  <p className="font-serif italic text-[9.5px] sm:text-base text-[#5C554C] mt-1">
                    Birth details have not been added yet.
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        openCreateEvent({ category: 'life_beginning', importance: 'major' })
                      }
                      className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-[#445648] underline underline-offset-4 hover:text-[#232323] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Document beginning of life
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* ================================================================= */}
            {/* EMPTY / NO MATCH STATE                                            */}
            {/* ================================================================= */}
            {datedEvents.length === 0 && undatedEvents.length === 0 && chapterGroups.length === 0 && (
              <div className="relative z-10 max-w-2xl mx-auto text-center bg-[#FCFBF8] border border-[#DDD5C8] rounded-[6px] px-4 py-8 sm:px-8 sm:py-14 my-6 sm:my-10">
                <h3 className="font-serif text-[12px] sm:text-3xl text-[#232323]">
                  {activeFiltersCount > 0
                    ? 'No milestones match your current filter'
                    : 'No milestones added to this timeline yet'}
                </h3>
                <p className="editorial-prose mx-auto text-sm text-[#6B645B] mt-3">
                  {activeFiltersCount > 0
                    ? 'Clear the active search or filters to return to the full documented record.'
                    : 'Confirmed dates, schools, work chapters, relationships, and turning points will appear here in sequence as they are added.'}
                </p>
                {activeFiltersCount > 0 ? (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="mt-6 px-4 py-2 text-xs border border-[#C8BFB0] rounded-[4px] text-[#4C463E] hover:bg-[#EFE8DC] cursor-pointer"
                  >
                    Clear filters
                  </button>
                ) : (
                  isAdmin && (
                    <div className="mt-7 flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => openCreateEvent()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#445648] text-[#FAF7F2] text-xs rounded-[4px] hover:bg-[#37463A] cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Add First Life Event
                      </button>
                      <button
                        type="button"
                        onClick={() => setChapterModalOpen(true)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#C8BFB0] rounded-[4px] text-[#4C463E] text-xs hover:bg-[#EFE8DC] cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Set Up Chapters
                      </button>
                    </div>
                  )
                )}
              </div>
            )}

            {/* ================================================================= */}
            {/* INTERACTIVE CHAPTERS & CHRONOLOGICAL MILESTONES                   */}
            {/* ================================================================= */}
            <div className="relative z-10 space-y-7 sm:space-y-20">
              {chapterGroups.map((group, groupIdx) => {
                const isCollapsed = Boolean(collapsedChapters[group.key]);
                const bgTone = CHAPTER_BG_TONES[groupIdx % CHAPTER_BG_TONES.length];
                const chTraceId = `__chapter__:${group.key}`;
                const isChTracing = activeTraceId === chTraceId;
                const eventCountLabel = `${group.events.length} ${
                  group.events.length === 1 ? 'event' : 'events'
                }`;

                return (
                  <section
                    key={group.key}
                    ref={(el) => {
                      chapterRefs.current[group.key] = el;
                    }}
                    data-chapter-key={group.key}
                    className="relative py-4 sm:py-12 px-0 sm:px-6 rounded-[8px] transition-colors"
                    style={{ backgroundColor: bgTone }}
                  >
                    {/* Chapter Header Card */}
                    {(() => {
                      const chBox = getReadableBoxTokens(group.accentColor);
                      return (
                        <div className="relative pl-0 sm:pl-20 lg:pl-0 mb-3 sm:mb-12">
                          <motion.div
                            initial={shouldReduceMotion ? undefined : { opacity: 0, y: -12 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.25 }}
                            transition={{ duration: 0.5 }}
                            className="max-w-full mx-auto sm:mx-0 lg:max-w-2xl lg:mx-auto min-w-0"
                          >
                            <LuminousBorderFrame
                              accentColor={group.accentColor}
                              contrastColor={chBox.traceColor}
                              isHovered={hoveredTraceId === chTraceId}
                              isTracing={isChTracing}
                              reducedMotion={shouldReduceMotion}
                              importance="important"
                              borderRadius={7}
                              staggerIndex={groupIdx + 2}
                              onMouseEnter={() => setHoveredTraceId(chTraceId)}
                              onMouseLeave={() => setHoveredTraceId(null)}
                            >
                              <div
                                className="relative text-center sm:text-left lg:text-center rounded-[5px] px-3.5 py-3 sm:px-8 sm:py-6"
                                style={{ backgroundColor: chBox.surfaceBg }}
                              >
                              {/* Clean metadata line */}
                              <div
                                className="flex flex-wrap items-center justify-center sm:justify-start lg:justify-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums"
                                style={{ color: chBox.metaColor }}
                              >
                                <span
                                  className="inline-block w-1.5 h-1.5 sm:w-2 sm:h-2 rotate-45"
                                  style={{ backgroundColor: chBox.dotColor }}
                                  aria-hidden="true"
                                />
                                <span>Chapter {String(groupIdx + 1).padStart(2, '0')}</span>
                                {group.yearRange && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span style={{ color: chBox.titleColor }}>{group.yearRange}</span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span>{eventCountLabel}</span>
                                {group.chapter && !group.chapter.isPublic && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Hidden</span>
                                  </>
                                )}
                              </div>

                              <div className="mt-1 sm:mt-2 flex items-center justify-center sm:justify-start lg:justify-center">
                                <button
                                  type="button"
                                  aria-expanded={!isCollapsed}
                                  onClick={() =>
                                    setCollapsedChapters((prev) => ({
                                      ...prev,
                                      [group.key]: !prev[group.key],
                                    }))
                                  }
                                  className="inline-flex items-center justify-center gap-1.5 sm:gap-2 font-serif text-[12.5px] sm:text-3xl leading-snug transition-opacity hover:opacity-85 cursor-pointer text-center sm:text-left lg:text-center min-h-[22px] sm:min-h-[36px] mobile-safe-text"
                                  style={{ color: chBox.titleColor }}
                                >
                                  <span className="mobile-safe-text">{group.title}</span>
                                  {isCollapsed ? (
                                    <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" style={{ color: chBox.metaColor }} />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" style={{ color: chBox.metaColor }} />
                                  )}
                                </button>
                              </div>

                              {group.subtitle && (
                                <p
                                  className="font-serif italic text-[10px] sm:text-base mt-0.5 sm:mt-1"
                                  style={{ color: chBox.bodyColor }}
                                >
                                  {group.subtitle}
                                </p>
                              )}

                              {isCollapsed ? (
                                <p className="text-[9px] sm:text-xs mt-1 sm:mt-2" style={{ color: chBox.metaColor }}>
                                  Collapsed · {eventCountLabel} preserved
                                  {group.yearRange ? ` across ${group.yearRange}` : ''}
                                </p>
                              ) : (
                                group.description && (
                                  <p
                                    className="text-[9.5px] sm:text-sm mt-1 sm:mt-2.5 leading-snug sm:leading-relaxed max-w-xl mx-auto sm:mx-0 lg:mx-auto line-clamp-2 sm:line-clamp-none"
                                    style={{ color: chBox.bodyColor }}
                                  >
                                    {group.description}
                                  </p>
                                )
                              )}

                              {isAdmin && (
                                <div className="mt-4 flex flex-wrap items-center lg:justify-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openCreateEvent({
                                        chapterId: group.chapter?.id || '',
                                      })
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border rounded-[4px] transition-opacity hover:opacity-85 cursor-pointer"
                                    style={{
                                      backgroundColor: chBox.badgeBg,
                                      borderColor: chBox.badgeBorder,
                                      color: chBox.titleColor,
                                    }}
                                  >
                                    <Plus className="w-3 h-3" />
                                    Add event to chapter
                                  </button>
                                </div>
                              )}
                              </div>
                            </LuminousBorderFrame>
                          </motion.div>
                        </div>
                      );
                    })()}

                    {/* Collapsible Chapter Events with smooth height-aware reveal */}
                    <AnimatePresence initial={false}>
                      {!isCollapsed && (
                        <motion.div
                          initial={shouldReduceMotion ? undefined : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={shouldReduceMotion ? undefined : { opacity: 0, height: 0 }}
                          transition={{ duration: 0.35, ease: 'easeInOut' }}
                          className="overflow-hidden space-y-4 sm:space-y-12"
                        >
                          {group.events.length === 0 ? (
                            <p className="text-center font-serif italic text-sm text-[#7D7569] pl-0 sm:pl-20 lg:pl-0 py-3 sm:py-4">
                              No events documented in this chapter yet.
                            </p>
                          ) : (
                            group.events.map((ev, idx) => {
                              const isLeft = idx % 2 === 0;
                              const cat = getCategoryMeta(ev, appearance);
                              const isMajor = ev.importance === 'major';
                              const isMinor = ev.importance === 'minor';
                              const isEvTracing = activeTraceId === ev.id;
                              const isEvHovered = hoveredTraceId === ev.id;
                              const durationLabel = ev.isLifePeriod
                                ? computeLifeDurationLabel(ev)
                                : '';
                              const connectorHeight = isMajor
                                ? 'h-[2px] sm:h-[2.5px]'
                                : isMinor
                                  ? 'h-[1px]'
                                  : 'h-[1.5px]';

                              return (
                                <div key={ev.id} className="relative">
                                  <div
                                    ref={(el) => {
                                      eventRefs.current[ev.id] = el;
                                    }}
                                    data-event-id={ev.id}
                                    className="relative pl-0 sm:pl-20 lg:pl-0 flex flex-col items-center sm:block lg:grid lg:grid-cols-2 lg:gap-16 lg:items-start"
                                  >
                                    {/* Elongated Duration Band beside spine for continuous Life Periods */}
                                    {ev.isLifePeriod && (
                                      <span
                                        aria-hidden="true"
                                        className="pointer-events-none hidden sm:block absolute sm:left-[28px] lg:left-[calc(50%-18px)] top-3 sm:top-5 bottom-1 w-[2px] sm:w-[3px] rounded-full opacity-60"
                                        style={{ backgroundColor: cat.color }}
                                      />
                                    )}

                                    {/* Vertical Incoming + Exiting Spine Tracer (Steps 1 & 7) */}
                                    {isEvTracing && !shouldReduceMotion && (
                                      <>
                                        <motion.span
                                          aria-hidden="true"
                                          initial={{ top: '-28px', height: '0px', opacity: 0.9 }}
                                          animate={{ top: '24px', height: '32px', opacity: [0, 1, 0.25] }}
                                          transition={{ duration: 0.38, ease: 'easeInOut' }}
                                          className="pointer-events-none absolute left-1/2 -translate-x-1/2 sm:left-[32px] sm:translate-x-0 lg:left-1/2 lg:-translate-x-1/2 w-[2px] sm:w-[2.5px] z-10 rounded-full"
                                          style={{
                                            background: `linear-gradient(to bottom, transparent, ${cat.color})`,
                                            boxShadow: `0 0 8px ${cat.color}`,
                                          }}
                                        />
                                        <motion.span
                                          aria-hidden="true"
                                          initial={{ top: '40px', height: '0px', opacity: 0 }}
                                          animate={{ top: '76px', height: '34px', opacity: [0, 0.9, 0] }}
                                          transition={{ duration: 0.35, delay: 1.72, ease: 'easeIn' }}
                                          className="pointer-events-none absolute left-1/2 -translate-x-1/2 sm:left-[32px] sm:translate-x-0 lg:left-1/2 lg:-translate-x-1/2 w-[2px] sm:w-[2.5px] z-10 rounded-full"
                                          style={{
                                            background: `linear-gradient(to bottom, ${cat.color}, transparent)`,
                                            boxShadow: `0 0 8px ${cat.color}`,
                                          }}
                                        />
                                      </>
                                    )}

                                    {/* Tablet Horizontal 2D Branch Arm (hidden on centered mobile, shown on sm..md) */}
                                    <div
                                      aria-hidden="true"
                                      className={`pointer-events-none hidden sm:block lg:hidden absolute sm:left-[34px] sm:top-[34px] sm:w-11 ${connectorHeight} z-0 overflow-hidden transition-colors duration-300`}
                                      style={{
                                        backgroundColor:
                                          isEvHovered || isEvTracing
                                            ? `${cat.color}CC`
                                            : `${cat.color}55`,
                                      }}
                                    >
                                      {isEvTracing && !shouldReduceMotion && (
                                        <motion.span
                                          className="block h-full w-full"
                                          style={{
                                            backgroundColor: cat.color,
                                            boxShadow: `0 0 6px ${cat.color}`,
                                          }}
                                          initial={{ scaleX: 0, transformOrigin: 'left' }}
                                          animate={{ scaleX: [0, 1, 1, 0] }}
                                          transition={{
                                            duration: 1.65,
                                            delay: 0.22,
                                            times: [0, 0.2, 0.82, 1],
                                          }}
                                        />
                                      )}
                                    </div>

                                    {/* Desktop Horizontal 2D Branch Arm (center spine <-> left or right card) */}
                                    <div
                                      aria-hidden="true"
                                      className={`pointer-events-none hidden lg:block absolute top-[34px] ${connectorHeight} w-9 z-0 overflow-hidden transition-colors duration-300 ${
                                        isLeft ? 'right-1/2' : 'left-1/2'
                                      }`}
                                      style={{
                                        backgroundColor:
                                          isEvHovered || isEvTracing
                                            ? `${cat.color}CC`
                                            : `${cat.color}55`,
                                      }}
                                    >
                                      {isEvTracing && !shouldReduceMotion && (
                                        <motion.span
                                          className="block h-full w-full"
                                          style={{
                                            backgroundColor: cat.color,
                                            boxShadow: `0 0 8px ${cat.color}`,
                                          }}
                                          initial={{
                                            scaleX: 0,
                                            transformOrigin: isLeft ? 'right' : 'left',
                                          }}
                                          animate={{ scaleX: [0, 1, 1, 0] }}
                                          transition={{
                                            duration: 1.65,
                                            delay: 0.22,
                                            times: [0, 0.2, 0.82, 1],
                                          }}
                                        />
                                      )}
                                    </div>

                                    {/* Geometric Category Marker on Spine */}
                                    <div
                                      aria-hidden="true"
                                      className="relative sm:absolute -my-3 mb-0.5 sm:my-0 scale-[0.46] sm:scale-100 sm:left-[18px] sm:translate-x-0 lg:left-1/2 lg:-translate-x-1/2 sm:top-[19px] z-20 flex items-center justify-center"
                                    >
                                      <LifeMarkerNode
                                        category={ev.category}
                                        title={ev.title}
                                        color={cat.color}
                                        shape={cat.shape}
                                        iconKey={cat.icon}
                                        importance={ev.importance}
                                        isTracing={isEvTracing}
                                        isHovered={isEvHovered}
                                      />
                                    </div>

                                    {/* Alternating Desktop Event Card / Centered Single-Column Mobile Card */}
                                    {(() => {
                                      const box = getReadableBoxTokens(cat.color);
                                      return (
                                        <div
                                          className={`min-w-0 w-full max-w-[94%] mx-auto sm:max-w-none sm:mx-0 ${
                                            isLeft
                                              ? 'lg:col-start-1 lg:pr-2'
                                              : 'lg:col-start-2 lg:pl-2'
                                          }`}
                                        >
                                          <motion.div
                                            initial={
                                              shouldReduceMotion ? undefined : { opacity: 0, y: -14 }
                                            }
                                            whileInView={{ opacity: 1, y: 0 }}
                                            viewport={{ once: true, amount: 0.16 }}
                                            transition={{
                                              duration: 0.48,
                                              delay: shouldReduceMotion ? 0 : Math.min(idx * 0.04, 0.18),
                                              ease: [0.22, 1, 0.36, 1],
                                            }}
                                          >
                                            <LuminousBorderFrame
                                              accentColor={cat.color}
                                              contrastColor={box.traceColor}
                                              isHovered={isEvHovered}
                                              isTracing={isEvTracing}
                                              reducedMotion={shouldReduceMotion}
                                              importance={ev.importance}
                                              borderRadius={7}
                                              staggerIndex={groupIdx * 7 + idx + 3}
                                              onMouseEnter={() => setHoveredTraceId(ev.id)}
                                              onMouseLeave={() => setHoveredTraceId(null)}
                                            >
                                              <article
                                                onClick={() => {
                                                  setSelectedEvent(ev);
                                                  setConfirmDeleteSelected(false);
                                                }}
                                                tabIndex={0}
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    setSelectedEvent(ev);
                                                    setConfirmDeleteSelected(false);
                                                  }
                                                }}
                                                className={`group relative rounded-[5px] text-center sm:text-left cursor-pointer transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#232323] ${
                                                  isMajor
                                                    ? 'px-3.5 py-2.5 sm:px-8 sm:py-7'
                                                    : isMinor
                                                      ? 'px-3 py-2 sm:px-5 sm:py-4'
                                                      : 'px-3.5 py-2.5 sm:px-6 sm:py-6'
                                                }`}
                                                style={{
                                                  backgroundColor: box.surfaceBg,
                                                }}
                                              >
                                              {/* Line 1: Clean unboxed date + category label */}
                                              <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center sm:justify-between gap-x-2 gap-y-0.5 mb-1 sm:mb-2">
                                                <span
                                                  className={`font-mono tabular-nums tracking-[0.03em] sm:tracking-[0.04em] sm:border-l-2 sm:pl-2 text-[11px] ${
                                                    isMajor ? 'sm:text-xs font-medium' : ''
                                                  }`}
                                                  style={{
                                                    borderColor: box.accentRuleColor,
                                                    color: box.metaColor,
                                                  }}
                                                >
                                                  {formatLifeDateLabel(ev)}
                                                  {durationLabel ? ` · ${durationLabel}` : ''}
                                                </span>
                                                <span
                                                  className="inline-flex items-center justify-center gap-1 sm:gap-1.5 text-[8.5px] sm:text-[11px] font-medium"
                                                  style={{ color: box.metaColor }}
                                                >
                                                  <LifeEventIcon
                                                    category={ev.category}
                                                    title={ev.title}
                                                    iconKey={cat.icon}
                                                    className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0"
                                                  />
                                                  <span>{cat.label}</span>
                                                </span>
                                              </div>

                                              {/* Event Title — compact mobile scale, editorial desktop scale */}
                                              <h3
                                                className={`font-serif transition-opacity group-hover:opacity-90 leading-[1.18] sm:leading-snug mobile-safe-text text-center sm:text-left ${
                                                  isMajor
                                                    ? 'text-[11.5px] sm:text-[1.75rem]'
                                                    : isMinor
                                                      ? 'text-[10.25px] sm:text-xl'
                                                      : 'text-[11px] sm:text-[1.45rem]'
                                                }`}
                                                style={{ color: box.titleColor }}
                                              >
                                                {ev.title}
                                              </h3>

                                              {/* 2-line narrative preview */}
                                              {ev.description && (
                                                <p
                                                  className={`mt-1 sm:mt-2 leading-[1.28] sm:leading-relaxed line-clamp-2 mx-auto sm:mx-0 ${
                                                    isMinor ? 'text-[9px] sm:text-xs' : 'text-[9.5px] sm:text-sm'
                                                  }`}
                                                  style={{ color: box.bodyColor }}
                                                >
                                                  {ev.description}
                                                </p>
                                              )}

                                              {/* Quiet Metadata Footer + Open Indication */}
                                              <div
                                                className="mt-1.5 pt-1 sm:mt-3.5 sm:pt-2.5 border-t flex flex-col sm:flex-row flex-wrap items-center justify-center sm:justify-between gap-x-2 gap-y-0.5 text-[8.5px] sm:text-[11px]"
                                                style={{
                                                  borderColor: box.dividerColor,
                                                  color: box.metaColor,
                                                }}
                                              >
                                                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-1.5 sm:gap-x-2 gap-y-0.5 min-w-0">
                                                  {ev.importance !== 'important' && (
                                                    <>
                                                      <span className="font-medium" style={{ color: box.titleColor }}>
                                                        {ev.importance === 'major'
                                                          ? 'Major milestone'
                                                          : 'Minor event'}
                                                      </span>
                                                      <span aria-hidden="true">·</span>
                                                    </>
                                                  )}
                                                  {ev.location && (
                                                    <>
                                                      <span className="truncate max-w-[140px] sm:max-w-none">{ev.location}</span>
                                                      <span aria-hidden="true">·</span>
                                                    </>
                                                  )}
                                                  <span className="inline-flex items-center gap-1 sm:gap-1.5">
                                                    <span
                                                      className="w-1.5 h-1.5 rounded-full"
                                                      style={{ backgroundColor: box.dotColor }}
                                                      aria-hidden="true"
                                                    />
                                                    {VERIFICATION_LABELS[ev.verificationStatus].label}
                                                  </span>
                                                  {isAdmin && ev.visibility !== 'public' && (
                                                    <>
                                                      <span aria-hidden="true">·</span>
                                                      <span>{VISIBILITY_LABELS[ev.visibility]}</span>
                                                    </>
                                                  )}
                                                </div>

                                                <span
                                                  className="text-[11px] font-medium opacity-80 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity whitespace-nowrap"
                                                  style={{ color: box.titleColor }}
                                                >
                                                  Details →
                                                </span>
                                              </div>

                                              {/* Contextual Admin Edit Trigger */}
                                              {isAdmin && (
                                                <button
                                                  type="button"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    openEditEvent(ev);
                                                  }}
                                                  aria-label={`Edit ${ev.title}`}
                                                  className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 border rounded-[4px] transition-opacity cursor-pointer"
                                                  style={{
                                                    backgroundColor: box.badgeBg,
                                                    borderColor: box.badgeBorder,
                                                    color: box.titleColor,
                                                  }}
                                                >
                                                  <Pencil className="w-3 h-3" />
                                                </button>
                                              )}
                                              </article>
                                            </LuminousBorderFrame>
                                          </motion.div>
                                        </div>
                                      );
                                    })()}
                                  </div>

                                  {/* Admin-only Contextual Insert */}
                                  {isAdmin && (
                                    <div className="relative flex items-center lg:justify-center pl-9 sm:pl-20 lg:pl-0 pt-2 sm:pt-3">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openCreateEvent({
                                            chapterId: group.chapter?.id || '',
                                            dateStart: ev.dateStart,
                                            datePrecision:
                                              ev.datePrecision === 'unknown'
                                                ? 'exact'
                                                : ev.datePrecision,
                                            displayOrder: (ev.displayOrder || 0) + 1,
                                          })
                                        }
                                        title="Insert event around this period"
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-[#7D7569] opacity-50 hover:opacity-100 hover:text-[#445648] hover:bg-[#FAF7F2] border border-transparent hover:border-[#C8D3CB] rounded-[4px] transition-all cursor-pointer"
                                      >
                                        <Plus className="w-3 h-3" />
                                        Insert milestone
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                );
              })}
            </div>

            {/* ================================================================= */}
            {/* THE FINAL CHAPTER — END OF LIFE ENDPOINT (ONLY WHEN DOCUMENTED)   */}
            {/* ================================================================= */}
            {endOfLifeEvent && (
              <section
                ref={(el) => {
                  eventRefs.current[endOfLifeEvent.id] = el;
                }}
                data-event-id={endOfLifeEvent.id}
                aria-labelledby="final-chapter-heading"
                className="relative z-10 flex flex-col items-center sm:items-start lg:items-center mt-7 sm:mt-28 pl-0 sm:pl-20 lg:pl-0"
              >
                <div className="relative z-10 flex items-center justify-center mb-1 sm:mb-0 lg:mb-5">
                  <div className="scale-[0.46] sm:scale-100 -my-3 sm:my-0 sm:absolute sm:left-[33px] sm:translate-x-0 lg:static flex items-center justify-center">
                    <LifeMarkerNode
                      category="end_of_life"
                      title={endOfLifeEvent.title}
                      color={endMeta.color}
                      shape={endMeta.shape}
                      iconKey={endMeta.icon}
                      importance="major"
                      isTracing={activeTraceId === endOfLifeEvent.id}
                      isHovered={hoveredTraceId === endOfLifeEvent.id}
                    />
                  </div>
                </div>

                {(() => {
                  const endBox = getReadableBoxTokens(endMeta.color);
                  return (
                    <motion.div
                      initial={shouldReduceMotion ? undefined : { opacity: 0, y: -12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.8 }}
                      className="w-full max-w-xl min-w-0"
                    >
                      <LuminousBorderFrame
                        accentColor={endMeta.color}
                        contrastColor={endBox.traceColor}
                        isHovered={hoveredTraceId === endOfLifeEvent.id}
                        isTracing={activeTraceId === endOfLifeEvent.id}
                        reducedMotion={shouldReduceMotion}
                        importance="major"
                        borderRadius={7}
                        staggerIndex={99}
                        onMouseEnter={() => setHoveredTraceId(endOfLifeEvent.id)}
                        onMouseLeave={() => setHoveredTraceId(null)}
                      >
                        <article
                          onClick={() => {
                            setSelectedEvent(endOfLifeEvent);
                            setConfirmDeleteSelected(false);
                          }}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedEvent(endOfLifeEvent);
                              setConfirmDeleteSelected(false);
                            }
                          }}
                          className="w-full text-center sm:text-left lg:text-center rounded-[5px] px-3.5 py-3.5 sm:px-10 sm:py-10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#232323]"
                          style={{ backgroundColor: endBox.surfaceBg }}
                        >
                          <p
                            id="final-chapter-heading"
                            className="font-mono text-[11px] tracking-[0.16em] sm:tracking-[0.2em] font-medium mb-1 sm:mb-2"
                            style={{ color: endBox.metaColor }}
                          >
                            THE FINAL CHAPTER
                          </p>
                          <h2
                            className="font-serif text-[12.5px] sm:text-4xl leading-tight mobile-safe-text"
                            style={{ color: endBox.titleColor }}
                          >
                            {endOfLifeEvent.title}
                          </h2>
                          <p
                            className="mt-1 sm:mt-2.5 font-mono text-[9.5px] sm:text-sm tabular-nums tracking-[0.04em]"
                            style={{ color: endBox.metaColor }}
                          >
                            {formatLifeDateLabel(endOfLifeEvent)}
                          </p>
                          {endOfLifeEvent.description && (
                            <p
                              className="mt-1.5 sm:mt-4 text-[10px] sm:text-sm leading-snug sm:leading-relaxed line-clamp-3 sm:line-clamp-none mx-auto sm:mx-0 lg:mx-auto"
                              style={{ color: endBox.bodyColor }}
                            >
                              {endOfLifeEvent.description}
                            </p>
                          )}
                          <div
                            className="mt-3 sm:mt-5 flex flex-wrap items-center justify-center sm:justify-start lg:justify-center gap-x-2 gap-y-1 text-[11px] sm:text-xs"
                            style={{ color: endBox.metaColor }}
                          >
                            {endOfLifeEvent.location && (
                              <>
                                <span>{endOfLifeEvent.location}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{VERIFICATION_LABELS[endOfLifeEvent.verificationStatus].label}</span>
                            {isAdmin && endOfLifeEvent.visibility !== 'public' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{VISIBILITY_LABELS[endOfLifeEvent.visibility]}</span>
                              </>
                            )}
                          </div>
                        </article>
                      </LuminousBorderFrame>
                    </motion.div>
                  );
                })()}

              </section>
            )}

            {/* ================================================================= */}
            {/* THE LAST POINT — QUIET ENDPOINT INTO THE INFINITE UNKNOWN         */}
            {/* ================================================================= */}
            {(datedEvents.length > 0 || chapters.length > 0 || Boolean(endOfLifeEvent)) && (
              <section
                aria-labelledby="the-last-point-heading"
                className="relative z-10 flex flex-col items-center sm:items-start lg:items-center mt-6 sm:mt-20 pl-0 sm:pl-20 lg:pl-0 pb-3 text-center sm:text-left lg:text-center"
              >
                {/* Quieting vertical stem reaching the luminous star portal */}
                <div
                  aria-hidden="true"
                  className="static sm:absolute sm:left-[57px] sm:translate-x-0 lg:static w-px h-7 sm:h-16 sm:-top-14 lg:top-auto mx-auto sm:mx-0"
                  style={{
                    background: `linear-gradient(to bottom, ${
                      endOfLifeEvent ? `${endMeta.color}88` : '#C9C2B6'
                    }, #3D5278)`,
                  }}
                />

                <div className="relative flex items-center justify-center">
                  <div className="sm:absolute sm:left-[1px] sm:translate-x-0 lg:static flex items-center justify-center">
                    <button
                      ref={lastPointButtonRef}
                      type="button"
                      onClick={handleOpenInfiniteUnknown}
                      aria-label="Beyond this point — Explore the unknown"
                      className="group relative flex items-center justify-center w-[84px] h-[84px] sm:w-[112px] sm:h-[112px] rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4A5568]"
                    >
                      {/* Deep midnight-sky celestial pocket so bright white-gold light shines visibly out against warm ivory */}
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full transition-transform duration-700 group-hover:scale-110"
                        style={{
                          background:
                            'radial-gradient(circle, rgba(13, 22, 46, 0.72) 0%, rgba(28, 46, 86, 0.44) 36%, rgba(78, 106, 156, 0.16) 60%, rgba(120, 145, 190, 0) 76%)',
                        }}
                      />

                      {/* Rotating outward celestial light beams emerging from the portal */}
                      <span
                        aria-hidden="true"
                        className={`absolute inset-0 rounded-full transition-opacity duration-500 ${
                          shouldReduceMotion ? '' : 'lastpoint-beam-spin'
                        }`}
                        style={{
                          background:
                            'conic-gradient(from 0deg, rgba(255,255,255,0) 0deg, rgba(255,232,168,0.52) 9deg, rgba(255,255,255,0) 22deg, rgba(178,214,255,0.46) 90deg, rgba(255,255,255,0) 106deg, rgba(255,232,168,0.5) 180deg, rgba(255,255,255,0) 196deg, rgba(178,214,255,0.46) 270deg, rgba(255,255,255,0) 286deg)',
                          WebkitMaskImage:
                            'radial-gradient(circle, rgba(0,0,0,1) 20%, rgba(0,0,0,0.75) 54%, rgba(0,0,0,0) 76%)',
                          maskImage:
                            'radial-gradient(circle, rgba(0,0,0,1) 20%, rgba(0,0,0,0.75) 54%, rgba(0,0,0,0) 76%)',
                        }}
                      />

                      {/* Staggered expanding celestial light wave rings */}
                      {!shouldReduceMotion && (
                        <>
                          <span
                            aria-hidden="true"
                            className="lastpoint-ripple-ring absolute w-[46px] h-[46px] sm:w-[58px] sm:h-[58px] rounded-full border border-[#5D7BB0]/65"
                          />
                          <span
                            aria-hidden="true"
                            className="lastpoint-ripple-ring-delayed absolute w-[46px] h-[46px] sm:w-[58px] sm:h-[58px] rounded-full border border-[#D4AF6A]/60"
                          />
                        </>
                      )}

                      {/* Crisp delicate astronomical guide ring */}
                      <span
                        aria-hidden="true"
                        className="absolute w-[42px] h-[42px] sm:w-[54px] sm:h-[54px] rounded-full border border-[#B8CEEE]/65 group-hover:scale-125 group-hover:border-[#FFF2CE]/90 transition-all duration-500"
                      />

                      {/* Luminous 8-point astronomical star & visible radiant light spikes */}
                      <svg
                        viewBox="0 0 120 120"
                        aria-hidden="true"
                        className={`relative w-[76px] h-[76px] sm:w-[100px] sm:h-[100px] transition-transform duration-500 group-hover:scale-115 ${
                          shouldReduceMotion ? '' : 'lastpoint-rays-pulse'
                        }`}
                        style={{
                          filter:
                            'drop-shadow(0 0 10px rgba(255, 245, 214, 0.95)) drop-shadow(0 0 18px rgba(48, 76, 132, 0.55))',
                        }}
                      >
                        <defs>
                          <radialGradient id="lastPointStarCorona" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
                            <stop offset="22%" stopColor="#FFF7DF" stopOpacity="0.96" />
                            <stop offset="48%" stopColor="#9EC3FF" stopOpacity="0.68" />
                            <stop offset="76%" stopColor="#2A406E" stopOpacity="0.24" />
                            <stop offset="100%" stopColor="#162344" stopOpacity="0" />
                          </radialGradient>
                          <linearGradient id="lastPointRayMainV" x1="50%" y1="0%" x2="50%" y2="100%">
                            <stop offset="0%" stopColor="#A6C8FF" stopOpacity="0" />
                            <stop offset="24%" stopColor="#E6F1FF" stopOpacity="0.92" />
                            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
                            <stop offset="76%" stopColor="#E6F1FF" stopOpacity="0.92" />
                            <stop offset="100%" stopColor="#A6C8FF" stopOpacity="0" />
                          </linearGradient>
                          <linearGradient id="lastPointRayMainH" x1="0%" y1="50%" x2="100%" y2="50%">
                            <stop offset="0%" stopColor="#A6C8FF" stopOpacity="0" />
                            <stop offset="24%" stopColor="#E6F1FF" stopOpacity="0.92" />
                            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
                            <stop offset="76%" stopColor="#E6F1FF" stopOpacity="0.92" />
                            <stop offset="100%" stopColor="#A6C8FF" stopOpacity="0" />
                          </linearGradient>
                        </defs>

                        {/* Inner celestial corona glow */}
                        <circle cx="60" cy="60" r="32" fill="url(#lastPointStarCorona)" />

                        {/* Diagonal secondary golden-white starlight flares */}
                        <polygon
                          points="60,24 63,57 96,60 63,63 60,96 57,63 24,60 57,57"
                          transform="rotate(45 60 60)"
                          fill="#FBE8B8"
                          opacity="0.88"
                        />

                        {/* Long primary vertical & horizontal luminous rays emerging outward */}
                        <polygon
                          points="60,2 63.6,55.8 118,60 63.6,64.2 60,118 56.4,64.2 2,60 56.4,55.8"
                          fill="url(#lastPointRayMainV)"
                          opacity="0.98"
                        />
                        <polygon
                          points="2,60 55.8,56.4 60,2 64.2,56.4 118,60 64.2,63.6 60,118 55.8,63.6"
                          fill="url(#lastPointRayMainH)"
                          opacity="0.95"
                        />

                        {/* Radiant jewel-like core */}
                        <circle cx="60" cy="60" r="8.2" fill="#FFFFFF" stroke="#8EB2E8" strokeWidth="1.1" />
                        <circle cx="60" cy="60" r="4.5" fill="#FFFFFF" />

                        {/* Subtle orbiting micro-star pinpoints leading into constellation sky */}
                        <circle cx="24" cy="29" r="1.7" fill="#DCEBFF" opacity="0.92" />
                        <circle cx="95" cy="34" r="1.45" fill="#FBE8B8" opacity="0.9" />
                        <circle cx="88" cy="91" r="1.6" fill="#DCEBFF" opacity="0.88" />
                        <circle cx="31" cy="87" r="1.3" fill="#FBE8B8" opacity="0.82" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Clean ivory mask over any trailing spine line beneath the star so text remains crisp */}
                <div className="relative z-10 w-full flex flex-col items-center sm:items-start lg:items-center bg-[#F5F1E9] pt-2.5 sm:pt-3.5 pb-1">
                  <div className="text-center sm:text-left lg:text-center">
                    <button
                      type="button"
                      onClick={handleOpenInfiniteUnknown}
                      className="group inline-flex flex-col items-center sm:items-start lg:items-center text-center sm:text-left lg:text-center cursor-pointer focus:outline-none"
                    >
                      <span
                        id="the-last-point-heading"
                        className="font-serif text-lg sm:text-xl text-[#2F3B4E] group-hover:text-[#182235] transition-colors"
                      >
                        Beyond this point
                      </span>
                      <span className="font-serif italic text-xs sm:text-sm text-[#58657A] group-hover:text-[#2F3B4E] transition-colors mt-0.5">
                        Step into the dedicated night sky.
                      </span>
                    </button>
                  </div>

                  <div className="mt-7 sm:mt-9 text-center sm:text-left lg:text-center space-y-2 opacity-90">
                    <p className="font-serif italic text-sm text-[#7D7569] max-w-md mx-auto sm:mx-0 lg:mx-auto">
                      The dated record stops here, while the memories and voices kept by others remain open.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('wall')}
                      className="inline-flex items-center justify-center gap-1.5 text-xs text-[#445648] underline underline-offset-4 hover:text-[#232323] cursor-pointer"
                    >
                      <span>Open the Memory Archive</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SEPARATE COLLECTION — EVENTS AWAITING A DATE                          */}
      {/* ===================================================================== */}
      {!loading && !loadError && (undatedEvents.length > 0 || isAdmin) && (
        <section className="max-w-5xl mx-auto px-3.5 sm:px-10 mt-12 sm:mt-32 pt-10 sm:pt-16 border-t border-[#D8D1C6]">
          <div className="flex flex-col sm:flex-row items-center sm:items-end justify-center sm:justify-between gap-3 sm:gap-4 mb-6 sm:mb-10 text-center sm:text-left">
            <div className="flex flex-col items-center sm:items-start">
              <div className="inline-flex items-center justify-center gap-2 font-mono text-[11px] tracking-[0.16em] sm:tracking-[0.2em] text-[#8B7460] mb-1.5 sm:mb-2">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Undated Entries</span>
              </div>
              <h2 className="font-serif text-[9.5px] sm:text-4xl text-[#232323] leading-tight">
                EVENTS AWAITING A DATE
              </h2>
              <p className="editorial-prose text-[10px] sm:text-sm text-[#666058] mt-1.5 sm:mt-2.5 leading-snug sm:leading-relaxed mx-auto sm:mx-0">
                Confirmed memories and life events whose exact year or day is still being verified stay here until a reliable date can be attached.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => openCreateEvent({ datePrecision: 'unknown' })}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs border border-[#C8BFB0] rounded-[4px] bg-[#FAF7F2] text-[#4C463E] hover:bg-[#EFE8DC] shrink-0 cursor-pointer min-h-[24px] sm:min-h-[40px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Undated Event
              </button>
            )}
          </div>

          {undatedEvents.length === 0 ? (
            <p className="font-serif italic text-sm text-[#7D7569] border border-dashed border-[#D8D1C6] rounded-[6px] p-6 bg-[#FAF7F2]/70 text-center">
              There are currently no undated events awaiting placement.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {undatedEvents.map((ev, uIdx) => {
                const cat = getCategoryMeta(ev, appearance);
                const box = getReadableBoxTokens(cat.color);
                return (
                  <motion.div
                    key={ev.id}
                    initial={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      duration: 0.45,
                      delay: shouldReduceMotion ? 0 : Math.min(uIdx * 0.05, 0.2),
                    }}
                  >
                    <LuminousBorderFrame
                      accentColor={cat.color}
                      contrastColor={box.traceColor}
                      isHovered={hoveredTraceId === ev.id}
                      reducedMotion={shouldReduceMotion}
                      importance={ev.importance}
                      borderRadius={7}
                      staggerIndex={uIdx + 50}
                      onMouseEnter={() => setHoveredTraceId(ev.id)}
                      onMouseLeave={() => setHoveredTraceId(null)}
                      className="h-full"
                    >
                      <article
                        onClick={() => {
                          setSelectedEvent(ev);
                          setConfirmDeleteSelected(false);
                        }}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedEvent(ev);
                            setConfirmDeleteSelected(false);
                          }
                        }}
                        className="group rounded-[5px] px-3.5 py-3 sm:px-6 sm:py-5 h-full text-center sm:text-left transition-opacity cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#232323]"
                        style={{ backgroundColor: box.surfaceBg }}
                      >
                      <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 sm:gap-2 text-[11px] mb-1.5 sm:mb-2">
                        <span
                          className="font-mono sm:border-l-2 sm:pl-2"
                          style={{ borderColor: box.accentRuleColor, color: box.metaColor }}
                        >
                          Date unknown
                        </span>
                        <span
                          className="inline-flex items-center justify-center gap-1 font-medium"
                          style={{ color: box.metaColor }}
                        >
                          <LifeEventIcon
                            category={ev.category}
                            title={ev.title}
                            iconKey={cat.icon}
                            className="w-3 h-3"
                          />
                          {cat.label}
                        </span>
                      </div>
                      <h3
                        className="font-serif text-[11.5px] sm:text-2xl leading-snug group-hover:opacity-90 transition-opacity mobile-safe-text"
                        style={{ color: box.titleColor }}
                      >
                        {ev.title}
                      </h3>
                      {ev.description && (
                        <p
                          className="mt-1 sm:mt-2 text-[10px] sm:text-sm leading-snug sm:leading-relaxed line-clamp-2 mx-auto sm:mx-0"
                          style={{ color: box.bodyColor }}
                        >
                          {ev.description}
                        </p>
                      )}
                      <div
                        className="mt-2.5 sm:mt-4 pt-2 sm:pt-2.5 border-t flex flex-wrap items-center justify-center sm:justify-between gap-2 text-[11px]"
                        style={{ borderColor: box.dividerColor, color: box.metaColor }}
                      >
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1">
                          <span>{VERIFICATION_LABELS[ev.verificationStatus].label}</span>
                          {isAdmin && ev.visibility !== 'public' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{VISIBILITY_LABELS[ev.visibility]}</span>
                            </>
                          )}
                        </div>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditEvent(ev);
                            }}
                            className="text-xs underline underline-offset-4 cursor-pointer"
                            style={{ color: box.titleColor }}
                          >
                            Assign date
                          </button>
                        )}
                      </div>
                      </article>
                    </LuminousBorderFrame>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* TEXT-ONLY DETAILED EVENT DRAWER (with Prev/Next + Escape + Chapter)   */}
      {/* ===================================================================== */}
      <AnimatePresence>
        {selectedEvent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#232323]/40 backdrop-blur-[2px] flex justify-end"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedEvent(null);
            }}
          >
            <motion.aside
              initial={shouldReduceMotion ? undefined : { x: '100%' }}
              animate={{ x: 0 }}
              exit={shouldReduceMotion ? undefined : { x: '100%' }}
              transition={{ type: 'spring', stiffness: 260, damping: 32 }}
              role="dialog"
              aria-modal="true"
              aria-label={selectedEvent.title}
              className="w-full sm:max-w-xl h-dvh bg-[#FAF7F2] border-l border-[#D8D1C6] shadow-2xl overflow-y-auto touch-scroll flex flex-col pb-safe"
            >
              {/* Drawer Header Bar */}
              {(() => {
                const selectedMeta = getCategoryMeta(selectedEvent, appearance);
                return (
                  <div
                    className="sticky top-0 z-10 flex items-center justify-between gap-2 sm:gap-3 px-4 sm:px-8 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 bg-[#F5F1E9]/95 backdrop-blur-sm border-b border-[#E3DBD0]"
                    style={{ borderTop: `3px solid ${selectedMeta.color}` }}
                  >
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-medium min-w-0 truncate"
                      style={{ color: selectedMeta.color }}
                    >
                      <LifeEventIcon
                        category={selectedEvent.category}
                        title={selectedEvent.title}
                        iconKey={selectedMeta.icon}
                        className="w-3.5 h-3.5 shrink-0"
                      />
                      <span className="truncate">{selectedMeta.label}</span>
                    </span>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={selectedDrawerIndex <= 0}
                    onClick={() => navigateDrawer(-1)}
                    aria-label="Previous event"
                    className="min-w-[26px] min-h-[26px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center text-[#5C554C] hover:text-[#232323] hover:bg-[#EAE3D8] rounded-[3px] sm:rounded-[4px] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      selectedDrawerIndex === -1 ||
                      selectedDrawerIndex >= filteredEvents.length - 1
                    }
                    onClick={() => navigateDrawer(1)}
                    aria-label="Next event"
                    className="min-w-[26px] min-h-[26px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center text-[#5C554C] hover:text-[#232323] hover:bg-[#EAE3D8] rounded-[3px] sm:rounded-[4px] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(null)}
                    aria-label="Close event details"
                    className="min-w-[28px] min-h-[28px] sm:min-w-[44px] sm:min-h-[44px] flex items-center justify-center text-[#6B645B] hover:text-[#232323] hover:bg-[#EAE3D8] rounded-[3px] sm:rounded-[4px] transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                  </button>
                </div>
              </div>
                );
              })()}

              {/* Text-Only Narrative & Metadata */}
              <div className="px-4 py-4 sm:px-8 sm:py-8 flex-1 space-y-4 sm:space-y-6">
                <div className="text-center sm:text-left">
                  <p
                    className="font-mono text-[9px] sm:text-xs text-[#685545] tabular-nums tracking-[0.04em] sm:border-l-2 sm:pl-2"
                    style={{ borderColor: getCategoryMeta(selectedEvent, appearance).color }}
                  >
                    {formatLifeDateLabel(selectedEvent)}
                  </p>
                  <h2 className="font-serif text-[10px] sm:text-4xl text-[#232323] leading-tight mt-1 sm:mt-2 mobile-safe-text">
                    {selectedEvent.title}
                  </h2>

                  {/* Structured Key Facts (clean typographic list, no pill boxes) */}
                  <dl className="mt-3.5 sm:mt-5 grid grid-cols-2 gap-x-4 sm:gap-x-6 gap-y-2.5 sm:gap-y-3 py-3 sm:py-4 border-y border-[#E3DBD0] text-xs text-center sm:text-left">
                    <div>
                      <dt className="text-[#8A8276]">Date precision</dt>
                      <dd className="text-[#232323] font-medium mt-0.5">
                        {DATE_PRECISION_LABELS[selectedEvent.datePrecision]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#8A8276]">Verification</dt>
                      <dd className="inline-flex items-center gap-1.5 text-[#232323] font-medium mt-0.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#445648]" />
                        {VERIFICATION_LABELS[selectedEvent.verificationStatus].label}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#8A8276]">Significance</dt>
                      <dd className="text-[#232323] font-medium mt-0.5">
                        {IMPORTANCE_LABELS[selectedEvent.importance]}
                      </dd>
                    </div>
                    {selectedEvent.chapterId && chapterMap.get(selectedEvent.chapterId) && (
                      <div>
                        <dt className="text-[#8A8276]">Related chapter</dt>
                        <dd className="text-[#232323] font-medium mt-0.5">
                          {chapterMap.get(selectedEvent.chapterId)?.title}
                        </dd>
                      </div>
                    )}
                    {selectedEvent.location && (
                      <div>
                        <dt className="text-[#8A8276]">Location</dt>
                        <dd className="inline-flex items-center gap-1 text-[#232323] font-medium mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-[#8B7460]" />
                          {selectedEvent.location}
                        </dd>
                      </div>
                    )}
                    {(selectedEvent.isLifePeriod ||
                      Boolean(computeLifeDurationLabel(selectedEvent))) && (
                      <div>
                        <dt className="text-[#8A8276]">Duration / Status</dt>
                        <dd className="text-[#232323] font-medium mt-0.5">
                          {computeLifeDurationLabel(selectedEvent) ||
                            (selectedEvent.isOpenEnded ? 'Ongoing period' : 'Documented period')}
                        </dd>
                      </div>
                    )}
                    {isAdmin && (
                      <div>
                        <dt className="text-[#8A8276]">Visibility</dt>
                        <dd className="inline-flex items-center gap-1 text-[#232323] font-medium mt-0.5">
                          <EyeOff className="w-3.5 h-3.5 text-[#6B645B]" />
                          {VISIBILITY_LABELS[selectedEvent.visibility]}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                {selectedEvent.description ? (
                  <div className="editorial-prose text-[10px] sm:text-[15px] text-[#3B3630] whitespace-pre-line">
                    {selectedEvent.description}
                  </div>
                ) : (
                  <p className="font-serif italic text-sm text-[#7D7569]">
                    No additional narrative has been documented for this event yet.
                  </p>
                )}

                {/* Historical Context & Source */}
                <div className="pt-5 border-t border-[#E3DBD0] space-y-2">
                  <p className="font-mono text-[11px] tracking-[0.14em] text-[#8B7460]">
                    Source & Evidence
                  </p>
                  <p className="text-xs text-[#232323] font-medium">
                    {SOURCE_TYPE_LABELS[selectedEvent.sourceType] || 'Documented source'}
                  </p>
                  {selectedEvent.sourceDescription && (
                    <p className="text-sm text-[#635C53] leading-relaxed">
                      {selectedEvent.sourceDescription}
                    </p>
                  )}
                </div>

                {/* Optional Text-Only Link to Separate Memory Archive Wall */}
                {selectedEvent.archiveLinkLabel && (
                  <div className="pt-5 border-t border-[#E3DBD0]">
                    <button
                      type="button"
                      onClick={() => handleArchiveLink(selectedEvent)}
                      className="inline-flex items-center gap-2 text-sm text-[#445648] underline underline-offset-4 hover:text-[#232323] cursor-pointer"
                    >
                      <span>{selectedEvent.archiveLinkLabel}</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                    <p className="text-xs text-[#8A8276] mt-1">
                      Opens the separate Memory Archive Wall.
                    </p>
                  </div>
                )}

                {/* Admin-only Internal Note & Audit Timestamp (never fetched for public visitors) */}
                {isAdmin && (
                  <div className="pt-5 border-t border-[#D8D1C6] space-y-3">
                    {selectedAdminNote && (
                      <div className="bg-[#EFECE6] border border-[#D4CCC0] rounded-[4px] p-4">
                        <p className="font-mono text-[11px] text-[#685545] mb-1">
                          Private Administrator Note
                        </p>
                        <p className="text-xs text-[#4C463E] leading-relaxed whitespace-pre-line">
                          {selectedAdminNote}
                        </p>
                      </div>
                    )}
                    {formatUpdatedTimestamp(selectedEvent.updatedAt) && (
                      <p className="text-xs text-[#8A8276]">
                        Last updated {formatUpdatedTimestamp(selectedEvent.updatedAt)}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Drawer Footer: Prev / Next + Admin Edit / Delete */}
              <div className="sticky bottom-0 px-4 sm:px-8 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-4 bg-[#F5F1E9] border-t border-[#E3DBD0] flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedDrawerIndex <= 0}
                    onClick={() => navigateDrawer(-1)}
                    className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 min-h-[26px] sm:min-h-0 text-[9.5px] sm:text-xs border border-[#D8D1C6] rounded-[3px] sm:rounded-[4px] text-[#4C463E] hover:bg-[#EFE8DC] disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      selectedDrawerIndex === -1 ||
                      selectedDrawerIndex >= filteredEvents.length - 1
                    }
                    onClick={() => navigateDrawer(1)}
                    className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 min-h-[26px] sm:min-h-0 text-[9.5px] sm:text-xs border border-[#D8D1C6] rounded-[3px] sm:rounded-[4px] text-[#4C463E] hover:bg-[#EFE8DC] disabled:opacity-35 cursor-pointer"
                  >
                    Next
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-2">
                    {confirmDeleteSelected ? (
                      <div className="inline-flex items-center gap-2">
                        <span className="text-xs text-[#6E362B]">Delete?</span>
                        <button
                          type="button"
                          disabled={deletingSelected}
                          onClick={handleDeleteSelected}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-[#8E3C2F] text-white rounded-[4px] cursor-pointer"
                        >
                          {deletingSelected ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            'Confirm'
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSelected(false)}
                          className="px-2.5 py-1.5 text-xs border border-[#D8D1C6] rounded-[4px] text-[#5C554C] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSelected(true)}
                        aria-label="Delete event"
                        className="p-2 text-[#8E3C2F] border border-[#D8BEB8] rounded-[4px] hover:bg-[#F8EEEC] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const ev = selectedEvent;
                        setSelectedEvent(null);
                        openEditEvent(ev);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs bg-[#445648] text-[#FAF7F2] rounded-[4px] hover:bg-[#37463A] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                  </div>
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin Modals (completely inaccessible & unmounted for public visitors) */}
      {isAdmin && (
        <>
          <LifeEventEditorModal
            open={editorOpen}
            editingEvent={editingEvent}
            preset={editorPreset}
            chapters={chapters}
            appearance={appearance}
            userUid={userUid}
            onClose={() => setEditorOpen(false)}
            onSaved={async (msg) => {
              await refreshData();
              flashToast(msg);
            }}
            onDeleted={async () => {
              await refreshData();
              flashToast('Life event removed from the chronology.');
            }}
          />
          <ChapterManagerModal
            open={chapterModalOpen}
            chapters={chapters}
            userUid={userUid}
            onClose={() => setChapterModalOpen(false)}
            onChanged={async (msg) => {
              await refreshData();
              flashToast(msg);
            }}
          />
          <CategoryAppearanceModal
            open={appearanceModalOpen}
            appearance={appearance}
            userUid={userUid}
            onClose={() => setAppearanceModalOpen(false)}
            onSaved={(next, msg) => {
              setAppearance(next);
              flashToast(msg);
            }}
          />
        </>
      )}
      {/* Interactive 2D Infinite Constellation Sky ("The Last Point — The Infinite Unknown") */}
      {unknownSkyOpen && (
        <InfiniteUnknownExperience
          originPoint={lastPointOrigin}
          reducedMotion={shouldReduceMotion}
          onReturnComplete={() => setUnknownSkyOpen(false)}
        />
      )}
    </div>
  );
}
