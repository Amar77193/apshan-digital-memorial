/**
 * Centralized ParkTimeSystem for Apshan Thapa Magar Memorial Park.
 *
 * Pure TypeScript (no Three.js runtime imports) so it can be unit-tested with node:test
 * and consumed identically by the 3D lighting rig, sky shader, moon controller,
 * park illumination controller, and visitor time display.
 *
 * Supports:
 * - Mode A ('realtime'): real-world clock in configured park timezone (default: Asia/Kathmandu)
 * - Mode B ('accelerated'): smooth simulated 24-hour cycle (configurable real-minute duration)
 * - Mode C ('manual'): fixed time or curated time-of-day preset
 * - Optional local-only visitor preview preset override (never mutates global mode)
 */

export type ParkTimeMode = 'realtime' | 'accelerated' | 'manual';

export type TimeOfDayPreset =
  | 'dawn'
  | 'sunrise'
  | 'morning'
  | 'midday'
  | 'afternoon'
  | 'golden_hour'
  | 'sunset'
  | 'blue_hour'
  | 'night'
  | 'late_night'
  | 'full_moon';

export type MoonPhaseName =
  | 'New Moon'
  | 'Waxing Crescent'
  | 'First Quarter'
  | 'Waxing Gibbous'
  | 'Full Moon'
  | 'Waning Gibbous'
  | 'Last Quarter'
  | 'Waning Crescent';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface ParkTimeConfig {
  mode: ParkTimeMode;
  timezone: string;
  latitudeDeg: number;
  longitudeDeg: number;
  /** Real minutes per full 24h simulated day in 'accelerated' mode. */
  cycleDurationMinutes: number;
  /** Manual hour in [0, 24) when mode === 'manual'. */
  manualHour: number;
  /** Optional moon phase override (0..1, 0.5 = Full Moon). Null = real calendar phase. */
  moonPhaseOverride: number | null;
  /** Whether visitors may use a local-only preview override. */
  allowVisitorPreview: boolean;
}

export interface SunState {
  azimuthRad: number;
  elevationRad: number;
  elevationDeg: number;
  dir: Vec3Like;
  visible: boolean;
}

export interface MoonState {
  phase: number; // 0..1 (0 = New, 0.5 = Full)
  phaseName: MoonPhaseName;
  illumination: number; // 0..1
  elevationDeg: number;
  elevationRad: number;
  azimuthRad: number;
  dir: Vec3Like;
  visible: boolean;
}

export interface ParkAtmosphereState {
  hourDecimal: number; // 0..24
  formattedTime: string; // HH:MM
  phaseId: TimeOfDayPreset;
  phaseLabel: string;
  isNight: boolean;
  isPreviewActive: boolean;
  mode: ParkTimeMode;
  timezone: string;
  sun: SunState;
  moon: MoonState;
  // Continuous interpolated lighting colors (hex strings)
  skyTopHex: string;
  skyMidHex: string;
  skyHorizonHex: string;
  skyGroundHex: string;
  fogColorHex: string;
  fogNear: number;
  fogFar: number;
  sunColorHex: string;
  sunIntensity: number;
  moonColorHex: string;
  moonIntensity: number;
  hemiSkyHex: string;
  hemiGroundHex: string;
  hemiIntensity: number;
  fillColorHex: string;
  fillIntensity: number;
  starOpacity: number;
  /** 0 (broad daylight) -> 1 (full dusk/night illumination). */
  artificialLightFactor: number;
  exposure: number;
  waterTintHex: string;
  waterRoughness: number;
}

export const DEFAULT_PARK_TIME_CONFIG: ParkTimeConfig = {
  mode: 'realtime',
  timezone: 'Asia/Kathmandu',
  latitudeDeg: 27.7172,
  longitudeDeg: 85.324,
  cycleDurationMinutes: 24,
  manualHour: 10.5,
  moonPhaseOverride: null,
  allowVisitorPreview: true,
};

