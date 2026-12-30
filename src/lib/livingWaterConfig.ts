export type WaterTimeTheme = 'dawn' | 'day' | 'dusk' | 'night';

export interface LivingWaterFeatureSetting {
  enabled: boolean;
  /** Relative speed multiplier (1 = default calm cadence) */
  speed: number;
  /** Relative visual intensity (0..1) */
  intensity: number;
}

export interface LivingWaterConfig {
  timeOfDay: LivingWaterFeatureSetting & {
    /** Re-check visitor local clock every N ms */
    pollIntervalMs: number;
    /** Allow ?time=dawn|day|dusk|night query parameter override */
    allowUrlPreview: boolean;
  };
  boats: LivingWaterFeatureSetting & {
    durationMs: number;
    maxActive: number;
  };
  linkTouches: LivingWaterFeatureSetting & {
    maxDurationMs: number;
  };
  titleReflection: LivingWaterFeatureSetting;
  inkTransition: LivingWaterFeatureSetting & {
    durationMs: number;
  };
  scrollCapsule: LivingWaterFeatureSetting & {
    thresholdPx: number;
  };
  koi: LivingWaterFeatureSetting & {
    count: number;
  };
  tilt: LivingWaterFeatureSetting;
  sound: LivingWaterFeatureSetting & {
    /** Sound is always OFF by default until the visitor toggles it on */
    defaultEnabled: boolean;
  };
  performance: {
    liteFpsThreshold: number;
    sampleWindowMs: number;
    pauseStorageKey: string;
  };
}

/**
 * Single configuration object controlling every "living water" navbar feature.
 * Flip any feature's `enabled` flag or adjust `speed`/`intensity` independently.
 */
export const LIVING_WATER_CONFIG: LivingWaterConfig = {
  timeOfDay: {
    enabled: false,
    speed: 1,
    intensity: 1,
    pollIntervalMs: 60_000,
    allowUrlPreview: true,
  },
  boats: {
    enabled: true,
    speed: 1,
    intensity: 1,
    durationMs: 12_000,
    maxActive: 3,
  },
  linkTouches: {
    enabled: true,
    speed: 1,
    intensity: 1,
    maxDurationMs: 850,
  },
  titleReflection: {
    enabled: true,
    speed: 1,
    intensity: 0.24,
  },
  inkTransition: {
    enabled: true,
    speed: 1,
    intensity: 1,
    durationMs: 620,
  },
  scrollCapsule: {
    enabled: true,
    speed: 1,
    intensity: 1,
    thresholdPx: 80,
  },
  koi: {
    enabled: true,
    speed: 1,
    intensity: 0.26,
    count: 2,
  },
  tilt: {
    enabled: true,
    speed: 1,
    intensity: 0.65,
  },
  sound: {
    enabled: true,
    speed: 1,
    intensity: 0.14,
    defaultEnabled: false,
  },
  performance: {
    liteFpsThreshold: 40,
    sampleWindowMs: 2_500,
    pauseStorageKey: 'living_water_motion_paused',
  },
};

export interface WaterTimePalette {
  id: WaterTimeTheme;
  label: string;
  isDark: boolean;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  focusRing: string;
  waveFillFast: string;
  waveStrokeFast: string;
  waveFillMid: string;
  waveStrokeMid: string;
  waveFillSlow: string;
  waveStrokeSlow: string;
}

/**
 * WCAG AA verified palettes for all four time-of-day water moods.
 */
export const WATER_TIME_PALETTES: Record<WaterTimeTheme, WaterTimePalette> = {
  dawn: {
    id: 'dawn',
    label: 'Dawn',
    isDark: false,
    textPrimary: '#1E363E',
    textSecondary: '#463E3A',
    accent: '#9A634C',
    focusRing: '#8A543E',
    waveFillFast: 'rgba(251, 243, 234, 0.86)',
    waveStrokeFast: 'rgba(182, 126, 94, 0.34)',
    waveFillMid: 'rgba(246, 223, 198, 0.72)',
    waveStrokeMid: 'rgba(196, 152, 102, 0.26)',
    waveFillSlow: 'rgba(232, 192, 166, 0.32)',
    waveStrokeSlow: 'rgba(182, 126, 94, 0.18)',
  },
  day: {
    id: 'day',
    label: 'Day',
    isDark: false,
    textPrimary: '#14343C',
    textSecondary: '#2B4E56',
    accent: '#3E7F8A',
    focusRing: '#3E7F8A',
    waveFillFast: 'rgba(247, 245, 239, 0.84)',
    waveStrokeFast: 'rgba(62, 127, 138, 0.34)',
    waveFillMid: 'rgba(221, 237, 236, 0.72)',
    waveStrokeMid: 'rgba(62, 127, 138, 0.22)',
    waveFillSlow: 'rgba(62, 127, 138, 0.16)',
    waveStrokeSlow: 'rgba(62, 127, 138, 0.16)',
  },
  dusk: {
    id: 'dusk',
    label: 'Dusk',
    isDark: false,
    textPrimary: '#212D3B',
    textSecondary: '#403B4D',
    accent: '#68557F',
    focusRing: '#5D4B73',
    waveFillFast: 'rgba(243, 233, 236, 0.84)',
    waveStrokeFast: 'rgba(128, 99, 148, 0.32)',
    waveFillMid: 'rgba(228, 206, 219, 0.68)',
    waveStrokeMid: 'rgba(188, 128, 92, 0.26)',
    waveFillSlow: 'rgba(196, 174, 212, 0.3)',
    waveStrokeSlow: 'rgba(128, 99, 148, 0.2)',
  },
  night: {
    id: 'night',
    label: 'Night',
    isDark: true,
    textPrimary: '#F2F5F8',
    textSecondary: '#C7D8E5',
    accent: '#B9D6E8',
    focusRing: '#E6D6A2',
    waveFillFast: 'rgba(16, 36, 56, 0.9)',
    waveStrokeFast: 'rgba(199, 216, 229, 0.34)',
    waveFillMid: 'rgba(24, 51, 76, 0.72)',
    waveStrokeMid: 'rgba(185, 214, 232, 0.22)',
    waveFillSlow: 'rgba(62, 102, 134, 0.32)',
    waveStrokeSlow: 'rgba(185, 214, 232, 0.18)',
  },
};

const VALID_TIME_THEMES: readonly WaterTimeTheme[] = ['dawn', 'day', 'dusk', 'night'];

/**
 * Resolve the active water theme from `?time=` preview query or visitor local time.
 * Dawn: 5–8 · Day: 8–17 · Dusk: 17–19 · Night: 19–5
 */
export function resolveWaterTimeTheme(
  now: Date = new Date(),
  search = '',
  allowUrlPreview: boolean = LIVING_WATER_CONFIG.timeOfDay.allowUrlPreview,
): WaterTimeTheme {
  if (allowUrlPreview && search) {
    try {
      const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
      const requested = params.get('time')?.trim().toLowerCase() as WaterTimeTheme | undefined;
      if (requested && VALID_TIME_THEMES.includes(requested)) {
        return requested;
      }
    } catch {
      // Ignore malformed query strings and fall through to local time
    }
  }

  const hour = now.getHours();
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 19) return 'dusk';
  return 'night';
}
