import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Film, Mic, PenLine } from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { MediaInput } from './MediaInput';
import { VideoPlayer } from './VideoEmbed';
import { MEMORY_PROMPTS } from '../lib/defaults';
import { formatContributor, formatTimestamp, submitMemoryEntry } from '../lib/memorialService';
import { getVerificationStatusLabel, parseMemoryEntry } from '../lib/personalMemoryMeta';
import type { MemoryEntry, MemoryFormat, MemoryPromptKey } from '../types/memorial';

interface MemoryCollectionSectionProps {
  memories: MemoryEntry[];
  autoOpenForm?: boolean;
  onConsumeAutoOpen?: () => void;
}

const FORMAT_LABELS: Record<MemoryFormat, string> = {
  text: 'Written memory',
  photo: 'Photographic memory',
  video: 'Video memory',
  audio: 'Audio memory',
  note: 'Handwritten note',
};

export function MemoryCollectionSection({
  memories,
  autoOpenForm = false,
  onConsumeAutoOpen,
}: MemoryCollectionSectionProps) {
  const [showForm, setShowForm] = useState(autoOpenForm);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [contributorFilter, setContributorFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | MemoryFormat>('all');

  // Form state
  const [promptKey, setPromptKey] = useState<MemoryPromptKey>('remember_most');
  const [format, setFormat] = useState<MemoryFormat>('text');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [category, setCategory] = useState('Shared memory');
  const [mediaUrl, setMediaUrl] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (autoOpenForm) {
      setShowForm(true);
      onConsumeAutoOpen?.();
    }
  }, [autoOpenForm, onConsumeAutoOpen]);

  const categories = useMemo(() => {
    const s = new Set<string>();
    memories.forEach((m) => s.add(m.category));
    return ['all', ...Array.from(s)];
  }, [memories]);

  const filtered = useMemo(() => {
    return memories.filter((m) => {
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (formatFilter !== 'all' && m.format !== formatFilter) return false;
      if (contributorFilter.trim()) {
        const label = formatContributor(m.contributorName, m.isAnonymous).toLowerCase();
        if (!label.includes(contributorFilter.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [memories, categoryFilter, formatFilter, contributorFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!title.trim() || !body.trim()) {
      setErrorMsg('Please include both a title and your memory.');
      return;
    }
    if (!consentGiven) {
      setErrorMsg('Please confirm consent before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      await submitMemoryEntry({
        promptKey,
        format,
        title,
        body,
        contributorName,
        isAnonymous,
        category,
        mediaUrl,
        dateLabel,
        isPrivate,
        consentGiven,
      });
      setSuccessMsg(
        isPrivate
          ? 'Your private note has been saved for the administrator only. It will not be displayed publicly.'
          : 'Thank you. Your memory has been submitted for moderation and will appear once approved.',
      );
      setTitle('');
      setBody('');
      setMediaUrl('');
      setDateLabel('');
      setConsentGiven(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save memory.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-12 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-4 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl mx-auto lg:mx-0">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Section 03 · Collaborative archive
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              The Memory Collection
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Firsthand accounts written by friends, family, and those who knew him in different seasons.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-5 min-h-[26px] sm:min-h-[44px] py-2.5 sm:px-6 sm:py-3 bg-[#232323] text-[#F5F1E9] text-sm font-medium hover:bg-[#3A3834] transition-colors self-center lg:self-auto whitespace-nowrap cursor-pointer"
          >
            <PenLine className="w-4 h-4" strokeWidth={1.5} />
            <span>{showForm ? 'Close form' : 'Share a memory'}</span>
          </button>
        </div>

        {/* The Four Reflection Prompts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 pt-6 sm:pt-10">
          {MEMORY_PROMPTS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                setPromptKey(p.key);
                setShowForm(true);
              }}
              className={`text-center sm:text-left p-3.5 sm:p-5 border transition-colors cursor-pointer ${
                promptKey === p.key && showForm
                  ? 'border-[#617565] bg-[#EDE6DA]'
                  : 'border-[#D8D1C6] bg-[#FAF7F2] hover:border-[#8B7460]'
              }`}
            >
              <div className="font-serif text-[10.5px] sm:text-xl text-[#232323] leading-snug">{p.question}</div>
              <p className="text-[11.5px] sm:text-xs text-[#635D54] mt-1.5 sm:mt-2 leading-relaxed">{p.hint}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Contribution Form */}
      {showForm && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="border-b border-[#D8D1C6] bg-[#EFE9DE]"
        >
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12 space-y-4 sm:space-y-5">
            <h2 className="font-serif text-[12px] sm:text-3xl text-[#232323]">Add your memory</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <label className="block space-y-1.5 text-xs text-[#5E584F]">
                <span>Reflection prompt</span>
                <select
                  value={promptKey}
                  onChange={(e) => setPromptKey(e.target.value as MemoryPromptKey)}
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] focus:border-[#617565] focus:outline-none"
                >
                  {MEMORY_PROMPTS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.question}
                    </option>
                  ))}
                  <option value="general">General memory</option>
                </select>
              </label>
              <label className="block space-y-1.5 text-xs text-[#5E584F]">
                <span>Format</span>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as MemoryFormat)}
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] focus:border-[#617565] focus:outline-none"
                >
                  {Object.entries(FORMAT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1.5 text-xs text-[#5E584F]">
              <span>Title *</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={160}
                placeholder="Give this memory a brief title"
                className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] focus:border-[#617565] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 text-xs text-[#5E584F]">
              <span>Your story *</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                rows={5}
                maxLength={4000}
                placeholder="Write as much or as little as feels right."
                className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] focus:border-[#617565] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <label className="block space-y-1.5 text-xs text-[#5E584F]">
                <span>Your name (optional)</span>
                <input
                  value={contributorName}
                  onChange={(e) => setContributorName(e.target.value)}
                  disabled={isAnonymous}
                  maxLength={100}
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] disabled:opacity-50 focus:border-[#617565] focus:outline-none"
                />
              </label>
              <label className="block space-y-1.5 text-xs text-[#5E584F]">
                <span>Category</span>
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  maxLength={60}
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] focus:border-[#617565] focus:outline-none"
                />
              </label>
              <label className="block space-y-1.5 text-xs text-[#5E584F]">
                <span>Approximate date</span>
                <input
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  maxLength={60}
                  placeholder="e.g., Summer 2018"
                  className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm text-[#232323] focus:border-[#617565] focus:outline-none"
                />
              </label>
            </div>

            {format !== 'text' && format !== 'note' && (
              <MediaInput
                label={`Attach ${format}`}
                value={mediaUrl}
                onChange={setMediaUrl}
                kind={format === 'photo' ? 'image' : format}
                folder="memories"
              />
            )}

            <div className="space-y-2.5 pt-2 border-t border-[#D8D1C6]">
              <label className="flex items-start gap-2.5 text-xs text-[#4A4640] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="mt-0.5 accent-[#617565]"
                />
                <span>Display as anonymous contributor</span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-[#4A4640] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="mt-0.5 accent-[#617565]"
                />
                <span>Keep private (visible only to the memorial administrator)</span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-[#4A4640] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="mt-0.5 accent-[#617565]"
                />
                <span>
                  I consent to storing this memory in the archive and understand public submissions require administrator approval.
                </span>
              </label>
            </div>

            {errorMsg && <p className="text-xs text-[#8C2D19]">{errorMsg}</p>}
            {successMsg && <p className="text-xs text-[#3C5741]">{successMsg}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-[#232323] text-[#F5F1E9] text-sm font-medium hover:bg-[#3A3834] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit memory for review'}
            </button>
          </form>
        </motion.section>
      )}

      {/* Filter Bar & Editorial Grid */}
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12">
        <div className="flex flex-col md:flex-row items-center justify-center md:justify-between gap-4 pb-8 border-b border-[#D8D1C6]">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#232323] text-[#F5F1E9]'
                    : 'border border-[#D8D1C6] text-[#5E584F] hover:border-[#232323]'
                }`}
              >
                {cat === 'all' ? 'All categories' : cat}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-center md:justify-end gap-3">
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as 'all' | MemoryFormat)}
              aria-label="Filter by format"
              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-1.5 text-xs text-[#232323]"
            >
              <option value="all">All formats</option>
              {Object.entries(FORMAT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input
              value={contributorFilter}
              onChange={(e) => setContributorFilter(e.target.value)}
              placeholder="Filter by contributor..."
              className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-1.5 text-xs text-[#232323] w-48"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 sm:py-16 text-center space-y-3 sm:space-y-4">
            <h2 className="font-serif text-[12px] sm:text-3xl text-[#232323]">No matching accounts yet</h2>
            <p className="text-[9.5px] sm:text-sm text-[#5E584F] max-w-lg mx-auto leading-relaxed">
              Submitted stories, photographs, audio notes, and short remembrances appear here once reviewed.
            </p>
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="px-5 min-h-[26px] sm:min-h-[44px] py-2.5 bg-[#232323] text-[#F5F1E9] text-sm hover:bg-[#3A3834] cursor-pointer"
            >
              Share the first memory
            </button>
          </div>
        ) : (
          <div className="columns-1 md:columns-2 lg:columns-3 gap-4 sm:gap-7 space-y-4 sm:space-y-7 pt-6 sm:pt-10">
            {filtered.map((mem) => (
              <article
                key={mem.id}
                className={`break-inside-avoid border border-[#D8D1C6] text-center sm:text-left ${
                  mem.format === 'note'
                    ? 'bg-[#EFE7D8] p-4 sm:p-7'
                    : 'bg-[#FAF7F2] p-4 sm:p-6'
                } space-y-3 sm:space-y-4`}
              >
                {mem.mediaUrl && mem.format === 'photo' && (
                  <div className="overflow-hidden border border-[#E4DDD1] bg-[#E9E1D5]">
                    <ArchiveImage
                      src={mem.mediaUrl}
                      alt={mem.title}
                      className="w-full h-auto max-h-80 object-cover"
                    />
                  </div>
                )}
                {mem.mediaUrl && mem.format === 'video' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-[#6E5B4A]">
                      <Film className="w-3.5 h-3.5" /> Video memory
                    </div>
                    <VideoPlayer src={mem.mediaUrl} title={mem.title} className="w-full bg-[#181816]" />
                  </div>
                )}
                {mem.mediaUrl && mem.format === 'audio' && (
                  <div className="space-y-2 p-3 bg-[#EDE6DA]">
                    <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-[#6E5B4A]">
                      <Mic className="w-3.5 h-3.5" /> Audio memory
                    </div>
                    <audio src={mem.mediaUrl} controls className="w-full" />
                  </div>
                )}

                {(() => {
                  const parsed = parseMemoryEntry(mem);
                  const meta = parsed.meta;
                  const relatedPeople = meta?.relatedPeople || [];
                  const tags = meta?.tags || [];
                  const mediaSuitability = meta?.mediaSuitability || [];
                  return (
                    <>
                      <div className="space-y-2">
                        <div className="text-xs text-[#6E5B4A] tabular-nums">
                          {mem.category} · {mem.dateLabel || formatTimestamp(mem.createdAt)}
                          {meta?.memoryType ? ` · ${meta.memoryType}` : ''}
                        </div>
                        <h3 className="font-serif text-2xl text-[#232323] leading-snug">
                          {mem.title}
                        </h3>
                        {meta?.subtitle && (
                          <p className="font-serif italic text-sm text-[#6E5B4A] -mt-1">
                            {meta.subtitle}
                          </p>
                        )}
                        <p
                          className={`text-sm text-[#403C36] leading-relaxed whitespace-pre-line ${
                            mem.format === 'note' ? 'font-serif italic text-[17px]' : ''
                          }`}
                        >
                          {parsed.cleanBody}
                        </p>
                        {meta && (meta.location || relatedPeople.length > 0 || tags.length > 0) && (
                          <div className="pt-2 space-y-1 text-[11.5px] text-[#5E584F]">
                            {meta.location && (
                              <div>
                                <span className="text-[#786D5F]">Location:</span> {meta.location}
                              </div>
                            )}
                            {relatedPeople.length > 0 && (
                              <div>
                                <span className="text-[#786D5F]">Related people:</span>{' '}
                                {relatedPeople.join(', ')}
                              </div>
                            )}
                            {tags.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="px-1.5 py-0.5 bg-[#EFEAE0] text-[#5E584F] text-[10.5px]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#E6DFD3] flex flex-wrap items-center justify-between gap-2 text-xs text-[#685545]">
                        <span>{formatContributor(mem.contributorName, mem.isAnonymous)}</span>
                        {meta && (
                          <span className="text-[11px] text-[#786D5F]">
                            {getVerificationStatusLabel(meta.verificationStatus)}
                            {!mem.mediaUrl && mediaSuitability.length > 0
                              ? ' · Suitable for future photos'
                              : ''}
                          </span>
                        )}
                      </div>
                    </>
                  );
                })()}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
