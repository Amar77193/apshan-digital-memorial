import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  Paperclip,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  CONTRIBUTION_CONTENT_TYPES,
  CONTRIBUTION_STATUS_META,
  getContentTypeLabel,
  getRelationshipLabel,
  getSubmissionFiles,
} from '../../lib/driveContributions';
import {
  connectWorkspaceAccount,
  fetchDriveFileBlobPreview,
  getWorkspaceAccessToken,
  getWorkspaceAccountEmail,
  WorkspaceAuthExpiredError,
} from '../../lib/googleWorkspace';
import { sanitizeExternalUrl } from '../../lib/firebase';
import { formatTimestamp } from '../../lib/memorialService';
import {
  approveAndPublishSubmission,
  deleteContentSubmission,
  fetchAdminContentSubmissions,
  fetchContributionAdminSettings,
  syncGoogleFormResponses,
  unpublishSubmission,
  updateContentSubmissionReview,
} from '../../lib/musicService';
import type {
  ContentSubmission,
  ContributionAdminSettings,
  ContributionContentType,
  ContributionDisplayPreference,
  ContributionPublicationMethod,
  ContributionStatus,
} from '../../types/memorial';

interface ContributionReviewTabProps {
  onArchiveUpdated: () => Promise<void>;
  onFlash: (msg: string) => void;
  onOpenSettings?: () => void;
}

const STATUS_FILTERS: { id: 'all' | ContributionStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending_review', label: 'Pending Review' },
  { id: 'awaiting_access', label: 'Awaiting Access' },
  { id: 'needs_info', label: 'Needs More Info' },
  { id: 'approved', label: 'Approved (Private)' },
  { id: 'published', label: 'Published' },
  { id: 'unpublished', label: 'Unpublished' },
  { id: 'rejected', label: 'Rejected' },
];

function getPublicationMethodLabel(method?: ContributionPublicationMethod): string {
  if (method === 'website_storage') return 'Website Storage';
  if (method === 'google_drive') return 'Google Drive (Viewer)';
  if (method === 'link_only') return 'External Link';
  return '';
}

