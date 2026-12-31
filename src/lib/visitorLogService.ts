import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { VisitorEventType, VisitorGpsStatus, VisitorLogEntry } from '../types/memorial';

export interface VisitorNetworkInfo {
  ip: string;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  timezone: string;
  source: 'headers' | 'lookup' | 'unknown';
  serverTime: string;
}

export interface GpsReading {
  status: VisitorGpsStatus;
  hasGps: boolean;
  lat: number;
  lng: number;
  accuracy: number;
}

const SESSION_KEY = 'memorial_visitor_session_id';
const LOGGED_KEY = 'memorial_visitor_logged_v2';
const PROMPT_DECIDED_KEY = 'memorial_gps_prompt_decided_v2';

function clampNumber(value: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function clampString(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function sanitizeSessionId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return cleaned || `sess_${Date.now().toString(36)}`;
}

export function getOrCreateVisitorSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,128}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    const next = sanitizeSessionId(`vs_${randomPart}`);
    window.sessionStorage.setItem(SESSION_KEY, next);
    return next;
  } catch {
    return sanitizeSessionId(`vs_${Date.now().toString(36)}`);
  }
}

export function hasLoggedVisitThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(LOGGED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markVisitLoggedThisSession(): void {
  try {
    window.sessionStorage.setItem(LOGGED_KEY, '1');
  } catch {
    // Ignore storage unavailability
  }
}

export function hasDecidedGpsPromptThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(PROMPT_DECIDED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markGpsPromptDecidedThisSession(): void {
  try {
    window.sessionStorage.setItem(PROMPT_DECIDED_KEY, '1');
  } catch {
    // Ignore storage unavailability
  }
}

export async function fetchVisitorNetworkInfo(): Promise<VisitorNetworkInfo> {
  const browserTz =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || ''
      : '';
  const fallback: VisitorNetworkInfo = {
    ip: 'unknown',
    country: 'Unknown',
    countryCode: '',
    region: '',
    city: '',
    timezone: browserTz.slice(0, 80),
    source: 'unknown',
    serverTime: new Date().toISOString(),
  };

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch('/api/visitor/info', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return fallback;
    const data = (await res.json()) as Partial<VisitorNetworkInfo>;
    return {
      ip: clampString(data.ip, 64) || 'unknown',
      country: clampString(data.country, 100) || 'Unknown',
      countryCode: clampString(data.countryCode, 8),
      region: clampString(data.region, 100),
      city: clampString(data.city, 100),
      timezone: clampString(data.timezone, 80) || browserTz.slice(0, 80),
      source:
        data.source === 'headers' || data.source === 'lookup' ? data.source : 'unknown',
      serverTime: clampString(data.serverTime, 40) || new Date().toISOString(),
    };
  } catch {
    return fallback;
  }
}

export function requestBrowserGps(timeoutMs = 10_000): Promise<GpsReading> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve({
      status: 'unavailable',
      hasGps: false,
      lat: 0,
      lng: 0,
      accuracy: 0,
    });
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          status: 'granted',
          hasGps: true,
          lat: Number(clampNumber(position.coords.latitude, -90, 90, 0).toFixed(6)),
          lng: Number(clampNumber(position.coords.longitude, -180, 180, 0).toFixed(6)),
          accuracy: Math.round(clampNumber(position.coords.accuracy, 0, 100_000, 0)),
        });
      },
      (err) => {
        resolve({
          status: err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable',
          hasGps: false,
          lat: 0,
          lng: 0,
          accuracy: 0,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 60_000,
      },
    );
  });
}

export async function queryGpsPermissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return 'unsupported';
  }
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return 'prompt';
  }
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
    return 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function recordVisitorLog(input: {
  eventType: VisitorEventType;
  gps: GpsReading;
  activeSection: string;
  authUid?: string;
  authEmail?: string;
}): Promise<boolean> {
  try {
    const net = await fetchVisitorNetworkInfo();
    const hasGps = input.gps.hasGps && input.gps.status === 'granted';
    const payload = {
      sessionId: getOrCreateVisitorSessionId(),
      eventType: input.eventType,
      ip: clampString(net.ip, 64) || 'unknown',
      country: clampString(net.country, 100) || 'Unknown',
      countryCode: clampString(net.countryCode, 8),
      region: clampString(net.region, 100),
      city: clampString(net.city, 100),
      timezone: clampString(net.timezone, 80),
      gpsStatus: input.gps.status,
      hasGps,
      gpsLat: hasGps ? clampNumber(input.gps.lat, -90, 90, 0) : 0,
      gpsLng: hasGps ? clampNumber(input.gps.lng, -180, 180, 0) : 0,
      gpsAccuracy: hasGps ? clampNumber(input.gps.accuracy, 0, 100_000, 0) : 0,
      authUid: clampString(input.authUid || '', 128),
      authEmail: clampString(input.authEmail || '', 200),
      userAgent:
        typeof navigator !== 'undefined' ? clampString(navigator.userAgent, 240) : '',
      activeSection: clampString(input.activeSection, 40) || 'home',
      createdAt: serverTimestamp(),
    };

    await addDoc(collection(db, 'visitorLogs'), payload);
    return true;
  } catch (err) {
    // Non-fatal: logging must never block visitors from reading the memorial
    console.warn('Visitor log save failed:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

export interface LoadVisitorLogsOptions {
  maxRows?: number;
  startDate?: Date | null;
  endDate?: Date | null;
}

export async function loadVisitorLogs(
  optionsOrMaxRows: number | LoadVisitorLogsOptions = 150,
): Promise<VisitorLogEntry[]> {
  const opts: LoadVisitorLogsOptions =
    typeof optionsOrMaxRows === 'number' ? { maxRows: optionsOrMaxRows } : optionsOrMaxRows;
  const cappedRows = Math.max(1, Math.min(500, opts.maxRows ?? 250));

  try {
    const constraints: QueryConstraint[] = [];
    if (opts.startDate && !Number.isNaN(opts.startDate.getTime())) {
      constraints.push(where('createdAt', '>=', Timestamp.fromDate(opts.startDate)));
    }
    if (opts.endDate && !Number.isNaN(opts.endDate.getTime())) {
      constraints.push(where('createdAt', '<=', Timestamp.fromDate(opts.endDate)));
    }
    constraints.push(orderBy('createdAt', 'desc'), limit(cappedRows));

    const q = query(collection(db, 'visitorLogs'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VisitorLogEntry, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'visitorLogs');
    throw err;
  }
}

export async function deleteVisitorLog(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'visitorLogs', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `visitorLogs/${id}`);
    throw err;
  }
}

export async function deleteVisitorLogsBatch(ids: string[]): Promise<number> {
  const uniqueIds = Array.from(
    new Set(ids.map((id) => id.trim()).filter((id) => id.length > 0)),
  );
  if (uniqueIds.length === 0) return 0;

  const CHUNK_SIZE = 450;
  try {
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'visitorLogs', id));
      }
      await batch.commit();
    }
    return uniqueIds.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'visitorLogs');
    throw err;
  }
}
