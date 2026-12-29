import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import type { SectionId } from '../types/memorial';

import type { MenuGroupKey, ResolvedMenuItem } from '../types/visibility';

interface NavigationProps {
  activeSection: SectionId;
  onNavigate: (section: SectionId) => void;
  onOpenContribute: () => void;
  darkHeader?: boolean;
  menuItems?: ResolvedMenuItem[];
  showContributeButton?: boolean;
}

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

export function Navigation({
  activeSection,
  onNavigate,
  onOpenContribute,
  darkHeader = false,
  menuItems,
  showContributeButton = true,
}: NavigationProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerFilter, setDrawerFilter] = useState('');
  const [scrolled, setScrolled] = useState(false);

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
    let rafId: number | null = null;

    const updateScrolled = () => {
      rafId = null;
      const y = window.scrollY;
      setScrolled((prev) => {
        if (prev) return y > 16;
        return y > 40;
      });
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateScrolled);
    };

    updateScrolled();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleSelect = (id: SectionId) => {
    setDrawerOpen(false);
    setDrawerFilter('');
    onNavigate(id);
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

  return (
    <>
      <header
        className={`sticky top-0 z-40 pt-safe backdrop-blur-md [transform:translateZ(0)] border-b transition-[background-color,border-color,box-shadow,color] duration-200 ease-out ${
          scrolled
            ? darkHeader
              ? 'bg-[#181816]/94 border-[#2E2D29] text-[#F5F1E9] shadow-[0_8px_24px_-18px_rgba(0,0,0,0.45)]'
              : 'bg-[#F5F1E9]/94 border-[#D8D1C6] text-[#232323] shadow-[0_8px_24px_-18px_rgba(35,35,35,0.22)]'
            : darkHeader
              ? 'bg-[#181816]/82 border-[#34322C]/70 text-[#F5F1E9] shadow-none'
              : 'bg-[#FAF7F2]/84 border-[#D8D1C6]/75 text-[#232323] shadow-none'
        }`}
      >
        <div className="max-w-[1320px] mx-auto px-3 sm:px-5 md:px-10 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-5">
          {/* Zone 1: Header introductory heading and subtitle */}
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="font-serif text-left min-w-0 max-w-[238px] sm:max-w-[380px] lg:max-w-[320px] xl:max-w-[400px] focus-visible:outline-none focus-visible:underline cursor-pointer"
          >
            <span className="block text-[9.5px] sm:text-[12px] md:text-[13.5px] lg:text-[12px] xl:text-[13.5px] leading-[1.15] tracking-[-0.01em] text-balance">
              AN ATTEMPT TO GIVE MEMORIES A PLACE TO REMAIN
            </span>
            <span
              className={`block font-serif italic text-[7.5px] sm:text-[9.5px] md:text-[10.5px] lg:text-[9.5px] xl:text-[10.5px] leading-[1.2] mt-0.5 ${
                darkHeader ? 'text-[#C6C0B4]' : 'text-[#5E584F]'
              }`}
            >
              A space to preserve the moments, experiences and connections that remain part of a life.
            </span>
          </button>

          {/* Zone 2: Most-used destinations directly in main desktop navigation */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-start gap-3.5 xl:gap-5 text-[12.5px] xl:text-sm min-w-0">
            {primaryItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`group relative py-1 inline-flex flex-col items-center leading-tight whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? darkHeader
                        ? 'text-[#F5F1E9] font-medium'
                        : 'text-[#232323] font-medium'
                      : darkHeader
                        ? 'text-[#C6C0B4] hover:text-[#F5F1E9]'
                        : 'text-[#5E584F] hover:text-[#232323]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge === 'In Progress' && (
                    <span
                      className={`nav-soon-box mt-0.5 inline-flex items-center justify-center px-1.5 py-[1px] rounded-[2px] border text-[7.5px] leading-none font-medium lowercase tracking-[0.06em] transition-all duration-200 ${
                        darkHeader
                          ? 'nav-soon-box-dark border-[#2A92F5] bg-[#057CEB] text-white shadow-[0_1px_3px_rgba(5,124,235,0.35)] group-hover:bg-[#046AD0] group-hover:border-[#4AA6FA]'
                          : 'border-[#0468C7] bg-[#057CEB] text-white shadow-[0_1px_2px_rgba(5,124,235,0.28)] group-hover:bg-[#046AD0] group-hover:border-[#0356A8]'
                      }`}
                    >
                      soon
                    </span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="header-active-rail"
                      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                      className={`absolute left-0 right-0 -bottom-0.5 h-px ${
                        darkHeader ? 'bg-[#F5F1E9]' : 'bg-[#445648]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary action + Full Archive Index trigger */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {showContributeButton && (
              <button
                type="button"
                onClick={onOpenContribute}
                className={`px-2.5 sm:px-4 min-h-[22px] sm:min-h-[40px] py-1 sm:py-2 text-[9px] sm:text-xs md:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  darkHeader
                    ? 'bg-[#F5F1E9] text-[#181816] hover:bg-[#E9E1D5]'
                    : 'bg-[#232323] text-[#F5F1E9] hover:bg-[#445648]'
                }`}
              >
                Contribute
              </button>
            )}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open full archive index"
              className={`px-1.5 sm:px-3 min-w-[28px] min-h-[28px] sm:min-h-[40px] flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                darkHeader
                  ? 'border-[#3A3832] text-[#F5F1E9] hover:bg-[#2A2925]'
                  : 'border-[#D8D1C6] text-[#232323] hover:bg-[#E9E1D5]/80'
              }`}
            >
              <Menu className="w-[13px] h-[13px] sm:w-4 sm:h-4" strokeWidth={1.6} />
              <span className="hidden sm:inline text-xs font-medium whitespace-nowrap">All</span>
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Direct Quick-Access Strip so Memory Wall, Life Timeline, and top spaces stay one tap away */}
        <nav
          aria-label="Quick navigation"
          className={`lg:hidden border-t overflow-x-auto touch-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            darkHeader ? 'border-[#2E2D29]/80' : 'border-[#E2DBD0]'
          }`}
        >
          <div className="flex items-stretch gap-3.5 sm:gap-5 px-3 sm:px-5 w-max mx-auto">
            {mobileQuickItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={`mobile-${item.id}`}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`group py-1.5 sm:py-2 inline-flex flex-col items-center justify-start leading-tight text-[10px] sm:text-xs whitespace-nowrap shrink-0 border-b-[1.5px] transition-colors cursor-pointer ${
                    active
                      ? darkHeader
                        ? 'border-[#F5F1E9] text-[#F5F1E9] font-medium'
                        : 'border-[#445648] text-[#232323] font-medium'
                      : darkHeader
                        ? 'border-transparent text-[#C6C0B4] hover:text-[#F5F1E9]'
                        : 'border-transparent text-[#5E584F] hover:text-[#232323]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge === 'In Progress' && (
                    <span
                      className={`nav-soon-box mt-0.5 inline-flex items-center justify-center px-1.5 py-[1px] rounded-[2px] border text-[6.5px] sm:text-[7.5px] leading-none font-medium lowercase tracking-[0.05em] transition-all duration-200 ${
                        darkHeader
                          ? 'nav-soon-box-dark border-[#2A92F5] bg-[#057CEB] text-white shadow-[0_1px_3px_rgba(5,124,235,0.35)] group-hover:bg-[#046AD0] group-hover:border-[#4AA6FA]'
                          : 'border-[#0468C7] bg-[#057CEB] text-white shadow-[0_1px_2px_rgba(5,124,235,0.28)] group-hover:bg-[#046AD0] group-hover:border-[#0356A8]'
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
              onClick={() => setDrawerOpen(true)}
              className={`py-1.5 sm:py-2 inline-flex flex-col items-center justify-start leading-tight text-[10px] sm:text-xs whitespace-nowrap shrink-0 border-b border-transparent transition-colors cursor-pointer ${
                darkHeader ? 'text-[#D8C5AE]' : 'text-[#685545] hover:text-[#232323]'
              }`}
            >
              All Sections ({drawerSections.length})
            </button>
          </div>
        </nav>
      </header>

      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-50 bg-[#181816]/60 backdrop-blur-[2px] flex justify-end"
            onClick={closeDrawer}
          >
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              aria-label="Memorial directory"
              className="w-full max-w-[260px] sm:max-w-md h-dvh bg-[#F5F1E9] text-[#232323] border-l border-[#D8D1C6] flex flex-col overflow-hidden"
            >
              <div className="relative px-4 sm:px-7 pt-[max(0.6rem,env(safe-area-inset-top))] sm:pt-[max(1.25rem,env(safe-area-inset-top))] pb-3 sm:pb-4 border-b border-[#D8D1C6] flex items-center justify-center sm:justify-between shrink-0">
                <span className="font-serif text-[13px] sm:text-2xl text-center sm:text-left">Archive Index</span>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close directory"
                  className="absolute right-3 sm:static p-1 sm:p-2 min-w-[28px] min-h-[28px] sm:min-w-[44px] sm:min-h-[44px] flex items-center justify-center hover:bg-[#E9E1D5] transition-colors cursor-pointer"
                >
                  <X className="w-[13px] h-[13px] sm:w-5 sm:h-5" strokeWidth={1.5} />
                </button>
              </div>

              <div className="px-4 sm:px-7 py-2.5 border-b border-[#E4DDD1] bg-[#EFE9DE] shrink-0">
                <input
                  type="search"
                  value={drawerFilter}
                  onChange={(e) => setDrawerFilter(e.target.value)}
                  placeholder="Find any section (Museum, Songs, Places)..."
                  aria-label="Find a section in directory"
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-1.5 text-xs text-[#232323] placeholder:text-[#8E887E] focus:border-[#617565] focus:outline-none text-center sm:text-left"
                />
              </div>

              <div className="px-4 sm:px-7 py-3 flex-1 overflow-y-auto touch-scroll space-y-5">
                {filteredGroups.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#6B645A]">
                    No section matches “{drawerFilter}”.
                  </p>
                ) : (
                  filteredGroups.map(({ group, items }) => (
                    <div key={group} className="space-y-1">
                      <div className="text-[9px] sm:text-[11px] uppercase tracking-[0.14em] text-[#8B7460] pb-1.5 border-b border-[#D8D1C6] text-center sm:text-left">
                        {group}
                      </div>
                      <div className="divide-y divide-[#E4DDD1]">
                        {items.map((sec) => {
                          const isActive = activeSection === sec.id;
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => handleSelect(sec.id)}
                              className="w-full py-2.5 sm:py-3 text-center sm:text-left flex flex-col sm:flex-row items-center sm:items-baseline gap-0.5 sm:gap-3.5 group cursor-pointer"
                            >
                              <span className="text-[8.5px] sm:text-xs tabular-nums text-[#8B7460] w-auto sm:w-6 shrink-0">
                                {sec.index}
                              </span>
                              <div className="min-w-0 flex-1 w-full">
                                <div
                                  className={`font-serif text-[11.5px] sm:text-xl leading-snug transition-colors ${
                                    isActive
                                      ? 'text-[#445648] italic font-medium'
                                      : 'text-[#232323] group-hover:text-[#617565]'
                                  }`}
                                >
                                  {sec.label}
                                  {sec.badge === 'In Progress' && (
                                    <span className="nav-soon-box ml-1.5 align-middle inline-flex items-center justify-center px-1.5 py-[1px] rounded-[2px] border border-[#0468C7] bg-[#057CEB] text-white text-[8px] leading-none font-sans not-italic font-medium lowercase tracking-[0.06em] shadow-[0_1px_2px_rgba(5,124,235,0.25)]">
                                      soon
                                    </span>
                                  )}
                                </div>
                                <p className="text-[8.5px] sm:text-xs text-[#6B645A] mt-0.5 leading-snug sm:leading-relaxed">
                                  {sec.subtitle}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="px-4 sm:px-7 pt-3 sm:pt-4 pb-[max(0.6rem,env(safe-area-inset-bottom))] sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-[#D8D1C6] bg-[#EDE6D9] shrink-0 text-center sm:text-left">
                <p className="text-[8.5px] sm:text-xs text-[#5E584F] leading-snug sm:leading-relaxed mx-auto sm:mx-0">
                  Visitors may explore freely without an account. All public contributions pass moderation before appearing in the archive.
                </p>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