function GoogleGIcon() {
  return (
    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function ContributionReviewTab({
  onArchiveUpdated,
  onFlash,
  onOpenSettings,
}: ContributionReviewTabProps) {
  const [submissions, setSubmissions] = useState<ContentSubmission[]>([]);
  const [adminSettings, setAdminSettings] = useState<ContributionAdminSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [filter, setFilter] = useState<'all' | ContributionStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // In-memory Workspace OAuth status
  const [workspaceEmail, setWorkspaceEmail] = useState<string>(
    () => (getWorkspaceAccessToken() ? getWorkspaceAccountEmail() || 'Connected' : ''),
  );

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState<'publish' | 'delete' | null>(null);
  const [bulkMethod, setBulkMethod] = useState<ContributionPublicationMethod>('google_drive');

  // Selected submission review editor
  const [selected, setSelected] = useState<ContentSubmission | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editType, setEditType] = useState<ContributionContentType>('photograph');
  const [editDate, setEditDate] = useState('');
  const [editDisplayPref, setEditDisplayPref] = useState<ContributionDisplayPreference>('show_name');
  const [editNotes, setEditNotes] = useState('');
  const [working, setWorking] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Explicit single-item publish confirmation modal
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishMethod, setPublishMethod] = useState<ContributionPublicationMethod>('google_drive');
  const [publishConfirmed, setPublishConfirmed] = useState(false);

  // Unpublish confirmation option (revoke Option B Drive viewer permission)
  const [revokeDriveOnUnpublish, setRevokeDriveOnUnpublish] = useState(true);

  // Private file preview state (Blob URLs revoked cleanly)
  const [previewFileId, setPreviewFileId] = useState('');
  const [previewName, setPreviewName] = useState('');
  const [previewMime, setPreviewMime] = useState('');
  const [previewBlobUrl, setPreviewBlobUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const activeBlobUrlRef = useRef('');

  const revokeActiveBlob = useCallback(() => {
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = '';
    }
    setPreviewBlobUrl('');
    setPreviewMime('');
    setPreviewFileId('');
    setPreviewName('');
    setPreviewError('');
  }, []);

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = '';
      }
    };
  }, []);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [list, cfg] = await Promise.all([
        fetchAdminContentSubmissions(300),
        fetchContributionAdminSettings(),
      ]);
      list.sort((a, b) => {
        const at = (a.submittedAt as { seconds?: number })?.seconds || 0;
        const bt = (b.submittedAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
      setSubmissions(list);
      setAdminSettings(cfg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load contribution review queue.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleConnectGoogle = async () => {
    setConnecting(true);
    setErrorMsg('');
    try {
      const { email } = await connectWorkspaceAccount();
      setWorkspaceEmail(email || 'Connected');
      onFlash('Connected to Google Drive & Sheets for this session.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Google sign-in was canceled or failed.',
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleSyncResponses = async () => {
    if (!adminSettings?.spreadsheetId) {
      setErrorMsg(
        'Configure your Google Form response spreadsheet in Contribution Settings first.',
      );
      return;
    }
    setSyncing(true);
    setErrorMsg('');
    try {
      const res = await syncGoogleFormResponses(adminSettings);
      await loadQueue();
      onFlash(
        `Synced ${res.imported} new submission${res.imported === 1 ? '' : 's'} from "${res.tabName}". (${res.skippedExisting} already synced.)`,
      );
    } catch (err) {
      if (err instanceof WorkspaceAuthExpiredError) {
        setWorkspaceEmail('');
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sync Google Form responses.');
    } finally {
      setSyncing(false);
    }
  };

  const openReview = (sub: ContentSubmission) => {
    revokeActiveBlob();
    setSelected(sub);
    setEditTitle(sub.title);
    setEditDesc(sub.description);
    setEditType(sub.contentType);
    setEditDate(sub.approximateDate || '');
    setEditDisplayPref(sub.displayPreference);
    setEditNotes(sub.adminNotes || '');
    setPublishMethod(
      sub.sourceType === 'drive_link'
        ? 'link_only'
        : sub.publicationMethod || 'google_drive',
    );
    setPublishConfirmed(false);
    setPublishModalOpen(false);
    setRevokeDriveOnUnpublish(sub.publicationMethod === 'google_drive');
    setErrorMsg('');
  };

  const closeReview = () => {
    revokeActiveBlob();
    setPublishModalOpen(false);
    setSelected(null);
  };

  const handlePreviewFile = async (fileId: string, fileName: string) => {
    if (!fileId) return;
    if (!getWorkspaceAccessToken()) {
      setPreviewError(
        'Connect your Google account using the button above to preview private Drive files inside Admin.',
      );
      return;
    }
    revokeActiveBlob();
    setPreviewFileId(fileId);
    setPreviewName(fileName);
    setPreviewLoading(true);
    setPreviewError('');
    try {
      const res = await fetchDriveFileBlobPreview(fileId);
      activeBlobUrlRef.current = res.blobUrl;
      setPreviewBlobUrl(res.blobUrl);
      setPreviewMime(res.mimeType);
    } catch (err) {
      if (err instanceof WorkspaceAuthExpiredError) {
        setWorkspaceEmail('');
      }
      setPreviewError(
        err instanceof Error ? err.message : 'Could not load preview for this file.',
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((sub) => {
      if (filter !== 'all' && sub.status !== filter) return false;
      if (!q) return true;
      return [
        sub.title,
        sub.submissionId,
        sub.googleFormResponseId || '',
        sub.contributorName,
        sub.description,
        sub.driveUrl,
        ...(sub.driveFileNames || []),
        getContentTypeLabel(sub.contentType),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [submissions, filter, searchQuery]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: submissions.length };
    for (const s of submissions) {
      map[s.status] = (map[s.status] || 0) + 1;
    }
    return map;
  }, [submissions]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (selectedIds.size === filtered.length && filtered.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((s) => s.id)));
    }
  };

  const selectedItems = useMemo(
    () => submissions.filter((s) => selectedIds.has(s.id)),
    [submissions, selectedIds],
  );

  const handleStatusUpdate = async (nextStatus: ContributionStatus) => {
    if (!selected) return;
    setWorking(true);
    setErrorMsg('');
    try {
      await updateContentSubmissionReview(selected, {
        title: editTitle,
        description: editDesc,
        contentType: editType,
        approximateDate: editDate,
        displayPreference: editDisplayPref,
        adminNotes: editNotes,
        status: nextStatus,
      });
      await loadQueue();
      onFlash(`Submission marked as ${CONTRIBUTION_STATUS_META[nextStatus].label}.`);
      setSelected((prev) =>
        prev ? { ...prev, status: nextStatus, adminNotes: editNotes } : null,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update submission.');
    } finally {
      setWorking(false);
    }
  };

  const handleConfirmPublish = async () => {
    if (!selected) return;
    if (!publishConfirmed) {
      setErrorMsg('Please confirm the publication check before publishing.');
      return;
    }
    setWorking(true);
    setErrorMsg('');
    try {
      const pub = await approveAndPublishSubmission(selected, {
        title: editTitle,
        description: editDesc,
        contentType: editType,
        approximateDate: editDate,
        displayPreference: editDisplayPref,
        adminNotes: editNotes,
        accessVerified: true,
        publicationMethod: publishMethod,
      });
      await loadQueue();
      await onArchiveUpdated();
      onFlash(
        `Published to ${pub.collectionName} via ${getPublicationMethodLabel(pub.method) || pub.method}.`,
      );
      closeReview();
    } catch (err) {
      if (err instanceof WorkspaceAuthExpiredError) {
        setWorkspaceEmail('');
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to publish this submission.');
      // Refresh so if the item stayed 'approved' (private) the UI reflects it honestly
      await loadQueue();
      setPublishModalOpen(false);
    } finally {
      setWorking(false);
    }
  };

  const handleUnpublish = async (sub: ContentSubmission, revokeAccess = false) => {
    setWorking(true);
    setErrorMsg('');
    try {
      await unpublishSubmission(sub, 'unpublished', revokeAccess);
      await loadQueue();
      await onArchiveUpdated();
      onFlash(
        revokeAccess && sub.publicationMethod === 'google_drive'
          ? 'Unpublished from public archive and attempted to revoke Drive viewer access.'
          : 'Unpublished and retained privately.',
      );
      if (selected?.id === sub.id) closeReview();
    } catch (err) {
      if (err instanceof WorkspaceAuthExpiredError) {
        setWorkspaceEmail('');
      }
      setErrorMsg(err instanceof Error ? err.message : 'Could not unpublish item.');
    } finally {
      setWorking(false);
    }
  };

  const handleDelete = async (sub: ContentSubmission) => {
    setWorking(true);
    setErrorMsg('');
    try {
      await deleteContentSubmission(sub);
      setConfirmDeleteId(null);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(sub.id);
        return next;
      });
      if (selected?.id === sub.id) closeReview();
      await loadQueue();
      await onArchiveUpdated();
      onFlash('Submission deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete submission.');
    } finally {
      setWorking(false);
    }
  };

  // Safe bulk actions
  const handleBulkStatus = async (nextStatus: 'approved' | 'rejected') => {
    if (selectedItems.length === 0) return;
    setWorking(true);
    setErrorMsg('');
    try {
      for (const item of selectedItems) {
        await updateContentSubmissionReview(item, { status: nextStatus });
      }
      setSelectedIds(new Set());
      await loadQueue();
      onFlash(
        `Updated ${selectedItems.length} submission${selectedItems.length === 1 ? '' : 's'} to ${CONTRIBUTION_STATUS_META[nextStatus].label}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk update failed.');
    } finally {
      setWorking(false);
    }
  };

  const handleBulkPublishConfirmed = async () => {
    if (selectedItems.length === 0) return;
    setWorking(true);
    setErrorMsg('');
    let published = 0;
    let failed = 0;
    for (const item of selectedItems) {
      try {
        await approveAndPublishSubmission(item, {
          title: item.title,
          description: item.description,
          contentType: item.contentType,
          approximateDate: item.approximateDate || '',
          displayPreference: item.displayPreference,
          adminNotes: item.adminNotes || '',
          accessVerified: true,
          publicationMethod: bulkMethod,
        });
        published += 1;
      } catch {
        failed += 1;
      }
    }
    setBulkConfirm(null);
    setSelectedIds(new Set());
    await loadQueue();
    await onArchiveUpdated();
    setWorking(false);
    onFlash(
      failed > 0
        ? `Published ${published} item(s). ${failed} item(s) could not be published and remain private.`
        : `Published ${published} submission(s) to the public archive.`,
    );
  };

  const handleBulkDeleteConfirmed = async () => {
    if (selectedItems.length === 0) return;
    setWorking(true);
    setErrorMsg('');
    try {
      for (const item of selectedItems) {
        await deleteContentSubmission(item);
      }
      setBulkConfirm(null);
      setSelectedIds(new Set());
      await loadQueue();
      await onArchiveUpdated();
      onFlash(`Deleted ${selectedItems.length} submission(s).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk delete failed.');
    } finally {
      setWorking(false);
    }
  };

  const selectedFiles = selected ? getSubmissionFiles(selected) : [];
  const allConsentTrue = Boolean(
    selected?.consent?.permission &&
      selected?.consent?.review &&
      selected?.consent?.publicDisplay &&
      selected?.consent?.privacyPolicy,
  );
  const isPublishedState = (status: ContributionStatus) => status === 'published';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D8D1C6] pb-4">
        <div>
          <h2 className="font-serif text-3xl text-[#232323]">CONTRIBUTION REVIEW</h2>
          <p className="text-xs text-[#5E584F] mt-1">
            Private review queue. Every submission stays private until you explicitly approve and publish it.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D8D1C6] bg-[#FAF7F2] text-xs hover:border-[#232323] cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Contribution Settings</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => loadQueue()}
            className="px-3.5 py-2 border border-[#D8D1C6] bg-[#FAF7F2] text-xs hover:border-[#232323] cursor-pointer"
          >
            Refresh queue
          </button>
        </div>
      </div>

      {/* Sync Strip */}
      <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5 min-w-0">
          <div className="font-medium text-[#232323]">
            Google Form &amp; Private Drive Sync
          </div>
          <p className="text-[11px] text-[#5E584F]">
            {adminSettings?.spreadsheetId
              ? adminSettings.lastSyncSummary || 'Response spreadsheet configured. Connect Google and sync incoming submissions.'
              : 'No Google Form response spreadsheet configured yet. Open Contribution Settings to set up direct uploads.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {workspaceEmail ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#8FB099] bg-[#E8F1EB] text-[11px] text-[#1F4E34]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="truncate max-w-[180px]">{workspaceEmail}</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={connecting}
              onClick={handleConnectGoogle}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#D8D1C6] text-xs text-[#232323] hover:border-[#232323] cursor-pointer disabled:opacity-50"
            >
              <GoogleGIcon />
              <span>{connecting ? 'Connecting...' : 'Connect Google'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={syncing || !adminSettings?.spreadsheetId}
            onClick={handleSyncResponses}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#445648] text-[#F5F1E9] text-xs hover:bg-[#334237] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync Form Responses'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="border border-[#A44835] bg-[#F7E8E4] px-4 py-3 text-xs text-[#7D2614]">
          {errorMsg}
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-3.5 h-3.5 text-[#6E5B4A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, reference ID, contributor, or file name..."
              className="w-full bg-[#FAF7F2] border border-[#D8D1C6] pl-9 pr-3 py-2 text-xs text-[#232323]"
            />
          </div>
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAllFiltered}
              className="px-3 py-2 border border-[#D8D1C6] bg-[#FAF7F2] text-xs text-[#4A4640] hover:border-[#232323] cursor-pointer"
            >
              {selectedIds.size === filtered.length ? 'Clear selection' : `Select visible (${filtered.length})`}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                filter === f.id
                  ? 'bg-[#232323] text-[#F5F1E9] border-[#232323]'
                  : 'bg-[#FAF7F2] text-[#4A4640] border-[#D8D1C6] hover:border-[#232323]'
              }`}
            >
              {f.label} ({counts[f.id] || 0})
            </button>
          ))}
        </div>
      </div>

      {/* Safe Bulk Action Bar */}
      {selectedItems.length > 0 && (
        <div className="bg-[#EFE9DE] border border-[#B8B3AA] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-medium text-[#232323]">
            {selectedItems.length} submission{selectedItems.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={working}
              onClick={() => handleBulkStatus('approved')}
              className="px-3 py-1.5 border border-[#8FB099] bg-[#E8F1EB] text-[#1F4E34] cursor-pointer disabled:opacity-50"
            >
              Approve (Keep Private)
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => {
                setBulkMethod('google_drive');
                setBulkConfirm('publish');
              }}
              className="px-3 py-1.5 bg-[#445648] text-[#F5F1E9] cursor-pointer disabled:opacity-50"
            >
              Publish Selected…
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => handleBulkStatus('rejected')}
              className="px-3 py-1.5 border border-[#D8D1C6] bg-[#FAF7F2] text-[#7D2614] cursor-pointer disabled:opacity-50"
            >
              Reject
            </button>
            <button
              type="button"
              disabled={working}
              onClick={() => setBulkConfirm('delete')}
              className="px-3 py-1.5 border border-[#D49788] bg-[#F7E8E4] text-[#7D2614] cursor-pointer disabled:opacity-50"
            >
              Delete…
            </button>
          </div>
        </div>
      )}

      {/* Queue List */}
      {loading ? (
        <p className="text-xs text-[#5E584F] py-8">Loading contribution queue...</p>
      ) : filtered.length === 0 ? (
        <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-8 text-center text-xs text-[#6B645A]">
          No submissions match this filter.
        </div>
      ) : (
        <div className="bg-[#FAF7F2] border border-[#D8D1C6] divide-y divide-[#E4DDD1]">
          {filtered.map((sub) => {
            const meta = CONTRIBUTION_STATUS_META[sub.status] || CONTRIBUTION_STATUS_META.pending_review;
            const files = getSubmissionFiles(sub);
            const methodLabel = getPublicationMethodLabel(sub.publicationMethod);
            const checked = selectedIds.has(sub.id);
            return (
              <div
                key={sub.id}
                className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  checked ? 'bg-[#F2ECE0]' : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelect(sub.id)}
                    aria-label={`Select ${sub.title}`}
                    className="mt-1.5 shrink-0 cursor-pointer"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#6E5B4A]">
                      <span className="font-mono tabular-nums">{sub.submissionId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sub.sourceType === 'google_form' ? 'Google Form' : 'Drive Link'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getContentTypeLabel(sub.contentType)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="w-3 h-3" />
                        {files.length} file{files.length === 1 ? '' : 's'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-medium ${meta.toneClass}`}>{meta.label}</span>
                      {methodLabel && isPublishedState(sub.status) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#445648]">{methodLabel}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestamp(sub.submittedAt)}</span>
                    </div>
                    <h3 className="font-serif text-lg text-[#232323] break-words">{sub.title}</h3>
                    <p className="text-xs text-[#5E584F]">
                      {sub.displayPreference === 'anonymous'
                        ? 'Anonymous contributor'
                        : sub.contributorName || 'Unnamed contributor'}{' '}
                      ({getRelationshipLabel(sub.relationship)})
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-6 lg:pl-0">
                  <button
                    type="button"
                    onClick={() => openReview(sub)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#232323] text-[#F5F1E9] text-xs hover:bg-[#445648] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Review</span>
                  </button>
                  {isPublishedState(sub.status) && (
                    <button
                      type="button"
                      disabled={working}
                      onClick={() =>
                        handleUnpublish(sub, sub.publicationMethod === 'google_drive')
                      }
                      className="px-3 py-2 border border-[#D8D1C6] bg-[#F5F1E9] text-xs text-[#6E5B4A] hover:border-[#232323] cursor-pointer"
                    >
                      Unpublish
                    </button>
                  )}
                  {confirmDeleteId === sub.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => handleDelete(sub)}
                        className="px-2.5 py-2 bg-[#7D2614] text-[#F5F1E9] text-xs cursor-pointer"
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-2 border border-[#D8D1C6] text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(sub.id)}
                      aria-label={`Delete ${sub.title}`}
                      className="p-2 border border-[#D8D1C6] text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bulk Action Confirmation Modal */}
      {bulkConfirm && (
        <div
          className="fixed inset-0 z-50 bg-[#181816]/70 flex items-center justify-center p-4"
          onClick={() => setBulkConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#F5F1E9] border border-[#D8D1C6] p-6 space-y-4 text-xs"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[#8C5B21] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-serif text-2xl text-[#232323]">
                  {bulkConfirm === 'delete'
                    ? `Delete ${selectedItems.length} submission(s)?`
                    : `Publish ${selectedItems.length} submission(s)?`}
                </h3>
                <p className="text-[#5E584F] mt-1">
                  {bulkConfirm === 'delete'
                    ? 'This permanently removes the selected review records (and any published archive copies linked to them). Original Google Drive files are not deleted.'
                    : 'Choose how these approved items should be made publicly viewable in the Memory Archive.'}
                </p>
              </div>
            </div>

            <div className="bg-[#FAF7F2] border border-[#D8D1C6] max-h-40 overflow-y-auto divide-y divide-[#E4DDD1] px-3 py-1">
              {selectedItems.map((it) => (
                <div key={it.id} className="py-1.5 text-[11px] text-[#232323] truncate">
                  {it.submissionId} · {it.title}
                </div>
              ))}
            </div>

            {bulkConfirm === 'publish' && (
              <div className="space-y-2">
                <label className="flex items-start gap-2 bg-[#FAF7F2] border border-[#D8D1C6] p-2.5 cursor-pointer">
                  <input
                    type="radio"
                    name="bulkMethod"
                    checked={bulkMethod === 'website_storage'}
                    onChange={() => setBulkMethod('website_storage')}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Option A — Website Storage:</strong> Copy files into Firebase Storage and keep original Drive files private.
                  </span>
                </label>
                <label className="flex items-start gap-2 bg-[#FAF7F2] border border-[#D8D1C6] p-2.5 cursor-pointer">
                  <input
                    type="radio"
                    name="bulkMethod"
                    checked={bulkMethod === 'google_drive'}
                    onChange={() => setBulkMethod('google_drive')}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Option B — Google Drive (Single Files Only):</strong> Grant viewer access only to each approved file, never the folder.
                  </span>
                </label>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#D8D1C6]">
              <button
                type="button"
                onClick={() => setBulkConfirm(null)}
                className="px-4 py-2 border border-[#D8D1C6] bg-[#FAF7F2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={working}
                onClick={
                  bulkConfirm === 'delete'
                    ? handleBulkDeleteConfirmed
                    : handleBulkPublishConfirmed
                }
                className={`px-4 py-2 text-[#F5F1E9] cursor-pointer disabled:opacity-50 ${
                  bulkConfirm === 'delete' ? 'bg-[#7D2614]' : 'bg-[#445648]'
                }`}
              >
                {working
                  ? 'Working...'
                  : bulkConfirm === 'delete'
                    ? 'Confirm Bulk Delete'
                    : 'Confirm Bulk Publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Review Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-[#181816]/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
          onClick={closeReview}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-[#F5F1E9] border border-[#D8D1C6] max-h-[92dvh] overflow-y-auto p-5 sm:p-7 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#D8D1C6] pb-4">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-[#6E5B4A]">
                  {selected.submissionId} ·{' '}
                  {(CONTRIBUTION_STATUS_META[selected.status] || CONTRIBUTION_STATUS_META.pending_review).label}
                  {selected.googleFormResponseId ? ` · Form Ref` : ''}
                </p>
                <h3 className="font-serif text-2xl text-[#232323] mt-0.5 break-words">
                  Review Submission
                </h3>
              </div>
              <button
                type="button"
                onClick={closeReview}
                aria-label="Close review modal"
                className="p-1.5 hover:bg-[#E9E1D5] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Attached Files + Private Preview */}
            <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[#232323]">
                  Attached Files ({selectedFiles.length})
                </span>
                {!workspaceEmail && (
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={handleConnectGoogle}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#D8D1C6] text-[11px] hover:border-[#232323] cursor-pointer"
                  >
                    <GoogleGIcon />
                    <span>Connect Google to preview</span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#E4DDD1] border border-[#E4DDD1] bg-[#F5F1E9]">
                {selectedFiles.map((f, idx) => (
                  <div
                    key={`${f.id || idx}-${f.url}`}
                    className="p-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#232323] truncate max-w-sm">
                        {f.name || `Attachment ${idx + 1}`}
                      </p>
                      {f.id && (
                        <p className="font-mono text-[10px] text-[#6E5B4A] truncate">
                          ID: {f.id}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {f.id && (
                        <button
                          type="button"
                          onClick={() => handlePreviewFile(f.id, f.name)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D8D1C6] bg-[#FAF7F2] text-[11px] text-[#232323] hover:border-[#232323] cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Preview</span>
                        </button>
                      )}
                      {sanitizeExternalUrl(f.url) && (
                        <a
                          href={sanitizeExternalUrl(f.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D8D1C6] bg-[#FAF7F2] text-[11px] text-[#445648] hover:border-[#232323]"
                        >
                          <span>Open in Drive</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Active Private Preview Pane */}
              {previewLoading && (
                <p className="text-[11px] text-[#5E584F] py-2">Loading private preview from Google Drive...</p>
              )}
              {previewError && (
                <div className="border border-[#D9B684] bg-[#FAF0E1] px-3 py-2 text-[11px] text-[#734A19]">
                  {previewError}
                </div>
              )}
              {previewBlobUrl && (
                <div className="border border-[#D8D1C6] bg-white p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#5E584F]">
                    <span className="truncate font-medium">Previewing: {previewName}</span>
                    <button
                      type="button"
                      onClick={revokeActiveBlob}
                      className="underline cursor-pointer"
                    >
                      Close preview
                    </button>
                  </div>
                  {previewMime.startsWith('image/') ? (
                    <img
                      src={previewBlobUrl}
                      alt={previewName}
                      className="max-h-80 mx-auto object-contain"
                    />
                  ) : previewMime.startsWith('audio/') ? (
                    <audio controls src={previewBlobUrl} className="w-full" />
                  ) : previewMime.startsWith('video/') ? (
                    <video controls src={previewBlobUrl} className="w-full max-h-80 bg-black" />
                  ) : previewMime === 'application/pdf' ? (
                    <iframe
                      title={previewName}
                      src={previewBlobUrl}
                      className="w-full h-80 border border-[#D8D1C6]"
                    />
                  ) : (
                    <p className="text-[11px] text-[#5E584F]">
                      Preview is not available inline for {previewMime}. Use &ldquo;Open in Drive&rdquo; to inspect this file.
                    </p>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-[#E4DDD1] grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#5E584F]">
                <div>
                  Contributor: {selected.contributorName || 'Not provided'} ({getRelationshipLabel(selected.relationship)})
                </div>
                <div>Private contact email: {selected.contactEmail || 'Not provided'}</div>
                <div>Submitted: {formatTimestamp(selected.submittedAt)}</div>
                <div>
                  Consent confirmed: {allConsentTrue ? 'Yes' : 'Verify manually in response sheet'}
                </div>
              </div>
            </div>

            {/* Editable Metadata */}
            <div className="space-y-3 text-xs">
              <label className="block space-y-1 text-[#5E584F]">
                <span className="font-medium text-[#232323]">Archive Title</span>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={180}
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1 text-[#5E584F]">
                  <span className="font-medium text-[#232323]">Category</span>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as ContributionContentType)}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                  >
                    {CONTRIBUTION_CONTENT_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-[#5E584F]">
                  <span className="font-medium text-[#232323]">Approximate Date</span>
                  <input
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    maxLength={80}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                  />
                </label>
                <label className="block space-y-1 text-[#5E584F]">
                  <span className="font-medium text-[#232323]">Name Display</span>
                  <select
                    value={editDisplayPref}
                    onChange={(e) =>
                      setEditDisplayPref(e.target.value as ContributionDisplayPreference)
                    }
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                  >
                    <option value="show_name">Show contributor name</option>
                    <option value="anonymous">Display anonymously</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1 text-[#5E584F]">
                <span className="font-medium text-[#232323]">Description</span>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  maxLength={2500}
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                />
              </label>

              <label className="block space-y-1 text-[#5E584F]">
                <span className="font-medium text-[#232323]">
                  Private Administrator Notes (never public)
                </span>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  maxLength={2000}
                  placeholder="Record access checks, follow-up notes, or editing remarks..."
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                />
              </label>
            </div>

            {isPublishedState(selected.status) && selected.publicationMethod === 'google_drive' && (
              <label className="flex items-start gap-2 bg-[#FAF7F2] border border-[#D8D1C6] p-3 text-xs text-[#4A4640] cursor-pointer">
                <input
                  type="checkbox"
                  checked={revokeDriveOnUnpublish}
                  onChange={(e) => setRevokeDriveOnUnpublish(e.target.checked)}
                  className="mt-0.5 shrink-0"
                />
                <span>
                  When unpublishing, also remove &ldquo;Anyone with the link&rdquo; viewer access from the published Google Drive file(s).
                </span>
              </label>
            )}

            {errorMsg && (
              <div className="border border-[#A44835] bg-[#F7E8E4] px-3.5 py-2.5 text-xs text-[#7D2614]">
                {errorMsg}
              </div>
            )}

            {/* Explicit Controlled Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#D8D1C6]">
              <button
                type="button"
                disabled={working}
                onClick={() => handleStatusUpdate('approved')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#8FB099] bg-[#E8F1EB] text-[#1F4E34] text-xs font-medium hover:bg-[#DAE9DF] disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve (Keep Private)</span>
              </button>
              <button
                type="button"
                disabled={working}
                onClick={() => {
                  setPublishConfirmed(false);
                  setPublishModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#445648] text-[#F5F1E9] text-xs font-medium hover:bg-[#334237] disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isPublishedState(selected.status) ? 'Update Publication…' : 'Publish to Archive…'}</span>
              </button>
              <button
                type="button"
                disabled={working}
                onClick={() => handleStatusUpdate('awaiting_access')}
                className="px-3 py-2.5 border border-[#D8D1C6] bg-[#FAF7F2] text-xs text-[#8C5B21] hover:border-[#8C5B21] cursor-pointer"
              >
                Awaiting Access
              </button>
              <button
                type="button"
                disabled={working}
                onClick={() => handleStatusUpdate('needs_info')}
                className="px-3 py-2.5 border border-[#D8D1C6] bg-[#FAF7F2] text-xs text-[#6E5B4A] hover:border-[#232323] cursor-pointer"
              >
                Needs More Info
              </button>
              <button
                type="button"
                disabled={working}
                onClick={() => handleStatusUpdate('rejected')}
                className="px-3 py-2.5 border border-[#D8D1C6] bg-[#FAF7F2] text-xs text-[#7D2614] hover:bg-[#F5E4DF] cursor-pointer"
              >
                Reject
              </button>
              {isPublishedState(selected.status) && (
                <button
                  type="button"
                  disabled={working}
                  onClick={() => handleUnpublish(selected, revokeDriveOnUnpublish)}
                  className="px-3 py-2.5 border border-[#D8D1C6] bg-[#FAF7F2] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
                >
                  Unpublish
                </button>
              )}
            </div>

            {/* Inline Controlled Publish Confirmation Panel */}
            {publishModalOpen && (
              <div className="border-2 border-[#445648] bg-[#FAF7F2] p-4 space-y-3 text-xs">
                <h4 className="font-serif text-xl text-[#232323]">
                  Confirm Publication Method
                </h4>
                <p className="text-[#5E584F]">
                  Choose how &ldquo;{editTitle}&rdquo; ({selectedFiles.length} file{selectedFiles.length === 1 ? '' : 's'}) should be published to the public Memory Archive:
                </p>

                <div className="space-y-2">
                  <label className="flex items-start gap-2.5 bg-[#F5F1E9] border border-[#D8D1C6] p-3 cursor-pointer">
                    <input
                      type="radio"
                      name="pubMethod"
                      checked={publishMethod === 'website_storage'}
                      onChange={() => setPublishMethod('website_storage')}
                      className="mt-0.5 shrink-0"
                    />
                    <span>
                      <strong>Option A — Publish to Website Storage</strong>
                      <span className="block text-[11px] text-[#5E584F] mt-0.5">
                        Copies the approved file into Firebase Storage so the public archive serves it directly. Keeps your original Google Drive file private. (Requires Firebase Storage / Blaze plan.)
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 bg-[#F5F1E9] border border-[#D8D1C6] p-3 cursor-pointer">
                    <input
                      type="radio"
                      name="pubMethod"
                      checked={publishMethod === 'google_drive'}
                      onChange={() => setPublishMethod('google_drive')}
                      className="mt-0.5 shrink-0"
                    />
                    <span>
                      <strong>Option B — Publish Through Google Drive</strong>
                      <span className="block text-[11px] text-[#5E584F] mt-0.5">
                        Grants &ldquo;Anyone with the link → Viewer&rdquo; permission to <strong>only the {selectedFiles.length} approved file{selectedFiles.length === 1 ? '' : 's'}</strong> above. Your incoming upload folder remains strictly private.
                      </span>
                    </span>
                  </label>

                  {selected.sourceType !== 'google_form' && (
                    <label className="flex items-start gap-2.5 bg-[#F5F1E9] border border-[#D8D1C6] p-3 cursor-pointer">
                      <input
                        type="radio"
                        name="pubMethod"
                        checked={publishMethod === 'link_only'}
                        onChange={() => setPublishMethod('link_only')}
                        className="mt-0.5 shrink-0"
                      />
                      <span>
                        <strong>Legacy Link Only (Do not alter permissions)</strong>
                        <span className="block text-[11px] text-[#5E584F] mt-0.5">
                          Publishes the submitted Google Drive link directly assuming you already checked its public viewer permission.
                        </span>
                      </span>
                    </label>
                  )}
                </div>

                <label className="flex items-start gap-2.5 pt-1 text-[#232323] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publishConfirmed}
                    onChange={(e) => setPublishConfirmed(e.target.checked)}
                    className="mt-0.5 shrink-0"
                  />
                  <span>
                    I reviewed the attached file(s), verified contributor consent, and explicitly authorize publishing using the method selected above.
                  </span>
                </label>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4DDD1]">
                  <button
                    type="button"
                    onClick={() => setPublishModalOpen(false)}
                    className="px-3.5 py-2 border border-[#D8D1C6] bg-[#F5F1E9] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={working || !publishConfirmed}
                    onClick={handleConfirmPublish}
                    className="px-4 py-2 bg-[#445648] text-[#F5F1E9] font-medium hover:bg-[#334237] disabled:opacity-50 cursor-pointer"
                  >
                    {working ? 'Publishing...' : 'Confirm & Publish Now'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
