import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Maximize2, Minimize2, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { MediaInput } from './MediaInput';
import { QUILT_TEXTURES } from '../lib/defaults';
import { formatContributor, formatTimestamp, submitQuiltTile } from '../lib/memorialService';
import type {
  QuiltIllustrationKey,
  QuiltTextureTheme,
  QuiltTile,
  QuiltTileType,
} from '../types/memorial';

interface QuiltSectionProps {
  tiles: QuiltTile[];
}

const COLS = 8;
const ROWS = 6;
const TOTAL_SLOTS = COLS * ROWS; // 48 primary display patches (indices 0-47)

function PatchIllustration({
  kind,
  className = 'w-8 h-8',
}: {
  kind: QuiltIllustrationKey;
  className?: string;
}) {
  if (kind === 'none') return null;
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.3}
      className={className}
      aria-hidden="true"
    >
      {kind === 'leaf' && (
        <>
          <path d="M9 31C9 16 19 9 31 9C31 21 24 31 9 31Z" />
          <path d="M9 31L27 13" />
        </>
      )}
      {kind === 'horizon' && (
        <>
          <path d="M4 26H36" />
          <path d="M12 26A8 8 0 0 1 28 26" />
          <path d="M8 31H32" />
        </>
      )}
      {kind === 'wave' && (
        <>
          <path d="M4 18C9 12 15 24 20 18C25 12 31 24 36 18" />
          <path d="M4 26C9 20 15 32 20 26C25 20 31 32 36 26" />
        </>
      )}
      {kind === 'branch' && (
        <>
          <path d="M8 33L31 8" />
          <path d="M16 25C12 21 12 16 14 14" />
          <path d="M22 18C26 20 29 20 32 18" />
        </>
      )}
      {kind === 'compass' && (
        <>
          <circle cx="20" cy="20" r="13" />
          <path d="M20 9L23 20L20 31L17 20L20 9Z" />
        </>
      )}
      {kind === 'star' && (
        <path d="M20 6L22.5 17.5L34 20L22.5 22.5L20 34L17.5 22.5L6 20L17.5 17.5L20 6Z" />
      )}
    </svg>
  );
}

