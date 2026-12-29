import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { ChevronDown, Menu } from 'lucide-react';
import type { SectionId } from '../types/memorial';
import type { ResolvedMenuItem } from '../types/visibility';
import {
  ALL_SECTIONS,
  MENU_GROUP_TO_DRAWER,
  MOBILE_QUICK_NAV,
  PRIMARY_NAV,
  type DrawerSectionItem,
} from './nav/navMeta';
import { LiquidNavItem } from './nav/LiquidNavItem';
import { LiquidDropdownPanel } from './nav/LiquidDropdownPanel';
import { LiquidMobilePanel } from './nav/LiquidMobilePanel';

export { ALL_SECTIONS };

interface NavigationProps {
  activeSection: SectionId;
  onNavigate: (section: SectionId) => void;
  onOpenContribute: () => void;
  darkHeader?: boolean;
  menuItems?: ResolvedMenuItem[];
  showContributeButton?: boolean;
}

interface IndicatorBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function Navigation({
  activeSection,
  onNavigate,
  onOpenContribute,
  darkHeader = false,
  menuItems,
  showContributeButton = true,
}: NavigationProps) {
  const prefersReduced = useReducedMotion();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [scrollingDown, setScrollingDown] = useState(false);
  const [hoveredId, setHoveredId] = useState<SectionId | null>(null);
  const [activeRippleKey, setActiveRippleKey] = useState(0);
  const [hasActiveRect, setHasActiveRect] = useState(false);
  const [hoverRect, setHoverRect] = useState<IndicatorBox | null>(null);

  const headerRef = useRef<HTMLElement | null>(null);
  const navTrackRef = useRef<HTMLElement | null>(null);
  const dropdownWrapperRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Partial<Record<SectionId, HTMLButtonElement | null>>>({});
  const lastScrollYRef = useRef(0);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const pointerRafRef = useRef<number | null>(null);
  const prevActiveIdRef = useRef<SectionId>(activeSection);
  const hasActiveRectRef = useRef(false);

  // Leading droplet springs (snappier front edge)
  const rawLeft = useMotionValue(0);
  const rawTop = useMotionValue(0);
  const rawWidth = useMotionValue(0);
  const rawHeight = useMotionValue(0);

  const leadLeft = useSpring(rawLeft, { stiffness: 390, damping: 32, mass: 0.55 });
  const leadTop = useSpring(rawTop, { stiffness: 420, damping: 34, mass: 0.5 });
  const leadWidth = useSpring(rawWidth, { stiffness: 360, damping: 30, mass: 0.6 });
  const leadHeight = useSpring(rawHeight, { stiffness: 420, damping: 34, mass: 0.5 });

  // Trailing fluid droplet springs (slightly softer for organic liquid stretching)
  const trailLeft = useSpring(rawLeft, { stiffness: 215, damping: 24, mass: 0.9 });
  const trailWidth = useSpring(rawWidth, { stiffness: 200, damping: 22, mass: 0.9 });

  // Central visibility resolution (never hardcodes public pages when menuItems is supplied)
  const primaryItems = useMemo(() => {
    const resolved = menuItems
      ? menuItems
          .filter(
            (m) =>
              m.showDesktop &&
              m.showInPrimaryBar &&
              m.id !== 'home' &&
              m.effectiveAction !== 'hide',
          )
          .map((m) => ({
            id: m.id,
            label: m.shortLabel || m.label,
            badge: m.effectiveBadge,
          }))
      : PRIMARY_NAV.map((m) => ({ ...m, badge: undefined as string | undefined }));
    return resolved;
  }, [menuItems]);

  const mobileQuickItems = useMemo(() => {
    return menuItems
      ? menuItems
          .filter(
            (m) =>
              m.showMobile &&
              (m.showInMobileQuickNav || m.showInPrimaryBar) &&
              m.id !== 'home' &&
              m.effectiveAction !== 'hide',
          )
          .map((m) => ({
            id: m.id,
            label: m.shortLabel || m.label,
            badge: m.effectiveBadge,
          }))
      : MOBILE_QUICK_NAV.map((m) => ({ ...m, badge: undefined as string | undefined }));
  }, [menuItems]);

  const drawerSections: DrawerSectionItem[] = useMemo(() => {
    if (!menuItems) {
      return ALL_SECTIONS.map((s) => ({ ...s }));
    }
    const visibleItems = menuItems.filter((m) => m.effectiveAction !== 'hide');
    return [
      ...visibleItems.map((m, idx) => ({
        id: m.id,
        index: String(idx).padStart(2, '0'),
        label: m.label,
        subtitle: m.description,
        group: MENU_GROUP_TO_DRAWER[m.group],
        badge: m.effectiveBadge,
        effectiveAction: m.effectiveAction,
      })),
      {
        id: 'admin' as SectionId,
        index: String(visibleItems.length).padStart(2, '0'),
        label: 'Administrator',
        subtitle: 'Content control, imports, moderation, and private layer',
        group: 'Reflections & Care' as const,
      },
    ];
  }, [menuItems]);

  const registerItemRef = useCallback((id: SectionId, el: HTMLButtonElement | null) => {
    itemRefs.current[id] = el;
  }, []);

  // Measure active item inside desktop nav track and move shared fluid indicator
  const syncActiveIndicator = useCallback(
    (animateRipple = false) => {
      const btn = itemRefs.current[activeSection];
      const track = navTrackRef.current;
      if (!btn || !track || !track.contains(btn)) {
        if (hasActiveRectRef.current) {
          hasActiveRectRef.current = false;
          setHasActiveRect(false);
        }
        return;
      }
      const nextLeft = btn.offsetLeft;
      const nextTop = btn.offsetTop;
      const nextWidth = btn.offsetWidth;
      const nextHeight = btn.offsetHeight;

      if (!hasActiveRectRef.current || prefersReduced) {
        leadLeft.jump(nextLeft);
        leadTop.jump(nextTop);
        leadWidth.jump(nextWidth);
        leadHeight.jump(nextHeight);
        trailLeft.jump(nextLeft);
        trailWidth.jump(nextWidth);
      }

      rawLeft.set(nextLeft);
      rawTop.set(nextTop);
      rawWidth.set(nextWidth);
      rawHeight.set(nextHeight);
      if (!hasActiveRectRef.current) {
        hasActiveRectRef.current = true;
        setHasActiveRect(true);
      }

      if (animateRipple && !prefersReduced) {
        setActiveRippleKey((k) => k + 1);
      }
    },
    [
      activeSection,
      leadHeight,
      leadLeft,
      leadTop,
      leadWidth,
      prefersReduced,
      rawHeight,
      rawLeft,
      rawTop,
      rawWidth,
      trailLeft,
      trailWidth,
    ],
  );

  // Update active indicator when route, items, or compact state changes
  useEffect(() => {
    const changed = prevActiveIdRef.current !== activeSection;
    prevActiveIdRef.current = activeSection;
    const raf = window.requestAnimationFrame(() => syncActiveIndicator(changed));
    return () => window.cancelAnimationFrame(raf);
  }, [activeSection, primaryItems, scrolled, syncActiveIndicator]);

  // Keep fluid indicator aligned on resize / font load
  useEffect(() => {
    const track = navTrackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncActiveIndicator(false);
    });
    observer.observe(track);
    Object.values(itemRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [primaryItems, syncActiveIndicator]);

  // Update shared hover droplet
  useEffect(() => {
    if (!hoveredId || hoveredId === activeSection) {
      setHoverRect(null);
      return;
    }
    const btn = itemRefs.current[hoveredId];
    if (!btn) {
      setHoverRect(null);
      return;
    }
    setHoverRect({
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight,
    });
  }, [hoveredId, activeSection, scrolled]);

  // Scroll-responsive floating header compaction (hysteresis + scroll direction)
  useEffect(() => {
    let rafId: number | null = null;

    const updateScroll = () => {
      rafId = null;
      const y = window.scrollY;
      const delta = y - lastScrollYRef.current;

      setScrolled((prev) => (prev ? y > 18 : y > 44));
      if (y <= 32) {
        setScrollingDown(false);
      } else if (delta > 6) {
        setScrollingDown(true);
      } else if (delta < -6) {
        setScrollingDown(false);
      }
      lastScrollYRef.current = y;
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Close dropdown / mobile menu on Escape or outside click
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setMobileMenuOpen(false);
        setFilterText('');
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        dropdownOpen &&
        dropdownWrapperRef.current &&
        !dropdownWrapperRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
        setFilterText('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [dropdownOpen]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current !== null) window.clearTimeout(hoverCloseTimerRef.current);
      if (pointerRafRef.current !== null) window.cancelAnimationFrame(pointerRafRef.current);
    };
  }, []);

  // Subtle cursor-responsive glass specular highlight (CSS variables only — zero re-renders)
  const handleHeaderPointerMove = (e: ReactMouseEvent<HTMLElement>) => {
    if (prefersReduced || !headerRef.current) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (pointerRafRef.current !== null) return;
    pointerRafRef.current = window.requestAnimationFrame(() => {
      pointerRafRef.current = null;
      const el = headerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const px = ((clientX - rect.left) / rect.width) * 100;
      const py = ((clientY - rect.top) / rect.height) * 100;
      el.style.setProperty('--liquid-mx', `${px.toFixed(1)}%`);
      el.style.setProperty('--liquid-my', `${py.toFixed(1)}%`);
    });
  };

  const handleHeaderPointerLeave = () => {
    if (!headerRef.current) return;
    headerRef.current.style.setProperty('--liquid-mx', '50%');
    headerRef.current.style.setProperty('--liquid-my', '0%');
  };

  const openDropdownWithHover = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setDropdownOpen(true);
  };

  const scheduleDropdownClose = () => {
    if (hoverCloseTimerRef.current !== null) window.clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setDropdownOpen(false);
    }, 180);
  };

  const handleSelect = (id: SectionId) => {
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    setFilterText('');
    setHoveredId(null);
    onNavigate(id);
  };

  const handlePrimaryKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (primaryItems.length === 0) return;
    const buttons = primaryItems
      .map((item) => itemRefs.current[item.id])
      .filter((el): el is HTMLButtonElement => Boolean(el));
    const idx = buttons.findIndex((el) => el === document.activeElement);
    if (idx === -1) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      buttons[(idx + 1) % buttons.length]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      buttons[(idx - 1 + buttons.length) % buttons.length]?.focus();
    }
  };

  const compact = scrolled && scrollingDown;
  const collapseMobileQuick = scrolled && scrollingDown && !mobileMenuOpen;

  return (
    <>
      <div
        className={`sticky top-0 z-40 transition-[padding] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          scrolled
            ? 'px-[8px] sm:px-3 md:px-5 pt-[max(6px,env(safe-area-inset-top))] sm:pt-[max(8px,env(safe-area-inset-top))]'
            : 'px-0 pt-safe'
        }`}
      >
        <header
          ref={headerRef}
          onMouseMove={handleHeaderPointerMove}
          onMouseLeave={handleHeaderPointerLeave}
          className={`liquid-nav-shell relative mx-auto max-w-[1380px] border transition-[border-radius,box-shadow,background-color,border-color,max-width] duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            darkHeader ? 'liquid-nav-shell-dark text-[#F5F1E9]' : 'text-[#232323]'
          } ${
            scrolled
              ? 'rounded-2xl max-w-[1300px] liquid-nav-floating'
              : 'rounded-none max-w-full border-x-0 border-t-0'
          }`}
        >
          {/* Traveling perimeter light border */}
          <span
            aria-hidden="true"
            className={`liquid-border-ring pointer-events-none absolute inset-0 transition-opacity duration-300 ${
              scrolled ? 'rounded-2xl opacity-85' : 'rounded-none opacity-30'
            } ${darkHeader ? 'liquid-border-ring-dark' : ''}`}
          />

          {/* Flowing internal liquid light caustics + cursor-responsive sheen */}
          <span
            aria-hidden="true"
            className={`liquid-light-field pointer-events-none absolute inset-0 overflow-hidden ${
              scrolled ? 'rounded-2xl' : 'rounded-none'
            } ${darkHeader ? 'liquid-light-field-dark' : ''}`}
          />

          {/* Top dynamic gradient hairline ribbon */}
          <span
            aria-hidden="true"
            className={`header-accent-ribbon pointer-events-none absolute top-0 left-0 right-0 h-[2px] ${
              scrolled ? 'rounded-t-2xl opacity-85' : 'opacity-100'
            } transition-opacity duration-300`}
          />

          {/* Main row: Brand | Shared Fluid Primary Nav | Actions */}
          <div
            className={`relative z-10 max-w-[1320px] mx-auto px-[12px] sm:px-5 md:px-7 flex items-center justify-between gap-[10px] sm:gap-4 transition-[padding,min-height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              compact
                ? 'pt-[8px] pb-[6px] min-h-[44px] md:py-0 md:h-[54px]'
                : 'pt-[11px] pb-[9px] min-h-[54px] md:py-0 md:h-[68px]'
            }`}
          >
            {/* Zone 1: Brand identity (returns home) */}
            <button
              type="button"
              onClick={() => handleSelect('home')}
              className="group relative font-serif text-left min-w-0 flex-1 max-w-[248px] sm:max-w-[360px] lg:flex-none lg:max-w-[215px] xl:max-w-[330px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#057CEB]/50 rounded-md cursor-pointer"
            >
              <span
                className={`block leading-[1.2] tracking-[-0.01em] text-balance header-title-dynamic transition-[font-size] duration-300 ${
                  darkHeader ? 'header-title-dynamic-dark' : ''
                } ${
                  compact
                    ? 'text-[9px] sm:text-[11px] lg:text-[10.5px] xl:text-[12.5px]'
                    : 'text-[9.5px] sm:text-[12px] lg:text-[11px] xl:text-[13px]'
                }`}
              >
                AN ATTEMPT TO GIVE MEMORIES A PLACE TO REMAIN
              </span>
              <span
                className={`block font-serif italic leading-[1.24] mt-[2px] header-subtitle-dynamic transition-[opacity,max-height] duration-250 overflow-hidden ${
                  darkHeader ? 'header-subtitle-dynamic-dark' : ''
                } ${
                  compact
                    ? 'text-[7.5px] sm:text-[8.5px] max-h-0 opacity-0 md:max-h-[16px] md:opacity-80'
                    : 'text-[7.5px] sm:text-[9.5px] lg:text-[8.5px] xl:text-[10px] max-h-[30px] opacity-100'
                }`}
              >
                A space to preserve the moments, experiences and connections that remain part of a life.
              </span>
              <span
                aria-hidden="true"
                className="header-title-underline block mt-[3px] h-[1.5px] w-[46px] sm:w-[88px] rounded-full group-hover:w-full"
              />
            </button>

            {/* Zone 2: Desktop Shared Fluid Liquid Navigation Track */}
            <nav
              ref={navTrackRef}
              aria-label="Primary navigation"
              onKeyDown={handlePrimaryKeyDown}
              onMouseLeave={() => setHoveredId(null)}
              className={`hidden lg:flex items-center gap-0.5 xl:gap-1 p-1 rounded-full relative min-w-0 shrink-0 transition-colors duration-200 ${
                darkHeader
                  ? 'bg-[#F5F1E9]/[0.04] border border-[#F5F1E9]/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                  : 'bg-[#232323]/[0.032] border border-[#232323]/[0.06] shadow-[inset_0_1px_1px_rgba(255,255,255,0.65)]'
              }`}
            >
              {/* Trailing liquid tail (stretches behind the leading active droplet during movement) */}
              {hasActiveRect && !prefersReduced && (
                <motion.span
                  aria-hidden="true"
                  style={{
                    left: trailLeft,
                    top: leadTop,
                    width: trailWidth,
                    height: leadHeight,
                  }}
                  className={`pointer-events-none absolute rounded-full ${
                    darkHeader
                      ? 'bg-[#057CEB]/18 blur-[2px]'
                      : 'bg-[#057CEB]/14 blur-[1.5px]'
                  }`}
                />
              )}

              {/* Primary shared morphing liquid active indicator */}
              {hasActiveRect && (
                <motion.span
                  aria-hidden="true"
                  style={{
                    left: leadLeft,
                    top: leadTop,
                    width: leadWidth,
                    height: leadHeight,
                  }}
                  className={`liquid-active-pill pointer-events-none absolute rounded-full ${
                    darkHeader ? 'liquid-active-pill-dark' : ''
                  }`}
                >
                  {/* Subtle arrival ripple pulse when indicator settles on a new item */}
                  {activeRippleKey > 0 && !prefersReduced && (
                    <span
                      key={activeRippleKey}
                      aria-hidden="true"
                      className={`liquid-arrival-pulse ${
                        darkHeader ? 'liquid-arrival-pulse-dark' : ''
                      }`}
                    />
                  )}
                </motion.span>
              )}

              {/* Faint shared liquid hover droplet for inactive items */}
              <AnimatePresence>
                {hoverRect && (
                  <motion.span
                    key="liquid-hover-droplet"
                    aria-hidden="true"
                    initial={{
                      opacity: 0,
                      scale: 0.92,
                      left: hoverRect.left,
                      top: hoverRect.top,
                      width: hoverRect.width,
                      height: hoverRect.height,
                    }}
                    animate={{
                      opacity: 1,
                      scale: 1,
                      left: hoverRect.left,
                      top: hoverRect.top,
                      width: hoverRect.width,
                      height: hoverRect.height,
                    }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{
                      duration: prefersReduced ? 0.08 : 0.22,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className={`pointer-events-none absolute rounded-full ${
                      darkHeader
                        ? 'bg-[#F5F1E9]/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'bg-white/62 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_1px_4px_rgba(35,35,35,0.06)]'
                    }`}
                  />
                )}
              </AnimatePresence>

              {primaryItems.map((item) => (
                <LiquidNavItem
                  key={item.id}
                  id={item.id}
                  label={item.label}
                  badge={item.badge}
                  active={activeSection === item.id}
                  darkHeader={darkHeader}
                  compact={compact}
                  onSelect={handleSelect}
                  onHoverChange={setHoveredId}
                  registerRef={registerItemRef}
                />
              ))}
            </nav>

            {/* Zone 3: Primary CTA + Liquid Morphing All/Archive Dropdown */}
            <div className="flex items-center gap-[6px] sm:gap-2 shrink-0">
              {showContributeButton && (
                <motion.button
                  type="button"
                  whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                  onClick={onOpenContribute}
                  className={`px-[11px] sm:px-3.5 lg:px-4 rounded-full font-medium leading-none whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#057CEB]/55 ${
                    compact
                      ? 'h-[26px] sm:h-[34px] text-[9.5px] sm:text-xs'
                      : 'h-[28px] sm:h-[36px] text-[10px] sm:text-xs lg:text-[13px]'
                  } ${
                    darkHeader
                      ? 'bg-[#F5F1E9] text-[#181816] hover:bg-white shadow-[0_2px_10px_rgba(245,241,233,0.16)]'
                      : 'bg-[#232323] text-[#FAF7F2] hover:bg-[#3A4B3E] shadow-[0_2px_10px_rgba(35,35,35,0.16)]'
                  }`}
                >
                  Contribute
                </motion.button>
              )}

              {/* Desktop morphing dropdown trigger */}
              <div
                ref={dropdownWrapperRef}
                className="hidden lg:block relative"
                onMouseEnter={openDropdownWithHover}
                onMouseLeave={scheduleDropdownClose}
              >
                <motion.button
                  type="button"
                  whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                  onClick={() => {
                    setDropdownOpen((prev) => !prev);
                    setFilterText('');
                  }}
                  aria-expanded={dropdownOpen}
                  aria-haspopup="menu"
                  aria-controls="liquid-archive-dropdown"
                  className={`px-3 min-h-[34px] flex items-center justify-center gap-1.5 rounded-full border text-xs font-medium whitespace-nowrap transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#057CEB]/55 ${
                    compact ? 'min-h-[34px]' : 'min-h-[36px]'
                  } ${
                    dropdownOpen
                      ? darkHeader
                        ? 'bg-[#057CEB]/22 border-[#66B5FF]/45 text-[#FAF7F2]'
                        : 'bg-[#057CEB]/[0.1] border-[#057CEB]/35 text-[#0E243B]'
                      : darkHeader
                        ? 'border-[#F5F1E9]/16 bg-[#F5F1E9]/[0.05] text-[#F5F1E9] hover:bg-[#F5F1E9]/[0.11]'
                        : 'border-[#232323]/12 bg-white/55 text-[#232323] hover:bg-white/85'
                  }`}
                >
                  <span>All</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-250 ${
                      dropdownOpen ? 'rotate-180' : 'rotate-0'
                    }`}
                    strokeWidth={1.7}
                  />
                </motion.button>

                <LiquidDropdownPanel
                  open={dropdownOpen}
                  darkHeader={darkHeader}
                  activeSection={activeSection}
                  sections={drawerSections}
                  filterValue={filterText}
                  onFilterChange={setFilterText}
                  onSelect={handleSelect}
                  onClose={() => {
                    setDropdownOpen(false);
                    setFilterText('');
                  }}
                  onPointerEnterPanel={openDropdownWithHover}
                  onPointerLeavePanel={scheduleDropdownClose}
                />
              </div>

              {/* Mobile / Tablet liquid menu trigger */}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(true);
                  setFilterText('');
                }}
                aria-label="Open full archive index"
                aria-expanded={mobileMenuOpen}
                className={`lg:hidden w-[30px] h-[30px] sm:w-auto sm:px-3 sm:h-[36px] rounded-full flex items-center justify-center gap-1.5 border transition-colors cursor-pointer shrink-0 ${
                  darkHeader
                    ? 'border-[#F5F1E9]/18 bg-[#F5F1E9]/[0.06] text-[#F5F1E9] active:bg-[#F5F1E9]/14'
                    : 'border-[#232323]/12 bg-white/65 text-[#232323] active:bg-[#232323]/10'
                }`}
              >
                <Menu className="w-[14px] h-[14px] sm:w-4 sm:h-4" strokeWidth={1.65} />
                <span className="hidden sm:inline text-xs font-medium whitespace-nowrap">
                  Menu
                </span>
              </button>
            </div>
          </div>

          {/* Mobile & Tablet Direct Liquid Quick-Access Strip */}
          <nav
            aria-label="Quick navigation"
            className={`lg:hidden relative z-10 border-t overflow-x-auto touch-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden transition-[max-height,opacity,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              darkHeader ? 'border-[#F5F1E9]/10' : 'border-[#232323]/8'
            } ${
              collapseMobileQuick
                ? 'max-h-0 opacity-0 border-t-transparent pointer-events-none'
                : 'max-h-[68px] opacity-100'
            }`}
          >
            <div className="flex items-stretch gap-[4px] sm:gap-2 px-[10px] sm:px-4 py-[6px] sm:py-1.5 w-max mx-auto">
              {mobileQuickItems.map((item) => {
                const active = activeSection === item.id;
                return (
                  <button
                    key={`mobile-${item.id}`}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`group relative px-[9px] sm:px-3 py-[5px] sm:py-1.5 rounded-full inline-flex flex-col items-center justify-center leading-tight text-[10px] sm:text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? darkHeader
                          ? 'text-[#FAF7F2] font-medium'
                          : 'text-[#142230] font-medium'
                        : darkHeader
                          ? 'text-[#C6C0B4]'
                          : 'text-[#554F47]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mobile-quick-liquid-active"
                        transition={{ duration: prefersReduced ? 0.08 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                        className={`liquid-active-pill pointer-events-none absolute inset-0 rounded-full ${
                          darkHeader ? 'liquid-active-pill-dark' : ''
                        }`}
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                    {item.badge === 'In Progress' && (
                      <span
                        className={`relative z-10 nav-soon-box mt-[2px] inline-flex items-center justify-center px-[5px] py-[1.5px] rounded-[3px] border text-[6.5px] sm:text-[7.5px] leading-none font-medium lowercase tracking-[0.05em] transition-all duration-200 ${
                          darkHeader
                            ? 'nav-soon-box-dark border-[#2A92F5] bg-[#057CEB] text-white shadow-[0_1px_3px_rgba(5,124,235,0.35)]'
                            : 'border-[#0468C7] bg-[#057CEB] text-white shadow-[0_1px_2px_rgba(5,124,235,0.28)]'
                        }`}
                      >
                        soon
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(true);
                  setFilterText('');
                }}
                className={`px-[9px] sm:px-3 py-[5px] sm:py-1.5 rounded-full inline-flex items-center justify-center leading-tight text-[10px] sm:text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                  darkHeader ? 'text-[#A9D2FF]' : 'text-[#0564C8]'
                }`}
              >
                All ({drawerSections.length})
              </button>
            </div>
          </nav>
        </header>
      </div>

      {/* Independent Mobile Unfolding Liquid Glass Panel */}
      <LiquidMobilePanel
        open={mobileMenuOpen}
        darkHeader={darkHeader}
        activeSection={activeSection}
        sections={drawerSections}
        filterValue={filterText}
        onFilterChange={setFilterText}
        onSelect={handleSelect}
        onClose={() => {
          setMobileMenuOpen(false);
          setFilterText('');
        }}
      />
    </>
  );
}
