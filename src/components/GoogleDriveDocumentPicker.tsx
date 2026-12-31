import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  Link as LinkIcon,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  clearWorkspaceAccessToken,
  connectWorkspaceAccount,
  fetchDriveFileBlobPreview,
  getWorkspaceAccessToken,
  getWorkspaceAccountEmail,
  listDriveFolderContents,
  setDriveFilePublicViewer,
  uploadDocumentToDrive,
  WorkspaceAuthExpiredError,
  type DriveBrowseScope,
  type DriveDocumentFilter,
  type DriveDocumentListItem,
} from '../lib/googleWorkspace';
import { sanitizeExternalUrl } from '../lib/firebase';
import { validateGoogleDriveUrl, getDriveViewUrl } from '../lib/driveContributions';
import {
  formatDocumentFileSize,
  getDocumentDrivePreviewUrl,
  getDocumentTypeBadge,
  type DocumentDriveAttachment,
} from '../lib/documentDriveLink';

interface GoogleDriveDocumentPickerProps {
  value: DocumentDriveAttachment | null;
  onChange: (next: DocumentDriveAttachment | null) => void;
}

interface BreadcrumbEntry {
  id: string;
  name: string;
}

const FILTER_OPTIONS: { id: DriveDocumentFilter; label: string }[] = [
  { id: 'pdf_docs', label: 'PDFs & Docs' },
  { id: 'pdfs', label: 'PDFs only' },
  { id: 'all', label: 'All files' },
];

