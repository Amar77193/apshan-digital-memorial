import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import type { SectionId } from '../types/memorial';

interface NavigationProps {
  activeSection: SectionId;
  onNavigate: (section: SectionId) => void;
  onOpenContribute: () => void;
  darkHeader?: boolean;
}

const PRIMARY_NAV: { id: SectionId; label: string }[] = [
  { id: 'wall', label: 'Memory Wall' },
  { id: 'conversations', label: 'Conversations' },
  { id: 'media', label: 'Media' },
  { id: 'voices', label: 'Voices' },
  { id: 'timeline', label: 'Timeline' },
];

export const ALL_SECTIONS: { id: SectionId; index: string; label: string; subtitle: string }[] = [
  { id: 'home', index: '00', label: 'A Life, Preserved', subtitle: 'Main archive homepage and overview' },
  { id: 'wall', index: '01', label: 'The Memory Archive Wall', subtitle: 'Gallery, infinite Explore canvas, and timeline' },
  { id: 'conversations', index: '02', label: 'Conversations & Messages', subtitle: 'Messenger, WhatsApp, Viber, Instagram, and SMS' },
  { id: 'media', index: '03', label: 'Photographs & Videos', subtitle: 'Albums, chronological view, and shared media' },
  { id: 'voices', index: '04', label: 'Voice & Audio', subtitle: 'Recorded stories and listening room' },
  { id: 'social', index: '05', label: 'Social Media Archive', subtitle: 'Archived posts, captions, and links' },
  { id: 'links', index: '06', label: 'Shared Links & Footprints', subtitle: 'Digital references and availability notes' },
  { id: 'favorites', index: '07', label: 'Music & Entertainment', subtitle: 'Songs, films, shows, games, and sports' },
  { id: 'places', index: '08', label: 'Places & Experiences', subtitle: 'Meaningful locations on a coordinate map' },
  { id: 'documents', index: '09', label: 'Personal Documents', subtitle: 'Education, writing, achievements, and objects' },
  { id: 'people', index: '10', label: 'People & Relationships', subtitle: 'Consent-based profiles and shared traces' },
  { id: 'timeline', index: '11', label: 'Life Timeline', subtitle: 'Dated records placed in order' },
  { id: 'search', index: '12', label: 'Search & Discovery', subtitle: 'Search all records or discover one at random' },
  { id: 'museum', index: '13', label: 'The Museum', subtitle: 'Curated exhibition rooms and keepsakes' },
  { id: 'memories', index: '14', label: 'Memories from Others', subtitle: 'Stories we share together' },
  { id: 'quilt', index: '15', label: 'Quilt of Memories', subtitle: 'Collaborative digital patchwork' },
  { id: 'garden', index: '16', label: 'The Garden We Keep', subtitle: 'Living dedications and real plantings' },
  { id: 'legacy', index: '17', label: 'The Legacy Project', subtitle: 'Acts that carry meaning forward' },
  { id: 'table', index: '18', label: 'Table of Memories', subtitle: 'Stories gathered around an open seat' },
  { id: 'reflection', index: '19', label: 'Reflection on Life', subtitle: 'Thoughts on time, connection, and memory' },
  { id: 'remembered', index: '20', label: 'A Life Remembered', subtitle: 'Closing portrait and summary' },
  { id: 'about', index: '21', label: 'About & Privacy', subtitle: 'Purpose, consent policy, and stewardship' },
  { id: 'admin', index: '22', label: 'Administrator', subtitle: 'Importers, private layer, and moderation' },
];

