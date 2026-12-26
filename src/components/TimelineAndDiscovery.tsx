import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, Shuffle } from 'lucide-react';
import type { MemorialArchiveData, SectionId } from '../types/memorial';
import { parseMemoryEntry } from '../lib/personalMemoryMeta';

interface UnifiedArchiveEntry {
  id: string;
  category:
    | 'conversation'
    | 'media'
    | 'voice'
    | 'social'
    | 'link'
    | 'favorite'
    | 'place'
    | 'document'
    | 'person'
    | 'museum'
    | 'memory'
    | 'table';
  categoryLabel: string;
  targetSection: SectionId;
  title: string;
  snippet: string;
  dateLabel: string;
  year: string;
  month: string;
  platform: string;
  people: string[];
  chapter: string;
}

function extractYearMonth(raw: string): { year: string; month: string } {
  if (!raw) return { year: '', month: '' };
  const iso = raw.match(/(\d{4})-(\d{2})/);
  if (iso) return { year: iso[1], month: iso[2] };
  const yr = raw.match(/\b(19\d{2}|20\d{2})\b/);
  if (yr) return { year: yr[1], month: '' };
  return { year: '', month: '' };
}

function buildUnifiedIndex(data: MemorialArchiveData): UnifiedArchiveEntry[] {
  const entries: UnifiedArchiveEntry[] = [];

  data.conversations.forEach((c) => {
    const { year, month } = extractYearMonth(c.dateStart);
    entries.push({
      id: `conv-${c.id}`,
      category: 'conversation',
      categoryLabel: 'Conversation',
      targetSection: 'conversations',
      title: c.title,
      snippet: c.description || `${c.messageCount} messages with ${c.participants.join(', ')}`,
      dateLabel: c.dateStart ? `${c.dateStart}${c.dateEnd && c.dateEnd !== c.dateStart ? ` – ${c.dateEnd}` : ''}` : '',
      year,
      month,
      platform: c.platform,
      people: c.participants,
      chapter: c.groupType,
    });
  });

  data.mediaItems.forEach((m) => {
    const { year, month } = extractYearMonth(m.originalDate);
    entries.push({
      id: `med-${m.id}`,
      category: 'media',
      categoryLabel: m.mediaType === 'video' ? 'Video' : 'Photograph',
      targetSection: 'media',
      title: m.title,
      snippet: m.caption || m.locationName || m.album,
      dateLabel: m.originalDate,
      year,
      month,
      platform: m.source || 'album',
      people: m.peopleTags,
      chapter: m.album,
    });
  });

  data.audioRecordings.forEach((a) => {
    entries.push({
      id: `aud-${a.id}`,
      category: 'voice',
      categoryLabel: 'Voice & Audio',
      targetSection: 'voices',
      title: a.title,
      snippet: a.description || a.transcript,
      dateLabel: '',
      year: '',
      month: '',
      platform: a.category,
      people: a.isAnonymous ? [] : [a.contributorName].filter(Boolean),
      chapter: a.category,
    });
  });

  data.socialPosts.forEach((s) => {
    const { year, month } = extractYearMonth(s.publicationDate);
    entries.push({
      id: `soc-${s.id}`,
      category: 'social',
      categoryLabel: 'Social Media',
      targetSection: 'social',
      title: s.title,
      snippet: s.caption || s.commentsContext,
      dateLabel: s.publicationDate,
      year,
      month,
      platform: s.platform,
      people: [],
      chapter: s.platform,
    });
  });

  data.sharedLinks.forEach((l) => {
    const { year, month } = extractYearMonth(l.sharedDate);
    entries.push({
      id: `lnk-${l.id}`,
      category: 'link',
      categoryLabel: 'Shared Link',
      targetSection: 'links',
      title: l.title,
      snippet: l.description || l.url,
      dateLabel: l.sharedDate,
      year,
      month,
      platform: l.platform || 'web',
      people: l.sharedBy ? [l.sharedBy] : [],
      chapter: l.platform || 'digital footprint',
    });
  });

  data.favorites.forEach((f) => {
    entries.push({
      id: `fav-${f.id}`,
      category: 'favorite',
      categoryLabel: 'Music & Entertainment',
      targetSection: 'favorites',
      title: f.title,
      snippet: f.associatedMemory || f.reasonAdded || f.creator,
      dateLabel: '',
      year: '',
      month: '',
      platform: f.kind,
      people: [],
      chapter: f.kind,
    });
  });

  data.places.forEach((p) => {
    const { year, month } = extractYearMonth(p.visitDate);
    entries.push({
      id: `plc-${p.id}`,
      category: 'place',
      categoryLabel: 'Place',
      targetSection: 'places',
      title: p.name,
      snippet: p.description || p.memoryNotes,
      dateLabel: p.visitDate,
      year,
      month,
      platform: 'place',
      people: p.relatedPeople,
      chapter: 'places',
    });
  });

  data.documents.forEach((d) => {
    const { year, month } = extractYearMonth(d.originalDate);
    entries.push({
      id: `doc-${d.id}`,
      category: 'document',
      categoryLabel: 'Document',
      targetSection: 'documents',
      title: d.title,
      snippet: d.description || d.relatedNote,
      dateLabel: d.originalDate,
      year,
      month,
      platform: d.collectionType,
      people: [],
      chapter: d.collectionType,
    });
  });

  data.people.forEach((per) => {
    entries.push({
      id: `per-${per.id}`,
      category: 'person',
      categoryLabel: 'Person',
      targetSection: 'people',
      title: per.displayName,
      snippet: per.description || per.sharedMemoriesNote || per.relationship,
      dateLabel: '',
      year: '',
      month: '',
      platform: per.category,
      people: [per.displayName],
      chapter: per.category,
    });
  });

  data.museumItems.forEach((mi) => {
    const { year, month } = extractYearMonth(mi.dateLabel);
    entries.push({
      id: `mus-${mi.id}`,
      category: 'museum',
      categoryLabel: 'Museum Exhibit',
      targetSection: 'museum',
      title: mi.title,
      snippet: mi.description || mi.subtitle,
      dateLabel: mi.dateLabel,
      year,
      month,
      platform: mi.kind,
      people: [],
      chapter: mi.category || mi.roomId,
    });
  });

  data.memories.forEach((mem) => {
    const parsed = parseMemoryEntry(mem);
    const { year, month } = extractYearMonth(mem.dateLabel);
    const people = Array.from(
      new Set([
        ...(mem.isAnonymous ? [] : [mem.contributorName].filter(Boolean)),
        ...(parsed.meta?.relatedPeople || []),
      ]),
    );
    entries.push({
      id: `mem-${mem.id}`,
      category: 'memory',
      categoryLabel: 'Shared Memory',
      targetSection: 'memories',
      title: mem.title,
      snippet: parsed.cleanBody,
      dateLabel: mem.dateLabel,
      year,
      month,
      platform: mem.format,
      people,
      chapter: mem.category || 'memories',
    });
  });

  data.tableEntries.forEach((t) => {
    entries.push({
      id: `tbl-${t.id}`,
      category: 'table',
      categoryLabel: 'Table of Memories',
      targetSection: 'table',
      title: t.title,
      snippet: t.body,
      dateLabel: '',
      year: '',
      month: '',
      platform: t.category,
      people: t.isAnonymous ? [] : [t.contributorName].filter(Boolean),
      chapter: t.category,
    });
  });

  return entries;
}

