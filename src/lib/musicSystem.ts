import type {
  MusicPageKey,
  PageMusicSettings,
  PageTrackOption,
  SectionId,
} from '../types/memorial';

export interface MusicPageMeta {
  key: MusicPageKey;
  label: string;
  group: 'Core Pages' | 'Archive Collections' | 'Memorial Spaces';
}

export const MUSIC_PAGES: MusicPageMeta[] = [
  { key: 'home', label: 'Home / Landing Page', group: 'Core Pages' },
  { key: 'timeline', label: 'Life Timeline', group: 'Core Pages' },
  { key: 'wall', label: 'Memory Archive Wall', group: 'Core Pages' },
  { key: 'companion', label: 'Memory Companion', group: 'Core Pages' },
  { key: 'constellation', label: 'Apshan Constellation', group: 'Core Pages' },
  { key: 'garden', label: 'Living Remembrance Garden', group: 'Memorial Spaces' },
  { key: 'candles', label: 'Candle Remembrance Area', group: 'Memorial Spaces' },
  { key: 'time', label: 'The Time That Continues', group: 'Memorial Spaces' },
  { key: 'voices', label: 'Voice & Audio Archive', group: 'Archive Collections' },
  { key: 'memories', label: 'Memories from Others', group: 'Memorial Spaces' },
  { key: 'media', label: 'Photographs & Videos', group: 'Archive Collections' },
  { key: 'conversations', label: 'Conversations & Messages', group: 'Archive Collections' },
  { key: 'museum', label: 'The Museum', group: 'Memorial Spaces' },
  { key: 'quilt', label: 'Quilt of Memories', group: 'Memorial Spaces' },
  { key: 'table', label: 'Table of Memories', group: 'Memorial Spaces' },
  { key: 'legacy', label: 'The Legacy Project', group: 'Memorial Spaces' },
  { key: 'favorites', label: 'Music & Entertainment', group: 'Archive Collections' },
  { key: 'places', label: 'Places & Experiences', group: 'Archive Collections' },
  { key: 'documents', label: 'Personal Documents', group: 'Archive Collections' },
  { key: 'people', label: 'People & Relationships', group: 'Archive Collections' },
  { key: 'social', label: 'Social Media Archive', group: 'Archive Collections' },
  { key: 'links', label: 'Shared Links & Footprints', group: 'Archive Collections' },
  { key: 'search', label: 'Search & Discovery', group: 'Core Pages' },
  { key: 'reflection', label: 'Reflections', group: 'Memorial Spaces' },
  { key: 'remembered', label: 'A Life Remembered', group: 'Core Pages' },
  { key: 'contribute', label: 'Contribute to the Archive', group: 'Core Pages' },
  { key: 'about', label: 'About & Privacy', group: 'Core Pages' },
];

export const VALID_MUSIC_PAGE_KEYS = new Set<MusicPageKey>(MUSIC_PAGES.map((p) => p.key));

export function getMusicPageLabel(key: string): string {
  return MUSIC_PAGES.find((p) => p.key === key)?.label || key;
}

/** Map active navigation section (+ optional overlay state) to a MusicPageKey. */
export function resolveMusicPageKey(
  activeSection: SectionId,
  opts?: { companionOpen?: boolean; constellationOpen?: boolean; candleTerraceActive?: boolean },
): MusicPageKey | null {
  if (activeSection === 'admin') return null;
  if (opts?.companionOpen) return 'companion';
  if (opts?.constellationOpen) return 'constellation';
  if (activeSection === 'garden' && opts?.candleTerraceActive) return 'candles';
  if (VALID_MUSIC_PAGE_KEYS.has(activeSection as MusicPageKey)) {
    return activeSection as MusicPageKey;
  }
  return null;
}

export const AUDIO_MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB limit (below 40 MB Storage rule)
export const AUDIO_ALLOWED_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'] as const;
export const AUDIO_ALLOWED_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
]);

export function validateAudioFile(file: {
  name: string;
  size: number;
  type: string;
}): { valid: boolean; error?: string; normalizedMime: string } {
  const nameLower = (file.name || '').toLowerCase();
  const extMatch = AUDIO_ALLOWED_EXTENSIONS.some((ext) => nameLower.endsWith(ext));
  const mimeLower = (file.type || '').toLowerCase();
  const mimeOk = !mimeLower || AUDIO_ALLOWED_MIME_TYPES.has(mimeLower);

  if (!extMatch && !(mimeLower && AUDIO_ALLOWED_MIME_TYPES.has(mimeLower))) {
    return {
      valid: false,
      normalizedMime: '',
      error: 'Unsupported format. Please upload an MP3, WAV, OGG, or M4A audio file.',
    };
  }
  if (!mimeOk) {
    return {
      valid: false,
      normalizedMime: '',
      error: `Unsupported audio MIME type (${file.type}). Use MP3, WAV, OGG, or M4A.`,
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      normalizedMime: '',
      error: 'The selected audio file appears to be empty.',
    };
  }
  if (file.size > AUDIO_MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      normalizedMime: '',
      error: `File exceeds the ${Math.round(AUDIO_MAX_UPLOAD_BYTES / (1024 * 1024))} MB upload limit.`,
    };
  }

  let normalizedMime = mimeLower;
  if (!normalizedMime || normalizedMime === 'audio/mp3') {
    if (nameLower.endsWith('.wav')) normalizedMime = 'audio/wav';
    else if (nameLower.endsWith('.ogg')) normalizedMime = 'audio/ogg';
    else if (nameLower.endsWith('.m4a')) normalizedMime = 'audio/mp4';
    else normalizedMime = 'audio/mpeg';
  }
  return { valid: true, normalizedMime };
}

