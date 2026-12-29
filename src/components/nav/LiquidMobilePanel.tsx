import { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import type { SectionId } from '../../types/memorial';
import { DRAWER_GROUPS, SECTION_ICONS, type DrawerSectionItem } from './navMeta';

interface LiquidMobilePanelProps {
  open: boolean;
  darkHeader: boolean;
  activeSection: SectionId;
  sections: DrawerSectionItem[];
  filterValue: string;
  onFilterChange: (value: string) => void;
  onSelect: (id: SectionId) => void;
  onClose: () => void;
}

export function LiquidMobilePanel({
  open,
  darkHeader,
  activeSection,
  sections,
  filterValue,
  onFilterChange,
  onSelect,
  onClose,
}: LiquidMobilePanelProps) {
  const prefersReduced = useReducedMotion();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const normalizedFilter = filterValue.trim().toLowerCase();

  const grouped = useMemo(() => {
    return DRAWER_GROUPS.map((group) => ({
      group,
      items: sections.filter(
        (sec) =>
          sec.group === group &&
          (!normalizedFilter ||
            sec.label.toLowerCase().includes(normalizedFilter) ||
            sec.subtitle.toLowerCase().includes(normalizedFilter)),
      ),
    })).filter((g) => g.items.length > 0);
  }, [sections, normalizedFilter]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="lg:hidden fixed inset-0 z-50 bg-[#141310]/45 backdrop-blur-[4px] flex flex-col justify-start"
          onClick={onClose}
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Memorial navigation menu"
            onClick={(e) => e.stopPropagation()}
            initial={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, y: -18, scaleY: 0.96 }
            }
            animate={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scaleY: 1 }
            }
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, y: -14, scaleY: 0.97 }
            }
            transition={{ duration: prefersReduced ? 0.14 : 0.3, ease: [0.16, 1, 0.3, 1] }}
            className={`w-full max-h-[88dvh] origin-top rounded-b-3xl border-b flex flex-col overflow-hidden ${
              darkHeader
                ? 'liquid-dropdown-glass-dark border-[#F5F1E9]/14 text-[#F5F1E9]'
                : 'liquid-dropdown-glass border-[#232323]/12 text-[#232323]'
            }`}
          >
            {/* Header row inside unfolded glass panel */}
            <div
              className={`px-[16px] pt-[max(14px,env(safe-area-inset-top))] pb-[12px] border-b flex items-center justify-between shrink-0 ${
                darkHeader ? 'border-[#F5F1E9]/10' : 'border-[#232323]/8'
              }`}
            >
              <div className="min-w-0">
                <span className="font-serif text-[20px] leading-none block">
                  Archive Index
                </span>
                <span
                  className={`text-[10.5px] leading-tight block mt-1 ${
                    darkHeader ? 'text-[#B2ABA0]' : 'text-[#6B645A]'
                  }`}
                >
                  {sections.length} available spaces
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className={`w-[40px] h-[40px] rounded-full flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                  darkHeader
                    ? 'border-[#F5F1E9]/16 bg-[#F5F1E9]/6 text-[#F5F1E9] active:bg-[#F5F1E9]/14'
                    : 'border-[#232323]/12 bg-white/60 text-[#232323] active:bg-[#232323]/10'
                }`}
              >
                <X className="w-[18px] h-[18px]" strokeWidth={1.6} />
              </button>
            </div>

            {/* Search bar */}
            <div
              className={`px-[16px] py-[10px] border-b shrink-0 ${
                darkHeader ? 'border-[#F5F1E9]/8' : 'border-[#232323]/7'
              }`}
            >
              <div className="relative">
                <Search
                  className={`absolute left-3 top-1/2 -translate-y-1/2 w-[14px] h-[14px] pointer-events-none ${
                    darkHeader ? 'text-[#ABA498]' : 'text-[#7C756A]'
                  }`}
                  strokeWidth={1.6}
                />
                <input
                  type="search"
                  value={filterValue}
                  onChange={(e) => onFilterChange(e.target.value)}
                  placeholder="Search sections (Museum, Songs, Places)..."
                  aria-label="Find a section in directory"
                  className={`w-full pl-[32px] pr-3 py-[8px] rounded-full border text-[12px] leading-tight focus:outline-none ${
                    darkHeader
                      ? 'bg-[#262520]/85 border-[#F5F1E9]/14 text-[#F5F1E9] placeholder:text-[#8E887E] focus:border-[#66B5FF]/60'
                      : 'bg-white/75 border-[#232323]/12 text-[#232323] placeholder:text-[#8A8377] focus:border-[#057CEB]/55'
                  }`}
                />
              </div>
            </div>

            {/* Scrollable menu body with generous tap targets */}
            <div
              ref={scrollContainerRef}
              className="px-[16px] py-[14px] flex-1 overflow-y-auto touch-scroll space-y-[18px]"
            >
              {grouped.length === 0 ? (
                <p
                  className={`py-8 text-center text-[12px] ${
                    darkHeader ? 'text-[#ABA498]' : 'text-[#6B645A]'
                  }`}
                >
                  No section matches “{filterValue}”.
                </p>
              ) : (
                grouped.map(({ group, items }, groupIdx) => (
                  <div key={group} className="space-y-1.5">
                    <div
                      className={`text-[10px] font-medium uppercase tracking-[0.14em] pb-1.5 border-b ${
                        darkHeader
                          ? 'text-[#C9B7A2] border-[#F5F1E9]/10'
                          : 'text-[#7A6652] border-[#232323]/8'
                      }`}
                    >
                      {group}
                    </div>
                    <div className="space-y-1">
                      {items.map((sec, idx) => {
                        const isActive = activeSection === sec.id;
                        const Icon = SECTION_ICONS[sec.id] || Search;
                        const delay = prefersReduced ? 0 : Math.min(0.2, groupIdx * 0.03 + idx * 0.015);

                        return (
                          <motion.button
                            key={sec.id}
                            type="button"
                            onClick={() => onSelect(sec.id)}
                            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22, delay, ease: [0.16, 1, 0.3, 1] }}
                            className={`relative w-full min-h-[44px] px-[10px] py-[8px] rounded-xl text-left flex items-center gap-[10px] transition-colors cursor-pointer ${
                              isActive
                                ? darkHeader
                                  ? 'text-[#FAF7F2]'
                                  : 'text-[#0E243B]'
                                : darkHeader
                                  ? 'text-[#DFD9CD] active:bg-[#F5F1E9]/10'
                                  : 'text-[#262421] active:bg-[#232323]/8'
                            }`}
                          >
                            {isActive && (
                              <motion.span
                                layoutId="mobile-panel-active-liquid"
                                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                                className={`absolute inset-0 rounded-xl border pointer-events-none ${
                                  darkHeader
                                    ? 'bg-[#057CEB]/18 border-[#66B5FF]/35'
                                    : 'bg-[#057CEB]/[0.09] border-[#057CEB]/25'
                                }`}
                              />
                            )}
                            <span
                              className={`relative z-10 w-[30px] h-[30px] rounded-lg shrink-0 flex items-center justify-center ${
                                isActive
                                  ? darkHeader
                                    ? 'bg-[#057CEB]/28 text-[#7DC0FF]'
                                    : 'bg-[#057CEB]/14 text-[#057CEB]'
                                  : darkHeader
                                    ? 'bg-[#F5F1E9]/8 text-[#B8B1A4]'
                                    : 'bg-[#232323]/[0.05] text-[#6B645A]'
                              }`}
                            >
                              <Icon className="w-[15px] h-[15px]" strokeWidth={1.6} />
                            </span>

                            <div className="relative z-10 min-w-0 flex-1">
                              <div className="flex items-center gap-[6px] min-w-0">
                                <span className="font-serif text-[16px] leading-tight truncate">
                                  {sec.label}
                                </span>
                                {sec.badge === 'In Progress' && (
                                  <span className="nav-soon-box shrink-0 inline-flex items-center justify-center px-[6px] py-[2px] rounded-[3px] border border-[#0468C7] bg-[#057CEB] text-white text-[8px] leading-none font-sans font-medium lowercase tracking-[0.05em]">
                                    soon
                                  </span>
                                )}
                                {sec.badge === 'Demo' && (
                                  <span
                                    className={`shrink-0 text-[9px] uppercase tracking-[0.06em] ${
                                      darkHeader ? 'text-[#9AD1C8]' : 'text-[#3F6359]'
                                    }`}
                                  >
                                    Demo
                                  </span>
                                )}
                              </div>
                              <p
                                className={`text-[10.5px] leading-snug mt-[1px] truncate ${
                                  darkHeader ? 'text-[#A39C90]' : 'text-[#6B645A]'
                                }`}
                              >
                                {sec.subtitle}
                              </p>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer hint */}
            <div
              className={`px-[16px] pt-[10px] pb-[max(14px,env(safe-area-inset-bottom))] border-t text-center shrink-0 ${
                darkHeader
                  ? 'border-[#F5F1E9]/10 bg-[#151412]/55 text-[#A7A094]'
                  : 'border-[#232323]/8 bg-[#EDE6D9]/45 text-[#5E584F]'
              }`}
            >
              <p className="text-[10.5px] leading-snug">
                Visitors may explore freely without an account. All public contributions pass moderation before appearing in the archive.
              </p>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
