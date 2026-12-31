import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Link2,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { VideoPlayer } from './VideoEmbed';
import { ItemAccessGateShell } from './access/CloseFriendsGateView';
import { useAccessGate } from '../context/AccessGateContext';
import {
  deleteMemoryLink,
  loadConversationMessages,
  saveMemoryLink,
} from '../lib/archiveService';
import { sanitizeExternalUrl, sanitizeUrl } from '../lib/firebase';
import {
  extractDomain,
  formatDuration,
  getRelatedMemories,
  type WallMemoryItem,
} from '../lib/memoryWall';
import type { AccessGateCollectionKey } from '../types/accessGate';
import type { ArchivedMessage, MemoryLink, SectionId } from '../types/memorial';

function resolveAccessTarget(
  item: WallMemoryItem,
): { collection: AccessGateCollectionKey; recordId: string } | null {
  switch (item.raw.kind) {
    case 'media':
      return { collection: 'mediaItems', recordId: item.raw.data.id };
    case 'conversation':
      return { collection: 'conversations', recordId: item.raw.data.id };
    case 'audio':
      return { collection: 'audioRecordings', recordId: item.raw.data.id };
    case 'social':
      return { collection: 'socialPosts', recordId: item.raw.data.id };
    case 'link':
      return { collection: 'sharedLinks', recordId: item.raw.data.id };
    case 'favorite':
      return { collection: 'favorites', recordId: item.raw.data.id };
    case 'place':
      return { collection: 'places', recordId: item.raw.data.id };
    case 'document':
      return { collection: 'documents', recordId: item.raw.data.id };
    case 'museum':
      return { collection: 'museumItems', recordId: item.raw.data.id };
    case 'memory':
      return { collection: 'memories', recordId: item.raw.data.id };
    default:
      return null;
  }
}

interface MemoryDetailViewerProps {
  item: WallMemoryItem | null;
  allItems: WallMemoryItem[];
  manualLinks: MemoryLink[];
  dark?: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  onSelectItem: (item: WallMemoryItem) => void;
  onNavigateSection: (section: SectionId) => void;
  onHighlightRelated?: (item: WallMemoryItem) => void;
  onLinksChanged?: () => Promise<void>;
}

const WAVE_BARS = [
  24, 42, 68, 36, 82, 54, 92, 48, 74, 30, 88, 62, 44, 78, 52, 95, 40, 66, 32, 72,
  58, 86, 38, 60, 46, 80, 34, 64, 50, 76, 42, 56, 28, 70, 48, 36,
];

