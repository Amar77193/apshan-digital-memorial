import type { ContinuingTimeConfig } from '../types/memorial';

export const ASIA_KATHMANDU_TIMEZONE = 'Asia/Kathmandu' as const;
// Nepal Time (NPT) is a fixed UTC+05:45 offset with no Daylight Saving Time.
export const ASIA_KATHMANDU_OFFSET_MINUTES = 5 * 60 + 45;
export const ASIA_KATHMANDU_OFFSET_MS = ASIA_KATHMANDU_OFFSET_MINUTES * 60_000;

export const CONFIRMED_PASSING_DATE_NPT = '2026-12-20';

export const DEFAULT_CONTINUING_TIME_CONFIG: ContinuingTimeConfig = {
  configId: 'main',
  startDate: CONFIRMED_PASSING_DATE_NPT,
  startTime: '',
  startPrecision: 'date_only',
  timezone: ASIA_KATHMANDU_TIMEZONE,
  startTimestampIso: '',
  note: '',
};

// Conical helix parameters:
// 1 full revolution = 24 hours.
// Radius grows smoothly via power curve so both early hours and multi-year structures stay legible.
// Height = SPIRAL_CONE_SLOPE * radius everywhere, guaranteeing an exact ascending circular cone in side view
// and an expanding circular spiral in top view.
export const SPIRAL_HOURS_PER_TURN = 24;
export const SPIRAL_RADIAL_SCALE = 1.85;
export const SPIRAL_RADIAL_POWER = 0.82;
export const SPIRAL_CONE_SLOPE = 1.38;

export interface KathmanduParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
}

export interface CalendarBreakdown {
  years: number;
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export interface ElapsedSnapshot {
  nowMs: number;
  anchorMs: number;
  isExactTime: boolean;
  isFutureAnchor: boolean;
  elapsedMs: number;
  totalSeconds: number;
  totalHoursExact: number;
  completedHours: number;
  totalDaysExact: number;
  completedDays: number;
  dayHours: number;
  dayMinutes: number;
  daySeconds: number;
  calendar: CalendarBreakdown;
  anchorFormatted: string;
  nowFormatted: string;
  startDateFormatted: string;
}

export interface SpiralPoint {
  hours: number;
  x: number;
  y: number;
  z: number;
  r: number;
  theta: number;
}

export interface SpiralBounds {
  maxRadius: number;
  maxHeight: number;
  centerY: number;
  boundingRadius: number;
}

export type MarkerTier = 'origin' | 'hour' | 'day' | 'month' | 'year' | 'current';

export interface SpiralMarkerInfo {
  id: string;
  tier: MarkerTier;
  hours: number;
  point: SpiralPoint;
  title: string;
  subtitle: string;
  dateLabel: string;
  timeLabel: string;
  elapsedLabel: string;
  revolutionNumber: number;
  angleDegrees: number;
  hourWithinDay: number;
  isExactTime: boolean;
}

export interface DailyRingSpec {
  day: number;
  hours: number;
  r: number;
  y: number;
  isMajor: boolean;
}

export interface RadialSpokeSpec {
  hourIndex: number; // 0..23
  angleDeg: number; // 0, 15, 30, ... 345
  angleRad: number;
  tier: 'origin' | 'cardinal' | 'hour';
}

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_LONG_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function daysInGregorianMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
}

export function parseKathmanduDate(
  dateStr: string,
): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2200 || month < 1 || month > 12) return null;
  const maxDay = daysInGregorianMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

export function parseKathmanduTime(
  timeStr: string,
): { hour: number; minute: number; second: number; normalized: string } | null {
  const trimmed = (timeStr || '').trim();
  if (!trimmed) return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(trimmed);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  const second = m[3] ? Number(m[3]) : 0;
  const normalized = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  return { hour, minute, second, normalized };
}