export const TIME_OF_DAY_PRESETS: {
  id: TimeOfDayPreset;
  label: string;
  hour: number;
  moonPhase?: number;
}[] = [
  { id: 'dawn', label: 'Dawn', hour: 5.4 },
  { id: 'sunrise', label: 'Sunrise', hour: 6.2 },
  { id: 'morning', label: 'Morning', hour: 8.5 },
  { id: 'midday', label: 'Midday', hour: 12.5 },
  { id: 'afternoon', label: 'Afternoon', hour: 15.2 },
  { id: 'golden_hour', label: 'Golden Hour', hour: 17.4 },
  { id: 'sunset', label: 'Sunset', hour: 18.2 },
  { id: 'blue_hour', label: 'Blue Hour', hour: 18.9 },
  { id: 'night', label: 'Night', hour: 21.0 },
  { id: 'late_night', label: 'Late Night', hour: 1.5 },
  { id: 'full_moon', label: 'Full Moon', hour: 22.5, moonPhase: 0.5 },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const k = clamp01(t);
  const [ar, ag, ab] = hexToRgb(hexA);
  const [br, bg, bb] = hexToRgb(hexB);
  return rgbToHex(lerp(ar, br, k), lerp(ag, bg, k), lerp(ab, bb, k));
}

/** Read current local hour (0..24) & date parts inside the configured timezone. */
export function getClockInTimezone(date: Date, timezone: string): {
  year: number;
  month: number;
  day: number;
  hourDecimal: number;
  formattedTime: string;
} {
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const year = get('year') || date.getUTCFullYear();
    const month = get('month') || date.getUTCMonth() + 1;
    const day = get('day') || date.getUTCDate();
    const hhRaw = get('hour');
    const hh = hhRaw === 24 ? 0 : hhRaw;
    const mm = get('minute');
    const ss = get('second');
    const hourDecimal = hh + mm / 60 + ss / 3600;
    const formattedTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    return { year, month, day, hourDecimal, formattedTime };
  } catch {
    const hh = date.getHours();
    const mm = date.getMinutes();
    const ss = date.getSeconds();
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hourDecimal: hh + mm / 60 + ss / 3600,
      formattedTime: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    };
  }
}

