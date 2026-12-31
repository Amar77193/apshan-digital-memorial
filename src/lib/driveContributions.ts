import type {
  ContributionContentType,
  ContributionRelationship,
  ContributionStatus,
} from '../types/memorial';
import { sanitizeArchiveUrl, sanitizeExternalUrl } from './urlSecurity';

export const CONTRIBUTION_CONTENT_TYPES: { id: ContributionContentType; label: string }[] = [
  { id: 'photograph', label: 'Photograph' },
  { id: 'video', label: 'Video' },
  { id: 'audio_recording', label: 'Audio Recording' },
  { id: 'voice_message', label: 'Voice Message' },
  { id: 'conversation', label: 'Conversation' },
  { id: 'document', label: 'Document' },
  { id: 'personal_record', label: 'Personal Record' },
  { id: 'other', label: 'Other' },
];

export const CONTRIBUTION_RELATIONSHIPS: { id: ContributionRelationship; label: string }[] = [
  { id: 'friend', label: 'Friend' },
  { id: 'family', label: 'Family' },
  { id: 'acquaintance', label: 'Acquaintance' },
  { id: 'other', label: 'Other' },
  { id: 'prefer_not_to_say', label: 'Prefer Not to Say' },
];

export const CONTRIBUTION_STATUS_META: Record<
  ContributionStatus,
  { label: string; description: string; toneClass: string }
> = {
  pending_review: {
    label: 'Pending Review',
    description: 'Received and awaiting initial administrator check.',
    toneClass: 'text-[#6E5B4A]',
  },
  awaiting_access: {
    label: 'Awaiting Access',
    description: 'Drive item could not be opened yet with the curator account.',
    toneClass: 'text-[#8C5B21]',
  },
  needs_info: {
    label: 'Needs More Information',
    description: 'Clarification or context is needed before publication.',
    toneClass: 'text-[#7C5230]',
  },
  approved: {
    label: 'Approved',
    description: 'Approved by administrator and ready to publish (still private until published).',
    toneClass: 'text-[#2F4E37]',
  },
  published: {
    label: 'Published',
    description: 'Published to the public Memory Archive.',
    toneClass: 'text-[#1F4E34]',
  },
  unpublished: {
    label: 'Unpublished',
    description: 'Removed from the public archive and retained privately.',
    toneClass: 'text-[#6E5B4A]',
  },
  rejected: {
    label: 'Rejected',
    description: 'Not published to the public archive.',
    toneClass: 'text-[#7D2614]',
  },
};

export function getContentTypeLabel(type: ContributionContentType): string {
  return CONTRIBUTION_CONTENT_TYPES.find((t) => t.id === type)?.label || 'Other';
}

export function getRelationshipLabel(rel: ContributionRelationship): string {
  return CONTRIBUTION_RELATIONSHIPS.find((r) => r.id === rel)?.label || 'Prefer Not to Say';
}

const UNSAFE_EXTENSION_RE = /\.(exe|msi|bat|cmd|scr|com|ps1|sh|apk|dmg|jar|vbs|js|mjs|hta|reg)(\?|#|$)/i;

export interface DriveValidationResult {
  valid: boolean;
  normalizedUrl: string;
  fileId: string;
  isFolder: boolean;
  error?: string;
}

/**
 * Strictly validate that a user-submitted URL is an HTTPS Google Drive or Google Docs
 * sharing link (never javascript:, data:, arbitrary hosts, or obvious executable links).
 */
export function validateGoogleDriveUrl(rawUrl: string): DriveValidationResult {
  const trimmed = (rawUrl || '').trim().replace(/[\r\n]/g, '');
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      fileId: '',
      isFolder: false,
      error: 'Please paste a Google Drive sharing link.',
    };
  }
  if (trimmed.length > 1200) {
    return {
      valid: false,
      normalizedUrl: '',
      fileId: '',
      isFolder: false,
      error: 'The link is too long. Please paste a standard Google Drive sharing URL.',
    };
  }
  if (UNSAFE_EXTENSION_RE.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: '',
      fileId: '',
      isFolder: false,
      error: 'Executable or script file links are not accepted.',
    };
  }

  if (/[\u0000-\u001F\u007F\s\\]/.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: '',
      fileId: '',
      isFolder: false,
      error: 'The link contains invalid characters.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      fileId: '',
      isFolder: false,
      error: 'This does not look like a valid URL. Copy the full https:// link from Google Drive.',
    };
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || (parsed.port && parsed.port !== '443')) {
    return {
      valid: false,
      normalizedUrl: '',
      fileId: '',
      isFolder: false,
      error: 'Only secure https:// Google Drive links without embedded credentials are accepted.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isDriveHost = host === 'drive.google.com' || host === 'docs.google.com';
  if (!isDriveHost) {
    return {
      valid: false,
      normalizedUrl: '',
      fileId: '',
      isFolder: false,
      error: 'Please submit a link hosted on drive.google.com or docs.google.com.',
    };
  }

  const path = parsed.pathname;
  let fileId = '';
  let isFolder = false;

  const fileMatch = path.match(/\/file\/d\/([a-zA-Z0-9_-]{10,160})/);
  const docMatch = path.match(/\/(?:document|spreadsheets|presentation|forms|drawings)\/d\/([a-zA-Z0-9_-]{10,160})/);
  const folderMatch = path.match(/\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]{10,160})/);
  const queryId = parsed.searchParams.get('id') || '';

  if (folderMatch?.[1]) {
    fileId = folderMatch[1];
    isFolder = true;
  } else if (fileMatch?.[1]) {
    fileId = fileMatch[1];
  } else if (docMatch?.[1]) {
    fileId = docMatch[1];
  } else if (/^[a-zA-Z0-9_-]{10,160}$/.test(queryId)) {
    fileId = queryId;
  } else {
    return {
      valid: false,
      normalizedUrl: '',
      fileId: '',
      isFolder: false,
      error:
        'Could not locate a file or folder ID in this Google Drive link. Open Share in Google Drive and click Copy link.',
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString().slice(0, 1200),
    fileId,
    isFolder,
  };
}

