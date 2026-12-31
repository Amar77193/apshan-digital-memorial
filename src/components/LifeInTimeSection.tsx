import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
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
  Lock,
  MapPin,
  Palette,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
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
import { TimelineSurfacingCard } from './timeline/TimelineSurfacingCard';
import {
  ChapterManagerModal,
  LifeEventEditorModal,
  type LifeEventEditorPreset,
} from './LifeEventEditorModal';
import { CategoryAppearanceModal } from './CategoryAppearanceModal';
import { InfiniteUnknownExperience } from './InfiniteUnknownExperience';
import { subscribeWaterState } from '../lib/livingWaterEngine';
import {
  buildCategoryCssVars,
  computeTimelineStreamProgress,
  getAccessibleCategoryTokens,
} from '../lib/timelineStillWater';
import { useAccessGate } from '../context/AccessGateContext';
import { computeTimelineBlurLock } from '../lib/timelineLock';
import { CloseFriendsGatePanel, ItemAccessGateShell } from './access/CloseFriendsGateView';
import {
  TIMELINE_EARLY_LIFE_RECORD_ID,
  type CloseFriendGatePublic,
  type CloseFriendPayloadPublic,
} from '../types/accessGate';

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
  'rgba(221, 237, 236, 0.24)',
  'rgba(245, 241, 233, 0.42)',
  'rgba(221, 237, 236, 0.18)',
  'rgba(240, 238, 231, 0.36)',
  'rgba(221, 237, 236, 0.22)',
  'rgba(245, 241, 233, 0.38)',
];

