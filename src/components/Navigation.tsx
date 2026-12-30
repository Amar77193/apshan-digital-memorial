import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import type { SectionId } from '../types/memorial';
import type { MenuGroupKey, ResolvedMenuItem } from '../types/visibility';
import { LIVING_WATER_CONFIG, WATER_TIME_PALETTES } from '../lib/livingWaterConfig';
import { getLinkWaterEffect } from '../lib/linkWaterEffects';
import { setLastInkOrigin } from '../lib/inkDropTransition';
import { playWaterDrop } from '../lib/waterSound';
import { disableWaterTilt } from '../lib/waterTiltController';
import { MOBILE_NAV_COLORS, computeActiveLinkScrollLeft } from '../lib/mobileNavTokens';
import { DEFAULT_NAVBAR_SPEED, isValidNavbarSpeedInput } from '../lib/navbarMarquee';
import { fetchNavbarSpeed, NAVBAR_SPEED_UPDATED_EVENT } from '../lib/navbarSettingsService';
import {
  getWaterEngineState,
  registerNavbarElement,
  setWaterPaused,
  subscribeWaterState,
  type LivingWaterEngineState,
} from '../lib/livingWaterEngine';
import { TimeOfDayWaterLayer, useWaterTimeTheme } from './nav/TimeOfDayWaterLayer';
import { MemoryBoatsLayer } from './nav/MemoryBoatsLayer';
import { LinkWaterTouch } from './nav/LinkWaterTouch';
import { TitleWaterReflection } from './nav/TitleWaterReflection';
import { KoiSilhouettesLayer } from './nav/KoiSilhouettesLayer';
import { WaterControlsButton } from './nav/WaterControlsButton';
import { NavbarSpeedControl } from './nav/NavbarSpeedControl';
import { useContinuousNavMarquee } from './nav/useContinuousNavMarquee';

interface NavigationProps {
  activeSection: SectionId;
  onNavigate: (section: SectionId) => void;
  onOpenContribute: () => void;
  darkHeader?: boolean;
  menuItems?: ResolvedMenuItem[];
  showContributeButton?: boolean;
  isAdmin?: boolean;
}