export function generateSubmissionReferenceId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const length = 8;
  let out = 'CON-';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(length);
    crypto.getRandomValues(buf);
    for (let i = 0; i < length; i += 1) {
      out += chars[buf[i] % chars.length];
    }
    return out;
  }
  for (let i = 0; i < length; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function validateEmailOptional(email: string): boolean {
  const trimmed = (email || '').trim();
  if (!trimmed) return true;
  if (trimmed.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

/**
 * Determine which public archive collection should receive an approved submission.
 * - Photographs & videos -> mediaItems (with Drive preview/link)
 * - Audio & voice -> audioRecordings (approved listening room)
 * - Documents & personal records -> documents (personal documents archive)
 * - Conversations, music-related & other links -> sharedLinks
 */
export function resolveTargetArchiveCollection(
  contentType: ContributionContentType,
): 'mediaItems' | 'audioRecordings' | 'documents' | 'sharedLinks' {
  switch (contentType) {
    case 'photograph':
    case 'video':
      return 'mediaItems';
    case 'audio_recording':
    case 'voice_message':
      return 'audioRecordings';
    case 'document':
    case 'personal_record':
      return 'documents';
    default:
      return 'sharedLinks';
  }
}

export function getDrivePreviewUrl(driveFileId: string): string {
  if (!driveFileId || !/^[a-zA-Z0-9_-]{10,160}$/.test(driveFileId)) return '';
  return `https://drive.google.com/file/d/${driveFileId}/preview`;
}

export function getDriveViewUrl(driveFileId: string): string {
  if (!driveFileId || !/^[a-zA-Z0-9_-]{10,160}$/.test(driveFileId)) return '';
  return `https://drive.google.com/file/d/${driveFileId}/view`;
}

export function getDriveThumbnailUrl(driveFileId: string, size = 1600): string {
  if (!driveFileId || !/^[a-zA-Z0-9_-]{10,160}$/.test(driveFileId)) return '';
  return `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w${Math.max(200, Math.min(2400, size))}`;
}

/**
 * Convert a Google Drive sharing/viewer URL into ordered direct <img> candidates
 * so published contributor photos render cleanly inside ArchiveImage everywhere.
 * Returns [rawUrl] untouched for non-Drive URLs or folders.
 */
export function extractDriveImageCandidates(rawUrl: string): string[] {
  const safe = sanitizeArchiveUrl(rawUrl, 2000);
  if (!safe) return [];
  if (safe.startsWith('/assets/') || safe.startsWith('/src/assets/') || safe.startsWith('fsmedia:')) {
    return [safe];
  }
  let parsed: URL;
  try {
    parsed = new URL(safe);
  } catch {
    return [];
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'drive.google.com' && host !== 'docs.google.com') {
    return [safe];
  }
  if (/\/drive\/(?:u\/\d+\/)?folders\//.test(parsed.pathname)) {
    return [];
  }
  const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,160})/);
  const queryId = parsed.searchParams.get('id') || '';
  const fileId = fileMatch?.[1] || (/^[a-zA-Z0-9_-]{10,160}$/.test(queryId) ? queryId : '');
  if (!fileId) return [];

  return [
    getDriveThumbnailUrl(fileId, 1600),
    `https://lh3.googleusercontent.com/d/${fileId}=w1600`,
    `https://drive.google.com/uc?export=view&id=${fileId}`,
  ];
}