export function LifeInTimeSection({
  isAdmin,
  userUid,
  personName,
  lifeDatesLabel,
  onNavigate,
  onSearchArchive,
}: LifeInTimeSectionProps) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [waterPaused, setWaterPaused] = useState(false);
  const [waterTabHidden, setWaterTabHidden] = useState(false);
  const isStill = shouldReduceMotion || waterPaused || waterTabHidden;
  const [arrivedIds, setArrivedIds] = useState<Record<string, boolean>>({});
  const markNodeArrived = useCallback((id: string) => {
    setArrivedIds((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);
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

  // Close Friends locks configured in Admin -> Access & Questions
  const { getPayloadForItem, getGateById, isGateUnlocked, lockGate } = useAccessGate();
  const [unlockModalTarget, setUnlockModalTarget] = useState<{
    gate: CloseFriendGatePublic;
    payload: CloseFriendPayloadPublic;
    title: string;
    isSectionLock: boolean;
  } | null>(null);

  // Subscribe to navbar "Pause motion" & hidden-tab state
  useEffect(() => {
    return subscribeWaterState((s) => {
      setWaterPaused(s.paused);
      setWaterTabHidden(s.tabHidden);
    });
  }, []);

  // Scroll-filled thin vertical stream driven purely via CSS custom property (no React re-renders)
  useEffect(() => {
    if (isStill) {
      if (timelineContainerRef.current) {
        timelineContainerRef.current.style.setProperty('--tl-stream-progress', '1');
      }
      return;
    }

    let rafId: number | null = null;
    const updateStream = () => {
      rafId = null;
      const el = timelineContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewH = window.innerHeight || document.documentElement.clientHeight || 800;
      const progress = computeTimelineStreamProgress(rect.top, rect.height, viewH);
      el.style.setProperty('--tl-stream-progress', String(progress));
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateStream);
    };

    updateStream();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [isStill, loading, chapters.length, events.length, collapsedChapters]);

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

  // Partial blur-lock anchored to "completed higher education" — active ONLY when
  // assigned in Admin -> Access & Questions (`lifeEvents` / `timeline-early-life`).
  const timelineLock = useMemo(
    () => computeTimelineBlurLock(events, chapters),
    [events, chapters],
  );
  const timelineSectionPayload = getPayloadForItem('lifeEvents', TIMELINE_EARLY_LIFE_RECORD_ID);
  const timelineSectionGate = timelineSectionPayload
    ? getGateById(timelineSectionPayload.gateId)
    : null;
  const isSectionLockAssigned = Boolean(
    timelineSectionPayload && timelineSectionPayload.active && timelineSectionGate,
  );
  const isTimelineGateUnlocked = Boolean(
    timelineSectionGate && isGateUnlocked(timelineSectionGate.id),
  );
  const isBlurLockActive =
    !isAdmin && isSectionLockAssigned && timelineLock.hasCutoff && !isTimelineGateUnlocked;

  // Individual event lock assigned from Admin -> Access & Questions (`lifeEvents` / <event.id>)
  const getEventLockState = useCallback(
    (eventId: string | undefined | null) => {
      if (!eventId) return { locked: false, hasPublicPlusClose: false, gate: null, payload: null };
      if (isBlurLockActive && timelineLock.lockedEventIds.has(eventId) && timelineSectionGate && timelineSectionPayload) {
        return {
          locked: true,
          hasPublicPlusClose: false,
          gate: timelineSectionGate,
          payload: timelineSectionPayload,
          isSectionLock: true,
        };
      }
      const evPayload = getPayloadForItem('lifeEvents', eventId);
      const evGate = evPayload ? getGateById(evPayload.gateId) : null;
      if (!isAdmin && evPayload && evPayload.active && evGate) {
        const unlocked = isGateUnlocked(evGate.id);
        if (evPayload.appearance === 'close_preview_only' && !unlocked) {
          return {
            locked: true,
            hasPublicPlusClose: false,
            gate: evGate,
            payload: evPayload,
            isSectionLock: false,
          };
        }
        return {
          locked: false,
          hasPublicPlusClose: evPayload.appearance === 'public_plus_close',
          gate: evGate,
          payload: evPayload,
          isSectionLock: false,
        };
      }
      return { locked: false, hasPublicPlusClose: false, gate: null, payload: null, isSectionLock: false };
    },
    [
      isAdmin,
      isBlurLockActive,
      timelineLock.lockedEventIds,
      timelineSectionGate,
      timelineSectionPayload,
      getPayloadForItem,
      getGateById,
      isGateUnlocked,
    ],
  );

  const isEventBlurred = useCallback(
    (eventId: string | undefined | null) => getEventLockState(eventId).locked,
    [getEventLockState],
  );
  const isChapterBlurred = useCallback(
    (chapterKey: string) => isBlurLockActive && timelineLock.lockedChapterKeys.has(chapterKey),
    [isBlurLockActive, timelineLock.lockedChapterKeys],
  );

  const openSectionUnlockModal = useCallback(() => {
    if (!timelineSectionGate || !timelineSectionPayload) return;
    setUnlockModalTarget({
      gate: timelineSectionGate,
      payload: timelineSectionPayload,
      title: 'Unlock Full Life Timeline',
      isSectionLock: true,
    });
  }, [timelineSectionGate, timelineSectionPayload]);

  const openEventUnlockModal = useCallback(
    (eventId: string, eventTitle: string) => {
      const lockState = getEventLockState(eventId);
      if (!lockState.gate || !lockState.payload) return;
      setUnlockModalTarget({
        gate: lockState.gate,
        payload: lockState.payload,
        title: lockState.isSectionLock ? 'Unlock Full Life Timeline' : eventTitle,
        isSectionLock: Boolean(lockState.isSectionLock),
      });
    },
    [getEventLockState],
  );

  const timelineGate = timelineSectionGate;

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    for (const ev of datedEvents) {
      if (isEventBlurred(ev.id)) continue;
      const y = extractYear(ev.dateStart);
      if (y) set.add(y);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [datedEvents, isEventBlurred]);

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

  // Escape closes the timeline unlock modal
  useEffect(() => {
    if (!unlockModalTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUnlockModalTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [unlockModalTarget]);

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

  const headerTokens = getAccessibleCategoryTokens(activeHeaderColor);

  return (
    <div
      className="tl-root relative bg-[#F5F1E9] min-h-screen paper-grain pb-28 overflow-x-clip"
      data-tl-still={isStill ? 'true' : 'false'}
      data-tl-js="ready"
    >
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
        className="relative max-w-4xl mx-auto px-3.5 sm:px-8 pt-6 sm:pt-20 md:pt-24 pb-4 sm:pb-8 text-center"
      >
        <div
          className="tl-opening-card relative rounded-[12px] px-5 py-7 sm:px-12 sm:py-12 transition-colors duration-300"
          style={
            {
              '--tl-header-bg': headerTokens.headerBgHex,
              '--tl-header-ink': headerTokens.headerInkHex,
              '--tl-header-body': headerTokens.headerBodyHex,
              '--tl-header-meta': headerTokens.headerMetaHex,
              backgroundColor: 'var(--tl-header-bg)',
            } as React.CSSProperties
          }
          onMouseEnter={() => setHoveredTraceId('__header__')}
          onMouseLeave={() => setHoveredTraceId(null)}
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
                  className="tl-btn-outline inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer"
                  style={{
                    borderColor: headerBox.badgeBorder,
                    color: 'var(--tl-header-ink)',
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
                    className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-2.5rem))] bg-[#FAF7F2] border border-[#D8D1C6] rounded-[8px] shadow-xl p-4 text-left z-40"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="text-[11px] font-serif uppercase tracking-[0.14em] text-[#3E5C63]">
                        Header Box Fill Color
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderColorOpen(false);
                          setHeaderColorDraft(null);
                        }}
                        aria-label="Close header color picker"
                        className="p-1 text-[#526B72] hover:text-[#14343C] cursor-pointer"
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
                        className="w-9 h-8 p-0.5 bg-[#FCFBF8] border border-[#C6D5D4] cursor-pointer shrink-0"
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
                        className="w-full bg-[#FCFBF8] border border-[#C6D5D4] px-2.5 py-1.5 text-xs font-serif text-[#14343C] focus:outline-none focus:border-[#3E7F8A]"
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
                            ? 'border-[#14343C] scale-115'
                            : 'border-[#C6D5D4]'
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
                              ? 'border-[#14343C] scale-115'
                              : 'border-[#C6D5D4]'
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5DEC9]">
                      <button
                        type="button"
                        onClick={() => setHeaderColorDraft(DEFAULT_HEADER_BOX_COLOR)}
                        className="text-[11px] text-[#3E5C63] underline underline-offset-4 hover:text-[#14343C] cursor-pointer"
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
                          className="tl-btn-outline px-2.5 py-1 text-[11px] rounded-[6px] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingHeaderColor}
                          onClick={() => void handleSaveHeaderColor()}
                          className="inline-flex items-center gap-1 px-3 py-1 text-[11px] bg-[#14343C] text-[#FAF7F2] rounded-[6px] hover:bg-[#1E4A55] disabled:opacity-60 cursor-pointer"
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

          <p
            className="font-serif text-xs sm:text-sm tracking-[0.18em] uppercase mb-2 sm:mb-4"
            style={{ color: 'var(--tl-header-meta)' }}
          >
            Chronological Record
          </p>
          <h1
            className="font-serif text-3xl sm:text-6xl md:text-[4.5rem] font-normal tracking-[0.03em] leading-[1.08]"
            style={{ color: 'var(--tl-header-ink)' }}
          >
            A LIFE IN TIME
          </h1>
          <p
            className="font-serif italic text-base sm:text-2xl mt-2 sm:mt-3.5"
            style={{ color: 'var(--tl-header-body)' }}
          >
            Years, turning points, and quiet chapters placed in sequence.
          </p>
          <p
            className="editorial-prose mx-auto text-[14px] sm:text-[15.5px] leading-[1.6] sm:leading-[1.7] mt-3.5 sm:mt-6"
            style={{ color: 'var(--tl-header-body)' }}
          >
            Setting major decisions, everyday seasons, relationships, and changes side by
            side shows how one life actually unfolded—grounded in verified records with
            nothing invented between the dates.
          </p>
          {(personName || lifeDatesLabel) && (
            <p
              className="mt-4 sm:mt-5 font-serif tabular-nums text-[15px] sm:text-base tracking-[0.06em]"
              style={{ color: 'var(--tl-header-meta)' }}
            >
              {personName}
              {personName && lifeDatesLabel ? ' · ' : ''}
              {lifeDatesLabel}
            </p>
          )}

          {/* Admin Primary Actions — quiet outline style */}
          {isAdmin && (
            <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => openCreateEvent()}
                className="tl-btn-outline inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-[13px] tracking-[0.04em] font-medium rounded-full cursor-pointer min-h-[40px]"
                style={{
                  borderColor: headerBox.isDarkBg ? 'rgba(250,247,242,0.48)' : 'rgba(20,52,60,0.32)',
                  color: 'var(--tl-header-ink)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Life Event
              </button>
              <button
                type="button"
                onClick={() => setChapterModalOpen(true)}
                className="tl-btn-outline inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-[13px] tracking-[0.04em] font-medium rounded-full cursor-pointer min-h-[40px]"
                style={{
                  borderColor: headerBox.isDarkBg ? 'rgba(250,247,242,0.4)' : 'rgba(20,52,60,0.26)',
                  color: 'var(--tl-header-ink)',
                }}
              >
                <Layers className="w-3.5 h-3.5" />
                Manage Chapters
              </button>
              <button
                type="button"
                onClick={() => setAppearanceModalOpen(true)}
                className="tl-btn-outline inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-[13px] tracking-[0.04em] font-medium rounded-full cursor-pointer min-h-[40px]"
                style={{
                  borderColor: headerBox.isDarkBg ? 'rgba(250,247,242,0.4)' : 'rgba(20,52,60,0.26)',
                  color: 'var(--tl-header-ink)',
                }}
              >
                <Palette className="w-3.5 h-3.5" />
                Category Appearance
              </button>
            </div>
          )}
        </div>

        {/* Quiet Origin Droplet + Thin Stream Filament */}
        <div className="mt-6 flex flex-col items-center" aria-hidden="true">
          <span className="w-2 h-2 rounded-full bg-[#3E7F8A]/70 ring-4 ring-[#DDEDEC]/80" />
          <span className="w-[2px] h-10 sm:h-12 bg-gradient-to-b from-[#3E7F8A]/60 via-[#95B8BD]/55 to-transparent" />
        </div>
      </header>

      {/* ===================================================================== */}
      {/* STICKY NAVIGATION & EXPLORATION BAR — ONE TIDY GLASS PILL             */}
      {/* Wraps cleanly to two rows on narrow screens so labels are not cut off */}
      {/* ===================================================================== */}
      <nav
        aria-label="Timeline navigation and filters"
        className="sticky top-[58px] md:top-[68px] z-30 px-2.5 sm:px-6 pt-2 pb-1 pointer-events-none"
      >
        <div className="tl-toolbar-pill pointer-events-auto mx-auto w-fit max-w-full flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center justify-center gap-1.5 sm:gap-2 px-2.5 py-2 sm:px-3.5 sm:py-1.5">
          {/* Row 1 on narrow screens: Chronological Jumps (full readable dropdown labels) */}
          <div className="flex items-center justify-center sm:justify-start gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => openingRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="tl-toolbar-btn inline-flex items-center justify-center gap-1 w-9 h-9 md:w-auto md:px-2.5 text-xs text-[#14343C] hover:bg-[#DDEDEC]/65 rounded-full transition-colors cursor-pointer shrink-0"
              title="Jump to Beginning"
              aria-label="Jump to Beginning"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Beginning</span>
            </button>

            {chapterGroups.length > 0 && (
              <select
                aria-label="Jump to life chapter"
                value={activeChapter?.key || ''}
                onChange={(e) => e.target.value && scrollToChapter(e.target.value)}
                className="tl-toolbar-select bg-[#FAF8F4]/90 border border-[#3E7F8A]/22 rounded-full px-2.5 sm:px-3 py-1.5 text-xs font-serif text-[#14343C] min-h-[36px] flex-1 sm:flex-none sm:max-w-[210px] min-w-0 focus:outline-none focus:border-[#3E7F8A]"
              >
                {chapterGroups.map((g, idx) => (
                  <option key={g.key} value={g.key}>
                    {String(idx + 1).padStart(2, '0')}.{' '}
                    {isChapterBlurred(g.key) ? 'Locked section' : g.title}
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
                className="tl-toolbar-select bg-[#FAF8F4]/90 border border-[#3E7F8A]/22 rounded-full px-2 sm:px-3 py-1.5 text-xs font-serif tabular-nums text-[#14343C] min-h-[36px] shrink-0 focus:outline-none focus:border-[#3E7F8A]"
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

          {/* Mobile/Tablet subtle divider / Desktop vertical hairline */}
          <span
            aria-hidden="true"
            className="hidden sm:block w-px h-5 bg-[#3E7F8A]/20 shrink-0"
          />

          {/* Row 2 on narrow screens: Milestone Stepping + Chapters + Filter + Add */}
          <div className="flex items-center justify-center sm:justify-end gap-1.5 shrink-0">
            {orderedMilestones.length > 1 && (
              <div className="inline-flex items-center border border-[#3E7F8A]/22 rounded-full bg-[#FAF8F4]/85 overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepMilestone(-1)}
                  aria-label="Previous milestone"
                  className="px-2.5 py-2 text-[#14343C] hover:bg-[#DDEDEC]/65 cursor-pointer min-h-[34px] flex items-center justify-center"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <span className="w-px h-4 bg-[#3E7F8A]/20" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => stepMilestone(1)}
                  aria-label="Next milestone"
                  className="px-2.5 py-2 text-[#14343C] hover:bg-[#DDEDEC]/65 cursor-pointer min-h-[34px] flex items-center justify-center"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {chapterGroups.length > 1 && (
              <button
                type="button"
                onClick={handleToggleAllChapters}
                className="hidden md:inline-flex items-center px-3 py-1.5 text-xs border border-[#3E7F8A]/22 rounded-full bg-[#FAF8F4]/85 text-[#14343C] hover:bg-[#DDEDEC]/65 min-h-[36px] whitespace-nowrap cursor-pointer"
              >
                {chapterGroups.every((g) => collapsedChapters[g.key]) ? 'Expand all' : 'Collapse all'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border rounded-full transition-colors min-h-[36px] whitespace-nowrap cursor-pointer ${
                showFilters || activeFiltersCount > 0
                  ? 'border-[#3E7F8A] bg-[#DDEDEC]/90 text-[#14343C] font-medium'
                  : 'border-[#3E7F8A]/22 bg-[#FAF8F4]/85 text-[#14343C] hover:bg-[#DDEDEC]/65'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter</span>
              {activeFiltersCount > 0 && (
                <span className="font-serif tabular-nums text-xs">({activeFiltersCount})</span>
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => openCreateEvent()}
                className="tl-btn-outline inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-full min-h-[36px] whitespace-nowrap cursor-pointer"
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
              className="pointer-events-auto mx-auto max-w-4xl mt-2 overflow-hidden rounded-[14px] border border-[#3E7F8A]/20 bg-[#FAF8F4]/95 backdrop-blur-md shadow-lg"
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
          <div className="bg-[#FAF8F4]/88 backdrop-blur-md border border-[#3E7F8A]/18 rounded-[10px] px-4 py-3 text-right shadow-sm">
            <p className="font-serif text-2xl text-[#14343C] tabular-nums leading-none">
              {(activeEventObj && isEventBlurred(activeEventObj.id)) ||
              isChapterBlurred(activeChapter.key)
                ? 'Locked'
                : activeYearDisplay || '—'}
            </p>
            <p className="text-xs text-[#3E5C63] mt-1.5 max-w-[160px] truncate">
              {isChapterBlurred(activeChapter.key) ? 'Early years (locked)' : activeChapter.title}
            </p>
          </div>
        </aside>
      )}

      {/* Compact Mobile Current Position Strip (non-obscuring) */}
      {!loading && activeChapter && (
        <div className="sm:hidden max-w-6xl mx-auto px-4 pt-3">
          <div className="flex items-center justify-center gap-2 border-b border-[#3E7F8A]/16 pb-2 text-xs text-[#3E5C63] text-center">
            <span className="truncate">
              {isChapterBlurred(activeChapter.key) ? 'Early years (locked)' : activeChapter.title}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-serif tabular-nums text-[#14343C] text-sm font-medium shrink-0">
              {(activeEventObj && isEventBlurred(activeEventObj.id)) ||
              isChapterBlurred(activeChapter.key)
                ? 'Locked'
                : activeYearDisplay || '—'}
            </span>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* LIVING PATHWAY CONTAINER (always mounted so useScroll ref hydrates)   */}
      {/* ===================================================================== */}
      <div
        ref={timelineContainerRef}
        className="relative max-w-6xl mx-auto px-[10px] sm:px-8 pt-4 sm:pt-12"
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
            {/* Thin Still-Water Stream Line that fills smoothly as you scroll */}
            {(datedEvents.length > 0 || chapters.length > 0) && (
              <div
                aria-hidden="true"
                className="tl-stream-track pointer-events-none absolute top-0 bottom-20 sm:bottom-44 left-[20px] sm:left-[48px] lg:left-1/2 lg:-translate-x-1/2 w-[3px] rounded-full"
              >
                <span className="tl-stream-fill block w-full h-full rounded-full" />
              </div>
            )}

            {/* Quiet Lock / Unlock Notice for the Blurred Early-Life Section */}
            {timelineLock.hasCutoff && isBlurLockActive && (
              <div className="relative z-20 max-w-xl mx-auto mb-8 sm:mb-12 px-1">
                <div className="bg-[#FAF7F2]/95 backdrop-blur-md border border-[#8B7460]/35 rounded-[12px] shadow-md px-5 py-5 sm:px-8 sm:py-6 text-center space-y-3">
                  <div className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#EFE9DF] border border-[#8B7460]/30 text-[#6B4E38]">
                    <Lock className="w-4 h-4" />
                  </div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#8B7460] font-medium">
                    {timelineGate?.noticeTitle || 'Reserved for Close Friends & Family'}
                  </p>
                  <h2 className="font-serif text-xl sm:text-2xl text-[#14343C] leading-snug">
                    Private Early Years &amp; Education
                  </h2>
                  <p className="text-[13.5px] sm:text-[14px] leading-[1.6] text-[#3E5055] max-w-md mx-auto">
                    {timelineGate?.noticeBody ||
                      'We kindly keep entries up through completed higher education blurred out of respect for privacy. Everything shared after this milestone remains openly visible below.'}
                  </p>
                  <p className="text-xs text-[#6B655B] tabular-nums">
                    {timelineLock.lockedCount}{' '}
                    {timelineLock.lockedCount === 1 ? 'entry' : 'entries'} blurred · If you knew him
                    personally, answering one short question unblurs the whole timeline.
                  </p>
                  <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={openSectionUnlockModal}
                      className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 bg-[#445648] text-[#FAF7F2] text-xs sm:text-[13px] tracking-[0.03em] rounded-full hover:bg-[#37463A] transition-colors cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Answer question to unlock</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isSectionLockAssigned && timelineLock.hasCutoff && !isAdmin && isTimelineGateUnlocked && timelineGate && (
              <div className="relative z-20 max-w-xl mx-auto mb-6 sm:mb-10 px-1">
                <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#EEF4EE]/92 border border-[#BFD0C1] rounded-[10px] px-4 py-2.5 text-xs text-[#2F4436]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Unlock className="w-3.5 h-3.5 text-[#445648]" />
                    Full timeline unlocked for this session
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      lockGate(timelineGate.id);
                      flashToast('Early timeline entries blurred and locked again.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#A5BCA8] bg-white/80 rounded-full text-[11.5px] text-[#354B3C] hover:bg-white cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Lock again</span>
                  </button>
                </div>
              </div>
            )}

            {isSectionLockAssigned && timelineLock.hasCutoff && isAdmin && (
              <div className="relative z-20 max-w-2xl mx-auto mb-6 sm:mb-10 px-1">
                <div className="flex items-center justify-center gap-2 bg-[#FAF7F2]/90 border border-[#8B7460]/30 rounded-[10px] px-4 py-2 text-xs text-[#5B4B3E] text-center">
                  <Lock className="w-3.5 h-3.5 text-[#8B7460] shrink-0" />
                  <span>
                    Visitor blur lock active through{' '}
                    <strong className="font-medium text-[#232323]">
                      &ldquo;{timelineLock.cutoffTitle}&rdquo;
                    </strong>{' '}
                    ({timelineLock.lockedCount} entries). Manage or remove in Access &amp; Questions.
                  </span>
                </div>
              </div>
            )}

            {/* ================================================================= */}
            {/* BIRTH / BEGINNING OF LIFE ENDPOINT — SOFT DAWN GRADIENT CARD      */}
            {/* ================================================================= */}
            <div
              ref={(el) => {
                if (birthEvent) eventRefs.current[birthEvent.id] = el;
              }}
              data-event-id={birthEvent?.id}
              className="relative z-10 flex flex-col items-start lg:items-center mb-10 sm:mb-20 pl-[46px] sm:pl-20 lg:pl-0"
              style={buildCategoryCssVars(birthMeta.color) as React.CSSProperties}
            >
              <div className="absolute left-[11.5px] -translate-x-1/2 sm:left-[17.5px] top-4 lg:static lg:translate-x-0 lg:mb-5 z-20 flex items-center justify-center">
                <LifeMarkerNode
                  category="life_beginning"
                  title={birthEvent?.title || birthMeta.label}
                  color={birthMeta.color}
                  shape={birthMeta.shape}
                  iconKey={birthMeta.icon}
                  importance="major"
                  variant="droplet"
                  arrived={Boolean(birthEvent && arrivedIds[birthEvent.id])}
                  still={isStill}
                  isTracing={Boolean(birthEvent && activeTraceId === birthEvent.id)}
                  isHovered={Boolean(birthEvent && hoveredTraceId === birthEvent.id)}
                />
              </div>

              {birthEvent ? (() => {
                const birthLocked = isEventBlurred(birthEvent.id);
                return (
                <TimelineSurfacingCard
                  still={isStill}
                  onArrive={() => markNodeArrived(birthEvent.id)}
                  className="relative w-full max-w-xl min-w-0 rounded-[12px]"
                >
                  <article
                    onClick={
                      birthLocked
                        ? undefined
                        : () => {
                            setSelectedEvent(birthEvent);
                            setConfirmDeleteSelected(false);
                          }
                    }
                    onMouseEnter={() => setHoveredTraceId(birthEvent.id)}
                    onMouseLeave={() => setHoveredTraceId(null)}
                    tabIndex={birthLocked ? -1 : 0}
                    aria-hidden={birthLocked || undefined}
                    onKeyDown={
                      birthLocked
                        ? undefined
                        : (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedEvent(birthEvent);
                              setConfirmDeleteSelected(false);
                            }
                          }
                    }
                    className={`tl-birth-card group relative w-full text-left lg:text-center rounded-[12px] px-5 py-5 sm:px-9 sm:py-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7F8A] transition-[filter,opacity] duration-500 ${
                      birthLocked
                        ? 'blur-[9px] sm:blur-[11px] opacity-65 select-none pointer-events-none'
                        : 'cursor-pointer'
                    }`}
                  >
                    <p className="font-serif tabular-nums text-[15px] sm:text-base font-medium text-[#5A4230] mb-1">
                      {formatLifeDateLabel(birthEvent)}
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.04em] text-[#6B4E38] mb-2">
                      <LifeEventIcon
                        category={birthEvent.category}
                        title={birthEvent.title}
                        iconKey={birthMeta.icon}
                        className="w-3.5 h-3.5 shrink-0"
                      />
                      <span>{birthMeta.label}</span>
                    </p>
                    <h2 className="font-serif text-2xl sm:text-4xl text-[#14343C] leading-tight">
                      {birthEvent.title}
                    </h2>
                    {birthEvent.description && (
                      <p className="mt-2.5 sm:mt-3.5 text-[14px] sm:text-[15.5px] leading-[1.6] text-[#283E44] max-w-lg lg:mx-auto">
                        {birthEvent.description}
                      </p>
                    )}
                    <div className="mt-3.5 sm:mt-4 flex flex-wrap items-center justify-start lg:justify-center gap-x-2 gap-y-1 text-xs text-[#4C5C5E]">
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
                  {birthLocked && (
                    <button
                      type="button"
                      onClick={() => openEventUnlockModal(birthEvent.id, birthEvent.title)}
                      aria-label="Respectfully blurred for close friends and family — click to answer question and unlock"
                      className="group absolute inset-0 z-10 flex items-center justify-center rounded-[12px] p-3 sm:p-5 bg-[#FAF7F2]/22 hover:bg-[#FAF7F2]/34 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#445648]"
                    >
                      <span className="max-w-sm rounded-[10px] bg-[#FAF7F2]/94 border border-[#8B7460]/35 shadow-sm px-4 py-3 text-center space-y-1">
                        <span className="inline-flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-[0.12em] font-medium text-[#8B7460]">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Close Friends &amp; Family</span>
                        </span>
                        <span className="block text-[12.5px] leading-[1.45] text-[#3F3A34]">
                          Kindly kept blurred for privacy. Please tap to answer a short question and
                          view the full timeline.
                        </span>
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#445648] underline underline-offset-4 pt-0.5">
                          <Unlock className="w-3 h-3 shrink-0" />
                          <span>Unlock timeline</span>
                        </span>
                      </span>
                    </button>
                  )}
                </TimelineSurfacingCard>
                );
              })() : (
                <div className="tl-birth-card w-full max-w-lg text-left lg:text-center rounded-[12px] px-5 py-4 sm:px-7 sm:py-6">
                  <h2 className="font-serif text-2xl text-[#14343C]">Opening Date</h2>
                  <p className="font-serif italic text-[15px] text-[#355057] mt-1">
                    Birth details have not been added yet.
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        openCreateEvent({ category: 'life_beginning', importance: 'major' })
                      }
                      className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#14343C] underline underline-offset-4 hover:text-[#3E7F8A] cursor-pointer"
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
            <div className="relative z-10 space-y-6 sm:space-y-12">
              {chapterGroups.map((group, groupIdx) => {
                const isCollapsed = Boolean(collapsedChapters[group.key]);
                const bgTone = CHAPTER_BG_TONES[groupIdx % CHAPTER_BG_TONES.length];
                const chTraceId = `__chapter__:${group.key}`;
                const eventCountLabel = `${group.events.length} ${
                  group.events.length === 1 ? 'event' : 'events'
                }`;
                const chapterVars = buildCategoryCssVars(group.accentColor);

                return (
                  <section
                    key={group.key}
                    ref={(el) => {
                      chapterRefs.current[group.key] = el;
                    }}
                    data-chapter-key={group.key}
                    className="relative py-3.5 sm:py-6 px-0 sm:px-5 rounded-[14px] transition-colors"
                    style={{ backgroundColor: bgTone }}
                  >
                    {/* Chapter Header Card — strongest block: category colour mixed with deep water, light text, bottom wave */}
                    <div className="relative pl-[46px] sm:pl-20 lg:pl-0 mb-3.5 sm:mb-7">
                      {(() => {
                        const chapterLocked = isChapterBlurred(group.key);
                        return (
                      <TimelineSurfacingCard
                        still={isStill}
                        className="relative w-full max-w-full lg:max-w-2xl lg:mx-auto min-w-0 rounded-[12px]"
                      >
                        <div
                          aria-hidden={chapterLocked || undefined}
                          className={`tl-chapter-card relative text-left lg:text-center rounded-[12px] overflow-hidden transition-[filter,opacity] duration-500 ${
                            chapterLocked
                              ? 'blur-[9px] sm:blur-[11px] opacity-65 select-none pointer-events-none'
                              : ''
                          }`}
                          style={chapterVars as React.CSSProperties}
                          onMouseEnter={() => setHoveredTraceId(chTraceId)}
                          onMouseLeave={() => setHoveredTraceId(null)}
                        >
                          <div className="px-5 pt-5 pb-7 sm:px-9 sm:pt-7 sm:pb-9">
                            {/* Quiet metadata line */}
                            <div
                              className="flex flex-wrap items-center justify-start lg:justify-center gap-x-2 gap-y-0.5 font-serif text-[13px] sm:text-sm tabular-nums"
                              style={{ color: 'var(--tl-chapter-ink-meta)' }}
                            >
                              <span>Chapter {String(groupIdx + 1).padStart(2, '0')}</span>
                              {group.yearRange && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span style={{ color: 'var(--tl-chapter-ink)' }}>{group.yearRange}</span>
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

                            <div className="mt-1.5 sm:mt-2 flex items-center justify-start lg:justify-center">
                              <button
                                type="button"
                                aria-expanded={!isCollapsed}
                                onClick={() =>
                                  setCollapsedChapters((prev) => ({
                                    ...prev,
                                    [group.key]: !prev[group.key],
                                  }))
                                }
                                className="inline-flex items-center justify-start lg:justify-center gap-2 font-serif text-2xl sm:text-3xl leading-snug transition-opacity hover:opacity-90 cursor-pointer text-left lg:text-center min-h-[38px]"
                                style={{ color: 'var(--tl-chapter-ink)' }}
                              >
                                <span>{group.title}</span>
                                {isCollapsed ? (
                                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--tl-chapter-ink-meta)' }} />
                                ) : (
                                  <ChevronDown className="w-4 h-4 shrink-0" style={{ color: 'var(--tl-chapter-ink-meta)' }} />
                                )}
                              </button>
                            </div>

                            {group.subtitle && (
                              <p
                                className="font-serif italic text-[15px] sm:text-lg mt-1"
                                style={{ color: 'var(--tl-chapter-ink-soft)' }}
                              >
                                {group.subtitle}
                              </p>
                            )}

                            {isCollapsed ? (
                              <p
                                className="text-[14px] mt-2 leading-[1.6]"
                                style={{ color: 'var(--tl-chapter-ink-meta)' }}
                              >
                                Collapsed · {eventCountLabel} preserved
                                {group.yearRange ? ` across ${group.yearRange}` : ''}
                              </p>
                            ) : (
                              group.description && (
                                <p
                                  className="text-[14px] sm:text-[15px] mt-2.5 leading-[1.6] max-w-xl lg:mx-auto"
                                  style={{ color: 'var(--tl-chapter-ink-soft)' }}
                                >
                                  {group.description}
                                </p>
                              )
                            )}

                            {isAdmin && (
                              <div className="mt-4 flex flex-wrap items-center justify-start lg:justify-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCreateEvent({
                                      chapterId: group.chapter?.id || '',
                                    })
                                  }
                                  className="tl-btn-outline inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-full cursor-pointer min-h-[36px]"
                                  style={{
                                    borderColor: 'rgba(250, 247, 242, 0.44)',
                                    color: 'var(--tl-chapter-ink)',
                                    backgroundColor: 'rgba(250, 247, 242, 0.06)',
                                  }}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Add event to chapter
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Thin still-water wave along the bottom edge of the chapter card */}
                          <svg
                            viewBox="0 0 600 22"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                            className="tl-chapter-wave block w-full h-[14px] sm:h-[18px]"
                          >
                            <path
                              d="M0,10 C120,22 240,0 360,12 C460,21 535,4 600,11 L600,22 L0,22 Z"
                              fill="rgba(221, 237, 236, 0.28)"
                            />
                            <path
                              d="M0,14 C140,4 280,22 420,12 C510,6 560,16 600,13"
                              fill="none"
                              stroke="rgba(250, 247, 242, 0.42)"
                              strokeWidth="1.2"
                            />
                          </svg>
                        </div>
                        {chapterLocked && (
                          <button
                            type="button"
                            onClick={openSectionUnlockModal}
                            aria-label="Early chapter respectfully blurred for close friends and family — click to unlock"
                            className="group absolute inset-0 z-10 flex items-center justify-center rounded-[12px] p-3 sm:p-5 bg-[#FAF7F2]/22 hover:bg-[#FAF7F2]/34 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#445648]"
                          >
                            <span className="max-w-md rounded-[10px] bg-[#FAF7F2]/95 border border-[#8B7460]/35 shadow-sm px-4 py-3 text-center space-y-1">
                              <span className="inline-flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-[0.12em] font-medium text-[#8B7460]">
                                <Lock className="w-3.5 h-3.5 shrink-0" />
                                <span>{timelineGate?.noticeTitle || 'Close Friends & Family Only'}</span>
                              </span>
                              <span className="block text-[12.5px] leading-[1.45] text-[#3F3A34]">
                                This early chapter is kindly blurred out of respect for privacy.
                                Later chapters remain open below.
                              </span>
                              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#445648] underline underline-offset-4 pt-0.5">
                                <Unlock className="w-3 h-3 shrink-0" />
                                <span>Answer question to unlock whole timeline</span>
                              </span>
                            </span>
                          </button>
                        )}
                      </TimelineSurfacingCard>
                        );
                      })()}
                    </div>

                    {/* Smooth CSS expand/collapse for chapter events (no JS height lock) */}
                    <div
                      className="tl-chapter-collapse"
                      data-collapsed={isCollapsed ? 'true' : 'false'}
                      aria-hidden={isCollapsed}
                    >
                      <div className="tl-chapter-collapse-inner">
                        <div className="space-y-3 sm:space-y-5 pt-0.5 pb-1">
                          {group.events.length === 0 ? (
                            <p className="text-left lg:text-center font-serif italic text-[15px] text-[#3E5C63] pl-[46px] sm:pl-20 lg:pl-0 py-3 sm:py-4">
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
                              const catVars = buildCategoryCssVars(cat.color);
                              const eventLocked = isEventBlurred(ev.id);
                              const isCutoffEvent =
                                timelineLock.hasCutoff && ev.id === timelineLock.cutoffEventId;

                              return (
                                <div key={ev.id} className="relative" style={catVars as React.CSSProperties}>
                                  <div
                                    ref={(el) => {
                                      eventRefs.current[ev.id] = el;
                                    }}
                                    data-event-id={ev.id}
                                    className="relative pl-[44px] sm:pl-20 lg:pl-0 flex flex-col items-stretch lg:grid lg:grid-cols-2 lg:gap-12 lg:items-start"
                                  >
                                    {/* Quiet duration hairline beside stream for continuous Life Periods */}
                                    {ev.isLifePeriod && (
                                      <span
                                        aria-hidden="true"
                                        className="pointer-events-none hidden sm:block absolute sm:left-[28px] lg:left-[calc(50%-16px)] top-3 bottom-1 w-[2px] rounded-full opacity-55"
                                        style={{ backgroundColor: 'var(--tl-cat-edge)' }}
                                      />
                                    )}

                                    {/* Tablet Horizontal Branch Hairline */}
                                    <div
                                      aria-hidden="true"
                                      className="pointer-events-none hidden sm:block lg:hidden absolute sm:left-[17.5px] sm:top-[22px] sm:w-[62px] h-px z-0 transition-opacity duration-300"
                                      style={{
                                        backgroundColor: 'var(--tl-cat-edge)',
                                        opacity: isEvHovered || isEvTracing ? 0.78 : 0.35,
                                      }}
                                    />

                                    {/* Desktop Horizontal Branch Hairline */}
                                    <div
                                      aria-hidden="true"
                                      className={`pointer-events-none hidden lg:block absolute top-[22px] h-px w-7 z-0 transition-opacity duration-300 ${
                                        isLeft ? 'right-1/2' : 'left-1/2'
                                      }`}
                                      style={{
                                        backgroundColor: 'var(--tl-cat-edge)',
                                        opacity: isEvHovered || isEvTracing ? 0.78 : 0.35,
                                      }}
                                    />

                                    {/* Droplet Marker on Stream — ripples once when its card arrives */}
                                    <div
                                      aria-hidden="true"
                                      className="absolute left-[11.5px] -translate-x-1/2 sm:left-[17.5px] lg:left-1/2 top-[11px] z-20 flex items-center justify-center"
                                    >
                                      <LifeMarkerNode
                                        category={ev.category}
                                        title={ev.title}
                                        color={cat.color}
                                        shape={cat.shape}
                                        iconKey={cat.icon}
                                        importance={ev.importance}
                                        variant="droplet"
                                        arrived={Boolean(arrivedIds[ev.id])}
                                        still={isStill}
                                        isTracing={isEvTracing}
                                        isHovered={isEvHovered}
                                      />
                                    </div>

                                    {/* Alternating Desktop Event Card / Left-Aligned Stream Mobile Card */}
                                    <div
                                      className={`min-w-0 w-full ${
                                        isLeft
                                          ? 'lg:col-start-1 lg:pr-2'
                                          : 'lg:col-start-2 lg:pl-2'
                                      }`}
                                    >
                                      <TimelineSurfacingCard
                                        still={isStill}
                                        delayMs={Math.min(idx * 45, 140)}
                                        onArrive={() => markNodeArrived(ev.id)}
                                        className="relative rounded-[10px]"
                                      >
                                        <article
                                          onClick={
                                            eventLocked
                                              ? undefined
                                              : () => {
                                                  setSelectedEvent(ev);
                                                  setConfirmDeleteSelected(false);
                                                }
                                          }
                                          onMouseEnter={() => setHoveredTraceId(ev.id)}
                                          onMouseLeave={() => setHoveredTraceId(null)}
                                          tabIndex={eventLocked ? -1 : 0}
                                          aria-hidden={eventLocked || undefined}
                                          onKeyDown={
                                            eventLocked
                                              ? undefined
                                              : (e) => {
                                                  if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    setSelectedEvent(ev);
                                                    setConfirmDeleteSelected(false);
                                                  }
                                                }
                                          }
                                          className={`tl-event-card group relative rounded-[9px] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7F8A] transition-[filter,opacity] duration-500 ${
                                            eventLocked
                                              ? 'blur-[9px] sm:blur-[11px] opacity-65 select-none pointer-events-none'
                                              : 'cursor-pointer'
                                          } ${
                                            isMajor
                                              ? 'px-3.5 py-3 sm:px-5 sm:py-3.5'
                                              : isMinor
                                                ? 'px-3 py-2 sm:px-4 sm:py-2.5'
                                                : 'px-3.5 py-2.5 sm:px-4 sm:py-3'
                                          }`}
                                        >
                                          {/* Clear Order: 1. Date (serif) */}
                                          <p className="font-serif tabular-nums text-[12.5px] sm:text-[13.5px] font-medium text-[#2A4248] leading-tight">
                                            {formatLifeDateLabel(ev)}
                                            {durationLabel ? ` · ${durationLabel}` : ''}
                                          </p>

                                          {/* 2. Category (unboxed, WCAG AA contrast via --tl-cat-text) */}
                                          <p
                                            className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium tracking-[0.02em]"
                                            style={{ color: 'var(--tl-cat-text)' }}
                                          >
                                            <LifeEventIcon
                                              category={ev.category}
                                              title={ev.title}
                                              iconKey={cat.icon}
                                              className="w-3 h-3 shrink-0"
                                            />
                                            <span>{cat.label}</span>
                                          </p>

                                          {/* 3. Title (serif) */}
                                          <h3
                                            className={`font-serif mt-1 text-[#14343C] leading-snug transition-opacity group-hover:opacity-85 ${
                                              isMajor
                                                ? 'text-[1.12rem] sm:text-[1.32rem]'
                                                : isMinor
                                                  ? 'text-[0.98rem] sm:text-[1.08rem]'
                                                  : 'text-[1.05rem] sm:text-[1.2rem]'
                                            }`}
                                          >
                                            {ev.title}
                                          </h3>

                                          {/* 4. Description (compact 2-line preview) */}
                                          {ev.description && (
                                            <p className="mt-1 text-[12.5px] sm:text-[13.5px] leading-[1.45] text-[#283F46] line-clamp-2">
                                              {ev.description}
                                            </p>
                                          )}

                                          {/* Quiet Metadata Footer + Open Indication */}
                                          <div className="mt-2 pt-1.5 border-t border-[#14343C]/10 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-[#3E5C63]">
                                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                                              {ev.importance !== 'important' && (
                                                <>
                                                  <span className="font-medium text-[#14343C]">
                                                    {ev.importance === 'major'
                                                      ? 'Major milestone'
                                                      : 'Minor event'}
                                                  </span>
                                                  <span aria-hidden="true">·</span>
                                                </>
                                              )}
                                              {ev.location && (
                                                <>
                                                  <span className="truncate max-w-[150px] sm:max-w-none">{ev.location}</span>
                                                  <span aria-hidden="true">·</span>
                                                </>
                                              )}
                                              <span>{VERIFICATION_LABELS[ev.verificationStatus].label}</span>
                                              {isAdmin && ev.visibility !== 'public' && (
                                                <>
                                                  <span aria-hidden="true">·</span>
                                                  <span>{VISIBILITY_LABELS[ev.visibility]}</span>
                                                </>
                                              )}
                                            </div>

                                            <span className="text-[11px] font-medium text-[#14343C] opacity-80 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity whitespace-nowrap">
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
                                              className="tl-btn-outline absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-full transition-opacity cursor-pointer"
                                            >
                                              <Pencil className="w-3 h-3" />
                                            </button>
                                          )}
                                        </article>
                                        {eventLocked && (() => {
                                          const lockState = getEventLockState(ev.id);
                                          return (
                                          <button
                                            type="button"
                                            onClick={() => openEventUnlockModal(ev.id, ev.title)}
                                            aria-label="Respectfully blurred for close friends and family — click to answer question and unlock"
                                            className="group absolute inset-0 z-10 flex items-center justify-center rounded-[9px] p-1.5 sm:p-2.5 bg-[#FAF7F2]/20 hover:bg-[#FAF7F2]/32 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#445648]"
                                          >
                                            <span className="max-w-[17rem] rounded-[8px] bg-[#FAF7F2]/95 border border-[#8B7460]/35 shadow-sm px-3 py-1.5 text-center space-y-0.5">
                                              <span className="inline-flex items-center justify-center gap-1 text-[10px] uppercase tracking-[0.1em] font-medium text-[#8B7460]">
                                                <Lock className="w-2.5 h-2.5 shrink-0" />
                                                <span className="truncate max-w-[13rem]">
                                                  {lockState.gate?.noticeTitle || 'Close Friends & Family'}
                                                </span>
                                              </span>
                                              <span className="block text-[11px] leading-[1.35] text-[#3F3A34]">
                                                {lockState.isSectionLock
                                                  ? 'Kindly blurred for privacy through higher education.'
                                                  : 'Kindly kept private for close friends and relatives.'}
                                              </span>
                                              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#445648] underline underline-offset-2">
                                                <Unlock className="w-2.5 h-2.5 shrink-0" />
                                                <span>
                                                  {lockState.isSectionLock
                                                    ? 'Tap to unlock timeline'
                                                    : 'Tap to answer & unlock'}
                                                </span>
                                              </span>
                                            </span>
                                          </button>
                                          );
                                        })()}
                                      </TimelineSurfacingCard>
                                    </div>
                                  </div>

                                  {/* Admin-only Contextual Insert */}
                                  {isAdmin && (
                                    <div className="relative flex items-center lg:justify-center pl-[44px] sm:pl-20 lg:pl-0 pt-1">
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
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-[#3E5C63] opacity-60 hover:opacity-100 hover:text-[#14343C] hover:bg-[#FAF8F4] border border-transparent hover:border-[#3E7F8A]/30 rounded-full transition-all cursor-pointer"
                                      >
                                        <Plus className="w-3 h-3" />
                                        Insert milestone
                                      </button>
                                    </div>
                                  )}

                                  {/* Subtle boundary divider directly after "completed higher education" */}
                                  {isCutoffEvent && isSectionLockAssigned && (isBlurLockActive || isAdmin) && (
                                    <div className="relative z-20 flex items-center justify-center pl-[46px] sm:pl-20 lg:pl-0 pt-6 sm:pt-10">
                                      <div className="w-full max-w-2xl flex items-center gap-3">
                                        <span className="flex-1 h-px bg-[#8B7460]/35" aria-hidden="true" />
                                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FAF7F2] border border-[#8B7460]/35 text-[11px] font-medium text-[#5B4B3E] whitespace-nowrap">
                                          <Unlock className="w-3 h-3 text-[#445648]" />
                                          {isAdmin
                                            ? 'Visitor blur lock ends here'
                                            : 'Open timeline continues below'}
                                        </span>
                                        <span className="flex-1 h-px bg-[#8B7460]/35" aria-hidden="true" />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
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
                className="relative z-10 flex flex-col items-start lg:items-center mt-10 sm:mt-24 pl-[46px] sm:pl-20 lg:pl-0"
                style={buildCategoryCssVars(endMeta.color) as React.CSSProperties}
              >
                <div className="absolute left-[11.5px] -translate-x-1/2 sm:left-[17.5px] top-4 lg:static lg:translate-x-0 lg:mb-5 z-20 flex items-center justify-center">
                  <LifeMarkerNode
                    category="end_of_life"
                    title={endOfLifeEvent.title}
                    color={endMeta.color}
                    shape={endMeta.shape}
                    iconKey={endMeta.icon}
                    importance="major"
                    variant="droplet"
                    arrived={Boolean(arrivedIds[endOfLifeEvent.id])}
                    still={isStill}
                    isTracing={activeTraceId === endOfLifeEvent.id}
                    isHovered={hoveredTraceId === endOfLifeEvent.id}
                  />
                </div>

                <TimelineSurfacingCard
                  still={isStill}
                  onArrive={() => markNodeArrived(endOfLifeEvent.id)}
                  className="w-full max-w-xl min-w-0 rounded-[12px]"
                >
                  <article
                    onClick={() => {
                      setSelectedEvent(endOfLifeEvent);
                      setConfirmDeleteSelected(false);
                    }}
                    onMouseEnter={() => setHoveredTraceId(endOfLifeEvent.id)}
                    onMouseLeave={() => setHoveredTraceId(null)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedEvent(endOfLifeEvent);
                        setConfirmDeleteSelected(false);
                      }
                    }}
                    className="tl-event-card w-full text-left lg:text-center rounded-[12px] px-5 py-6 sm:px-10 sm:py-9 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7F8A]"
                  >
                    <p
                      id="final-chapter-heading"
                      className="font-serif text-xs sm:text-sm tracking-[0.14em] uppercase font-medium mb-1.5"
                      style={{ color: 'var(--tl-cat-text)' }}
                    >
                      THE FINAL CHAPTER
                    </p>
                    <p className="font-serif text-[15px] sm:text-base tabular-nums text-[#2A4248] mb-1.5">
                      {formatLifeDateLabel(endOfLifeEvent)}
                    </p>
                    <h2 className="font-serif text-2xl sm:text-4xl text-[#14343C] leading-tight">
                      {endOfLifeEvent.title}
                    </h2>
                    {endOfLifeEvent.description && (
                      <p className="mt-3 text-[14px] sm:text-[15.5px] leading-[1.6] text-[#283F46] max-w-lg lg:mx-auto">
                        {endOfLifeEvent.description}
                      </p>
                    )}
                    <div className="mt-4 flex flex-wrap items-center justify-start lg:justify-center gap-x-2 gap-y-1 text-xs text-[#3E5C63]">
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
                </TimelineSurfacingCard>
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
        <section className="max-w-5xl mx-auto px-4 sm:px-10 mt-14 sm:mt-28 pt-10 sm:pt-16 border-t border-[#3E7F8A]/20">
          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-7 sm:mb-10 text-left">
            <div className="flex flex-col items-start">
              <div className="inline-flex items-center gap-2 font-serif text-xs tracking-[0.14em] uppercase text-[#3E5C63] mb-1.5">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Undated Entries</span>
              </div>
              <h2 className="font-serif text-2xl sm:text-4xl text-[#14343C] leading-tight">
                EVENTS AWAITING A DATE
              </h2>
              <p className="editorial-prose text-[14px] sm:text-[15px] text-[#355057] mt-2 leading-[1.6]">
                Confirmed memories and life events whose exact year or day is still being verified stay here until a reliable date can be attached.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => openCreateEvent({ datePrecision: 'unknown' })}
                className="tl-btn-outline inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs rounded-full shrink-0 cursor-pointer min-h-[40px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Undated Event
              </button>
            )}
          </div>

          {undatedEvents.length === 0 ? (
            <p className="font-serif italic text-[15px] text-[#3E5C63] border border-dashed border-[#3E7F8A]/30 rounded-[10px] p-6 bg-[#FAF8F4]/70 text-center">
              There are currently no undated events awaiting placement.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {undatedEvents.map((ev, uIdx) => {
                const cat = getCategoryMeta(ev, appearance);
                const catVars = buildCategoryCssVars(cat.color);
                return (
                  <TimelineSurfacingCard
                    key={ev.id}
                    still={isStill}
                    delayMs={Math.min(uIdx * 50, 150)}
                    className="h-full rounded-[10px]"
                  >
                    <article
                      onClick={() => {
                        setSelectedEvent(ev);
                        setConfirmDeleteSelected(false);
                      }}
                      onMouseEnter={() => setHoveredTraceId(ev.id)}
                      onMouseLeave={() => setHoveredTraceId(null)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedEvent(ev);
                          setConfirmDeleteSelected(false);
                        }
                      }}
                      className="tl-event-card group rounded-[10px] px-5 py-4 sm:px-6 sm:py-5 h-full text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7F8A]"
                      style={catVars as React.CSSProperties}
                    >
                      <p className="font-serif text-[15px] font-medium text-[#2A4248]">
                        Date unknown
                      </p>
                      <p
                        className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium"
                        style={{ color: 'var(--tl-cat-text)' }}
                      >
                        <LifeEventIcon
                          category={ev.category}
                          title={ev.title}
                          iconKey={cat.icon}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                        <span>{cat.label}</span>
                      </p>
                      <h3 className="font-serif text-xl sm:text-2xl text-[#14343C] leading-snug mt-2 group-hover:opacity-85 transition-opacity">
                        {ev.title}
                      </h3>
                      {ev.description && (
                        <p className="mt-2 text-[14px] sm:text-[15px] leading-[1.6] text-[#283F46] line-clamp-3">
                          {ev.description}
                        </p>
                      )}
                      <div className="mt-3.5 pt-2.5 border-t border-[#14343C]/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#3E5C63]">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
                            className="text-xs underline underline-offset-4 cursor-pointer text-[#14343C]"
                          >
                            Assign date
                          </button>
                        )}
                      </div>
                    </article>
                  </TimelineSurfacingCard>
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
                const drawerLocked = isEventBlurred(selectedEvent.id);
                const selectedMeta = getCategoryMeta(selectedEvent, appearance);
                return (
                  <div
                    className="sticky top-0 z-10 flex items-center justify-between gap-2 sm:gap-3 px-4 sm:px-8 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 bg-[#F5F1E9]/95 backdrop-blur-sm border-b border-[#E3DBD0]"
                    style={{ borderTop: `3px solid ${drawerLocked ? '#8B7460' : selectedMeta.color}` }}
                  >
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-medium min-w-0 truncate"
                      style={{ color: drawerLocked ? '#8B7460' : selectedMeta.color }}
                    >
                      {drawerLocked ? (
                        <>
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Locked entry</span>
                        </>
                      ) : (
                        <>
                          <LifeEventIcon
                            category={selectedEvent.category}
                            title={selectedEvent.title}
                            iconKey={selectedMeta.icon}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                          <span className="truncate">{selectedMeta.label}</span>
                        </>
                      )}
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

              {/* Text-Only Narrative & Metadata (masked cleanly if locked) */}
              {isEventBlurred(selectedEvent.id) ? (() => {
                const lockState = getEventLockState(selectedEvent.id);
                return (
                <div className="px-5 py-10 sm:px-8 sm:py-14 flex-1 flex flex-col items-center justify-center text-center space-y-4">
                  <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#EFE9DF] border border-[#8B7460]/35 text-[#8B7460]">
                    <Lock className="w-5 h-5" />
                  </div>
                  <p className="text-[11px] uppercase tracking-[0.15em] text-[#8B7460] font-medium">
                    {lockState.gate?.noticeTitle || 'Close Friends & Relatives Only'}
                  </p>
                  <h2 className="font-serif text-2xl sm:text-3xl text-[#232323]">
                    This timeline entry is locked
                  </h2>
                  <p className="text-sm leading-[1.65] text-[#4E4840] max-w-sm">
                    {lockState.isSectionLock
                      ? 'Entries up through completed higher education remain blurred until verified. Unlocking once reveals the whole timeline for this session.'
                      : lockState.gate?.noticeBody ||
                        'This entry is reserved for close friends and relatives until access is verified.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => openEventUnlockModal(selectedEvent.id, selectedEvent.title)}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 bg-[#445648] text-[#FAF7F2] text-xs sm:text-[13px] rounded-full hover:bg-[#37463A] cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>
                      {lockState.isSectionLock ? 'Unlock whole timeline' : 'Answer question to unlock'}
                    </span>
                  </button>
                </div>
                );
              })() : (
              <div className="px-4 py-4 sm:px-8 sm:py-8 flex-1 space-y-4 sm:space-y-6">
                <ItemAccessGateShell
                  collection="lifeEvents"
                  recordId={selectedEvent.id}
                  defaultToUnlockTabWhenLocked
                >
                <div className="text-center sm:text-left">
                  <p
                    className="font-serif text-[15px] sm:text-base text-[#2A4248] tabular-nums tracking-[0.02em] sm:border-l-2 sm:pl-2.5"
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
                </ItemAccessGateShell>
              </div>
              )}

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

      {/* Close Friends Unlock Dialog (configured via Admin -> Access & Questions) */}
      {unlockModalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={unlockModalTarget.title}
          onClick={() => setUnlockModalTarget(null)}
          className="fixed inset-0 z-[70] bg-[#161512]/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#FAF7F2] border border-[#D8D1C6] text-[#232323] max-h-[90dvh] flex flex-col overflow-hidden rounded-[8px] shadow-2xl"
          >
            <div className="px-4 sm:px-6 py-3.5 border-b border-[#D8D1C6] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-[#8B7460]">
                  Close Friends Verification
                </p>
                <h3 className="font-serif text-lg sm:text-xl truncate">
                  {unlockModalTarget.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setUnlockModalTarget(null)}
                aria-label="Close unlock dialog"
                className="min-w-[34px] min-h-[34px] flex items-center justify-center border border-[#D8D1C6] rounded-[4px] hover:border-[#232323] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 sm:p-5 overflow-y-auto">
              <CloseFriendsGatePanel
                gate={unlockModalTarget.gate}
                payload={unlockModalTarget.payload}
                onUnlocked={() => {
                  const wasSection = unlockModalTarget.isSectionLock;
                  setUnlockModalTarget(null);
                  flashToast(
                    wasSection
                      ? 'Whole timeline unlocked for this session.'
                      : 'Timeline entry unlocked for this session.',
                  );
                }}
                onReturnPublic={() => setUnlockModalTarget(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