export function GoogleDriveDocumentPicker({
  value,
  onChange,
}: GoogleDriveDocumentPickerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [connectedEmail, setConnectedEmail] = useState<string>(() => getWorkspaceAccountEmail() || '');
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getWorkspaceAccessToken()));
  const [connecting, setConnecting] = useState(false);

  const [scope, setScope] = useState<DriveBrowseScope>('my_drive');
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbEntry[]>([
    { id: 'root', name: 'My Drive' },
  ]);
  const [filter, setFilter] = useState<DriveDocumentFilter>('pdf_docs');
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  const [folders, setFolders] = useState<DriveDocumentListItem[]>([]);
  const [files, setFiles] = useState<DriveDocumentListItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [showBrowser, setShowBrowser] = useState<boolean>(() => Boolean(getWorkspaceAccessToken()));

  const [manualUrl, setManualUrl] = useState('');
  const [manualError, setManualError] = useState('');

  // Inline confirmation before making a private Drive file public (Viewer)
  const [pendingPublicId, setPendingPublicId] = useState<string | null>(null);
  const [makingPublic, setMakingPublic] = useState(false);

  // Preview state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewBlobUrl, setPreviewBlobUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1] || { id: 'root', name: 'My Drive' };
  const isInsideSubfolder = currentFolder.id !== 'root';

  useEffect(() => {
    return () => {
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    };
  }, [previewBlobUrl]);

  const handleAuthExpired = useCallback((err: unknown) => {
    if (err instanceof WorkspaceAuthExpiredError) {
      setHasToken(false);
      setConnectedEmail('');
      setErrorMsg(err.message);
      return true;
    }
    return false;
  }, []);

  const loadFolder = useCallback(
    async (opts: {
      reset?: boolean;
      folderId?: string;
      scopeOverride?: DriveBrowseScope;
      filterOverride?: DriveDocumentFilter;
      queryOverride?: string;
      tokenOverride?: string;
    } = {}) => {
      const reset = opts.reset !== false;
      const targetFolderId = opts.folderId ?? currentFolder.id;
      const targetScope = opts.scopeOverride ?? scope;
      const targetFilter = opts.filterOverride ?? filter;
      const targetQuery = opts.queryOverride ?? activeSearch;

      if (reset) {
        setLoadingList(true);
      } else {
        setLoadingMore(true);
      }
      setErrorMsg('');

      try {
        const res = await listDriveFolderContents({
          folderId: targetFolderId,
          scope: targetScope,
          filter: targetFilter,
          query: targetQuery,
          pageSize: 30,
          filesPageToken: reset ? undefined : opts.tokenOverride,
        });
        if (reset) {
          setFolders(res.folders);
          setFiles(res.files);
        } else {
          setFiles((prev) => [...prev, ...res.files]);
        }
        setNextPageToken(res.nextFilesPageToken);
      } catch (err) {
        if (!handleAuthExpired(err)) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load Google Drive contents.');
        }
      } finally {
        setLoadingList(false);
        setLoadingMore(false);
      }
    },
    [activeSearch, currentFolder.id, filter, handleAuthExpired, scope],
  );

  // Auto-load when a token already exists in memory
  useEffect(() => {
    if (hasToken && showBrowser && folders.length === 0 && files.length === 0 && !loadingList && !errorMsg) {
      void loadFolder({ reset: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasToken, showBrowser]);

  const handleConnect = async () => {
    setConnecting(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await connectWorkspaceAccount();
      setHasToken(true);
      setConnectedEmail(res.email);
      setShowBrowser(true);
      setScope('my_drive');
      setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
      setActiveSearch('');
      setSearchInput('');
      await loadFolder({
        reset: true,
        folderId: 'root',
        scopeOverride: 'my_drive',
        queryOverride: '',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not connect Google Drive. Please allow pop-ups and try again.',
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearWorkspaceAccessToken();
    setHasToken(false);
    setConnectedEmail('');
    setFolders([]);
    setFiles([]);
    setNextPageToken('');
    setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
    setSearchInput('');
    setActiveSearch('');
    setShowBrowser(false);
    setStatusMsg('');
    setErrorMsg('');
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl('');
    }
  };

  const handleSwitchScope = (nextScope: DriveBrowseScope) => {
    const rootCrumb: BreadcrumbEntry =
      nextScope === 'shared'
        ? { id: 'root', name: 'Shared with me' }
        : { id: 'root', name: 'My Drive' };
    setScope(nextScope);
    setBreadcrumbs([rootCrumb]);
    setSearchInput('');
    setActiveSearch('');
    void loadFolder({
      reset: true,
      folderId: 'root',
      scopeOverride: nextScope,
      queryOverride: '',
    });
  };

  const handleOpenFolder = (folder: DriveDocumentListItem) => {
    setSearchInput('');
    setActiveSearch('');
    setBreadcrumbs((prev) => {
      const existingIdx = prev.findIndex((c) => c.id === folder.id);
      if (existingIdx >= 0) return prev.slice(0, existingIdx + 1);
      return [...prev, { id: folder.id, name: folder.name }];
    });
    void loadFolder({
      reset: true,
      folderId: folder.id,
      queryOverride: '',
    });
  };

  const handleBreadcrumbClick = (index: number) => {
    const target = breadcrumbs[index];
    if (!target) return;
    setSearchInput('');
    setActiveSearch('');
    setBreadcrumbs(breadcrumbs.slice(0, index + 1));
    void loadFolder({
      reset: true,
      folderId: target.id,
      queryOverride: '',
    });
  };

  const handleGoUp = () => {
    if (breadcrumbs.length <= 1) return;
    handleBreadcrumbClick(breadcrumbs.length - 2);
  };

  const handleRunSearch = () => {
    const q = searchInput.trim();
    setActiveSearch(q);
    void loadFolder({ reset: true, queryOverride: q });
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setActiveSearch('');
    void loadFolder({ reset: true, queryOverride: '' });
  };

  const handleUploadToDrive = async (file: File) => {
    setUploading(true);
    setErrorMsg('');
    setStatusMsg('');
    const targetFolderId = isInsideSubfolder ? currentFolder.id : undefined;
    try {
      const created = await uploadDocumentToDrive(file, targetFolderId);
      setFiles((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      onChange({
        id: created.id,
        name: created.name,
        mimeType: created.mimeType,
        url: created.webViewLink || getDriveViewUrl(created.id),
      });
      const whereLabel = isInsideSubfolder ? `folder "${currentFolder.name}"` : 'My Drive';
      setStatusMsg(
        `Uploaded "${created.name}" to ${whereLabel} (currently private). Click "Make public link" if visitors should open it.`,
      );
    } catch (err) {
      if (!handleAuthExpired(err)) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not upload document to Google Drive.');
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleChooseFile = (item: DriveDocumentListItem) => {
    setErrorMsg('');
    setStatusMsg('');
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl('');
    }
    setPreviewOpen(false);
    onChange({
      id: item.id,
      name: item.name,
      mimeType: item.mimeType,
      url: item.webViewLink || getDriveViewUrl(item.id),
    });
  };

  const handleConfirmMakePublic = async () => {
    if (!pendingPublicId) return;
    setMakingPublic(true);
    setErrorMsg('');
    try {
      const url = await setDriveFilePublicViewer(pendingPublicId);
      setFiles((prev) =>
        prev.map((f) => (f.id === pendingPublicId ? { ...f, isPublicAnyone: true, webViewLink: url } : f)),
      );
      if (value && value.id === pendingPublicId) {
        onChange({ ...value, url });
      }
      setStatusMsg('Sharing updated: anyone with the link can now view this document.');
      setPendingPublicId(null);
    } catch (err) {
      if (!handleAuthExpired(err)) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not update Drive file sharing.');
      }
    } finally {
      setMakingPublic(false);
    }
  };

  const handleTogglePreview = async () => {
    if (!value) return;
    if (previewOpen) {
      setPreviewOpen(false);
      return;
    }
    setPreviewOpen(true);

    if (hasToken && value.mimeType === 'application/pdf' && !previewBlobUrl) {
      setPreviewLoading(true);
      try {
        const res = await fetchDriveFileBlobPreview(value.id);
        setPreviewBlobUrl(res.blobUrl);
      } catch {
        // Fallback to standard Drive /preview iframe
      } finally {
        setPreviewLoading(false);
      }
    }
  };

  const handleApplyManualLink = () => {
    const trimmed = manualUrl.trim();
    if (!trimmed) {
      setManualError('Paste a Google Drive document link first.');
      return;
    }
    const check = validateGoogleDriveUrl(trimmed);
    if (!check.valid || !check.fileId || check.isFolder) {
      setManualError(
        check.isFolder
          ? 'Paste a single document or PDF link, not a folder link.'
          : check.error || 'Please paste a valid https://drive.google.com file link.',
      );
      return;
    }
    setManualError('');
    setStatusMsg('');
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl('');
    }
    setPreviewOpen(false);
    onChange({
      id: check.fileId,
      name: value && value.id === check.fileId ? value.name : 'Google Drive Document',
      mimeType: value && value.id === check.fileId ? value.mimeType : 'application/pdf',
      url: check.normalizedUrl || getDriveViewUrl(check.fileId),
    });
    setManualUrl('');
  };

  const selectedDriveItem = value ? files.find((f) => f.id === value.id) : undefined;
  const selectedBadge = value ? getDocumentTypeBadge(value.mimeType, value.name) : '';
  const uploadTargetLabel = isInsideSubfolder ? `Upload to "${currentFolder.name}"` : 'Upload PDF / Doc to Drive';

  return (
    <div className="border border-[#D8D1C6] bg-[#F5F1E9] p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#232323]">
            <FileText className="w-3.5 h-3.5 text-[#3E7F8A]" />
            <span>Document / PDF file (Google Drive)</span>
          </div>
          <p className="text-[11px] text-[#5E584F]">
            Browse folders with their original Google Drive names, open a folder to find your PDF/document, or upload directly into the open folder. Use the separate Preview photo field below for a cover image or screenshot.
          </p>
        </div>

        {hasToken && (
          <div className="flex items-center gap-1.5 text-[11px] text-[#5E584F]">
            <span className="max-w-[160px] truncate" title={connectedEmail}>
              {connectedEmail || 'Connected'}
            </span>
            <button
              type="button"
              onClick={handleDisconnect}
              className="px-2 py-0.5 border border-[#CFC7B9] text-[#5E584F] hover:border-[#232323] cursor-pointer"
            >
              Disconnect
            </button>
          </div>
        )}
      </div>

      {/* Currently selected document card */}
      {value && (
        <div className="border border-[#3E7F8A]/45 bg-[#FAF7F2] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-1.5 py-0.5 text-[10px] font-semibold tracking-wider border border-[#3E7F8A]/40 bg-[#EEF4F3] text-[#26535C] shrink-0">
                {selectedBadge}
              </span>
              <span className="text-xs font-medium text-[#232323] truncate" title={value.name}>
                {value.name}
              </span>
              {selectedDriveItem && (
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] border shrink-0 ${
                    selectedDriveItem.isPublicAnyone
                      ? 'border-[#9EB8A2] bg-[#E2ECE3] text-[#26422C]'
                      : 'border-[#D9C8AA] bg-[#F5EFE2] text-[#6E5B4A]'
                  }`}
                >
                  {selectedDriveItem.isPublicAnyone ? (
                    <>
                      <Globe className="w-2.5 h-2.5" /> Public link
                    </>
                  ) : (
                    <>
                      <Lock className="w-2.5 h-2.5" /> Private
                    </>
                  )}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleTogglePreview()}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#CFC7B9] bg-[#F5F1E9] text-[11px] text-[#232323] hover:border-[#232323] cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                {previewOpen ? 'Hide preview' : 'Preview'}
              </button>
              {sanitizeExternalUrl(value.url) && (
                <a
                  href={sanitizeExternalUrl(value.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#CFC7B9] bg-[#F5F1E9] text-[11px] text-[#232323] hover:border-[#232323]"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open
                </a>
              )}
              {hasToken && selectedDriveItem && !selectedDriveItem.isPublicAnyone && (
                <button
                  type="button"
                  onClick={() => setPendingPublicId(value.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#3E7F8A]/50 bg-[#EEF4F3] text-[11px] text-[#26535C] hover:bg-[#DDEDEC] cursor-pointer"
                >
                  <Globe className="w-3 h-3" />
                  Make public link
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setPreviewOpen(false);
                  if (previewBlobUrl) {
                    URL.revokeObjectURL(previewBlobUrl);
                    setPreviewBlobUrl('');
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 border border-[#DEC1B8] text-[11px] text-[#7D2614] hover:bg-[#F8ECE8] cursor-pointer"
                title="Remove attached document"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          {pendingPublicId === value.id && (
            <div className="border border-[#D9C8AA] bg-[#F5EFE2] p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4A3E31]">
              <span>
                Allow anyone with the link to <strong>view</strong> &ldquo;{value.name}&rdquo; on Google Drive? Only this single file will be shared.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={makingPublic}
                  onClick={() => void handleConfirmMakePublic()}
                  className="px-2.5 py-1 bg-[#14343C] text-[#F5F1E9] hover:bg-[#23525E] disabled:opacity-60 cursor-pointer"
                >
                  {makingPublic ? 'Updating...' : 'Confirm public view'}
                </button>
                <button
                  type="button"
                  disabled={makingPublic}
                  onClick={() => setPendingPublicId(null)}
                  className="px-2.5 py-1 border border-[#B8B3AA] text-[#5E584F] hover:border-[#232323] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {previewOpen && (
            <div className="border border-[#D8D1C6] bg-white overflow-hidden">
              {previewLoading ? (
                <div className="h-[260px] flex items-center justify-center gap-2 text-xs text-[#5E584F]">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading preview...
                </div>
              ) : (
                <iframe
                  title={`Preview of ${value.name}`}
                  src={previewBlobUrl || getDocumentDrivePreviewUrl(value)}
                  className="w-full h-[320px] border-0"
                  referrerPolicy="no-referrer"
                  allow="autoplay"
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Connect / Upload / Folder Browser */}
      {!hasToken ? (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="inline-flex items-center gap-2.5 px-4 py-2 bg-white border border-[#DADCE0] text-[#3C4043] text-xs font-medium shadow-xs hover:bg-[#F8F9FA] disabled:opacity-60 cursor-pointer"
          >
            {connecting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
            )}
            <span>{connecting ? 'Connecting...' : 'Sign in with Google to browse & upload'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf,.doc,.docx,.txt,.rtf,.odt,.xls,.xlsx,.ppt,.pptx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadToDrive(file);
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14343C] text-[#F5F1E9] text-xs hover:bg-[#23525E] disabled:opacity-60 cursor-pointer max-w-full"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Upload className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate">{uploading ? 'Uploading to Drive...' : uploadTargetLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !showBrowser;
                setShowBrowser(next);
                if (next && folders.length === 0 && files.length === 0) void loadFolder({ reset: true });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#CFC7B9] bg-[#FAF7F2] text-xs text-[#232323] hover:border-[#232323] cursor-pointer"
            >
              {showBrowser ? 'Hide Drive browser' : 'Browse Drive folders'}
            </button>
            {showBrowser && (
              <button
                type="button"
                disabled={loadingList}
                onClick={() => void loadFolder({ reset: true })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#CFC7B9] bg-[#FAF7F2] text-xs text-[#5E584F] hover:border-[#232323] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${loadingList ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            )}
          </div>

          {showBrowser && (
            <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-3 space-y-3">
              {/* Root scope switch + Search + Type filter */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSwitchScope('my_drive')}
                    className={`px-2.5 py-1 text-[11px] border cursor-pointer ${
                      scope === 'my_drive'
                        ? 'bg-[#14343C] text-[#F5F1E9] border-[#14343C]'
                        : 'border-[#D8D1C6] bg-[#F5F1E9] text-[#5E584F] hover:border-[#232323]'
                    }`}
                  >
                    My Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchScope('shared')}
                    className={`px-2.5 py-1 text-[11px] border cursor-pointer ${
                      scope === 'shared'
                        ? 'bg-[#14343C] text-[#F5F1E9] border-[#14343C]'
                        : 'border-[#D8D1C6] bg-[#F5F1E9] text-[#5E584F] hover:border-[#232323]'
                    }`}
                  >
                    Shared with me
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  {FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFilter(opt.id);
                        void loadFolder({ reset: true, filterOverride: opt.id });
                      }}
                      className={`px-2 py-1 text-[11px] border cursor-pointer ${
                        filter === opt.id
                          ? 'bg-[#232323] text-[#F5F1E9] border-[#232323]'
                          : 'border-[#D8D1C6] text-[#5E584F] hover:border-[#232323]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="w-3.5 h-3.5 text-[#8B7460] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleRunSearch();
                      }
                    }}
                    placeholder="Search folders or file names across Drive..."
                    className="w-full bg-[#F5F1E9] border border-[#D8D1C6] pl-8 pr-2.5 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleRunSearch}
                  className="px-3 py-1.5 border border-[#CFC7B9] bg-[#F5F1E9] text-xs hover:border-[#232323] cursor-pointer"
                >
                  Search
                </button>
                {activeSearch && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="px-2.5 py-1.5 border border-[#CFC7B9] bg-white text-[11px] text-[#5E584F] hover:border-[#232323] cursor-pointer"
                  >
                    Clear search
                  </button>
                )}
              </div>

              {/* Breadcrumb path bar */}
              <div className="flex items-center gap-1.5 flex-wrap border-y border-[#E4DDD1] py-1.5 text-[11px]">
                {activeSearch ? (
                  <span className="text-[#5E584F]">
                    Search results across Drive for <strong className="text-[#232323]">&ldquo;{activeSearch}&rdquo;</strong>
                  </span>
                ) : (
                  <>
                    {breadcrumbs.length > 1 && (
                      <button
                        type="button"
                        onClick={handleGoUp}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 border border-[#CFC7B9] bg-white text-[#232323] hover:border-[#232323] cursor-pointer mr-1"
                        title="Go up one folder"
                      >
                        <ArrowLeft className="w-3 h-3" /> Back
                      </button>
                    )}
                    {breadcrumbs.map((crumb, idx) => {
                      const isLast = idx === breadcrumbs.length - 1;
                      return (
                        <span key={`${crumb.id}-${idx}`} className="inline-flex items-center gap-1">
                          {idx > 0 && <ChevronRight className="w-3 h-3 text-[#8B7460]" />}
                          <button
                            type="button"
                            onClick={() => handleBreadcrumbClick(idx)}
                            className={`inline-flex items-center gap-1 cursor-pointer ${
                              isLast
                                ? 'font-semibold text-[#14343C]'
                                : 'text-[#5E584F] hover:text-[#232323] hover:underline'
                            }`}
                          >
                            {isLast && idx > 0 && <FolderOpen className="w-3 h-3 text-[#3E7F8A]" />}
                            <span>{crumb.name}</span>
                          </button>
                        </span>
                      );
                    })}
                  </>
                )}
              </div>

              {loadingList ? (
                <div className="space-y-2 py-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-9 bg-[#EFEAE0] animate-pulse" />
                  ))}
                </div>
              ) : folders.length === 0 && files.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#5E584F]">
                  {activeSearch
                    ? `No folders or matching files found for "${activeSearch}".`
                    : `No subfolders or matching files inside "${currentFolder.name}".`}
                </div>
              ) : (
                <div className="max-h-[340px] overflow-y-auto space-y-3 pr-0.5">
                  {/* Folders Section */}
                  {folders.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6E5B4A] px-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Folder className="w-3 h-3 text-[#8B7460]" /> Folders ({folders.length})
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {folders.map((folder) => (
                          <button
                            key={folder.id}
                            type="button"
                            onClick={() => handleOpenFolder(folder)}
                            className="px-2.5 py-2 border border-[#D8D1C6] bg-white hover:bg-[#EEF4F3] hover:border-[#3E7F8A]/50 flex items-center justify-between gap-2 text-left text-xs cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Folder className="w-4 h-4 text-[#8B7460] shrink-0" />
                              <div className="min-w-0">
                                <div className="font-medium text-[#232323] truncate" title={folder.name}>
                                  {folder.name}
                                </div>
                                {folder.parentName && (
                                  <div className="text-[10px] text-[#6E5B4A] truncate">
                                    in {folder.parentName}
                                  </div>
                                )}
                              </div>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-[#8B7460] shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Files Section */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6E5B4A] px-0.5">
                      <span className="inline-flex items-center gap-1">
                        <FileText className="w-3 h-3 text-[#3E7F8A]" /> Files ({files.length}
                        {nextPageToken ? '+' : ''})
                      </span>
                    </div>
                    {files.length === 0 ? (
                      <div className="border border-dashed border-[#D8D1C6] bg-white px-3 py-3 text-center text-[11px] text-[#6E5B4A]">
                        No matching documents in this folder. Open a subfolder above or switch the file filter to &ldquo;All files&rdquo;.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#E4DDD1] border border-[#E4DDD1] bg-white">
                        {files.map((item) => {
                          const isSelected = value?.id === item.id;
                          const badge = getDocumentTypeBadge(item.mimeType, item.name);
                          const sizeLabel = formatDocumentFileSize(item.sizeBytes);
                          const dateLabel = item.modifiedTime
                            ? new Date(item.modifiedTime).toLocaleDateString()
                            : '';
                          return (
                            <div
                              key={item.id}
                              className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                                isSelected ? 'bg-[#EEF4F3]' : 'hover:bg-[#FAF7F2]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="px-1.5 py-0.5 text-[10px] font-semibold border border-[#3E7F8A]/35 bg-[#EEF4F3] text-[#26535C] shrink-0">
                                  {badge}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-medium text-[#232323] truncate" title={item.name}>
                                    {item.name}
                                  </div>
                                  <div className="text-[10px] text-[#6E5B4A] flex items-center gap-1.5 flex-wrap">
                                    {item.parentName && (
                                      <span className="text-[#26535C] font-medium">
                                        {item.parentName}
                                      </span>
                                    )}
                                    {sizeLabel && <span>{item.parentName ? `· ${sizeLabel}` : sizeLabel}</span>}
                                    {dateLabel && <span>· {dateLabel}</span>}
                                    <span>· {item.isPublicAnyone ? 'Public link' : 'Private'}</span>
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleChooseFile(item)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border shrink-0 cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#3E7F8A] border-[#3E7F8A] text-white'
                                    : 'border-[#CFC7B9] bg-[#F5F1E9] text-[#232323] hover:border-[#232323]'
                                }`}
                              >
                                {isSelected ? (
                                  <>
                                    <Check className="w-3 h-3" /> Selected
                                  </>
                                ) : (
                                  'Choose'
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {nextPageToken && !loadingList && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void loadFolder({ reset: false, tokenOverride: nextPageToken })}
                    className="px-3 py-1 border border-[#CFC7B9] text-[11px] text-[#5E584F] hover:border-[#232323] disabled:opacity-60 cursor-pointer"
                  >
                    {loadingMore ? 'Loading more...' : 'Load more files'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Optional manual Drive link paste fallback */}
      <div className="pt-1 border-t border-[#E4DDD1] space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[200px]">
            <LinkIcon className="w-3 h-3 text-[#8B7460] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="url"
              value={manualUrl}
              onChange={(e) => {
                setManualUrl(e.target.value);
                if (manualError) setManualError('');
              }}
              placeholder="Or paste an existing Google Drive PDF / document link..."
              className="w-full bg-[#FAF7F2] border border-[#D8D1C6] pl-7 pr-2.5 py-1.5 text-[11px]"
            />
          </div>
          <button
            type="button"
            onClick={handleApplyManualLink}
            className="px-3 py-1.5 border border-[#CFC7B9] bg-[#FAF7F2] text-[11px] text-[#232323] hover:border-[#232323] cursor-pointer"
          >
            Attach link
          </button>
        </div>
        {manualError && <p className="text-[11px] text-[#7D2614]">{manualError}</p>}
      </div>

      {statusMsg && <p className="text-[11px] text-[#26422C]">{statusMsg}</p>}
      {errorMsg && <p className="text-[11px] text-[#7D2614]">{errorMsg}</p>}
    </div>
  );
}
