import { useState } from 'react';
import { Check, Eye, EyeOff, Flame, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  CANDLE_TERRACE_LAYOUT,
  DEFAULT_CANDLE_VARIETIES,
  getActiveCandleWingIds,
  getCandleHolderById,
  resolveCandleVariety,
} from '../../lib/candleCatalog';
import { formatContributor, formatTimestamp } from '../../lib/memorialService';
import type { CandleHolderLock, CandleVarietyConfig, MemorialCandle, ModerationStatus } from '../../types/memorial';

interface CandlesAdminPanelProps {
  candles: MemorialCandle[];
  locks: CandleHolderLock[];
  varieties: CandleVarietyConfig[];
  onModerate: (candle: MemorialCandle, updates: { status?: ModerationStatus; isPrivate?: boolean }) => Promise<void>;
  onUpdateDetails: (candle: MemorialCandle, updates: { title: string; message: string }) => Promise<void>;
  onDelete: (candle: MemorialCandle) => Promise<void>;
  onSaveVarieties: (varieties: CandleVarietyConfig[]) => Promise<void>;
}

export function CandlesAdminPanel({
  candles,
  locks,
  varieties,
  onModerate,
  onUpdateDetails,
  onDelete,
  onSaveVarieties,
}: CandlesAdminPanelProps) {
  const [filter, setFilter] = useState<'all' | ModerationStatus>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editMessage, setEditMessage] = useState('');

  const [newVarLabel, setNewVarLabel] = useState('');
  const [newVarDesc, setNewVarDesc] = useState('');
  const [newVarHex, setNewVarHex] = useState('#EFE6D2');
  const [newVarHeight, setNewVarHeight] = useState(12.5);
  const [newVarHolder, setNewVarHolder] = useState<'stone' | 'ceramic' | 'bronze'>('stone');
  const [savingVar, setSavingVar] = useState(false);

  const safeVarieties = varieties.length > 0 ? varieties : DEFAULT_CANDLE_VARIETIES;
  const occupiedCount = Math.max(
    locks.length,
    candles.filter((c) => c.status !== 'rejected').length,
  );
  const wings = getActiveCandleWingIds(occupiedCount);
  const activeCapacity =
    CANDLE_TERRACE_LAYOUT.primaryCapacity +
    (wings.west ? CANDLE_TERRACE_LAYOUT.wingCapacity : 0) +
    (wings.east ? CANDLE_TERRACE_LAYOUT.wingCapacity : 0);

  const filtered = candles
    .filter((c) => (filter === 'all' ? true : c.status === filter))
    .sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return 0;
    });

  const handleToggleVariety = async (id: string) => {
    const enabledCount = safeVarieties.filter((v) => v.enabled !== false).length;
    const target = safeVarieties.find((v) => v.id === id);
    if (target?.enabled !== false && enabledCount <= 1) return; // keep at least 1 active
    setSavingVar(true);
    try {
      await onSaveVarieties(
        safeVarieties.map((v) => (v.id === id ? { ...v, enabled: v.enabled === false } : v)),
      );
    } finally {
      setSavingVar(false);
    }
  };

  const handleAddVariety = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newVarLabel.trim();
    if (!label) return;
    const slug = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40) || `candle_${Date.now()}`;
    if (safeVarieties.some((v) => v.id === slug)) return;
    setSavingVar(true);
    try {
      await onSaveVarieties([
        ...safeVarieties,
        {
          id: slug,
          label: label.slice(0, 60),
          description: newVarDesc.trim().slice(0, 200) || 'Quiet remembrance wax candle.',
          waxHex: /^#[0-9a-fA-F]{6}$/.test(newVarHex) ? newVarHex : '#EFE6D2',
          waxSubsurfaceHex: '#D8BE94',
          heightCm: Math.max(8, Math.min(24, Number(newVarHeight) || 12)),
          diameterCm: 5.6,
          holderStyle: newVarHolder,
          enabled: true,
        },
      ]);
      setNewVarLabel('');
      setNewVarDesc('');
    } finally {
      setSavingVar(false);
    }
  };

  return (
    <div className="space-y-6 pt-4 border-t border-[#D8D1C6]">
      {/* Capacity overview */}
      <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#8C683B]" />
            <h3 className="font-serif text-xl">Candle Remembrance Terrace</h3>
          </div>
          <span className="text-xs tabular-nums text-[#6E5B4A]">
            {occupiedCount} / {activeCapacity} active holders ({locks.length} locked)
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="border border-[#DDD6C9] bg-[#F5F1E9] px-3 py-2 flex items-center justify-between">
            <span>Primary tiered ledge</span>
            <span className="tabular-nums text-[#445648] font-medium">24 open</span>
          </div>
          <div className="border border-[#DDD6C9] bg-[#F5F1E9] px-3 py-2 flex items-center justify-between">
            <span>West stone wing</span>
            <span className="text-[#6E5B4A]">
              {wings.west ? 'Active (+12)' : `Unlocks at ${CANDLE_TERRACE_LAYOUT.westWingUnlockThreshold}`}
            </span>
          </div>
          <div className="border border-[#DDD6C9] bg-[#F5F1E9] px-3 py-2 flex items-center justify-between">
            <span>East stone wing</span>
            <span className="text-[#6E5B4A]">
              {wings.east ? 'Active (+12)' : `Unlocks at ${CANDLE_TERRACE_LAYOUT.eastWingUnlockThreshold}`}
            </span>
          </div>
        </div>
      </div>

      {/* Candle moderation queue */}
      <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-serif text-xl">Submitted candles ({candles.length})</h3>
          <div className="flex flex-wrap gap-1">
            {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilter(status)}
                className={`px-2.5 py-1 text-[11px] capitalize cursor-pointer ${
                  filter === status
                    ? 'bg-[#445648] text-[#F5F1E9]'
                    : 'bg-[#F5F1E9] text-[#5E584F] border border-[#DDD6C9] hover:bg-[#EAE3D7]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#DDD6C9] border border-[#DDD6C9] bg-[#F5F1E9]">
          {filtered.length === 0 ? (
            <p className="p-5 text-xs text-[#635D54]">No candles in this view yet.</p>
          ) : (
            filtered.map((candle) => {
              const variety = resolveCandleVariety(candle.candleType, safeVarieties);
              const holder = getCandleHolderById(candle.holderId);
              const isEditing = editingId === candle.id;

              return (
                <div key={candle.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6E5B4A]">
                        <span
                          className="w-2.5 h-4 border border-[#6E5B4A]/40 inline-block"
                          style={{ backgroundColor: variety.waxHex }}
                        />
                        <span>{variety.label}</span>
                        <span>· {holder ? `Holder ${holder.slotNumber}` : candle.holderId}</span>
                        <span>· {candle.status}</span>
                        {candle.isPrivate && <span>· private</span>}
                      </div>
                      <div className="font-serif text-base text-[#232323]">
                        {candle.dedicationTitle || 'Lit in remembrance'}
                      </div>
                      <div className="text-[11px] text-[#635D54]">
                        {formatContributor(candle.contributorName, candle.isAnonymous)} ·{' '}
                        {formatTimestamp(candle.litAt || candle.createdAt)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {candle.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => onModerate(candle, { status: 'approved' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#445648] text-[#F5F1E9] text-[11px] cursor-pointer hover:bg-[#354539]"
                        >
                          <Check className="w-3 h-3" />
                          <span>Approve</span>
                        </button>
                      )}
                      {candle.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => onModerate(candle, { status: 'rejected' })}
                          className="px-2.5 py-1 border border-[#D8D1C6] bg-[#FAF7F2] text-[#7D2614] text-[11px] cursor-pointer hover:bg-[#F5E4DF]"
                          title="Rejecting frees this physical holder slot"
                        >
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onModerate(candle, { isPrivate: !candle.isPrivate })}
                        aria-label={candle.isPrivate ? 'Make public' : 'Make private'}
                        className="p-1.5 border border-[#D8D1C6] bg-[#FAF7F2] text-[#4A4640] cursor-pointer hover:bg-[#EAE3D7]"
                      >
                        {candle.isPrivate ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingId(null);
                          } else {
                            setEditingId(candle.id);
                            setEditTitle(candle.dedicationTitle || '');
                            setEditMessage(candle.memoryMessage || '');
                          }
                        }}
                        aria-label="Edit candle note"
                        className="p-1.5 border border-[#D8D1C6] bg-[#FAF7F2] text-[#4A4640] cursor-pointer hover:bg-[#EAE3D7]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(candle)}
                        aria-label="Delete candle and free holder"
                        className="p-1.5 border border-[#D8D1C6] bg-[#FAF7F2] text-[#7D2614] cursor-pointer hover:bg-[#F5E4DF]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {!isEditing && candle.memoryMessage && (
                    <p className="text-xs text-[#4A4640] whitespace-pre-line">{candle.memoryMessage}</p>
                  )}

                  {isEditing && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await onUpdateDetails(candle, { title: editTitle, message: editMessage });
                        setEditingId(null);
                      }}
                      className="space-y-2 pt-2 border-t border-[#DDD6C9]"
                    >
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Short dedication heading"
                        maxLength={160}
                        className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-1.5 text-xs"
                      />
                      <textarea
                        value={editMessage}
                        onChange={(e) => setEditMessage(e.target.value)}
                        rows={2}
                        maxLength={1200}
                        placeholder="Remembrance note"
                        className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-1.5 text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="px-3 py-1 bg-[#445648] text-[#F5F1E9] text-[11px] cursor-pointer"
                        >
                          Save note
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1 text-[11px] text-[#5E584F] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Expandable Candle Varieties */}
      <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 space-y-4">
        <div className="space-y-0.5">
          <h3 className="font-serif text-xl">Candle varieties</h3>
          <p className="text-xs text-[#635D54]">
            Manage available natural wax candles shown to visitors on the terrace.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {safeVarieties.map((v) => (
            <div
              key={v.id}
              className="border border-[#DDD6C9] bg-[#F5F1E9] p-3 flex items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-4 h-6 shrink-0 border border-[#6E5B4A]/35"
                  style={{ backgroundColor: v.waxHex }}
                />
                <div className="min-w-0">
                  <div className="font-medium text-[#232323] truncate">{v.label}</div>
                  <div className="text-[11px] text-[#6B645A] capitalize">
                    {v.heightCm} cm · {v.holderStyle}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={savingVar}
                onClick={() => handleToggleVariety(v.id)}
                className={`px-2 py-1 text-[11px] cursor-pointer shrink-0 border ${
                  v.enabled !== false
                    ? 'border-[#445648]/40 bg-[#E8EFE9] text-[#445648]'
                    : 'border-[#D8D1C6] bg-[#FAF7F2] text-[#6B645A]'
                }`}
              >
                {v.enabled !== false ? 'Enabled' : 'Hidden'}
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddVariety}
          className="pt-3 border-t border-[#DDD6C9] grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end"
        >
          <label className="sm:col-span-2 text-[11px] text-[#5E584F] space-y-1">
            <span>New variety name</span>
            <input
              value={newVarLabel}
              onChange={(e) => setNewVarLabel(e.target.value)}
              placeholder="e.g. Aged Linen Wax"
              maxLength={60}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-1.5 text-xs"
            />
          </label>
          <label className="text-[11px] text-[#5E584F] space-y-1">
            <span>Wax tint</span>
            <input
              type="color"
              value={newVarHex}
              onChange={(e) => setNewVarHex(e.target.value)}
              className="w-full h-8 bg-[#F5F1E9] border border-[#D8D1C6] p-0.5 cursor-pointer"
            />
          </label>
          <label className="text-[11px] text-[#5E584F] space-y-1">
            <span>Holder</span>
            <select
              value={newVarHolder}
              onChange={(e) => setNewVarHolder(e.target.value as 'stone' | 'ceramic' | 'bronze')}
              className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-2 py-1.5 text-xs"
            >
              <option value="stone">Stone</option>
              <option value="ceramic">Ceramic</option>
              <option value="bronze">Bronze</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={savingVar || !newVarLabel.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#445648] text-[#F5F1E9] text-xs cursor-pointer disabled:opacity-45"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
          <input
            value={newVarDesc}
            onChange={(e) => setNewVarDesc(e.target.value)}
            placeholder="Brief description (optional)"
            maxLength={200}
            className="sm:col-span-4 bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-1.5 text-xs"
          />
          <input
            type="number"
            min={8}
            max={24}
            step={0.5}
            value={newVarHeight}
            onChange={(e) => setNewVarHeight(Number(e.target.value))}
            aria-label="Candle height in cm"
            className="bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-1.5 text-xs tabular-nums"
          />
        </form>
      </div>
    </div>
  );
}
