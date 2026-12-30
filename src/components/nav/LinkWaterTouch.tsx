import { computeLinkEffectDurationMs, type LinkWaterEffectType } from '../../lib/linkWaterEffects';
import { LIVING_WATER_CONFIG } from '../../lib/livingWaterConfig';

interface LinkWaterTouchProps {
  effect: LinkWaterEffectType;
  label: string;
  pulseKey: number;
}

const BASE_DURATION_BY_EFFECT: Record<LinkWaterEffectType, number> = {
  'photo-frame': 820,
  'river-line': 780,
  'water-lens': 800,
  'chat-bubbles': 840,
  'word-reflection': 820,
  'sound-ripples': 820,
  'lotus-petal': 850,
  'clock-dial': 840,
};

/**
 * Feature 3: Renders a calm, short (<900ms), aria-hidden water micro-interaction
 * strictly around or behind a navbar link label without distorting its letters.
 */
export function LinkWaterTouch({ effect, label, pulseKey }: LinkWaterTouchProps) {
  if (!LIVING_WATER_CONFIG.linkTouches.enabled || pulseKey <= 0) return null;

  const durationMs = computeLinkEffectDurationMs(
    Math.min(BASE_DURATION_BY_EFFECT[effect], LIVING_WATER_CONFIG.linkTouches.maxDurationMs),
    LIVING_WATER_CONFIG.linkTouches.speed,
  );

  const style = {
    animationDuration: `${durationMs}ms`,
  };

  return (
    <span
      key={pulseKey}
      aria-hidden="true"
      data-water-effect={effect}
      className={`link-water-touch link-water-${effect}`}
      style={style}
    >
      {effect === 'photo-frame' && (
        <span className="lwt-photo-frame" style={style}>
          <span className="lwt-photo-corner lwt-photo-corner-tl" />
          <span className="lwt-photo-corner lwt-photo-corner-br" />
        </span>
      )}

      {effect === 'river-line' && (
        <svg
          className="lwt-river-svg"
          viewBox="0 0 100 10"
          preserveAspectRatio="none"
          focusable="false"
        >
          <path
            className="lwt-river-path"
            style={style}
            d="M2,6 C20,1.5 34,9.5 52,5 C70,1 84,8.5 98,4.5"
            fill="none"
            strokeWidth="1.35"
            strokeLinecap="round"
            pathLength="100"
          />
        </svg>
      )}

      {effect === 'water-lens' && (
        <span className="lwt-water-lens" style={style}>
          <span className="lwt-water-lens-glint" />
        </span>
      )}

      {effect === 'chat-bubbles' && (
        <span className="lwt-bubbles-wrap">
          <span className="lwt-bubble lwt-bubble-left" style={style} />
          <span className="lwt-bubble lwt-bubble-right" style={style} />
        </span>
      )}

      {effect === 'word-reflection' && (
        <span className="lwt-reflection-text" style={style}>
          {label}
        </span>
      )}

      {effect === 'sound-ripples' && (
        <span className="lwt-ripples-wrap">
          <span className="lwt-sound-ring lwt-sound-ring-1" style={style} />
          <span className="lwt-sound-ring lwt-sound-ring-2" style={style} />
        </span>
      )}

      {effect === 'lotus-petal' && (
        <span className="lwt-lotus-wrap">
          <svg
            className="lwt-lotus-leaf"
            style={style}
            viewBox="0 0 40 16"
            focusable="false"
          >
            <path
              d="M20,14 C11,14 4,10.5 4,7 C4,4.2 10.5,2.2 18.2,2.6 L20,7.2 L21.8,2.6 C29.5,2.2 36,4.2 36,7 C36,10.5 29,14 20,14 Z"
              fill="currentColor"
            />
          </svg>
          <span className="lwt-lotus-petal" style={style} />
        </span>
      )}

      {effect === 'clock-dial' && (
        <span className="lwt-clock-wrap">
          <svg
            className="lwt-clock-ring lwt-clock-ring-1"
            style={style}
            viewBox="0 0 48 48"
            focusable="false"
          >
            <circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" strokeWidth="1" />
            <line x1="24" y1="3" x2="24" y2="7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <line x1="24" y1="41" x2="24" y2="45" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <line x1="3" y1="24" x2="7" y2="24" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <line x1="41" y1="24" x2="45" y2="24" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
          <span className="lwt-clock-ring-2" style={style} />
        </span>
      )}
    </span>
  );
}
