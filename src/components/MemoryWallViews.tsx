import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  Lock,
  MessageSquare,
  Music2,
  Play,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { useAccessGate } from '../context/AccessGateContext';
import {
  extractDomain,
  formatDuration,
  resolveWallAccessTarget,
  type WallMemoryItem,
} from '../lib/memoryWall';
import { sanitizeExternalUrl } from '../lib/firebase';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MINI_WAVE = [28, 52, 76, 40, 90, 58, 44, 82, 34, 68, 50, 88, 38, 62, 46, 74, 30, 56];

function WallCard({
  item,
  dark,
  onSelect,
}: {
  item: WallMemoryItem;
  dark: boolean;
  onSelect: (item: WallMemoryItem) => void;
}) {
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();
  const accessTarget = resolveWallAccessTarget(item);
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
  const hasLockedCloseFriends = Boolean(
    accessPayload && accessGate && !isGateUnlocked(accessGate.id),
  );
  const safeExternal = isLockedPreview ? '' : sanitizeExternalUrl(item.externalUrl);
  const domain = safeExternal ? extractDomain(safeExternal) : '';
  const cardBase = dark
    ? 'bg-[#1D1C19] border-[#302D27] text-[#F5F2EC] hover:border-[#788574]'
    : 'bg-[#FFFFFF] border-[#E4E0D8] text-[#252525] hover:border-[#9A846E]';
  const muted = dark ? 'text-[#A9A295]' : 'text-[#77736C]';

  if (isLockedPreview) {
    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group w-full text-center sm:text-left border overflow-hidden transition-colors cursor-pointer block ${cardBase}`}
      >
        <div
          className={`aspect-[4/3] px-4 flex flex-col items-center justify-center gap-2 border-b ${
            dark ? 'bg-[#22201C] border-[#302D27]' : 'bg-[#EFE9DF] border-[#E4DDD1]'
          }`}
        >
          <Lock className="w-6 h-6 text-[#8B7460]" strokeWidth={1.6} />
          <span className="text-[10.5px] uppercase tracking-[0.14em] text-[#8B7460] font-medium">
            {accessGate?.noticeTitle || 'Close Friends Only'}
          </span>
          <span className={`text-[10px] sm:text-xs ${muted}`}>
            Click to answer &amp; unlock
          </span>
        </div>
        <div className="p-2.5 sm:p-4 space-y-1">
          <div className={`text-[8.5px] sm:text-[11px] flex flex-wrap items-center justify-center sm:justify-start gap-x-1.5 ${muted}`}>
            <span className="truncate">{item.typeLabel}</span>
            {item.dateLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums truncate">{item.dateLabel}</span>
              </>
            )}
          </div>
          <h3 className="font-serif text-[10.5px] sm:text-xl leading-snug line-clamp-2 mobile-safe-text">
            {item.title}
          </h3>
          <p className={`text-[9px] sm:text-xs leading-snug sm:leading-relaxed line-clamp-2 ${muted}`}>
            {accessGate?.noticeBody ||
              'Reserved for close friends and relatives. Click to answer the verification question.'}
          </p>
        </div>
      </button>
    );
  }

  // Photograph Card
  if (item.category === 'photo') {
    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group w-full text-center sm:text-left border overflow-hidden transition-colors cursor-pointer block ${cardBase}`}
      >
        <div
          className={`relative overflow-hidden ${dark ? 'bg-[#262420]' : 'bg-[#EAE4D9]'} ${
            item.isFeatured ? 'aspect-[4/5]' : 'aspect-[4/3]'
          }`}
        >
          <ArchiveImage
            src={item.thumbnailUrl || item.mediaUrl}
            alt={item.title}
            dark={dark}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
          {hasLockedCloseFriends && (
            <span
              title="Includes Close Friends & Relatives details"
              className="absolute top-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#1C1B18]/78 text-[#FAF7F2] text-[9px] sm:text-[10px] tracking-[0.06em]"
            >
              <Lock className="w-2.5 h-2.5" />
              <span className="hidden sm:inline">Close Friends</span>
            </span>
          )}
          <span
            className={`absolute top-2.5 right-2.5 p-1.5 opacity-0 group-hover:opacity-100 transition-opacity ${
              dark ? 'bg-[#141311]/85 text-[#F5F2EC]' : 'bg-[#FFFFFF]/90 text-[#252525]'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="p-2.5 sm:p-4 space-y-0.5 sm:space-y-1">
          <div className={`text-[8.5px] sm:text-[11px] flex flex-wrap items-center justify-center sm:justify-start gap-x-1.5 gap-y-0.5 ${muted}`}>
            <span className="truncate">{item.isFeatured ? 'Featured' : 'Photo'}</span>
            {item.dateLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums truncate">{item.dateLabel}</span>
              </>
            )}
          </div>
          <h3 className="font-serif text-[10.5px] sm:text-xl leading-snug line-clamp-2 mobile-safe-text">{item.title}</h3>
          {item.description && (
            <p className={`text-[9px] sm:text-xs leading-snug sm:leading-relaxed line-clamp-2 ${muted}`}>{item.description}</p>
          )}
        </div>
      </button>
    );
  }

  // Video Card
  if (item.category === 'video') {
    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group w-full text-center sm:text-left border overflow-hidden transition-colors cursor-pointer block ${cardBase}`}
      >
        <div className="relative aspect-video bg-[#181715] overflow-hidden">
          {item.thumbnailUrl ? (
            <ArchiveImage
              src={item.thumbnailUrl}
              alt={item.title}
              dark
              className="w-full h-full object-cover opacity-90 transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#B8B1A4] text-xs uppercase tracking-[0.14em]">
              Video frame
            </div>
          )}
          <div className="absolute inset-0 bg-[#141412]/25 flex items-center justify-center">
            <span className="w-11 h-11 rounded-full bg-[#141412]/80 border border-[#F5F2EC]/65 text-[#F5F2EC] flex items-center justify-center transition-transform group-hover:scale-105">
              <Play className="w-4 h-4 ml-0.5 fill-current" />
            </span>
          </div>
          {item.durationSeconds ? (
            <span className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-[#141412]/80 text-[#F5F2EC] text-[8px] sm:text-[10px] tabular-nums">
              {formatDuration(item.durationSeconds)}
            </span>
          ) : null}
        </div>
        <div className="p-2.5 sm:p-4 space-y-0.5 sm:space-y-1">
          <div className={`text-[8.5px] sm:text-[11px] flex flex-wrap items-center justify-center sm:justify-start gap-x-1.5 gap-y-0.5 ${muted}`}>
            <span>Video</span>
            {item.dateLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums truncate">{item.dateLabel}</span>
              </>
            )}
          </div>
          <h3 className="font-serif text-[10.5px] sm:text-xl leading-snug line-clamp-2 mobile-safe-text">{item.title}</h3>
          {item.description && (
            <p className={`text-[9px] sm:text-xs leading-snug sm:leading-relaxed line-clamp-2 ${muted}`}>{item.description}</p>
          )}
        </div>
      </button>
    );
  }

  // Conversation Card
  if (item.category === 'conversation') {
    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group w-full text-center sm:text-left border p-3 sm:p-5 space-y-2.5 sm:space-y-4 transition-colors cursor-pointer block ${
          dark
            ? 'bg-[#1B1D1B] border-[#313831] text-[#F5F2EC] hover:border-[#788574]'
            : 'bg-[#F8FAF7] border-[#D8E0D5] text-[#252525] hover:border-[#788574]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2 text-[8.5px] sm:text-[11px]">
          <span className={`inline-flex items-center gap-1 sm:gap-1.5 min-w-0 truncate ${dark ? 'text-[#A6B7A2]' : 'text-[#556651]'}`}>
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{item.typeLabel}</span>
          </span>
          {typeof item.messageCount === 'number' && (
            <span className={`tabular-nums shrink-0 ${muted}`}>{item.messageCount} msgs</span>
          )}
        </div>

        {/* Recognizable chat bubble preview */}
        <div className="space-y-1.5 sm:space-y-2 py-0.5 sm:py-1 text-left">
          <div
            className={`max-w-[90%] px-2.5 py-1 text-[8.5px] sm:text-[11px] truncate ${
              dark ? 'bg-[#262926] text-[#C8C3B8]' : 'bg-[#FFFFFF] border border-[#E4E0D8] text-[#4E4A44]'
            }`}
          >
            {item.people.length > 0 ? `${item.people[0]} · thread` : 'Message thread'}
          </div>
          <div
            className={`ml-auto max-w-[90%] px-2.5 py-1 text-[8.5px] sm:text-[11px] line-clamp-2 ${
              dark ? 'bg-[#333D32] text-[#E6ECE4]' : 'bg-[#E5EEE2] text-[#31402E]'
            }`}
          >
            {item.description ? item.description.slice(0, 88) : 'Open verbatim messages'}
          </div>
        </div>

        <div className="space-y-0.5 sm:space-y-1 pt-1.5 sm:pt-2 border-t border-current/10">
          <h3 className="font-serif text-[10.5px] sm:text-xl leading-snug line-clamp-2 mobile-safe-text">{item.title}</h3>
          <div className={`text-[8.5px] sm:text-[11px] flex items-center justify-center sm:justify-between gap-2 ${muted}`}>
            <span className="tabular-nums truncate">{item.dateLabel || 'Date unknown'}</span>
            <span className="hidden sm:inline opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
              Open thread
            </span>
          </div>
        </div>
      </button>
    );
  }

  // Music & Entertainment Card
  if (item.category === 'music') {
    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group w-full text-center sm:text-left border overflow-hidden transition-colors cursor-pointer block ${cardBase}`}
      >
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3.5 p-2.5 sm:p-3.5 items-center">
          <div className="w-14 h-14 sm:w-20 sm:h-20 shrink-0 overflow-hidden bg-[#262420] relative">
            {item.thumbnailUrl ? (
              <ArchiveImage
                src={item.thumbnailUrl}
                alt={item.title}
                dark={dark}
                fallbackTitle={item.typeLabel}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#9A846E]">
                <Music2 className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={1.5} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5 sm:space-y-1 w-full">
            <div className={`text-[8.5px] sm:text-[11px] flex items-center justify-center sm:justify-start gap-1.5 ${muted}`}>
              <span className="truncate">{item.typeLabel}</span>
            </div>
            <h3 className="font-serif text-[10.5px] sm:text-lg leading-tight line-clamp-2 mobile-safe-text">{item.title}</h3>
            {item.subtitle && <p className={`text-[9px] sm:text-xs truncate ${muted}`}>{item.subtitle}</p>}
            {domain && (
              <span className={`inline-flex items-center justify-center sm:justify-start gap-1 text-[8px] sm:text-[10px] truncate max-w-full ${muted}`}>
                {domain} <ExternalLink className="w-2.5 h-2.5 shrink-0" />
              </span>
            )}
          </div>
        </div>
      </button>
    );
  }

  // Audio Recording Card
  if (item.category === 'audio') {
    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group w-full text-center sm:text-left border p-3 sm:p-5 space-y-2.5 sm:space-y-4 transition-colors cursor-pointer block ${
          dark
            ? 'bg-[#1B1A17] border-[#34312A] text-[#F5F2EC] hover:border-[#C9B39A]'
            : 'bg-[#21201C] border-[#35332D] text-[#F5F2EC] hover:border-[#9A846E]'
        }`}
      >
        <div className="flex items-center justify-center sm:justify-between gap-2 text-[8.5px] sm:text-[11px] text-[#BFB7A8]">
          <span className="inline-flex items-center gap-1 sm:gap-1.5 truncate">
            <Headphones className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">Voice</span>
          </span>
          {item.durationSeconds ? (
            <span className="tabular-nums shrink-0">{formatDuration(item.durationSeconds)}</span>
          ) : null}
        </div>
        <div className="flex items-center gap-0.5 sm:gap-1 h-7 sm:h-10">
          {MINI_WAVE.map((h, i) => (
            <span
              key={i}
              style={{ height: `${h}%` }}
              className="flex-1 bg-[#9A846E]/65 group-hover:bg-[#D5BE9F] transition-colors"
            />
          ))}
        </div>
        <div className="space-y-0.5 sm:space-y-1">
          <h3 className="font-serif text-[10.5px] sm:text-xl leading-snug line-clamp-2 mobile-safe-text">{item.title}</h3>
          {item.subtitle && <p className="text-[9px] sm:text-xs text-[#B5AEA0] truncate">{item.subtitle}</p>}
        </div>
      </button>
    );
  }

  // Social Media Post Card
  if (item.category === 'social') {
    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group w-full text-center sm:text-left border overflow-hidden transition-colors cursor-pointer block ${cardBase}`}
      >
        {item.thumbnailUrl && (
          <div className={`aspect-[4/3] overflow-hidden ${dark ? 'bg-[#262420]' : 'bg-[#EAE4D9]'}`}>
            <ArchiveImage
              src={item.thumbnailUrl}
              alt={item.title}
              dark={dark}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          </div>
        )}
        <div className="p-2.5 sm:p-4 space-y-1 sm:space-y-2">
          <div className={`text-[8.5px] sm:text-[11px] flex flex-wrap items-center justify-center sm:justify-between gap-1.5 ${muted}`}>
            <span className="truncate">{item.typeLabel}</span>
            {item.dateLabel && <span className="tabular-nums shrink-0">{item.dateLabel}</span>}
          </div>
          <h3 className="font-serif text-[10.5px] sm:text-xl leading-snug line-clamp-2 mobile-safe-text">{item.title}</h3>
          {item.description && (
            <p className={`text-[9px] sm:text-xs leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-3 ${muted}`}>{item.description}</p>
          )}
        </div>
      </button>
    );
  }

  // Shared Link Card
  if (item.category === 'link') {
    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group w-full text-center sm:text-left border overflow-hidden transition-colors cursor-pointer block ${cardBase}`}
      >
        {item.thumbnailUrl && (
          <div className={`aspect-[16/9] overflow-hidden ${dark ? 'bg-[#262420]' : 'bg-[#EAE4D9]'}`}>
            <ArchiveImage
              src={item.thumbnailUrl}
              alt={item.title}
              dark={dark}
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="p-2.5 sm:p-4 space-y-1 sm:space-y-1.5">
          <div className={`text-[8.5px] sm:text-[11px] flex items-center justify-center sm:justify-start gap-1.5 ${muted}`}>
            <Globe className="w-3 h-3 shrink-0" />
            <span className="truncate">{domain || item.platform}</span>
          </div>
          <h3 className="font-serif text-[10.5px] sm:text-lg leading-snug line-clamp-2 mobile-safe-text">{item.title}</h3>
          {item.description && (
            <p className={`text-[9px] sm:text-xs leading-snug sm:leading-relaxed line-clamp-2 ${muted}`}>{item.description}</p>
          )}
        </div>
      </button>
    );
  }

  // Document Card (paper-like exhibition plate)
  if (item.category === 'document') {
    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        className={`group w-full text-center sm:text-left border p-3 sm:p-5 space-y-2 sm:space-y-3 transition-colors cursor-pointer block ${
          dark
            ? 'bg-[#201E1A] border-[#38332B] text-[#F5F2EC] hover:border-[#C9B39A]'
            : 'bg-[#FCFBF8] border-[#DED8CC] text-[#252525] hover:border-[#9A846E]'
        }`}
      >
        {item.thumbnailUrl ? (
          <div className="aspect-[4/3] overflow-hidden bg-[#EAE4D9]">
            <ArchiveImage src={item.thumbnailUrl} alt={item.title} dark={dark} className="w-full h-full object-cover" />
          </div>
        ) : (
          <div className={`flex flex-wrap items-center justify-center sm:justify-between gap-2 text-[8.5px] sm:text-[11px] pb-1.5 sm:pb-2 border-b border-current/10 ${muted}`}>
            <span className="inline-flex items-center gap-1 sm:gap-1.5 truncate">
              <FileText className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{item.typeLabel}</span>
            </span>
            {item.dateLabel && <span className="tabular-nums shrink-0">{item.dateLabel}</span>}
          </div>
        )}
        <div className="space-y-0.5 sm:space-y-1">
          <h3 className="font-serif text-[10.5px] sm:text-xl leading-snug line-clamp-2 mobile-safe-text">{item.title}</h3>
          {item.description && (
            <p className={`text-[9px] sm:text-xs leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-3 ${muted}`}>{item.description}</p>
          )}
        </div>
      </button>
    );
  }

  // Personal Collection / Place / Person / Shared Memory Card
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className={`group w-full text-center sm:text-left border overflow-hidden transition-colors cursor-pointer block ${cardBase}`}
    >
      {item.thumbnailUrl && (
        <div className={`aspect-[4/3] overflow-hidden ${dark ? 'bg-[#262420]' : 'bg-[#EAE4D9]'}`}>
          <ArchiveImage
            src={item.thumbnailUrl}
            alt={item.title}
            dark={dark}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </div>
      )}
      <div className="p-2.5 sm:p-4 space-y-1 sm:space-y-1.5">
        <div className={`text-[8.5px] sm:text-[11px] flex flex-wrap items-center justify-center sm:justify-start gap-x-1.5 gap-y-0.5 ${muted}`}>
          <span className="truncate">{item.typeLabel}</span>
          {item.dateLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums truncate">{item.dateLabel}</span>
            </>
          )}
        </div>
        <h3 className="font-serif text-[10.5px] sm:text-xl leading-snug line-clamp-2 mobile-safe-text">{item.title}</h3>
        {item.description && (
          <p className={`text-[9px] sm:text-xs leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-3 ${muted}`}>{item.description}</p>
        )}
      </div>
    </button>
  );
}

