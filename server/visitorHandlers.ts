import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIP } from 'node:net';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const GEO_CACHE_TTL_MS = 10 * 60_000;
const GEO_CACHE_MAX_SIZE = 500;
const GEO_FETCH_TIMEOUT_MS = 2500;

export type VisitorApiRequest = IncomingMessage & {
  ip?: string;
};

export type VisitorApiResponse = ServerResponse & {
  flushHeaders?: () => void;
};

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

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const geoCache = new Map<
  string,
  { expiresAt: number; data: Omit<VisitorNetworkInfo, 'ip' | 'serverTime'> }
>();

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (v.resetAt <= now) rateBuckets.delete(k);
  }
  for (const [k, v] of geoCache.entries()) {
    if (v.expiresAt <= now) geoCache.delete(k);
  }
}, 5 * 60_000).unref();

function getHeader(req: VisitorApiRequest, name: string): string {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return (val[0] || '').trim();
  return typeof val === 'string' ? val.trim() : '';
}

function normalizeIp(raw: string): string {
  let clean = raw.trim();
  if (!clean) return '';
  // Strip IPv4-mapped IPv6 prefix
  if (clean.startsWith('::ffff:')) {
    clean = clean.slice(7);
  }
  // Strip brackets around IPv6 if present
  if (clean.startsWith('[') && clean.includes(']')) {
    clean = clean.slice(1, clean.indexOf(']'));
  }
  // Strip port from IPv4:port
  if (clean.includes('.') && clean.includes(':') && clean.indexOf(':') === clean.lastIndexOf(':')) {
    clean = clean.split(':')[0] || clean;
  }
  return isIP(clean) ? clean : '';
}

function isPrivateOrLocalIp(ip: string): boolean {
  const family = isIP(ip);
  if (!family) return true;
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return true;
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  const lower = ip.toLowerCase();
  return (
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd')
  );
}

function extractClientIp(req: VisitorApiRequest): string {
  const candidates = [
    getHeader(req, 'x-vercel-forwarded-for').split(',')[0] || '',
    getHeader(req, 'cf-connecting-ip'),
    getHeader(req, 'x-real-ip'),
    getHeader(req, 'x-forwarded-for').split(',')[0] || '',
    typeof req.ip === 'string' ? req.ip : '',
    req.socket?.remoteAddress || '',
  ];
  for (const candidate of candidates) {
    const ip = normalizeIp(candidate);
    if (ip) return ip;
  }
  return 'unknown';
}

function safeDecode(value: string, maxLen: number): string {
  const raw = value.trim();
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).slice(0, maxLen);
  } catch {
    return raw.slice(0, maxLen);
  }
}

function countryNameFromCode(code: string): string {
  if (!code || code.length !== 2) return '';
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'region' });
    return display.of(code.toUpperCase()) || '';
  } catch {
    return '';
  }
}

function readHeaderGeo(req: VisitorApiRequest): Omit<VisitorNetworkInfo, 'ip' | 'serverTime'> | null {
  const rawCode = (
    getHeader(req, 'x-vercel-ip-country') ||
    getHeader(req, 'cf-ipcountry') ||
    getHeader(req, 'x-appengine-country') ||
    ''
  ).toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(rawCode) && rawCode !== 'XX' && rawCode !== 'ZZ' ? rawCode : '';
  const city = safeDecode(
    getHeader(req, 'x-vercel-ip-city') ||
      getHeader(req, 'cf-ipcity') ||
      getHeader(req, 'x-appengine-city') ||
      '',
    100,
  );
  const region = safeDecode(
    getHeader(req, 'x-vercel-ip-country-region') ||
      getHeader(req, 'cf-region') ||
      getHeader(req, 'x-appengine-region') ||
      '',
    100,
  );
  const timezone = safeDecode(
    getHeader(req, 'x-vercel-ip-timezone') || getHeader(req, 'cf-timezone') || '',
    80,
  );

  if (!countryCode && !city && !region) return null;

  return {
    country: (countryNameFromCode(countryCode) || countryCode || 'Unknown').slice(0, 100),
    countryCode,
    region,
    city,
    timezone,
    source: 'headers',
  };
}

async function lookupPublicIpGeo(
  ip: string,
): Promise<Omit<VisitorNetworkInfo, 'ip' | 'serverTime'> | null> {
  if (!ip || isPrivateOrLocalIp(ip)) return null;

  const cached = geoCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEO_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      success?: boolean;
      country?: unknown;
      country_code?: unknown;
      region?: unknown;
      city?: unknown;
      timezone?: { id?: unknown } | string;
    };
    if (json.success === false) return null;

    const countryCode =
      typeof json.country_code === 'string' && /^[A-Z]{2}$/.test(json.country_code.toUpperCase())
        ? json.country_code.toUpperCase()
        : '';
    const country =
      typeof json.country === 'string'
        ? json.country.slice(0, 100)
        : countryNameFromCode(countryCode).slice(0, 100);
    const region = typeof json.region === 'string' ? json.region.slice(0, 100) : '';
    const city = typeof json.city === 'string' ? json.city.slice(0, 100) : '';
    const tzId =
      typeof json.timezone === 'object' && json.timezone && typeof json.timezone.id === 'string'
        ? json.timezone.id
        : typeof json.timezone === 'string'
          ? json.timezone
          : '';
    const timezone = tzId.slice(0, 80);

    if (!country && !countryCode && !city) return null;

    const data: Omit<VisitorNetworkInfo, 'ip' | 'serverTime'> = {
      country: country || 'Unknown',
      countryCode,
      region,
      city,
      timezone,
      source: 'lookup',
    };

    if (geoCache.size >= GEO_CACHE_MAX_SIZE) {
      const oldestKey = geoCache.keys().next().value;
      if (oldestKey) geoCache.delete(oldestKey);
    }
    geoCache.set(ip, { expiresAt: Date.now() + GEO_CACHE_TTL_MS, data });
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isRateLimited(ipKey: string): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(ipKey);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(ipKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }
  entry.count += 1;
  return false;
}

function sendJson(res: VisitorApiResponse, statusCode: number, payload: unknown): void {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

export async function handleVisitorInfo(
  req: VisitorApiRequest,
  res: VisitorApiResponse,
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: `Method ${method} is not allowed on this endpoint.` });
    return;
  }

  const ip = extractClientIp(req);
  if (isRateLimited(ip)) {
    sendJson(res, 429, { error: 'Too many requests. Please try again shortly.' });
    return;
  }

  const headerGeo = readHeaderGeo(req);
  const lookupGeo = !headerGeo || !headerGeo.city ? await lookupPublicIpGeo(ip) : null;

  const country = headerGeo?.country && headerGeo.country !== 'Unknown'
    ? headerGeo.country
    : lookupGeo?.country || (isPrivateOrLocalIp(ip) ? 'Local / Private Network' : 'Unknown');
  const countryCode = headerGeo?.countryCode || lookupGeo?.countryCode || '';
  const region = headerGeo?.region || lookupGeo?.region || '';
  const city = headerGeo?.city || lookupGeo?.city || '';
  const timezone = headerGeo?.timezone || lookupGeo?.timezone || '';
  const source: VisitorNetworkInfo['source'] = headerGeo ? 'headers' : lookupGeo ? 'lookup' : 'unknown';

  const payload: VisitorNetworkInfo = {
    ip: ip.slice(0, 64),
    country,
    countryCode,
    region,
    city,
    timezone,
    source,
    serverTime: new Date().toISOString(),
  };

  sendJson(res, 200, payload);
}