export function Navigation({
  activeSection,
  onNavigate,
  onOpenContribute,
  darkHeader = false,
}: NavigationProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 32);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelect = (id: SectionId) => {
    setDrawerOpen(false);
    onNavigate(id);
  };

  return (
    <>
      <header
        className={`sticky top-0 z-40 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          scrolled
            ? darkHeader
              ? 'bg-[#181816]/90 border-b border-[#2E2D29] text-[#F5F1E9] backdrop-blur-md py-0 px-0 shadow-[0_8px_24px_-18px_rgba(0,0,0,0.45)]'
              : 'bg-[#F5F1E9]/90 border-b border-[#D8D1C6] text-[#232323] backdrop-blur-md py-0 px-0 shadow-[0_8px_24px_-18px_rgba(35,35,35,0.22)]'
            : darkHeader
              ? 'bg-transparent border-b border-transparent text-[#F5F1E9] pt-2.5 md:pt-3.5 pb-1 px-3 sm:px-5 xl:px-10'
              : 'bg-transparent border-b border-transparent text-[#232323] pt-2.5 md:pt-3.5 pb-1 px-3 sm:px-5 xl:px-10'
        }`}
      >
        <div
          className={`max-w-[1320px] mx-auto px-5 md:px-10 flex items-center justify-between gap-8 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            scrolled
              ? 'h-14 md:h-16 border border-transparent bg-transparent shadow-none'
              : darkHeader
                ? 'h-14 md:h-16 bg-[#1C1C19]/78 backdrop-blur-md border border-[#34322C]/90 shadow-[0_14px_34px_-22px_rgba(0,0,0,0.65)]'
                : 'h-14 md:h-16 bg-[#FAF7F2]/76 backdrop-blur-md border border-[#D8D1C6]/85 shadow-[0_14px_34px_-22px_rgba(35,35,35,0.24)]'
          }`}
        >
          {/* Zone 1: Single-line display wordmark */}
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="font-serif text-xl md:text-2xl tracking-[-0.015em] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline cursor-pointer"
          >
            The Human Story
          </button>

          {/* Zone 2: 5 concise single-line links with animated underline rail */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7 text-sm">
            {PRIMARY_NAV.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? darkHeader
                        ? 'text-[#F5F1E9]'
                        : 'text-[#232323]'
                      : darkHeader
                        ? 'text-[#C6C0B4] hover:text-[#F5F1E9]'
                        : 'text-[#5E584F] hover:text-[#232323]'
                  }`}
                >
                  {item.label}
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

          {/* Zone 3: 1 primary action + compact index menu trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenContribute}
              className={`px-4 py-2 text-xs md:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                darkHeader
                  ? 'bg-[#F5F1E9] text-[#181816] hover:bg-[#E9E1D5]'
                  : 'bg-[#232323] text-[#F5F1E9] hover:bg-[#445648]'
              }`}
            >
              Contribute
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open full archive index"
              className={`p-2 min-w-[40px] min-h-[40px] flex items-center justify-center transition-colors cursor-pointer ${
                darkHeader
                  ? 'text-[#F5F1E9] hover:bg-[#2A2925]'
                  : 'text-[#232323] hover:bg-[#E9E1D5]/80'
              }`}
            >
              <Menu className="w-5 h-5" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-50 bg-[#181816]/60 backdrop-blur-[2px] flex justify-end"
            onClick={() => setDrawerOpen(false)}
          >
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              aria-label="Memorial directory"
              className="w-full max-w-md h-full bg-[#F5F1E9] text-[#232323] border-l border-[#D8D1C6] flex flex-col overflow-y-auto"
            >
              <div className="px-7 py-6 border-b border-[#D8D1C6] flex items-center justify-between">
                <span className="font-serif text-2xl">Archive Index</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close directory"
                  className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-[#E9E1D5] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" strokeWidth={1.5} />
                </button>
              </div>
              <div className="px-7 py-4 flex-1 divide-y divide-[#E4DDD1]">
                {ALL_SECTIONS.map((sec) => {
                  const isActive = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => handleSelect(sec.id)}
                      className="w-full py-4 text-left flex items-baseline gap-4 group cursor-pointer"
                    >
                      <span className="text-xs tabular-nums text-[#8B7460] w-6 shrink-0">
                        {sec.index}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`font-serif text-xl transition-colors ${
                            isActive
                              ? 'text-[#445648] italic'
                              : 'text-[#232323] group-hover:text-[#617565]'
                          }`}
                        >
                          {sec.label}
                        </div>
                        <p className="text-xs text-[#6B645A] mt-0.5">{sec.subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="px-7 py-6 border-t border-[#D8D1C6] bg-[#EDE6D9]">
                <p className="text-xs text-[#5E584F] leading-relaxed">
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