// -----------------------------------------------------------------------------
// Life Timeline
// -----------------------------------------------------------------------------
export function TimelineSection({
  data,
  onNavigate,
}: {
  data: MemorialArchiveData;
  onNavigate: (section: SectionId) => void;
}) {
  const index = useMemo(() => buildUnifiedIndex(data), [data]);
  const [yearFilter, setYearFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const years = useMemo(() => {
    const s = new Set<string>();
    index.forEach((e) => {
      if (e.year) s.add(e.year);
    });
    return Array.from(s).sort();
  }, [index]);

  const categories = useMemo(() => {
    const s = new Set<string>();
    index.forEach((e) => s.add(e.categoryLabel));
    return ['all', ...Array.from(s).sort()];
  }, [index]);

  const dated = useMemo(() => {
    return index
      .filter((e) => Boolean(e.year))
      .filter((e) => (yearFilter === 'all' ? true : e.year === yearFilter))
      .filter((e) => (typeFilter === 'all' ? true : e.categoryLabel === typeFilter))
      .sort((a, b) => `${a.year}-${a.month || '00'}`.localeCompare(`${b.year}-${b.month || '00'}`));
  }, [index, yearFilter, typeFilter]);

  const undated = useMemo(
    () =>
      index
        .filter((e) => !e.year)
        .filter((e) => (typeFilter === 'all' ? true : e.categoryLabel === typeFilter)),
    [index, typeFilter],
  );

  const groupedByYear = useMemo(() => {
    const map = new Map<string, UnifiedArchiveEntry[]>();
    dated.forEach((e) => {
      const list = map.get(e.year) || [];
      list.push(e);
      map.set(e.year, list);
    });
    return Array.from(map.entries());
  }, [dated]);

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">Dated Archive</p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              Every Record in Sequence
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Approved photographs, chats, places, and papers with verified dates arrange themselves by year; undated items stay clearly marked.
            </p>
          </div>
          <p className="text-xs text-[#5E584F] tabular-nums">
            {dated.length} dated · {undated.length} undated
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-8">
          <select
            aria-label="Filter by year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
          >
            <option value="all">All years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by archive type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'All archive types' : c}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12 space-y-8 sm:space-y-14">
        {groupedByYear.length === 0 && undated.length === 0 ? (
          <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 sm:p-12 text-center space-y-3 sm:space-y-4">
            <h2 className="font-serif text-[12px] sm:text-3xl leading-tight">Waiting for dated records</h2>
            <p className="text-[9.5px] sm:text-sm text-[#5E584F] max-w-xl mx-auto leading-relaxed">
              Once photographs, conversations, social posts, papers, or places carry confirmed dates, they arrange themselves by year across this sequence.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-sm cursor-pointer"
            >
              Open Administrator Dashboard
            </button>
          </div>
        ) : (
          <>
            {groupedByYear.map(([yr, items]) => (
              <div key={yr} className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-2 md:sticky md:top-28 text-center md:text-left">
                  <div className="font-serif text-3xl sm:text-5xl text-[#685545] tabular-nums">{yr}</div>
                  <div className="text-xs text-[#6E675E] mt-1 tabular-nums">{items.length} records</div>
                </div>
                <div className="md:col-span-10 divide-y divide-[#D8D1C6] border-t border-[#D8D1C6]">
                  {items.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onNavigate(entry.targetSection)}
                      className="w-full py-5 text-center sm:text-left flex flex-col sm:flex-row items-center sm:items-baseline justify-between gap-4 group cursor-pointer"
                    >
                      <div className="space-y-1 max-w-2xl">
                        <div className="text-[11px] uppercase tracking-[0.08em] text-[#6E5B4A] tabular-nums">
                          {entry.categoryLabel} · {entry.dateLabel}
                        </div>
                        <div className="font-serif text-2xl group-hover:text-[#445648] transition-colors">
                          {entry.title}
                        </div>
                        {entry.snippet && (
                          <p className="text-sm text-[#5E584F] line-clamp-2">{entry.snippet}</p>
                        )}
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#8B7460] shrink-0 self-center" strokeWidth={1.5} />
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {yearFilter === 'all' && undated.length > 0 && (
              <div className="pt-8 border-t border-[#D8D1C6] space-y-6">
                <div className="text-center sm:text-left">
                  <h2 className="font-serif text-[12px] sm:text-3xl text-[#232323]">Date unknown or approximate</h2>
                  <p className="text-xs text-[#6E675E] mt-1">
                    Kept separate until verified, rather than given a guessed year.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {undated.slice(0, 24).map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onNavigate(entry.targetSection)}
                      className="text-center sm:text-left border border-[#D8D1C6] bg-[#FAF7F2] p-5 space-y-1.5 hover:border-[#617565] transition-colors cursor-pointer"
                    >
                      <div className="text-[11px] uppercase tracking-[0.08em] text-[#6E5B4A]">
                        {entry.categoryLabel} · Date unknown
                      </div>
                      <div className="font-serif text-xl">{entry.title}</div>
                      {entry.snippet && (
                        <p className="text-xs text-[#5E584F] line-clamp-2">{entry.snippet}</p>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Central Search & Random Memory Discovery
// -----------------------------------------------------------------------------
export function SearchAndDiscoverySection({
  data,
  initialQuery = '',
  onConsumeInitialQuery,
  onNavigate,
}: {
  data: MemorialArchiveData;
  initialQuery?: string;
  onConsumeInitialQuery?: () => void;
  onNavigate: (section: SectionId) => void;
}) {
  const index = useMemo(() => buildUnifiedIndex(data), [data]);
  const [queryText, setQueryText] = useState(initialQuery);
  const [category, setCategory] = useState('all');
  const [year, setYear] = useState('all');
  const [platform, setPlatform] = useState('all');
  const [randomItem, setRandomItem] = useState<UnifiedArchiveEntry | null>(null);

  useEffect(() => {
    if (initialQuery) {
      setQueryText(initialQuery);
      onConsumeInitialQuery?.();
    }
  }, [initialQuery, onConsumeInitialQuery]);

  const years = useMemo(() => {
    const s = new Set<string>();
    index.forEach((e) => {
      if (e.year) s.add(e.year);
    });
    return Array.from(s).sort();
  }, [index]);

  const platforms = useMemo(() => {
    const s = new Set<string>();
    index.forEach((e) => {
      if (e.platform) s.add(e.platform);
    });
    return Array.from(s).sort();
  }, [index]);

  const results = useMemo(() => {
    const needle = queryText.trim().toLowerCase();
    return index.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (year !== 'all' && entry.year !== year) return false;
      if (platform !== 'all' && entry.platform !== platform) return false;
      if (!needle) return true;
      return (
        entry.title.toLowerCase().includes(needle) ||
        entry.snippet.toLowerCase().includes(needle) ||
        entry.people.some((p) => p.toLowerCase().includes(needle)) ||
        entry.chapter.toLowerCase().includes(needle) ||
        entry.dateLabel.toLowerCase().includes(needle)
      );
    });
  }, [index, queryText, category, year, platform]);

  const pickRandom = () => {
    if (index.length === 0) return;
    if (index.length === 1) {
      setRandomItem(index[0]);
      return;
    }
    let next = index[Math.floor(Math.random() * index.length)];
    if (randomItem && next.id === randomItem.id) {
      next = index[(index.indexOf(next) + 1) % index.length];
    }
    setRandomItem(next);
  };

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6] space-y-4 sm:space-y-6">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-4 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Archive Search
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              Search Every Saved Trace
            </h1>
          </div>
          <button
            type="button"
            onClick={pickRandom}
            disabled={index.length === 0}
            className="inline-flex items-center justify-center gap-2 px-5 min-h-[26px] sm:min-h-[44px] py-2.5 bg-[#617565] text-[#F5F1E9] text-xs font-medium hover:bg-[#445648] disabled:opacity-40 cursor-pointer shrink-0 w-full max-w-[260px] sm:w-auto sm:max-w-none self-center lg:self-auto"
          >
            <Shuffle className="w-3.5 h-3.5" /> Discover another memory
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-[#8B7460] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search titles, people, notes, places, platforms, dates..."
              className="w-full bg-[#FAF7F2] border border-[#D8D1C6] pl-10 pr-4 py-2.5 text-sm text-[#232323]"
            />
          </div>
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="md:col-span-2 bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2.5 text-xs"
          >
            <option value="all">All categories</option>
            <option value="conversation">Conversations</option>
            <option value="media">Photographs & Videos</option>
            <option value="voice">Voice & Audio</option>
            <option value="social">Social Media</option>
            <option value="link">Shared Links</option>
            <option value="favorite">Music & Entertainment</option>
            <option value="place">Places</option>
            <option value="document">Documents</option>
            <option value="person">People</option>
            <option value="museum">Museum</option>
            <option value="memory">Memories</option>
            <option value="table">Table of Memories</option>
          </select>
          <select
            aria-label="Filter by year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="md:col-span-2 bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2.5 text-xs"
          >
            <option value="all">All years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by source or type"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="md:col-span-2 bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2.5 text-xs"
          >
            <option value="all">All sources</option>
            {platforms.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-6 sm:py-10 space-y-5 sm:space-y-8">
        {randomItem && (
          <div className="border border-[#617565] bg-[#EAEFE9] p-4 sm:p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-4 sm:gap-6 text-center md:text-left">
            <div className="space-y-1.5 sm:space-y-2 max-w-2xl">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#445648]">
                Random Memory Discovery · {randomItem.categoryLabel}
                {randomItem.dateLabel ? ` · ${randomItem.dateLabel}` : ''}
              </p>
              <h2 className="font-serif text-[12px] sm:text-3xl text-[#232323] leading-tight">{randomItem.title}</h2>
              {randomItem.snippet && (
                <p className="text-[9.5px] sm:text-sm text-[#3E4B40] leading-relaxed">{randomItem.snippet}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center md:justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate(randomItem.targetSection)}
                className="px-4 py-2 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer"
              >
                Open section
              </button>
              <button
                type="button"
                onClick={pickRandom}
                className="px-4 py-2 border border-[#445648] text-[#2F4533] text-xs cursor-pointer"
              >
                Discover another memory
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2 text-xs text-[#5E584F] tabular-nums text-center sm:text-left">
          <span>
            Showing {results.length} of {index.length} approved archive records
          </span>
          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              className="underline underline-offset-4 cursor-pointer"
            >
              Clear search
            </button>
          )}
        </div>

        {results.length === 0 ? (
          <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-12 text-center space-y-2">
            <h2 className="font-serif text-2xl">
              {index.length === 0 ? 'Archive is ready to be populated' : 'No matching records'}
            </h2>
            <p className="text-xs text-[#5E584F]">
              {index.length === 0
                ? 'Approved records from every section will appear here automatically.'
                : 'Try adjusting your search keywords or filters.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#D8D1C6] border-y border-[#D8D1C6] bg-[#FAF7F2]">
            {results.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onNavigate(entry.targetSection)}
                className="w-full p-5 md:p-6 text-center sm:text-left flex flex-col sm:flex-row items-center justify-between gap-4 hover:bg-[#F1ECE2] transition-colors cursor-pointer"
              >
                <div className="space-y-1 max-w-3xl">
                  <div className="text-[11px] uppercase tracking-[0.08em] text-[#6E5B4A] tabular-nums">
                    {entry.categoryLabel}
                    {entry.dateLabel ? ` · ${entry.dateLabel}` : ''}
                    {entry.people.length > 0 ? ` · ${entry.people.slice(0, 3).join(', ')}` : ''}
                  </div>
                  <div className="font-serif text-2xl">{entry.title}</div>
                  {entry.snippet && (
                    <p className="text-sm text-[#5E584F] line-clamp-2">{entry.snippet}</p>
                  )}
                </div>
                <ArrowRight className="w-4 h-4 text-[#8B7460] shrink-0" strokeWidth={1.5} />
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