interface RippleBurst {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface DropletMetric {
  left: number;
  width: number;
  height: number;
  top: number;
  visible: boolean;
}

const EMPTY_METRIC: DropletMetric = { left: 0, width: 0, height: 28, top: 0, visible: false };

const MENU_GROUP_TO_DRAWER: Record<
  MenuGroupKey,
  'Essential Views' | 'Saved Records' | 'Memorial Spaces' | 'Reflections & Care'
> = {
  essential: 'Essential Views',
  saved_records: 'Saved Records',
  memorial_spaces: 'Memorial Spaces',
  reflections_care: 'Reflections & Care',
};

const PRIMARY_NAV: { id: SectionId; label: string }[] = [
  { id: 'wall', label: 'Memory Wall' },
  { id: 'timeline', label: 'Life Timeline' },
  { id: 'memories', label: 'Memories' },
  { id: 'media', label: 'Media' },
  { id: 'conversations', label: 'Conversations' },
  { id: 'voices', label: 'Voices' },
  { id: 'garden', label: 'Garden' },
  { id: 'time', label: 'Time' },
  { id: 'search', label: 'Search' },
];

const MOBILE_QUICK_NAV: { id: SectionId; label: string }[] = [
  ...PRIMARY_NAV,
  { id: 'museum', label: 'Museum' },
  { id: 'table', label: 'Table' },
  { id: 'legacy', label: 'Legacy' },
];

export const ALL_SECTIONS: {
  id: SectionId;
  index: string;
  label: string;
  subtitle: string;
  group: 'Essential Views' | 'Saved Records' | 'Memorial Spaces' | 'Reflections & Care';
}[] = [
  { id: 'home', index: '00', label: 'Opening Page', subtitle: 'Main archive overview and doorway', group: 'Essential Views' },
  { id: 'wall', index: '01', label: 'Memory Wall', subtitle: 'Gallery, open canvas, and linked records', group: 'Essential Views' },
  { id: 'timeline', index: '02', label: 'Life Timeline', subtitle: 'Recorded milestones placed in order', group: 'Essential Views' },
  { id: 'search', index: '03', label: 'Search & Discovery', subtitle: 'Find a record or open one at random', group: 'Essential Views' },

  { id: 'conversations', index: '04', label: 'Conversations & Messages', subtitle: 'Messenger, WhatsApp, Viber, Instagram, and SMS', group: 'Saved Records' },
  { id: 'media', index: '05', label: 'Photographs & Videos', subtitle: 'Albums, dated photos, and clips', group: 'Saved Records' },
  { id: 'voices', index: '06', label: 'Voice & Audio', subtitle: 'Spoken recollections and listening room', group: 'Saved Records' },
  { id: 'favorites', index: '07', label: 'Music & Entertainment', subtitle: 'Songs, films, shows, games, and sports', group: 'Saved Records' },
  { id: 'places', index: '08', label: 'Places & Experiences', subtitle: 'Documented places on the map', group: 'Saved Records' },
  { id: 'documents', index: '09', label: 'Personal Documents', subtitle: 'Schools, writings, awards, and keepsakes', group: 'Saved Records' },
  { id: 'people', index: '10', label: 'People & Relationships', subtitle: 'People around them and shared ties', group: 'Saved Records' },
  { id: 'social', index: '11', label: 'Social Media Archive', subtitle: 'Saved posts, captions, and links', group: 'Saved Records' },
  { id: 'links', index: '12', label: 'Shared Links & Footprints', subtitle: 'Saved links and context notes', group: 'Saved Records' },

  { id: 'memories', index: '13', label: 'Memories from Others', subtitle: 'Firsthand accounts from friends and family', group: 'Memorial Spaces' },
  { id: 'museum', index: '14', label: 'The Museum', subtitle: 'Exhibition rooms and personal keepsakes', group: 'Memorial Spaces' },
  { id: 'garden', index: '15', label: 'The Garden We Keep', subtitle: 'Plantings and outdoor dedications', group: 'Memorial Spaces' },
  { id: 'time', index: '16', label: 'The Time That Continues', subtitle: '3D expanding conical spiral of elapsed hours', group: 'Memorial Spaces' },
  { id: 'quilt', index: '17', label: 'Quilt of Memories', subtitle: 'Patches written by those who knew them', group: 'Memorial Spaces' },
  { id: 'table', index: '18', label: 'Table of Memories', subtitle: 'Notes left around a shared table', group: 'Memorial Spaces' },
  { id: 'legacy', index: '19', label: 'The Legacy Project', subtitle: 'Practical acts carried out in their name', group: 'Memorial Spaces' },

  { id: 'reflection', index: '20', label: 'Reflection on Life', subtitle: 'Quiet notes on time, company, and memory', group: 'Reflections & Care' },
  { id: 'remembered', index: '21', label: 'A Life Remembered', subtitle: 'Closing portrait and written summary', group: 'Reflections & Care' },
  { id: 'about', index: '22', label: 'About & Privacy', subtitle: 'Why this archive exists and consent rules', group: 'Reflections & Care' },
  { id: 'contribute', index: '23', label: 'Contribute to the Archive', subtitle: 'Share photos, audio, or records via Google Drive', group: 'Reflections & Care' },
  { id: 'admin', index: '24', label: 'Administrator', subtitle: 'Imports, moderation, and private layer', group: 'Reflections & Care' },
];

const DRAWER_GROUPS: ('Essential Views' | 'Saved Records' | 'Memorial Spaces' | 'Reflections & Care')[] = [
  'Essential Views',
  'Saved Records',
  'Memorial Spaces',
  'Reflections & Care',
];

const WAVE_PATH_FAST = {
  fill: 'M0,5 C120,11 240,1 360,6 C480,11 600,1 720,6 C840,11 960,1 1080,6 C1140,8.5 1170,4 1200,5 L1200,0 L0,0 Z',
  stroke: 'M0,5 C120,11 240,1 360,6 C480,11 600,1 720,6 C840,11 960,1 1080,6 C1140,8.5 1170,4 1200,5',
};

const WAVE_PATH_MID = {
  fill: 'M0,7 C150,2 300,12 450,7 C600,2 750,12 900,7 C1050,2 1125,9 1200,7 L1200,0 L0,0 Z',
  stroke: 'M0,7 C150,2 300,12 450,7 C600,2 750,12 900,7 C1050,2 1125,9 1200,7',
};

const WAVE_PATH_SLOW = {
  fill: 'M0,9 C200,14 400,3 600,9 C800,14 1000,3 1200,9 L1200,0 L0,0 Z',
  stroke: 'M0,9 C200,14 400,3 600,9 C800,14 1000,3 1200,9',
};

function WaveStrip({
  stroke,
  fill,
  path,
}: {
  stroke: string;
  fill: string;
  path: { fill: string; stroke: string };
}) {
  return (
    <svg
      viewBox="0 0 1200 15"
      preserveAspectRatio="none"
      className="w-1/2 h-full shrink-0"
      aria-hidden="true"
    >
      <path d={path.fill} fill={fill} />
      <path
        d={path.stroke}
        fill="none"
        stroke={stroke}
        strokeWidth="1.2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function DropletSeparator({
  isDarkSurface,
  visible,
}: {
  isDarkSurface: boolean;
  visible: boolean;
}) {
  if (!visible) return null;
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center shrink-0 self-center select-none pointer-events-none ${
        isDarkSurface ? 'text-[#C7D8E5]/65' : 'text-[#3E7F8A]/65'
      }`}
    >
      <svg width="7" height="10" viewBox="0 0 8 12" fill="currentColor" aria-hidden="true">
        <path d="M4 0.5C4 0.5 7.5 5 7.5 7.8C7.5 9.85 5.93 11.5 4 11.5C2.07 11.5 0.5 9.85 0.5 7.8C0.5 5 4 0.5 4 0.5Z" />
      </svg>
    </span>
  );
}

export function Navigation({
  activeSection,
  onNavigate,
  onOpenContribute,
  darkHeader = false,
  menuItems,
  showContributeButton = true,
  isAdmin = false,
}: NavigationProps) {
  const uid = useId().replace(/:/g, '');
  const gooFilterId = `water-goo-${uid}`;
  const waterTheme = useWaterTimeTheme();
  const [engineState, setEngineState] = useState<LivingWaterEngineState>(() => getWaterEngineState());

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerFilter, setDrawerFilter] = useState('');
  const [drawerTopPx, setDrawerTopPx] = useState<number>(48);
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 1024px)').matches
      : false,
  );
  const [ripples, setRipples] = useState<RippleBurst[]>([]);
  const [desktopHoverId, setDesktopHoverId] = useState<SectionId | null>(null);
  const [mobileHoverId, setMobileHoverId] = useState<SectionId | null>(null);
  const [desktopDroplet, setDesktopDroplet] = useState<DropletMetric>(EMPTY_METRIC);
  const [mobileDroplet, setMobileDroplet] = useState<DropletMetric>(EMPTY_METRIC);
  const [desktopFade, setDesktopFade] = useState({ left: false, right: false });
  const [mobileFade, setMobileFade] = useState({ left: false, right: false });
  const [linkTouchPulses, setLinkTouchPulses] = useState<Partial<Record<string, number>>>({});
  const [savedSpeed, setSavedSpeed] = useState<number>(DEFAULT_NAVBAR_SPEED);
  const [liveSpeed, setLiveSpeed] = useState<number>(DEFAULT_NAVBAR_SPEED);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tabHidden, setTabHidden] = useState(
    typeof document !== 'undefined' ? document.hidden : false,
  );

  useEffect(() => subscribeWaterState(setEngineState), []);

  useEffect(() => {
    let active = true;
    void fetchNavbarSpeed().then((loaded) => {
      if (!active) return;
      setSavedSpeed(loaded);
      setLiveSpeed(loaded);
    });
    const onSpeedUpdated = (e: Event) => {
      const next = (e as CustomEvent<number>).detail;
      if (isValidNavbarSpeedInput(next)) {
        setSavedSpeed(next);
        setLiveSpeed(next);
      }
    };
    window.addEventListener(NAVBAR_SPEED_UPDATED_EVENT, onSpeedUpdated);
    return () => {
      active = false;
      window.removeEventListener(NAVBAR_SPEED_UPDATED_EVENT, onSpeedUpdated);
    };
  }, []);

  const headerRef = useRef<HTMLElement | null>(null);
  const firstHeaderRowRef = useRef<HTMLDivElement | null>(null);
  const drawerListRef = useRef<HTMLDivElement | null>(null);
  const rippleIdRef = useRef(0);
  const rippleTimersRef = useRef<number[]>([]);
  const touchSeqRef = useRef(0);
  const touchTimersRef = useRef<Map<string, number>>(new Map());
  const reducedMotionRef = useRef(false);
  const justClickedNavRef = useRef(false);

  const desktopScrollRef = useRef<HTMLElement | null>(null);
  const desktopInnerRef = useRef<HTMLDivElement | null>(null);
  const desktopList1Ref = useRef<HTMLDivElement | null>(null);
  const desktopCopyListRef = useRef<HTMLDivElement | null>(null);
  const desktopFirstPrimaryRef = useRef<HTMLButtonElement | null>(null);
  const desktopFirstCopyRef = useRef<HTMLButtonElement | null>(null);
  const desktopBtnRefs = useRef<Partial<Record<SectionId, HTMLButtonElement | null>>>({});

  const mobileScrollRef = useRef<HTMLElement | null>(null);
  const mobileInnerRef = useRef<HTMLDivElement | null>(null);
  const mobileList1Ref = useRef<HTMLDivElement | null>(null);
  const mobileCopyListRef = useRef<HTMLDivElement | null>(null);
  const mobileFirstPrimaryRef = useRef<HTMLButtonElement | null>(null);
  const mobileFirstCopyRef = useRef<HTMLButtonElement | null>(null);
  const mobileBtnRefs = useRef<Partial<Record<SectionId, HTMLButtonElement | null>>>({});

  const primaryItems = menuItems
    ? menuItems
        .filter((m) => m.showDesktop && m.showInPrimaryBar && m.id !== 'home' && m.effectiveAction !== 'hide')
        .map((m) => ({ id: m.id, label: m.shortLabel || m.label, badge: m.effectiveBadge }))
    : PRIMARY_NAV.map((m) => ({ ...m, badge: undefined as string | undefined }));

  const mobileQuickItems = menuItems
    ? menuItems
        .filter((m) => m.showMobile && (m.showInMobileQuickNav || m.showInPrimaryBar) && m.id !== 'home' && m.effectiveAction !== 'hide')
        .map((m) => ({ id: m.id, label: m.shortLabel || m.label, badge: m.effectiveBadge }))
    : MOBILE_QUICK_NAV.map((m) => ({ ...m, badge: undefined as string | undefined }));

  const drawerSections = menuItems
    ? [
        ...menuItems
          .filter((m) => m.effectiveAction !== 'hide')
          .map((m, idx) => ({
            id: m.id,
            index: String(idx).padStart(2, '0'),
            label: m.label,
            subtitle: m.description,
            group: MENU_GROUP_TO_DRAWER[m.group],
            badge: m.effectiveBadge,
          })),
        {
          id: 'admin' as SectionId,
          index: String(menuItems.filter((m) => m.effectiveAction !== 'hide').length).padStart(2, '0'),
          label: 'Administrator',
          subtitle: 'Content control, imports, moderation, and private layer',
          group: 'Reflections & Care' as const,
          badge: undefined as string | undefined,
        },
      ]
    : ALL_SECTIONS.map((s) => ({ ...s, badge: undefined as string | undefined }));

  useEffect(() => {
    return registerNavbarElement(headerRef.current);
  }, []);

  // Track prefers-reduced-motion and tab visibility
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      reducedMotionRef.current = mq.matches;
      setReducedMotion(mq.matches);
    };
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      setTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const syncViewport = () => setIsDesktopViewport(mq.matches);
    syncViewport();
    mq.addEventListener?.('change', syncViewport);
    return () => mq.removeEventListener?.('change', syncViewport);
  }, []);

  const marqueeStopped =
    engineState.paused || reducedMotion || drawerOpen || tabHidden || liveSpeed <= 0;

  const desktopItemSignature = primaryItems.map((i) => `${i.id}:${i.label}:${i.badge ?? ''}`).join('|');
  const mobileItemSignature = mobileQuickItems.map((i) => `${i.id}:${i.label}:${i.badge ?? ''}`).join('|');

  const { canRotate: desktopCanRotate, syncPositionFromDom: syncDesktopMarquee } =
    useContinuousNavMarquee({
      scrollRef: desktopScrollRef,
      list1Ref: desktopList1Ref,
      copyListRef: desktopCopyListRef,
      firstPrimaryBtnRef: desktopFirstPrimaryRef,
      firstCopyBtnRef: desktopFirstCopyRef,
      speedPxPerSec: liveSpeed,
      stopped: marqueeStopped,
      enabled: isDesktopViewport,
      itemSignature: desktopItemSignature,
    });

  const { canRotate: mobileCanRotate, syncPositionFromDom: syncMobileMarquee } =
    useContinuousNavMarquee({
      scrollRef: mobileScrollRef,
      list1Ref: mobileList1Ref,
      copyListRef: mobileCopyListRef,
      firstPrimaryBtnRef: mobileFirstPrimaryRef,
      firstCopyBtnRef: mobileFirstCopyRef,
      speedPxPerSec: liveSpeed,
      stopped: marqueeStopped,
      enabled: !isDesktopViewport,
      itemSignature: mobileItemSignature,
    });

  useEffect(() => {
    const touchTimers = touchTimersRef.current;
    return () => {
      rippleTimersRef.current.forEach((id) => window.clearTimeout(id));
      rippleTimersRef.current = [];
      touchTimers.forEach((id) => window.clearTimeout(id));
      touchTimers.clear();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setDrawerFilter('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;

    const syncTop = () => {
      const bottom =
        firstHeaderRowRef.current?.getBoundingClientRect().bottom ??
        headerRef.current?.getBoundingClientRect().bottom;
      if (typeof bottom === 'number' && bottom > 0) {
        setDrawerTopPx(Math.round(bottom));
      }
    };
    syncTop();
    window.addEventListener('resize', syncTop, { passive: true });
    window.visualViewport?.addEventListener('resize', syncTop, { passive: true });

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const scrollbarGap = window.innerWidth - html.clientWidth;
    const prevBodyPaddingRight = body.style.paddingRight;

    html.style.overscrollBehavior = 'none';
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    if (scrollbarGap > 0) {
      body.style.paddingRight = `${scrollbarGap}px`;
    }

    const blockBackgroundScroll = (e: Event) => {
      const listEl = drawerListRef.current;
      const target = e.target as Node | null;
      if (listEl && target && listEl.contains(target)) {
        return;
      }
      e.preventDefault();
    };

    window.addEventListener('wheel', blockBackgroundScroll, { passive: false });
    window.addEventListener('touchmove', blockBackgroundScroll, { passive: false });

    return () => {
      window.removeEventListener('resize', syncTop);
      window.visualViewport?.removeEventListener('resize', syncTop);
      window.removeEventListener('wheel', blockBackgroundScroll);
      window.removeEventListener('touchmove', blockBackgroundScroll);
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.paddingRight = prevBodyPaddingRight;
    };
  }, [drawerOpen]);

  useEffect(() => {
    const headerEl = headerRef.current;
    return () => {
      disableWaterTilt(headerEl);
    };
  }, []);

  // Measure horizontal scroll fades on active desktop or mobile link row without redundant state churn
  const updateScrollFades = useCallback(() => {
    if (isDesktopViewport) {
      const dEl = desktopScrollRef.current;
      if (dEl) {
        const overflow = dEl.scrollWidth - dEl.clientWidth;
        const left = overflow > 4 && dEl.scrollLeft > 4;
        const right = overflow > 4 && dEl.scrollLeft < overflow - 4;
        setDesktopFade((prev) =>
          prev.left === left && prev.right === right ? prev : { left, right },
        );
      }
      return;
    }

    const mEl = mobileScrollRef.current;
    if (mEl) {
      const overflow = mEl.scrollWidth - mEl.clientWidth;
      const left = overflow > 4 && mEl.scrollLeft > 4;
      const right = overflow > 4 && mEl.scrollLeft < overflow - 4;
      setMobileFade((prev) =>
        prev.left === left && prev.right === right ? prev : { left, right },
      );
    }
  }, [isDesktopViewport]);

  // Measure gooey droplet target for desktop nav
  const desktopTargetId = desktopHoverId ?? activeSection;
  const measureDesktopDroplet = useCallback(() => {
    if (!isDesktopViewport) return;
    const btn = desktopBtnRefs.current[desktopTargetId];
    if (!btn) {
      setDesktopDroplet((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const padX = 10;
    const h = Math.min(Math.max(btn.offsetHeight, 26), 34);
    const nextLeft = Math.max(0, btn.offsetLeft - padX);
    const nextWidth = btn.offsetWidth + padX * 2;
    const nextTop = Math.max(0, (btn.offsetHeight - h) / 2);
    setDesktopDroplet((prev) =>
      prev.visible &&
      prev.left === nextLeft &&
      prev.width === nextWidth &&
      prev.height === h &&
      prev.top === nextTop
        ? prev
        : {
            left: nextLeft,
            width: nextWidth,
            height: h,
            top: nextTop,
            visible: true,
          },
    );
  }, [desktopTargetId, isDesktopViewport]);

  useLayoutEffect(() => {
    measureDesktopDroplet();
  }, [measureDesktopDroplet, primaryItems.length, activeSection]);

  // Measure gooey droplet target for mobile/tablet quick nav
  const mobileTargetId = mobileHoverId ?? activeSection;
  const measureMobileDroplet = useCallback(() => {
    if (isDesktopViewport) return;
    const btn = mobileBtnRefs.current[mobileTargetId];
    if (!btn) {
      setMobileDroplet((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const padX = 8;
    const h = Math.min(Math.max(btn.offsetHeight - 4, 22), 28);
    const nextLeft = Math.max(0, btn.offsetLeft - padX);
    const nextWidth = btn.offsetWidth + padX * 2;
    const nextTop = Math.max(0, btn.offsetTop + (btn.offsetHeight - h) / 2);
    setMobileDroplet((prev) =>
      prev.visible &&
      prev.left === nextLeft &&
      prev.width === nextWidth &&
      prev.height === h &&
      prev.top === nextTop
        ? prev
        : {
            left: nextLeft,
            width: nextWidth,
            height: h,
            top: nextTop,
            visible: true,
          },
    );
  }, [mobileTargetId, isDesktopViewport]);

  useLayoutEffect(() => {
    measureMobileDroplet();
  }, [measureMobileDroplet, mobileQuickItems.length, activeSection]);

  useEffect(() => {
    const activeScrollEl = isDesktopViewport ? desktopScrollRef.current : mobileScrollRef.current;
    const activeInnerEl = isDesktopViewport ? desktopInnerRef.current : mobileInnerRef.current;
    let lastContainerW = activeScrollEl?.clientWidth ?? -1;
    let lastInnerW = activeInnerEl?.scrollWidth ?? -1;

    const syncLayout = () => {
      updateScrollFades();
      measureDesktopDroplet();
      measureMobileDroplet();
    };

    const syncOnWidthChange = () => {
      const nextContainerW = activeScrollEl?.clientWidth ?? -1;
      const nextInnerW = activeInnerEl?.scrollWidth ?? -1;
      if (
        Math.abs(nextContainerW - lastContainerW) < 1 &&
        Math.abs(nextInnerW - lastInnerW) < 1
      ) {
        return;
      }
      lastContainerW = nextContainerW;
      lastInnerW = nextInnerW;
      syncLayout();
    };

    syncLayout();
    activeScrollEl?.addEventListener('scroll', updateScrollFades, { passive: true });
    window.addEventListener('resize', syncOnWidthChange, { passive: true });

    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) syncOnWidthChange();
    });

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncOnWidthChange) : null;
    if (ro) {
      if (activeScrollEl) ro.observe(activeScrollEl);
      if (activeInnerEl) ro.observe(activeInnerEl);
    }

    return () => {
      cancelled = true;
      activeScrollEl?.removeEventListener('scroll', updateScrollFades);
      window.removeEventListener('resize', syncOnWidthChange);
      ro?.disconnect();
    };
  }, [
    isDesktopViewport,
    updateScrollFades,
    measureDesktopDroplet,
    measureMobileDroplet,
    primaryItems.length,
    mobileQuickItems.length,
  ]);

  // Bring an out-of-view active quick-nav link into view without smooth scrolling
  useEffect(() => {
    if (justClickedNavRef.current) {
      justClickedNavRef.current = false;
      syncMobileMarquee();
      syncDesktopMarquee();
      return;
    }
    const container = mobileScrollRef.current;
    const btn = mobileBtnRefs.current[activeSection];
    if (!container || !btn) return;
    const viewLeft = container.scrollLeft;
    const viewRight = viewLeft + container.clientWidth;
    const btnLeft = btn.offsetLeft;
    const btnRight = btnLeft + btn.offsetWidth;
    if (btnLeft >= viewLeft && btnRight <= viewRight) return;
    const targetLeft = computeActiveLinkScrollLeft(
      btn.offsetLeft,
      btn.offsetWidth,
      container.clientWidth,
      container.scrollWidth,
    );
    if (Math.abs(container.scrollLeft - targetLeft) > 2) {
      container.scrollLeft = targetLeft;
      syncMobileMarquee();
    }
  }, [activeSection, mobileQuickItems.length, syncMobileMarquee, syncDesktopMarquee]);

  const spawnRipple = useCallback((clientX: number, clientY: number) => {
    if (reducedMotionRef.current) return;
    const headerEl = headerRef.current;
    if (!headerEl) return;
    const rect = headerEl.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const size = Math.max(120, Math.min(200, Math.round(rect.width * 0.16)));
    const id = ++rippleIdRef.current;

    setRipples((prev) => [...prev.slice(-4), { id, x, y, size }]);
    const timer = window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
      rippleTimersRef.current = rippleTimersRef.current.filter((t) => t !== timer);
    }, 1550);
    rippleTimersRef.current.push(timer);
  }, []);

  const triggerLinkTouch = useCallback(
    (scope: 'd' | 'm', id: SectionId) => {
      if (!LIVING_WATER_CONFIG.linkTouches.enabled) return;
      if (reducedMotionRef.current || engineState.paused) return;
      if (!getLinkWaterEffect(id)) return;

      const key = `${scope}:${id}`;
      const existing = touchTimersRef.current.get(key);
      if (existing !== undefined) {
        window.clearTimeout(existing);
      }

      const nextSeq = ++touchSeqRef.current;
      setLinkTouchPulses((prev) => ({ ...prev, [key]: nextSeq }));

      const timer = window.setTimeout(() => {
        setLinkTouchPulses((prev) => {
          if (prev[key] !== nextSeq) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
        touchTimersRef.current.delete(key);
      }, 920);
      touchTimersRef.current.set(key, timer);
    },
    [engineState.paused],
  );

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    setLastInkOrigin(e.clientX, e.clientY);
    spawnRipple(e.clientX, e.clientY);
  };

  const handleSelect = (id: SectionId, fromNavStrip = false) => {
    justClickedNavRef.current = fromNavStrip;
    playWaterDrop(1);
    setDrawerOpen(false);
    setDrawerFilter('');
    onNavigate(id);
  };

  const openDrawer = () => {
    const bottom =
      firstHeaderRowRef.current?.getBoundingClientRect().bottom ??
      headerRef.current?.getBoundingClientRect().bottom;
    if (typeof bottom === 'number' && bottom > 0) {
      setDrawerTopPx(Math.round(bottom));
    }
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setDrawerFilter('');
  };

  const normalizedFilter = drawerFilter.trim().toLowerCase();
  const filteredGroups = DRAWER_GROUPS.map((group) => ({
    group,
    items: drawerSections.filter(
      (sec) =>
        sec.group === group &&
        (!normalizedFilter ||
          sec.label.toLowerCase().includes(normalizedFilter) ||
          sec.subtitle.toLowerCase().includes(normalizedFilter)),
    ),
  })).filter((g) => g.items.length > 0);

  const palette = WATER_TIME_PALETTES[waterTheme];
  const isDarkSurface = darkHeader || palette.isDark;

  const focusRingClass = isDarkSurface
    ? 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6D6A2] rounded-sm'
    : waterTheme === 'dawn'
      ? 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8A543E] rounded-sm'
      : waterTheme === 'dusk'
        ? 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5D4B73] rounded-sm'
        : 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3E7F8A] rounded-sm';

  const waveFillFast = darkHeader && !palette.isDark ? 'rgba(20, 52, 60, 0.86)' : palette.waveFillFast;
  const waveStrokeFast = darkHeader && !palette.isDark ? 'rgba(221, 237, 236, 0.36)' : palette.waveStrokeFast;
  const waveFillMid = darkHeader && !palette.isDark ? 'rgba(28, 69, 78, 0.62)' : palette.waveFillMid;
  const waveStrokeMid = darkHeader && !palette.isDark ? 'rgba(221, 237, 236, 0.24)' : palette.waveStrokeMid;
  const waveFillSlow = darkHeader && !palette.isDark ? 'rgba(62, 127, 138, 0.28)' : palette.waveFillSlow;
  const waveStrokeSlow = darkHeader && !palette.isDark ? 'rgba(62, 127, 138, 0.34)' : palette.waveStrokeSlow;

  return (
    <>
      {/* Hidden SVG filter powering the isolated gooey water-droplet indicator (text stays sharp) */}
      <svg className="sr-only" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter id={gooFilterId}>
            <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      <header
        ref={headerRef}
        data-dark={isDarkSurface ? 'true' : 'false'}
        data-time={waterTheme}
        data-paused={engineState.paused ? 'true' : 'false'}
        data-lite={engineState.liteMode ? 'true' : 'false'}
        onPointerDown={handleHeaderPointerDown}
        className="water-nav-header pt-safe"
      >
        {/* Feature 1: Cross-fading time-of-day water atmosphere (dawn, day, dusk, night) */}
        <TimeOfDayWaterLayer theme={waterTheme} liteMode={engineState.liteMode} />

        {/* 1. Blurred aqua blobs drifting slowly behind the frosted overlay (18–24s) */}
        <div className="water-blob-layer" aria-hidden="true">
          <div className="water-blob water-blob-1" />
          <div className="water-blob water-blob-2" />
          <div className="water-blob water-blob-3" />
        </div>

        {/* Feature 7: Desktop-only subtle koi silhouettes when marquee rAF is idle (single rAF rule) */}
        {isDesktopViewport && !desktopCanRotate && (
          <KoiSilhouettesLayer
            headerRef={headerRef}
            engineState={engineState}
            darkSurface={isDarkSurface}
          />
        )}

        <div className="water-glass-overlay" aria-hidden="true" />

        {/* Click / touch concentric water ripple layer (3 expanding rings) */}
        <div className="water-ripple-layer" aria-hidden="true">
          {ripples.map((r) => (
            <div key={r.id}>
              {[0, 140, 290].map((delayMs, idx) => (
                <span
                  key={idx}
                  className="water-ripple-ring"
                  style={{
                    left: `${r.x}px`,
                    top: `${r.y}px`,
                    width: `${r.size + idx * 34}px`,
                    height: `${r.size + idx * 34}px`,
                    animationDelay: `${delayMs}ms`,
                  }}
                />
              ))}
            </div>
          ))}
        </div>

        <div ref={firstHeaderRowRef} className="water-nav-top-wrap relative z-10">
          <div className="water-nav-top-wrap-inner">
            <div className="water-nav-top-row max-w-[1320px] mx-auto px-3 sm:px-5 md:px-10 h-[48px] sm:h-[56px] md:h-[64px] flex items-center justify-between gap-2 sm:gap-4 lg:gap-5">
              {/* Zone 1: Header introductory heading and subtitle */}
              <button
                type="button"
                onClick={() => handleSelect('home')}
                className={`water-nav-title-btn font-serif text-left flex-1 lg:flex-initial min-w-0 lg:max-w-[340px] xl:max-w-[420px] cursor-pointer ${focusRingClass}`}
              >
                <span className="water-nav-title-text relative block text-[9.5px] sm:text-[12px] md:text-[13.5px] lg:text-[11.5px] xl:text-[13.5px] leading-[1.15] tracking-[-0.01em] [text-wrap:wrap]">
                  <span className="relative z-10">AN ATTEMPT TO GIVE MEMORIES A PLACE TO REMAIN</span>
                  <TitleWaterReflection
                    text="AN ATTEMPT TO GIVE MEMORIES A PLACE TO REMAIN"
                    liteMode={engineState.liteMode}
                    paused={engineState.paused}
                    reducedMotion={engineState.reducedMotion}
                    darkSurface={isDarkSurface}
                  />
                </span>
                <span
                  className={`water-nav-tagline relative z-10 block font-serif italic text-[7.5px] sm:text-[9.5px] md:text-[10.5px] lg:text-[9.5px] xl:text-[10.5px] leading-[1.2] mt-0.5 ${
                    isDarkSurface ? 'text-[#C7D8E5]' : waterTheme === 'dawn' ? 'text-[#463E3A]' : waterTheme === 'dusk' ? 'text-[#403B4D]' : 'text-[#2B4E56]'
                  }`}
                >
                  A space to preserve the moments, experiences and connections that remain part of a life.
                </span>
              </button>

          {/* Zone 2: Most-used destinations directly in main desktop navigation */}
          <nav
            ref={desktopScrollRef}
            aria-label="Primary navigation"
            data-fade-left={desktopFade.left ? 'true' : 'false'}
            data-fade-right={desktopFade.right ? 'true' : 'false'}
            onMouseLeave={() => setDesktopHoverId(null)}
            className={`hidden lg:flex items-center flex-1 self-stretch ${
              desktopCanRotate ? 'justify-start' : 'justify-center'
            } overflow-x-auto overflow-y-hidden touch-scroll water-nav-desktop-scroll water-scroll-fade [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-w-0 px-1`}
          >
            <div ref={desktopInnerRef} className="relative flex items-start gap-3.5 xl:gap-5 text-[12.5px] xl:text-sm py-2 px-2 w-max">
              {/* Isolated gooey droplet layer — strictly behind text so labels stay sharp */}
              <div
                aria-hidden="true"
                className="water-droplet-goo-wrap"
                style={{ opacity: desktopDroplet.visible ? undefined : 0 }}
              >
                <div className="w-full h-full relative" style={{ filter: `url(#${gooFilterId})` }}>
                  <span
                    className="water-droplet-blob water-droplet-trail"
                    style={{
                      top: `${desktopDroplet.top + 3}px`,
                      height: `${Math.max(22, desktopDroplet.height - 6)}px`,
                      width: `${Math.max(24, desktopDroplet.width - 4)}px`,
                      transform: `translate3d(${desktopDroplet.left + 2}px, 0, 0)`,
                    }}
                  />
                  <span
                    className="water-droplet-blob water-droplet-lead"
                    style={{
                      top: `${desktopDroplet.top + 2}px`,
                      height: `${Math.max(24, desktopDroplet.height - 4)}px`,
                      width: `${desktopDroplet.width}px`,
                      transform: `translate3d(${desktopDroplet.left}px, 0, 0)`,
                    }}
                  />
                </div>
              </div>

              {/* Crisp waterline meniscus beneath active/hovered destination */}
              <span
                aria-hidden="true"
                className="water-droplet-bar"
                style={{
                  width: `${Math.max(0, desktopDroplet.width - 14)}px`,
                  transform: `translate3d(${desktopDroplet.left + 7}px, 0, 0)`,
                  opacity: desktopDroplet.visible ? 0.95 : 0,
                }}
              />

              {/* Primary List */}
              <div
                ref={desktopList1Ref}
                className="flex items-start gap-3.5 xl:gap-5 shrink-0"
              >
                {primaryItems.map((item, idx) => {
                  const active = activeSection === item.id;
                  const touchEffect = getLinkWaterEffect(item.id);
                  const pulseKey = linkTouchPulses[`d:${item.id}`] ?? 0;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        desktopBtnRefs.current[item.id] = el;
                        if (idx === 0) desktopFirstPrimaryRef.current = el;
                      }}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onMouseEnter={() => {
                        setDesktopHoverId(item.id);
                        triggerLinkTouch('d', item.id);
                      }}
                      onFocus={() => {
                        setDesktopHoverId(item.id);
                        triggerLinkTouch('d', item.id);
                      }}
                      onBlur={() => setDesktopHoverId(null)}
                      onPointerDown={() => triggerLinkTouch('d', item.id)}
                      onClick={() => handleSelect(item.id, true)}
                      className={`group relative z-10 py-1.5 inline-flex flex-col items-center leading-tight whitespace-nowrap shrink-0 transition-colors cursor-pointer ${focusRingClass} ${
                        active
                          ? isDarkSurface
                            ? 'text-[#F2F5F8] font-medium'
                            : 'text-[#14343C] font-medium'
                          : isDarkSurface
                            ? 'text-[#C7D8E5] hover:text-[#F2F5F8]'
                            : 'text-[#2B4E56] hover:text-[#14343C]'
                      }`}
                    >
                      {touchEffect && (
                        <LinkWaterTouch effect={touchEffect} label={item.label} pulseKey={pulseKey} />
                      )}
                      <span className="relative z-10">{item.label}</span>
                      {item.badge === 'In Progress' && (
                        <span
                          className={`nav-soon-droplet relative z-10 mt-0.5 ${isDarkSurface ? 'nav-soon-droplet-dark' : ''}`}
                        >
                          soon
                        </span>
                      )}
                    </button>
                  );
                })}
                <DropletSeparator isDarkSurface={isDarkSurface} visible={desktopCanRotate} />
              </div>

