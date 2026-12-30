/**
 * Client-side Google Workspace integration (Google Sheets + Google Drive)
 * for synchronizing Google Form direct-upload submissions and reviewing
 * private Drive files inside the Administrator Panel.
 *
 * Security invariants:
 * - Reuses the existing Firebase Auth app instance (never re-initializes Firebase).
 * - Caches the OAuth access token strictly in memory — never localStorage or sessionStorage.
 * - Clears cached token automatically on sign-out or HTTP 401.
 * - Only modifies individual Drive file permissions when explicitly confirmed by an admin.
 */
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from './firebase';
import {
  extractDriveFileIdsFromText,
  getDriveViewUrl,
} from './driveContributions';
import type {
  ContentSubmission,
  ContributionAdminSettings,
  ContributionContentType,
  ContributionDisplayPreference,
  ContributionRelationship,
} from '../types/memorial';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/drive',
] as const;

let cachedAccessToken: string | null = null;
let cachedEmail: string | null = null;
let authListenerInitialized = false;

function ensureAuthListener(): void {
  if (authListenerInitialized) return;
  authListenerInitialized = true;
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      cachedEmail = null;
    }
  });
}

export function getWorkspaceAccessToken(): string | null {
  ensureAuthListener();
  return cachedAccessToken;
}

export function getWorkspaceAccountEmail(): string | null {
  ensureAuthListener();
  return cachedEmail;
}

export function clearWorkspaceAccessToken(): void {
  cachedAccessToken = null;
  cachedEmail = null;
}

export async function connectWorkspaceAccount(): Promise<{ accessToken: string; email: string }> {
  ensureAuthListener();
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'select_account' });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Google Drive & Sheets permission. Please try again and allow access.');
  }
  cachedAccessToken = credential.accessToken;
  cachedEmail = result.user.email || '';
  return { accessToken: cachedAccessToken, email: cachedEmail };
}

export class WorkspaceAuthExpiredError extends Error {
  constructor(message = 'Your Google Drive & Sheets session expired. Please reconnect.') {
    super(message);
    this.name = 'WorkspaceAuthExpiredError';
  }
}

async function workspaceFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getWorkspaceAccessToken();
  if (!token) {
    throw new WorkspaceAuthExpiredError('Connect your Google account first to access Drive and Sheets.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceAuthExpiredError('Your Google Drive & Sheets authorization expired. Please sign in again.');
  }
  return res;
}

export interface SpreadsheetInfo {
  title: string;
  sheetNames: string[];
}

export async function fetchSpreadsheetInfo(spreadsheetId: string): Promise<SpreadsheetInfo> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const res = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=properties.title,sheets.properties.title`,
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = body?.error?.message || `Sheets API returned HTTP ${res.status}.`;
    throw new Error(msg);
  }
  const data = (await res.json()) as {
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  };
  return {
    title: data.properties?.title || 'Untitled Spreadsheet',
    sheetNames: (data.sheets || [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t && t.trim())),
  };
}

export async function fetchSpreadsheetValues(
  spreadsheetId: string,
  sheetTabName?: string,
): Promise<{ tabName: string; rows: string[][] }> {
  const info = await fetchSpreadsheetInfo(spreadsheetId);
  if (info.sheetNames.length === 0) {
    throw new Error('The linked spreadsheet does not contain any readable tabs.');
  }
  const tabName =
    sheetTabName && info.sheetNames.includes(sheetTabName) ? sheetTabName : info.sheetNames[0];
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const safeRange = encodeURIComponent(`'${tabName.replace(/'/g, "''")}'!A1:ZZ500`);
  const res = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${safeRange}`,
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = body?.error?.message || `Could not read spreadsheet values (HTTP ${res.status}).`;
    throw new Error(msg);
  }
  const data = (await res.json()) as { values?: unknown[][] };
  const rows = (data.values || []).map((r) => r.map((c) => (c == null ? '' : String(c))));
  return { tabName, rows };
}

export interface DriveFileMetadata {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  webViewLink: string;
  thumbnailLink: string;
  isPublicAnyone: boolean;
}

export async function fetchDriveFileMeta(fileId: string): Promise<DriveFileMetadata> {
  const safeId = encodeURIComponent(fileId.trim());
  const res = await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files/${safeId}?fields=id,name,mimeType,size,webViewLink,thumbnailLink,shared,permissions(id,type,role)`,
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = body?.error?.message || `Drive API returned HTTP ${res.status}.`;
    throw new Error(msg);
  }
  const data = (await res.json()) as {
    id: string;
    name?: string;
    mimeType?: string;
    size?: string;
    webViewLink?: string;
    thumbnailLink?: string;
    permissions?: { id?: string; type?: string; role?: string }[];
  };
  const isPublicAnyone = Boolean(
    data.permissions?.some((p) => p.type === 'anyone' && (p.role === 'reader' || p.role === 'writer' || p.role === 'commenter')),
  );
  return {
    id: data.id,
    name: data.name || 'Untitled file',
    mimeType: data.mimeType || 'application/octet-stream',
    sizeBytes: Number(data.size) || 0,
    webViewLink: data.webViewLink || getDriveViewUrl(data.id),
    thumbnailLink: data.thumbnailLink || '',
    isPublicAnyone,
  };
}

