import { DAWN_MARGIN_PETALS } from '../../lib/dawnBackdrop';

interface DawnWaterBackdropProps {
  paused?: boolean;
  tabHidden?: boolean;
}

/**
 * Calm "still water at dawn" background behind the main memorial page:
 * 1. Top melt: mist aqua (#DDEDEC) fading smoothly into paper (#F5F1E9) over ~320px
 * 2. Behind text: ultra-fine paper grain + one soft warm light (#F3E2CF) breathing over 20s
 * 3. Outer side margins: occasional faint ripple ring (every ~10s) and drifting petals
 *    (max 6 on desktop, max 2 on mobile)
 *
 * Strictly aria-hidden, pointer-events: none, transform/opacity only.
 */
export function DawnWaterBackdrop({ paused = false, tabHidden = false }: DawnWaterBackdropProps) {
  const isStill = paused || tabHidden;

  return (
    <div
      aria-hidden="true"
      data-still={isStill ? 'true' : 'false'}
      className="dawn-backdrop-layer"
    >
      {/* 1. Seamless ~320px mist-aqua (#DDEDEC) melt into paper (#F5F1E9) from the water navbar */}
      <div className="dawn-top-melt" />

      {/* 2. Very fine calm paper grain across the whole main page */}
      <div className="dawn-fine-grain" />

      {/* 2b. Single soft warm dawn light (#F3E2CF) brightening/dimming calmly over 20s */}
      <div className="dawn-warm-light" />

      {/* 3. Outer side-margin faint ripple rings (every 8–12s, alternating sides) */}
      <div className="dawn-margin-ripples">
        <span className="dawn-side-ripple dawn-side-ripple-left" />
        <span className="dawn-side-ripple dawn-side-ripple-right" />
      </div>

      {/* 3b. Outer side-margin drifting flower petals (6 max desktop, 2 max mobile) */}
      <div className="dawn-margin-petals">
        {DAWN_MARGIN_PETALS.map((petal) => (
          <span
            key={petal.id}
            data-mobile-visible={petal.mobileVisible ? 'true' : 'false'}
            className="dawn-petal"
            style={{
              [petal.side]: `${petal.offsetPct}%`,
              width: `${petal.sizePx}px`,
              height: `${Math.round(petal.sizePx * 0.65)}px`,
              backgroundColor: petal.color,
              animationDuration: `${petal.durationSec}s`,
              animationDelay: `${petal.delaySec}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