export const CONNECTION_STATUS_META = {
  not_configured: {
    label: 'Not Configured',
    toneClass: 'text-[#6E5B4A] bg-[#EFE9DE] border-[#D8D1C6]',
  },
  configuration_required: {
    label: 'Configuration Required',
    toneClass: 'text-[#8C5B21] bg-[#FAF0E1] border-[#D9B684]',
  },
  connected: {
    label: 'Connected',
    toneClass: 'text-[#1F4E34] bg-[#E8F1EB] border-[#8FB099]',
  },
  connection_error: {
    label: 'Connection Error',
    toneClass: 'text-[#7D2614] bg-[#F7E8E4] border-[#D49788]',
  },
} as const;

export const DEFAULT_UPLOAD_INSTRUCTIONS = [
  'You can contribute photographs, videos, audio recordings, voice messages, conversations, documents and other digital memories directly from your phone or computer.',
  '1. Click Upload Your Memory.',
  '2. Sign in to your Google Account when prompted.',
  '3. Select the file or files you want to contribute.',
  '4. Add the requested information about your contribution.',
  '5. Submit the form.',
].join('\n');

export function validateGoogleFormUrl(rawUrl: string): { valid: boolean; normalizedUrl: string; error?: string } {
  const trimmed = (rawUrl || '').trim().replace(/[\r\n]/g, '');
  if (!trimmed) return { valid: true, normalizedUrl: '' };
  if (trimmed.length > 1200 || /[\u0000-\u001F\u007F\s\\]/.test(trimmed)) {
    return { valid: false, normalizedUrl: '', error: 'Google Form URL is invalid or too long.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalizedUrl: '', error: 'Enter a valid https:// Google Form URL.' };
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || (parsed.port && parsed.port !== '443')) {
    return { valid: false, normalizedUrl: '', error: 'Only secure https:// Google Form links are allowed.' };
  }
  const host = parsed.hostname.toLowerCase();
  const isFormHost =
    (host === 'docs.google.com' && parsed.pathname.startsWith('/forms/')) || host === 'forms.gle';
  if (!isFormHost) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'URL must be a Google Form link from docs.google.com/forms/ or forms.gle.',
    };
  }
  return { valid: true, normalizedUrl: parsed.toString().slice(0, 1200) };
}

/**
 * Derive an embeddable Google Forms iframe URL when the responder URL is a full docs.google.com/forms link.
 * Short forms.gle links cannot be reliably embedded without resolving redirects, so returns '' for those.
 */
export function deriveGoogleFormEmbedUrl(responderUrl: string, explicitEmbedUrl?: string): string {
  const explicitCheck = validateGoogleFormUrl(explicitEmbedUrl || '');
  if (explicitCheck.valid && explicitCheck.normalizedUrl) {
    try {
      const u = new URL(explicitCheck.normalizedUrl);
      if (u.hostname === 'docs.google.com' && u.pathname.startsWith('/forms/')) {
        u.searchParams.set('embedded', 'true');
        return u.toString().slice(0, 1200);
      }
    } catch {
      // fall through
    }
  }
  const respCheck = validateGoogleFormUrl(responderUrl);
  if (respCheck.valid && respCheck.normalizedUrl) {
    try {
      const u = new URL(respCheck.normalizedUrl);
      if (u.hostname === 'docs.google.com' && u.pathname.startsWith('/forms/')) {
        if (!u.pathname.includes('/viewform')) {
          return '';
        }
        u.searchParams.set('embedded', 'true');
        return u.toString().slice(0, 1200);
      }
    } catch {
      // ignore
    }
  }
  return '';
}

