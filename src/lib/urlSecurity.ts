const CONTROL_OR_SPACE_RE = /[\u0000-\u001F\u007F\s]/;
const FSMEDIA_RE = /^fsmedia:[a-zA-Z0-9_-]{1,128}$/;

function isSafeHostname(hostname: string): boolean {
  if (!hostname || hostname.length > 253) return false;
  if (hostname.includes('..') || hostname.startsWith('.') || hostname.endsWith('.')) return false;
  // Reject bare IP/control edge cases and enforce valid label characters
  if (/[^a-zA-Z0-9.:-]/.test(hostname)) return false;
  // Require at least one dot for domain names unless it is a bracketed IPv6 literal
  if (!hostname.includes('.') && !hostname.startsWith('[')) return false;
  return true;
}

function isSafeLocalAssetPath(raw: string): boolean {
  if (!raw.startsWith('/assets/') && !raw.startsWith('/src/assets/')) return false;
  if (raw.startsWith('//') || raw.includes('\\') || raw.includes('..')) return false;
  if (CONTROL_OR_SPACE_RE.test(raw)) return false;
  return raw.length <= 1500;
}

/**
 * Strictly validates an external HTTPS link suitable for `<a href>`, redirects,
 * and external source actions. Rejects `http:`, `javascript:`, `data:`, `blob:`,
 * `file:`, `fsmedia:`, protocol-relative (`//`), local paths, backslashes,
 * control characters, and embedded credentials (`user:pass@host`).
 */
export function sanitizeExternalUrl(rawUrl: string | undefined | null, maxLen = 1500): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  if (CONTROL_OR_SPACE_RE.test(trimmed)) return '';
  if (trimmed.includes('\\')) return '';
  if (!/^https:\/\//i.test(trimmed)) return '';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return '';
  }

  if (parsed.protocol !== 'https:') return '';
  if (parsed.username || parsed.password) return '';
  if (parsed.port && parsed.port !== '443') return '';
  if (!isSafeHostname(parsed.hostname)) return '';

  const normalized = parsed.toString();
  return normalized.length <= maxLen ? normalized : '';
}

/**
 * Validates archive media URLs that may be external HTTPS URLs, local bundled
 * asset paths (`/assets/...`, `/src/assets/...`), or Firestore media refs
 * (`fsmedia:<id>`). Never pass `fsmedia:` directly into `<a href>` — use
 * `sanitizeExternalUrl()` for clickable links.
 */
export function sanitizeArchiveUrl(rawUrl: string | undefined | null, maxLen = 1500): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  if (CONTROL_OR_SPACE_RE.test(trimmed)) return '';
  if (FSMEDIA_RE.test(trimmed)) {
    return trimmed.slice(0, 140);
  }
  if (isSafeLocalAssetPath(trimmed)) {
    return trimmed;
  }
  return sanitizeExternalUrl(trimmed, maxLen);
}

/**
 * Validates optional user/admin URL input fields. Empty string is allowed.
 */
export function isValidOptionalArchiveUrl(rawUrl: string | undefined | null, maxLen = 1500): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  return Boolean(sanitizeArchiveUrl(trimmed, maxLen));
}

/**
 * Extracts a safe display domain from an external HTTPS URL without throwing.
 */
export function getSafeExternalHost(rawUrl: string | undefined | null): string {
  const safe = sanitizeExternalUrl(rawUrl);
  if (!safe) return '';
  try {
    return new URL(safe).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

/**
 * Strict YouTube video ID extraction bound to verified YouTube hostnames.
 */
export function extractSafeYouTubeVideoId(rawUrl: string | undefined | null): string {
  const safe = sanitizeExternalUrl(rawUrl);
  if (!safe) return '';
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{6,15}$/.test(seg) ? seg : '';
    }
    if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host === 'www.youtube-nocookie.com'
    ) {
      const v = parsed.searchParams.get('v') || '';
      if (/^[a-zA-Z0-9_-]{6,15}$/.test(v)) return v;
      const m = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{6,15})(?:\/|$)/);
      return m?.[1] || '';
    }
    return '';
  } catch {
    return '';
  }
}
