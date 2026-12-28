import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Link2,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  Trash2,
  Upload,
  Youtube,
} from 'lucide-react';
import firebaseConfig from '../../../firebase-applet-config.json';
import { WaveformEditor } from '../music/WaveformEditor';
import { stopAllYoutubePlayers, YoutubeMusicPlayer } from '../music/YoutubeMusicPlayer';
import {
  addExternalAudioAsset,
  deleteAudioAsset,
  deleteYoutubeMusicTrack,
  fetchAdminAudioAssets,
  fetchAdminYoutubeTracks,
  fetchPublicPageMusicSettings,
  replaceAudioAssetFile,
  savePageMusicSettings,
  saveYoutubeMusicTrack,
  updateAudioAssetMeta,
  uploadAudioAsset,
} from '../../lib/musicService';
import {
  AUDIO_ALLOWED_EXTENSIONS,
  createEmptyPageMusicSettings,
  formatAudioTime,
  formatFileSizeBytes,
  getMusicPageLabel,
  MUSIC_PAGES,
  parseAvailableTracksJson,
  parsePageAssignmentsJson,
  validateAudioFile,
  validateYoutubeUrl,
} from '../../lib/musicSystem';
import type {
  AudioAsset,
  MusicPageKey,
  PageMusicSettings,
  PagePlaybackMode,
  PageTrackOption,
  YoutubeMusicTrack,
} from '../../types/memorial';

interface MusicManagerTabProps {
  onArchiveUpdated: () => Promise<void>;
  onFlash: (msg: string) => void;
}

type SubTab = 'library' | 'pages' | 'youtube';

