import type { FloatingGardenFlower } from '../../lib/dawnBackdrop';

interface DawnHorizonWaterProps {
  flowers: FloatingGardenFlower[];
  paused?: boolean;
  tabHidden?: boolean;
}

function FloatingFlowerSvg({ color }: { color: string }) {
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" fill="none" aria-hidden="true" focusable="false">
      {/* Subtle lily pad base on the water */}
      <ellipse cx="10" cy="10.8" rx="7.6" ry="2.2" fill="#3E7F8A" opacity="0.24" />
      {/* Gentle petals */}
      <ellipse cx="6.2" cy="7.5" rx="3.4" ry="1.9" transform="rotate(-24 6.2 7.5)" fill={color} opacity="0.88" />
      <ellipse cx="13.8" cy="7.5" rx="3.4" ry="1.9" transform="rotate(24 13.8 7.5)" fill={color} opacity="0.88" />
      <ellipse cx="10" cy="6.2" rx="3" ry="2.8" fill={color} opacity="0.96" />
      {/* Warm golden center */}
      <circle cx="10" cy="7.1" r="1.4" fill="#D8B16E" opacity="0.85" />
    </svg>
  );
}

/**
 * 4 & 5. Layered misty hills (inline SVG) reflected in calm dawn water (#3E7F8A)
 * with a gentle shimmer and up to 10 real visitor flowers floating slowly.
 */
export function DawnHorizonWater({
  flowers,
  paused = false,
  tabHidden = false,
}: DawnHorizonWaterProps) {
  const isStill = paused || tabHidden;

  return (
    <div
      aria-hidden="true"
      data-still={isStill ? 'true' : 'false'}
      className="dawn-horizon-wrap"
    >
      {/* Upper soft fade into warm paper */}
      <div className="dawn-horizon-top-fade" />

      {/* Layered misty hills (inline SVG) */}
      <svg
        viewBox="0 0 1440 110"
        preserveAspectRatio="none"
        className="dawn-hills-svg"
        focusable="false"
      >
        <path
          d="M0,78 C160,34 320,26 480,52 C660,82 820,20 1040,42 C1210,58 1340,36 1440,56 L1440,110 L0,110 Z"
          fill="#3E7F8A"
          opacity="0.10"
        />
        <path
          d="M0,88 C190,48 390,72 600,56 C780,42 960,84 1160,60 C1280,46 1370,64 1440,74 L1440,110 L0,110 Z"
          fill="#3E7F8A"
          opacity="0.14"
        />
        <path
          d="M0,98 C240,76 470,96 720,82 C980,68 1220,94 1440,86 L1440,110 L0,110 Z"
          fill="#3E7F8A"
          opacity="0.17"
        />
      </svg>

      {/* Calm horizon water line */}
      <div className="dawn-horizon-waterline" />

      {/* Reflected still water (#3E7F8A at low opacity) with gentle shimmer */}
      <div className="dawn-water-reflection-band">
        <svg
          viewBox="0 0 1440 110"
          preserveAspectRatio="none"
          className="dawn-hills-reflection-svg"
          focusable="false"
        >
          <path
            d="M0,78 C160,34 320,26 480,52 C660,82 820,20 1040,42 C1210,58 1340,36 1440,56 L1440,110 L0,110 Z"
            fill="#3E7F8A"
            opacity="0.08"
          />
          <path
            d="M0,88 C190,48 390,72 600,56 C780,42 960,84 1160,60 C1280,46 1370,64 1440,74 L1440,110 L0,110 Z"
            fill="#3E7F8A"
            opacity="0.11"
          />
          <path
            d="M0,98 C240,76 470,96 720,82 C980,68 1220,94 1440,86 L1440,110 L0,110 Z"
            fill="#3E7F8A"
            opacity="0.13"
          />
        </svg>

        {/* Subtle slow shimmer planes */}
        <div className="dawn-water-shimmer dawn-water-shimmer-1" />
        <div className="dawn-water-shimmer dawn-water-shimmer-2" />

        {/* Real visitor flowers from the memorial garden (up to 10) */}
        {flowers.length > 0 && (
          <div className="dawn-floating-flowers">
            {flowers.map((flower) => (
              <span
                key={flower.id}
                className="dawn-floating-flower"
                style={{
                  left: `${flower.leftPct}%`,
                  bottom: `${flower.bottomPx}px`,
                  transform: `translateX(-50%) scale(${flower.scale})`,
                }}
              >
                <span
                  className="dawn-floating-flower-bob"
                  style={{
                    animationDuration: `${flower.durationSec}s`,
                    animationDelay: `${flower.delaySec}s`,
                  }}
                >
                  <FloatingFlowerSvg color={flower.color} />
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