/**
 * Fetch private Drive file bytes as a Blob URL for authenticated admin previewing
 * (photos, audio, video, PDF). Caller MUST revoke the object URL on unmount/close.
 */
export async function fetchDriveFileBlobPreview(fileId: string): Promise<{ blobUrl: string; mimeType: string }> {
  const safeId = encodeURIComponent(fileId.trim());
  const res = await workspaceFetch(`https://www.googleapis.com/drive/v3/files/${safeId}?alt=media`);
  if (!res.ok) {
    throw new Error(`Could not load private Drive preview (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  return {
    blobUrl: URL.createObjectURL(blob),
    mimeType: blob.type || res.headers.get('content-type') || 'application/octet-stream',
  };
}

export interface DriveDocumentListItem extends DriveFileMetadata {
  modifiedTime: string;
  parents: string[];
  isFolder: boolean;
  parentName?: string;
}

export type DriveDocumentFilter = 'pdf_docs' | 'pdfs' | 'all';
export type DriveBrowseScope = 'my_drive' | 'shared';

const DRIVE_FILE_FIELDS =
  'id,name,mimeType,size,modifiedTime,parents,webViewLink,thumbnailLink,permissions(id,type,role)';

const PDF_DOCS_MIME_CLAUSE =
  '(' +
  [
    "mimeType = 'application/pdf'",
    "mimeType = 'application/vnd.google-apps.document'",
    "mimeType = 'application/vnd.google-apps.spreadsheet'",
    "mimeType = 'application/vnd.google-apps.presentation'",
    "mimeType = 'application/msword'",
    "mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'",
    "mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'",
    "mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'",
    "mimeType = 'text/plain'",
  ].join(' or ') +
  ')';

type RawDriveFilePayload = {
  id: string;
  name?: string;
  mimeType?: string;
  size?: string;
  modifiedTime?: string;
  parents?: string[];
  webViewLink?: string;
  thumbnailLink?: string;
  permissions?: { id?: string; type?: string; role?: string }[];
};

function mapDriveFileItem(data: RawDriveFilePayload): DriveDocumentListItem {
  const mimeType = data.mimeType || 'application/octet-stream';
  const isPublicAnyone = Boolean(
    data.permissions?.some(
      (p) => p.type === 'anyone' && (p.role === 'reader' || p.role === 'writer' || p.role === 'commenter'),
    ),
  );
  return {
    id: data.id,
    name: data.name || 'Untitled',
    mimeType,
    sizeBytes: Number(data.size) || 0,
    modifiedTime: data.modifiedTime || '',
    parents: Array.isArray(data.parents) ? data.parents : [],
    isFolder: mimeType === 'application/vnd.google-apps.folder',
    webViewLink: data.webViewLink || getDriveViewUrl(data.id),
    thumbnailLink: data.thumbnailLink || '',
    isPublicAnyone,
  };
}

function escapeDriveQueryValue(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function buildFileFilterClause(filter: DriveDocumentFilter): string {
  if (filter === 'pdfs') return "mimeType = 'application/pdf'";
  if (filter === 'pdf_docs') return PDF_DOCS_MIME_CLAUSE;
  return "mimeType != 'application/vnd.google-apps.folder'";
}

async function fetchDriveFolderNamesByIds(ids: string[]): Promise<Map<string, string>> {
  const unique = Array.from(new Set(ids.filter((id) => /^[a-zA-Z0-9_-]{4,160}$/.test(id)))).slice(0, 20);
  const map = new Map<string, string>();
  if (unique.length === 0) return map;

  await Promise.all(
    unique.map(async (id) => {
      try {
        const res = await workspaceFetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name&supportsAllDrives=true`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as { id?: string; name?: string };
        if (data.id && data.name) map.set(data.id, data.name);
      } catch {
        // Ignore individual parent lookup failures so browsing still succeeds
      }
    }),
  );
  return map;
}

