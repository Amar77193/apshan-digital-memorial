import { useEffect, useState } from 'react';
import {
  LIVING_WATER_CONFIG,
  resolveWaterTimeTheme,
  type WaterTimeTheme,
} from '../../lib/livingWaterConfig';

const FIREFLIES = [
  { left: '12%', top: '34%', size: 3.5, duration: '7.4s', delay: '0s', drift: 'a' },
  { left: '29%', top: '62%', size: 3, duration: '9.2s', delay: '-2.1s', drift: 'b' },
  { left: '48%', top: '28%', size: 4, duration: '8.4s', delay: '-3.4s', drift: 'a' },
  { left: '66%', top: '56%', size: 3, duration: '10.6s', delay: '-1.2s', drift: 'b' },
  { left: '81%', top: '32%', size: 3.5, duration: '8.8s', delay: '-4.5s', drift: 'a' },
  { left: '91%', top: '64%', size: 2.8, duration: '9.8s', delay: '-2.9s', drift: 'b' },
] as const;

const MOON_BARS = [
  { top: '20%', width: '56px', delay: '0s', duration: '4.6s' },
  { top: '38%', width: '74px', delay: '-1.4s', duration: '5.4s' },
  { top: '56%', width: '62px', delay: '-2.7s', duration: '4.9s' },
  { top: '74%', width: '44px', delay: '-0.8s', duration: '5.8s' },
] as const;

/**
 * Resolves and gently updates the visitor's local time-of-day water theme
 * (supporting ?time=dawn|day|dusk|night for previews).
 */
export function useWaterTimeTheme(): WaterTimeTheme {
  const [theme, setTheme] = useState<WaterTimeTheme>(() => {
    if (typeof window === 'undefined') return 'day';
    return resolveWaterTimeTheme(new Date(), window.location.search);
  });

  useEffect(() => {
    if (!LIVING_WATER_CONFIG.timeOfDay.enabled) {
      setTheme('day');
      return;
    }

    const refresh = () => {
      setTheme(resolveWaterTimeTheme(new Date(), window.location.search));
    };

    refresh();
    window.addEventListener('popstate', refresh);
    const interval = window.setInterval(refresh, LIVING_WATER_CONFIG.timeOfDay.pollIntervalMs);

    return () => {
      window.removeEventListener('popstate', refresh);
      window.clearInterval(interval);
    };
  }, []);

  return theme;
}

/**
 * Feature 1: Cross-fading time-of-day water atmosphere behind the navbar text.
 * Includes shimmering moon reflection and 6 warm fireflies during Night (19–5).
 */
export function TimeOfDayWaterLayer({
  theme,
  liteMode = false,
}: {
  theme: WaterTimeTheme;
  liteMode?: boolean;
}) {
  if (!LIVING_WATER_CONFIG.timeOfDay.enabled) return null;

  const isNight = theme === 'night';

  return (
    <div className="water-time-layer" aria-hidden="true">
      {/* Dawn (5–8): peach and pale gold wash */}
      <div
        className="water-time-wash water-time-wash-dawn"
        data-active={theme === 'dawn' ? 'true' : 'false'}
      />
      {/* Day (8–17): serene paper and mist aqua */}
      <div
        className="water-time-wash water-time-wash-day"
        data-active={theme === 'day' ? 'true' : 'false'}
      />
      {/* Dusk (17–19): warm amber into soft violet */}
      <div
        className="water-time-wash water-time-wash-dusk"
        data-active={theme === 'dusk' ? 'true' : 'false'}
      />
      {/* Night (19–5): deep navy water, shimmering moon reflection, and 6 fireflies */}
      <div
        className="water-time-wash water-time-wash-night"
        data-active={isNight ? 'true' : 'false'}
      />

      {/* Moon shimmering water reflection (cross-fades in at night) */}
      {!liteMode && (
        <div
          className="water-moon-layer"
          data-active={isNight ? 'true' : 'false'}
        >
          <span className="water-moon-halo" />
          <div className="water-moon-shimmer">
            {MOON_BARS.map((bar, idx) => (
              <span
                key={idx}
                className="water-moon-bar"
                style={{
                  top: bar.top,
                  width: bar.width,
                  animationDelay: bar.delay,
                  animationDuration: bar.duration,
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* 6 gentle glowing fireflies drifting across the night water */}
      {!liteMode && (
        <div
          className="water-firefly-layer"
          data-active={isNight ? 'true' : 'false'}
        >
          {FIREFLIES.map((fly, idx) => (
            <span
              key={idx}
              className={`water-firefly water-firefly-${fly.drift}`}
              style={{
                left: fly.left,
                top: fly.top,
                width: `${fly.size}px`,
                height: `${fly.size}px`,
                animationDuration: fly.duration,
                animationDelay: fly.delay,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