export function MusicManagerTab({ onArchiveUpdated, onFlash }: MusicManagerTabProps) {
  const [subTab, setSubTab] = useState<SubTab>('library');
  const [assets, setAssets] = useState<AudioAsset[]>([]);
  const [pageSettings, setPageSettings] = useState<PageMusicSettings[]>([]);
  const [youtubeTracks, setYoutubeTracks] = useState<YoutubeMusicTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Upload & external link state
  const [dragActive, setDragActive] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadRights, setUploadRights] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [extUrl, setExtUrl] = useState('');
  const [extTitle, setExtTitle] = useState('');
  const [extRights, setExtRights] = useState('');
  const [addingExt, setAddingExt] = useState(false);
  const [copiedStorageRules, setCopiedStorageRules] = useState(false);
  const extUrlInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<AudioAsset | null>(null);

  // Library preview + edit + waveform + delete confirmation
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const libAudioRef = useRef<HTMLAudioElement | null>(null);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [editAssetTitle, setEditAssetTitle] = useState('');
  const [editAssetRights, setEditAssetRights] = useState('');
  const [waveAsset, setWaveAsset] = useState<AudioAsset | null>(null);
  const [confirmDeleteAssetId, setConfirmDeleteAssetId] = useState<string | null>(null);
  const [savingWave, setSavingWave] = useState(false);

  // Page settings state
  const [selectedPageKey, setSelectedPageKey] = useState<MusicPageKey>('home');
  const [pageDraft, setPageDraft] = useState<PageMusicSettings>(() =>
    createEmptyPageMusicSettings('home'),
  );
  const [pageTrackOptions, setPageTrackOptions] = useState<PageTrackOption[]>([]);
  const [savingPage, setSavingPage] = useState(false);
  const [pageWaveMode, setPageWaveMode] = useState<'default' | number | null>(null);
  const pagePreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const pagePreviewRafRef = useRef<number | null>(null);
  const [pagePreviewPlaying, setPagePreviewPlaying] = useState(false);

  // YouTube state
  const [ytFormId, setYtFormId] = useState<string | null>(null);
  const [ytTitle, setYtTitle] = useState('');
  const [ytUrl, setYtUrl] = useState('');
  const [ytChannel, setYtChannel] = useState('');
  const [ytStart, setYtStart] = useState(0);
  const [ytEnd, setYtEnd] = useState(0);
  const [ytPages, setYtPages] = useState<MusicPageKey[]>([]);
  const [ytEnabled, setYtEnabled] = useState(true);
  const [savingYt, setSavingYt] = useState(false);
  const [previewYtId, setPreviewYtId] = useState<string | null>(null);
  const [confirmDeleteYtId, setConfirmDeleteYtId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [aud, pgs, yt] = await Promise.all([
        fetchAdminAudioAssets(),
        fetchPublicPageMusicSettings(),
        fetchAdminYoutubeTracks(),
      ]);
      aud.sort((a, b) => a.title.localeCompare(b.title));
      yt.sort((a, b) => a.title.localeCompare(b.title));
      setAssets(aud);
      setPageSettings(pgs);
      setYoutubeTracks(yt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load music library.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    return () => {
      stopAllYoutubePlayers();
      if (pagePreviewRafRef.current !== null) {
        window.cancelAnimationFrame(pagePreviewRafRef.current);
      }
      if (pagePreviewAudioRef.current) pagePreviewAudioRef.current.pause();
      if (libAudioRef.current) libAudioRef.current.pause();
    };
  }, [loadAll]);

  // Sync page draft when selected page changes
  useEffect(() => {
    const existing = pageSettings.find((s) => s.pageKey === selectedPageKey);
    const next = existing ? { ...existing } : createEmptyPageMusicSettings(selectedPageKey);
    setPageDraft(next);
    setPageTrackOptions(parseAvailableTracksJson(next.availableTracksJson));
    setPageWaveMode(null);
    stopPagePreview();
  }, [selectedPageKey, pageSettings]);

  const stopPagePreview = () => {
    if (pagePreviewRafRef.current !== null) {
      window.cancelAnimationFrame(pagePreviewRafRef.current);
      pagePreviewRafRef.current = null;
    }
    if (pagePreviewAudioRef.current) {
      pagePreviewAudioRef.current.pause();
    }
    setPagePreviewPlaying(false);
  };

  // Map asset ID → pages referencing it
  const assetAssignments = useMemo(() => {
    const map = new Map<string, MusicPageKey[]>();
    for (const s of pageSettings) {
      if (s.defaultTrackId) {
        const list = map.get(s.defaultTrackId) || [];
        if (!list.includes(s.pageKey)) list.push(s.pageKey);
        map.set(s.defaultTrackId, list);
      }
      for (const opt of parseAvailableTracksJson(s.availableTracksJson)) {
        const list = map.get(opt.assetId) || [];
        if (!list.includes(s.pageKey)) list.push(s.pageKey);
        map.set(opt.assetId, list);
      }
    }
    return map;
  }, [pageSettings]);

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    const check = validateAudioFile(file);
    if (!check.valid) {
      setError(check.error || 'Unsupported audio file.');
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    try {
      await uploadAudioAsset({
        file,
        title: uploadTitle.trim() || undefined,
        rightsInformation: uploadRights.trim() || undefined,
        onProgress: setUploadProgress,
      });
      setUploadTitle('');
      setUploadRights('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadAll();
      await onArchiveUpdated();
      onFlash(`Uploaded "${file.name}" to the audio library.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audio upload failed.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleReplaceFile = async (file: File | undefined) => {
    if (!file || !replaceTarget) return;
    setError('');
    setUploading(true);
    setUploadProgress(0);
    try {
      await replaceAudioAssetFile(replaceTarget, file, setUploadProgress);
      setReplaceTarget(null);
      if (replaceInputRef.current) replaceInputRef.current.value = '';
      await loadAll();
      await onArchiveUpdated();
      onFlash(`Replaced audio file for "${replaceTarget.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not replace audio file.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleToggleLibraryPreview = async (asset: AudioAsset) => {
    const el = libAudioRef.current;
    if (!el) return;
    if (previewAssetId === asset.id && !el.paused) {
      el.pause();
      setPreviewAssetId(null);
      return;
    }
    setError('');
    if (el.src !== asset.storageUrl) {
      el.src = asset.storageUrl;
    }
    el.currentTime = Math.max(0, asset.defaultStartTime || 0);
    try {
      await el.play();
      setPreviewAssetId(asset.id);
    } catch {
      setError('Unable to play preview in this browser.');
    }
  };

  const handleSaveAssetEdit = async (asset: AudioAsset) => {
    setError('');
    try {
      await updateAudioAssetMeta(asset, {
        title: editAssetTitle,
        rightsInformation: editAssetRights,
      });
      setEditingAssetId(null);
      await loadAll();
      await onArchiveUpdated();
      onFlash('Track details updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save track details.');
    }
  };

  const handleSaveAssetTrim = async (
    asset: AudioAsset,
    startTime: number,
    endTime: number,
    detectedDuration: number,
  ) => {
    setSavingWave(true);
    setError('');
    try {
      await updateAudioAssetMeta(asset, {
        defaultStartTime: startTime,
        defaultEndTime: endTime,
        ...(detectedDuration > 0 && asset.duration <= 0 ? { duration: detectedDuration } : {}),
      });
      await loadAll();
      await onArchiveUpdated();
      setWaveAsset(null);
      onFlash(`Saved default segment (${formatAudioTime(startTime)} – ${formatAudioTime(endTime)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save trim range.');
    } finally {
      setSavingWave(false);
    }
  };

  const handleAddExternalAudio = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setAddingExt(true);
    try {
      const added = await addExternalAudioAsset({
        title: extTitle,
        audioUrl: extUrl,
        rightsInformation: extRights,
      });
      setExtUrl('');
      setExtTitle('');
      setExtRights('');
      await loadAll();
      await onArchiveUpdated();
      onFlash(`Added "${added.title}" to the audio library.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add hosted audio link.');
    } finally {
      setAddingExt(false);
    }
  };

  const handleSavePageSettings = async () => {
    setSavingPage(true);
    setError('');
    try {
      const payload: PageMusicSettings = {
        ...pageDraft,
        pageKey: selectedPageKey,
        availableTracksJson: JSON.stringify(pageTrackOptions),
      };
      await savePageMusicSettings(payload);
      await loadAll();
      await onArchiveUpdated();
      onFlash(`Saved music settings for ${getMusicPageLabel(selectedPageKey)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save page music settings.');
    } finally {
      setSavingPage(false);
    }
  };

  const handleTogglePagePreview = async () => {
    if (pagePreviewPlaying) {
      stopPagePreview();
      return;
    }
    const asset = assets.find((a) => a.id === pageDraft.defaultTrackId);
    const el = pagePreviewAudioRef.current;
    if (!asset || !el) {
      setError('Select a default uploaded audio track to preview.');
      return;
    }
    setError('');
    const start = pageDraft.startTime > 0 ? pageDraft.startTime : asset.defaultStartTime || 0;
    const end =
      pageDraft.endTime > 0 ? pageDraft.endTime : asset.defaultEndTime || asset.duration || 0;

    if (el.src !== asset.storageUrl) el.src = asset.storageUrl;
    el.currentTime = Math.max(0, start);

    const applyEnv = () => {
      const base = Math.max(0, Math.min(1, pageDraft.volume ?? 0.35));
      const pos = el.currentTime;
      const elapsed = Math.max(0, pos - start);
      let gain = 1;
      if (pageDraft.fadeInDuration > 0 && elapsed < pageDraft.fadeInDuration) {
        gain = Math.min(gain, elapsed / pageDraft.fadeInDuration);
      }
      if (end > start && pageDraft.fadeOutDuration > 0) {
        const rem = Math.max(0, end - pos);
        if (rem < pageDraft.fadeOutDuration) {
          gain = Math.min(gain, rem / pageDraft.fadeOutDuration);
        }
      }
      el.volume = Math.max(0, Math.min(1, base * gain));
    };

    try {
      applyEnv();
      await el.play();
      setPagePreviewPlaying(true);
      const tick = () => {
        if (el.paused) return;
        applyEnv();
        if (end > start && el.currentTime >= end - 0.04) {
          if (pageDraft.loopEnabled) {
            el.currentTime = start;
          } else {
            stopPagePreview();
            el.currentTime = start;
            return;
          }
        }
        pagePreviewRafRef.current = window.requestAnimationFrame(tick);
      };
      pagePreviewRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      setError('Unable to play preview in this browser.');
    }
  };

  const resetYtForm = () => {
    setYtFormId(null);
    setYtTitle('');
    setYtUrl('');
    setYtChannel('');
    setYtStart(0);
    setYtEnd(0);
    setYtPages([]);
    setYtEnabled(true);
  };

  const handleSaveYoutube = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = validateYoutubeUrl(ytUrl);
    if (!parsed.valid) {
      setError(parsed.error || 'Please paste a valid YouTube link.');
      return;
    }
    setSavingYt(true);
    try {
      await saveYoutubeMusicTrack({
        id: ytFormId || undefined,
        title: ytTitle,
        youtubeUrl: ytUrl,
        channelName: ytChannel,
        startTime: ytStart,
        endTime: ytEnd,
        pageAssignments: ytPages,
        enabled: ytEnabled,
      });
      resetYtForm();
      await loadAll();
      await onArchiveUpdated();
      onFlash('YouTube music track saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save YouTube track.');
    } finally {
      setSavingYt(false);
    }
  };

  const pageDefaultAsset = assets.find((a) => a.id === pageDraft.defaultTrackId) || null;
  const pageWaveTargetAsset =
    pageWaveMode === 'default'
      ? pageDefaultAsset
      : typeof pageWaveMode === 'number'
        ? assets.find((a) => a.id === pageTrackOptions[pageWaveMode]?.assetId) || null
        : null;

  const parsedYtPreview = useMemo(
    () => (ytUrl.trim() ? validateYoutubeUrl(ytUrl) : null),
    [ytUrl],
  );

  return (
    <div className="space-y-6">
      <audio
        ref={libAudioRef}
        preload="metadata"
        onEnded={() => setPreviewAssetId(null)}
        onPause={() => setPreviewAssetId(null)}
      />
      <audio ref={pagePreviewAudioRef} preload="metadata" onEnded={() => stopPagePreview()} />
      <input
        ref={replaceInputRef}
        type="file"
        accept={AUDIO_ALLOWED_EXTENSIONS.join(',')}
        className="hidden"
        onChange={(e) => void handleReplaceFile(e.target.files?.[0])}
      />

      {/* Header & sub-navigation */}
      <div className="border-b border-[#D8D1C6] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-3xl text-[#232323]">Music &amp; Sound</h2>
          <p className="text-xs text-[#5E584F] mt-1 max-w-2xl">
            Upload audio tracks, trim exact looping segments without altering original files, assign independent page soundtracks, and manage optional official YouTube embeds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D8D1C6] bg-[#FAF7F2] text-xs text-[#232323] hover:bg-[#EFE9DE] cursor-pointer self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-[#D8D1C6]">
        {(
          [
            { id: 'library', label: `Audio Library (${assets.length})` },
            { id: 'pages', label: 'Page Music Settings' },
            { id: 'youtube', label: `YouTube Music (${youtubeTracks.length})` },
          ] as { id: SubTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              stopPagePreview();
              stopAllYoutubePlayers();
              setSubTab(t.id);
            }}
            className={`px-4 py-2.5 text-xs border-b-2 transition-colors cursor-pointer ${
              subTab === t.id
                ? 'border-[#445648] text-[#232323] font-medium bg-[#FAF7F2]'
                : 'border-transparent text-[#5E584F] hover:text-[#232323]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="border border-[#A44835] bg-[#F7E8E4] px-4 py-3 text-xs text-[#7D2614] space-y-2.5">
          <p>{error.replace(/^STORAGE_[A-Z_]+:\s*/, '')}</p>
          {(error.startsWith('STORAGE_NOT_ENABLED:') || error.startsWith('STORAGE_UNAUTHORIZED:')) && (
            <div className="pt-2 border-t border-[#A44835]/25 space-y-2 text-[#4A4640]">
              <p>
                To enable direct device uploads for project{' '}
                <strong className="text-[#232323]">{firebaseConfig.projectId}</strong>, open{' '}
                <strong>Build → Storage → Get started</strong> (requires Firebase Blaze), then paste the recommended Storage rules and publish. Or use a direct hosted <code className="text-[11px]">https://</code> audio link below right now.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/storage`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#B8B3AA] bg-[#FAF7F2] text-[#232323] hover:bg-[#EFE9DE]"
                >
                  Open Firebase Storage
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    const rules = `rules_version = '2';\nservice firebase.storage {\n  match /b/{bucket}/o {\n    match /memorial/{folder}/{fileName} {\n      allow read: if true;\n      allow write: if request.auth != null\n        && request.auth.token.email_verified == true\n        && request.resource.size < 40 * 1024 * 1024\n        && (\n          request.resource.contentType.matches('image/.*')\n          || request.resource.contentType.matches('audio/.*')\n          || request.resource.contentType.matches('video/.*')\n        );\n    }\n  }\n}`;
                    try {
                      await navigator.clipboard.writeText(rules);
                      setCopiedStorageRules(true);
                      window.setTimeout(() => setCopiedStorageRules(false), 2500);
                    } catch {
                      setCopiedStorageRules(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#B8B3AA] bg-[#FAF7F2] text-[#232323] hover:bg-[#EFE9DE] cursor-pointer"
                >
                  {copiedStorageRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedStorageRules ? 'Copied Storage rules' : 'Copy Storage rules'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubTab('library');
                    window.setTimeout(() => extUrlInputRef.current?.focus(), 60);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#445648] text-[#FAF7F2] hover:bg-[#354639] cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Add Hosted Audio Link
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('youtube')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#B8B3AA] bg-[#FAF7F2] text-[#232323] hover:bg-[#EFE9DE] cursor-pointer"
                >
                  <Youtube className="w-3.5 h-3.5" />
                  Use YouTube Music
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-[#5E584F] py-6">Loading music configuration...</p>
      ) : (
        <>
          {/* 1. AUDIO LIBRARY */}
          {subTab === 'library' && (
            <div className="space-y-6">
              {/* Upload panel */}
              <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 space-y-4">
                <h3 className="font-serif text-xl text-[#232323]">Upload audio file</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Track title (optional)</span>
                    <input
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                      placeholder="e.g., Soft Acoustic Evening"
                      maxLength={160}
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    />
                  </label>
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Rights / attribution note (optional)</span>
                    <input
                      value={uploadRights}
                      onChange={(e) => setUploadRights(e.target.value)}
                      placeholder="e.g., Family recording / Licensed instrumental"
                      maxLength={400}
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    />
                  </label>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    void handleUploadFile(file);
                  }}
                  className={`border border-dashed px-5 py-7 text-center transition-colors ${
                    dragActive
                      ? 'border-[#445648] bg-[#E8EFE9]'
                      : 'border-[#B8B3AA] bg-[#F5F1E9]'
                  }`}
                >
                  <Upload className="w-5 h-5 mx-auto text-[#6E5B4A] mb-2" strokeWidth={1.6} />
                  <p className="text-xs text-[#232323]">
                    Drag and drop an audio file here, or choose from your device.
                  </p>
                  <p className="text-[11px] text-[#5E584F] mt-1">
                    Accepted: MP3, WAV, OGG, M4A · Max 25 MB · Stored securely in Firebase Storage.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={AUDIO_ALLOWED_EXTENSIONS.join(',')}
                    disabled={uploading}
                    onChange={(e) => void handleUploadFile(e.target.files?.[0])}
                    className="hidden"
                    id="admin-music-upload"
                  />
                  <label
                    htmlFor="admin-music-upload"
                    className={`mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-[#232323] text-[#F5F1E9] text-xs font-medium hover:bg-[#445648] cursor-pointer ${
                      uploading ? 'opacity-50 pointer-events-none' : ''
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? `Uploading ${uploadProgress}%` : 'Choose Audio File'}
                  </label>

                  {uploading && (
                    <div className="mt-4 max-w-sm mx-auto">
                      <div className="h-1.5 bg-[#D8D1C6] overflow-hidden">
                        <div
                          className="h-full bg-[#445648] transition-all duration-150"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#5E584F] mt-1 tabular-nums">
                        Uploading... {uploadProgress}%
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Hosted HTTPS audio link alternative (works on free Spark plan without Firebase Storage) */}
              <form
                onSubmit={(e) => void handleAddExternalAudio(e)}
                className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-serif text-xl text-[#232323] inline-flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[#445648]" />
                    Add hosted audio link
                  </h3>
                  <span className="text-[11px] text-[#6E5B4A]">
                    Works without Firebase Storage / Blaze plan
                  </span>
                </div>
                <p className="text-[11px] text-[#5E584F]">
                  Paste a direct public <code className="text-[10.5px]">https://</code> link to an MP3, WAV, OGG, or M4A file — or an <code className="text-[10.5px]">archive.org/details/...</code> page link (automatically converted to the direct audio stream). You can still trim, loop, fade, and assign it per page.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="block space-y-1 text-xs text-[#5E584F] md:col-span-2">
                    <span>Direct audio URL (https://)</span>
                    <input
                      ref={extUrlInputRef}
                      type="url"
                      required
                      value={extUrl}
                      onChange={(e) => setExtUrl(e.target.value)}
                      placeholder="https://example.com/audio/evening-theme.mp3"
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    />
                  </label>
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Track title</span>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={extTitle}
                      onChange={(e) => setExtTitle(e.target.value)}
                      placeholder="e.g., Soft Acoustic Evening"
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    />
                  </label>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <label className="block space-y-1 text-xs text-[#5E584F] flex-1 max-w-md">
                    <span>Rights / source note (optional)</span>
                    <input
                      type="text"
                      maxLength={400}
                      value={extRights}
                      onChange={(e) => setExtRights(e.target.value)}
                      placeholder="e.g., Licensed instrumental / Family recording"
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={addingExt}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#445648] text-[#FAF7F2] text-xs font-medium hover:bg-[#354639] disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addingExt ? 'Adding...' : 'Add Audio Link'}
                  </button>
                </div>
              </form>

              {/* Waveform editor drawer for selected asset */}
              {waveAsset && (
                <WaveformEditor
                  title={waveAsset.title}
                  audioUrl={waveAsset.storageUrl}
                  initialStart={waveAsset.defaultStartTime || 0}
                  initialEnd={waveAsset.defaultEndTime || waveAsset.duration || 0}
                  knownDuration={waveAsset.duration || 0}
                  saving={savingWave}
                  onSave={(s, e, dur) => void handleSaveAssetTrim(waveAsset, s, e, dur)}
                  onCancel={() => setWaveAsset(null)}
                />
              )}

              {/* Library list */}
              <div className="border border-[#D8D1C6] bg-[#FAF7F2] divide-y divide-[#E4DDD1]">
                {assets.length === 0 ? (
                  <p className="p-6 text-xs text-[#5E584F]">
                    No audio tracks uploaded yet. Upload an MP3, WAV, OGG, or M4A file above to build your library.
                  </p>
                ) : (
                  assets.map((asset) => {
                    const assignedPages = assetAssignments.get(asset.id) || [];
                    const isEditing = editingAssetId === asset.id;
                    const isPreviewing = previewAssetId === asset.id;
                    return (
                      <div key={asset.id} className="p-4 sm:p-5 space-y-3">
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Music2 className="w-4 h-4 text-[#445648] shrink-0" />
                              <span className="font-serif text-xl text-[#232323] truncate">
                                {asset.title}
                              </span>
                              <span className="text-[10.5px] uppercase tracking-[0.08em] px-1.5 py-0.5 border border-[#D8D1C6] bg-[#F5F1E9] text-[#5E584F]">
                                {asset.status === 'enabled' ? 'Enabled' : 'Disabled'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#5E584F] tabular-nums">
                              {asset.fileName} ·{' '}
                              {asset.storagePath
                                ? formatFileSizeBytes(asset.fileSize)
                                : 'External HTTPS link'}{' '}
                              · Total{' '}
                              {asset.duration > 0 ? formatAudioTime(asset.duration) : '--:--'} · Default
                              Segment {formatAudioTime(asset.defaultStartTime || 0)} –{' '}
                              {asset.defaultEndTime > 0
                                ? formatAudioTime(asset.defaultEndTime)
                                : asset.duration > 0
                                  ? formatAudioTime(asset.duration)
                                  : 'End'}
                            </div>
                            {asset.rightsInformation && (
                              <div className="text-[11px] text-[#6E5B4A]">
                                Rights: {asset.rightsInformation}
                              </div>
                            )}
                            <div className="text-[11px] text-[#5E584F]">
                              Assigned pages:{' '}
                              {assignedPages.length > 0
                                ? assignedPages.map((p) => getMusicPageLabel(p)).join(', ')
                                : 'None'}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleLibraryPreview(asset)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D8D1C6] bg-[#F5F1E9] text-xs hover:bg-[#E9E1D5] cursor-pointer"
                            >
                              {isPreviewing ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                              {isPreviewing ? 'Pause' : 'Play'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setWaveAsset(asset)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#445648] text-[#445648] text-xs hover:bg-[#E8EFE9] cursor-pointer"
                            >
                              <Scissors className="w-3.5 h-3.5" />
                              Trim
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAssetId(isEditing ? null : asset.id);
                                setEditAssetTitle(asset.title);
                                setEditAssetRights(asset.rightsInformation || '');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D8D1C6] text-xs hover:bg-[#EFE9DE] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReplaceTarget(asset);
                                replaceInputRef.current?.click();
                              }}
                              className="px-2.5 py-1.5 border border-[#D8D1C6] text-xs hover:bg-[#EFE9DE] cursor-pointer"
                            >
                              Replace File
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await updateAudioAssetMeta(asset, {
                                  status: asset.status === 'enabled' ? 'disabled' : 'enabled',
                                });
                                await loadAll();
                                await onArchiveUpdated();
                                onFlash(
                                  asset.status === 'enabled'
                                    ? `Disabled "${asset.title}".`
                                    : `Enabled "${asset.title}".`,
                                );
                              }}
                              className="px-2.5 py-1.5 border border-[#D8D1C6] text-xs hover:bg-[#EFE9DE] cursor-pointer"
                            >
                              {asset.status === 'enabled' ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAssetId(asset.id)}
                              className="p-1.5 text-[#7D2614] hover:bg-[#F7E8E4] cursor-pointer"
                              aria-label={`Delete ${asset.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="border-t border-[#E4DDD1] pt-3 grid grid-cols-1 md:grid-cols-2 gap-3 max-w-2xl">
                            <input
                              value={editAssetTitle}
                              onChange={(e) => setEditAssetTitle(e.target.value)}
                              placeholder="Track title"
                              className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-1.5 text-xs"
                            />
                            <input
                              value={editAssetRights}
                              onChange={(e) => setEditAssetRights(e.target.value)}
                              placeholder="Rights information"
                              className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-1.5 text-xs"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleSaveAssetEdit(asset)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#445648] text-[#FAF7F2] text-xs cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAssetId(null)}
                                className="px-3 py-1.5 text-xs text-[#5E584F] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {confirmDeleteAssetId === asset.id && (
                          <div className="border border-[#A44835] bg-[#F7E8E4] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-2 text-xs text-[#7D2614]">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              <div>
                                Delete <strong>{asset.title}</strong> permanently from the library and storage?
                                {assignedPages.length > 0 && (
                                  <span className="block mt-0.5">
                                    Warning: Currently assigned to {assignedPages.map((p) => getMusicPageLabel(p)).join(', ')}.
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAssetId(null)}
                                className="px-3 py-1.5 border border-[#D8D1C6] bg-[#FAF7F2] text-xs text-[#232323] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteAudioAsset(asset);
                                  setConfirmDeleteAssetId(null);
                                  await loadAll();
                                  await onArchiveUpdated();
                                  onFlash(`Deleted "${asset.title}".`);
                                }}
                                className="px-3 py-1.5 bg-[#7D2614] text-[#FAF7F2] text-xs cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* 2. PAGE MUSIC SETTINGS */}
          {subTab === 'pages' && (
            <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6">
              {/* Page list */}
              <div className="border border-[#D8D1C6] bg-[#FAF7F2] max-h-[680px] overflow-y-auto divide-y divide-[#E4DDD1]">
                {MUSIC_PAGES.map((p) => {
                  const cfg = pageSettings.find((s) => s.pageKey === p.key);
                  const active = selectedPageKey === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => setSelectedPageKey(p.key)}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E8EFE9] text-[#232323] border-l-2 border-[#445648]'
                          : 'hover:bg-[#EFE9DE] text-[#4A4640]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{p.label}</div>
                        <div className="text-[10px] text-[#6E5B4A]">{p.group}</div>
                      </div>
                      <span className="text-[10px] uppercase tracking-[0.06em] shrink-0 text-[#5E584F]">
                        {cfg?.enabled ? cfg.playbackMode : 'Off'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active page config form */}
              <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4DDD1] pb-3">
                  <div>
                    <h3 className="font-serif text-2xl text-[#232323]">
                      {getMusicPageLabel(selectedPageKey)}
                    </h3>
                    <p className="text-xs text-[#5E584F] mt-0.5">
                      Each page plays independently and stops the previous page&apos;s music immediately on navigation.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#232323] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pageDraft.enabled}
                      onChange={(e) => setPageDraft({ ...pageDraft, enabled: e.target.checked })}
                      className="accent-[#445648]"
                    />
                    Music enabled for this page
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Playback mode</span>
                    <select
                      value={pageDraft.playbackMode}
                      onChange={(e) =>
                        setPageDraft({
                          ...pageDraft,
                          playbackMode: e.target.value as PagePlaybackMode,
                        })
                      }
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    >
                      <option value="none">No Music</option>
                      <option value="uploaded">Uploaded Background Audio</option>
                      <option value="youtube">Official YouTube Music Player</option>
                      <option value="both">Both (kept strictly separate)</option>
                    </select>
                  </label>

                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Default volume ({Math.round((pageDraft.volume ?? 0.35) * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={pageDraft.volume ?? 0.35}
                      onChange={(e) =>
                        setPageDraft({ ...pageDraft, volume: Number(e.target.value) })
                      }
                      className="w-full accent-[#445648] mt-2"
                    />
                  </label>
                </div>

                {(pageDraft.playbackMode === 'uploaded' || pageDraft.playbackMode === 'both') && (
                  <div className="border border-[#E4DDD1] bg-[#F5F1E9] p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-serif text-lg text-[#232323]">Uploaded Background Audio</h4>
                      {pageDefaultAsset && (
                        <button
                          type="button"
                          onClick={() => void handleTogglePagePreview()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#445648] text-[#FAF7F2] text-xs cursor-pointer"
                        >
                          {pagePreviewPlaying ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          {pagePreviewPlaying ? 'Stop Preview' : 'Preview Page Setting'}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
                      <label className="block space-y-1 text-xs text-[#5E584F]">
                        <span>Default track</span>
                        <select
                          value={pageDraft.defaultTrackId}
                          onChange={(e) => {
                            const asset = assets.find((a) => a.id === e.target.value);
                            setPageDraft({
                              ...pageDraft,
                              defaultTrackId: e.target.value,
                              startTime: asset?.defaultStartTime || 0,
                              endTime: asset?.defaultEndTime || asset?.duration || 0,
                            });
                          }}
                          className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                        >
                          <option value="">Select an audio track...</option>
                          {assets
                            .filter((a) => a.status === 'enabled')
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.title} ({a.duration > 0 ? formatAudioTime(a.duration) : '--:--'})
                              </option>
                            ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={!pageDefaultAsset}
                        onClick={() => setPageWaveMode('default')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#445648] text-[#445648] bg-[#FAF7F2] text-xs disabled:opacity-40 cursor-pointer"
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        Trim for this page
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <label className="block space-y-1 text-[11px] text-[#5E584F]">
                        <span>Start (sec)</span>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          value={pageDraft.startTime}
                          onChange={(e) =>
                            setPageDraft({ ...pageDraft, startTime: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </label>
                      <label className="block space-y-1 text-[11px] text-[#5E584F]">
                        <span>End (sec, 0 = end)</span>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          value={pageDraft.endTime}
                          onChange={(e) =>
                            setPageDraft({ ...pageDraft, endTime: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </label>
                      <label className="block space-y-1 text-[11px] text-[#5E584F]">
                        <span>Fade-in (sec)</span>
                        <input
                          type="number"
                          min={0}
                          max={15}
                          step={0.2}
                          value={pageDraft.fadeInDuration}
                          onChange={(e) =>
                            setPageDraft({
                              ...pageDraft,
                              fadeInDuration: Math.max(0, Math.min(15, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </label>
                      <label className="block space-y-1 text-[11px] text-[#5E584F]">
                        <span>Fade-out (sec)</span>
                        <input
                          type="number"
                          min={0}
                          max={15}
                          step={0.2}
                          value={pageDraft.fadeOutDuration}
                          onChange={(e) =>
                            setPageDraft({
                              ...pageDraft,
                              fadeOutDuration: Math.max(0, Math.min(15, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-5">
                      <label className="inline-flex items-center gap-2 text-xs text-[#232323] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pageDraft.loopEnabled}
                          onChange={(e) =>
                            setPageDraft({ ...pageDraft, loopEnabled: e.target.checked })
                          }
                          className="accent-[#445648]"
                        />
                        Loop selected song / segment infinitely (auto-starts on page load)
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-[#232323] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pageDraft.visitorSelectionEnabled}
                          onChange={(e) =>
                            setPageDraft({
                              ...pageDraft,
                              visitorSelectionEnabled: e.target.checked,
                            })
                          }
                          className="accent-[#445648]"
                        />
                        Allow visitors to choose from approved tracks below
                      </label>
                    </div>

                    {/* Optional visitor track list */}
                    {pageDraft.visitorSelectionEnabled && (
                      <div className="border-t border-[#D8D1C6] pt-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-[#232323]">
                            Additional approved visitor tracks ({pageTrackOptions.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const firstEnabled = assets.find((a) => a.status === 'enabled');
                              if (!firstEnabled) return;
                              setPageTrackOptions((prev) => [
                                ...prev,
                                {
                                  assetId: firstEnabled.id,
                                  label: firstEnabled.title,
                                  startTime: firstEnabled.defaultStartTime || 0,
                                  endTime: firstEnabled.defaultEndTime || firstEnabled.duration || 0,
                                  loopEnabled: true,
                                },
                              ]);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D8D1C6] bg-[#FAF7F2] text-[11px] hover:bg-[#EFE9DE] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Add Track Option
                          </button>
                        </div>

                        {pageTrackOptions.map((opt, idx) => (
                          <div
                            key={`${opt.assetId}-${idx}`}
                            className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2 bg-[#FAF7F2] border border-[#D8D1C6] p-2.5 items-center"
                          >
                            <select
                              value={opt.assetId}
                              onChange={(e) => {
                                const asset = assets.find((a) => a.id === e.target.value);
                                setPageTrackOptions((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          assetId: e.target.value,
                                          label: row.label || asset?.title || '',
                                          startTime: asset?.defaultStartTime || 0,
                                          endTime: asset?.defaultEndTime || asset?.duration || 0,
                                        }
                                      : row,
                                  ),
                                );
                              }}
                              className="bg-[#F5F1E9] border border-[#D8D1C6] px-2 py-1.5 text-xs"
                            >
                              {assets
                                .filter((a) => a.status === 'enabled')
                                .map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.title}
                                  </option>
                                ))}
                            </select>
                            <input
                              value={opt.label}
                              onChange={(e) =>
                                setPageTrackOptions((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, label: e.target.value } : row,
                                  ),
                                )
                              }
                              placeholder="Display label"
                              className="bg-[#F5F1E9] border border-[#D8D1C6] px-2 py-1.5 text-xs"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPageWaveMode(idx)}
                                className="px-2 py-1.5 border border-[#445648] text-[#445648] text-[11px] cursor-pointer"
                              >
                                Trim
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPageTrackOptions((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1.5 text-[#7D2614] hover:bg-[#F7E8E4] cursor-pointer"
                                aria-label="Remove track option"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {pageWaveTargetAsset && pageWaveMode !== null && (
                  <WaveformEditor
                    title={`${pageWaveTargetAsset.title} (${getMusicPageLabel(selectedPageKey)})`}
                    audioUrl={pageWaveTargetAsset.storageUrl}
                    initialStart={
                      pageWaveMode === 'default'
                        ? pageDraft.startTime
                        : pageTrackOptions[pageWaveMode]?.startTime || 0
                    }
                    initialEnd={
                      pageWaveMode === 'default'
                        ? pageDraft.endTime || pageWaveTargetAsset.duration || 0
                        : pageTrackOptions[pageWaveMode]?.endTime || pageWaveTargetAsset.duration || 0
                    }
                    knownDuration={pageWaveTargetAsset.duration || 0}
                    onSave={(start, end) => {
                      if (pageWaveMode === 'default') {
                        setPageDraft((prev) => ({ ...prev, startTime: start, endTime: end }));
                      } else if (typeof pageWaveMode === 'number') {
                        setPageTrackOptions((prev) =>
                          prev.map((row, i) =>
                            i === pageWaveMode ? { ...row, startTime: start, endTime: end } : row,
                          ),
                        );
                      }
                      setPageWaveMode(null);
                    }}
                    onCancel={() => setPageWaveMode(null)}
                  />
                )}

                {(pageDraft.playbackMode === 'youtube' || pageDraft.playbackMode === 'both') && (
                  <div className="border border-[#E4DDD1] bg-[#F5F1E9] p-4 space-y-2">
                    <h4 className="font-serif text-lg text-[#232323]">
                      Official YouTube Music Player
                    </h4>
                    <p className="text-[11px] text-[#5E584F]">
                      Displays the visible YouTube player inside a separate drawer. Never extracts audio or hides video.
                    </p>
                    <select
                      value={pageDraft.youtubeTrackId}
                      onChange={(e) =>
                        setPageDraft({ ...pageDraft, youtubeTrackId: e.target.value })
                      }
                      className="w-full max-w-md bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    >
                      <option value="">Select a YouTube track...</option>
                      {youtubeTracks
                        .filter((t) => t.enabled)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 border-t border-[#E4DDD1] pt-4">
                  <button
                    type="button"
                    disabled={savingPage}
                    onClick={() => void handleSavePageSettings()}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs font-medium hover:bg-[#445648] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingPage ? 'Saving...' : `Save ${getMusicPageLabel(selectedPageKey)} Settings`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3. YOUTUBE MUSIC */}
          {subTab === 'youtube' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => void handleSaveYoutube(e)}
                className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-xl text-[#232323]">
                    {ytFormId ? 'Edit YouTube track' : 'Add YouTube music track'}
                  </h3>
                  {ytFormId && (
                    <button
                      type="button"
                      onClick={resetYtForm}
                      className="text-xs text-[#5E584F] underline cursor-pointer"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#5E584F]">
                  Uses the official visible YouTube IFrame Player API with full controls and branding. Start/end ranges are passed via official player parameters only.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>YouTube URL</span>
                    <input
                      value={ytUrl}
                      onChange={(e) => setYtUrl(e.target.value)}
                      required
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    />
                  </label>
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Track title</span>
                    <input
                      value={ytTitle}
                      onChange={(e) => setYtTitle(e.target.value)}
                      required
                      maxLength={180}
                      placeholder="Song or instrumental title"
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    />
                  </label>
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Channel / Artist (optional)</span>
                    <input
                      value={ytChannel}
                      onChange={(e) => setYtChannel(e.target.value)}
                      maxLength={160}
                      className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1 text-xs text-[#5E584F]">
                      <span>Start (sec)</span>
                      <input
                        type="number"
                        min={0}
                        value={ytStart}
                        onChange={(e) => setYtStart(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs tabular-nums"
                      />
                    </label>
                    <label className="block space-y-1 text-xs text-[#5E584F]">
                      <span>End (sec, 0 = end)</span>
                      <input
                        type="number"
                        min={0}
                        value={ytEnd}
                        onChange={(e) => setYtEnd(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-xs tabular-nums"
                      />
                    </label>
                  </div>
                </div>

                {parsedYtPreview?.valid && (
                  <div className="flex items-center gap-3 bg-[#F5F1E9] border border-[#E4DDD1] p-2.5 max-w-md">
                    <img
                      src={parsedYtPreview.thumbnailUrl}
                      alt=""
                      className="w-20 h-12 object-cover border border-[#D8D1C6]"
                    />
                    <div className="text-[11px] text-[#5E584F]">
                      <div className="text-[#232323] font-medium">Valid YouTube Video ID</div>
                      <div className="tabular-nums">{parsedYtPreview.videoId}</div>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <span className="text-xs text-[#5E584F]">Reference page assignments (optional)</span>
                  <div className="flex flex-wrap gap-2">
                    {MUSIC_PAGES.slice(0, 12).map((p) => {
                      const checked = ytPages.includes(p.key);
                      return (
                        <label
                          key={p.key}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 border text-[11px] cursor-pointer ${
                            checked
                              ? 'border-[#445648] bg-[#E8EFE9] text-[#232323]'
                              : 'border-[#D8D1C6] bg-[#F5F1E9] text-[#5E584F]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setYtPages((prev) =>
                                e.target.checked
                                  ? [...prev, p.key]
                                  : prev.filter((k) => k !== p.key),
                              );
                            }}
                            className="accent-[#445648]"
                          />
                          {p.label}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E4DDD1]">
                  <label className="inline-flex items-center gap-2 text-xs text-[#232323] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ytEnabled}
                      onChange={(e) => setYtEnabled(e.target.checked)}
                      className="accent-[#445648]"
                    />
                    Enabled for public pages
                  </label>
                  <button
                    type="submit"
                    disabled={savingYt}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#232323] text-[#F5F1E9] text-xs font-medium hover:bg-[#445648] disabled:opacity-50 cursor-pointer"
                  >
                    <Youtube className="w-3.5 h-3.5" />
                    {savingYt ? 'Saving...' : ytFormId ? 'Update Track' : 'Save YouTube Track'}
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {youtubeTracks.length === 0 ? (
                  <p className="text-xs text-[#5E584F] p-4 border border-[#D8D1C6] bg-[#FAF7F2]">
                    No YouTube music tracks added yet.
                  </p>
                ) : (
                  youtubeTracks.map((t) => {
                    const assigned = parsePageAssignmentsJson(t.pageAssignmentsJson);
                    const isPreview = previewYtId === t.id;
                    return (
                      <div key={t.id} className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 space-y-3">
                        <div className="flex items-start gap-3">
                          <img
                            src={t.thumbnailUrl}
                            alt={t.title}
                            className="w-24 h-14 object-cover border border-[#D8D1C6] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-serif text-lg text-[#232323] truncate">
                              {t.title}
                            </div>
                            <div className="text-[11px] text-[#5E584F] tabular-nums">
                              {t.channelName ? `${t.channelName} · ` : ''}
                              {formatAudioTime(t.startTime)} –{' '}
                              {t.endTime > 0 ? formatAudioTime(t.endTime) : 'End'} ·{' '}
                              {t.enabled ? 'Enabled' : 'Disabled'}
                            </div>
                            {assigned.length > 0 && (
                              <div className="text-[10.5px] text-[#6E5B4A] mt-0.5">
                                {assigned.map((k) => getMusicPageLabel(k)).join(', ')}
                              </div>
                            )}
                          </div>
                        </div>

                        {isPreview && (
                          <YoutubeMusicPlayer
                            videoId={t.youtubeVideoId}
                            title={t.title}
                            channelName={t.channelName}
                            youtubeUrl={t.youtubeUrl}
                            startTime={t.startTime}
                            endTime={t.endTime}
                            compact
                          />
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewYtId(isPreview ? null : t.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D8D1C6] bg-[#F5F1E9] text-xs cursor-pointer"
                          >
                            <Play className="w-3 h-3" /> {isPreview ? 'Hide Preview' : 'Preview'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setYtFormId(t.id);
                              setYtTitle(t.title);
                              setYtUrl(t.youtubeUrl);
                              setYtChannel(t.channelName || '');
                              setYtStart(t.startTime || 0);
                              setYtEnd(t.endTime || 0);
                              setYtPages(parsePageAssignmentsJson(t.pageAssignmentsJson));
                              setYtEnabled(t.enabled);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="px-2.5 py-1.5 border border-[#D8D1C6] text-xs cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteYtId(t.id)}
                            className="p-1.5 text-[#7D2614] hover:bg-[#F7E8E4] cursor-pointer ml-auto"
                            aria-label={`Delete ${t.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {confirmDeleteYtId === t.id && (
                          <div className="border border-[#A44835] bg-[#F7E8E4] p-2.5 flex items-center justify-between gap-2 text-xs text-[#7D2614]">
                            <span>Remove this YouTube track?</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteYtId(null)}
                                className="px-2.5 py-1 border border-[#D8D1C6] bg-[#FAF7F2] text-[#232323] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteYoutubeMusicTrack(t.id);
                                  setConfirmDeleteYtId(null);
                                  await loadAll();
                                  await onArchiveUpdated();
                                  onFlash(`Removed "${t.title}".`);
                                }}
                                className="px-2.5 py-1 bg-[#7D2614] text-[#FAF7F2] cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
