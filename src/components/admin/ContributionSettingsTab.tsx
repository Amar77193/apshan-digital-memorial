import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FolderLock,
  RefreshCw,
  Save,
  Sheet,
  Unplug,
} from 'lucide-react';
import {
  CONNECTION_STATUS_META,
  CONTRIBUTION_CONTENT_TYPES,
  DEFAULT_UPLOAD_INSTRUCTIONS,
  deriveGoogleFormEmbedUrl,
  extractGoogleDriveFolderId,
  extractGoogleSpreadsheetId,
  validateGoogleFormUrl,
} from '../../lib/driveContributions';
import {
  clearWorkspaceAccessToken,
  connectWorkspaceAccount,
  fetchSpreadsheetInfo,
  getWorkspaceAccessToken,
  getWorkspaceAccountEmail,
  testWorkspaceConnection,
  WorkspaceAuthExpiredError,
} from '../../lib/googleWorkspace';
import { sanitizeExternalUrl } from '../../lib/firebase';
import { formatTimestamp } from '../../lib/memorialService';
import {
  DEFAULT_CONTRIBUTION_ADMIN_SETTINGS,
  DEFAULT_CONTRIBUTION_CONFIG,
  fetchContributionAdminSettings,
  fetchContributionConfig,
  saveContributionAdminSettings,
  saveContributionConfig,
  syncGoogleFormResponses,
} from '../../lib/musicService';
import type {
  ContributionAdminSettings,
  ContributionConfig,
  ContributionConnectionStatus,
  ContributionContentType,
} from '../../types/memorial';

interface ContributionSettingsTabProps {
  onArchiveUpdated: () => Promise<void>;
  onFlash: (msg: string) => void;
  onOpenReviewQueue?: () => void;
}

const REQUIRED_FORM_QUESTIONS = [
  'File Upload (required — allow multiple files, configure accepted file types, max files, and max file size)',
  'Item title',
  'Content category (Photograph, Video, Audio Recording, Voice Message, Conversation, Document, Personal Record, Other)',
  'Description',
  'Approximate date',
  'Contributor name (optional)',
  'Relationship to Apshan (optional)',
  'Contact email (optional)',
  'Public name display preference (Show name / Anonymous)',
  'Required permission and publication consent checkbox',
];

function GoogleGIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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

