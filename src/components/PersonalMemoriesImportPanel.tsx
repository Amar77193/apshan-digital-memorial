import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  ImagePlus,
  Link2,
  Lock,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  APSHAN_PERSONAL_MEMORIES,
  APSHAN_PERSONAL_MEMORY_LINKS,
  PERSONAL_MEMORY_CLARIFICATION_SUMMARY,
} from '../lib/apshanPersonalMemories';
import {
  encodeMemoryBodyWithMeta,
  findMatchingMemory,
  getReviewTierLabel,
  normalizeMemoryText,
} from '../lib/personalMemoryMeta';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { FavoriteItem, MemoryEntry, MemoryLink } from '../types/memorial';

interface PersonalMemoriesImportPanelProps {
  existingMemories: MemoryEntry[];
  onImported: () => Promise<void>;
  onFlash: (message: string) => void;
}

interface ImportReport {
  createdCount: number;
  skippedExistingCount: number;
  matchedTitleCount: number;
  sourceNotesSaved: number;
  linksCreated: number;
  matchedExistingTitles: string[];
}

export function PersonalMemoriesImportPanel({
  existingMemories,
  onImported,
  onFlash,
}: PersonalMemoriesImportPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [report, setReport] = useState<ImportReport | null>(null);
  const [showClarifications, setShowClarifications] = useState(false);

  const inspection = useMemo(() => {
    const items = APSHAN_PERSONAL_MEMORIES.map((draft) => {
      const match = findMatchingMemory(draft, existingMemories);
      return {
        draft,
        match,
        status: match
          ? match.reason === 'same_title'
            ? ('title_match' as const)
            : ('saved' as const)
          : ('ready' as const),
      };
    });
    const readyCount = items.filter((i) => i.status === 'ready').length;
    const savedCount = items.filter((i) => i.status === 'saved').length;
    const matchCount = items.filter((i) => i.status === 'title_match').length;
    const extraReviewCount = items.filter((i) => i.draft.reviewTier !== 'standard_review').length;
    return { items, readyCount, savedCount, matchCount, extraReviewCount };
  }, [existingMemories]);

  const handleImportDrafts = async () => {
    if (importing) return;
    setImporting(true);
    setErrorMsg('');
    setReport(null);

    try {
      // Check existing privateArchive, memoryLinks, and favorites (for Mirzapur cross-link)
      const [existingLinksSnap, existingFavSnap, existingPrivSnap] = await Promise.all([
        getDocs(query(collection(db, 'memoryLinks'), limit(250))).catch(() => null),
        getDocs(query(collection(db, 'favorites'), limit(200))).catch(() => null),
        getDocs(query(collection(db, 'privateArchive'), limit(250))).catch(() => null),
      ]);

      const existingLinkIds = new Set(existingLinksSnap?.docs.map((d) => d.id) || []);
      const existingPrivIds = new Set(existingPrivSnap?.docs.map((d) => d.id) || []);
      const existingFavs: FavoriteItem[] =
        existingFavSnap?.docs.map(
          (d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as FavoriteItem,
        ) || [];

      let createdCount = 0;
      let skippedExistingCount = 0;
      let matchedTitleCount = 0;
      let sourceNotesSaved = 0;
      let linksCreated = 0;
      const matchedExistingTitles: string[] = [];

      // Map draft ID -> actual memory doc ID in Firestore (never duplicate existing matches)
      const resolvedMemoryId = new Map<string, string>();

      for (const draft of APSHAN_PERSONAL_MEMORIES) {
        const match = findMatchingMemory(draft, existingMemories);
        if (match) {
          resolvedMemoryId.set(draft.id, match.existing.id);
          if (match.reason === 'same_title') {
            matchedTitleCount += 1;
            matchedExistingTitles.push(`${draft.entryCode}: "${draft.title}" (matched "${match.existing.title}")`);
          } else {
            skippedExistingCount += 1;
          }
          continue;
        }

        const encodedBody = encodeMemoryBodyWithMeta(draft.description, {
          entryCode: draft.entryCode,
          subtitle: draft.subtitle,
          memoryType: draft.memoryType,
          location: draft.location,
          relatedPeople: draft.relatedPeople,
          relatedPlaces: draft.relatedPlaces,
          tags: draft.tags,
          mediaSuitability: draft.mediaSuitability,
          verificationStatus: draft.verificationStatus,
          reviewTier: draft.reviewTier,
          requiresExtraReview: draft.reviewTier !== 'standard_review',
          factualNote: draft.factualNote,
        });

        try {
          // ALWAYS save as Draft / Pending Review and Private initially
          await setDoc(doc(db, 'memories', draft.id), {
            promptKey: draft.promptKey,
            format: draft.format,
            title: draft.title.slice(0, 160),
            body: encodedBody,
            contributorName: '',
            isAnonymous: true,
            category: draft.category.slice(0, 60),
            mediaUrl: '',
            dateLabel: draft.dateLabel.slice(0, 60),
            status: 'pending',
            isPrivate: true,
            consentGiven: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          createdCount += 1;
          resolvedMemoryId.set(draft.id, draft.id);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `memories/${draft.id}`);
        }

        // Save original private source note strictly inside admin-only `privateArchive`
        const privId = `priv_${draft.id}`;
        if (!existingPrivIds.has(privId)) {
          const noteLines = [
            draft.privateSourceNote,
            draft.clarificationsNeeded.length
              ? `Clarifications needed: ${draft.clarificationsNeeded.join(' | ')}`
              : '',
            draft.mediaSuitability.length
              ? `Suitable for future media: ${draft.mediaSuitability.join(', ')}`
              : '',
          ]
            .filter(Boolean)
            .join('\n')
            .slice(0, 2000);

          try {
            await setDoc(doc(db, 'privateArchive', privId), {
              sourceType: 'personal_memory_source',
              filename: `${draft.entryCode}_${draft.id}`,
              platform: 'personal_recollection',
              byteSize: draft.privateSourceNote.length,
              recordCount: 1,
              notes: noteLines,
              createdAt: serverTimestamp(),
            });
            sourceNotesSaved += 1;
            existingPrivIds.add(privId);
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `privateArchive/${privId}`);
          }
        }
      }

      // Create description-grounded related memory links (isPublic: false until reviewed)
      for (const link of APSHAN_PERSONAL_MEMORY_LINKS) {
        if (existingLinkIds.has(link.id)) continue;
        const srcId = resolvedMemoryId.get(link.sourceId);
        const tgtId = resolvedMemoryId.get(link.targetId);
        if (!srcId || !tgtId || srcId === tgtId) continue;
        const payload: Omit<MemoryLink, 'id'> = {
          sourceKey: `memory:${srcId}`,
          targetKey: `memory:${tgtId}`,
          note: link.note.slice(0, 300),
          isPublic: false,
          createdAt: serverTimestamp(),
        };
        try {
          await setDoc(doc(db, 'memoryLinks', link.id), payload);
          linksCreated += 1;
          existingLinkIds.add(link.id);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `memoryLinks/${link.id}`);
        }
      }

      // Optional link to an existing live `Mirzapur` favorite if already saved in the archive
      const mirzapurFav = existingFavs.find(
        (f) => normalizeMemoryText(f.title) === 'mirzapur',
      );
      const entry13Id = resolvedMemoryId.get('pmem_13_hindi_korean_series');
      if (mirzapurFav && entry13Id && !existingLinkIds.has('lnkrel_pmem_13_mirzapur')) {
        try {
          await setDoc(doc(db, 'memoryLinks', 'lnkrel_pmem_13_mirzapur'), {
            sourceKey: `memory:${entry13Id}`,
            targetKey: `favorite:${mirzapurFav.id}`,
            note: 'Series explicitly remembered in Apshan’s viewing habits.',
            isPublic: false,
            createdAt: serverTimestamp(),
          });
          linksCreated += 1;
        } catch {
          // Non-fatal if link already exists or rules reject
        }
      }

      const finalReport: ImportReport = {
        createdCount,
        skippedExistingCount,
        matchedTitleCount,
        sourceNotesSaved,
        linksCreated,
        matchedExistingTitles,
      };
      setReport(finalReport);
      await onImported();
      onFlash(
        createdCount > 0
          ? `Saved ${createdCount} draft personal ${createdCount === 1 ? 'memory' : 'memories'} (Pending Review & Private).`
          : 'All 20 personal memory entries are already accounted for.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save draft personal memories.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-[#6E5B4A]">
            <FileText className="w-3.5 h-3.5" /> Personal Memories Collection · 20 Drafts
          </div>
          <h2 className="font-serif text-2xl text-[#232323]">
            Apshan’s Everyday Memories (Pending Review)
          </h2>
          <p className="text-xs text-[#5E584F] leading-relaxed">
            Saves all 20 personal recollections directly into the existing Memory Collection as{' '}
            <span className="font-medium text-[#232323]">Pending Review &amp; Private</span> drafts.
            Original source notes and factual reminders are stored strictly inside the admin-only{' '}
            <span className="font-medium text-[#232323]">Private Layer</span> so nothing sensitive is
            ever exposed publicly. No existing records are deleted or overwritten.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#4A4640] tabular-nums">
            <span>Ready to add: <strong>{inspection.readyCount}</strong></span>
            <span>Already saved: <strong>{inspection.savedCount}</strong></span>
            {inspection.matchCount > 0 && (
              <span className="text-[#8B5A2B]">Matching titles skipped: <strong>{inspection.matchCount}</strong></span>
            )}
            <span>Extra / family review flagged: <strong>{inspection.extraReviewCount}</strong></span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {inspection.readyCount > 0 && (
            <button
              type="button"
              disabled={importing}
              onClick={handleImportDrafts}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#445648] text-[#F5F1E9] text-xs font-medium hover:bg-[#354539] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {importing
                ? 'Saving drafts...'
                : `Save ${inspection.readyCount} Draft ${inspection.readyCount === 1 ? 'Memory' : 'Memories'} & Source Notes`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-2 border border-[#B8B3AA] text-xs text-[#3C3832] hover:border-[#232323] cursor-pointer"
          >
            {expanded ? 'Hide list' : 'Preview 20 entries'}
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-[#F7E8E4] border border-[#D4A69A] text-xs text-[#7D2614]">
          {errorMsg}
        </div>
      )}

      {report && (
        <div className="p-4 bg-[#EBF1EC] border border-[#B7C8BA] text-xs text-[#2E3F31] space-y-1.5">
          <div className="font-medium flex items-center gap-1.5">
            <Check className="w-4 h-4" /> Import Summary
          </div>
          <p className="tabular-nums">
            Created <strong>{report.createdCount}</strong> new draft {report.createdCount === 1 ? 'entry' : 'entries'} ·
            Skipped <strong>{report.skippedExistingCount}</strong> already saved ·
            Matched <strong>{report.matchedTitleCount}</strong> existing {report.matchedTitleCount === 1 ? 'title' : 'titles'} ·
            Saved <strong>{report.sourceNotesSaved}</strong> private source {report.sourceNotesSaved === 1 ? 'note' : 'notes'} ·
            Created <strong>{report.linksCreated}</strong> private related-memory {report.linksCreated === 1 ? 'link' : 'links'}.
          </p>
          {report.matchedExistingTitles.length > 0 && (
            <p className="text-[11px] text-[#5E4A2F]">
              Existing titles preserved untouched: {report.matchedExistingTitles.join('; ')}
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setShowClarifications((v) => !v)}
        className="inline-flex items-center gap-1.5 text-[11px] text-[#6E5B4A] hover:underline cursor-pointer"
      >
        <AlertTriangle className="w-3.5 h-3.5" />
        {showClarifications ? 'Hide clarification checklist' : 'View details still requiring clarification (7 items)'}
      </button>

      {showClarifications && (
        <ul className="p-4 bg-[#F5F1E9] border border-[#E4DDD1] space-y-1.5 text-xs text-[#4A4640] list-disc pl-6">
          {PERSONAL_MEMORY_CLARIFICATION_SUMMARY.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}

      {expanded && (
        <div className="border-t border-[#E4DDD1] pt-3 divide-y divide-[#E9E2D6] max-h-[420px] overflow-y-auto">
          {inspection.items.map(({ draft, status }) => (
            <div key={draft.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="tabular-nums text-[10px] tracking-[0.08em] uppercase text-[#6E5B4A]">
                    {draft.entryCode}
                  </span>
                  <span className="font-serif text-base text-[#232323]">{draft.title}</span>
                  {draft.reviewTier === 'family_review' && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#F4E4DF] text-[#7D2614] text-[10px]">
                      <Lock className="w-2.5 h-2.5" /> Admin only · Family review
                    </span>
                  )}
                  {draft.reviewTier === 'extra_review' && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#F5EBD9] text-[#7A4F16] text-[10px]">
                      <ShieldAlert className="w-2.5 h-2.5" /> Extra review
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#635D54]">
                  {draft.category} · {draft.dateLabel}
                  {draft.location ? ` · ${draft.location}` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[#6E5B4A]">
                  <span>{getReviewTierLabel(draft.reviewTier)}</span>
                  {draft.mediaSuitability.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <ImagePlus className="w-3 h-3" /> Future media suitable
                    </span>
                  )}
                  {APSHAN_PERSONAL_MEMORY_LINKS.some(
                    (l) => l.sourceId === draft.id || l.targetId === draft.id,
                  ) && (
                    <span className="inline-flex items-center gap-1">
                      <Link2 className="w-3 h-3" /> Linked to related memories
                    </span>
                  )}
                </div>
              </div>
              <span
                className={`text-[10.5px] px-2 py-0.5 shrink-0 self-start ${
                  status === 'saved'
                    ? 'bg-[#E5EEE7] text-[#354539]'
                    : status === 'title_match'
                      ? 'bg-[#F5EBD9] text-[#7A4F16]'
                      : 'bg-[#EDE7DB] text-[#5E584F]'
                }`}
              >
                {status === 'saved' ? 'Saved (Draft)' : status === 'title_match' ? 'Existing match' : 'Ready to add'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
