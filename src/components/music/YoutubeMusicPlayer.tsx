import { useEffect, useId, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { formatAudioTime } from '../../lib/musicSystem';
import { extractSafeYouTubeVideoId, sanitizeExternalUrl } from '../../lib/urlSecurity';

interface YTPlayerInstance {
  destroy: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  playVideo: () => void;
  getPlayerState?: () => number;
  loadVideoById: (opts: { videoId: string; startSeconds?: number; endSeconds?: number }) => void;
}

interface YTGlobal {
  Player: new (
    el: HTMLElement | string,
    opts: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (e: { data: number }) => void;
        onError?: () => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState?: {
    PLAYING: number;
    PAUSED: number;
    ENDED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTGlobal> | null = null;
let activeYoutubePlayerId: string | null = null;
const playerRegistry = new Map<string, YTPlayerInstance>();

function loadYouTubeIframeApi(): Promise<YTGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube player requires a browser environment.'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API failed to initialize.'));
      }
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiLoadPromise = null;
        reject(new Error('Could not load official YouTube player script.'));
      };
      document.head.appendChild(script);
    }

    window.setTimeout(() => {
      if (window.YT?.Player) {
        resolve(window.YT);
      }
    }, 8000);
  });

  return apiLoadPromise;
}

export function stopAllYoutubePlayers(): void {
  for (const [, p] of playerRegistry.entries()) {
    try {
      p.stopVideo();
    } catch {
      // ignore player teardown timing
    }
  }
  activeYoutubePlayerId = null;
}

interface YoutubeMusicPlayerProps {
  videoId: string;
  title: string;
  channelName?: string;
  youtubeUrl: string;
  startTime?: number;
  endTime?: number;
  autoPlay?: boolean;
  onPlayStart?: () => void;
  compact?: boolean;
}

/**
 * Official visible YouTube IFrame Player API integration.
 * Strictly preserves YouTube branding and controls; never hides video or extracts audio.
 */