              {/* Seamless Duplicate List (visible & active only when overflowing) */}
              <div
                ref={desktopCopyListRef}
                aria-hidden="true"
                className={`${desktopCanRotate ? 'flex' : 'hidden'} items-start gap-3.5 xl:gap-5 shrink-0`}
              >
                {primaryItems.map((item, idx) => {
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={`desktop-copy-${item.id}`}
                      ref={idx === 0 ? desktopFirstCopyRef : undefined}
                      type="button"
                      tabIndex={-1}
                      aria-hidden="true"
                      onClick={() => handleSelect(item.id, true)}
                      className={`group relative z-10 py-1.5 inline-flex flex-col items-center leading-tight whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? isDarkSurface
                            ? 'text-[#F2F5F8] font-medium border-b-2 border-[#DDEDEC]'
                            : 'text-[#14343C] font-medium border-b-2 border-[#3E7F8A]'
                          : isDarkSurface
                            ? 'text-[#C7D8E5] hover:text-[#F2F5F8]'
                            : 'text-[#2B4E56] hover:text-[#14343C]'
                      }`}
                    >
                      <span className="relative z-10">{item.label}</span>
                      {item.badge === 'In Progress' && (
                        <span
                          className={`nav-soon-droplet relative z-10 mt-0.5 ${isDarkSurface ? 'nav-soon-droplet-dark' : ''}`}
                        >
                          soon
                        </span>
                      )}
                    </button>
                  );
                })}
                <DropletSeparator isDarkSurface={isDarkSurface} visible={desktopCanRotate} />
              </div>
            </div>
          </nav>

          {/* Zone 3: Primary action + Full Archive Index trigger */}
          <div className="water-nav-actions flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {showContributeButton && (
              <button
                type="button"
                onClick={onOpenContribute}
                className={`water-contribute-btn water-nav-contribute px-2.5 sm:px-4 min-h-[28px] sm:min-h-[40px] py-1 sm:py-2 text-[9px] sm:text-xs md:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${focusRingClass}`}
              >
                <span className="water-contribute-fill" aria-hidden="true">
                  <span className="water-contribute-crest">
                    <svg viewBox="0 0 240 12" preserveAspectRatio="none" className="w-1/2 h-full shrink-0">
                      <path
                        d="M0,6 C30,12 60,0 90,6 C120,12 150,0 180,6 C210,12 225,2 240,6 L240,12 L0,12 Z"
                        fill="#3E7F8A"
                      />
                    </svg>
                    <svg viewBox="0 0 240 12" preserveAspectRatio="none" className="w-1/2 h-full shrink-0">
                      <path
                        d="M0,6 C30,12 60,0 90,6 C120,12 150,0 180,6 C210,12 225,2 240,6 L240,12 L0,12 Z"
                        fill="#3E7F8A"
                      />
                    </svg>
                  </span>
                </span>
                <span className="relative z-10">Contribute</span>
              </button>
            )}
            <div className="hidden sm:block shrink-0">
              <WaterControlsButton
                headerRef={headerRef}
                engineState={engineState}
                isDarkSurface={isDarkSurface}
                focusRingClass={focusRingClass}
              />
            </div>
            <button
              type="button"
              onClick={() => (drawerOpen ? closeDrawer() : openDrawer())}
              aria-expanded={drawerOpen}
              aria-label="Open full archive index"
              className={`water-nav-menu-btn sm:px-3 sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center sm:gap-1.5 sm:border cursor-pointer ${focusRingClass} ${
                isDarkSurface
                  ? 'sm:border-[#C7D8E5]/28 sm:bg-[#1B424B] text-[#F2F5F8] sm:hover:bg-[#23525E]'
                  : 'sm:border-[#3E7F8A]/28 sm:bg-[#F7F5EF] text-[#14343C] sm:hover:bg-[#DDEDEC]'
              }`}
            >
              <span
                className={`water-nav-menu-face ${
                  isDarkSurface
                    ? 'border-[#C7D8E5]/28 bg-[#1B424B] hover:bg-[#23525E]'
                    : 'border-[#3E7F8A]/28 bg-[#F7F5EF] hover:bg-[#DDEDEC]'
                }`}
              >
                <Menu className="w-[16px] h-[16px] sm:w-4 sm:h-4" strokeWidth={1.6} />
              </span>
              <span className="hidden sm:inline text-xs font-medium whitespace-nowrap">All</span>
            </button>
          </div>
            </div>
          </div>
        </div>

        {/* Mobile & Tablet Direct Quick-Access Strip with pinned All Sections button and continuous rotating lists */}
        <div
          className={`water-nav-mobile-strip relative z-10 lg:hidden h-[36px] min-h-[36px] max-h-[36px] border-t flex items-stretch ${
            isDarkSurface ? 'border-[#C7D8E5]/16' : 'border-[#3E7F8A]/16'
          }`}
        >
          <nav
            ref={mobileScrollRef}
            aria-label="Quick navigation"
            data-fade-left={mobileFade.left ? 'true' : 'false'}
            data-fade-right={mobileFade.right ? 'true' : 'false'}
            onMouseLeave={() => setMobileHoverId(null)}
            className="water-nav-mobile-scroll flex-1 min-w-0 h-full overflow-x-auto overflow-y-hidden touch-scroll water-scroll-fade water-scroll-fade-mobile [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div ref={mobileInnerRef} className="water-nav-mobile-inner relative flex items-stretch gap-3.5 sm:gap-5 px-3 sm:px-5 py-0.5 w-max sm:mx-auto">
              {/* Isolated gooey droplet indicator strictly behind sharp mobile nav text */}
              <div
                aria-hidden="true"
                className="water-droplet-goo-wrap"
                style={{ opacity: mobileDroplet.visible ? undefined : 0 }}
              >
                <div className="w-full h-full relative" style={{ filter: `url(#${gooFilterId})` }}>
                  <span
                    className="water-droplet-blob water-droplet-trail"
                    style={{
                      top: `${mobileDroplet.top + 3}px`,
                      height: `${Math.max(18, mobileDroplet.height - 6)}px`,
                      width: `${Math.max(20, mobileDroplet.width - 4)}px`,
                      transform: `translate3d(${mobileDroplet.left + 2}px, 0, 0)`,
                    }}
                  />
                  <span
                    className="water-droplet-blob water-droplet-lead"
                    style={{
                      top: `${mobileDroplet.top + 2}px`,
                      height: `${Math.max(20, mobileDroplet.height - 4)}px`,
                      width: `${mobileDroplet.width}px`,
                      transform: `translate3d(${mobileDroplet.left}px, 0, 0)`,
                    }}
                  />
                </div>
              </div>

              <span
                aria-hidden="true"
                className="water-droplet-bar"
                style={{
                  width: `${Math.max(0, mobileDroplet.width - 10)}px`,
                  transform: `translate3d(${mobileDroplet.left + 5}px, 0, 0)`,
                  opacity: mobileDroplet.visible ? 0.95 : 0,
                }}
              />

              {/* List 1 */}
              <div
                ref={mobileList1Ref}
                data-nav-list="primary"
                className="flex items-stretch gap-3.5 sm:gap-5 shrink-0"
              >
                {mobileQuickItems.map((item, idx) => {
                  const active = activeSection === item.id;
                  const isSoon = item.badge === 'In Progress';
                  const soonPalette = MOBILE_NAV_COLORS[isDarkSurface ? 'dark' : 'light'];
                  const touchEffect = getLinkWaterEffect(item.id);
                  const pulseKey = linkTouchPulses[`m:${item.id}`] ?? 0;
                  return (
                    <button
                      key={`mobile-${item.id}`}
                      ref={(el) => {
                        mobileBtnRefs.current[item.id] = el;
                        if (idx === 0) mobileFirstPrimaryRef.current = el;
                      }}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onMouseEnter={() => {
                        setMobileHoverId(item.id);
                        triggerLinkTouch('m', item.id);
                      }}
                      onFocus={() => {
                        setMobileHoverId(item.id);
                        triggerLinkTouch('m', item.id);
                      }}
                      onBlur={() => setMobileHoverId(null)}
                      onPointerDown={() => {
                        setMobileHoverId(item.id);
                        triggerLinkTouch('m', item.id);
                      }}
                      onClick={() => handleSelect(item.id, true)}
                      style={
                        isSoon
                          ? ({
                              '--nav-soon-color': active ? soonPalette.soonActive : soonPalette.soonInactive,
                              '--nav-soon-active-color': soonPalette.soonActive,
                            } as React.CSSProperties)
                          : undefined
                      }
                      className={`water-nav-mobile-link group relative z-10 py-1.5 sm:py-2 inline-flex flex-col items-center justify-start leading-tight text-[10px] sm:text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${focusRingClass} ${
                        isSoon ? 'water-nav-link-soon' : ''
                      } ${
                        active
                          ? isDarkSurface
                            ? 'text-[#F2F5F8] font-medium'
                            : 'text-[#14343C] font-medium'
                          : isDarkSurface
                            ? 'text-[#C7D8E5] hover:text-[#F2F5F8]'
                            : 'text-[#2B4E56] hover:text-[#14343C]'
                      }`}
                    >
                      {touchEffect && (
                        <LinkWaterTouch effect={touchEffect} label={item.label} pulseKey={pulseKey} />
                      )}
                      <span className="relative z-10">{item.label}</span>
                      {isSoon && (
                        <>
                          <span
                            aria-hidden="true"
                            className="sm:hidden relative z-10 w-[5px] h-[5px] rounded-full bg-current opacity-85 shrink-0"
                          />
                          <span className="sr-only sm:hidden">, coming soon</span>
                          <span
                            className={`hidden sm:inline-flex nav-soon-droplet relative z-10 mt-0.5 text-[7.5px] ${isDarkSurface ? 'nav-soon-droplet-dark' : ''}`}
                          >
                            soon
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
                <DropletSeparator isDarkSurface={isDarkSurface} visible={mobileCanRotate} />
              </div>

              {/* List 2 (visual clickable copy — aria-hidden & tabindex=-1, hidden when List 1 fits) */}
              <div
                ref={mobileCopyListRef}
                data-nav-list="copy"
                aria-hidden="true"
                className={`${mobileCanRotate ? 'flex' : 'hidden'} items-stretch gap-3.5 sm:gap-5 shrink-0`}
              >
                {mobileQuickItems.map((item, idx) => {
                  const active = activeSection === item.id;
                  const isSoon = item.badge === 'In Progress';
                  const soonPalette = MOBILE_NAV_COLORS[isDarkSurface ? 'dark' : 'light'];
                  return (
                    <button
                      key={`mobile-copy-${item.id}`}
                      ref={idx === 0 ? mobileFirstCopyRef : undefined}
                      type="button"
                      tabIndex={-1}
                      aria-hidden="true"
                      onClick={() => handleSelect(item.id, true)}
                      style={
                        isSoon
                          ? ({
                              '--nav-soon-color': active ? soonPalette.soonActive : soonPalette.soonInactive,
                              '--nav-soon-active-color': soonPalette.soonActive,
                            } as React.CSSProperties)
                          : undefined
                      }
                      className={`water-nav-mobile-link group relative z-10 py-1.5 sm:py-2 inline-flex flex-col items-center justify-start leading-tight text-[10px] sm:text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isSoon ? 'water-nav-link-soon' : ''
                      } ${
                        active
                          ? isDarkSurface
                            ? 'text-[#F2F5F8] font-medium border-b-2 border-[#DDEDEC]'
                            : 'text-[#14343C] font-medium border-b-2 border-[#3E7F8A]'
                          : isDarkSurface
                            ? 'text-[#C7D8E5] hover:text-[#F2F5F8]'
                            : 'text-[#2B4E56] hover:text-[#14343C]'
                      }`}
                    >
                      <span className="relative z-10">{item.label}</span>
                      {isSoon && (
                        <>
                          <span
                            aria-hidden="true"
                            className="sm:hidden relative z-10 w-[5px] h-[5px] rounded-full bg-current opacity-85 shrink-0"
                          />
                          <span
                            className={`hidden sm:inline-flex nav-soon-droplet relative z-10 mt-0.5 text-[7.5px] ${isDarkSurface ? 'nav-soon-droplet-dark' : ''}`}
                          >
                            soon
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
                <DropletSeparator isDarkSurface={isDarkSurface} visible={mobileCanRotate} />
              </div>
            </div>
          </nav>

          {/* Pinned right outside scroll container with solid opaque backing so links never bleed or clip */}
          <div
            className={`water-nav-pinned-all flex-none flex items-center pl-[10px] pr-[12px] sm:pr-5 border-l relative z-20 ${
              isDarkSurface
                ? 'border-[#C7D8E5]/16 bg-[#14343C]'
                : waterTheme === 'dawn'
                  ? 'border-[#3E7F8A]/14 bg-[#FBF3EA]'
                  : waterTheme === 'dusk'
                    ? 'border-[#3E7F8A]/14 bg-[#F2E8EC]'
                    : 'border-[#3E7F8A]/14 bg-[#F7F5EF]'
            }`}
          >
            <button
              type="button"
              onClick={openDrawer}
              data-testid="nav-all-sections-btn"
              className={`water-nav-mobile-link relative z-10 inline-flex items-center justify-center leading-tight text-[13px] sm:text-xs whitespace-nowrap shrink-0 cursor-pointer font-medium ${focusRingClass} ${
                isDarkSurface ? 'text-[#C7D8E5] hover:text-[#F2F5F8]' : 'text-[#3E7F8A] hover:text-[#14343C]'
              }`}
            >
              <span className="water-nav-all-full">All Sections ({drawerSections.length})</span>
              <span className="water-nav-all-compact">All ({drawerSections.length})</span>
            </button>
          </div>
        </div>

        {/* 2. Three seamless SVG waves along the bottom edge (7s, 11s, 17s) */}
        <div className="water-wave-edge" aria-hidden="true">
          <div className="water-wave-track water-wave-track-17">
            <WaveStrip stroke={waveStrokeSlow} fill={waveFillSlow} path={WAVE_PATH_SLOW} />
            <WaveStrip stroke={waveStrokeSlow} fill={waveFillSlow} path={WAVE_PATH_SLOW} />
          </div>
          <div className="water-wave-track water-wave-track-11">
            <WaveStrip stroke={waveStrokeMid} fill={waveFillMid} path={WAVE_PATH_MID} />
            <WaveStrip stroke={waveStrokeMid} fill={waveFillMid} path={WAVE_PATH_MID} />
          </div>
          <div className="water-wave-track water-wave-track-7">
            <WaveStrip stroke={waveStrokeFast} fill={waveFillFast} path={WAVE_PATH_FAST} />
            <WaveStrip stroke={waveStrokeFast} fill={waveFillFast} path={WAVE_PATH_FAST} />
          </div>
        </div>

        {/* Feature 2: Floating paper boats (or glowing diyos at night) gliding across the waves */}
        <MemoryBoatsLayer darkSurface={isDarkSurface} />

        {/* Admin-only floating Speed button & overlay panel anchored below the link row on the right */}
        {isAdmin && (
          <div className="pointer-events-none absolute right-[12px] sm:right-5 md:right-10 top-[calc(100%+10px)] z-30">
            <div className="pointer-events-auto">
              <NavbarSpeedControl
                savedSpeed={savedSpeed}
                liveSpeed={liveSpeed}
                isDarkSurface={isDarkSurface}
                motionPausedNotice={
                  reducedMotion
                    ? 'Reduced motion is enabled on this device — link rotation stays still.'
                    : engineState.paused
                      ? 'Motion is paused on this device — resume water motion to see rotation.'
                      : null
                }
                focusRingClass={focusRingClass}
                onLiveSpeedChange={setLiveSpeed}
                onSpeedSaved={setSavedSpeed}
                onRequestAdminLogin={() => onNavigate('admin')}
              />
            </div>
          </div>
        )}
      </header>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {drawerOpen && (
              <>
                <motion.div
                  key="archive-index-backdrop"
                  initial={{ opacity: reducedMotion ? 1 : 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: reducedMotion ? 1 : 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.16 }}
                  style={{ top: `${drawerTopPx}px` }}
                  className="fixed left-0 right-0 bottom-0 z-[70] bg-[#14343C]/20 overscroll-contain"
                  onClick={closeDrawer}
                  data-testid="archive-index-overlay"
                />

                <motion.aside
                  key="archive-index-panel"
                  initial={reducedMotion ? { x: 0, opacity: 1 } : { x: '100%' }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={reducedMotion ? { x: 0, opacity: 0 } : { x: '100%' }}
                  transition={{ duration: reducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
                  style={{ top: `${drawerTopPx}px` }}
                  onClick={(e) => e.stopPropagation()}
                  aria-label="Memorial directory"
                  data-testid="archive-index-panel"
                  className="fixed right-0 bottom-0 z-[71] w-[min(68vw,260px)] rounded-tl-[14px] bg-[#F7F5EF] text-[#14343C] border-t border-l border-[#3E7F8A]/22 shadow-[0_18px_42px_-12px_rgba(20,52,60,0.28),-6px_0_24px_-8px_rgba(20,52,60,0.14)] flex flex-col overflow-hidden"
                >
                  <div className="h-[40px] min-h-[40px] px-3 border-b border-[#D8D1C6] flex items-center justify-between shrink-0">
                    <span className="font-serif text-[16px] leading-none text-left">Archive Index</span>
                    <button
                      type="button"
                      onClick={closeDrawer}
                      aria-label="Close directory"
                      className="w-[36px] h-[36px] -mr-1.5 flex items-center justify-center rounded-md hover:bg-[#DDEDEC]/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3E7F8A]"
                    >
                      <X className="w-[17px] h-[17px]" strokeWidth={1.6} />
                    </button>
                  </div>

                  <div className="px-3 py-2 border-b border-[#E4DDD1] bg-[#EFECE5] shrink-0 space-y-1.5">
                    <input
                      type="search"
                      value={drawerFilter}
                      onChange={(e) => setDrawerFilter(e.target.value)}
                      placeholder="Find any section..."
                      aria-label="Find a section in directory"
                      className="water-drawer-search w-full h-[36px] min-h-[36px] bg-[#F7F5EF] border border-[#3E7F8A]/25 rounded-[6px] px-2.5 text-[13px] text-[#14343C] placeholder:text-[#5E767C] focus:border-[#3E7F8A] focus:outline-none text-left"
                    />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!engineState.paused}
                      onClick={() => setWaterPaused(!engineState.paused)}
                      className={`w-full h-[28px] min-h-[28px] px-0.5 flex items-center justify-between gap-2 text-left text-[13px] text-[#14343C] cursor-pointer ${focusRingClass}`}
                    >
                      <span className="font-normal">Water motion</span>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex items-center w-[32px] h-[18px] rounded-full shrink-0 transition-colors duration-150 ${
                          engineState.paused ? 'bg-[#B9C5C7]' : 'bg-[#14343C]'
                        }`}
                      >
                        <span
                          className={`inline-block w-[14px] h-[14px] rounded-full bg-[#F7F5EF] shadow-sm transition-transform duration-150 ${
                            engineState.paused ? 'translate-x-[2px]' : 'translate-x-[16px]'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  <div
                    ref={drawerListRef}
                    data-testid="archive-index-list"
                    style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
                    className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-scroll"
                  >
                    {filteredGroups.length === 0 ? (
                      <p className="px-3 py-6 text-center text-[13px] text-[#4F686F]">
                        No section matches “{drawerFilter}”.
                      </p>
                    ) : (
                      filteredGroups.map(({ group, items }, groupIdx) => (
                        <div key={group} className={groupIdx === 0 ? 'pt-1.5' : 'pt-2.5'}>
                          <div className="px-3 pb-1 text-[11px] uppercase tracking-[0.1em] text-[#3E7F8A] font-medium text-left">
                            {group}
                          </div>
                          <div className="flex flex-col divide-y divide-[#E4DDD1] border-t border-b border-[#E4DDD1]">
                            {items.map((sec) => {
                              const isActive = activeSection === sec.id;
                              return (
                                <button
                                  key={sec.id}
                                  type="button"
                                  onClick={() => handleSelect(sec.id)}
                                  className={`w-full h-[40px] min-h-[40px] px-3 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#3E7F8A] ${
                                    isActive
                                      ? 'bg-[#DDEDEC]/60 text-[#14343C] font-medium'
                                      : 'bg-transparent text-[#14343C] hover:bg-[#DDEDEC]/35'
                                  }`}
                                >
                                  <span className="font-serif text-[14px] leading-tight truncate">
                                    {sec.label}
                                  </span>
                                  {sec.badge === 'In Progress' && (
                                    <span className="shrink-0 text-[11px] font-sans font-normal lowercase text-[#5A757C]/80">
                                      soon
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}

                    <p className="px-3 py-3 text-[11px] leading-snug text-[#4F686F] text-left">
                      Visitors may explore freely without an account. All public contributions pass moderation before appearing in the archive.
                    </p>
                  </div>
                </motion.aside>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}