export function extractGoogleSpreadsheetId(rawInput: string): { valid: boolean; id: string; normalizedUrl: string; error?: string } {
  const trimmed = (rawInput || '').trim().replace(/[\r\n]/g, '');
  if (!trimmed) return { valid: true, id: '', normalizedUrl: '' };
  if (/^[a-zA-Z0-9_-]{18,160}$/.test(trimmed)) {
    return {
      valid: true,
      id: trimmed,
      normalizedUrl: `https://docs.google.com/spreadsheets/d/${trimmed}/edit`,
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      (parsed.port && parsed.port !== '443') ||
      parsed.hostname.toLowerCase() !== 'docs.google.com'
    ) {
      return { valid: false, id: '', normalizedUrl: '', error: 'Use a secure https://docs.google.com/spreadsheets/... URL.' };
    }
    const match = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,160})/);
    if (!match?.[1]) {
      return { valid: false, id: '', normalizedUrl: '', error: 'Could not extract a Spreadsheet ID from that URL.' };
    }
    return {
      valid: true,
      id: match[1],
      normalizedUrl: parsed.toString().slice(0, 1200),
    };
  } catch {
    return { valid: false, id: '', normalizedUrl: '', error: 'Enter a valid Google Sheets URL or Spreadsheet ID.' };
  }
}

export function extractGoogleDriveFolderId(rawInput: string): { valid: boolean; id: string; normalizedUrl: string; error?: string } {
  const trimmed = (rawInput || '').trim().replace(/[\r\n]/g, '');
  if (!trimmed) return { valid: true, id: '', normalizedUrl: '' };
  if (/^[a-zA-Z0-9_-]{15,160}$/.test(trimmed)) {
    return {
      valid: true,
      id: trimmed,
      normalizedUrl: `https://drive.google.com/drive/folders/${trimmed}`,
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      (parsed.port && parsed.port !== '443') ||
      parsed.hostname.toLowerCase() !== 'drive.google.com'
    ) {
      return { valid: false, id: '', normalizedUrl: '', error: 'Use a secure https://drive.google.com/drive/folders/... URL.' };
    }
    const folderMatch = parsed.pathname.match(/\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]{10,160})/);
    const queryId = parsed.searchParams.get('id') || '';
    const id = folderMatch?.[1] || (/^[a-zA-Z0-9_-]{10,160}$/.test(queryId) ? queryId : '');
    if (!id) {
      return { valid: false, id: '', normalizedUrl: '', error: 'Could not extract a Folder ID from that Drive URL.' };
    }
    return {
      valid: true,
      id,
      normalizedUrl: parsed.toString().slice(0, 1200),
    };
  } catch {
    return { valid: false, id: '', normalizedUrl: '', error: 'Enter a valid Google Drive folder URL or Folder ID.' };
  }
}

/**
 * Parse one or more Google Drive file URLs / IDs out of a Google Form File Upload cell
 * (Google Forms separates multiple uploaded files in Sheets with commas).
 */
export function extractDriveFileIdsFromText(cellText: string): { id: string; url: string }[] {
  const raw = (cellText || '').trim();
  if (!raw) return [];
  const results: { id: string; url: string }[] = [];
  const seen = new Set<string>();
  const parts = raw.split(/[,\n\r]+/).map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const check = validateGoogleDriveUrl(part);
    if (check.valid && check.fileId && !seen.has(check.fileId)) {
      seen.add(check.fileId);
      results.push({ id: check.fileId, url: check.normalizedUrl });
    } else if (/^[a-zA-Z0-9_-]{20,160}$/.test(part) && !seen.has(part)) {
      seen.add(part);
      results.push({ id: part, url: getDriveViewUrl(part) });
    }
  }
  return results.slice(0, 30);
}

export interface SubmissionFileEntry {
  id: string;
  name: string;
  url: string;
}

export function getSubmissionFiles(sub: {
  driveUrl: string;
  driveFileId: string;
  driveFileIds?: string[];
  driveFileNames?: string[];
  driveFileUrls?: string[];
}): SubmissionFileEntry[] {
  const ids = Array.isArray(sub.driveFileIds) ? sub.driveFileIds.filter(Boolean) : [];
  const names = Array.isArray(sub.driveFileNames) ? sub.driveFileNames : [];
  const urls = Array.isArray(sub.driveFileUrls) ? sub.driveFileUrls : [];
  if (ids.length > 0) {
    return ids.map((id, i) => {
      const candidate = (urls[i] || '').trim();
      const validated = validateGoogleDriveUrl(candidate);
      return {
        id,
        name: (names[i] || '').trim() || `File ${i + 1}`,
        url: validated.valid ? validated.normalizedUrl : getDriveViewUrl(id),
      };
    });
  }
  if (sub.driveFileId || sub.driveUrl) {
    const validated = validateGoogleDriveUrl(sub.driveUrl || '');
    const safeUrl = validated.valid
      ? validated.normalizedUrl
      : getDriveViewUrl(sub.driveFileId) || sanitizeExternalUrl(sub.driveUrl);
    return [
      {
        id: sub.driveFileId || '',
        name: 'Submitted file',
        url: safeUrl,
      },
    ];
  }
  return [];
}