/**
 * Browse a specific Google Drive folder (or search across Drive) with
 * Folders and Files returned separately using their original Drive names.
 */
export async function listDriveFolderContents(options: {
  folderId?: string;
  scope?: DriveBrowseScope;
  filter?: DriveDocumentFilter;
  query?: string;
  filesPageToken?: string;
  pageSize?: number;
} = {}): Promise<{
  folders: DriveDocumentListItem[];
  files: DriveDocumentListItem[];
  nextFilesPageToken: string;
}> {
  const scope: DriveBrowseScope = options.scope || 'my_drive';
  const filter: DriveDocumentFilter = options.filter || 'pdf_docs';
  const folderId = (options.folderId || 'root').trim() || 'root';
  const trimmedQuery = (options.query || '').trim();
  const pageSize = Math.max(10, Math.min(50, options.pageSize || 30));

  const folderClauses: string[] = [
    'trashed = false',
    "mimeType = 'application/vnd.google-apps.folder'",
  ];
  const fileClauses: string[] = [
    'trashed = false',
    "mimeType != 'application/vnd.google-apps.folder'",
    buildFileFilterClause(filter),
  ];

  if (trimmedQuery) {
    const qEsc = escapeDriveQueryValue(trimmedQuery);
    folderClauses.push(`name contains '${qEsc}'`);
    fileClauses.push(`name contains '${qEsc}'`);
  } else if (scope === 'shared' && folderId === 'root') {
    folderClauses.push('sharedWithMe = true');
    fileClauses.push('sharedWithMe = true');
  } else {
    const parentEsc = escapeDriveQueryValue(folderId);
    folderClauses.push(`'${parentEsc}' in parents`);
    fileClauses.push(`'${parentEsc}' in parents`);
  }

  const shouldFetchFolders = !options.filesPageToken;

  const foldersPromise = shouldFetchFolders
    ? (async () => {
        const params = new URLSearchParams({
          q: folderClauses.join(' and '),
          orderBy: 'name',
          pageSize: '50',
          fields: `files(${DRIVE_FILE_FIELDS})`,
          includeItemsFromAllDrives: 'true',
          supportsAllDrives: 'true',
        });
        const res = await workspaceFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error?.message || `Could not list Google Drive folders (HTTP ${res.status}).`);
        }
        const data = (await res.json()) as { files?: RawDriveFilePayload[] };
        return (data.files || []).map(mapDriveFileItem);
      })()
    : Promise.resolve<DriveDocumentListItem[]>([]);

  const filesPromise = (async () => {
    const params = new URLSearchParams({
      q: fileClauses.join(' and '),
      orderBy: trimmedQuery ? 'modifiedTime desc' : 'name',
      pageSize: String(pageSize),
      fields: `nextPageToken,files(${DRIVE_FILE_FIELDS})`,
      includeItemsFromAllDrives: 'true',
      supportsAllDrives: 'true',
    });
    if (options.filesPageToken) {
      params.set('pageToken', options.filesPageToken);
    }
    const res = await workspaceFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error?.message || `Could not list Google Drive files (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as {
      nextPageToken?: string;
      files?: RawDriveFilePayload[];
    };
    return {
      files: (data.files || []).map(mapDriveFileItem),
      nextFilesPageToken: data.nextPageToken || '',
    };
  })();

  const [folders, filesRes] = await Promise.all([foldersPromise, filesPromise]);

  // When searching across all folders, look up original parent folder names for clarity
  let enrichedFolders = folders;
  let enrichedFiles = filesRes.files;
  if (trimmedQuery) {
    const parentIds = [
      ...folders.map((f) => f.parents[0]).filter(Boolean),
      ...filesRes.files.map((f) => f.parents[0]).filter(Boolean),
    ];
    const nameMap = await fetchDriveFolderNamesByIds(parentIds);
    enrichedFolders = folders.map((f) => ({
      ...f,
      parentName: f.parents[0] ? nameMap.get(f.parents[0]) || '' : '',
    }));
    enrichedFiles = filesRes.files.map((f) => ({
      ...f,
      parentName: f.parents[0] ? nameMap.get(f.parents[0]) || '' : '',
    }));
  }

  return {
    folders: enrichedFolders,
    files: enrichedFiles,
    nextFilesPageToken: filesRes.nextFilesPageToken,
  };
}

/**
 * List files stored in the signed-in Google Drive account so admins can pick
 * a PDF or document directly inside the Documents panel.
 */
export async function listDriveDocuments(options: {
  filter?: DriveDocumentFilter;
  query?: string;
  pageSize?: number;
  pageToken?: string;
} = {}): Promise<{ files: DriveDocumentListItem[]; nextPageToken: string }> {
  const res = await listDriveFolderContents({
    filter: options.filter,
    query: options.query,
    pageSize: options.pageSize,
    filesPageToken: options.pageToken,
    folderId: 'root',
  });
  return { files: res.files, nextPageToken: res.nextFilesPageToken };
}

/**
 * Upload a PDF or document directly to the signed-in Google Drive account.
 * Uploaded files start private; admins explicitly confirm before making them public.
 */
export async function uploadDocumentToDrive(
  file: File,
  folderId?: string,
): Promise<DriveDocumentListItem> {
  if (file.size > 50 * 1024 * 1024) {
    throw new Error('File exceeds the 50 MB direct upload limit.');
  }

  const metadata: { name: string; mimeType: string; parents?: string[] } = {
    name: file.name || 'document.pdf',
    mimeType: file.type || 'application/octet-stream',
  };
  if (folderId && /^[a-zA-Z0-9_-]{10,160}$/.test(folderId.trim())) {
    metadata.parents = [folderId.trim()];
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json; charset=UTF-8' }),
  );
  form.append('file', file);

  const res = await workspaceFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink,permissions(id,type,role)',
    {
      method: 'POST',
      body: form,
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message || `Could not upload file to Google Drive (HTTP ${res.status}).`);
  }

  const created = (await res.json()) as {
    id: string;
    name?: string;
    mimeType?: string;
    size?: string;
    modifiedTime?: string;
    webViewLink?: string;
    thumbnailLink?: string;
    permissions?: { id?: string; type?: string; role?: string }[];
  };
  return mapDriveFileItem(created);
}

export async function testWorkspaceConnection(settings: Pick<ContributionAdminSettings, 'spreadsheetId' | 'driveFolderId'>): Promise<{
  spreadsheetTitle: string;
  sheetNames: string[];
  folderName: string;
  folderIsPublic: boolean;
}> {
  if (!settings.spreadsheetId) {
    throw new Error('Add a Google Form response spreadsheet URL before testing.');
  }
  const sheetInfo = await fetchSpreadsheetInfo(settings.spreadsheetId);
  let folderName = '';
  let folderIsPublic = false;
  if (settings.driveFolderId) {
    const meta = await fetchDriveFileMeta(settings.driveFolderId);
    if (meta.mimeType !== 'application/vnd.google-apps.folder') {
      throw new Error('The configured Drive Upload Folder ID does not point to a folder.');
    }
    folderName = meta.name;
    folderIsPublic = meta.isPublicAnyone;
  }
  return {
    spreadsheetTitle: sheetInfo.title,
    sheetNames: sheetInfo.sheetNames,
    folderName,
    folderIsPublic,
  };
}

/**
 * Option B — Explicitly grant "Anyone with the link → Viewer" permission to ONE approved file.
 * NEVER call this on the incoming upload folder or without explicit admin confirmation.
 */
export async function setDriveFilePublicViewer(fileId: string): Promise<string> {
  const safeId = encodeURIComponent(fileId.trim());
  const meta = await fetchDriveFileMeta(fileId);
  if (meta.mimeType === 'application/vnd.google-apps.folder') {
    throw new Error('Refusing to make an entire folder public. Only individual approved files may be shared.');
  }
  if (!meta.isPublicAnyone) {
    const res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${safeId}/permissions?fields=id`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'reader', type: 'anyone' }),
      },
    );
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error?.message || `Could not update Drive file permission (HTTP ${res.status}).`);
    }
  }
  return meta.webViewLink || getDriveViewUrl(fileId);
}