export function kathmanduDateTimeToUtcMs(
  dateStr: string,
  timeStr = '00:00:00',
): number | null {
  const d = parseKathmanduDate(dateStr);
  if (!d) return null;
  const t = parseKathmanduTime(timeStr || '00:00:00');
  if (!t) return null;
  const wallUtc = Date.UTC(d.year, d.month - 1, d.day, t.hour, t.minute, t.second, 0);
  return wallUtc - ASIA_KATHMANDU_OFFSET_MS;
}

export function utcMsToKathmanduParts(utcMs: number): KathmanduParts {
  const shifted = new Date(utcMs + ASIA_KATHMANDU_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

export function formatKathmanduDate(parts: Pick<KathmanduParts, 'year' | 'month' | 'day'>, longMonth = false): string {
  const mName = longMonth
    ? MONTH_LONG_NAMES[parts.month - 1]
    : MONTH_SHORT_NAMES[parts.month - 1];
  return `${parts.day} ${mName} ${parts.year}`;
}

export function formatKathmanduTime(parts: Pick<KathmanduParts, 'hour' | 'minute' | 'second'>, includeSeconds = true): string {
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  if (!includeSeconds) return `${hh}:${mm} NPT`;
  const ss = String(parts.second).padStart(2, '0');
  return `${hh}:${mm}:${ss} NPT`;
}

export function formatKathmanduDateTime(utcMs: number, includeTime = true, longMonth = false): string {
  const p = utcMsToKathmanduParts(utcMs);
  const d = formatKathmanduDate(p, longMonth);
  if (!includeTime) return `${d} (NPT)`;
  return `${d}, ${formatKathmanduTime(p, true)}`;
}

export function computeCalendarBreakdown(start: KathmanduParts, end: KathmanduParts): CalendarBreakdown {
  const startTuple =
    ((((start.year * 12 + start.month) * 32 + start.day) * 24 + start.hour) * 60 + start.minute) * 60 +
    start.second;
  const endTuple =
    ((((end.year * 12 + end.month) * 32 + end.day) * 24 + end.hour) * 60 + end.minute) * 60 +
    end.second;
  if (endTuple <= startTuple) {
    return { years: 0, months: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }

  let years = end.year - start.year;
  let months = end.month - start.month;
  let days = end.day - start.day;
  let hours = end.hour - start.hour;
  let minutes = end.minute - start.minute;
  let seconds = end.second - start.second;

  if (seconds < 0) {
    seconds += 60;
    minutes -= 1;
  }
  if (minutes < 0) {
    minutes += 60;
    hours -= 1;
  }
  if (hours < 0) {
    hours += 24;
    days -= 1;
  }
  if (days < 0) {
    // Borrow exact number of days in the month immediately preceding `end.month`
    const prevMonthYear = end.month === 1 ? end.year - 1 : end.year;
    const prevMonth = end.month === 1 ? 12 : end.month - 1;
    const daysPrev = daysInGregorianMonth(prevMonthYear, prevMonth);
    days += daysPrev;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  return {
    years: Math.max(0, years),
    months: Math.max(0, months),
    days: Math.max(0, days),
    hours: Math.max(0, hours),
    minutes: Math.max(0, minutes),
    seconds: Math.max(0, seconds),
  };
}

export function normalizeContinuingTimeConfig(
  raw?: Partial<ContinuingTimeConfig> | null,
): ContinuingTimeConfig {
  const safeDate = parseKathmanduDate(raw?.startDate || '')
    ? (raw!.startDate as string).trim()
    : CONFIRMED_PASSING_DATE_NPT;

  const parsedTime = parseKathmanduTime(raw?.startTime || '');
  const wantExact = raw?.startPrecision === 'exact' && Boolean(parsedTime);

  let startTimestampIso = '';
  if (wantExact && parsedTime) {
    const ms = kathmanduDateTimeToUtcMs(safeDate, parsedTime.normalized);
    if (ms !== null) {
      startTimestampIso = new Date(ms).toISOString();
    }
  } else if (raw?.startPrecision === 'exact' && raw?.startTimestampIso) {
    const parsedIso = Date.parse(raw.startTimestampIso);
    if (Number.isFinite(parsedIso)) {
      startTimestampIso = new Date(parsedIso).toISOString();
    }
  }

  const isExact = Boolean(startTimestampIso);
  let normalizedTime = '';
  if (isExact) {
    if (parsedTime) {
      normalizedTime = parsedTime.normalized;
    } else {
      const p = utcMsToKathmanduParts(Date.parse(startTimestampIso));
      normalizedTime = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}:${String(p.second).padStart(2, '0')}`;
    }
  }

  return {
    configId: 'main',
    startDate: safeDate,
    startTime: normalizedTime,
    startPrecision: isExact ? 'exact' : 'date_only',
    timezone: ASIA_KATHMANDU_TIMEZONE,
    startTimestampIso,
    note: typeof raw?.note === 'string' ? raw.note.trim().slice(0, 400) : '',
    updatedBy: raw?.updatedBy,
    updatedAt: raw?.updatedAt,
  };
}

export function resolveAnchorUtcMs(config: ContinuingTimeConfig): {
  anchorMs: number;
  isExactTime: boolean;
} {
  if (config.startPrecision === 'exact') {
    if (config.startTimestampIso) {
      const parsed = Date.parse(config.startTimestampIso);
      if (Number.isFinite(parsed)) {
        return { anchorMs: parsed, isExactTime: true };
      }
    }
    if (config.startTime) {
      const ms = kathmanduDateTimeToUtcMs(config.startDate, config.startTime);
      if (ms !== null) {
        return { anchorMs: ms, isExactTime: true };
      }
    }
  }

  // Confirmed date only: anchor chronological projection to start of confirmed date in Nepal Time
  // while explicitly flagging `isExactTime: false` so sub-day precision is never presented as historical fact.
  const fallbackMs =
    kathmanduDateTimeToUtcMs(config.startDate, '00:00:00') ??
    (kathmanduDateTimeToUtcMs(CONFIRMED_PASSING_DATE_NPT, '00:00:00') as number);
  return { anchorMs: fallbackMs, isExactTime: false };
}

export function computeElapsedSnapshot(
  config: ContinuingTimeConfig,
  nowMs: number = Date.now(),
): ElapsedSnapshot {
  const { anchorMs, isExactTime } = resolveAnchorUtcMs(config);
  const isFutureAnchor = nowMs < anchorMs;
  const elapsedMs = Math.max(0, nowMs - anchorMs);
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const totalHoursExact = elapsedMs / 3_600_000;
  const completedHours = Math.floor(totalHoursExact);
  const totalDaysExact = elapsedMs / 86_400_000;
  const completedDays = Math.floor(totalDaysExact);

  const remDaySeconds = totalSeconds % 86_400;
  const dayHours = Math.floor(remDaySeconds / 3600);
  const dayMinutes = Math.floor((remDaySeconds % 3600) / 60);
  const daySeconds = remDaySeconds % 60;

  const anchorParts = utcMsToKathmanduParts(anchorMs);
  const nowParts = utcMsToKathmanduParts(nowMs);
  const calendar = isFutureAnchor
    ? { years: 0, months: 0, days: 0, hours: 0, minutes: 0, seconds: 0 }
    : computeCalendarBreakdown(anchorParts, nowParts);

  return {
    nowMs,
    anchorMs,
    isExactTime,
    isFutureAnchor,
    elapsedMs,
    totalSeconds,
    totalHoursExact,
    completedHours,
    totalDaysExact,
    completedDays,
    dayHours,
    dayMinutes,
    daySeconds,
    calendar,
    anchorFormatted: formatKathmanduDateTime(anchorMs, isExactTime, true),
    nowFormatted: formatKathmanduDateTime(nowMs, true, false),
    startDateFormatted: formatKathmanduDate(anchorParts, true),
  };
}

export function formatDurationCompact(totalHours: number, includeMinutes = true): string {
  const safeH = Math.max(0, totalHours);
  const days = Math.floor(safeH / 24);
  const remHoursFloat = safeH - days * 24;
  const hours = Math.floor(remHoursFloat);
  const minutes = Math.floor((remHoursFloat - hours) * 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days.toLocaleString()}d`);
  parts.push(`${hours}h`);
  if (includeMinutes && (days === 0 || minutes > 0)) {
    parts.push(`${String(minutes).padStart(2, '0')}m`);
  }
  return parts.join(' ');
}

// -----------------------------------------------------------------------------
// 3D Conical Helix Mathematics
// -----------------------------------------------------------------------------

export function getSpiralRadius(hours: number): number {
  const h = Math.max(0, hours);
  const turns = h / SPIRAL_HOURS_PER_TURN;
  return SPIRAL_RADIAL_SCALE * (Math.pow(1 + turns, SPIRAL_RADIAL_POWER) - 1);
}

export function getSpiralHeight(radius: number): number {
  return Math.max(0, radius) * SPIRAL_CONE_SLOPE;
}

export function getSpiralAngle(hours: number): number {
  return (Math.max(0, hours) / SPIRAL_HOURS_PER_TURN) * Math.PI * 2;
}

export function getSpiralAngleDegrees(hours: number): number {
  const safeH = Math.max(0, hours);
  const modH = safeH % SPIRAL_HOURS_PER_TURN;
  return (modH / SPIRAL_HOURS_PER_TURN) * 360;
}

export function computeDailyRingSpecs(
  totalHoursExact: number,
  maxRings = 420,
  recentFullDays = 180,
): DailyRingSpec[] {
  const completedDays = Math.floor(Math.max(0, totalHoursExact) / SPIRAL_HOURS_PER_TURN);
  if (completedDays < 1) return [];

  const days: number[] = [];
  if (completedDays <= maxRings) {
    for (let d = 1; d <= completedDays; d += 1) {
      days.push(d);
    }
  } else {
    const keepRecent = Math.min(recentFullDays, completedDays);
    const oldEnd = completedDays - keepRecent;
    const oldBudget = Math.max(1, maxRings - keepRecent);
    const stride = Math.max(1, Math.ceil(oldEnd / oldBudget));
    for (let d = 1; d <= oldEnd; d += stride) {
      days.push(d);
    }
    for (let d = Math.max(1, oldEnd + 1); d <= completedDays; d += 1) {
      days.push(d);
    }
  }

  return days.map((day) => {
    const hours = day * SPIRAL_HOURS_PER_TURN;
    const r = getSpiralRadius(hours);
    const y = getSpiralHeight(r);
    return {
      day,
      hours,
      r,
      y,
      isMajor: day % 30 === 0 || day % 7 === 0 || day === completedDays,
    };
  });
}

export function computeRadialSpokeSpecs(): RadialSpokeSpec[] {
  const specs: RadialSpokeSpec[] = [];
  for (let i = 0; i < SPIRAL_HOURS_PER_TURN; i += 1) {
    const angleDeg = i * (360 / SPIRAL_HOURS_PER_TURN);
    const angleRad = (angleDeg * Math.PI) / 180;
    const tier: RadialSpokeSpec['tier'] =
      i === 0 ? 'origin' : i % 6 === 0 ? 'cardinal' : 'hour';
    specs.push({ hourIndex: i, angleDeg, angleRad, tier });
  }
  return specs;
}

export function getSpiralPoint(hours: number): SpiralPoint {
  const h = Math.max(0, hours);
  const r = getSpiralRadius(h);
  const y = getSpiralHeight(r);
  const theta = getSpiralAngle(h);
  return {
    hours: h,
    x: r * Math.cos(theta),
    y,
    z: r * Math.sin(theta),
    r,
    theta,
  };
}

export function computeSpiralBounds(totalHoursExact: number): SpiralBounds {
  const safeH = Math.max(0.25, totalHoursExact);
  const maxRadius = Math.max(2.2, getSpiralRadius(safeH));
  const maxHeight = Math.max(3.0, getSpiralHeight(maxRadius));
  const centerY = maxHeight * 0.48;
  const halfH = maxHeight * 0.52;
  const boundingRadius = Math.hypot(maxRadius, halfH);
  return {
    maxRadius,
    maxHeight,
    centerY,
    boundingRadius,
  };
}

export function computeAdaptiveCameraDistance(
  bounds: SpiralBounds,
  fovDegrees: number,
  aspect: number,
  paddingFactor = 1.24,
): number {
  const safeFov = Math.max(20, Math.min(80, fovDegrees));
  const vFov = (safeFov * Math.PI) / 180;
  const safeAspect = Math.max(0.4, aspect || 1);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * safeAspect);
  const minHalfAngle = Math.min(vFov / 2, hFov / 2);
  const dist = (bounds.boundingRadius * paddingFactor) / Math.sin(minHalfAngle);
  return Math.max(8, dist);
}

/**
 * Compute adaptive sampling points along [0, totalHoursExact] so the conical spiral curve
 * stays smooth at short horizons (high hourly detail) and bounded in vertex count at multi-year horizons.
 */
export function buildAdaptiveSpiralSampleHours(
  totalHoursExact: number,
  maxVertices = 14_000,
): number[] {
  const endH = Math.max(0, totalHoursExact);
  if (endH <= 0) return [0];

  // Ensure smooth circular geometry even for the very first 1–24 hours,
  // and preserve dense resolution near the active endpoint.
  const recentWindowHours = Math.min(endH, 72);
  const recentStart = Math.max(0, endH - recentWindowHours);

  const histSpan = recentStart;
  const histBudget = Math.max(0, maxVertices - 1200);
  const recentBudget = Math.min(2400, Math.max(120, Math.ceil(recentWindowHours * 18)));

  const out: number[] = [0];

  if (histSpan > 0 && histBudget > 0) {
    // Target at least 24 samples per 24h turn when within budget, smoothly adapting downward for decades.
    const desiredHistStep = Math.max(0.5, histSpan / histBudget);
    const step = Math.min(desiredHistStep, 6); // Keep <= 6h per vertex up to ~10 years (87,600 / 6 = 14,600)
    const effectiveStep = histSpan / step > histBudget ? histSpan / histBudget : step;
    for (let h = effectiveStep; h < recentStart - 1e-6; h += effectiveStep) {
      out.push(h);
    }
    if (out[out.length - 1] < recentStart - 1e-6) {
      out.push(recentStart);
    }
  }

  if (recentWindowHours > 0) {
    const rStep = Math.max(1 / 12, recentWindowHours / recentBudget);
    const startLoop = recentStart + rStep;
    for (let h = startLoop; h < endH - 1e-6; h += rStep) {
      out.push(h);
    }
  }

  if (out[out.length - 1] < endH) {
    out.push(endH);
  }
  return out;
}

export interface CalendarMilestone {
  id: string;
  tier: 'month' | 'year';
  hours: number;
  monthIndex: number; // total months since anchor (1, 2, ...; 12, 24, ... are years)
  yearIndex: number;
  utcMs: number;
  dateLabel: string;
  timeLabel: string;
}

/**
 * Generates exact calendar Month & Year milestone hours in Asia/Kathmandu timezone
 * (never approximating months as fixed 30-day chunks when real calendar boundaries exist).
 */
export function computeCalendarMilestones(
  anchorMs: number,
  totalHoursExact: number,
  isExactTime: boolean,
): CalendarMilestone[] {
  const milestones: CalendarMilestone[] = [];
  if (totalHoursExact <= 0) return milestones;

  const start = utcMsToKathmanduParts(anchorMs);
  const nowMs = anchorMs + totalHoursExact * 3_600_000;

  let m = 1;
  // Cap at 1200 months (100 years) for safety
  while (m <= 1200) {
    const totalMonths = (start.month - 1) + m;
    const targetYear = start.year + Math.floor(totalMonths / 12);
    const targetMonth = (totalMonths % 12) + 1;
    const maxD = daysInGregorianMonth(targetYear, targetMonth);
    const targetDay = Math.min(start.day, maxD);

    const wallUtc = Date.UTC(
      targetYear,
      targetMonth - 1,
      targetDay,
      start.hour,
      start.minute,
      start.second,
      0,
    );
    const targetUtcMs = wallUtc - ASIA_KATHMANDU_OFFSET_MS;
    if (targetUtcMs > nowMs + 10) break;

    const hours = (targetUtcMs - anchorMs) / 3_600_000;
    const isYear = m % 12 === 0;
    const yearIndex = Math.floor(m / 12);
    const parts = utcMsToKathmanduParts(targetUtcMs);

    milestones.push({
      id: isYear ? `year-${yearIndex}` : `month-${m}`,
      tier: isYear ? 'year' : 'month',
      hours,
      monthIndex: m,
      yearIndex,
      utcMs: targetUtcMs,
      dateLabel: formatKathmanduDate(parts, true),
      timeLabel: isExactTime ? formatKathmanduTime(parts, true) : 'Nepal Time date mark',
    });

    m += 1;
  }

  return milestones;
}

export function buildMarkerInfo(
  tier: MarkerTier,
  hours: number,
  anchorMs: number,
  isExactTime: boolean,
  customMeta?: { title?: string; subtitle?: string },
): SpiralMarkerInfo {
  const safeH = Math.max(0, hours);
  const point = getSpiralPoint(safeH);
  const targetMs = anchorMs + safeH * 3_600_000;
  const parts = utcMsToKathmanduParts(targetMs);
  const rev = Math.floor(safeH / SPIRAL_HOURS_PER_TURN);
  const completedHours = Math.floor(safeH);
  const dateLabel = formatKathmanduDate(parts, true);
  const timeLabel = isExactTime
    ? formatKathmanduTime(parts, true)
    : tier === 'origin'
      ? 'Date confirmed · exact time pending'
      : formatKathmanduTime(parts, false) + ' (date anchor)';

  let title = customMeta?.title || '';
  let subtitle = customMeta?.subtitle || '';

  if (!title) {
    if (tier === 'origin') {
      title = 'Starting Point';
      subtitle = isExactTime
        ? 'Confirmed origin of the timeline'
        : 'Confirmed date anchor (20 December 2026)';
    } else if (tier === 'current') {
      title = 'Present Moment';
      subtitle = 'Live continuous tip of the spiral';
    } else if (tier === 'year') {
      const yrs = Math.max(1, Math.round(safeH / (24 * 365.2425)));
      title = `${yrs} Year${yrs === 1 ? '' : 's'} Elapsed`;
      subtitle = 'Annual chronological milestone';
    } else if (tier === 'month') {
      title = 'Monthly Milestone';
      subtitle = 'Calendar month boundary';
    } else if (tier === 'day') {
      const d = Math.max(1, Math.round(safeH / 24));
      title = `Day ${d} · Revolution ${d}`;
      subtitle = `${(d * 24).toLocaleString()} hours from anchor`;
    } else {
      title = `Hour ${completedHours.toLocaleString()}`;
      subtitle = `Turn ${rev + 1} · Hour ${((completedHours % 24) || 24)} of 24`;
    }
  }

  const hourWithinDay = safeH % SPIRAL_HOURS_PER_TURN;
  const angleDegrees = getSpiralAngleDegrees(safeH);

  return {
    id: `${tier}-${Math.round(safeH * 100)}`,
    tier,
    hours: safeH,
    point,
    title,
    subtitle,
    dateLabel,
    timeLabel,
    elapsedLabel:
      tier === 'origin'
        ? '0h 00m'
        : formatDurationCompact(safeH, tier === 'current' || tier === 'hour'),
    revolutionNumber: rev,
    angleDegrees,
    hourWithinDay,
    isExactTime,
  };
}