export function QuiltSection({ tiles }: QuiltSectionProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [fullscreen, setFullscreen] = useState(false);
  const [contributorFilter, setContributorFilter] = useState('');
  const [selectedTile, setSelectedTile] = useState<QuiltTile | null>(null);
  const [composerSlot, setComposerSlot] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Composer state
  const [tileType, setTileType] = useState<QuiltTileType>('memory');
  const [title, setTitle] = useState('');
  const [memoryText, setMemoryText] = useState('');
  const [meaningfulWord, setMeaningfulWord] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [textureTheme, setTextureTheme] = useState<QuiltTextureTheme>('cream');
  const [illustrationKey, setIllustrationKey] = useState<QuiltIllustrationKey>('leaf');
  const [isPrivate, setIsPrivate] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const tilesBySlot = useMemo(() => {
    const map = new Map<number, QuiltTile>();
    tiles.forEach((t) => map.set(t.slotIndex, t));
    return map;
  }, [tiles]);

  const filterTerm = contributorFilter.trim().toLowerCase();

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleToggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      try {
        await containerRef.current.requestFullscreen();
        setFullscreen(true);
      } catch {
        setFullscreen((f) => !f);
      }
    } else {
      await document.exitFullscreen().catch(() => {});
      setFullscreen(false);
    }
  };

  const handleOpenComposer = (slot: number) => {
    setComposerSlot(slot);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (composerSlot === null) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (!consentGiven) {
      setErrorMsg('Please confirm consent before adding your square.');
      return;
    }
    if (!title.trim() && !memoryText.trim() && !meaningfulWord.trim() && !mediaUrl.trim()) {
      setErrorMsg('Please add a word, memory, title, or photograph for your patch.');
      return;
    }
    setSubmitting(true);
    try {
      await submitQuiltTile({
        slotIndex: composerSlot,
        tileType,
        title,
        memoryText,
        meaningfulWord,
        contributorName,
        isAnonymous,
        mediaUrl,
        textureTheme,
        illustrationKey: tileType === 'illustration' ? illustrationKey : 'none',
        isPrivate,
        consentGiven,
      });
      setSuccessMsg(
        isPrivate
          ? 'Saved privately for the curator. It will not join the public quilt.'
          : 'Your patch has been submitted for moderation. Once approved, it will join the collective quilt.',
      );
      setTitle('');
      setMemoryText('');
      setMeaningfulWord('');
      setMediaUrl('');
      setConsentGiven(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit quilt tile.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewTheme = QUILT_TEXTURES[textureTheme];

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl mx-auto lg:mx-0">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Section 04 · Collaborative installation
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              The Quilt of Memories
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Separate patches written in different hands, gathered side by side on one cloth.
            </p>
          </div>
          <p className="text-[11px] sm:text-xs text-[#5E584F] tabular-nums">
            {tiles.length} of {TOTAL_SLOTS} primary patches filled · Tap any open square to contribute
          </p>
        </div>
      </section>

      <section
        ref={containerRef}
        className={`max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-6 sm:py-10 space-y-4 sm:space-y-6 ${
          fullscreen ? 'bg-[#F5F1E9] overflow-auto' : ''
        }`}
      >
        {/* Canvas Toolbar */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center sm:justify-between gap-3 sm:gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, z - 0.15))}
              aria-label="Zoom out quilt"
              className="min-w-[24px] sm:min-w-[40px] min-h-[24px] sm:min-h-[40px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] hover:border-[#232323] cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-xs tabular-nums w-11 text-center text-[#5E584F]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.1, z + 0.15))}
              aria-label="Zoom in quilt"
              className="min-w-[24px] sm:min-w-[40px] min-h-[24px] sm:min-h-[40px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] hover:border-[#232323] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset quilt view"
              className="min-w-[24px] sm:min-w-[40px] min-h-[24px] sm:min-h-[40px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] hover:border-[#232323] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="inline-flex items-center gap-1.5 px-3 min-h-[24px] sm:min-h-[40px] border border-[#D8D1C6] bg-[#FAF7F2] text-xs hover:border-[#232323] cursor-pointer"
            >
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span>
            </button>
          </div>
          <input
            value={contributorFilter}
            onChange={(e) => setContributorFilter(e.target.value)}
            placeholder="Highlight contributor..."
            className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323] w-full sm:w-56"
          />
        </div>

        {/* Interactive Patchwork Linen Canvas */}
        <div
          className="quilt-linen border border-[#D8D1C6] overflow-hidden relative min-h-[460px] p-4 sm:p-8 cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            setDragging(true);
            setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
          }}
          onPointerUp={() => setDragging(false)}
          onPointerLeave={() => setDragging(false)}
        >
          <div
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transformOrigin: 'center center',
              transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-8 gap-2 sm:gap-3 max-w-[1120px] mx-auto"
          >
            {Array.from({ length: TOTAL_SLOTS }).map((_, idx) => {
              const tile = tilesBySlot.get(idx);
              if (!tile) {
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleOpenComposer(idx)}
                    aria-label={`Select open quilt square ${idx + 1}`}
                    className="aspect-square border border-dashed border-[#CEC5B6] bg-[#F5F1E9]/70 hover:bg-[#FAF7F2] hover:border-[#617565] transition-colors flex items-center justify-center group cursor-pointer"
                  >
                    <Plus
                      className="w-3.5 h-3.5 text-[#B8B3AA] group-hover:text-[#617565] transition-colors"
                      strokeWidth={1.4}
                    />
                  </button>
                );
              }

              const theme = QUILT_TEXTURES[tile.textureTheme] || QUILT_TEXTURES.cream;
              const dimmed =
                filterTerm.length > 0 &&
                !formatContributor(tile.contributorName, tile.isAnonymous)
                  .toLowerCase()
                  .includes(filterTerm);

              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => setSelectedTile(tile)}
                  className={`aspect-square border ${theme.border} ${theme.bg} ${theme.fg} relative overflow-hidden p-2.5 flex flex-col items-center justify-center text-center transition-all hover:scale-[1.03] cursor-pointer ${
                    dimmed ? 'opacity-25' : 'opacity-100'
                  }`}
                >
                  {tile.tileType === 'photo' && tile.mediaUrl ? (
                    <ArchiveImage
                      src={tile.mediaUrl}
                      alt={tile.title || 'Quilt photo patch'}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : tile.tileType === 'word' ? (
                    <span className="font-serif text-sm sm:text-base leading-tight">
                      {tile.meaningfulWord || tile.title}
                    </span>
                  ) : tile.tileType === 'illustration' ? (
                    <PatchIllustration kind={tile.illustrationKey} className="w-8 h-8 opacity-85" />
                  ) : tile.tileType === 'handwritten' ? (
                    <span className="font-serif italic text-xs sm:text-sm leading-snug line-clamp-3">
                      {tile.memoryText || tile.title}
                    </span>
                  ) : (
                    <span className="text-[10px] sm:text-xs leading-snug line-clamp-3">
                      {tile.title || tile.memoryText}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Open Patch Composer Modal */}
      <AnimatePresence>
        {composerSlot !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setComposerSlot(null)}
            className="fixed inset-0 z-50 bg-[#181816]/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-[#F5F1E9] border border-[#D8D1C6] max-h-[92dvh] overflow-y-auto touch-scroll pb-safe"
            >
              <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#D8D1C6] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-serif text-2xl sm:text-3xl leading-tight">Compose patch #{composerSlot + 1}</h2>
                  <p className="text-xs text-[#635D54] mt-0.5">
                    Joins the collective quilt once approved by the curator.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerSlot(null)}
                  aria-label="Close patch composer"
                  className="min-w-[26px] sm:min-w-[44px] min-h-[26px] sm:min-h-[44px] flex items-center justify-center shrink-0 hover:bg-[#E9E1D5] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5">
                {/* Live Patch Preview */}
                <div className="flex flex-col sm:flex-row items-center gap-6 p-4 border border-[#E4DDD1] bg-[#FAF7F2]">
                  <div
                    className={`w-32 h-32 shrink-0 border ${previewTheme.border} ${previewTheme.bg} ${previewTheme.fg} flex flex-col items-center justify-center p-3 text-center relative overflow-hidden`}
                  >
                    {tileType === 'photo' && mediaUrl ? (
                      <ArchiveImage src={mediaUrl} alt="Patch preview" className="w-full h-full object-cover absolute inset-0" />
                    ) : tileType === 'word' ? (
                      <span className="font-serif text-xl">{meaningfulWord || 'Remember'}</span>
                    ) : tileType === 'illustration' ? (
                      <PatchIllustration kind={illustrationKey} className="w-12 h-12" />
                    ) : (
                      <span className={`text-xs line-clamp-4 ${tileType === 'handwritten' ? 'font-serif italic text-sm' : ''}`}>
                        {memoryText || title || 'Your patch'}
                      </span>
                    )}
                  </div>
                  <div className="space-y-3 flex-1 w-full">
                    <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                      {(['memory', 'word', 'handwritten', 'illustration', 'photo'] as QuiltTileType[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTileType(t)}
                          className={`px-3 py-1 text-xs capitalize cursor-pointer ${
                            tileType === t
                              ? 'bg-[#232323] text-[#F5F1E9]'
                              : 'border border-[#D8D1C6] text-[#5E584F]'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                      {(Object.keys(QUILT_TEXTURES) as QuiltTextureTheme[]).map((themeKey) => (
                        <button
                          key={themeKey}
                          type="button"
                          onClick={() => setTextureTheme(themeKey)}
                          title={QUILT_TEXTURES[themeKey].label}
                          className={`w-6 h-6 border cursor-pointer ${QUILT_TEXTURES[themeKey].bg} ${
                            textureTheme === themeKey ? 'ring-2 ring-[#232323] ring-offset-1' : 'border-[#B8B3AA]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {tileType === 'illustration' && (
                  <div className="flex flex-wrap gap-2">
                    {(['leaf', 'horizon', 'wave', 'branch', 'compass', 'star'] as QuiltIllustrationKey[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setIllustrationKey(k)}
                        className={`p-2 border capitalize text-xs flex items-center gap-1.5 cursor-pointer ${
                          illustrationKey === k ? 'border-[#232323] bg-[#E9E1D5]' : 'border-[#D8D1C6]'
                        }`}
                      >
                        <PatchIllustration kind={k} className="w-5 h-5" />
                        <span>{k}</span>
                      </button>
                    ))}
                  </div>
                )}

                {tileType === 'word' && (
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Meaningful word</span>
                    <input
                      value={meaningfulWord}
                      onChange={(e) => setMeaningfulWord(e.target.value)}
                      maxLength={40}
                      placeholder="One word that stays with you"
                      className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                    />
                  </label>
                )}

                {tileType === 'photo' && (
                  <MediaInput
                    label="Photograph"
                    value={mediaUrl}
                    onChange={setMediaUrl}
                    kind="image"
                    folder="quilt"
                  />
                )}

                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Patch title</span>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={100}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                  />
                </label>

                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Memory text</span>
                  <textarea
                    value={memoryText}
                    onChange={(e) => setMemoryText(e.target.value)}
                    rows={3}
                    maxLength={800}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Your name (optional)</span>
                    <input
                      value={contributorName}
                      onChange={(e) => setContributorName(e.target.value)}
                      disabled={isAnonymous}
                      maxLength={100}
                      className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm disabled:opacity-50"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs pb-2.5 cursor-pointer">
                    <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} className="accent-[#617565]" />
                    <span>Contribute anonymously</span>
                  </label>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#D8D1C6]">
                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} className="mt-0.5 accent-[#617565]" />
                    <span>Keep private (curator only)</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <input type="checkbox" checked={consentGiven} onChange={(e) => setConsentGiven(e.target.checked)} className="mt-0.5 accent-[#617565]" />
                    <span>I consent to preserving this patch and understand it awaits moderation before public display.</span>
                  </label>
                </div>

                {errorMsg && <p className="text-xs text-[#8C2D19]">{errorMsg}</p>}
                {successMsg && <p className="text-xs text-[#3C5741]">{successMsg}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 bg-[#232323] text-[#F5F1E9] text-sm font-medium hover:bg-[#3A3834] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit quilt patch'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Selected Approved Patch Viewer */}
      <AnimatePresence>
        {selectedTile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedTile(null)}
            className="fixed inset-0 z-50 bg-[#181816]/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-[#F5F1E9] border border-[#D8D1C6] p-5 sm:p-7 space-y-5 max-h-[90dvh] overflow-y-auto touch-scroll pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center sm:text-left"
            >
              <div className="relative flex items-start justify-center sm:justify-between gap-3 px-8 sm:px-0">
                <div className="min-w-0">
                  <p className="text-xs text-[#6E5B4A] tabular-nums">
                    Patch #{selectedTile.slotIndex + 1} · {formatTimestamp(selectedTile.createdAt)}
                  </p>
                  <h3 className="font-serif text-2xl sm:text-3xl mt-1 break-words">
                    {selectedTile.title || selectedTile.meaningfulWord || 'Shared patch'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTile(null)}
                  aria-label="Close patch viewer"
                  className="absolute right-0 top-0 sm:static min-w-[26px] sm:min-w-[44px] min-h-[26px] sm:min-h-[44px] flex items-center justify-center shrink-0 hover:bg-[#E9E1D5] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {selectedTile.mediaUrl && (
                <div className="aspect-[4/3] overflow-hidden border border-[#D8D1C6]">
                  <ArchiveImage src={selectedTile.mediaUrl} alt={selectedTile.title} className="w-full h-full object-cover" />
                </div>
              )}
              {selectedTile.tileType === 'illustration' && (
                <div className="py-6 flex justify-center bg-[#EDE6DA] text-[#617565]">
                  <PatchIllustration kind={selectedTile.illustrationKey} className="w-16 h-16" />
                </div>
              )}
              {selectedTile.memoryText && (
                <p className={`text-sm text-[#3F3B35] leading-relaxed whitespace-pre-line ${selectedTile.tileType === 'handwritten' ? 'font-serif italic text-lg' : ''}`}>
                  {selectedTile.memoryText}
                </p>
              )}
              <p className="text-xs text-[#685545] pt-3 border-t border-[#E4DDD1]">
                {formatContributor(selectedTile.contributorName, selectedTile.isAnonymous)}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