/**
 * Revoke public "anyone" viewer permission when an admin unpublishes an item
 * that was published via Option B (Google Drive).
 */
export async function revokeDriveFilePublicViewer(fileId: string): Promise<void> {
  const safeId = encodeURIComponent(fileId.trim());
  const res = await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files/${safeId}/permissions?fields=permissions(id,type)`,
  );
  if (!res.ok) return;
  const data = (await res.json()) as { permissions?: { id?: string; type?: string }[] };
  for (const p of data.permissions || []) {
    if (p.type === 'anyone' && p.id) {
      await workspaceFetch(
        `https://www.googleapis.com/drive/v3/files/${safeId}/permissions/${encodeURIComponent(p.id)}`,
        { method: 'DELETE' },
      );
    }
  }
}

/**
 * Option A — Copy an approved private Drive file into public website Firebase Storage,
 * keeping the original file safely preserved inside the owner's private Google Drive.
 */
export async function copyDriveFileToWebsiteStorage(
  fileId: string,
  preferredName: string,
): Promise<{ publicUrl: string; storagePath: string; mimeType: string; sizeBytes: number }> {
  const safeId = encodeURIComponent(fileId.trim());
  const meta = await fetchDriveFileMeta(fileId);
  if (meta.sizeBytes > 40 * 1024 * 1024) {
    throw new Error('File exceeds the 40 MB website storage limit. Use Option B (Publish through Google Drive) instead.');
  }
  const downloadRes = await workspaceFetch(`https://www.googleapis.com/drive/v3/files/${safeId}?alt=media`);
  if (!downloadRes.ok) {
    throw new Error(`Could not download file from Google Drive (HTTP ${downloadRes.status}).`);
  }
  const blob = await downloadRes.blob();
  const safeName = (preferredName || meta.name || 'memory')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .slice(0, 80);
  const storagePath = `memorial/contributions/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  const contentType = meta.mimeType || blob.type || 'application/octet-stream';
  try {
    await uploadBytes(storageRef, blob, { contentType });
    const publicUrl = await getDownloadURL(storageRef);
    return { publicUrl, storagePath, mimeType: contentType, sizeBytes: blob.size };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'storage/unknown' || msg.includes('storage/unknown') || code === 'storage/bucket-not-found') {
      throw new Error(
        'Website Storage (Firebase Storage / Blaze plan) is not active for this project. Choose Option B (Publish Through Google Drive) or enable Firebase Storage in the Firebase Console.',
      );
    }
    throw new Error(`Could not upload copy to website storage: ${msg}`);
  }
}

// -----------------------------------------------------------------------------
// Smart Google Form Response Spreadsheet Parser
// -----------------------------------------------------------------------------
export interface ParsedFormSubmissionRow {
  googleFormResponseId: string;
  title: string;
  driveFileIds: string[];
  driveFileNames: string[];
  driveFileUrls: string[];
  contentType: ContributionContentType;
  description: string;
  approximateDate: string;
  contributorName: string;
  relationship: ContributionRelationship;
  contactEmail: string;
  displayPreference: ContributionDisplayPreference;
  consent: {
    permission: boolean;
    review: boolean;
    publicDisplay: boolean;
    driveOnly: boolean;
    privacyPolicy: boolean;
  };
  rawTimestamp: string;
}

function normalizeHeader(h: string): string {
  return (h || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function mapContentType(raw: string): ContributionContentType {
  const s = (raw || '').toLowerCase();
  if (s.includes('photo') || s.includes('image') || s.includes('pic')) return 'photograph';
  if (s.includes('video') || s.includes('clip')) return 'video';
  if (s.includes('voice')) return 'voice_message';
  if (s.includes('audio') || s.includes('music') || s.includes('song') || s.includes('sound')) return 'audio_recording';
  if (s.includes('conversation') || s.includes('chat') || s.includes('message') || s.includes('screenshot')) return 'conversation';
  if (s.includes('personal record') || s.includes('certificate') || s.includes('diary') || s.includes('journal')) return 'personal_record';
  if (s.includes('document') || s.includes('letter') || s.includes('pdf') || s.includes('note')) return 'document';
  return 'other';
}

function mapRelationship(raw: string): ContributionRelationship {
  const s = (raw || '').toLowerCase();
  if (s.includes('family') || s.includes('relative') || s.includes('sibling') || s.includes('parent')) return 'family';
  if (s.includes('friend')) return 'friend';
  if (s.includes('acquaintance') || s.includes('colleague') || s.includes('classmate')) return 'acquaintance';
  if (s.includes('prefer not')) return 'prefer_not_to_say';
  if (s.trim()) return 'other';
  return 'prefer_not_to_say';
}

function mapDisplayPref(raw: string): ContributionDisplayPreference {
  const s = (raw || '').toLowerCase();
  if (s.includes('anon') || s.includes('hide') || s.includes('no') || s.includes('private')) return 'anonymous';
  return 'show_name';
}

function mapConsentChecked(raw: string): boolean {
  const s = (raw || '').toLowerCase().trim();
  if (!s) return false;
  return s.includes('yes') || s.includes('agree') || s.includes('confirm') || s.includes('i have') || s.includes('i understand') || s === 'true' || s === 'checked';
}

export function findColumnIndex(headers: string[], patterns: string[]): number {
  const norm = headers.map(normalizeHeader);
  for (const pat of patterns) {
    const idx = norm.findIndex((h) => h.includes(pat));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function parseSheetRowsToSubmissions(
  rows: string[][],
  existing: ContentSubmission[],
): { newRows: ParsedFormSubmissionRow[]; skippedExisting: number; skippedNoFiles: number } {
  if (rows.length < 2) {
    return { newRows: [], skippedExisting: 0, skippedNoFiles: 0 };
  }
  const headers = rows[0];
  const idxTimestamp = findColumnIndex(headers, ['timestamp', 'submitted', 'date time']);
  const idxTitle = findColumnIndex(headers, [
    'item title',
    'memory title',
    'photo title',
    'title',
    'item name',
    'name of item',
    'heading',
    'subject',
    'caption',
  ]);
  const idxFiles = findColumnIndex(headers, ['file upload', 'upload', 'attach', 'drive link', 'files', 'file', 'photo', 'video', 'recording']);
  const idxCategory = findColumnIndex(headers, ['content category', 'category', 'content type', 'type of', 'type']);
  const idxDesc = findColumnIndex(headers, ['description', 'story', 'about', 'note', 'detail', 'explain']);
  const idxApproxDate = findColumnIndex(headers, ['approximate date', 'when', 'year', 'memory date', 'date']);
  const idxName = findColumnIndex(headers, ['contributor name', 'your name', 'full name', 'name']);
  const idxRel = findColumnIndex(headers, ['relationship', 'relation', 'how did you know']);
  const idxEmail = findColumnIndex(headers, ['contact email', 'email address', 'email']);
  const idxDisplay = findColumnIndex(headers, ['public name', 'display preference', 'show my name', 'anonymous']);
  const idxConsent = findColumnIndex(headers, ['consent', 'permission', 'agree', 'publication']);

  const existingResponseIds = new Set(
    existing.map((s) => (s.googleFormResponseId || '').trim()).filter(Boolean),
  );
  const existingFileIds = new Set<string>();
  for (const s of existing) {
    if (s.driveFileId) existingFileIds.add(s.driveFileId);
    for (const fid of s.driveFileIds || []) {
      if (fid) existingFileIds.add(fid);
    }
  }

  const newRows: ParsedFormSubmissionRow[] = [];
  let skippedExisting = 0;
  let skippedNoFiles = 0;

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row || row.every((c) => !c.trim())) continue;

    const rawTimestamp = idxTimestamp >= 0 ? (row[idxTimestamp] || '').trim() : '';
    // Collect Drive file references from the detected upload column, or scan entire row if unlabelled.
    let files = idxFiles >= 0 ? extractDriveFileIdsFromText(row[idxFiles] || '') : [];
    if (files.length === 0) {
      const joinedUrls = row.filter((cell) => /drive\.google\.com|docs\.google\.com/i.test(cell)).join(',');
      files = extractDriveFileIdsFromText(joinedUrls);
    }

    if (files.length === 0) {
      skippedNoFiles += 1;
      continue;
    }

    const fileIdSig = files.map((f) => f.id).sort().join('|').slice(0, 80);
    const responseId = `gf_row_${r}_${(rawTimestamp || 'notime').replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}_${fileIdSig.slice(0, 32)}`;

    if (
      existingResponseIds.has(responseId) ||
      files.every((f) => existingFileIds.has(f.id))
    ) {
      skippedExisting += 1;
      continue;
    }

    const rawTitle = idxTitle >= 0 ? (row[idxTitle] || '').trim() : '';
    const rawDesc = idxDesc >= 0 ? (row[idxDesc] || '').trim() : '';
    const rawCat = idxCategory >= 0 ? (row[idxCategory] || '').trim() : '';
    const rawDate =
      idxApproxDate >= 0 && idxApproxDate !== idxTimestamp ? (row[idxApproxDate] || '').trim() : '';
    const rawName = idxName >= 0 && idxName !== idxTitle ? (row[idxName] || '').trim() : '';
    const rawRel = idxRel >= 0 ? (row[idxRel] || '').trim() : '';
    const rawEmail = idxEmail >= 0 ? (row[idxEmail] || '').trim() : '';
    const rawDisplay = idxDisplay >= 0 ? (row[idxDisplay] || '').trim() : '';
    const rawConsent = idxConsent >= 0 ? (row[idxConsent] || '').trim() : '';
    const consentOk = idxConsent >= 0 ? mapConsentChecked(rawConsent) : false;

    newRows.push({
      googleFormResponseId: responseId.slice(0, 160),
      title: (rawTitle || 'Untitled contribution').slice(0, 180),
      driveFileIds: files.map((f) => f.id),
      driveFileNames: files.map((_, i) => `Attachment ${i + 1}`),
      driveFileUrls: files.map((f) => f.url),
      contentType: mapContentType(rawCat),
      description: (rawDesc || 'Submitted via Google Form upload.').slice(0, 2500),
      approximateDate: rawDate.slice(0, 80),
      contributorName: rawName.slice(0, 120),
      relationship: mapRelationship(rawRel),
      contactEmail: rawEmail.slice(0, 160),
      displayPreference: mapDisplayPref(rawDisplay),
      consent: {
        permission: consentOk,
        review: consentOk,
        publicDisplay: consentOk,
        driveOnly: false,
        privacyPolicy: consentOk,
      },
      rawTimestamp,
    });
  }

  return { newRows, skippedExisting, skippedNoFiles };
}