export function YoutubeMusicPlayer({
  videoId,
  title,
  channelName,
  youtubeUrl,
  startTime = 0,
  endTime = 0,
  autoPlay = false,
  onPlayStart,
  compact = false,
}: YoutubeMusicPlayerProps) {
  const reactId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const onPlayStartRef = useRef(onPlayStart);
  const playingStartedRef = useRef(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  useEffect(() => {
    onPlayStartRef.current = onPlayStart;
  }, [onPlayStart]);

  useEffect(() => {
    let mounted = true;
    let autoplayCheckTimer: number | null = null;
    playingStartedRef.current = false;
    setError('');
    setReady(false);
    setAutoplayBlocked(false);

    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      setError('Invalid YouTube video ID.');
      return;
    }

    loadYouTubeIframeApi()
      .then((YT) => {
        if (!mounted || !containerRef.current) return;

        // Destroy any previous instance inside this component
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // ignore
          }
          playerRef.current = null;
        }
        containerRef.current.innerHTML = '';

        const mountNode = document.createElement('div');
        containerRef.current.appendChild(mountNode);

        const safeStart = Math.max(0, Math.round(Number(startTime) || 0));
        const safeEnd = Math.max(0, Math.round(Number(endTime) || 0));
        const playerVars: Record<string, string | number> = {
          controls: 1,
          rel: 0,
          playsinline: 1,
          origin: window.location.origin,
        };
        if (autoPlay) playerVars.autoplay = 1;
        if (safeStart > 0) playerVars.start = safeStart;
        if (safeEnd > safeStart) playerVars.end = safeEnd;

        const player = new YT.Player(mountNode, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars,
          events: {
            onReady: () => {
              if (!mounted) return;
              setReady(true);
              const iframe = containerRef.current?.querySelector('iframe');
              if (iframe) {
                iframe.setAttribute(
                  'allow',
                  'autoplay; encrypted-media; picture-in-picture; web-share',
                );
              }
              if (autoPlay) {
                try {
                  player.playVideo();
                } catch {
                  // ignore browser autoplay rejection
                }
                autoplayCheckTimer = window.setTimeout(() => {
                  if (!mounted || playingStartedRef.current) return;
                  const state = player.getPlayerState?.();
                  const playingState = YT.PlayerState?.PLAYING ?? 1;
                  const bufferingState = 3;
                  if (state !== playingState && state !== bufferingState) {
                    setAutoplayBlocked(true);
                  }
                }, 1400);
              }
            },
            onStateChange: (ev) => {
              const playingState = YT.PlayerState?.PLAYING ?? 1;
              if (ev.data === playingState) {
                playingStartedRef.current = true;
                setAutoplayBlocked(false);
                // Enforce single active YouTube player across the app
                for (const [id, other] of playerRegistry.entries()) {
                  if (id !== reactId) {
                    try {
                      other.pauseVideo();
                    } catch {
                      // ignore
                    }
                  }
                }
                activeYoutubePlayerId = reactId;
                onPlayStartRef.current?.();
              }
            },
            onError: () => {
              if (!mounted) return;
              setError('This YouTube video cannot be embedded or is currently unavailable.');
            },
          },
        });

        playerRef.current = player;
        playerRegistry.set(reactId, player);
      })
      .catch(() => {
        if (mounted) {
          setError('Unable to load the official YouTube player. Open the link directly below.');
        }
      });

    return () => {
      mounted = false;
      if (autoplayCheckTimer !== null) {
        window.clearTimeout(autoplayCheckTimer);
      }
      const existing = playerRegistry.get(reactId);
      if (existing) {
        try {
          existing.stopVideo();
          existing.destroy();
        } catch {
          // ignore
        }
        playerRegistry.delete(reactId);
      }
      if (activeYoutubePlayerId === reactId) {
        activeYoutubePlayerId = null;
      }
      playerRef.current = null;
    };
  }, [videoId, startTime, endTime, autoPlay, reactId]);

  const validatedYtUrl = sanitizeExternalUrl(youtubeUrl);
  const safeVideoId = /^[a-zA-Z0-9_-]{6,20}$/.test(videoId) ? videoId : '';
  const safeHref =
    validatedYtUrl && extractSafeYouTubeVideoId(validatedYtUrl)
      ? validatedYtUrl
      : safeVideoId
        ? `https://www.youtube.com/watch?v=${safeVideoId}`
        : 'https://www.youtube.com';

  return (
    <div className="border border-[#D8D1C6] bg-[#FAF7F2]">
      <div className={`relative w-full aspect-video bg-[#181816] ${compact ? 'min-h-[168px]' : 'min-h-[200px]'}`}>
        <div ref={containerRef} className="w-full h-full [&_iframe]:w-full [&_iframe]:h-full" />
        {!ready && !error && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#181816] text-xs text-[#C6C0B4] pointer-events-none">
            Loading official YouTube player...
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#181816] px-4 text-center text-xs text-[#E9E1D5]">
            <p>{error}</p>
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#C6C0B4] text-[#FAF7F2] hover:bg-[#2E2D29]"
            >
              Watch on YouTube <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>

      {autoplayBlocked && !error && (
        <div className="px-3 py-1.5 bg-[#EFE9DE] border-t border-[#E4DDD1] flex items-center justify-between gap-2 text-[10.5px] text-[#5E4A36]">
          <span>Tap play to start audio (browser autoplay rule).</span>
          <button
            type="button"
            onClick={() => {
              try {
                playerRef.current?.playVideo();
                setAutoplayBlocked(false);
              } catch {
                // ignore
              }
            }}
            className="px-2 py-0.5 border border-[#445648] bg-[#445648] text-[#FAF7F2] cursor-pointer shrink-0"
          >
            Play
          </button>
        </div>
      )}

      <div className="px-3 py-2 flex items-center justify-between gap-2 border-t border-[#E4DDD1]">
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#232323] truncate">{title}</div>
          <div className="text-[10.5px] text-[#5E584F] truncate tabular-nums">
            {channelName ? `${channelName} · ` : ''}
            YouTube Player
            {(startTime > 0 || endTime > 0) &&
              ` · ${formatAudioTime(startTime)} – ${endTime > 0 ? formatAudioTime(endTime) : 'End'}`}
          </div>
        </div>
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
          className="inline-flex items-center gap-1 px-2 py-1 border border-[#D8D1C6] text-[10.5px] text-[#5E584F] hover:text-[#232323] hover:bg-[#EFE9DE] whitespace-nowrap shrink-0"
        >
          Open <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