export function formatAudioTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseAudioTime(input: string): number | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed);
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 10) / 10 : null;
  }
  const mmss = trimmed.match(/^(\d{1,3}):([0-5]?\d(?:\.\d+)?)$/);
  if (mmss) {
    const mins = Number(mmss[1]);
    const secs = Number(mmss[2]);
    if (Number.isFinite(mins) && Number.isFinite(secs)) {
      return Math.round((mins * 60 + secs) * 10) / 10;
    }
  }
  return null;
}

export function formatFileSizeBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function validateTrimRange(
  startTime: number,
  endTime: number,
  totalDuration: number,
): { valid: boolean; error?: string } {
  if (!Number.isFinite(startTime) || startTime < 0) {
    return { valid: false, error: 'Start time must be 00:00 or later.' };
  }
  if (!Number.isFinite(endTime) || endTime <= 0) {
    return { valid: false, error: 'End time must be greater than 00:00.' };
  }
  if (endTime <= startTime + 0.5) {
    return { valid: false, error: 'End time must be at least 0.5 seconds after start time.' };
  }
  if (Number.isFinite(totalDuration) && totalDuration > 0) {
    if (startTime >= totalDuration) {
      return { valid: false, error: 'Start time must be within the audio duration.' };
    }
    if (endTime > totalDuration + 0.5) {
      return {
        valid: false,
        error: `End time cannot exceed total duration (${formatAudioTime(totalDuration)}).`,
      };
    }
  }
  return { valid: true };
}

export function createEmptyPageMusicSettings(pageKey: MusicPageKey): PageMusicSettings {
  return {
    pageKey,
    enabled: false,
    isPublic: true,
    playbackMode: 'none',
    defaultTrackId: '',
    availableTracksJson: '[]',
    visitorSelectionEnabled: false,
    volume: 0.35,
    loopEnabled: true,
    startTime: 0,
    endTime: 0,
    fadeInDuration: 0.8,
    fadeOutDuration: 0.8,
    youtubeTrackId: '',
  };
}

export function parseAvailableTracksJson(raw?: string): PageTrackOption[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => t && typeof t.assetId === 'string' && t.assetId.trim().length > 0)
      .slice(0, 20)
      .map((t) => ({
        assetId: String(t.assetId).slice(0, 128),
        label: String(t.label || '').trim().slice(0, 120),
        startTime: Math.max(0, Number(t.startTime) || 0),
        endTime: Math.max(0, Number(t.endTime) || 0),
        loopEnabled: t.loopEnabled !== false,
      }));
  } catch {
    return [];
  }
}

export function parsePageAssignmentsJson(raw?: string): MusicPageKey[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((k): k is MusicPageKey => VALID_MUSIC_PAGE_KEYS.has(k as MusicPageKey));
  } catch {
    return [];
  }
}

export interface ParsedYoutubeUrl {
  valid: boolean;
  videoId: string;
  normalizedUrl: string;
  thumbnailUrl: string;
  error?: string;
}

export function validateYoutubeUrl(rawUrl: string): ParsedYoutubeUrl {
  const trimmed = (rawUrl || '').trim().replace(/[\r\n]/g, '');
  if (!trimmed) {
    return {
      valid: false,
      videoId: '',
      normalizedUrl: '',
      thumbnailUrl: '',
      error: 'Please enter a YouTube video or music URL.',
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      videoId: '',
      normalizedUrl: '',
      thumbnailUrl: '',
      error: 'Invalid URL. Paste a full https://youtube.com or https://youtu.be link.',
    };
  }
  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      videoId: '',
      normalizedUrl: '',
      thumbnailUrl: '',
      error: 'Only secure https:// YouTube links are accepted.',
    };
  }
  const host = parsed.hostname.toLowerCase();
  const isYt =
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be';
  if (!isYt) {
    return {
      valid: false,
      videoId: '',
      normalizedUrl: '',
      thumbnailUrl: '',
      error: 'Please paste a link from youtube.com, music.youtube.com, or youtu.be.',
    };
  }

  let videoId = '';
  if (host === 'youtu.be') {
    videoId = parsed.pathname.replace(/^\//, '').split('/')[0] || '';
  } else {
    const vParam = parsed.searchParams.get('v');
    if (vParam) {
      videoId = vParam;
    } else {
      const m = parsed.pathname.match(/\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{6,20})/);
      if (m?.[1]) videoId = m[1];
    }
  }

  if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
    return {
      valid: false,
      videoId: '',
      normalizedUrl: '',
      thumbnailUrl: '',
      error: 'Could not extract a valid YouTube video ID from this URL.',
    };
  }

  return {
    valid: true,
    videoId,
    normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
    thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
  };
}