function PhotoStage({
  src,
  alt,
  dark,
}: {
  src: string;
  alt: string;
  dark: boolean;
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [src]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (zoom <= 1) return;
    setDragging(true);
    dragOrigin.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging || zoom <= 1) return;
    setPan({
      x: dragOrigin.current.panX + (e.clientX - dragOrigin.current.x),
      y: dragOrigin.current.panY + (e.clientY - dragOrigin.current.y),
    });
  };

  const onPointerUp = () => setDragging(false);

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-[70] bg-[#0E0E0D] flex flex-col'
          : `relative overflow-hidden ${dark ? 'bg-[#1D1C19]' : 'bg-[#EAE4D9]'}`
      }
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`relative flex items-center justify-center overflow-hidden select-none touch-none ${
          fullscreen ? 'flex-1 w-full' : 'aspect-[4/3] max-h-[36dvh] md:max-h-[58vh] w-full'
        } ${zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'}`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transition: dragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className="w-full h-full flex items-center justify-center"
        >
          <ArchiveImage
            src={src}
            alt={alt}
            dark={dark || fullscreen}
            loading="eager"
            className="max-w-full max-h-full object-contain"
          />
        </div>
      </div>

      <div
        className={`flex items-center justify-between gap-2 px-3 py-1.5 sm:py-2 border-t text-xs ${
          fullscreen
            ? 'bg-[#161614] border-[#2C2A25] text-[#D7D1C6] pb-[max(0.5rem,env(safe-area-inset-bottom))]'
            : dark
              ? 'bg-[#1A1916] border-[#2E2C27] text-[#CFC9BE]'
              : 'bg-[#F5F2EC] border-[#E4E0D8] text-[#4E4A44]'
        }`}
      >
        <span className="tabular-nums text-[9px] sm:text-[11px] opacity-80">{Math.round(zoom * 100)}%</span>
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            aria-label="Zoom out photo"
            onClick={() => {
              const next = Math.max(1, Number((zoom - 0.35).toFixed(2)));
              setZoom(next);
              if (next === 1) setPan({ x: 0, y: 0 });
            }}
            className="min-w-[26px] min-h-[26px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center hover:opacity-100 opacity-85 cursor-pointer"
          >
            <ZoomOut className="w-3 h-3 sm:w-4 sm:h-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom in photo"
            onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.35).toFixed(2))))}
            className="min-w-[26px] min-h-[26px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center hover:opacity-100 opacity-85 cursor-pointer"
          >
            <ZoomIn className="w-3 h-3 sm:w-4 sm:h-4" />
          </button>
          <button
            type="button"
            aria-label="Reset photo zoom"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="min-w-[26px] min-h-[26px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center hover:opacity-100 opacity-85 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
          <button
            type="button"
            aria-label={fullscreen ? 'Exit full screen' : 'View full screen'}
            onClick={() => setFullscreen((f) => !f)}
            className="min-w-[26px] min-h-[26px] sm:min-w-0 sm:min-h-0 sm:p-1.5 flex items-center justify-center hover:opacity-100 opacity-85 cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="w-3 h-3 sm:w-4 sm:h-4" /> : <Maximize2 className="w-3 h-3 sm:w-4 sm:h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}