export function ContributionSettingsTab({
  onArchiveUpdated,
  onFlash,
  onOpenReviewQueue,
}: ContributionSettingsTabProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [testResult, setTestResult] = useState<{
    spreadsheetTitle: string;
    sheetNames: string[];
    folderName: string;
    folderIsPublic: boolean;
  } | null>(null);

  // Public Google Form config
  const [publicCfg, setPublicCfg] = useState<ContributionConfig>({
    ...DEFAULT_CONTRIBUTION_CONFIG,
  });

  // Private admin-only sync config
  const [adminCfg, setAdminCfg] = useState<ContributionAdminSettings>({
    ...DEFAULT_CONTRIBUTION_ADMIN_SETTINGS,
  });

  // Dynamic Google Sheets tabs (loaded from Google Sheets API when connected)
  const [availableTabs, setAvailableTabs] = useState<string[]>([]);
  const [loadingTabs, setLoadingTabs] = useState(false);

  // In-memory Google Workspace OAuth status
  const [workspaceEmail, setWorkspaceEmail] = useState<string>(
    () => (getWorkspaceAccessToken() ? getWorkspaceAccountEmail() || 'Connected account' : ''),
  );
  const [needsReconnect, setNeedsReconnect] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [pub, priv] = await Promise.all([
        fetchContributionConfig(),
        fetchContributionAdminSettings(),
      ]);
      setPublicCfg({
        ...DEFAULT_CONTRIBUTION_CONFIG,
        ...pub,
        acceptedCategories:
          pub.acceptedCategories && pub.acceptedCategories.length > 0
            ? pub.acceptedCategories
            : DEFAULT_CONTRIBUTION_CONFIG.acceptedCategories,
      });
      setAdminCfg({ ...DEFAULT_CONTRIBUTION_ADMIN_SETTINGS, ...priv });
      if (priv.sheetTabName) {
        setAvailableTabs((prev) =>
          prev.includes(priv.sheetTabName) ? prev : [priv.sheetTabName, ...prev],
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load contribution settings.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const refreshSheetTabs = useCallback(async (rawSheetUrlOrId: string) => {
    const parsed = extractGoogleSpreadsheetId(rawSheetUrlOrId);
    if (!parsed.valid || !parsed.id || !getWorkspaceAccessToken()) return;
    setLoadingTabs(true);
    try {
      const info = await fetchSpreadsheetInfo(parsed.id);
      setAvailableTabs(info.sheetNames);
      setAdminCfg((prev) => ({
        ...prev,
        sheetTabName:
          prev.sheetTabName && info.sheetNames.includes(prev.sheetTabName)
            ? prev.sheetTabName
            : info.sheetNames[0] || '',
      }));
    } catch (err) {
      if (err instanceof WorkspaceAuthExpiredError) {
        setWorkspaceEmail('');
        setNeedsReconnect(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Could not fetch sheet tabs.');
    } finally {
      setLoadingTabs(false);
    }
  }, []);

  const handleConnectGoogle = async () => {
    setConnecting(true);
    setErrorMsg('');
    setNeedsReconnect(false);
    try {
      const { email } = await connectWorkspaceAccount();
      setWorkspaceEmail(email || 'Google account connected');
      onFlash('Connected to Google Drive & Sheets for this browser session.');
      if (adminCfg.spreadsheetUrl) {
        void refreshSheetTabs(adminCfg.spreadsheetUrl);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Google Drive & Sheets authorization was canceled or failed.',
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectGoogle = () => {
    clearWorkspaceAccessToken();
    setWorkspaceEmail('');
    setNeedsReconnect(false);
    setTestResult(null);
    onFlash('Disconnected Google Drive & Sheets session token from memory.');
  };

  const toggleCategory = (catId: ContributionContentType) => {
    setPublicCfg((prev) => {
      const current = prev.acceptedCategories || [];
      const exists = current.includes(catId);
      const next = exists ? current.filter((c) => c !== catId) : [...current, catId];
      return { ...prev, acceptedCategories: next };
    });
  };

  const handleAutoFillEmbed = () => {
    const derived = deriveGoogleFormEmbedUrl(publicCfg.googleFormUrl || '');
    if (!derived) {
      setErrorMsg(
        'Paste a full https://docs.google.com/forms/.../viewform responder URL to auto-generate an embed URL. Short forms.gle links open in a new tab.',
      );
      return;
    }
    setErrorMsg('');
    setPublicCfg((prev) => ({ ...prev, googleFormEmbedUrl: derived }));
    onFlash('Embedded Google Form URL derived. Click Save Contribution Settings to apply.');
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      const formCheck = validateGoogleFormUrl(publicCfg.googleFormUrl || '');
      if (!formCheck.valid) {
        throw new Error(formCheck.error || 'Invalid Google Form responder URL.');
      }
      const embedCheck = validateGoogleFormUrl(publicCfg.googleFormEmbedUrl || '');
      if (!embedCheck.valid) {
        throw new Error(embedCheck.error || 'Invalid embedded Google Form URL.');
      }
      const sheetParsed = extractGoogleSpreadsheetId(adminCfg.spreadsheetUrl);
      if (!sheetParsed.valid) {
        throw new Error(sheetParsed.error || 'Invalid Google Sheets URL.');
      }
      const folderParsed = extractGoogleDriveFolderId(adminCfg.driveFolderUrl);
      if (!folderParsed.valid) {
        throw new Error(folderParsed.error || 'Invalid Google Drive folder URL.');
      }

      const inferredStatus: ContributionConnectionStatus =
        !formCheck.normalizedUrl && !sheetParsed.id && !folderParsed.id
          ? 'not_configured'
          : sheetParsed.id
            ? adminCfg.connectionStatus === 'connected'
              ? 'connected'
              : 'configuration_required'
            : 'configuration_required';

      await saveContributionConfig({
        ...publicCfg,
        googleFormUrl: formCheck.normalizedUrl,
        googleFormEmbedUrl: embedCheck.normalizedUrl,
      });
      const updatedAdmin = await saveContributionAdminSettings({
        spreadsheetUrl: sheetParsed.normalizedUrl,
        driveFolderUrl: folderParsed.normalizedUrl,
        sheetTabName: adminCfg.sheetTabName,
        connectionStatus: inferredStatus,
        lastErrorMessage: '',
      });
      setAdminCfg(updatedAdmin);
      await onArchiveUpdated();
      onFlash('Contribution settings saved.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save contribution settings.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setErrorMsg('');
    setTestResult(null);
    try {
      const sheetParsed = extractGoogleSpreadsheetId(adminCfg.spreadsheetUrl);
      if (!sheetParsed.valid || !sheetParsed.id) {
        throw new Error('Enter a valid Google Form response spreadsheet URL first.');
      }
      const folderParsed = extractGoogleDriveFolderId(adminCfg.driveFolderUrl);
      if (!folderParsed.valid) {
        throw new Error(folderParsed.error || 'Invalid Google Drive folder URL.');
      }

      const res = await testWorkspaceConnection({
        spreadsheetId: sheetParsed.id,
        driveFolderId: folderParsed.id,
      });

      setTestResult(res);
      setAvailableTabs(res.sheetNames);
      const chosenTab =
        adminCfg.sheetTabName && res.sheetNames.includes(adminCfg.sheetTabName)
          ? adminCfg.sheetTabName
          : res.sheetNames[0] || '';

      const updated = await saveContributionAdminSettings({
        spreadsheetUrl: sheetParsed.normalizedUrl,
        driveFolderUrl: folderParsed.normalizedUrl,
        sheetTabName: chosenTab,
        connectionStatus: 'connected',
        lastErrorMessage: res.folderIsPublic
          ? 'Warning: Your Drive upload folder is currently shared publicly. Set it to Restricted immediately.'
          : '',
      });
      setAdminCfg(updated);
      onFlash(
        `Connected to "${res.spreadsheetTitle}"${res.folderName ? ` and folder "${res.folderName}"` : ''}.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection test failed.';
      if (err instanceof WorkspaceAuthExpiredError) {
        setWorkspaceEmail('');
        setNeedsReconnect(true);
      }
      setErrorMsg(msg);
      await saveContributionAdminSettings({
        spreadsheetUrl: adminCfg.spreadsheetUrl,
        driveFolderUrl: adminCfg.driveFolderUrl,
        sheetTabName: adminCfg.sheetTabName,
        connectionStatus: 'connection_error',
        lastErrorMessage: msg,
      })
        .then(setAdminCfg)
        .catch(() => {});
    } finally {
      setTesting(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setErrorMsg('');
    try {
      const sheetParsed = extractGoogleSpreadsheetId(adminCfg.spreadsheetUrl);
      if (!sheetParsed.valid || !sheetParsed.id) {
        throw new Error('Configure and save your Google Form response spreadsheet URL first.');
      }
      const latestSettings: ContributionAdminSettings = {
        ...adminCfg,
        spreadsheetId: sheetParsed.id,
        spreadsheetUrl: sheetParsed.normalizedUrl,
      };
      const result = await syncGoogleFormResponses(latestSettings);
      const reloaded = await fetchContributionAdminSettings();
      setAdminCfg(reloaded);
      onFlash(
        `Synced ${result.imported} new submission${result.imported === 1 ? '' : 's'} from "${result.tabName}". (${result.skippedExisting} already in queue.)`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not synchronize Form responses.';
      if (err instanceof WorkspaceAuthExpiredError) {
        setWorkspaceEmail('');
        setNeedsReconnect(true);
      }
      setErrorMsg(msg);
      await saveContributionAdminSettings({
        spreadsheetUrl: adminCfg.spreadsheetUrl,
        driveFolderUrl: adminCfg.driveFolderUrl,
        sheetTabName: adminCfg.sheetTabName,
        connectionStatus: 'connection_error',
        lastErrorMessage: msg,
      })
        .then(setAdminCfg)
        .catch(() => {});
    } finally {
      setSyncing(false);
    }
  };

  const statusMeta = CONNECTION_STATUS_META[adminCfg.connectionStatus];
  const formConfigured = Boolean((publicCfg.googleFormUrl || '').trim());

  if (loading) {
    return <p className="text-xs text-[#5E584F] py-8">Loading contribution settings...</p>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header & Live Status */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D8D1C6] pb-4">
        <div>
          <h2 className="font-serif text-3xl text-[#232323]">CONTRIBUTION SETTINGS</h2>
          <p className="text-xs text-[#5E584F] mt-1 max-w-2xl">
            Configure your owner-controlled Google Form with native File Upload so visitors submit directly from their phone or computer into your private Google Drive.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-3 py-1.5 text-[11px] font-medium border ${statusMeta.toneClass}`}
          >
            Status: {statusMeta.label}
          </span>
          {onOpenReviewQueue && (
            <button
              type="button"
              onClick={onOpenReviewQueue}
              className="px-3.5 py-1.5 border border-[#D8D1C6] bg-[#FAF7F2] text-xs hover:border-[#232323] cursor-pointer"
            >
              Open Review Queue
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="border border-[#A44835] bg-[#F7E8E4] px-4 py-3 text-xs text-[#7D2614]">
          {errorMsg}
        </div>
      )}

      {/* Google Workspace Session Authorization Card */}
      <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h3 className="font-serif text-xl text-[#232323]">
              Google Drive &amp; Sheets Authorization
            </h3>
            <p className="text-xs text-[#5E584F] leading-relaxed">
              Sign in with the Google account that owns your Form, response spreadsheet, and private Drive upload folder. The access token stays only in browser memory and clears when you sign out.
            </p>
          </div>
          {workspaceEmail ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#8FB099] bg-[#E8F1EB] text-xs text-[#1F4E34]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[220px]">{workspaceEmail}</span>
              </span>
              <button
                type="button"
                onClick={handleDisconnectGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D8D1C6] bg-[#F5F1E9] text-xs text-[#5E584F] hover:border-[#232323] cursor-pointer"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={connecting}
              onClick={handleConnectGoogle}
              className="inline-flex items-center gap-2.5 px-4 py-2.5 bg-white border border-[#D8D1C6] text-xs font-medium text-[#232323] hover:bg-[#F5F1E9] hover:border-[#232323] disabled:opacity-50 cursor-pointer"
            >
              <GoogleGIcon />
              <span>{connecting ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>

        {needsReconnect && (
          <div className="border border-[#D9B684] bg-[#FAF0E1] px-3.5 py-2.5 text-xs text-[#734A19]">
            Your previous Google session expired. Click &ldquo;Sign in with Google&rdquo; above to reconnect before syncing or previewing private files.
          </div>
        )}

        {adminCfg.lastSyncSummary && (
          <p className="text-[11px] text-[#445648]">
            Last sync: {adminCfg.lastSyncSummary}
            {adminCfg.lastSyncAt ? ` (${formatTimestamp(adminCfg.lastSyncAt)})` : ''}
          </p>
        )}
        {adminCfg.lastErrorMessage && (
          <p className="text-[11px] text-[#7D2614]">
            Last error: {adminCfg.lastErrorMessage}
          </p>
        )}
      </div>

      {/* Public Google Form Settings (Safe for visitors) */}
      <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4DDD1] pb-3">
          <div>
            <h3 className="font-serif text-xl text-[#232323]">Public Google Form Configuration</h3>
            <p className="text-xs text-[#5E584F] mt-0.5">
              These visitor-facing settings appear on the Contribute to the Archive page. No private Drive folder or spreadsheet IDs are shared publicly.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#232323] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(publicCfg.isFormEnabled)}
              onChange={(e) =>
                setPublicCfg((prev) => ({ ...prev, isFormEnabled: e.target.checked }))
              }
            />
            <span>Enable direct upload form</span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 text-xs">
          <label className="block space-y-1 text-[#5E584F]">
            <span className="font-medium text-[#232323]">Google Form Responder URL</span>
            <input
              type="url"
              value={publicCfg.googleFormUrl || ''}
              onChange={(e) =>
                setPublicCfg((prev) => ({ ...prev, googleFormUrl: e.target.value }))
              }
              placeholder="https://docs.google.com/forms/d/e/.../viewform"
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
            />
            <span className="text-[11px] text-[#6B645A]">
              Paste the responder link from Google Forms → Send → Link. Leave blank until your form is ready.
            </span>
          </label>

          <div className="space-y-1 text-[#5E584F]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[#232323]">
                Embedded Google Form URL (Optional)
              </span>
              <button
                type="button"
                onClick={handleAutoFillEmbed}
                className="text-[11px] text-[#445648] underline hover:text-[#232323] cursor-pointer"
              >
                Auto-fill from responder URL
              </button>
            </div>
            <input
              type="url"
              value={publicCfg.googleFormEmbedUrl || ''}
              onChange={(e) =>
                setPublicCfg((prev) => ({ ...prev, googleFormEmbedUrl: e.target.value }))
              }
              placeholder="https://docs.google.com/forms/d/e/.../viewform?embedded=true"
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
            />
            <span className="text-[11px] text-[#6B645A]">
              If filled, visitors can open the form directly inside the site (with a new-tab fallback since Google File Upload forms sometimes require a full tab for sign-in).
            </span>
          </div>

          <label className="block space-y-1 text-[#5E584F]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[#232323]">Upload Instructions Shown to Visitors</span>
              <button
                type="button"
                onClick={() =>
                  setPublicCfg((prev) => ({
                    ...prev,
                    uploadInstructions: DEFAULT_UPLOAD_INSTRUCTIONS,
                  }))
                }
                className="text-[11px] text-[#445648] underline hover:text-[#232323] cursor-pointer"
              >
                Reset default wording
              </button>
            </div>
            <textarea
              rows={5}
              value={publicCfg.uploadInstructions || ''}
              onChange={(e) =>
                setPublicCfg((prev) => ({ ...prev, uploadInstructions: e.target.value }))
              }
              maxLength={2500}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
            />
          </label>

          <div className="space-y-2">
            <span className="font-medium text-[#232323] block">Accepted Content Categories</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CONTRIBUTION_CONTENT_TYPES.map((cat) => {
                const checked = (publicCfg.acceptedCategories || []).includes(cat.id);
                return (
                  <label
                    key={cat.id}
                    className={`flex items-center gap-2 px-3 py-2 border text-xs cursor-pointer ${
                      checked
                        ? 'bg-[#E8F1EB] border-[#8FB099] text-[#1F4E34]'
                        : 'bg-[#F5F1E9] border-[#D8D1C6] text-[#5E584F]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(cat.id)}
                    />
                    <span>{cat.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-[#5E584F]">
              <span className="font-medium text-[#232323]">
                Maximum Files (as configured in Google Forms)
              </span>
              <input
                type="number"
                min={0}
                max={50}
                value={publicCfg.maxFiles ?? 5}
                onChange={(e) =>
                  setPublicCfg((prev) => ({
                    ...prev,
                    maxFiles: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
              />
            </label>
            <label className="block space-y-1 text-[#5E584F]">
              <span className="font-medium text-[#232323]">
                Maximum File Size in MB (as configured in Google Forms)
              </span>
              <input
                type="number"
                min={0}
                max={10240}
                value={publicCfg.maxFileSizeMb ?? 100}
                onChange={(e) =>
                  setPublicCfg((prev) => ({
                    ...prev,
                    maxFileSizeMb: Math.max(0, Math.min(10240, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 text-[#5E584F]">
              <span className="font-medium text-[#232323]">
                Contact Information for Contribution Queries
              </span>
              <input
                value={publicCfg.contactInfo || ''}
                onChange={(e) =>
                  setPublicCfg((prev) => ({ ...prev, contactInfo: e.target.value }))
                }
                maxLength={400}
                placeholder="Optional email or message shown on the upload page"
                className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
              />
            </label>
            <label className="block space-y-1 text-[#5E584F]">
              <span className="font-medium text-[#232323]">
                Curator Google Drive Email (Optional Legacy Link Option)
              </span>
              <input
                type="email"
                value={publicCfg.curatorDriveEmail || ''}
                onChange={(e) =>
                  setPublicCfg((prev) => ({ ...prev, curatorDriveEmail: e.target.value }))
                }
                placeholder="Optional email for restricted Drive links"
                className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
              />
            </label>
          </div>
        </div>

        {formConfigured && sanitizeExternalUrl(publicCfg.googleFormUrl) && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={sanitizeExternalUrl(publicCfg.googleFormUrl)}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              className="inline-flex items-center gap-1.5 text-xs text-[#445648] underline hover:text-[#232323]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview live Google Form</span>
            </a>
          </div>
        )}
      </div>

      {/* Private Admin-Only Synchronization Settings */}
      <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-5 sm:p-6 space-y-5">
        <div className="border-b border-[#E4DDD1] pb-3">
          <h3 className="font-serif text-xl text-[#232323] flex items-center gap-2">
            <FolderLock className="w-4 h-4 text-[#445648]" />
            <span>Private Response Sheet &amp; Drive Upload Folder</span>
          </h3>
          <p className="text-xs text-[#5E584F] mt-0.5">
            Stored privately for administrators only. Never exposed to visitors, search results, or the Memory Companion.
          </p>
        </div>

        <div className="space-y-4 text-xs">
          <label className="block space-y-1 text-[#5E584F]">
            <span className="font-medium text-[#232323]">
              Google Form Response Spreadsheet URL or ID
            </span>
            <input
              value={adminCfg.spreadsheetUrl}
              onChange={(e) =>
                setAdminCfg((prev) => ({ ...prev, spreadsheetUrl: e.target.value }))
              }
              placeholder="https://docs.google.com/spreadsheets/d/.../edit"
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
            />
          </label>

          <div className="space-y-1 text-[#5E584F]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[#232323]">Response Sheet Tab</span>
              {workspaceEmail && adminCfg.spreadsheetUrl && (
                <button
                  type="button"
                  disabled={loadingTabs}
                  onClick={() => refreshSheetTabs(adminCfg.spreadsheetUrl)}
                  className="text-[11px] text-[#445648] underline hover:text-[#232323] cursor-pointer disabled:opacity-50"
                >
                  {loadingTabs ? 'Loading tabs...' : 'Fetch tabs from Google Sheets'}
                </button>
              )}
            </div>
            {availableTabs.length > 0 ? (
              <select
                value={adminCfg.sheetTabName}
                onChange={(e) =>
                  setAdminCfg((prev) => ({ ...prev, sheetTabName: e.target.value }))
                }
                className="w-full sm:w-80 bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
              >
                {availableTabs.map((tab) => (
                  <option key={tab} value={tab}>
                    {tab}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={adminCfg.sheetTabName}
                onChange={(e) =>
                  setAdminCfg((prev) => ({ ...prev, sheetTabName: e.target.value }))
                }
                placeholder="Auto-detected when connected (e.g. Form Responses 1)"
                className="w-full sm:w-80 bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
              />
            )}
          </div>

          <label className="block space-y-1 text-[#5E584F]">
            <span className="font-medium text-[#232323]">
              Private Google Drive Upload Destination Folder URL or ID
            </span>
            <input
              value={adminCfg.driveFolderUrl}
              onChange={(e) =>
                setAdminCfg((prev) => ({ ...prev, driveFolderUrl: e.target.value }))
              }
              placeholder="https://drive.google.com/drive/folders/..."
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
            />
            <span className="text-[11px] text-[#6B645A]">
              Keep this folder set to Restricted (owner only). Never grant visitors Editor or Viewer access to the folder.
            </span>
          </label>

          {/* Manual Review Fallback Links */}
          {(sanitizeExternalUrl(adminCfg.spreadsheetUrl) || sanitizeExternalUrl(adminCfg.driveFolderUrl)) && (
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
              {sanitizeExternalUrl(adminCfg.spreadsheetUrl) && (
                <a
                  href={sanitizeExternalUrl(adminCfg.spreadsheetUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className="inline-flex items-center gap-1.5 text-[#445648] underline hover:text-[#232323]"
                >
                  <Sheet className="w-3.5 h-3.5" />
                  <span>Open response spreadsheet manually</span>
                </a>
              )}
              {sanitizeExternalUrl(adminCfg.driveFolderUrl) && (
                <a
                  href={sanitizeExternalUrl(adminCfg.driveFolderUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className="inline-flex items-center gap-1.5 text-[#445648] underline hover:text-[#232323]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Drive upload folder manually</span>
                </a>
              )}
            </div>
          )}
        </div>

        {/* Folder Public Warning */}
        {testResult?.folderIsPublic && (
          <div className="flex items-start gap-2.5 border border-[#A44835] bg-[#F7E8E4] p-3.5 text-xs text-[#7D2614]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Privacy warning:</strong> Your upload folder &ldquo;{testResult.folderName}&rdquo; is currently shared with &ldquo;Anyone with the link.&rdquo; Open it in Google Drive and change folder access back to <strong>Restricted</strong> immediately so visitors cannot see each other&rsquo;s submissions.
            </div>
          </div>
        )}

        {testResult && !testResult.folderIsPublic && (
          <div className="border border-[#8FB099] bg-[#E8F1EB] p-3.5 text-xs text-[#1F4E34]">
            Verified spreadsheet <strong>{testResult.spreadsheetTitle}</strong> ({testResult.sheetNames.length} tab{testResult.sheetNames.length === 1 ? '' : 's'})
            {testResult.folderName ? (
              <>
                {' '}and private folder <strong>{testResult.folderName}</strong> (Restricted).
              </>
            ) : (
              '.'
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E4DDD1]">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAll}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs font-medium hover:bg-[#445648] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Contribution Settings'}</span>
          </button>
          <button
            type="button"
            disabled={testing || !adminCfg.spreadsheetUrl}
            onClick={handleTestConnection}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-[#D8D1C6] bg-[#F5F1E9] text-xs text-[#232323] hover:border-[#232323] disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{testing ? 'Testing...' : 'Test Connection'}</span>
          </button>
          <button
            type="button"
            disabled={syncing || !adminCfg.spreadsheetUrl}
            onClick={handleSyncNow}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#445648] text-[#F5F1E9] text-xs font-medium hover:bg-[#334237] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync Form Responses Now'}</span>
          </button>
        </div>
      </div>

      {/* Required Google Form Setup Guide */}
      <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-5 sm:p-6 space-y-4">
        <h3 className="font-serif text-xl text-[#232323]">
          Google Form Setup Checklist
        </h3>
        <p className="text-xs text-[#5E584F] leading-relaxed">
          Create a Google Form under your own Google account, link responses to a Google Sheet, and add the questions below so submissions synchronize cleanly into the private review queue:
        </p>
        <ol className="list-decimal list-inside space-y-1.5 text-xs text-[#4A4640]">
          {REQUIRED_FORM_QUESTIONS.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ol>
        <div className="border-t border-[#E4DDD1] pt-3 space-y-1.5 text-[11px] text-[#5E584F] leading-relaxed">
          <p>
            <strong>Privacy check:</strong> Google Forms automatically stores uploaded files inside a private folder in the form owner&rsquo;s Google Drive. Keep that folder Restricted — never grant visitors Editor access.
          </p>
          <p>
            <strong>Manual review fallback:</strong> Whenever Google Drive &amp; Sheets is not connected in this browser session, you can still review incoming responses directly using your linked spreadsheet and Drive upload folder links above.
          </p>
          <p>
            <strong>Optional automation:</strong> Automatic background webhook sync via Google Apps Script is not active unless you configure your own backend endpoint and Apps Script trigger. For now, use <em>Sync Form Responses Now</em> after connecting your Google account.
          </p>
        </div>
      </div>
    </div>
  );
}
