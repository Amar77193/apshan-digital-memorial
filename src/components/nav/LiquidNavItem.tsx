import { useRef, useState, type MouseEvent } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import type { SectionId } from '../../types/memorial';

interface LiquidNavItemProps {
  id: SectionId;
  label: string;
  badge?: string;
  active: boolean;
  darkHeader: boolean;
  compact: boolean;
  onSelect: (id: SectionId) => void;
  onHoverChange: (id: SectionId | null) => void;
  registerRef: (id: SectionId, el: HTMLButtonElement | null) => void;
}

interface RippleState {
  id: number;
  x: number;
  y: number;
}

export function LiquidNavItem({
  id,
  label,
  badge,
  active,
  darkHeader,
  compact,
  onSelect,
  onHoverChange,
  registerRef,
}: LiquidNavItemProps) {
  const prefersReduced = useReducedMotion();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [ripple, setRipple] = useState<RippleState | null>(null);

  const magX = useMotionValue(0);
  const magY = useMotionValue(0);
  const springX = useSpring(magX, { stiffness: 360, damping: 24, mass: 0.45 });
  const springY = useSpring(magY, { stiffness: 360, damping: 24, mass: 0.45 });

  const handlePointerMove = (e: MouseEvent<HTMLButtonElement>) => {
    if (prefersReduced || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    magX.set(Math.max(-2.6, Math.min(2.6, relX * 2.4)));
    magY.set(Math.max(-1.8, Math.min(1.8, relY * 1.6)));
  };

  const handlePointerLeave = () => {
    magX.set(0);
    magY.set(0);
    onHoverChange(null);
  };

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (!prefersReduced && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
      const rippleId = Date.now();
      setRipple({ id: rippleId, x, y });
      window.setTimeout(() => {
        setRipple((curr) => (curr && curr.id === rippleId ? null : curr));
      }, 520);
    }
    onSelect(id);
  };

  return (
    <motion.button
      ref={(el) => {
        btnRef.current = el;
        registerRef(id, el);
      }}
      type="button"
      onClick={handleClick}
      onMouseEnter={() => onHoverChange(id)}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      onFocus={() => onHoverChange(id)}
      onBlur={() => onHoverChange(null)}
      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      aria-current={active ? 'page' : undefined}
      className={`group relative z-10 inline-flex flex-col items-center justify-center rounded-full px-1.5 xl:px-3 leading-none whitespace-nowrap shrink-0 overflow-hidden cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 ${
        compact ? 'py-1.5 text-[11px] xl:text-[12.5px]' : 'py-1.5 xl:py-2 text-[11.5px] xl:text-[13px]'
      } ${
        darkHeader
          ? 'focus-visible:ring-[#66B5FF]/70'
          : 'focus-visible:ring-[#057CEB]/55'
      } ${
        active
          ? darkHeader
            ? 'text-[#FAF7F2] font-medium'
            : 'text-[#18222C] font-medium'
          : darkHeader
            ? 'text-[#C8C2B6] hover:text-[#FAF7F2]'
            : 'text-[#4F4A42] hover:text-[#1A1A1A]'
      } transition-colors duration-200`}
    >
      {/* Subtle click ripple contained inside the liquid item */}
      {ripple && (
        <span
          key={ripple.id}
          aria-hidden="true"
          className={`liquid-click-ripple ${darkHeader ? 'liquid-click-ripple-dark' : ''}`}
          style={{ left: ripple.x, top: ripple.y }}
        />
      )}

      {/* Subtle hover shimmer streak */}
      {!prefersReduced && (
        <span
          aria-hidden="true"
          className={`liquid-item-sheen pointer-events-none absolute inset-0 rounded-full opacity-0 group-hover:opacity-100 ${
            darkHeader ? 'liquid-item-sheen-dark' : ''
          }`}
        />
      )}

      <motion.span
        style={prefersReduced ? undefined : { x: springX, y: springY }}
        className="relative z-10 inline-flex flex-col items-center gap-[2px]"
      >
        <span className="whitespace-nowrap">{label}</span>
        {badge === 'In Progress' && (
          <span
            className={`nav-soon-box inline-flex items-center justify-center px-1.5 py-[1px] rounded-[3px] border text-[7px] leading-none font-medium lowercase tracking-[0.06em] transition-all duration-200 ${
              darkHeader
                ? 'nav-soon-box-dark border-[#2A92F5] bg-[#057CEB] text-white shadow-[0_1px_3px_rgba(5,124,235,0.35)] group-hover:bg-[#046AD0] group-hover:border-[#4AA6FA]'
                : 'border-[#0468C7] bg-[#057CEB] text-white shadow-[0_1px_2px_rgba(5,124,235,0.28)] group-hover:bg-[#046AD0] group-hover:border-[#0356A8]'
            }`}
          >
            soon
          </span>
        )}
        {badge === 'Demo' && (
          <span
            className={`text-[7px] uppercase tracking-[0.08em] leading-none ${
              darkHeader ? 'text-[#9AD1C8]' : 'text-[#3F6359]'
            }`}
          >
            demo
          </span>
        )}
      </motion.span>
    </motion.button>
  );
}
