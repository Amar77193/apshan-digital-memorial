import { useId } from 'react';
import { LIVING_WATER_CONFIG } from '../../lib/livingWaterConfig';

interface TitleWaterReflectionProps {
  text: string;
  liteMode?: boolean;
  paused?: boolean;
  reducedMotion?: boolean;
  darkSurface?: boolean;
}

/**
 * Feature 4: Renders a faint, mirrored reflection beneath the navbar title
 * with a gentle SVG turbulence waver. Strictly decorative (aria-hidden,
 * pointer-events: none) and disabled automatically in Lite or reduced-motion mode.
 */
export function TitleWaterReflection({
  text,
  liteMode = false,
  paused = false,
  reducedMotion = false,
  darkSurface = false,
}: TitleWaterReflectionProps) {
  const uid = useId().replace(/:/g, '');
  const filterId = `water-title-reflect-${uid}`;

  if (!LIVING_WATER_CONFIG.titleReflection.enabled || liteMode || reducedMotion) {
    return null;
  }

  const baseIntensity = Math.min(0.45, Math.max(0.08, LIVING_WATER_CONFIG.titleReflection.intensity));
  const opacity = darkSurface ? baseIntensity : Math.min(0.2, baseIntensity * 0.78);
  const speed = Math.max(0.4, LIVING_WATER_CONFIG.titleReflection.speed);
  const cycleSec = (9 / speed).toFixed(2);

  return (
    <span aria-hidden="true" className="water-title-reflection-wrap">
      <svg className="sr-only" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter id={filterId} x="-6%" y="-20%" width="112%" height="140%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.014 0.08"
              numOctaves="1"
              seed="7"
              result="noise"
            >
              {!paused && (
                <animate
                  attributeName="baseFrequency"
                  dur={`${cycleSec}s`}
                  values="0.014 0.08;0.022 0.11;0.012 0.075;0.014 0.08"
                  repeatCount="indefinite"
                />
              )}
            </feTurbulence>
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="2.4"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>
      <span
        className="water-title-reflection-copy"
        style={{
          opacity,
          filter: `url(#${filterId})`,
        }}
      >
        {text}
      </span>
    </span>
  );
}
