/**
 * Helpers for attaching a Google Drive document (PDF, Doc, Sheet, Slide, etc.)
 * to a PersonalDocument record without altering Firestore schema or rules.
 *
 * The preview image continues to live in `doc.mediaUrl` (link, upload, or
 * pasted screenshot), while the Drive document reference is stored cleanly
 * inside `doc.relatedNote` as a stripped metadata line and rendered as a
 * dedicated Open / Preview action in the UI.
 */
import { validateGoogleDriveUrl, getDrivePreviewUrl, getDriveViewUrl } from './driveContributions';

export interface DocumentDriveAttachment {
  id: string;
  name: string;
  mimeType: string;
  url: string;
}

const MARKER_PREFIX = '[[drive:';
const MARKER_REGEX = /\n?\[\[drive:([a-zA-Z0-9_-]{10,160})\|([^|\]]*)\|([^|\]]*)\|([^\]]*)\]\]\s*$/;
const MAX_RELATED_NOTE_LENGTH = 1200;

function sanitizeField(raw: string, maxLen: number): string {
  return (raw || '')
    .replace(/[\r\n|[\]]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function parseDocumentDriveAttachment(rawRelatedNote: string | undefined | null): {
  note: string;
  attachment: DocumentDriveAttachment | null;
} {
  const text = typeof rawRelatedNote === 'string' ? rawRelatedNote : '';
  const match = text.match(MARKER_REGEX);
  if (!match) {
    return { note: text, attachment: null };
  }

  const [, id, mimeRaw, urlRaw, nameRaw] = match;
  const candidateUrl = urlRaw.trim() || getDriveViewUrl(id);
  const check = validateGoogleDriveUrl(candidateUrl);
  if (!check.valid) {
    return { note: text.replace(MARKER_REGEX, '').trim(), attachment: null };
  }

  return {
    note: text.slice(0, match.index ?? text.length).trim(),
    attachment: {
      id,
      mimeType: mimeRaw.trim() || 'application/octet-stream',
      url: check.normalizedUrl || getDriveViewUrl(id),
      name: nameRaw.trim() || 'Document',
    },
  };
}

export function composeDocumentRelatedNote(
  plainNote: string,
  attachment: DocumentDriveAttachment | null,
): string {
  const cleanedNote = parseDocumentDriveAttachment(plainNote).note.trim();
  if (!attachment) {
    return cleanedNote.slice(0, MAX_RELATED_NOTE_LENGTH);
  }

  const check = validateGoogleDriveUrl(attachment.url || getDriveViewUrl(attachment.id));
  const safeId = /^[a-zA-Z0-9_-]{10,160}$/.test(attachment.id)
    ? attachment.id
    : check.fileId;
  if (!safeId) {
    return cleanedNote.slice(0, MAX_RELATED_NOTE_LENGTH);
  }

  const safeMime = sanitizeField(attachment.mimeType || 'application/pdf', 96);
  const safeUrl = sanitizeField(check.normalizedUrl || getDriveViewUrl(safeId), 240);
  const safeName = sanitizeField(attachment.name || 'Document', 120);
  const marker = `${MARKER_PREFIX}${safeId}|${safeMime}|${safeUrl}|${safeName}]]`;

  const separator = cleanedNote ? '\n' : '';
  const availableForNote = Math.max(0, MAX_RELATED_NOTE_LENGTH - marker.length - separator.length);
  const truncatedNote = cleanedNote.slice(0, availableForNote).trimEnd();
  return truncatedNote ? `${truncatedNote}\n${marker}` : marker;
}

export function getDocumentDrivePreviewUrl(attachment: DocumentDriveAttachment): string {
  return getDrivePreviewUrl(attachment.id) || attachment.url;
}

export function getDocumentTypeBadge(mimeType: string, fileName = ''): string {
  const mime = (mimeType || '').toLowerCase();
  const ext = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() || '' : '';
  if (mime === 'application/pdf' || ext === 'pdf') return 'PDF';
  if (mime === 'application/vnd.google-apps.document' || ext === 'doc' || ext === 'docx') return 'DOC';
  if (mime === 'application/vnd.google-apps.spreadsheet' || ext === 'xls' || ext === 'xlsx' || ext === 'csv') return 'SHEET';
  if (mime === 'application/vnd.google-apps.presentation' || ext === 'ppt' || ext === 'pptx') return 'SLIDE';
  if (mime.startsWith('text/') || ext === 'txt' || ext === 'md') return 'TXT';
  if (mime.startsWith('image/')) return 'IMG';
  return ext ? ext.slice(0, 5).toUpperCase() : 'FILE';
}

export function formatDocumentFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function suggestDocumentTitleFromFilename(fileName: string): string {
  const withoutExt = (fileName || '').replace(/\.[^.]+$/, '');
  return withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
}
