import { useEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import type { SectionId } from '../../types/memorial';
import {
  DRAWER_GROUPS,
  SECTION_ICONS,
  type DrawerSectionItem,
} from './navMeta';

interface LiquidDropdownPanelProps {
  open: boolean;
  darkHeader: boolean;
  activeSection: SectionId;
  sections: DrawerSectionItem[];
  filterValue: string;
  onFilterChange: (value: string) => void;
  onSelect: (id: SectionId) => void;
  onClose: () => void;
  onPointerEnterPanel?: () => void;
  onPointerLeavePanel?: () => void;
}

export function LiquidDropdownPanel({
  open,
  darkHeader,
  activeSection,
  sections,
  filterValue,
  onFilterChange,
  onSelect,
  onClose,
  onPointerEnterPanel,
  onPointerLeavePanel,
}: LiquidDropdownPanelProps) {
  const prefersReduced = useReducedMotion();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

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

  const flatItems = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(t);
  }, [open]);

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (flatItems.length === 0) return;

    const currentIndex = itemRefs.current.findIndex((el) => el === document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = currentIndex < 0 ? 0 : (currentIndex + 1) % flatItems.length;
      itemRefs.current[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev =
        currentIndex < 0
          ? flatItems.length - 1
          : (currentIndex - 1 + flatItems.length) % flatItems.length;
      itemRefs.current[prev]?.focus();
    } else if (e.key === 'Home' && document.activeElement !== inputRef.current) {
      e.preventDefault();
      itemRefs.current[0]?.focus();
    } else if (e.key === 'End' && document.activeElement !== inputRef.current) {
      e.preventDefault();
      itemRefs.current[flatItems.length - 1]?.focus();
    }
  };

  let runningIndex = 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="menu"
          id="liquid-archive-dropdown"
          aria-label="Full memorial directory"
          onKeyDown={handleKeyDown}
          onMouseEnter={onPointerEnterPanel}
          onMouseLeave={onPointerLeavePanel}
          initial={
            prefersReduced
              ? { opacity: 0 }
              : { opacity: 0, y: -8, scale: 0.96, filter: 'blur(4px)' }
          }
          animate={
            prefersReduced
              ? { opacity: 1 }
              : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
          }
          exit={
            prefersReduced
              ? { opacity: 0 }
              : { opacity: 0, y: -6, scale: 0.97, filter: 'blur(3px)' }
          }
          transition={{ duration: prefersReduced ? 0.14 : 0.28, ease: [0.16, 1, 0.3, 1] }}
          className={`hidden lg:flex flex-col absolute right-0 top-full mt-2.5 w-[min(680px,calc(100vw-3rem))] max-h-[min(74vh,600px)] rounded-2xl border overflow-hidden origin-top-right z-50 ${
            darkHeader
              ? 'liquid-dropdown-glass-dark border-[#F5F1E9]/14 text-[#F5F1E9]'
              : 'liquid-dropdown-glass border-[#232323]/10 text-[#232323]'
          }`}
        >
          {/* Visual liquid bridge stem connecting panel softly to trigger */}
          <span
            aria-hidden="true"
            className={`absolute -top-1.5 right-6 w-3 h-3 rotate-45 border-l border-t pointer-events-none ${
              darkHeader
                ? 'bg-[#1D1C19]/92 border-[#F5F1E9]/14'
                : 'bg-[#FAF7F2]/94 border-[#232323]/10'
            }`}
          />

          {/* Header & live search bar */}
          <div
            className={`relative px-5 pt-4 pb-3 border-b flex items-center gap-3 shrink-0 ${
              darkHeader ? 'border-[#F5F1E9]/10' : 'border-[#232323]/8'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2.5">
                <h2 className="font-serif text-xl leading-none tracking-[-0.01em]">
                  Archive Index
                </h2>
                <span
                  className={`text-[11px] tabular-nums ${
                    darkHeader ? 'text-[#B9B2A5]' : 'text-[#6B645A]'
                  }`}
                >
                  {sections.length} spaces available
                </span>
              </div>
            </div>

            <div className="relative w-64 shrink-0">
              <Search
                className={`absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none ${
                  darkHeader ? 'text-[#ABA498]' : 'text-[#7C756A]'
                }`}
                strokeWidth={1.6}
              />
              <input
                ref={inputRef}
                type="search"
                value={filterValue}
                onChange={(e) => onFilterChange(e.target.value)}
                placeholder="Find a section..."
                aria-label="Filter archive sections"
                className={`w-full pl-8 pr-3 py-1.5 rounded-full text-xs border transition-colors focus:outline-none ${
                  darkHeader
                    ? 'bg-[#262520]/80 border-[#F5F1E9]/12 text-[#F5F1E9] placeholder:text-[#8E887E] focus:border-[#66B5FF]/60'
                    : 'bg-white/70 border-[#232323]/12 text-[#232323] placeholder:text-[#8A8377] focus:border-[#057CEB]/55'
                }`}
              />
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close archive menu"
              className={`p-1.5 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                darkHeader
                  ? 'text-[#C6C0B4] hover:text-[#F5F1E9] hover:bg-[#F5F1E9]/10 focus-visible:ring-[#66B5FF]/60'
                  : 'text-[#5E584F] hover:text-[#232323] hover:bg-[#232323]/6 focus-visible:ring-[#057CEB]/50'
              }`}
            >
              <X className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>

          {/* Scrollable grouped directory grid */}
          <div className="p-4 overflow-y-auto touch-scroll flex-1 space-y-5">
            {grouped.length === 0 ? (
              <p
                className={`py-10 text-center text-xs ${
                  darkHeader ? 'text-[#ABA498]' : 'text-[#6B645A]'
                }`}
              >
                No section matches “{filterValue}”.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-x-5 gap-y-5">
                {grouped.map(({ group, items }, groupIdx) => (
                  <div key={group} className="space-y-2 min-w-0">
                    <div
                      className={`text-[10.5px] font-medium uppercase tracking-[0.14em] pb-1.5 border-b ${
                        darkHeader
                          ? 'text-[#C9B7A2] border-[#F5F1E9]/10'
                          : 'text-[#7A6652] border-[#232323]/8'
                      }`}
                    >
                      {group}
                    </div>
                    <div className="space-y-0.5">
                      {items.map((sec, itemIdx) => {
                        const isActive = activeSection === sec.id;
                        const Icon = SECTION_ICONS[sec.id] || Search;
                        const idxRef = runningIndex++;
                        const delay = prefersReduced ? 0 : Math.min(0.18, groupIdx * 0.03 + itemIdx * 0.018);

                        return (
                          <motion.button
                            key={sec.id}
                            ref={(el) => {
                              itemRefs.current[idxRef] = el;
                            }}
                            type="button"
                            role="menuitem"
                            onClick={() => onSelect(sec.id)}
                            initial={prefersReduced ? false : { opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22, delay, ease: [0.16, 1, 0.3, 1] }}
                            className={`group/item relative w-full text-left px-2.5 py-2 rounded-xl flex items-start gap-2.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                              darkHeader
                                ? 'focus-visible:ring-[#66B5FF]/60'
                                : 'focus-visible:ring-[#057CEB]/50'
                            } ${
                              isActive
                                ? darkHeader
                                  ? 'bg-[#F5F1E9]/12 text-[#FAF7F2] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                                  : 'bg-[#057CEB]/[0.08] text-[#172432] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]'
                                : darkHeader
                                  ? 'text-[#DED8CC] hover:bg-[#F5F1E9]/7'
                                  : 'text-[#2B2926] hover:bg-[#232323]/[0.045]'
                            }`}
                          >
                            <span
                              className={`mt-0.5 w-6 h-6 rounded-lg shrink-0 flex items-center justify-center transition-colors ${
                                isActive
                                  ? darkHeader
                                    ? 'bg-[#057CEB]/25 text-[#7DC0FF]'
                                    : 'bg-[#057CEB]/12 text-[#057CEB]'
                                  : darkHeader
                                    ? 'bg-[#F5F1E9]/7 text-[#B8B1A4] group-hover/item:text-[#F5F1E9]'
                                    : 'bg-[#232323]/[0.05] text-[#6B645A] group-hover/item:text-[#232323]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" strokeWidth={1.6} />
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`text-[13px] font-medium leading-tight truncate ${
                                    isActive
                                      ? darkHeader
                                        ? 'text-[#FAF7F2]'
                                        : 'text-[#0E243B]'
                                      : ''
                                  }`}
                                >
                                  {sec.label}
                                </span>
                                {sec.badge === 'In Progress' && (
                                  <span className="nav-soon-box shrink-0 inline-flex items-center justify-center px-1.5 py-[1px] rounded-[3px] border border-[#0468C7] bg-[#057CEB] text-white text-[7.5px] leading-none font-medium lowercase tracking-[0.05em]">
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
                                {sec.badge === 'Admin Preview' && (
                                  <span
                                    className={`shrink-0 text-[9px] uppercase tracking-[0.06em] ${
                                      darkHeader ? 'text-[#E8C170]' : 'text-[#8B6420]'
                                    }`}
                                  >
                                    Preview
                                  </span>
                                )}
                              </div>
                              <p
                                className={`text-[11px] leading-snug mt-0.5 line-clamp-1 ${
                                  darkHeader ? 'text-[#9E978B]' : 'text-[#6B645A]'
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
                ))}
              </div>
            )}
          </div>

          {/* Quiet footer note */}
          <div
            className={`px-5 py-2.5 border-t text-[11px] flex items-center justify-between shrink-0 ${
              darkHeader
                ? 'border-[#F5F1E9]/10 bg-[#151412]/55 text-[#A7A094]'
                : 'border-[#232323]/8 bg-[#EDE6D9]/45 text-[#5E584F]'
            }`}
          >
            <span>Explore freely without an account.</span>
            <span className="opacity-80">Use arrow keys or Esc to close</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