function AudioStage({
  src,
  title,
  durationSeconds,
  relatedPhotoUrl,
  transcript,
  dark,
}: {
  src: string;
  title: string;
  durationSeconds?: number;
  relatedPhotoUrl: string;
  transcript: string;
  dark: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(durationSeconds || 0);
  const [currentTime, setCurrentTime] = useState(0);

  const safeAudio = sanitizeUrl(src);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  return (
    <div className={`space-y-5 p-6 ${dark ? 'bg-[#1D1C19]' : 'bg-[#EFEBE2]'}`}>
      {relatedPhotoUrl && (
        <div className="aspect-[16/9] max-h-60 overflow-hidden bg-[#24231F]">
          <ArchiveImage src={relatedPhotoUrl} alt={title} dark={dark} className="w-full h-full object-cover" />
        </div>
      )}

      {safeAudio ? (
        <div className="space-y-4">
          <audio
            ref={audioRef}
            src={safeAudio}
            preload="metadata"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
            }}
            onTimeUpdate={(e) => {
              const ct = e.currentTarget.currentTime;
              const d = e.currentTarget.duration || duration || 1;
              setCurrentTime(ct);
              setProgress(Math.min(1, ct / d));
            }}
            onEnded={() => setPlaying(false)}
          />
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause recording' : 'Play recording'}
              className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                dark
                  ? 'bg-[#F5F2EC] text-[#1A1916] hover:bg-[#DDD5C7]'
                  : 'bg-[#252525] text-[#F5F2EC] hover:bg-[#3A3834]'
              }`}
            >
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </button>

            <div className="flex-1 flex items-center gap-1 h-14">
              {WAVE_BARS.map((height, idx) => {
                const ratio = idx / (WAVE_BARS.length - 1);
                const active = ratio <= progress;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Jump to ${Math.round(ratio * 100)}%`}
                    onClick={() => {
                      const el = audioRef.current;
                      if (el && (el.duration || duration)) {
                        el.currentTime = ratio * (el.duration || duration);
                      }
                    }}
                    className="flex-1 h-full flex items-center cursor-pointer"
                  >
                    <span
                      style={{ height: `${height}%` }}
                      className={`w-full block transition-colors ${
                        active
                          ? dark
                            ? 'bg-[#D8C5AE]'
                            : 'bg-[#788574]'
                          : dark
                            ? 'bg-[#413E37]'
                            : 'bg-[#CFC8BC]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs tabular-nums opacity-75">
            <span>{formatDuration(currentTime) || '0:00'}</span>
            <span>{formatDuration(duration) || 'Audio recording'}</span>
          </div>
        </div>
      ) : (
        <p className="text-xs opacity-75">No audio source URL attached to this record yet.</p>
      )}

      {transcript && (
        <div className={`pt-4 border-t space-y-1.5 ${dark ? 'border-[#33302A]' : 'border-[#DBD5C9]'}`}>
          <div className="text-[11px] uppercase tracking-[0.1em] opacity-70">Transcript</div>
          <p className="text-sm leading-relaxed whitespace-pre-line">{transcript}</p>
        </div>
      )}
    </div>
  );
}

function ConversationStage({
  convId,
  title,
  dark,
}: {
  convId: string;
  title: string;
  dark: boolean;
}) {
  const [messages, setMessages] = useState<ArchivedMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const msgRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadConversationMessages(convId)
      .then((rows) => {
        if (!active) return;
        setMessages(rows);
        setActiveIndex(0);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not load messages.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [convId]);

  const jumpTo = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(messages.length - 1, nextIdx));
    setActiveIndex(clamped);
    msgRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  if (loading) {
    return (
      <div className={`p-8 text-sm ${dark ? 'bg-[#1D1C19] text-[#A9A295]' : 'bg-[#EFEBE2] text-[#6E675D]'}`}>
        Loading preserved messages for {title}...
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-6 bg-[#F7E8E4] text-[#7D2614] text-xs">{error}</div>
    );
  }
  if (messages.length === 0) {
    return (
      <div className={`p-8 text-sm ${dark ? 'bg-[#1D1C19] text-[#A9A295]' : 'bg-[#EFEBE2] text-[#6E675D]'}`}>
        No individual messages are stored in this thread yet.
      </div>
    );
  }

  const firstSender = messages[0]?.senderName;

  return (
    <div className={`flex flex-col ${dark ? 'bg-[#1B1A17]' : 'bg-[#F0ECE4]'}`}>
      <div
        className={`px-4 py-2.5 border-b flex items-center justify-between gap-3 text-xs ${
          dark ? 'border-[#2E2C27] text-[#BDB6A9]' : 'border-[#DFD9CE] text-[#5C564D]'
        }`}
      >
        <span className="tabular-nums">
          Message {activeIndex + 1} of {messages.length}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => jumpTo(activeIndex - 1)}
            aria-label="Previous message"
            className="inline-flex items-center gap-1 px-2 py-1 border border-current/25 disabled:opacity-35 cursor-pointer"
          >
            <ChevronUp className="w-3.5 h-3.5" /> Prev
          </button>
          <button
            type="button"
            disabled={activeIndex >= messages.length - 1}
            onClick={() => jumpTo(activeIndex + 1)}
            aria-label="Next message"
            className="inline-flex items-center gap-1 px-2 py-1 border border-current/25 disabled:opacity-35 cursor-pointer"
          >
            Next <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4 md:p-5 space-y-3 max-h-[52vh] overflow-y-auto">
        {messages.map((m, idx) => {
          const isRight = m.senderName === firstSender;
          const isSelected = idx === activeIndex;
          const attachUrl = sanitizeUrl(m.attachmentUrl);
          return (
            <div
              key={m.id}
              ref={(el) => {
                msgRefs.current[idx] = el;
              }}
              onClick={() => setActiveIndex(idx)}
              className={`flex ${isRight ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[86%] px-3.5 py-2.5 border text-sm transition-colors ${
                  isSelected
                    ? dark
                      ? 'border-[#C9B39A] bg-[#2B2822] text-[#F5F2EC]'
                      : 'border-[#788574] bg-[#FFFFFF] text-[#252525]'
                    : isRight
                      ? dark
                        ? 'border-[#34322B] bg-[#25241F] text-[#ECE7DD]'
                        : 'border-[#D9D3C7] bg-[#E8EFE7] text-[#252525]'
                      : dark
                        ? 'border-[#2E2C27] bg-[#1F1E1A] text-[#E3DDD2]'
                        : 'border-[#E4E0D8] bg-[#FFFFFF] text-[#252525]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-3 text-[11px] opacity-65 mb-1">
                  <span className="font-medium">{m.senderName}</span>
                  {m.timestampLabel && <span className="tabular-nums">{m.timestampLabel}</span>}
                </div>
                {m.text && <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>}
                {attachUrl && m.attachmentType === 'image' && (
                  <div className="mt-2 max-w-[240px] overflow-hidden">
                    <ArchiveImage src={attachUrl} alt="Message attachment" className="w-full h-auto object-cover" />
                  </div>
                )}
                {sanitizeExternalUrl(attachUrl) && m.attachmentType !== 'image' && (
                  <a
                    href={sanitizeExternalUrl(attachUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-xs underline underline-offset-4"
                  >
                    Open attachment <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {m.reactionLabel && (
                  <div className="mt-1 text-[11px] opacity-70">{m.reactionLabel}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MemoryDetailViewer({
  item,
  allItems,
  manualLinks,
  dark = false,
  isAdmin = false,
  onClose,
  onSelectItem,
  onNavigateSection,
  onHighlightRelated,
  onLinksChanged,
}: MemoryDetailViewerProps) {
  const [connectOpen, setConnectOpen] = useState(false);
  const [targetKey, setTargetKey] = useState('');
  const [linkNote, setLinkNote] = useState('');
  const [linkSaving, setLinkSaving] = useState(false);
  const [linkError, setLinkError] = useState('');
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();

  useEffect(() => {
    setConnectOpen(false);
    setTargetKey('');
    setLinkNote('');
    setLinkError('');
  }, [item?.key]);

  useEffect(() => {
    if (!item) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [item, onClose]);

  const related = useMemo(() => {
    if (!item) return [];
    return getRelatedMemories(item, allItems, manualLinks);
  }, [item, allItems, manualLinks]);

  const connectableOptions = useMemo(() => {
    if (!item) return [];
    const existingKeys = new Set(related.filter((r) => r.source === 'manual').map((r) => r.target.key));
    return allItems.filter((other) => other.key !== item.key && !existingKeys.has(other.key));
  }, [item, allItems, related]);

  if (!item) return null;

  const accessTarget = resolveAccessTarget(item);
  const accessPayload = accessTarget
    ? getPayloadForItem(accessTarget.collection, accessTarget.recordId)
    : null;
  const accessGate = accessPayload ? getGateById(accessPayload.gateId) : null;
  const isLockedPreview = Boolean(
    accessPayload &&
      accessGate &&
      accessPayload.appearance === 'close_preview_only' &&
      !isGateUnlocked(accessGate.id),
  );
  const safeExternal = isLockedPreview ? '' : sanitizeExternalUrl(item.externalUrl);
  const domain = safeExternal ? extractDomain(safeExternal) : '';

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetKey || linkSaving) return;
    setLinkSaving(true);
    setLinkError('');
    try {
      await saveMemoryLink({
        sourceKey: item.key,
        targetKey,
        note: linkNote,
        isPublic: true,
      });
      setConnectOpen(false);
      setTargetKey('');
      setLinkNote('');
      await onLinksChanged?.();
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Could not save connection.');
    } finally {
      setLinkSaving(false);
    }
  };

  const renderPrimaryStage = () => {
    if (item.category === 'conversation' && item.raw.kind === 'conversation') {
      return <ConversationStage convId={item.raw.data.id} title={item.title} dark={dark} />;
    }
    if (item.category === 'video' && item.mediaUrl) {
      return (
        <div className="bg-[#121210] w-full">
          <VideoPlayer src={item.mediaUrl} title={item.title} />
        </div>
      );
    }
    if (item.category === 'audio' && item.raw.kind === 'audio') {
      return (
        <AudioStage
          src={item.raw.data.audioUrl}
          title={item.title}
          durationSeconds={item.raw.data.durationSeconds}
          relatedPhotoUrl={item.raw.data.relatedPhotoUrl}
          transcript={item.raw.data.transcript}
          dark={dark}
        />
      );
    }
    if (item.category === 'photo' && item.mediaUrl) {
      return <PhotoStage src={item.mediaUrl} alt={item.title} dark={dark} />;
    }
    if (item.category === 'music') {
      return (
        <div className={`p-6 md:p-8 flex flex-col sm:flex-row gap-6 items-center ${dark ? 'bg-[#1D1C19]' : 'bg-[#EFEBE2]'}`}>
          <div className="w-44 h-44 sm:w-52 sm:h-52 shrink-0 overflow-hidden bg-[#25241F]">
            <ArchiveImage
              src={item.thumbnailUrl}
              alt={item.title}
              dark={dark}
              fallbackTitle={item.typeLabel}
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="space-y-2 text-center sm:text-left min-w-0">
            <p className="text-[11px] uppercase tracking-[0.12em] opacity-70">{item.typeLabel}</p>
            <h3 className="font-serif text-3xl leading-tight">{item.title}</h3>
            {item.subtitle && <p className="text-sm opacity-80">{item.subtitle}</p>}
            {safeExternal && (
              <a
                href={safeExternal}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
                className={`mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium transition-colors ${
                  dark
                    ? 'bg-[#F5F2EC] text-[#1A1916] hover:bg-[#DDD5C7]'
                    : 'bg-[#252525] text-[#F5F2EC] hover:bg-[#3A3834]'
                }`}
              >
                Open on {domain || 'source'} <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      );
    }
    if (item.thumbnailUrl) {
      return <PhotoStage src={item.thumbnailUrl} alt={item.title} dark={dark} />;
    }
    if (item.category === 'link' || item.category === 'social') {
      return (
        <div className={`p-8 space-y-3 ${dark ? 'bg-[#1D1C19]' : 'bg-[#EFEBE2]'}`}>
          <div className="text-[11px] uppercase tracking-[0.12em] opacity-65">
            {domain || item.platform || 'External reference'}
          </div>
          <p className="font-serif text-2xl leading-snug">{item.title}</p>
          {safeExternal && (
            <a
              href={safeExternal}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              className="inline-flex items-center gap-1.5 text-xs underline underline-offset-4"
            >
              {safeExternal} <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          )}
        </div>
      );
    }
    return (
      <div className={`p-8 md:p-10 space-y-3 ${dark ? 'bg-[#1D1C19]' : 'bg-[#EFEBE2]'}`}>
        <div className="text-[11px] uppercase tracking-[0.12em] opacity-65">{item.typeLabel}</div>
        <p className="font-serif italic text-2xl md:text-3xl leading-snug">
          “{item.title}”
        </p>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#12110F]/70 backdrop-blur-[2px] flex items-stretch md:items-center justify-center md:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-5xl h-dvh md:h-auto md:max-h-[90dvh] overflow-hidden flex flex-col border-0 md:border pb-safe ${
          dark
            ? 'bg-[#171614] text-[#F5F2EC] border-[#302E29]'
            : 'bg-[#FFFFFF] text-[#252525] border-[#E4E0D8]'
        }`}
      >
        {/* Top bar */}
        <div
          className={`px-3.5 sm:px-5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 md:py-3 border-b flex items-center justify-between gap-2.5 shrink-0 ${
            dark ? 'border-[#2E2C27]' : 'border-[#E4E0D8]'
          }`}
        >
          <div className="min-w-0 flex items-center gap-2 text-xs opacity-75">
            <span className="truncate">{item.typeLabel}</span>
            {item.dateLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums whitespace-nowrap">{item.dateLabel}</span>
              </>
            )}
            {item.datePrecision === 'approximate' && (
              <span className="opacity-70 whitespace-nowrap">(approx.)</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onHighlightRelated && (
              <button
                type="button"
                onClick={() => onHighlightRelated(item)}
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] border cursor-pointer transition-colors ${
                  dark
                    ? 'border-[#3E3B33] hover:border-[#F5F2EC]'
                    : 'border-[#D4CEC2] hover:border-[#252525]'
                }`}
              >
                Show on canvas
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close memory viewer"
              className={`min-w-[28px] min-h-[28px] md:min-w-[36px] md:min-h-[36px] flex items-center justify-center cursor-pointer ${
                dark ? 'hover:bg-[#2A2823]' : 'hover:bg-[#F1ECE3]'
              }`}
            >
              <X className="w-3.5 h-3.5 md:w-5 md:h-5" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto touch-scroll grid grid-cols-1 lg:grid-cols-12">
          {/* Left / Main Stage */}
          <div className="lg:col-span-7 flex flex-col min-w-0">
            {(() => {
              const target = resolveAccessTarget(item);
              const inner = (
                <>
                  {renderPrimaryStage()}
                  {item.description && (
                    <div className="p-4 sm:p-6 md:p-7 space-y-1.5 sm:space-y-2 text-center sm:text-left">
                      <h2 className="font-serif text-[14px] sm:text-2xl md:text-3xl leading-tight mobile-safe-text">{item.title}</h2>
                      <p
                        className={`text-[10.5px] md:text-[15px] leading-relaxed whitespace-pre-line ${
                          dark ? 'text-[#D6CFC3]' : 'text-[#43403A]'
                        }`}
                      >
                        {item.description}
                      </p>
                    </div>
                  )}
                  {!item.description && (
                    <div className="p-4 sm:p-6 md:p-7 text-center sm:text-left">
                      <h2 className="font-serif text-[14px] sm:text-2xl md:text-3xl leading-tight mobile-safe-text">{item.title}</h2>
                    </div>
                  )}
                </>
              );
              return target ? (
                <ItemAccessGateShell
                  collection={target.collection}
                  recordId={target.recordId}
                  className="p-3 sm:p-5"
                >
                  {inner}
                </ItemAccessGateShell>
              ) : (
                inner
              );
            })()}
          </div>

          {/* Right / Metadata & Related Memories */}
          <aside
            className={`lg:col-span-5 p-4 sm:p-6 space-y-5 sm:space-y-7 border-t lg:border-t-0 lg:border-l ${
              dark
                ? 'border-[#2E2C27] bg-[#141311]'
                : 'border-[#E4E0D8] bg-[#FAF8F4]'
            }`}
          >
            {/* Accession Metadata List */}
            <dl className="divide-y divide-current/10 text-xs">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="opacity-65">Category</dt>
                <dd className="text-right font-medium">{item.typeLabel}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="opacity-65">Original date</dt>
                <dd className="text-right tabular-nums">
                  {item.dateLabel || 'Date unknown'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="opacity-65">Source</dt>
                <dd className="text-right">{item.sourceLabel}</dd>
              </div>
              {item.contributor && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="opacity-65">Contributor</dt>
                  <dd className="text-right">{item.contributor}</dd>
                </div>
              )}
              {item.location && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="opacity-65 inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Place
                  </dt>
                  <dd className="text-right">{item.location}</dd>
                </div>
              )}
              {item.people.length > 0 && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="opacity-65 inline-flex items-center gap-1 shrink-0">
                    <Users className="w-3 h-3" /> People
                  </dt>
                  <dd className="text-right">{item.people.join(', ')}</dd>
                </div>
              )}
              {typeof item.messageCount === 'number' && item.messageCount > 0 && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="opacity-65">Messages</dt>
                  <dd className="text-right tabular-nums">{item.messageCount}</dd>
                </div>
              )}
              {item.durationSeconds ? (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="opacity-65">Duration</dt>
                  <dd className="text-right tabular-nums">{formatDuration(item.durationSeconds)}</dd>
                </div>
              ) : null}
              {safeExternal && !isLockedPreview && (
                <div className="py-2.5 flex justify-between gap-4 items-center">
                  <dt className="opacity-65">Original URL</dt>
                  <dd>
                    <a
                      href={safeExternal}
                      target="_blank"
                      rel="noopener noreferrer"
                      referrerPolicy="no-referrer"
                      className="inline-flex items-center gap-1 underline underline-offset-4"
                    >
                      {domain || 'Open link'} <ExternalLink className="w-3 h-3" />
                    </a>
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-wrap justify-center sm:justify-start gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateSection(item.targetSection);
                }}
                className={`px-3.5 py-2 text-xs border cursor-pointer transition-colors ${
                  dark
                    ? 'border-[#3E3B33] hover:border-[#F5F2EC]'
                    : 'border-[#CBC4B6] hover:border-[#252525]'
                }`}
              >
                Open full collection
              </button>
            </div>

            {/* Related Memories */}
            <div className="pt-5 border-t border-current/10 space-y-3">
              <div className="flex items-center justify-center sm:justify-between gap-2 text-center sm:text-left">
                <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] opacity-75">
                  Related Memories ({related.length})
                </h3>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setConnectOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] underline underline-offset-4 cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" /> {connectOpen ? 'Cancel' : 'Connect'}
                  </button>
                )}
              </div>

              {isAdmin && connectOpen && (
                <form
                  onSubmit={handleSaveLink}
                  className={`p-3 border space-y-2 text-xs ${
                    dark ? 'border-[#35322C] bg-[#1C1B18]' : 'border-[#DDD6C9] bg-[#FFFFFF]'
                  }`}
                >
                  <select
                    required
                    value={targetKey}
                    onChange={(e) => setTargetKey(e.target.value)}
                    className={`w-full px-2.5 py-2 border text-xs ${
                      dark
                        ? 'bg-[#141311] border-[#35322C] text-[#F5F2EC]'
                        : 'bg-[#F5F2EC] border-[#D8D1C6] text-[#252525]'
                    }`}
                  >
                    <option value="">Choose a memory to connect...</option>
                    {connectableOptions.slice(0, 120).map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.typeLabel} — {opt.title}
                      </option>
                    ))}
                  </select>
                  <input
                    value={linkNote}
                    onChange={(e) => setLinkNote(e.target.value)}
                    maxLength={300}
                    placeholder="Why are these connected? (optional)"
                    className={`w-full px-2.5 py-2 border text-xs ${
                      dark
                        ? 'bg-[#141311] border-[#35322C] text-[#F5F2EC]'
                        : 'bg-[#F5F2EC] border-[#D8D1C6] text-[#252525]'
                    }`}
                  />
                  {linkError && <p className="text-[11px] text-[#B84A32]">{linkError}</p>}
                  <button
                    type="submit"
                    disabled={linkSaving || !targetKey}
                    className={`w-full py-2 text-xs font-medium cursor-pointer disabled:opacity-50 ${
                      dark ? 'bg-[#F5F2EC] text-[#141311]' : 'bg-[#252525] text-[#F5F2EC]'
                    }`}
                  >
                    {linkSaving ? 'Connecting...' : 'Save connection'}
                  </button>
                </form>
              )}

              {related.length === 0 ? (
                <p className="text-xs opacity-65 leading-relaxed text-center sm:text-left">
                  No verified connections recorded for this memory yet. Connections appear when records share an exact person, place, date, conversation reference, or curator link.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {related.map((rel) => (
                    <div
                      key={`${rel.source}:${rel.target.key}`}
                      className={`flex items-center gap-3 p-2 border transition-colors ${
                        dark
                          ? 'border-[#2E2C27] bg-[#191815] hover:border-[#788574]'
                          : 'border-[#E4E0D8] bg-[#FFFFFF] hover:border-[#788574]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectItem(rel.target)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="w-12 h-12 shrink-0 overflow-hidden bg-[#2A2823]/15">
                          {rel.target.thumbnailUrl ? (
                            <ArchiveImage
                              src={rel.target.thumbnailUrl}
                              alt={rel.target.title}
                              dark={dark}
                              className="w-full h-full object-cover object-top"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] opacity-65 px-1 text-center">
                              {rel.target.category.slice(0, 4)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-serif text-base leading-tight truncate">
                            {rel.target.title}
                          </div>
                          <div className="text-[11px] opacity-65 truncate">
                            {rel.reason}
                          </div>
                        </div>
                      </button>
                      {isAdmin && rel.source === 'manual' && rel.linkId && (
                        <button
                          type="button"
                          aria-label={`Disconnect ${rel.target.title}`}
                          onClick={async () => {
                            await deleteMemoryLink(rel.linkId!);
                            await onLinksChanged?.();
                          }}
                          className="p-1.5 text-[#9A3412] opacity-75 hover:opacity-100 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
