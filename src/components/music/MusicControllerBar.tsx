import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Music2,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import {
  audioPlaybackController,
  type ActiveAudioTrackConfig,
  type PlaybackSnapshot,
} from '../../lib/audioPlaybackController';
import {
  getMusicPageLabel,
  parseAvailableTracksJson,
  resolveMusicPageKey,
} from '../../lib/musicSystem';
import { stopAllYoutubePlayers, YoutubeMusicPlayer } from './YoutubeMusicPlayer';
import type {
  AudioAsset,
  PageMusicSettings,
  SectionId,
  YoutubeMusicTrack,
} from '../../types/memorial';

interface MusicControllerBarProps {
  activeSection: SectionId;
  pageSettings: PageMusicSettings[];
  audioAssets: AudioAsset[];
  youtubeTracks: YoutubeMusicTrack[];
}

interface ResolvedOption {
  assetId: string;
  label: string;
  src: string;
  startTime: number;
  endTime: number;
  loopEnabled: boolean;
}

export function MusicControllerBar({
  activeSection,
  pageSettings,
  audioAssets,
  youtubeTracks,
}: MusicControllerBarProps) {
  const activePageKey = useMemo(() => resolveMusicPageKey(activeSection), [activeSection]);
  const [snapshot, setSnapshot] = useState<PlaybackSnapshot>(() =>
    audioPlaybackController.getSnapshot(),
  );
  const [expanded, setExpanded] = useState(false);
  const [youtubeOpen, setYoutubeOpen] = useState(false);
  const [selectedTrackByPage, setSelectedTrackByPage] = useState<Record<string, string>>({});

  // Subscribe to centralized singleton playback state
  useEffect(() => {
    return audioPlaybackController.subscribe(setSnapshot);
  }, []);

  const enabledAssetsById = useMemo(() => {
    const map = new Map<string, AudioAsset>();
    for (const a of audioAssets) {
      if (a.status === 'enabled' && a.storageUrl) {
        map.set(a.id, a);
      }
    }
    return map;
  }, [audioAssets]);

  const currentSetting = useMemo(() => {
    if (!activePageKey) return null;
    return pageSettings.find((s) => s.pageKey === activePageKey && s.enabled) || null;
  }, [activePageKey, pageSettings]);

  // Available approved uploaded tracks for this page (default + visitor choices)
  const pageTrackOptions = useMemo<ResolvedOption[]>(() => {
    if (!currentSetting) return [];
    if (currentSetting.playbackMode !== 'uploaded' && currentSetting.playbackMode !== 'both') {
      return [];
    }
    const list: ResolvedOption[] = [];
    const seen = new Set<string>();

    const defaultAsset = currentSetting.defaultTrackId
      ? enabledAssetsById.get(currentSetting.defaultTrackId)
      : undefined;
    if (defaultAsset) {
      list.push({
        assetId: defaultAsset.id,
        label: defaultAsset.title,
        src: defaultAsset.storageUrl,
        startTime:
          currentSetting.startTime > 0
            ? currentSetting.startTime
            : defaultAsset.defaultStartTime || 0,
        endTime:
          currentSetting.endTime > 0
            ? currentSetting.endTime
            : defaultAsset.defaultEndTime || defaultAsset.duration || 0,
        loopEnabled: currentSetting.loopEnabled,
      });
      seen.add(defaultAsset.id);
    }

    if (currentSetting.visitorSelectionEnabled) {
      const extras = parseAvailableTracksJson(currentSetting.availableTracksJson);
      for (const opt of extras) {
        const asset = enabledAssetsById.get(opt.assetId);
        if (!asset || seen.has(asset.id)) continue;
        list.push({
          assetId: asset.id,
          label: opt.label || asset.title,
          src: asset.storageUrl,
          startTime: opt.startTime > 0 ? opt.startTime : asset.defaultStartTime || 0,
          endTime:
            opt.endTime > 0 ? opt.endTime : asset.defaultEndTime || asset.duration || 0,
          loopEnabled: opt.loopEnabled,
        });
        seen.add(asset.id);
      }
    }

    return list;
  }, [currentSetting, enabledAssetsById]);

  const activeYoutubeTrack = useMemo<YoutubeMusicTrack | null>(() => {
    if (!currentSetting) return null;
    if (currentSetting.playbackMode !== 'youtube' && currentSetting.playbackMode !== 'both') {
      return null;
    }
    if (!currentSetting.youtubeTrackId) return null;
    return youtubeTracks.find((t) => t.id === currentSetting.youtubeTrackId && t.enabled) || null;
  }, [currentSetting, youtubeTracks]);

  const chosenOption = useMemo<ResolvedOption | null>(() => {
    if (!activePageKey || pageTrackOptions.length === 0) return null;
    const picked = selectedTrackByPage[activePageKey];
    if (picked) {
      const found = pageTrackOptions.find((o) => o.assetId === picked);
      if (found) return found;
    }
    return pageTrackOptions[0];
  }, [activePageKey, pageTrackOptions, selectedTrackByPage]);

  const shouldAutoOpenYoutube = Boolean(
    activeYoutubeTrack &&
      (currentSetting?.playbackMode === 'youtube' ||
        (currentSetting?.playbackMode === 'both' && !chosenOption)),
  );

  // Stop any previous YouTube player on page change, and auto-open when destination page uses YouTube music
  useEffect(() => {
    stopAllYoutubePlayers();
    if (shouldAutoOpenYoutube) {
      setYoutubeOpen(true);
    } else {
      setYoutubeOpen(false);
    }
  }, [activePageKey, activeYoutubeTrack?.id, shouldAutoOpenYoutube]);

  // Strictly stop previous page audio and configure destination page audio on every navigation
  useEffect(() => {
    if (!activePageKey || !currentSetting || !chosenOption) {
      audioPlaybackController.loadPageTrack(null, false);
      return;
    }
    const cfg: ActiveAudioTrackConfig = {
      pageKey: activePageKey,
      assetId: chosenOption.assetId,
      title: chosenOption.label,
      src: chosenOption.src,
      startTime: Math.max(0, chosenOption.startTime || 0),
      endTime: Math.max(0, chosenOption.endTime || 0),
      loopEnabled: chosenOption.loopEnabled,
      volume: Math.max(0, Math.min(1, currentSetting.volume ?? 0.35)),
      fadeInDuration: Math.max(0, Math.min(15, currentSetting.fadeInDuration ?? 0.8)),
      fadeOutDuration: Math.max(0, Math.min(15, currentSetting.fadeOutDuration ?? 0.8)),
    };
    audioPlaybackController.loadPageTrack(cfg, true);
  }, [
    activePageKey,
    currentSetting,
    chosenOption,
  ]);

  const handleYoutubePlayStart = useCallback(() => {
    // Ensure uploaded background audio pauses only when playing so sources never clash or trigger extra renders
    if (audioPlaybackController.getSnapshot().isPlaying) {
      audioPlaybackController.pause();
    }
  }, []);

  const hasUploaded = pageTrackOptions.length > 0 && Boolean(chosenOption);
  const hasYoutube = Boolean(activeYoutubeTrack);

  if (!activePageKey || (!hasUploaded && !hasYoutube)) {
    return null;
  }

  const pageLabel = getMusicPageLabel(activePageKey);
  const showTrackPicker = Boolean(currentSetting?.visitorSelectionEnabled && pageTrackOptions.length > 1);
  const darkSurface = activeSection === 'voices';

  return (
    <div
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 sm:left-5 z-30 flex flex-col items-start gap-2 max-w-[calc(100vw-6.5rem)] sm:max-w-[340px]"
      aria-label="Page music controls"
    >
      {/* Official visible YouTube player panel (strictly separate from uploaded background audio) */}
      {youtubeOpen && activeYoutubeTrack && (
        <div className="w-[min(340px,calc(100vw-1.5rem))] shadow-[0_14px_34px_-14px_rgba(24,24,22,0.55)]">
          <div className="flex items-center justify-between px-3 py-1.5 bg-[#232323] text-[#FAF7F2] text-[10.5px]">
            <span className="inline-flex items-center gap-1.5">
              <Youtube className="w-3.5 h-3.5" />
              Official YouTube Player
            </span>
            <button
              type="button"
              onClick={() => {
                stopAllYoutubePlayers();
                setYoutubeOpen(false);
              }}
              aria-label="Close YouTube music player"
              className="p-0.5 hover:bg-[#3A3832] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <YoutubeMusicPlayer
            videoId={activeYoutubeTrack.youtubeVideoId}
            title={activeYoutubeTrack.title}
            channelName={activeYoutubeTrack.channelName}
            youtubeUrl={activeYoutubeTrack.youtubeUrl}
            startTime={activeYoutubeTrack.startTime}
            endTime={activeYoutubeTrack.endTime}
            autoPlay={shouldAutoOpenYoutube}
            compact
            onPlayStart={handleYoutubePlayStart}
          />
        </div>
      )}

      {/* Expanded controls panel */}
      {expanded && hasUploaded && (
        <div
          className={`w-[min(290px,calc(100vw-1.5rem))] border p-3 space-y-3 shadow-[0_10px_28px_-14px_rgba(24,24,22,0.45)] ${
            darkSurface
              ? 'bg-[#1F1E1B]/95 border-[#3A3832] text-[#F5F1E9]'
              : 'bg-[#FAF7F2]/96 border-[#D8D1C6] text-[#232323]'
          }`}
        >
          <div className="flex items-start justify-between gap-2 border-b border-current/15 pb-2">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.12em] opacity-70">{pageLabel}</div>
              <div className="text-xs font-serif truncate mt-0.5">{chosenOption?.label}</div>
            </div>
            <button
              type="button"
              onClick={() => audioPlaybackController.setMusicEnabled(!snapshot.musicEnabled)}
              className={`px-2 py-0.5 text-[10px] border cursor-pointer shrink-0 ${
                snapshot.musicEnabled
                  ? 'border-[#445648] bg-[#445648] text-[#FAF7F2]'
                  : 'border-[#B8B3AA] opacity-80'
              }`}
            >
              {snapshot.musicEnabled ? 'Music On' : 'Music Off'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => audioPlaybackController.setMuted(!snapshot.isMuted)}
              aria-label={snapshot.isMuted ? 'Unmute audio' : 'Mute audio'}
              className="p-1.5 border border-current/20 hover:bg-current/5 cursor-pointer"
            >
              {snapshot.isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={snapshot.isMuted ? 0 : snapshot.volume}
              onChange={(e) => audioPlaybackController.setVolume(Number(e.target.value))}
              aria-label="Music volume"
              className="flex-1 accent-[#445648] h-1.5 cursor-pointer"
            />
            <span className="text-[10px] tabular-nums w-8 text-right opacity-75">
              {Math.round((snapshot.isMuted ? 0 : snapshot.volume) * 100)}%
            </span>
          </div>

          {showTrackPicker && activePageKey && (
            <label className="block space-y-1 text-[10.5px]">
              <span className="opacity-75">Choose soundtrack</span>
              <select
                value={chosenOption?.assetId || ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedTrackByPage((prev) => ({ ...prev, [activePageKey]: nextId }));
                }}
                className={`w-full border px-2 py-1.5 text-xs ${
                  darkSurface
                    ? 'bg-[#181816] border-[#3A3832] text-[#F5F1E9]'
                    : 'bg-[#F5F1E9] border-[#D8D1C6] text-[#232323]'
                }`}
              >
                {pageTrackOptions.map((opt) => (
                  <option key={opt.assetId} value={opt.assetId}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {snapshot.error && (
            <p className="text-[10.5px] text-[#8F3E2E] leading-snug">{snapshot.error}</p>
          )}
        </div>
      )}

      {hasUploaded && snapshot.autoplayBlocked && !snapshot.isPlaying && !snapshot.error && (
        <button
          type="button"
          onClick={() => {
            stopAllYoutubePlayers();
            setYoutubeOpen(false);
            void audioPlaybackController.play();
          }}
          className={`px-2.5 py-1 border text-[10.5px] leading-tight cursor-pointer shadow-sm ${
            darkSurface
              ? 'bg-[#1E1D1A]/92 border-[#3A3832] text-[#F5F1E9] hover:bg-[#2B2924]'
              : 'bg-[#FAF7F2]/94 border-[#D8D1C6] text-[#4A4640] hover:bg-[#EFE9DE]'
          }`}
        >
          Tap anywhere or press Play to start audio
        </button>
      )}

      {/* Compact single-row controller bar */}
      <div
        className={`flex items-center border backdrop-blur-md shadow-[0_8px_22px_-12px_rgba(24,24,22,0.38)] ${
          darkSurface
            ? 'bg-[#1E1D1A]/92 border-[#3A3832] text-[#F5F1E9]'
            : 'bg-[#FAF7F2]/94 border-[#D8D1C6] text-[#232323]'
        }`}
      >
        {hasUploaded && (
          <>
            <button
              type="button"
              onClick={() => {
                if (snapshot.isPlaying) {
                  audioPlaybackController.pause();
                } else {
                  stopAllYoutubePlayers();
                  setYoutubeOpen(false);
                  void audioPlaybackController.play();
                }
              }}
              aria-label={snapshot.isPlaying ? 'Pause page music' : 'Play page music'}
              className="px-2.5 py-2 hover:bg-current/5 flex items-center gap-1.5 text-xs cursor-pointer"
            >
              {snapshot.isPlaying ? (
                <Pause className="w-3.5 h-3.5 text-[#445648]" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span className="max-w-[110px] sm:max-w-[140px] truncate text-[11px] font-serif">
                {chosenOption?.label}
              </span>
            </button>

            {snapshot.isPlaying && (
              <button
                type="button"
                onClick={() => audioPlaybackController.stop()}
                aria-label="Stop music"
                className="px-2 py-2 border-l border-current/15 hover:bg-current/5 cursor-pointer"
              >
                <Square className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => audioPlaybackController.setMuted(!snapshot.isMuted)}
              aria-label={snapshot.isMuted ? 'Unmute' : 'Mute'}
              className="px-2 py-2 border-l border-current/15 hover:bg-current/5 cursor-pointer"
            >
              {snapshot.isMuted ? (
                <VolumeX className="w-3.5 h-3.5 opacity-70" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? 'Collapse audio controls' : 'More audio controls'}
              className="px-2 py-2 border-l border-current/15 hover:bg-current/5 cursor-pointer"
            >
              {expanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </>
        )}

        {hasYoutube && (
          <button
            type="button"
            onClick={() => {
              const next = !youtubeOpen;
              setYoutubeOpen(next);
              if (next) {
                audioPlaybackController.pause();
              } else {
                stopAllYoutubePlayers();
              }
            }}
            className={`px-2.5 py-2 flex items-center gap-1.5 text-[11px] cursor-pointer ${
              hasUploaded ? 'border-l border-current/15' : ''
            } ${youtubeOpen ? 'bg-[#445648] text-[#FAF7F2]' : 'hover:bg-current/5'}`}
            aria-label="Toggle YouTube music player"
          >
            {hasUploaded ? <Youtube className="w-3.5 h-3.5" /> : <Music2 className="w-3.5 h-3.5" />}
            <span>{youtubeOpen ? 'Hide YouTube' : 'YouTube'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
