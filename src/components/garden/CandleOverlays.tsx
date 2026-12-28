import { AnimatePresence, motion } from 'framer-motion';
import { Flame, X } from 'lucide-react';
import { CandlePreviewCanvas } from './CandlePreviewCanvas';
import {
  CANDLE_MESSAGE_MAX_LEN,
  CANDLE_NAME_MAX_LEN,
  CANDLE_TERRACE_INSCRIPTION,
  CANDLE_TITLE_MAX_LEN,
  formatCandleDate,
  getCandleHolderById,
  getVisibleCandleHolders,
  resolveCandleVariety,
} from '../../lib/candleCatalog';
import { formatContributor } from '../../lib/memorialService';
import type { CandleVarietyConfig, MemorialCandle } from '../../types/memorial';

interface CandleSelectModalProps {
  open: boolean;
  varieties: CandleVarietyConfig[];
  selectedType: string;
  onSelectType: (id: string) => void;
  onClose: () => void;
  onContinue: () => void;
}

export function CandleSelectModal({
  open,
  varieties,
  selectedType,
  onSelectType,
  onClose,
  onContinue,
}: CandleSelectModalProps) {
  const enabled = varieties.filter((v) => v.enabled !== false);
  const current = resolveCandleVariety(selectedType, enabled);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#1B1D1B]/65 flex items-end sm:items-center justify-center p-2 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="candle-select-title"
            className="w-full max-w-2xl bg-[#F5F1E9] border border-[#D8D1C6] max-h-[92dvh] overflow-y-auto"
          >
            <div className="px-5 py-4 border-b border-[#D8D1C6] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#6E5B4A]">
                  Step 1 of 3 · Place of Remembrance
                </p>
                <h2 id="candle-select-title" className="font-serif text-2xl leading-tight text-[#232323]">
                  Select a candle
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close candle selection"
                className="p-2 hover:bg-[#E7E0D3] cursor-pointer text-[#4A4640]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5 space-y-2.5">
                <CandlePreviewCanvas variety={current} className="h-[220px] sm:h-[255px]" />
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-serif text-xl text-[#232323]">{current.label}</h3>
                    <span className="text-[11px] capitalize text-[#685545]">
                      {current.holderStyle} holder
                    </span>
                  </div>
                  <p className="text-xs text-[#4A4640] leading-relaxed">{current.description}</p>
                  <p className="text-[11px] text-[#6B645A] tabular-nums pt-0.5">
                    {current.heightCm.toFixed(1)} cm tall · {current.diameterCm.toFixed(1)} cm diameter
                  </p>
                </div>
              </div>

              <div className="md:col-span-7 flex flex-col justify-between gap-5">
                <div className="space-y-2.5">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5B4A]">
                    Natural wax varieties
                  </p>
                  <div className="space-y-2">
                    {enabled.map((v) => {
                      const active = v.id === current.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => onSelectType(v.id)}
                          className={`w-full p-3 border text-left transition-colors cursor-pointer flex items-center gap-3 ${
                            active
                              ? 'border-[#6E5B4A] bg-[#EFE9DD]'
                              : 'border-[#D8D1C6] bg-[#FAF7F2] hover:bg-[#EFEAE0]'
                          }`}
                        >
                          <span
                            className="w-6 h-9 shrink-0 border border-[#6E5B4A]/35"
                            style={{ backgroundColor: v.waxHex }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-serif text-base text-[#232323]">{v.label}</span>
                              <span className="text-[11px] text-[#6B645A] capitalize shrink-0">
                                {v.holderStyle}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#5E584F] line-clamp-1">{v.description}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#D8D1C6] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-2 text-xs text-[#5E584F] hover:text-[#232323] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={onContinue}
                    className="px-5 py-2.5 bg-[#5E4A36] text-[#F5F1E9] text-sm font-medium hover:bg-[#4B3A2A] cursor-pointer inline-flex items-center gap-2"
                  >
                    <Flame className="w-4 h-4" strokeWidth={1.6} />
                    <span>Choose holder</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface CandleDedicateModalProps {
  open: boolean;
  variety: CandleVarietyConfig;
  holderId: string | null;
  title: string;
  message: string;
  contributorName: string;
  isAnonymous: boolean;
  isPrivate: boolean;
  consentGiven: boolean;
  submitting: boolean;
  errorMsg: string;
  onChangeTitle: (v: string) => void;
  onChangeMessage: (v: string) => void;
  onChangeName: (v: string) => void;
  onChangeAnonymous: (v: boolean) => void;
  onChangePrivate: (v: boolean) => void;
  onChangeConsent: (v: boolean) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function CandleDedicateModal({
  open,
  variety,
  holderId,
  title,
  message,
  contributorName,
  isAnonymous,
  isPrivate,
  consentGiven,
  submitting,
  errorMsg,
  onChangeTitle,
  onChangeMessage,
  onChangeName,
  onChangeAnonymous,
  onChangePrivate,
  onChangeConsent,
  onBack,
  onSubmit,
}: CandleDedicateModalProps) {
  const holder = holderId ? getCandleHolderById(holderId) : undefined;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onBack}
          className="fixed inset-0 z-50 bg-[#1B1D1B]/65 flex items-end sm:items-center justify-center p-2 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="candle-dedicate-title"
            className="w-full max-w-lg bg-[#F5F1E9] border border-[#D8D1C6] max-h-[92dvh] overflow-y-auto"
          >
            <div className="px-5 py-4 border-b border-[#D8D1C6] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#6E5B4A]">
                  Step 3 of 3
                </p>
                <h2 id="candle-dedicate-title" className="font-serif text-2xl leading-tight text-[#232323]">
                  Light this candle
                </h2>
                <p className="text-xs text-[#635D54] mt-0.5">
                  {variety.label}
                  {holder ? ` · Holder ${holder.slotNumber}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to holder selection"
                className="p-2 hover:bg-[#E7E0D3] cursor-pointer text-[#4A4640]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="p-5 space-y-4">
              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span>Your name (optional)</span>
                <input
                  value={contributorName}
                  onChange={(e) => onChangeName(e.target.value)}
                  disabled={isAnonymous}
                  maxLength={CANDLE_NAME_MAX_LEN}
                  placeholder="Leave blank to keep quiet"
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm disabled:opacity-50"
                />
              </label>

              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span>Short dedication heading (optional)</span>
                <input
                  value={title}
                  onChange={(e) => onChangeTitle(e.target.value)}
                  maxLength={CANDLE_TITLE_MAX_LEN}
                  placeholder="e.g. Always in our thoughts"
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="block space-y-1 text-xs text-[#5E584F]">
                <span className="flex items-center justify-between">
                  <span>Remembrance note (optional)</span>
                  <span className="tabular-nums text-[11px] text-[#7A7266]">
                    {message.length}/{CANDLE_MESSAGE_MAX_LEN}
                  </span>
                </span>
                <textarea
                  value={message}
                  onChange={(e) => onChangeMessage(e.target.value)}
                  rows={3}
                  maxLength={CANDLE_MESSAGE_MAX_LEN}
                  placeholder="A quiet message kept beside this candle."
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                />
              </label>

              <div className="space-y-2 pt-2 border-t border-[#D8D1C6]">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => onChangeAnonymous(e.target.checked)}
                    className="accent-[#5E4A36]"
                  />
                  <span>Light anonymously</span>
                </label>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => onChangePrivate(e.target.checked)}
                    className="accent-[#5E4A36]"
                  />
                  <span>Keep dedication private (caretaker only)</span>
                </label>
                <label className="flex items-start gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => onChangeConsent(e.target.checked)}
                    className="mt-0.5 accent-[#5E4A36]"
                  />
                  <span>
                    I understand this candle will appear locally to me right away and awaits review before appearing to all visitors.
                  </span>
                </label>
              </div>

              {errorMsg && <p className="text-xs text-[#8C2D19]">{errorMsg}</p>}

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onBack}
                  className="px-3 py-2 text-xs text-[#5E584F] hover:text-[#232323] cursor-pointer"
                >
                  Change holder
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-[#5E4A36] text-[#F5F1E9] text-sm font-medium hover:bg-[#4B3A2A] disabled:opacity-50 cursor-pointer inline-flex items-center gap-2"
                >
                  <Flame className="w-4 h-4" strokeWidth={1.6} />
                  <span>{submitting ? 'Lighting...' : 'Light candle'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface CandleInspectCardProps {
  candle: MemorialCandle | null;
  varieties: CandleVarietyConfig[];
  onClose: () => void;
}

export function CandleInspectCard({ candle, varieties, onClose }: CandleInspectCardProps) {
  const variety = candle ? resolveCandleVariety(candle.candleType, varieties) : null;
  const holder = candle ? getCandleHolderById(candle.holderId) : undefined;

  return (
    <AnimatePresence>
      {candle && variety && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          className="absolute top-3 left-3 z-20 w-[calc(100%-1.5rem)] max-w-sm bg-[#FAF7F2] border border-[#D8D1C6] p-4 shadow-sm space-y-2.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5B4A]">
                {variety.label} candle
                {holder ? ` · Holder ${holder.slotNumber}` : ''}
              </p>
              <h3 className="font-serif text-lg text-[#232323] leading-snug break-words mt-0.5">
                {candle.dedicationTitle || 'Lit in remembrance'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close candle note"
              className="p-1 text-[#5E584F] hover:text-[#232323] hover:bg-[#ECE5DA] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {candle.isLocalPending && (
            <p className="text-[11px] text-[#7A542A] bg-[#F4EAD8] border border-[#DEC9A6] px-2.5 py-1.5">
              Awaiting review — visible only to you right now.
            </p>
          )}

          {candle.memoryMessage && (
            <p className="text-xs text-[#4A4640] leading-relaxed whitespace-pre-line break-words">
              {candle.memoryMessage}
            </p>
          )}

          <div className="pt-2 border-t border-[#E4DDD1] flex items-center justify-between gap-2 text-[11px] text-[#685545]">
            <span>
              Lit {formatCandleDate(candle.litAt || candle.createdAt)}
              {' · '}
              {formatContributor(candle.contributorName, candle.isAnonymous)}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="text-[#5E4A36] font-medium hover:underline cursor-pointer shrink-0"
            >
              Close
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface CandleTerraceFallback2DProps {
  candles: MemorialCandle[];
  lockedHolderIds: ReadonlySet<string>;
  varieties: CandleVarietyConfig[];
  selectHolderMode: boolean;
  selectedHolderId: string | null;
  onSelectHolder: (holderId: string) => void;
  onInspectCandle: (candle: MemorialCandle) => void;
}

/**
 * Respectful 2D SVG Candle Remembrance Terrace view shown automatically when WebGL is unavailable.
 * Lets visitors inspect lit candles or choose any open stone holder cleanly.
 */
export function CandleTerraceFallback2D({
  candles,
  lockedHolderIds,
  varieties,
  selectHolderMode,
  selectedHolderId,
  onSelectHolder,
  onInspectCandle,
}: CandleTerraceFallback2DProps) {
  const occupiedIds = new Set<string>(lockedHolderIds);
  const candleByHolder = new Map<string, MemorialCandle>();
  for (const c of candles) {
    occupiedIds.add(c.holderId);
    candleByHolder.set(c.holderId, c);
  }
  const visibleHolders = getVisibleCandleHolders(occupiedIds);

  return (
    <div className="w-full h-full bg-[#E8E2D7] flex flex-col items-center justify-center p-4 overflow-hidden">
      <div className="text-center mb-3 space-y-0.5">
        <p className="font-serif text-sm tracking-[0.14em] text-[#232323]">
          {CANDLE_TERRACE_INSCRIPTION.title}
        </p>
        <p className="font-serif italic text-xs text-[#685545]">
          {CANDLE_TERRACE_INSCRIPTION.subtitle}
        </p>
      </div>

      <svg
        viewBox="-4.6 -4.8 9.2 5.4"
        className="w-full max-w-2xl h-auto max-h-[300px]"
        role="img"
        aria-label="Candle Remembrance Terrace holder map"
      >
        {/* Curved limestone platform backdrop */}
        <path
          d="M -4.2 -0.2 A 4.2 4.2 0 0 1 4.2 -0.2 L 3.8 0.35 L -3.8 0.35 Z"
          fill="#C5BEB0"
          stroke="#9E9688"
          strokeWidth="0.06"
        />
        {/* Sheltering stone wall arc */}
        <path
          d="M -3.9 -2.5 A 4.4 4.4 0 0 1 3.9 -2.5"
          fill="none"
          stroke="#7E786E"
          strokeWidth="0.28"
          strokeLinecap="round"
        />
        {/* Upper granite tier */}
        <path
          d="M -3.15 -2.05 A 3.76 3.76 0 0 1 3.15 -2.05"
          fill="none"
          stroke="#3E3B36"
          strokeWidth="0.46"
          strokeLinecap="round"
        />
        {/* Lower granite tier */}
        <path
          d="M -2.5 -1.78 A 3.08 3.08 0 0 1 2.5 -1.78"
          fill="none"
          stroke="#2E2C29"
          strokeWidth="0.46"
          strokeLinecap="round"
        />

        {visibleHolders.map((h) => {
          const candle = candleByHolder.get(h.id);
          const isLocked = lockedHolderIds.has(h.id) && !candle;
          const isSelected = selectedHolderId === h.id;
          const variety = candle ? resolveCandleVariety(candle.candleType, varieties) : null;
          const x = h.localX;
          const y = h.localZ;

          return (
            <g
              key={h.id}
              transform={`translate(${x}, ${y})`}
              className={candle || (selectHolderMode && !isLocked) ? 'cursor-pointer' : ''}
              onClick={() => {
                if (candle && !selectHolderMode) {
                  onInspectCandle(candle);
                } else if (selectHolderMode && !candle && !isLocked) {
                  onSelectHolder(h.id);
                }
              }}
            >
              <circle
                r={isSelected ? 0.24 : 0.19}
                fill={
                  candle
                    ? variety?.waxHex || '#F2EFE6'
                    : isLocked
                      ? '#6D6860'
                      : isSelected
                        ? '#F4B860'
                        : '#9A9386'
                }
                stroke={
                  candle
                    ? '#F0B65A'
                    : selectHolderMode && !isLocked
                      ? '#F4B860'
                      : '#4D4942'
                }
                strokeWidth={selectHolderMode && !candle && !isLocked ? 0.045 : 0.025}
              />
              {candle && (
                <>
                  <circle r="0.09" fill="#FFDC88" />
                  <circle r="0.04" fill="#FFF9E0" />
                </>
              )}
            </g>
          );
        })}
      </svg>
      <p className="text-[11px] text-[#5E584F] mt-2">
        {selectHolderMode
          ? 'Tap any highlighted open holder on the curved granite ledge.'
          : 'Tap any lit candle to read its remembrance note.'}
      </p>
    </div>
  );
}
