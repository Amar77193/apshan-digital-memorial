import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, ExternalLink, Eye, FileText, Lock, MapPin, Pause, Play, Search, Unlock, X } from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { CloseFriendsUnlockModal, ItemAccessGateShell } from './access/CloseFriendsGateView';
import { useAccessGate } from '../context/AccessGateContext';
import { sanitizeExternalUrl } from '../lib/firebase';
import {
  getDocumentDrivePreviewUrl,
  getDocumentTypeBadge,
  parseDocumentDriveAttachment,
  type DocumentDriveAttachment,
} from '../lib/documentDriveLink';
import type {
  DocumentCollectionType,
  FavoriteItem,
  FavoriteKind,
  LinkAvailability,
  PersonCategory,
  PersonProfile,
  PersonalDocument,
  PlaceMemory,
  SectionId,
  SharedLink,
  SocialPlatform,
  SocialPost,
} from '../types/memorial';

// -----------------------------------------------------------------------------
// Social Media Archive
// -----------------------------------------------------------------------------
const SOCIAL_PLATFORMS: { id: SocialPlatform | 'all'; label: string }[] = [
  { id: 'all', label: 'All platforms' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'other', label: 'Other' },
];

export function SocialArchiveSection({
  posts,
  onNavigate,
}: {
  posts: SocialPost[];
  onNavigate: (section: SectionId) => void;
}) {
  const [platform, setPlatform] = useState<SocialPlatform | 'all'>('all');
  const [unlockTarget, setUnlockTarget] = useState<{ id: string; title: string } | null>(null);
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();
  const getPostLockGate = useCallback(
    (id: string) => {
      const p = getPayloadForItem('socialPosts', id);
      if (!p || p.appearance !== 'close_preview_only') return null;
      const g = getGateById(p.gateId);
      if (!g || isGateUnlocked(g.id)) return null;
      return g;
    },
    [getPayloadForItem, getGateById, isGateUnlocked],
  );

  const filtered = useMemo(
    () => (platform === 'all' ? posts : posts.filter((p) => p.platform === platform)),
    [posts, platform],
  );

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">Social Media Archive</p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              Saved Social Posts
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Public posts kept with their original captions, publication dates, and outside links.
            </p>
          </div>
          <p className="text-[11px] sm:text-xs text-[#5E584F] tabular-nums">{posts.length} archived posts</p>
        </div>
        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-8">
          {SOCIAL_PLATFORMS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPlatform(p.id)}
              className={`px-4 py-2 text-xs whitespace-nowrap cursor-pointer ${
                platform === p.id
                  ? 'bg-[#232323] text-[#F5F1E9]'
                  : 'border border-[#D8D1C6] text-[#5E584F] hover:border-[#232323]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12">
        {filtered.length === 0 ? (
          <ArchiveEmptyState
            title="No social posts added yet"
            body="Curated posts from Facebook, Instagram, TikTok, or YouTube appear here with original links, dates, captions, and context. Private content is never pulled in automatically."
            actionLabel="Manage Social Archive"
            onAction={() => onNavigate('admin')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filtered.map((post) => {
              const lockGate = getPostLockGate(post.id);
              const locked = Boolean(lockGate);
              const safeOriginal = locked ? '' : sanitizeExternalUrl(post.originalUrl);
              return (
                <article
                  key={post.id}
                  className="border border-[#D8D1C6] bg-[#FAF7F2] flex flex-col justify-between text-center sm:text-left"
                >
                  <div>
                    {locked ? (
                      <div className="aspect-[4/3] bg-[#EFE9DF] border-b border-[#E3DDD2] flex flex-col items-center justify-center gap-2 px-4 text-center">
                        <Lock className="w-6 h-6 text-[#8B7460]" strokeWidth={1.6} />
                        <p className="text-[11px] uppercase tracking-[0.14em] text-[#8B7460] font-medium">
                          {lockGate?.noticeTitle || 'Close Friends Only'}
                        </p>
                      </div>
                    ) : (
                      post.mediaUrl && (
                        <div className="aspect-[4/3] overflow-hidden bg-[#E9E1D5] border-b border-[#E3DDD2]">
                          <ArchiveImage
                            src={post.mediaUrl}
                            alt={post.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )
                    )}
                    <div className="p-6 space-y-3">
                      <div className="text-[11px] uppercase tracking-[0.1em] text-[#6E5B4A] tabular-nums">
                        {post.platform} · {post.publicationDate || 'Date unknown'}
                        {post.datePrecision === 'approximate' ? ' (approx.)' : ''}
                      </div>
                      <h2 className="font-serif text-2xl leading-snug">{post.title}</h2>
                      {locked ? (
                        <p className="text-xs text-[#6B655B] leading-relaxed">
                          {lockGate?.noticeBody ||
                            'Original post details and external link are reserved for close friends and relatives.'}
                        </p>
                      ) : (
                        <>
                          {post.caption && (
                            <p className="text-sm text-[#4A4640] leading-relaxed whitespace-pre-line">
                              {post.caption}
                            </p>
                          )}
                          {post.commentsContext && (
                            <p className="text-xs font-serif italic text-[#685545] pt-2 border-t border-[#E4DDD1]">
                              {post.commentsContext}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  <div className="px-6 py-4 border-t border-[#E4DDD1] flex flex-wrap items-center justify-center sm:justify-between gap-3 text-xs text-[#6E675E]">
                    <span className="truncate">{locked ? 'Protected record' : post.sourceLabel || 'Archive record'}</span>
                    {locked ? (
                      <button
                        type="button"
                        onClick={() => setUnlockTarget({ id: post.id, title: post.title })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#445648] text-[#FAF7F2] text-xs hover:bg-[#37463A] cursor-pointer shrink-0"
                      >
                        <Unlock className="w-3 h-3" /> Unlock
                      </button>
                    ) : safeOriginal ? (
                      <a
                        href={safeOriginal}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                        className="inline-flex items-center gap-1 text-[#232323] underline underline-offset-4 shrink-0"
                      >
                        Original <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <CloseFriendsUnlockModal
        target={
          unlockTarget
            ? { collection: 'socialPosts', recordId: unlockTarget.id, title: unlockTarget.title }
            : null
        }
        onClose={() => setUnlockTarget(null)}
      />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Shared Links & Digital Footprints
// -----------------------------------------------------------------------------
const AVAILABILITY_LABELS: Record<LinkAvailability, string> = {
  live: 'Available online',
  unavailable: 'No longer online',
  archived_copy: 'Archived reference preserved',
};

export function SharedLinksSection({
  links,
  onNavigate,
}: {
  links: SharedLink[];
  onNavigate: (section: SectionId) => void;
}) {
  const [availabilityFilter, setAvailabilityFilter] = useState<LinkAvailability | 'all'>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [unlockTarget, setUnlockTarget] = useState<{ id: string; title: string } | null>(null);
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();
  const getLinkLockGate = useCallback(
    (id: string) => {
      const p = getPayloadForItem('sharedLinks', id);
      if (!p || p.appearance !== 'close_preview_only') return null;
      const g = getGateById(p.gateId);
      if (!g || isGateUnlocked(g.id)) return null;
      return g;
    },
    [getPayloadForItem, getGateById, isGateUnlocked],
  );

  const platforms = useMemo(() => {
    const s = new Set<string>();
    links.forEach((l) => s.add(l.platform || 'Web'));
    return ['all', ...Array.from(s)];
  }, [links]);

  const filtered = useMemo(
    () =>
      links.filter((l) => {
        if (availabilityFilter !== 'all' && l.availability !== availabilityFilter) return false;
        if (platformFilter !== 'all' && (l.platform || 'Web') !== platformFilter) return false;
        return true;
      }),
    [links, availabilityFilter, platformFilter],
  );

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Shared Links & Footprints
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              Links Passed Along
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Articles, videos, and pages shared inside everyday chats — with dates and availability notes.
            </p>
          </div>
          <p className="text-[11px] sm:text-xs text-[#5E584F] tabular-nums">{links.length} saved links</p>
        </div>

        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-8">
          <select
            aria-label="Filter by availability"
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as LinkAvailability | 'all')}
            className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
          >
            <option value="all">All availability states</option>
            <option value="live">Available online</option>
            <option value="unavailable">No longer online</option>
            <option value="archived_copy">Archived reference preserved</option>
          </select>
          <select
            aria-label="Filter by platform"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="bg-[#FAF7F2] border border-[#D8D1C6] px-3 py-2 text-xs text-[#232323]"
          >
            {platforms.map((p) => (
              <option key={p} value={p}>
                {p === 'all' ? 'All sources' : p}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12">
        {filtered.length === 0 ? (
          <ArchiveEmptyState
            title="No shared links logged yet"
            body="Keep track of URLs passed along in chats or saved bookmarks, noting who shared them, when, and whether the original page stays online."
            actionLabel="Manage Shared Links"
            onAction={() => onNavigate('admin')}
          />
        ) : (
          <div className="divide-y divide-[#D8D1C6] border-y border-[#D8D1C6] bg-[#FAF7F2]">
            {filtered.map((link) => {
              const lockGate = getLinkLockGate(link.id);
              const locked = Boolean(lockGate);
              const safeHref = locked ? '' : sanitizeExternalUrl(link.url);
              return (
                <article
                  key={link.id}
                  className="p-6 md:p-7 flex flex-col md:flex-row items-center md:items-start justify-between gap-6 text-center md:text-left"
                >
                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 max-w-3xl">
                    {locked ? (
                      <div className="w-36 h-24 sm:w-40 sm:h-24 shrink-0 border border-[#D8D1C6] bg-[#EFE9DF] flex flex-col items-center justify-center gap-1 text-[#8B7460]">
                        <Lock className="w-4 h-4" strokeWidth={1.6} />
                        <span className="text-[10px] uppercase tracking-[0.12em]">Protected</span>
                      </div>
                    ) : (
                      link.previewUrl && (
                        <div className="w-36 h-24 sm:w-40 sm:h-24 shrink-0 overflow-hidden border border-[#D8D1C6] bg-[#E9E1D5]">
                          <ArchiveImage
                            src={link.previewUrl}
                            alt={link.title}
                            fallbackTitle={link.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )
                    )}
                    <div className="space-y-2 min-w-0">
                      <div className="text-[11px] uppercase tracking-[0.08em] text-[#6E5B4A] tabular-nums">
                        {link.platform || 'Web'} · {link.sharedDate || 'Date unknown'}
                        {link.datePrecision === 'approximate' ? ' (approx.)' : ''} ·{' '}
                        {AVAILABILITY_LABELS[link.availability]}
                      </div>
                      <h2 className="font-serif text-2xl text-[#232323]">{link.title}</h2>
                      {locked ? (
                        <p className="text-xs text-[#6B655B] leading-relaxed">
                          {lockGate?.noticeBody ||
                            'This link and its details are reserved for close friends and relatives.'}
                        </p>
                      ) : (
                        <>
                          {link.description && (
                            <p className="text-sm text-[#4A4640] leading-relaxed">{link.description}</p>
                          )}
                          <div className="text-xs text-[#6E675E] space-x-3 pt-1">
                            {link.sharedBy && <span>Shared by {link.sharedBy}</span>}
                            {link.conversationRef && <span>· From: {link.conversationRef}</span>}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    {locked ? (
                      <button
                        type="button"
                        onClick={() => setUnlockTarget({ id: link.id, title: link.title })}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[#445648] text-[#FAF7F2] text-xs hover:bg-[#37463A] whitespace-nowrap cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" /> Answer question to unlock
                      </button>
                    ) : safeHref ? (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#B8B3AA] text-xs hover:border-[#232323] whitespace-nowrap"
                      >
                        Visit link <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-xs text-[#8B7460]">Reference recorded</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <CloseFriendsUnlockModal
        target={
          unlockTarget
            ? { collection: 'sharedLinks', recordId: unlockTarget.id, title: unlockTarget.title }
            : null
        }
        onClose={() => setUnlockTarget(null)}
      />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Music & Entertainment
// -----------------------------------------------------------------------------
const FAVORITE_KINDS: { id: FavoriteKind | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'song', label: 'Songs' },
  { id: 'playlist', label: 'Playlists' },
  { id: 'artist', label: 'Artists' },
  { id: 'movie', label: 'Movies' },
  { id: 'show', label: 'Shows' },
  { id: 'game', label: 'Games' },
  { id: 'sport', label: 'Sports' },
  { id: 'other', label: 'Other' },
];

const FAV_ROTATE_MS = 2000;

const FAV_DESKTOP_SLOTS = [
  { x: '0%', y: '0%', scale: 1, rotate: 0, opacity: 1, zIndex: 40 },
  { x: '72%', y: '5%', scale: 0.82, rotate: 2, opacity: 0.94, zIndex: 30 },
  { x: '104%', y: '11%', scale: 0.7, rotate: -2.4, opacity: 0.82, zIndex: 20 },
  { x: '126%', y: '16%', scale: 0.6, rotate: 3.2, opacity: 0.62, zIndex: 10 },
];

const FAV_MOBILE_SLOTS = [
  { x: '-2%', y: '0%', scale: 1, rotate: 0, opacity: 1, zIndex: 30 },
  { x: '3%', y: '5%', scale: 0.94, rotate: 1.6, opacity: 0.88, zIndex: 20 },
  { x: '7%', y: '10%', scale: 0.88, rotate: -1.6, opacity: 0.66, zIndex: 10 },
];

function getFavEnterPose(desktop: boolean, step: 1 | -1) {
  if (desktop) {
    return step === 1
      ? { x: '138%', y: '21%', scale: 0.5, rotate: 4.5, opacity: 0, zIndex: 5 }
      : { x: '-18%', y: '4%', scale: 0.92, rotate: -3.2, opacity: 0, zIndex: 50 };
  }
  return step === 1
    ? { x: '20%', y: '15%', scale: 0.8, rotate: -3, opacity: 0, zIndex: 5 }
    : { x: '-16%', y: '2%', scale: 0.94, rotate: -2.5, opacity: 0, zIndex: 40 };
}

function getFavExitPose(desktop: boolean, step: 1 | -1) {
  if (desktop) {
    return step === 1
      ? { x: '-18%', y: '4%', scale: 0.92, rotate: -3.2, opacity: 0, zIndex: 50 }
      : { x: '138%', y: '21%', scale: 0.5, rotate: 4.5, opacity: 0, zIndex: 5 };
  }
  return step === 1
    ? { x: '-16%', y: '2%', scale: 0.94, rotate: -2.5, opacity: 0, zIndex: 40 }
    : { x: '20%', y: '15%', scale: 0.8, rotate: -3, opacity: 0, zIndex: 5 };
}

export function FavoritesSection({
  items,
  onNavigate,
}: {
  items: FavoriteItem[];
  onNavigate: (section: SectionId) => void;
}) {
  const [kind, setKind] = useState<FavoriteKind | 'all'>('all');
  const [headIndex, setHeadIndex] = useState(0);
  const [queueOrder, setQueueOrder] = useState<'fifo' | 'lifo'>('fifo');
  const [lastStep, setLastStep] = useState<1 | -1>(1);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [unlockTarget, setUnlockTarget] = useState<{ id: string; title: string } | null>(null);
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();
  const getFavoriteLockGate = useCallback(
    (id: string) => {
      const p = getPayloadForItem('favorites', id);
      if (!p || p.appearance !== 'close_preview_only') return null;
      const g = getGateById(p.gateId);
      if (!g || isGateUnlocked(g.id)) return null;
      return g;
    },
    [getPayloadForItem, getGateById, isGateUnlocked],
  );

  const filtered = useMemo(
    () => (kind === 'all' ? items : items.filter((i) => i.kind === kind)),
    [items, kind],
  );

  const deckLength = filtered.length;
  const safeHead = deckLength > 0 ? headIndex % deckLength : 0;

  useEffect(() => {
    setHeadIndex(0);
    setLastStep(queueOrder === 'fifo' ? 1 : -1);
  }, [kind, queueOrder]);

  useEffect(() => {
    if (deckLength > 0 && headIndex >= deckLength) {
      setHeadIndex(0);
    }
  }, [headIndex, deckLength]);

  const stepChain = useCallback(
    (delta: 1 | -1) => {
      if (deckLength <= 1) return;
      setLastStep(delta);
      setHeadIndex((prev) => (prev + delta + deckLength) % deckLength);
    },
    [deckLength],
  );

  const jumpToItem = useCallback(
    (targetIdx: number) => {
      if (targetIdx === safeHead || deckLength <= 1) return;
      const forwardDist = (targetIdx - safeHead + deckLength) % deckLength;
      const backwardDist = (safeHead - targetIdx + deckLength) % deckLength;
      setLastStep(forwardDist <= backwardDist ? 1 : -1);
      setHeadIndex(targetIdx);
    },
    [safeHead, deckLength],
  );

  const isAutoPlaying = !paused && !hovered && deckLength > 1;

  // Automatic sequential FIFO / LIFO chain rotation every 2 seconds across all items
  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = window.setInterval(() => {
      const delta: 1 | -1 = queueOrder === 'fifo' ? 1 : -1;
      setLastStep(delta);
      setHeadIndex((prev) => (prev + delta + deckLength) % deckLength);
    }, FAV_ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying, deckLength, queueOrder]);

  const visibleCount = Math.min(4, deckLength);
  const chainItems = useMemo(() => {
    const out: { item: FavoriteItem; slot: number; deckPos: number }[] = [];
    for (let slot = 0; slot < visibleCount; slot += 1) {
      const deckPos = (safeHead + slot) % deckLength;
      out.push({ item: filtered[deckPos], slot, deckPos });
    }
    return out;
  }, [filtered, safeHead, deckLength, visibleCount]);

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Music & Entertainment
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              Music, Films & Pastimes
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Songs replayed, films recommended, shows followed, and games enjoyed — linked out to official sources.
            </p>
          </div>
          <p className="text-[11px] sm:text-xs text-[#5E584F] tabular-nums">{items.length} catalogued entries</p>
        </div>

        <div className="flex flex-col lg:flex-row items-center justify-between gap-4 pt-8">
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
            {FAVORITE_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKind(k.id)}
                className={`px-4 py-2 text-xs whitespace-nowrap cursor-pointer transition-colors ${
                  kind === k.id
                    ? 'bg-[#232323] text-[#F5F1E9]'
                    : 'border border-[#D8D1C6] text-[#5E584F] hover:border-[#232323]'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          {deckLength > 1 && (
            <div className="flex flex-wrap items-center justify-center lg:justify-end gap-3 text-[11px] text-[#6E675E] shrink-0">
              <span className="tabular-nums whitespace-nowrap">
                {String(safeHead + 1).padStart(2, '0')} / {String(deckLength).padStart(2, '0')}
                {paused ? ' · Paused' : hovered ? ' · Holding' : ' · 2s auto'}
              </span>
              <div
                className="inline-flex border border-[#D8D1C6] bg-[#FAF7F2]"
                role="group"
                aria-label="Music and entertainment chain order"
              >
                <button
                  type="button"
                  onClick={() => setQueueOrder('fifo')}
                  className={`px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    queueOrder === 'fifo'
                      ? 'bg-[#232323] text-[#F5F1E9]'
                      : 'text-[#6E675E] hover:text-[#232323]'
                  }`}
                >
                  FIFO
                </button>
                <button
                  type="button"
                  onClick={() => setQueueOrder('lifo')}
                  className={`px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    queueOrder === 'lifo'
                      ? 'bg-[#232323] text-[#F5F1E9]'
                      : 'text-[#6E675E] hover:text-[#232323]'
                  }`}
                >
                  LIFO
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => stepChain(-1)}
                  aria-label="Pull previous entry to front"
                  className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#232323] hover:border-[#445648] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? 'Resume 2-second rotation' : 'Pause rotation'}
                  className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#232323] hover:border-[#445648] transition-colors cursor-pointer"
                >
                  {paused ? (
                    <Play className="w-3.5 h-3.5" strokeWidth={1.6} />
                  ) : (
                    <Pause className="w-3.5 h-3.5" strokeWidth={1.6} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => stepChain(1)}
                  aria-label="Advance next entry to front"
                  className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#232323] hover:border-[#445648] transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12">
        {filtered.length === 0 ? (
          <ArchiveEmptyState
            title="No favorites added yet"
            body="Catalogue confirmed songs, playlists, movies, shows, games, or sports with why they mattered and links to official pages."
            actionLabel="Manage Music & Entertainment"
            onAction={() => onNavigate('admin')}
          />
        ) : (
          <div
            className="relative overflow-x-clip"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setHovered(true)}
            onBlur={() => setHovered(false)}
          >
            {/* Desktop / Tablet Physical Sequential Chain */}
            <div className="hidden md:block relative pt-4 pb-10">
              <div
                aria-hidden="true"
                className="absolute top-0 left-8 right-12 bottom-6 bg-[#EDE6DA]/70 border border-[#D8D1C6]/75"
              />
              <div className="relative w-full min-h-[480px] lg:min-h-[530px] xl:min-h-[555px]">
                <AnimatePresence initial={false} custom={lastStep}>
                  {chainItems.map(({ item, slot, deckPos }) => {
                    const target = FAV_DESKTOP_SLOTS[slot] || FAV_DESKTOP_SLOTS[3];
                    const isFront = slot === 0;
                    const lockGate = getFavoriteLockGate(item.id);
                    const locked = Boolean(lockGate);
                    const safeUrl = locked ? '' : sanitizeExternalUrl(item.sourceUrl);
                    const hasExternal = Boolean(safeUrl);
                    return (
                      <motion.div
                        key={item.id}
                        custom={lastStep}
                        initial={getFavEnterPose(true, lastStep)}
                        animate={target}
                        exit={getFavExitPose(true, lastStep)}
                        transition={{
                          type: 'spring',
                          stiffness: 210,
                          damping: 26,
                          mass: 0.85,
                        }}
                        style={{
                          transformOrigin: 'top left',
                          zIndex: target.zIndex,
                        }}
                        role={isFront ? undefined : 'button'}
                        tabIndex={isFront ? undefined : 0}
                        aria-label={isFront ? undefined : `Move ${item.title} to front`}
                        onClick={() => {
                          if (!isFront) jumpToItem(deckPos);
                        }}
                        onKeyDown={(e) => {
                          if (!isFront && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            jumpToItem(deckPos);
                          }
                        }}
                        className={`group absolute top-4 left-2 lg:left-4 w-[56%] lg:w-[50%] bg-[#FAF7F2] border border-[#D8D1C6] p-4 lg:p-5 flex flex-col justify-between overflow-hidden ${
                          isFront
                            ? 'shadow-[0_28px_56px_-30px_rgba(35,35,35,0.42)]'
                            : 'shadow-[0_18px_36px_-22px_rgba(35,35,35,0.32)] cursor-pointer hover:border-[#617565]'
                        }`}
                      >
                        {locked ? (
                          <div className="relative aspect-[16/9] max-h-[265px] w-full overflow-hidden border border-[#E4DDD1] bg-[#EFE9DF] flex flex-col items-center justify-center gap-2 text-[#8B7460]">
                            <Lock className="w-6 h-6" strokeWidth={1.6} />
                            <span className="text-[11px] uppercase tracking-[0.14em] font-medium">
                              {lockGate?.noticeTitle || 'Close Friends Only'}
                            </span>
                          </div>
                        ) : item.relatedMediaUrl ? (
                          <div className="relative aspect-[16/9] max-h-[265px] w-full overflow-hidden border border-[#E4DDD1] bg-[#E9E1D5]">
                            <ArchiveImage
                              src={item.relatedMediaUrl}
                              alt={item.title}
                              fallbackTitle={item.title}
                              loading={isFront ? 'eager' : 'lazy'}
                              className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                            />
                          </div>
                        ) : (
                          <div className="relative aspect-[16/9] max-h-[265px] w-full overflow-hidden border border-[#E4DDD1] bg-[#EFE9DE] p-5 lg:p-6 flex flex-col justify-between">
                            <div className="flex items-start justify-between gap-4">
                              <span className="text-[11px] uppercase tracking-[0.14em] text-[#6E5B4A]">
                                {item.kind}
                              </span>
                              <span className="font-serif text-5xl lg:text-6xl leading-none text-[#232323]/14 tabular-nums select-none">
                                {String(deckPos + 1).padStart(2, '0')}
                              </span>
                            </div>
                            <p className="font-serif italic text-base lg:text-lg text-[#3E3A35] truncate border-t border-[#D8D1C6] pt-3">
                              {item.creator || item.title}
                            </p>
                          </div>
                        )}

                        <div className="pt-4 space-y-2 flex-1">
                          <div className="flex items-baseline justify-between gap-3 text-[11px] uppercase tracking-[0.1em] text-[#6E5B4A] tabular-nums">
                            <span className="truncate">
                              {String(deckPos + 1).padStart(2, '0')} · {item.kind}
                              {item.creator ? ` · ${item.creator}` : ''}
                            </span>
                            <span className="normal-case tracking-normal shrink-0 text-[#8B7460]">
                              {isFront ? 'Featured' : `Queue #${slot}`}
                            </span>
                          </div>
                          <h2 className="font-serif text-2xl lg:text-[28px] leading-tight text-[#232323]">
                            {item.title}
                          </h2>
                          {locked ? (
                            <p className="text-xs lg:text-[13.5px] text-[#6B655B] leading-relaxed line-clamp-3">
                              {lockGate?.noticeBody ||
                                'Reserved for close friends and relatives. Answer the verification question to view details and source link.'}
                            </p>
                          ) : (
                            <>
                              {item.associatedMemory && (
                                <p className="text-xs lg:text-[13.5px] text-[#4A4640] leading-relaxed line-clamp-2">
                                  {item.associatedMemory}
                                </p>
                              )}
                              {item.reasonAdded && (
                                <p className="text-xs font-serif italic text-[#685545] line-clamp-1">
                                  {item.reasonAdded}
                                </p>
                              )}
                            </>
                          )}
                        </div>

                        <div className="pt-3 mt-4 border-t border-[#E4DDD1] flex items-center justify-between gap-3 text-xs">
                          {locked ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setUnlockTarget({ id: item.id, title: item.title });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#445648] text-[#FAF7F2] text-xs hover:bg-[#37463A] cursor-pointer"
                            >
                              <Unlock className="w-3 h-3" /> Answer question to unlock
                            </button>
                          ) : hasExternal ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              referrerPolicy="no-referrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 text-[#232323] underline underline-offset-4 hover:text-[#445648]"
                            >
                              Open external source <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-[#6E675E]">
                              {isFront ? 'Catalogued entry' : 'Click card to bring forward'}
                            </span>
                          )}
                          <span className="text-[11px] text-[#8B7460] tabular-nums shrink-0">
                            {String(deckPos + 1).padStart(2, '0')} / {String(deckLength).padStart(2, '0')}
                          </span>
                        </div>

                        {isFront && isAutoPlaying && (
                          <motion.div
                            key={`progress-${item.id}-${safeHead}-${queueOrder}-${kind}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: FAV_ROTATE_MS / 1000, ease: 'linear' }}
                            className="absolute inset-x-0 bottom-0 h-[2px] bg-[#445648] origin-left"
                          />
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>

            {/* Mobile Compact Physical Chain */}
            <div className="md:hidden relative pb-10 px-2">
              <div className="relative w-full min-h-[420px]">
                <AnimatePresence initial={false} custom={lastStep}>
                  {chainItems.slice(0, 3).map(({ item, slot, deckPos }) => {
                    const target = FAV_MOBILE_SLOTS[slot] || FAV_MOBILE_SLOTS[2];
                    const isFront = slot === 0;
                    const lockGate = getFavoriteLockGate(item.id);
                    const locked = Boolean(lockGate);
                    const safeUrl = locked ? '' : sanitizeExternalUrl(item.sourceUrl);
                    const hasExternal = Boolean(safeUrl);
                    return (
                      <motion.div
                        key={item.id}
                        custom={lastStep}
                        initial={getFavEnterPose(false, lastStep)}
                        animate={target}
                        exit={getFavExitPose(false, lastStep)}
                        transition={{
                          type: 'spring',
                          stiffness: 220,
                          damping: 26,
                          mass: 0.85,
                        }}
                        style={{ transformOrigin: 'top left', zIndex: target.zIndex }}
                        role={isFront ? undefined : 'button'}
                        tabIndex={isFront ? undefined : 0}
                        onClick={() => {
                          if (!isFront) stepChain(1);
                        }}
                        onKeyDown={(e) => {
                          if (!isFront && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            stepChain(1);
                          }
                        }}
                        className={`absolute left-[6%] top-0 w-[88%] bg-[#FAF7F2] border border-[#D8D1C6] p-3.5 shadow-[0_18px_36px_-22px_rgba(35,35,35,0.34)] overflow-hidden text-center ${
                          isFront ? '' : 'cursor-pointer'
                        }`}
                      >
                        {locked ? (
                          <div className="relative aspect-[16/9] w-full overflow-hidden border border-[#E4DDD1] bg-[#EFE9DF] flex flex-col items-center justify-center gap-1.5 text-[#8B7460]">
                            <Lock className="w-5 h-5" strokeWidth={1.6} />
                            <span className="text-[10.5px] uppercase tracking-[0.12em]">
                              {lockGate?.noticeTitle || 'Close Friends Only'}
                            </span>
                          </div>
                        ) : item.relatedMediaUrl ? (
                          <div className="relative aspect-[16/9] w-full overflow-hidden border border-[#E4DDD1] bg-[#E9E1D5]">
                            <ArchiveImage
                              src={item.relatedMediaUrl}
                              alt={item.title}
                              fallbackTitle={item.title}
                              loading={isFront ? 'eager' : 'lazy'}
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                        ) : (
                          <div className="relative aspect-[16/9] w-full overflow-hidden border border-[#E4DDD1] bg-[#EFE9DE] p-4 flex flex-col justify-between text-center">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[10.5px] uppercase tracking-[0.12em] text-[#6E5B4A]">
                                {item.kind}
                              </span>
                              <span className="font-serif text-4xl leading-none text-[#232323]/14 tabular-nums">
                                {String(deckPos + 1).padStart(2, '0')}
                              </span>
                            </div>
                            <p className="font-serif italic text-sm text-[#3E3A35] truncate border-t border-[#D8D1C6] pt-2 text-center">
                              {item.creator || item.title}
                            </p>
                          </div>
                        )}
                        <div className="pt-3 space-y-1.5 text-center">
                          <div className="flex items-baseline justify-center gap-2 text-[10.5px] uppercase tracking-[0.08em] text-[#6E5B4A] tabular-nums">
                            <span className="truncate">
                              {String(deckPos + 1).padStart(2, '0')} · {item.kind}
                              {item.creator ? ` · ${item.creator}` : ''}
                            </span>
                            <span className="normal-case shrink-0">{isFront ? 'Now' : `#${slot}`}</span>
                          </div>
                          <h2 className="font-serif text-xl text-[#232323] leading-snug">
                            {item.title}
                          </h2>
                          {locked ? (
                            <p className="text-xs text-[#6B655B] leading-relaxed line-clamp-3">
                              {lockGate?.noticeBody ||
                                'Reserved for close friends and relatives. Tap Unlock to answer the question.'}
                            </p>
                          ) : (
                            <>
                              {item.associatedMemory && (
                                <p className="text-xs text-[#4A4640] leading-relaxed line-clamp-2">
                                  {item.associatedMemory}
                                </p>
                              )}
                              {item.reasonAdded && (
                                <p className="text-[11px] font-serif italic text-[#685545] line-clamp-1">
                                  {item.reasonAdded}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                        <div className="pt-3 mt-3 border-t border-[#E4DDD1] flex flex-wrap items-center justify-center gap-3 text-xs">
                          {locked ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setUnlockTarget({ id: item.id, title: item.title });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#445648] text-[#FAF7F2] text-xs hover:bg-[#37463A] cursor-pointer"
                            >
                              <Unlock className="w-3 h-3" /> Unlock
                            </button>
                          ) : hasExternal ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              referrerPolicy="no-referrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[#232323] underline underline-offset-4"
                            >
                              External source <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-[#6E675E]">
                              {isFront ? 'Catalogued entry' : 'Tap to view'}
                            </span>
                          )}
                          <span className="text-[10.5px] text-[#8B7460] tabular-nums">
                            {String(deckPos + 1).padStart(2, '0')} / {String(deckLength).padStart(2, '0')}
                          </span>
                        </div>
                        {isFront && isAutoPlaying && (
                          <motion.div
                            key={`m-progress-${item.id}-${safeHead}-${queueOrder}-${kind}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: FAV_ROTATE_MS / 1000, ease: 'linear' }}
                            className="absolute inset-x-0 bottom-0 h-[2px] bg-[#445648] origin-left"
                          />
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>

            {/* Direct Numbered Jump Index — one click to pull any entry straight to front */}
            {deckLength > 1 && (
              <div className="mt-4 pt-5 border-t border-[#D8D1C6] flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2.5">
                {filtered.map((entry, idx) => {
                  const isActive = idx === safeHead;
                  return (
                    <button
                      key={`fav-jump-${entry.id}`}
                      type="button"
                      onClick={() => jumpToItem(idx)}
                      className={`relative pb-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap tabular-nums max-w-[200px] truncate ${
                        isActive
                          ? 'text-[#232323] font-medium'
                          : 'text-[#6E675E] hover:text-[#232323]'
                      }`}
                    >
                      <span className="text-[#8B7460] mr-1">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{entry.title}</span>
                      {isActive && (
                        <motion.span
                          layoutId="favorite-index-rail"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#445648]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      <CloseFriendsUnlockModal
        target={
          unlockTarget
            ? { collection: 'favorites', recordId: unlockTarget.id, title: unlockTarget.title }
            : null
        }
        onClose={() => setUnlockTarget(null)}
      />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Places & Experiences (Interactive SVG coordinate map canvas)
// -----------------------------------------------------------------------------
export function PlacesSection({
  places,
  onNavigate,
  onSearchPerson,
}: {
  places: PlaceMemory[];
  onNavigate: (section: SectionId) => void;
  onSearchPerson: (name: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = places.find((p) => p.id === selectedId) || places[0] || null;

  // Compute equirectangular coordinates (centered cleanly with padding)
  const project = (lat: number, lng: number) => {
    const x = ((lng + 180) / 360) * 1000;
    const y = ((90 - lat) / 180) * 480;
    return { x, y };
  };

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Places & Experiences
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              Places on the Map
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Neighborhood spots, trips, schools, and gathering places. Private home addresses are left off the map.
            </p>
          </div>
          <p className="text-[11px] sm:text-xs text-[#5E584F] tabular-nums">{places.length} mapped places</p>
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12 space-y-6 sm:space-y-10">
        {places.length === 0 ? (
          <ArchiveEmptyState
            title="No places mapped yet"
            body="Pin cities, schools, trails, cafés, or trips with approximate coordinates, visit dates, and notes while keeping private residences unlisted."
            actionLabel="Manage Places & Experiences"
            onAction={() => onNavigate('admin')}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 border border-[#D8D1C6] bg-[#EAE3D6] p-4 md:p-6">
              <svg
                viewBox="0 0 1000 480"
                className="w-full h-auto block bg-[#EFE9DD] border border-[#D8D1C6]"
                role="img"
                aria-label="Coordinate map of preserved places"
              >
                {/* Graticule lines */}
                {[120, 240, 360].map((y) => (
                  <line key={`lat-${y}`} x1="0" y1={y} x2="1000" y2={y} stroke="#DDD5C6" strokeWidth="1" />
                ))}
                {[200, 400, 500, 600, 800].map((x) => (
                  <line key={`lng-${x}`} x1={x} y1="0" x2={x} y2="480" stroke="#DDD5C6" strokeWidth="1" />
                ))}
                <text x="16" y="26" fill="#8B7460" fontSize="11" letterSpacing="1.4">
                  WORLD COORDINATE PROJECTION
                </text>
                {places.map((p) => {
                  const { x, y } = project(p.lat, p.lng);
                  const active = selected?.id === p.id;
                  return (
                    <g
                      key={p.id}
                      onClick={() => setSelectedId(p.id)}
                      className="cursor-pointer"
                    >
                      {active && (
                        <circle cx={x} cy={y} r="15" fill="#617565" fillOpacity="0.2" />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r={active ? 7 : 5}
                        fill={active ? '#445648' : '#8B7460'}
                        stroke="#FAF7F2"
                        strokeWidth="2"
                      />
                      <text
                        x={Math.min(860, x + 10)}
                        y={Math.max(18, y + 4)}
                        fill="#232323"
                        fontSize="12"
                        fontFamily="Georgia, serif"
                      >
                        {p.name}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-4">
                {places.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`p-3 text-center sm:text-left border transition-colors cursor-pointer ${
                      selected?.id === p.id
                        ? 'border-[#445648] bg-[#FAF7F2]'
                        : 'border-[#D8D1C6] bg-[#F5F1E9] hover:border-[#8B7460]'
                    }`}
                  >
                    <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-[#445648]">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate font-serif text-base text-[#232323]">{p.name}</span>
                    </div>
                    <div className="text-[11px] text-[#6E675E] mt-1 tabular-nums">
                      {p.visitDate || 'Date unknown'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {selected && (
              <aside className="lg:col-span-4 border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-4 text-center lg:text-left">
                <ItemAccessGateShell
                  collection="places"
                  recordId={selected.id}
                  defaultToUnlockTabWhenLocked
                >
                  <div className="space-y-4">
                    {selected.photoUrl && (
                      <div className="aspect-[4/3] overflow-hidden bg-[#E9E1D5] border border-[#E4DDD1]">
                        <ArchiveImage
                          src={selected.photoUrl}
                          alt={selected.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="space-y-1">
                      <div className="text-[11px] uppercase tracking-[0.1em] text-[#6E5B4A] tabular-nums">
                        {selected.visitDate || 'Date unknown'} · {selected.lat.toFixed(2)}, {selected.lng.toFixed(2)}
                      </div>
                      <h2 className="font-serif text-[12px] sm:text-3xl">{selected.name}</h2>
                    </div>
                    {selected.description && (
                      <p className="text-sm text-[#4A4640] leading-relaxed">{selected.description}</p>
                    )}
                    {selected.memoryNotes && (
                      <p className="text-xs font-serif italic text-[#685545] pt-2 border-t border-[#E4DDD1]">
                        {selected.memoryNotes}
                      </p>
                    )}
                    {selected.relatedPeople.length > 0 && (
                      <div className="text-xs text-[#5E584F] flex flex-wrap justify-center lg:justify-start gap-2 pt-2 border-t border-[#E4DDD1]">
                        <span>People:</span>
                        {selected.relatedPeople.map((person) => (
                          <button
                            key={person}
                            type="button"
                            onClick={() => onSearchPerson(person)}
                            className="underline underline-offset-4 hover:text-[#232323] cursor-pointer"
                          >
                            {person}
                          </button>
                        ))}
                      </div>
                    )}
                    {sanitizeExternalUrl(selected.mapsUrl) && (
                      <a
                        href={sanitizeExternalUrl(selected.mapsUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[#232323] underline underline-offset-4 pt-1"
                      >
                        Open in external map <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </ItemAccessGateShell>
              </aside>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Personal Documents & Collections
// -----------------------------------------------------------------------------
const DOC_TYPES: { id: DocumentCollectionType | 'all'; label: string }[] = [
  { id: 'all', label: 'All collections' },
  { id: 'education', label: 'Education' },
  { id: 'writing', label: 'Writing & Notes' },
  { id: 'achievement', label: 'Achievements' },
  { id: 'travel', label: 'Travel & Tickets' },
  { id: 'object', label: 'Keepsakes & Objects' },
];

export function DocumentsSection({
  documents,
  onNavigate,
}: {
  documents: PersonalDocument[];
  onNavigate: (section: SectionId) => void;
}) {
  const [filter, setFilter] = useState<DocumentCollectionType | 'all'>('all');
  const [previewDoc, setPreviewDoc] = useState<{ id: string; title: string; attachment: DocumentDriveAttachment } | null>(null);
  const [unlockDocTarget, setUnlockDocTarget] = useState<{ id: string; title: string } | null>(null);
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();
  const isDocLocked = useCallback(
    (docId: string) => {
      const p = getPayloadForItem('documents', docId);
      if (!p || p.appearance !== 'close_preview_only') return false;
      const g = getGateById(p.gateId);
      if (!g) return false;
      return !isGateUnlocked(g.id);
    },
    [getPayloadForItem, getGateById, isGateUnlocked],
  );

  const filtered = useMemo(
    () => (filter === 'all' ? documents : documents.filter((d) => d.collectionType === filter)),
    [documents, filter],
  );

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Personal Documents & Keepsakes
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              Notes, Papers & Keepsakes
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              School papers, handwritten pages, awards, tickets, and personal items preserved with context.
            </p>
          </div>
          <p className="text-[11px] sm:text-xs text-[#5E584F] tabular-nums">{documents.length} items</p>
        </div>

        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-8">
          {DOC_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-4 py-2 text-xs whitespace-nowrap cursor-pointer ${
                filter === t.id
                  ? 'bg-[#232323] text-[#F5F1E9]'
                  : 'border border-[#D8D1C6] text-[#5E584F] hover:border-[#232323]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12">
        {filtered.length === 0 ? (
          <ArchiveEmptyState
            title="No documents or keepsakes added yet"
            body="Record school certificates, writings, letters, tickets, or photos of personal keepsakes after checking that sensitive identification details stay private."
            actionLabel="Manage Documents & Collections"
            onAction={() => onNavigate('admin')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filtered.map((doc) => {
              const { note, attachment } = parseDocumentDriveAttachment(doc.relatedNote);
              const badge = attachment ? getDocumentTypeBadge(attachment.mimeType, attachment.name) : '';
              const locked = isDocLocked(doc.id);
              return (
                <article key={doc.id} className="border border-[#D8D1C6] bg-[#FAF7F2] flex flex-col text-center sm:text-left">
                  {locked ? (
                    <div className="aspect-[4/3] bg-[#EFE9DF] border-b border-[#E4DDD1] flex flex-col items-center justify-center gap-2 px-4 text-center">
                      <Lock className="w-6 h-6 text-[#8B7460]" strokeWidth={1.6} />
                      <p className="text-[11px] uppercase tracking-[0.14em] text-[#8B7460] font-medium">
                        Close Friends Only
                      </p>
                    </div>
                  ) : (
                    doc.mediaUrl && (
                      <div className="aspect-[4/3] overflow-hidden bg-[#E9E1D5] border-b border-[#E4DDD1]">
                        <ArchiveImage src={doc.mediaUrl} alt={doc.title} className="w-full h-full object-cover" />
                      </div>
                    )
                  )}
                  <div className="p-6 space-y-2.5 flex-1 flex flex-col">
                    <div className="text-[11px] uppercase tracking-[0.1em] text-[#6E5B4A] tabular-nums">
                      {doc.collectionType} · {doc.originalDate || 'Date unknown'}
                      {doc.datePrecision === 'approximate' ? ' (approx.)' : ''}
                    </div>
                    <h2 className="font-serif text-2xl">{doc.title}</h2>
                    {locked ? (
                      <p className="text-xs text-[#6B655B] leading-relaxed">
                        Reserved for close friends and relatives. Open to answer the verification question.
                      </p>
                    ) : (
                      <>
                        {doc.description && (
                          <p className="text-sm text-[#4A4640] leading-relaxed">{doc.description}</p>
                        )}
                        {note && (
                          <p className="text-xs font-serif italic text-[#685545] pt-2 border-t border-[#E4DDD1]">
                            {note}
                          </p>
                        )}
                      </>
                    )}
                    {!attachment && locked && (
                      <div className="mt-auto pt-3 border-t border-[#E4DDD1] flex justify-center sm:justify-end">
                        <button
                          type="button"
                          onClick={() => setUnlockDocTarget({ id: doc.id, title: doc.title })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#445648] text-[#FAF7F2] text-xs hover:bg-[#37463A] cursor-pointer"
                        >
                          <Unlock className="w-3 h-3" /> Answer question to unlock
                        </button>
                      </div>
                    )}
                    {attachment && (
                      <div className="mt-auto pt-3 border-t border-[#E4DDD1] flex flex-wrap items-center justify-center sm:justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#26535C] min-w-0">
                          {locked ? <Lock className="w-3.5 h-3.5 shrink-0 text-[#8B7460]" /> : <FileText className="w-3.5 h-3.5 shrink-0" />}
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold border border-[#3E7F8A]/35 bg-[#EEF4F3]">
                            {badge}
                          </span>
                          <span className="truncate max-w-[140px]" title={locked ? 'Protected document' : attachment.name}>
                            {locked ? 'Protected file' : attachment.name}
                          </span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc({ id: doc.id, title: doc.title, attachment })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#CFC7B9] bg-[#F5F1E9] text-[11px] text-[#232323] hover:border-[#232323] cursor-pointer"
                          >
                            {locked ? <Lock className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            {locked ? 'Unlock' : 'Preview'}
                          </button>
                          {!locked && sanitizeExternalUrl(attachment.url) && (
                            <a
                              href={sanitizeExternalUrl(attachment.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              referrerPolicy="no-referrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#3E7F8A]/45 bg-[#EEF4F3] text-[11px] text-[#26535C] hover:bg-[#DDEDEC]"
                            >
                              <ExternalLink className="w-3 h-3" /> Open
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview of ${previewDoc.title}`}
          className="fixed inset-0 z-50 bg-[#1B1A17]/75 flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="w-full max-w-4xl bg-[#FAF7F2] border border-[#D8D1C6] flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#D8D1C6]">
              <div className="min-w-0">
                <p className="font-serif text-lg text-[#232323] truncate">{previewDoc.title}</p>
                <p className="text-[11px] text-[#5E584F] truncate">
                  {isDocLocked(previewDoc.id) ? 'Protected document' : previewDoc.attachment.name}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!isDocLocked(previewDoc.id) && sanitizeExternalUrl(previewDoc.attachment.url) && (
                  <a
                    href={sanitizeExternalUrl(previewDoc.attachment.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#CFC7B9] bg-[#F5F1E9] text-xs text-[#232323] hover:border-[#232323]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open in Drive
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label="Close document preview"
                  className="p-1.5 border border-[#CFC7B9] bg-[#F5F1E9] text-[#232323] hover:border-[#232323] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto bg-white min-h-[420px]">
              <ItemAccessGateShell
                collection="documents"
                recordId={previewDoc.id}
                className="p-3 sm:p-5"
                defaultToUnlockTabWhenLocked
              >
                <iframe
                  title={`Preview of ${previewDoc.title}`}
                  src={getDocumentDrivePreviewUrl(previewDoc.attachment)}
                  className="w-full h-[70vh] border-0"
                  allow="autoplay"
                />
              </ItemAccessGateShell>
            </div>
          </div>
        </div>
      )}

      <CloseFriendsUnlockModal
        target={
          unlockDocTarget
            ? { collection: 'documents', recordId: unlockDocTarget.id, title: unlockDocTarget.title }
            : null
        }
        onClose={() => setUnlockDocTarget(null)}
      />
    </div>
  );
}

// -----------------------------------------------------------------------------
// People & Relationships
// -----------------------------------------------------------------------------
const PERSON_CATEGORIES: { id: PersonCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'Everyone' },
  { id: 'family', label: 'Family' },
  { id: 'childhood', label: 'Childhood' },
  { id: 'school', label: 'School' },
  { id: 'college', label: 'College' },
  { id: 'work', label: 'Work' },
  { id: 'neighbour', label: 'Neighbours' },
  { id: 'other', label: 'Other' },
];

export function PeopleSection({
  people,
  onNavigate,
  onSearchPerson,
}: {
  people: PersonProfile[];
  onNavigate: (section: SectionId) => void;
  onSearchPerson: (name: string) => void;
}) {
  const [category, setCategory] = useState<PersonCategory | 'all'>('all');
  const [unlockTarget, setUnlockTarget] = useState<{ id: string; title: string } | null>(null);
  const { getPayloadForItem, getGateById, isGateUnlocked } = useAccessGate();
  const getPersonLockGate = useCallback(
    (id: string) => {
      const p = getPayloadForItem('people', id);
      if (!p || p.appearance !== 'close_preview_only') return null;
      const g = getGateById(p.gateId);
      if (!g || isGateUnlocked(g.id)) return null;
      return g;
    },
    [getPayloadForItem, getGateById, isGateUnlocked],
  );

  const filtered = useMemo(
    () => (category === 'all' ? people : people.filter((p) => p.category === category)),
    [people, category],
  );

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-3 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              People & Relationships
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              People Around Them
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Family, friends, classmates, and coworkers listed with permission and linked to shared entries.
            </p>
          </div>
          <p className="text-[11px] sm:text-xs text-[#5E584F] tabular-nums">{people.length} profiles</p>
        </div>

        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-8">
          {PERSON_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-4 py-2 text-xs whitespace-nowrap cursor-pointer ${
                category === c.id
                  ? 'bg-[#232323] text-[#F5F1E9]'
                  : 'border border-[#D8D1C6] text-[#5E584F] hover:border-[#232323]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12">
        {filtered.length === 0 ? (
          <ArchiveEmptyState
            title="No people listed yet"
            body="Add family members, close friends, classmates, and colleagues who gave permission to appear. Selecting any name searches for their mentions across conversations, photos, and places."
            actionLabel="Manage People & Relationships"
            onAction={() => onNavigate('admin')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filtered.map((person) => {
              const lockGate = getPersonLockGate(person.id);
              const locked = Boolean(lockGate);
              return (
                <article
                  key={person.id}
                  className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 flex flex-col justify-between gap-4 text-center sm:text-left"
                >
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                      {locked ? (
                        <div className="w-16 h-16 bg-[#EFE9DF] border border-[#D8D1C6] shrink-0 flex items-center justify-center text-[#8B7460]">
                          <Lock className="w-5 h-5" strokeWidth={1.6} />
                        </div>
                      ) : (
                        person.photoUrl && (
                          <ArchiveImage
                            src={person.photoUrl}
                            alt={person.displayName}
                            className="w-16 h-16 object-cover border border-[#D8D1C6] shrink-0"
                          />
                        )
                      )}
                      <div>
                        <div className="text-[11px] uppercase tracking-[0.1em] text-[#6E5B4A]">
                          {person.category} · {person.relationship}
                        </div>
                        <h2 className="font-serif text-2xl">{person.displayName}</h2>
                      </div>
                    </div>
                    {locked ? (
                      <p className="text-xs text-[#6B655B] leading-relaxed">
                        {lockGate?.noticeBody ||
                          'Personal details for this person are reserved for close friends and relatives.'}
                      </p>
                    ) : (
                      <>
                        {person.description && (
                          <p className="text-sm text-[#4A4640] leading-relaxed">{person.description}</p>
                        )}
                        {person.sharedMemoriesNote && (
                          <p className="text-xs font-serif italic text-[#685545]">
                            {person.sharedMemoriesNote}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  <div className="pt-3 border-t border-[#E4DDD1] flex flex-wrap items-center justify-center sm:justify-between gap-2 text-xs">
                    <span className="text-[#6E675E]">
                      {locked
                        ? lockGate?.noticeTitle || 'Close Friends Only'
                        : person.consentRecorded
                          ? 'Consent recorded'
                          : 'Curator-listed'}
                    </span>
                    {locked ? (
                      <button
                        type="button"
                        onClick={() => setUnlockTarget({ id: person.id, title: person.displayName })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#445648] text-[#FAF7F2] text-xs hover:bg-[#37463A] cursor-pointer"
                      >
                        <Unlock className="w-3 h-3" /> Unlock
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSearchPerson(person.displayName)}
                        className="inline-flex items-center gap-1.5 text-[#232323] underline underline-offset-4 cursor-pointer"
                      >
                        <Search className="w-3 h-3" /> Find mentions
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <CloseFriendsUnlockModal
        target={
          unlockTarget
            ? { collection: 'people', recordId: unlockTarget.id, title: unlockTarget.title }
            : null
        }
        onClose={() => setUnlockTarget(null)}
      />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Shared Quiet Empty State
// -----------------------------------------------------------------------------
function ArchiveEmptyState({
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 sm:p-10 md:p-14 text-center space-y-3 sm:space-y-4">
      <h2 className="font-serif text-[12px] sm:text-3xl text-[#232323] leading-tight">{title}</h2>
      <p className="text-[9.5px] sm:text-sm text-[#5E584F] max-w-xl mx-auto leading-relaxed">{body}</p>
      <button
        type="button"
        onClick={onAction}
        className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-sm cursor-pointer hover:bg-[#3A3834] transition-colors"
      >
        {actionLabel}
      </button>
    </div>
  );
}