// -----------------------------------------------------------------------------
// Gallery View (Curated Editorial Masonry Collection)
// -----------------------------------------------------------------------------
export function WallGalleryView({
  items,
  dark,
  onSelectItem,
}: {
  items: WallMemoryItem[];
  dark: boolean;
  onSelectItem: (item: WallMemoryItem) => void;
}) {
  const [visibleCount, setVisibleCount] = useState(48);
  const shown = items.slice(0, visibleCount);

  if (items.length === 0) {
    return (
      <div
        className={`border p-6 sm:p-12 text-center space-y-2 ${
          dark ? 'border-[#302D27] bg-[#1A1916] text-[#D7D1C6]' : 'border-[#E4E0D8] bg-[#FFFFFF] text-[#5E584F]'
        }`}
      >
        <h2 className="font-serif text-[13px] sm:text-3xl">No memories match these filters</h2>
        <p className="text-[9.5px] sm:text-xs opacity-75">
          Try clearing your search or choosing another category to explore more of the archive.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 sm:block sm:columns-2 lg:columns-3 xl:columns-4 sm:gap-5 sm:[column-fill:_balance]">
        {shown.map((item) => (
          <div key={item.key} className="min-w-0 sm:break-inside-avoid sm:mb-5">
            <WallCard item={item} dark={dark} onSelect={onSelectItem} />
          </div>
        ))}
      </div>

      {items.length > visibleCount && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 48)}
            className={`px-6 py-2.5 text-xs border cursor-pointer transition-colors ${
              dark
                ? 'border-[#3E3B33] text-[#F5F2EC] hover:border-[#F5F2EC]'
                : 'border-[#CBC4B6] text-[#252525] hover:border-[#252525] bg-[#FFFFFF]'
            }`}
          >
            Show more memories ({items.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Timeline View (Chronological Exhibition + Separate Undated Collection)
// -----------------------------------------------------------------------------
export function WallTimelineView({
  items,
  dark,
  onSelectItem,
}: {
  items: WallMemoryItem[];
  dark: boolean;
  onSelectItem: (item: WallMemoryItem) => void;
}) {
  const [fromYear, setFromYear] = useState('');
  const [toYear, setToYear] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');

  const availableYears = useMemo(() => {
    const s = new Set<string>();
    items.forEach((it) => {
      if (it.year) s.add(it.year);
    });
    return Array.from(s).sort();
  }, [items]);

  const dated = useMemo(() => {
    return items
      .filter((it) => Boolean(it.year))
      .filter((it) => (!fromYear ? true : it.year >= fromYear))
      .filter((it) => (!toYear ? true : it.year <= toYear))
      .filter((it) => (monthFilter === 'all' ? true : it.month === monthFilter))
      .sort((a, b) => a.sortDateKey.localeCompare(b.sortDateKey));
  }, [items, fromYear, toYear, monthFilter]);

  const undated = useMemo(() => items.filter((it) => !it.year), [items]);

  const groupedByYear = useMemo(() => {
    const map = new Map<string, WallMemoryItem[]>();
    dated.forEach((it) => {
      const list = map.get(it.year) || [];
      list.push(it);
      map.set(it.year, list);
    });
    return Array.from(map.entries());
  }, [dated]);

  const selectClass = dark
    ? 'bg-[#1D1C19] border border-[#34312A] text-[#F5F2EC] px-3 py-2 text-xs'
    : 'bg-[#FFFFFF] border border-[#E4E0D8] text-[#252525] px-3 py-2 text-xs';
  const muted = dark ? 'text-[#A9A295]' : 'text-[#77736C]';

  return (
    <div className="space-y-14">
      {/* Timeline Range Controls */}
      <div className="flex flex-wrap items-center justify-center sm:justify-between gap-4 pb-5 border-b border-current/10 text-center sm:text-left">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
          <select
            aria-label="From year"
            value={fromYear}
            onChange={(e) => setFromYear(e.target.value)}
            className={selectClass}
          >
            <option value="">From any year</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                From {y}
              </option>
            ))}
          </select>
          <select
            aria-label="To year"
            value={toYear}
            onChange={(e) => setToYear(e.target.value)}
            className={selectClass}
          >
            <option value="">To any year</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                To {y}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className={selectClass}
          >
            <option value="all">All months</option>
            {MONTH_NAMES.map((m, idx) => (
              <option key={m} value={String(idx + 1).padStart(2, '0')}>
                {m}
              </option>
            ))}
          </select>
          {(fromYear || toYear || monthFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setFromYear('');
                setToYear('');
                setMonthFilter('all');
              }}
              className={`text-xs underline underline-offset-4 cursor-pointer ${muted}`}
            >
              Reset dates
            </button>
          )}
        </div>
        <span className={`text-xs tabular-nums ${muted}`}>
          {dated.length} dated · {undated.length} without a date
        </span>
      </div>

      {/* Dated Chronological Rail */}
      {groupedByYear.length === 0 ? (
        <div
          className={`border p-5 sm:p-10 text-center space-y-2 ${
            dark ? 'border-[#302D27] bg-[#1A1916]' : 'border-[#E4E0D8] bg-[#FFFFFF]'
          }`}
        >
          <h3 className="font-serif text-xl sm:text-2xl">No dated memories in this range</h3>
          <p className={`text-[9.5px] sm:text-xs ${muted}`}>
            Verified dates appear here automatically as they are added. Undated memories remain preserved below without invented dates.
          </p>
        </div>
      ) : (
        <div className="space-y-8 sm:space-y-12">
          {groupedByYear.map(([yr, yearItems]) => (
            <div key={yr} className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-6 items-start">
              <div className="md:col-span-2 md:sticky md:top-28 flex flex-col sm:flex-row md:block items-center sm:items-baseline justify-center md:justify-start text-center md:text-left gap-1 sm:gap-2.5">
                <div
                  className={`font-serif text-3xl sm:text-5xl tabular-nums leading-none ${
                    dark ? 'text-[#C9B39A]' : 'text-[#9A846E]'
                  }`}
                >
                  {yr}
                </div>
                <div className={`text-xs md:mt-1 tabular-nums ${muted}`}>
                  {yearItems.length} {yearItems.length === 1 ? 'memory' : 'memories'}
                </div>
              </div>
              <div className="md:col-span-10 grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-5">
                {yearItems.map((it) => (
                  <WallCard key={it.key} item={it} dark={dark} onSelect={onSelectItem} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Separate Undated Collection */}
      {undated.length > 0 && (
        <section
          className={`pt-8 sm:pt-12 border-t space-y-4 sm:space-y-6 ${
            dark ? 'border-[#302D27]' : 'border-[#E4E0D8]'
          }`}
        >
          <div className="space-y-1 sm:space-y-1.5 max-w-2xl mx-auto sm:mx-0 text-center sm:text-left">
            <h2 className="font-serif text-[13px] sm:text-3xl tracking-[0.02em]">
              MEMORIES WITHOUT A DATE
            </h2>
            <p className={`font-serif italic text-[10px] sm:text-lg ${muted}`}>
              Entries that matter to the record even when no calendar date survives.
            </p>
          </div>
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 sm:block sm:columns-2 lg:columns-3 xl:columns-4 sm:gap-5 sm:[column-fill:_balance]">
            {undated.slice(0, 60).map((it) => (
              <div key={it.key} className="min-w-0 sm:break-inside-avoid sm:mb-5">
                <WallCard item={it} dark={dark} onSelect={onSelectItem} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
