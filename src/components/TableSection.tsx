import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { ARCHIVE_IMAGES } from '../lib/assets';
import { TABLE_CATEGORIES } from '../lib/defaults';
import { formatContributor, formatTimestamp, submitTableEntry } from '../lib/memorialService';
import type { TableCategory, TableEntry } from '../types/memorial';

interface TableSectionProps {
  entries: TableEntry[];
  autoOpen?: boolean;
  onConsumeAutoOpen?: () => void;
}

export function TableSection({
  entries,
  autoOpen = false,
  onConsumeAutoOpen,
}: TableSectionProps) {
  const [selectedCat, setSelectedCat] = useState<TableCategory | null>(
    autoOpen ? 'conversation' : null,
  );
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (autoOpen) {
      setSelectedCat('conversation');
      onConsumeAutoOpen?.();
    }
  }, [autoOpen, onConsumeAutoOpen]);

  const activeCategoryMeta = TABLE_CATEGORIES.find((c) => c.key === selectedCat);

  const categoryEntries = useMemo(() => {
    if (!selectedCat) return [];
    return entries.filter((e) => e.category === selectedCat);
  }, [entries, selectedCat]);

  const handleOpen = (cat: TableCategory) => {
    setSelectedCat(cat);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCat) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (!title.trim() || !body.trim()) {
      setErrorMsg('Please enter a title and your story.');
      return;
    }
    if (!consentGiven) {
      setErrorMsg('Please confirm consent before leaving your story.');
      return;
    }
    setSubmitting(true);
    try {
      await submitTableEntry({
        category: selectedCat,
        title,
        body,
        contributorName,
        isAnonymous,
        isPrivate,
        consentGiven,
      });
      setSuccessMsg(
        isPrivate
          ? 'Your private note has been left solely for the administrator.'
          : 'Your story has been submitted for moderation and will appear at this place once approved.',
      );
      setTitle('');
      setBody('');
      setConsentGiven(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save story.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="space-y-2 sm:space-y-3 max-w-2xl mx-auto lg:mx-0 text-center lg:text-left">
          <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
            Section 07 · Intimate storytelling
          </p>
          <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
            The Table of Memories
          </h1>
          <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
            Notes set down beside familiar objects—what made people laugh, what stayed unfinished, and what still holds.
          </p>
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12 space-y-6 sm:space-y-10">
        {/* Interactive Overhead Table Photograph */}
        <div className="relative aspect-[16/9] min-h-[135px] sm:min-h-[320px] overflow-hidden border border-[#D8D1C6] bg-[#2B2620]">
          <ArchiveImage
            src={ARCHIVE_IMAGES.tableMemories}
            alt="Wooden dining table with open chair, envelopes, stoneware mug, matte photographs, and wildflowers"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-[#181816]/20 pointer-events-none" />

          {TABLE_CATEGORIES.map((cat, idx) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => handleOpen(cat.key)}
              style={{ left: `${cat.x}%`, top: `${cat.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-2 px-3 py-1.5 bg-[#F5F1E9]/95 text-[#232323] border border-[#8B7460] hover:bg-[#232323] hover:text-[#F5F1E9] transition-colors cursor-pointer shadow-sm"
            >
              <span className="text-[11px] tabular-nums opacity-70">{idx + 1}</span>
              <span className="text-xs whitespace-nowrap hidden sm:inline">{cat.objectLabel}</span>
            </button>
          ))}
        </div>

        {/* Accessible Text Index of All Six Areas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {TABLE_CATEGORIES.map((cat, idx) => {
            const count = entries.filter((e) => e.category === cat.key).length;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => handleOpen(cat.key)}
                className="text-center sm:text-left border border-[#D8D1C6] bg-[#FAF7F2] p-6 hover:border-[#617565] transition-colors cursor-pointer space-y-2"
              >
                <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2 text-xs text-[#6E5B4A] tabular-nums">
                  <span>0{idx + 1} · {cat.objectLabel}</span>
                  <span>{count} {count === 1 ? 'story' : 'stories'}</span>
                </div>
                <h2 className="font-serif text-2xl text-[#232323]">{cat.label}</h2>
                <p className="text-xs text-[#5E584F] leading-relaxed">{cat.prompt}</p>
              </button>
            );
          })}
        </div>
      </section>

      <AnimatePresence>
        {selectedCat && activeCategoryMeta && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedCat(null)}
            className="fixed inset-0 z-50 bg-[#181816]/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-[#F5F1E9] border border-[#D8D1C6] max-h-[92dvh] overflow-y-auto touch-scroll pb-safe"
            >
              <div className="relative px-10 sm:px-6 md:px-8 py-4 sm:py-5 border-b border-[#D8D1C6] flex items-start justify-center sm:justify-between gap-3 text-center sm:text-left">
                <div className="min-w-0">
                  <p className="text-xs text-[#6E5B4A]">{activeCategoryMeta.objectLabel}</p>
                  <h3 className="font-serif text-2xl sm:text-3xl mt-0.5 leading-tight">{activeCategoryMeta.label}</h3>
                  <p className="text-xs text-[#5E584F] mt-1">{activeCategoryMeta.prompt}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCat(null)}
                  aria-label="Close table category"
                  className="absolute right-3 top-3 sm:static min-w-[26px] sm:min-w-[44px] min-h-[26px] sm:min-h-[44px] flex items-center justify-center shrink-0 hover:bg-[#E9E1D5] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-6 md:p-8 space-y-8">
                {categoryEntries.length > 0 && (
                  <div className="space-y-4">
                    <h4 className="text-xs uppercase tracking-[0.12em] text-[#6E5B4A] text-center sm:text-left">
                      Stories left here
                    </h4>
                    <div className="space-y-4">
                      {categoryEntries.map((entry) => (
                        <article key={entry.id} className="border border-[#E4DDD1] bg-[#FAF7F2] p-5 space-y-2 text-center sm:text-left">
                          <div className="font-serif text-xl">{entry.title}</div>
                          <p className="text-sm text-[#4A4640] leading-relaxed whitespace-pre-line">
                            {entry.body}
                          </p>
                          <div className="text-xs text-[#685545] pt-2 border-t border-[#ECE6DA] tabular-nums">
                            {formatContributor(entry.contributorName, entry.isAnonymous)} · {formatTimestamp(entry.createdAt)}
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4 border-t border-[#D8D1C6] pt-6">
                  <h4 className="font-serif text-2xl">Add a story to this place</h4>
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Title *</span>
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                      maxLength={160}
                      className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Your story *</span>
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      required
                      rows={4}
                      maxLength={3000}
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
                      <span>Share anonymously</span>
                    </label>
                  </div>
                  <div className="space-y-2 pt-2 border-t border-[#E4DDD1]">
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} className="accent-[#617565]" />
                      <span>Keep private (curator only)</span>
                    </label>
                    <label className="flex items-start gap-2 text-xs cursor-pointer">
                      <input type="checkbox" checked={consentGiven} onChange={(e) => setConsentGiven(e.target.checked)} className="mt-0.5 accent-[#617565]" />
                      <span>I consent to saving this story in the memorial archive pending moderator review.</span>
                    </label>
                  </div>
                  {errorMsg && <p className="text-xs text-[#8C2D19]">{errorMsg}</p>}
                  {successMsg && <p className="text-xs text-[#3C5741]">{successMsg}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-3 bg-[#232323] text-[#F5F1E9] text-sm font-medium hover:bg-[#3A3834] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Leaving story...' : 'Leave story at the table'}
                  </button>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