export function formatHourDecimal(hourDecimal: number): string {
  const norm = ((hourDecimal % 24) + 24) % 24;
  const hh = Math.floor(norm);
  const mm = Math.floor((norm - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Calculate astronomical synodic moon phase [0..1) from UTC date. */
export function calculateMoonPhaseFromDate(date: Date): {
  phase: number;
  phaseName: MoonPhaseName;
  illumination: number;
} {
  // Known new moon reference: Jan 6, 2000 18:14 UTC
  const knownNewMoonMs = Date.UTC(2000, 0, 6, 18, 14, 0);
  const synodicDays = 29.53058867;
  const daysSince = (date.getTime() - knownNewMoonMs) / 86_400_000;
  const phase = (((daysSince / synodicDays) % 1) + 1) % 1;
  return describeMoonPhase(phase);
}

export function describeMoonPhase(phaseInput: number): {
  phase: number;
  phaseName: MoonPhaseName;
  illumination: number;
} {
  const phase = ((phaseInput % 1) + 1) % 1;
  const illumination = 0.5 * (1 - Math.cos(phase * Math.PI * 2));
  let phaseName: MoonPhaseName;
  if (phase < 0.0625 || phase >= 0.9375) phaseName = 'New Moon';
  else if (phase < 0.1875) phaseName = 'Waxing Crescent';
  else if (phase < 0.3125) phaseName = 'First Quarter';
  else if (phase < 0.4375) phaseName = 'Waxing Gibbous';
  else if (phase < 0.5625) phaseName = 'Full Moon';
  else if (phase < 0.6875) phaseName = 'Waning Gibbous';
  else if (phase < 0.8125) phaseName = 'Last Quarter';
  else phaseName = 'Waning Crescent';
  return { phase, phaseName, illumination };
}

function dayOfYear(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 0);
  const now = Date.UTC(year, month - 1, day);
  return Math.floor((now - start) / 86_400_000);
}

/** Realistic solar arc using park latitude & day-of-year declination. */
export function computeSunState(
  hourDecimal: number,
  latitudeDeg: number,
  year: number,
  month: number,
  day: number,
): SunState {
  const doy = dayOfYear(year, month, day);
  const declDeg = 23.44 * Math.sin(((2 * Math.PI) / 365) * (doy - 81));
  const declRad = (declDeg * Math.PI) / 180;
  const latRad = (latitudeDeg * Math.PI) / 180;

  // Hour angle: 0 at solar noon (12:00), -PI/2 at 06:00, +PI/2 at 18:00
  const hourAngleRad = ((hourDecimal - 12) * 15 * Math.PI) / 180;

  const sinEl =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
  const elevationRad = Math.asin(Math.max(-1, Math.min(1, sinEl)));
  const elevationDeg = (elevationRad * 180) / Math.PI;

  const cosEl = Math.max(0.001, Math.cos(elevationRad));
  const cosAz = (Math.sin(declRad) - Math.sin(latRad) * sinEl) / (Math.cos(latRad) * cosEl);
  let azimuthRad = Math.acos(Math.max(-1, Math.min(1, cosAz)));
  if (hourAngleRad > 0) azimuthRad = Math.PI * 2 - azimuthRad;

  // World mapping: +X East, -Z North, +Z South, +Y Up
  const horiz = Math.cos(elevationRad);
  const x = Math.sin(azimuthRad) * horiz;
  const y = Math.sin(elevationRad);
  const z = -Math.cos(azimuthRad) * horiz;

  return {
    azimuthRad,
    elevationRad,
    elevationDeg,
    dir: { x, y, z },
    visible: elevationDeg > -3.5,
  };
}

/** Plausible moon arc roughly opposite the sun, offset by lunar phase angle. */
export function computeMoonState(
  hourDecimal: number,
  date: Date,
  latitudeDeg: number,
  year: number,
  month: number,
  day: number,
  moonPhaseOverride: number | null,
): MoonState {
  const phaseInfo =
    moonPhaseOverride !== null ? describeMoonPhase(moonPhaseOverride) : calculateMoonPhaseFromDate(date);
  // Shift effective hour so Full Moon (0.5) culminates near midnight; New Moon near noon
  const moonHour = ((hourDecimal - phaseInfo.phase * 24) % 24 + 24) % 24;
  const arc = computeSunState(moonHour, latitudeDeg * 0.85, year, month, day);
  return {
    ...phaseInfo,
    azimuthRad: arc.azimuthRad,
    elevationRad: arc.elevationRad,
    elevationDeg: arc.elevationDeg,
    dir: arc.dir,
    visible: arc.elevationDeg > -1.0 && phaseInfo.illumination > 0.04,
  };
}

interface ColorStop {
  el: number; // sun elevation in degrees
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  skyGround: string;
  fog: string;
  sunCol: string;
  hemiSky: string;
  hemiGround: string;
  waterTint: string;
}

const ATMOSPHERE_STOPS: ColorStop[] = [
  {
    el: -18,
    skyTop: '#081020',
    skyMid: '#0F1B33',
    skyHorizon: '#182742',
    skyGround: '#0F1622',
    fog: '#141F33',
    sunCol: '#5E78A3',
    hemiSky: '#3A537E',
    hemiGround: '#1D2229',
    waterTint: '#162836',
  },
  {
    el: -8, // Blue hour
    skyTop: '#16294A',
    skyMid: '#2D4872',
    skyHorizon: '#566485',
    skyGround: '#242A36',
    fog: '#3C4962',
    sunCol: '#D48A6A',
    hemiSky: '#5874A1',
    hemiGround: '#292C2F',
    waterTint: '#254052',
  },
  {
    el: -1, // Sunset / Dawn glow
    skyTop: '#32537D',
    skyMid: '#8C7A82',
    skyHorizon: '#E0A172',
    skyGround: '#544A42',
    fog: '#C69D82',
    sunCol: '#FFAF70',
    hemiSky: '#B8A0A4',
    hemiGround: '#433A31',
    waterTint: '#4A6370',
  },
  {
    el: 7, // Golden hour
    skyTop: '#5785B0',
    skyMid: '#9EB8CC',
    skyHorizon: '#EED2AE',
    skyGround: '#8B897A',
    fog: '#DFCFC0',
    sunCol: '#FFD396',
    hemiSky: '#C7D6DF',
    hemiGround: '#494235',
    waterTint: '#4D7984',
  },
  {
    el: 22, // Morning / Afternoon
    skyTop: '#7BA6C9',
    skyMid: '#B8CFE0',
    skyHorizon: '#E2E9E4',
    skyGround: '#B6C0B4',
    fog: '#DCE4DE',
    sunCol: '#FFF1D4',
    hemiSky: '#CFE0EA',
    hemiGround: '#464234',
    waterTint: '#46747F',
  },
  {
    el: 60, // Midday
    skyTop: '#6E9FC8',
    skyMid: '#ACCBE0',
    skyHorizon: '#E4ECE9',
    skyGround: '#BEC9BD',
    fog: '#DEE6E2',
    sunCol: '#FFFBF2',
    hemiSky: '#D9E8F2',
    hemiGround: '#4E4A3A',
    waterTint: '#427684',
  },
];

function sampleAtmospherePalette(sunElDeg: number): ColorStop {
  if (sunElDeg <= ATMOSPHERE_STOPS[0].el) return ATMOSPHERE_STOPS[0];
  const last = ATMOSPHERE_STOPS[ATMOSPHERE_STOPS.length - 1];
  if (sunElDeg >= last.el) return last;
  for (let i = 0; i < ATMOSPHERE_STOPS.length - 1; i += 1) {
    const a = ATMOSPHERE_STOPS[i];
    const b = ATMOSPHERE_STOPS[i + 1];
    if (sunElDeg >= a.el && sunElDeg <= b.el) {
      const t = smoothstep(a.el, b.el, sunElDeg);
      return {
        el: sunElDeg,
        skyTop: lerpHex(a.skyTop, b.skyTop, t),
        skyMid: lerpHex(a.skyMid, b.skyMid, t),
        skyHorizon: lerpHex(a.skyHorizon, b.skyHorizon, t),
        skyGround: lerpHex(a.skyGround, b.skyGround, t),
        fog: lerpHex(a.fog, b.fog, t),
        sunCol: lerpHex(a.sunCol, b.sunCol, t),
        hemiSky: lerpHex(a.hemiSky, b.hemiSky, t),
        hemiGround: lerpHex(a.hemiGround, b.hemiGround, t),
        waterTint: lerpHex(a.waterTint, b.waterTint, t),
      };
    }
  }
  return ATMOSPHERE_STOPS[3];
}

function classifyPhase(hourDecimal: number, sunElDeg: number): { id: TimeOfDayPreset; label: string } {
  if (sunElDeg < -12) {
    return hourDecimal >= 0 && hourDecimal < 4.5
      ? { id: 'late_night', label: 'Late Night' }
      : { id: 'night', label: 'Night' };
  }
  if (sunElDeg < -4) {
    return hourDecimal < 12
      ? { id: 'dawn', label: 'Dawn' }
      : { id: 'blue_hour', label: 'Blue Hour' };
  }
  if (sunElDeg < 4) {
    return hourDecimal < 12
      ? { id: 'sunrise', label: 'Sunrise' }
      : { id: 'sunset', label: 'Sunset' };
  }
  if (sunElDeg < 16) {
    return hourDecimal < 12
      ? { id: 'morning', label: 'Morning' }
      : { id: 'golden_hour', label: 'Golden Hour' };
  }
  if (hourDecimal >= 11 && hourDecimal < 14.5) {
    return { id: 'midday', label: 'Midday' };
  }
  return hourDecimal < 12
    ? { id: 'morning', label: 'Morning' }
    : { id: 'afternoon', label: 'Afternoon' };
}

/** Evaluate full continuous ParkAtmosphereState for any given real Date, config, and optional local preview. */
export function evaluateParkAtmosphere(
  nowDate: Date,
  config: ParkTimeConfig,
  simElapsedSec = 0,
  previewPreset: TimeOfDayPreset | null = null,
): ParkAtmosphereState {
  const realClock = getClockInTimezone(nowDate, config.timezone);
  let hourDecimal = realClock.hourDecimal;
  let effectiveMoonOverride = config.moonPhaseOverride;
  let isPreviewActive = false;

  if (previewPreset && config.allowVisitorPreview) {
    const found = TIME_OF_DAY_PRESETS.find((p) => p.id === previewPreset);
    if (found) {
      hourDecimal = found.hour;
      if (typeof found.moonPhase === 'number') effectiveMoonOverride = found.moonPhase;
      isPreviewActive = true;
    }
  } else if (config.mode === 'manual') {
    hourDecimal = ((config.manualHour % 24) + 24) % 24;
  } else if (config.mode === 'accelerated') {
    const durationSec = Math.max(60, config.cycleDurationMinutes * 60);
    const offsetHours = (simElapsedSec / durationSec) * 24;
    hourDecimal = (realClock.hourDecimal + offsetHours) % 24;
  }

  const sun = computeSunState(
    hourDecimal,
    config.latitudeDeg,
    realClock.year,
    realClock.month,
    realClock.day,
  );
  const moon = computeMoonState(
    hourDecimal,
    nowDate,
    config.latitudeDeg,
    realClock.year,
    realClock.month,
    realClock.day,
    effectiveMoonOverride,
  );

  const pal = sampleAtmospherePalette(sun.elevationDeg);
  const { id: phaseId, label: phaseLabel } = classifyPhase(hourDecimal, sun.elevationDeg);

  // Smooth continuous illumination scalars driven by sun elevation (no hard cutoffs!)
  const dayFactor = smoothstep(-4, 18, sun.elevationDeg);
  const nightFactor = 1 - smoothstep(-11, 2, sun.elevationDeg);
  const artificialLightFactor = 1 - smoothstep(-6, 8, sun.elevationDeg);
  const starOpacity = (1 - smoothstep(-12, -2, sun.elevationDeg)) * 0.92;

  const sunIntensity = lerp(0, 1.85, smoothstep(-2.5, 22, sun.elevationDeg));
  const moonElFactor = smoothstep(-1, 20, moon.elevationDeg);
  // Subtle peaceful moonlight — visible enough to navigate comfortably, scaled by phase
  const moonIntensity = nightFactor * moonElFactor * lerp(0.18, 0.52, moon.illumination);
  const hemiIntensity = lerp(0.32 + moon.illumination * 0.14, 0.78, dayFactor);
  const fillIntensity = lerp(0.18, 0.3, dayFactor);
  const exposure = lerp(0.92, 1.02, dayFactor);

  return {
    hourDecimal,
    formattedTime: formatHourDecimal(hourDecimal),
    phaseId,
    phaseLabel: isPreviewActive && previewPreset === 'full_moon' ? 'Full Moon' : phaseLabel,
    isNight: sun.elevationDeg < -3,
    isPreviewActive,
    mode: config.mode,
    timezone: config.timezone,
    sun,
    moon,
    skyTopHex: pal.skyTop,
    skyMidHex: pal.skyMid,
    skyHorizonHex: pal.skyHorizon,
    skyGroundHex: pal.skyGround,
    fogColorHex: pal.fog,
    fogNear: lerp(85, 125, dayFactor),
    fogFar: lerp(340, 500, dayFactor),
    sunColorHex: pal.sunCol,
    sunIntensity,
    moonColorHex: '#9EBBE0',
    moonIntensity,
    hemiSkyHex: pal.hemiSky,
    hemiGroundHex: pal.hemiGround,
    hemiIntensity,
    fillColorHex: lerpHex('#5B76A1', '#BED3E0', dayFactor),
    fillIntensity,
    starOpacity,
    artificialLightFactor,
    exposure,
    waterTintHex: pal.waterTint,
    waterRoughness: lerp(0.12, 0.17, dayFactor),
  };
}
