import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Pause,
  Play,
  Search,
  Shuffle,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { ARCHIVE_IMAGES } from '../lib/assets';
import { isFeatureVisible } from '../lib/contentVisibility';
import { selectFloatingGardenFlowers } from '../lib/dawnBackdrop';
import { getWaterEngineState, subscribeWaterState } from '../lib/livingWaterEngine';
import { DawnWaterBackdrop } from './home/DawnWaterBackdrop';
import { DawnHorizonWater } from './home/DawnHorizonWater';
import type { MemorialArchiveData, SectionId } from '../types/memorial';
import type { PublicContentVisibilityConfig } from '../types/visibility';

interface HomeSectionProps {
  data: MemorialArchiveData;
  onNavigate: (section: SectionId) => void;
  onOpenContribute: () => void;
  visibilityConfig?: PublicContentVisibilityConfig;
  visibleSections?: Set<SectionId>;
  isAdmin?: boolean;
  previewAsVisitor?: boolean;
  showOriginalLayout?: boolean;
}

export function HomeSection({
  data,
  onNavigate,
  onOpenContribute,
  visibilityConfig,
  visibleSections,
  isAdmin = false,
  previewAsVisitor = false,
  showOriginalLayout = false,
}: HomeSectionProps) {
  const {
    config,
    conversations,
    mediaItems,
    audioRecordings,
    socialPosts,
    sharedLinks,
    favorites,
    places,
    documents,
    people,
    memories,
    quiltTiles,
    gardenPlants,
  } = data;

  const [waterState, setWaterState] = useState(() => getWaterEngineState());
  useEffect(() => subscribeWaterState(setWaterState), []);

  const floatingFlowers = useMemo(
    () => selectFloatingGardenFlowers(gardenPlants, 10),
    [gardenPlants],
  );

  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const primaryY = useTransform(scrollYProgress, [0, 1], [0, -18]);

  const heroPhoto = config.portraitUrl || ARCHIVE_IMAGES.heroLight;

  // Full circular deck of real approved public archive photos (portrait + featured/public photos)
  const photoDeck = useMemo(() => {
    const deck: { key: string; url: string; title: string; dateLabel: string; target: SectionId }[] = [];
    const seen = new Set<string>();

    const add = (item: { key: string; url: string; title: string; dateLabel: string; target: SectionId }) => {
      const clean = item.url.trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      deck.push({ ...item, url: clean });
    };

    if (config.portraitUrl?.trim()) {
      add({
        key: 'portrait',
        url: heroPhoto,
        title: config.personFullName || 'Archival Frontispiece',
        dateLabel: config.lifeDatesLabel || 'Memorial portrait',
        target: 'wall',
      });
    }

    const publicPhotos = mediaItems
      .filter((m) => m.mediaType === 'photo' && Boolean(m.mediaUrl?.trim()))
      .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));

    for (const item of publicPhotos) {
      add({
        key: `media:${item.id}`,
        url: item.mediaUrl,
        title: item.title || 'Archived photograph',
        dateLabel: item.originalDate || item.album || 'Photo archive',
        target: 'media',
      });
    }

    // Only include verified portrait or real approved photos; never inject fake placeholder cards when empty.
    return deck;
  }, [mediaItems, heroPhoto, config.portraitUrl, config.personFullName, config.lifeDatesLabel]);

  const [headIndex, setHeadIndex] = useState(0);
  const [queueOrder, setQueueOrder] = useState<'fifo' | 'lifo'>('fifo');
  const [lastStep, setLastStep] = useState<1 | -1>(1);
  const [paused, setPaused] = useState(false);
  const [collageHovered, setCollageHovered] = useState(false);

  const deckLength = photoDeck.length;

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

  // Automatic sequential chain advance: FIFO pops front -> next glides forward; LIFO pushes next onto front
  useEffect(() => {
    if (paused || collageHovered || deckLength <= 1) return;
    const timer = window.setInterval(() => {
      const delta: 1 | -1 = queueOrder === 'fifo' ? 1 : -1;
      setLastStep(delta);
      setHeadIndex((prev) => (prev + delta + deckLength) % deckLength);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [paused, collageHovered, deckLength, queueOrder]);

  const visibleCount = Math.min(3, deckLength);
  const chainItems = useMemo(() => {
    const out: {
      item: (typeof photoDeck)[number];
      slot: number;
      deckPos: number;
    }[] = [];
    for (let slot = 0; slot < visibleCount; slot += 1) {
      const deckPos = (headIndex + slot) % deckLength;
      out.push({ item: photoDeck[deckPos], slot, deckPos });
    }
    return out;
  }, [photoDeck, headIndex, deckLength, visibleCount]);

  const totalPhotosCount = useMemo(
    () => mediaItems.filter((m) => m.mediaType === 'photo').length,
    [mediaItems],
  );

  // Desktop physical coordinates for each chain depth slot (all transform-based for 60fps!)
  const DESKTOP_SLOTS = [
    // Slot 0: Front focal frame (active)
    { x: '0%', y: '0%', scale: 1, rotate: 0, opacity: 1, zIndex: 30 },
    // Slot 1: Next in line (upper-right behind front)
    { x: '58%', y: '5%', scale: 0.62, rotate: 3.5, opacity: 0.96, zIndex: 20 },
    // Slot 2: Approaching from back (lower-right deeper)
    { x: '66%', y: '34%', scale: 0.48, rotate: -4, opacity: 0.86, zIndex: 10 },
  ];

  // Mobile physical coordinates for compact centered chain
  const MOBILE_SLOTS = [
    { x: '-2%', y: '0%', scale: 1, rotate: 0, opacity: 1, zIndex: 30 },
    { x: '3%', y: '6%', scale: 0.92, rotate: 2, opacity: 0.88, zIndex: 20 },
    { x: '7%', y: '11%', scale: 0.84, rotate: -2, opacity: 0.68, zIndex: 10 },
  ];

  const getEnterPose = (desktop: boolean, step: 1 | -1) => {
    if (desktop) {
      return step === 1
        ? { x: '78%', y: '48%', scale: 0.36, rotate: -7, opacity: 0, zIndex: 5 } // FIFO enters at rear
        : { x: '-16%', y: '8%', scale: 0.88, rotate: -4, opacity: 0, zIndex: 40 }; // LIFO drops onto front
    }
    return step === 1
      ? { x: '22%', y: '16%', scale: 0.76, rotate: -4, opacity: 0, zIndex: 5 }
      : { x: '-16%', y: '0%', scale: 0.94, rotate: -3, opacity: 0, zIndex: 40 };
  };

  const getExitPose = (desktop: boolean, step: 1 | -1) => {
    if (desktop) {
      return step === 1
        ? { x: '-18%', y: '10%', scale: 0.86, rotate: -4.5, opacity: 0, zIndex: 40 } // FIFO exits off front
        : { x: '78%', y: '48%', scale: 0.36, rotate: -7, opacity: 0, zIndex: 5 }; // LIFO recedes out back
    }
    return step === 1
      ? { x: '-18%', y: '2%', scale: 0.92, rotate: -3, opacity: 0, zIndex: 40 }
      : { x: '22%', y: '16%', scale: 0.76, rotate: -4, opacity: 0, zIndex: 5 };
  };

  const archiveCategories: {
    id: SectionId;
    index: string;
    shortLabel: string;
    title: string;
    description: string;
    countLabel: string;
    image?: string;
    previews: string[];
  }[] = useMemo(
    () => [
      {
        id: 'conversations' as SectionId,
        index: '01',
        shortLabel: 'Conversations',
        title: 'Conversations & Messages',
        description: 'Actual message threads saved from Messenger, WhatsApp, Viber, Instagram, and SMS.',
        countLabel: `${conversations.length} threads`,
        previews: conversations
          .map((c) => c.title)
          .filter(Boolean)
          .slice(0, 2),
      },
      {
        id: 'media',
        index: '02',
        shortLabel: 'Media',
        title: 'Photographs & Videos',
        description: 'Everyday snapshots, group photos, trips, and short clips arranged by album and date.',
        countLabel: `${mediaItems.length} items`,
        image:
          mediaItems.find((m) => m.mediaType === 'photo' && m.mediaUrl?.trim())?.mediaUrl ||
          ARCHIVE_IMAGES.galleryRoad,
        previews: mediaItems
          .map((m) => m.title)
          .filter(Boolean)
          .slice(0, 2),
      },
      {
        id: 'voices',
        index: '03',
        shortLabel: 'Voice',
        title: 'Voice & Audio',
        description: 'Familiar voices, spoken anecdotes, and personal recordings gathered to listen back to.',
        countLabel: `${audioRecordings.length} recordings`,
        image:
          audioRecordings.find((a) => a.relatedPhotoUrl?.trim())?.relatedPhotoUrl ||
          ARCHIVE_IMAGES.voiceRoom,
        previews: audioRecordings
          .map((a) => a.title)
          .filter(Boolean)
          .slice(0, 2),
      },
      {
        id: 'social',
        index: '04',
        shortLabel: 'Social',
        title: 'Social Media Archive',
        description: 'Public posts, captions, and shared updates kept with their original context.',
        countLabel: `${socialPosts.length} posts`,
        image: socialPosts.find((p) => p.mediaUrl?.trim())?.mediaUrl,
        previews: socialPosts
          .map((p) => p.title || p.caption)
          .filter(Boolean)
          .slice(0, 2),
      },
      {
        id: 'links',
        index: '05',
        shortLabel: 'Links',
        title: 'Shared Links & Footprints',
        description: 'Videos, articles, and pages passed back and forth in ordinary chats.',
        countLabel: `${sharedLinks.length} links`,
        image: sharedLinks.find((l) => l.previewUrl?.trim())?.previewUrl,
        previews: sharedLinks
          .map((l) => l.title)
          .filter(Boolean)
          .slice(0, 2),
      },
      {
        id: 'favorites',
        index: '06',
        shortLabel: 'Favorites',
        title: 'Music & Entertainment',
        description: 'Songs replayed, films recommended, games followed, and personal favorites.',
        countLabel: `${favorites.length} entries`,
        image: favorites.find((f) => f.relatedMediaUrl?.trim())?.relatedMediaUrl,
        previews: favorites
          .map((f) => (f.creator ? `${f.title} — ${f.creator}` : f.title))
          .filter(Boolean)
          .slice(0, 2),
      },
      {
        id: 'places',
        index: '07',
        shortLabel: 'Places',
        title: 'Places & Experiences',
        description: 'Neighborhood spots, trips, and meaningful addresses marked on a shared map.',
        countLabel: `${places.length} places`,
        image: places.find((p) => p.photoUrl?.trim())?.photoUrl,
        previews: places
          .map((p) => p.name)
          .filter(Boolean)
          .slice(0, 2),
      },
      {
        id: 'documents',
        index: '08',
        shortLabel: 'Documents',
        title: 'Personal Documents & Keepsakes',
        description: 'School records, written notes, awards, travel tickets, and personal belongings.',
        countLabel: `${documents.length} items`,
        image:
          documents.find((d) => d.mediaUrl?.trim())?.mediaUrl ||
          ARCHIVE_IMAGES.museumObjects,
        previews: documents
          .map((d) => d.title)
          .filter(Boolean)
          .slice(0, 2),
      },
      {
        id: 'people',
        index: '09',
        shortLabel: 'People',
        title: 'People & Relationships',
        description: 'Family, close friends, classmates, and colleagues connected across the record.',
        countLabel: `${people.length} profiles`,
        image: people.find((p) => p.photoUrl?.trim())?.photoUrl,
        previews: people
          .map((p) => (p.relationship ? `${p.displayName} · ${p.relationship}` : p.displayName))
          .filter(Boolean)
          .slice(0, 2),
      },
      {
        id: 'timeline',
        index: '10',
        shortLabel: 'Timeline',
        title: 'Life Timeline',
        description: 'Verified dates, life seasons, and decisions placed in chronological order.',
        countLabel: 'Auto-compiled',
        previews: [
          config.lifeDatesLabel || 'Chronological order',
          `${mediaItems.length + socialPosts.length + places.length + documents.length + memories.length} dated & linked records`,
        ],
      },
      {
        id: 'memories',
        index: '11',
        shortLabel: 'Memories',
        title: 'Memories from Others',
        description: 'Firsthand recollections written by people who spent time alongside them.',
        countLabel: `${memories.length} memories`,
        image: memories.find((m) => m.mediaUrl?.trim())?.mediaUrl,
        previews: memories
          .map((m) => m.title)
          .filter(Boolean)
          .slice(0, 2),
      },
    ].filter((cat) => {
      const catId = cat.id as SectionId;
      if (showOriginalLayout) return true;
      if (visibleSections && !visibleSections.has(catId)) return false;
      if (catId === 'conversations') return conversations.length > 0;
      if (catId === 'media') return mediaItems.length > 0;
      if (catId === 'voices') return audioRecordings.length > 0;
      if (catId === 'social') return socialPosts.length > 0;
      if (catId === 'links') return sharedLinks.length > 0;
      if (catId === 'favorites') return favorites.length > 0;
      if (catId === 'places') return places.length > 0;
      if (catId === 'documents') return documents.length > 0;
      if (catId === 'people') return people.length > 0;
      if (catId === 'memories') return memories.length > 0;
      return true;
    }) as {
      id: SectionId;
      index: string;
      shortLabel: string;
      title: string;
      description: string;
      countLabel: string;
      image?: string;
      previews: string[];
    }[],
    [
      conversations,
      mediaItems,
      audioRecordings,
      socialPosts,
      sharedLinks,
      favorites,
      places,
      documents,
      people,
      memories,
      config.lifeDatesLabel,
      visibleSections,
      showOriginalLayout,
    ],
  );

  // Sequential FIFO / LIFO chain state for Eleven Dimensions of a Life
  const [catHeadIndex, setCatHeadIndex] = useState(0);
  const [catQueueOrder, setCatQueueOrder] = useState<'fifo' | 'lifo'>('fifo');
  const [catLastStep, setCatLastStep] = useState<1 | -1>(1);
  const [catPaused, setCatPaused] = useState(false);
  const [catHovered, setCatHovered] = useState(false);

  const catLength = archiveCategories.length;

  const stepCatChain = useCallback(
    (delta: 1 | -1) => {
      if (catLength <= 1) return;
      setCatLastStep(delta);
      setCatHeadIndex((prev) => (prev + delta + catLength) % catLength);
    },
    [catLength],
  );

  const jumpToCategory = useCallback(
    (targetIdx: number) => {
      if (targetIdx === catHeadIndex) return;
      const forwardDist = (targetIdx - catHeadIndex + catLength) % catLength;
      const backwardDist = (catHeadIndex - targetIdx + catLength) % catLength;
      setCatLastStep(forwardDist <= backwardDist ? 1 : -1);
      setCatHeadIndex(targetIdx);
    },
    [catHeadIndex, catLength],
  );

  useEffect(() => {
    if (catPaused || catHovered || catLength <= 1) return;
    const timer = window.setInterval(() => {
      const delta: 1 | -1 = catQueueOrder === 'fifo' ? 1 : -1;
      setCatLastStep(delta);
      setCatHeadIndex((prev) => (prev + delta + catLength) % catLength);
    }, 4400);
    return () => window.clearInterval(timer);
  }, [catPaused, catHovered, catLength, catQueueOrder]);

  const catVisibleCount = Math.min(4, catLength);
  const catChainItems = useMemo(() => {
    const out: {
      cat: (typeof archiveCategories)[number];
      slot: number;
      deckPos: number;
    }[] = [];
    for (let slot = 0; slot < catVisibleCount; slot += 1) {
      const deckPos = (catHeadIndex + slot) % catLength;
      out.push({ cat: archiveCategories[deckPos], slot, deckPos });
    }
    return out;
  }, [archiveCategories, catHeadIndex, catLength, catVisibleCount]);

  // Physical transform coordinates for the 11-dimension FIFO/LIFO chain (60fps compositor-only)
  const CAT_DESKTOP_SLOTS = [
    { x: '0%', y: '0%', scale: 1, rotate: 0, opacity: 1, zIndex: 40 },
    { x: '68%', y: '6%', scale: 0.82, rotate: 2, opacity: 0.94, zIndex: 30 },
    { x: '98%', y: '12%', scale: 0.7, rotate: -2.4, opacity: 0.82, zIndex: 20 },
    { x: '118%', y: '17%', scale: 0.6, rotate: 3.2, opacity: 0.62, zIndex: 10 },
  ];

  const CAT_MOBILE_SLOTS = [
    { x: '-2%', y: '0%', scale: 1, rotate: 0, opacity: 1, zIndex: 30 },
    { x: '3%', y: '5%', scale: 0.94, rotate: 1.6, opacity: 0.88, zIndex: 20 },
    { x: '7%', y: '10%', scale: 0.88, rotate: -1.6, opacity: 0.66, zIndex: 10 },
  ];

  const getCatEnterPose = (desktop: boolean, step: 1 | -1) => {
    if (desktop) {
      return step === 1
        ? { x: '132%', y: '22%', scale: 0.5, rotate: 4.5, opacity: 0, zIndex: 5 }
        : { x: '-18%', y: '4%', scale: 0.92, rotate: -3.2, opacity: 0, zIndex: 50 };
    }
    return step === 1
      ? { x: '20%', y: '15%', scale: 0.8, rotate: -3, opacity: 0, zIndex: 5 }
      : { x: '-16%', y: '2%', scale: 0.94, rotate: -2.5, opacity: 0, zIndex: 40 };
  };

  const getCatExitPose = (desktop: boolean, step: 1 | -1) => {
    if (desktop) {
      return step === 1
        ? { x: '-18%', y: '4%', scale: 0.92, rotate: -3.2, opacity: 0, zIndex: 50 }
        : { x: '132%', y: '22%', scale: 0.5, rotate: 4.5, opacity: 0, zIndex: 5 };
    }
    return step === 1
      ? { x: '-16%', y: '2%', scale: 0.94, rotate: -2.5, opacity: 0, zIndex: 40 }
      : { x: '20%', y: '15%', scale: 0.8, rotate: -3, opacity: 0, zIndex: 5 };
  };

  return (
    <div className="relative bg-[#F5F1E9] text-[#232323] overflow-x-clip">
      {/* Still water at dawn: top mist-aqua melt, fine paper grain, 20s warm light, side-margin ripples & petals */}
      <DawnWaterBackdrop paused={waterState.paused} tabHidden={waterState.tabHidden} />

      {/* Opening Editorial Hero — Layered Archive Photo Collage */}
      <section
        ref={heroRef}
        className="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-5 md:px-10 pt-6 sm:pt-8 pb-14 md:pt-14 md:pb-24 overflow-x-clip"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 xl:gap-14 items-center">
          {/* Left Editorial Spine */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left justify-between space-y-7 sm:space-y-9 min-w-0"
          >
            <div className="space-y-5 sm:space-y-6 w-full">
              <div className="text-xs text-[#6E5B4A] tracking-[0.14em] uppercase break-words">
                {config.personFullName}
                {config.lifeDatesLabel && (
                  <>
                    <span className="mx-2 text-[#B8B3AA]">·</span>
                    <span className="tabular-nums">{config.lifeDatesLabel}</span>
                  </>
                )}
              </div>

              <div className="space-y-3.5 sm:space-y-4">
                <h1 className="font-serif text-[19px] sm:text-[clamp(2.5rem,5.2vw,4.75rem)] leading-[1.02] tracking-[-0.025em] text-[#232323] text-balance">
                  A LIFE, PRESERVED
                </h1>
                <p className="font-serif italic text-[10.5px] sm:text-xl md:text-[26px] text-[#685545] leading-[1.32] max-w-[34ch] mx-auto lg:mx-0">
                  A digital space dedicated to remembering Apshan Thapa Magar.
                </p>
              </div>

              <div className="editorial-prose text-[10px] md:text-base text-[#4A4640] max-w-[48ch] mx-auto lg:mx-0 space-y-2.5 sm:space-y-3">
                <p>
                  Created following the untimely loss of Apshan, this project is an effort to preserve his life, experiences and memories in digital form.
                </p>
                <p>
                  It brings together his life story, photographs, videos, conversations, voice recordings and personal records. Family, friends and anyone who knew him are welcome to contribute any memories or digital materials they still have, however small they may seem.
                </p>
                <p>
                  Visitors who did not know him personally can also leave a note or place a flower in the memorial garden.
                </p>
                <p>
                  This project is not intended to be a finished collection. It will continue to grow as people contribute memories and new records are added. This will allow his story and the memories connected to him to remain accessible and be revisited in the years ahead.
                </p>
                <p className="italic text-[#685545]">
                  Explore his life. Share a memory. Leave a note or a flower.
                </p>
              </div>
            </div>

            <div className="space-y-6 w-full">
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3">
                {(!visibleSections || visibleSections.has('wall')) ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('wall')}
                    className="inline-flex items-center justify-center gap-2.5 px-6 min-h-[28px] sm:min-h-[46px] py-3.5 bg-[#232323] text-[#F5F1E9] text-sm font-medium hover:bg-[#445648] transition-colors whitespace-nowrap shrink-0 cursor-pointer w-full max-w-[260px] sm:w-auto sm:max-w-none"
                  >
                    <Compass className="w-4 h-4" strokeWidth={1.5} />
                    <span>Explore Memory Wall</span>
                  </button>
                ) : (!visibleSections || visibleSections.has('garden')) ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('garden')}
                    className="inline-flex items-center justify-center gap-2.5 px-6 min-h-[28px] sm:min-h-[46px] py-3.5 bg-[#232323] text-[#F5F1E9] text-sm font-medium hover:bg-[#445648] transition-colors whitespace-nowrap shrink-0 cursor-pointer w-full max-w-[260px] sm:w-auto sm:max-w-none"
                  >
                    <Compass className="w-4 h-4" strokeWidth={1.5} />
                    <span>Visit Remembrance Garden</span>
                  </button>
                ) : null}
                {(!visibleSections || visibleSections.has('contribute')) && (
                  <button
                    type="button"
                    onClick={onOpenContribute}
                    className="px-5 min-h-[28px] sm:min-h-[46px] py-3.5 border border-[#B8B3AA] bg-[#FAF7F2]/60 text-[#232323] text-sm hover:border-[#232323] hover:bg-[#EDE6D9] transition-colors whitespace-nowrap shrink-0 cursor-pointer w-full max-w-[260px] sm:w-auto sm:max-w-none"
                  >
                    Share a memory
                  </button>
                )}
              </div>

              <div className="space-y-3 border-t border-[#D8D1C6] pt-5">
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs text-[#5E584F]">
                  {(!visibleSections || visibleSections.has('contribute')) && (
                    <button
                      type="button"
                      onClick={() => onNavigate('contribute')}
                      className="font-medium text-[#445648] hover:text-[#232323] underline underline-offset-4 decoration-[#445648]/50 hover:decoration-[#232323] cursor-pointer"
                    >
                      Contribute to the Archive
                    </button>
                  )}
                  {(!visibleSections || visibleSections.has('search')) && (
                    <button
                      type="button"
                      onClick={() => onNavigate('search')}
                      className="inline-flex items-center gap-1.5 hover:text-[#232323] underline underline-offset-4 decoration-[#C8C1B5] hover:decoration-[#445648] cursor-pointer"
                    >
                      <Search className="w-3 h-3" /> Search archive
                    </button>
                  )}
                  {(!visibleSections || visibleSections.has('wall')) && (
                    <button
                      type="button"
                      onClick={() => onNavigate('wall')}
                      className="inline-flex items-center gap-1.5 hover:text-[#232323] underline underline-offset-4 decoration-[#C8C1B5] hover:decoration-[#445648] cursor-pointer"
                    >
                      <Shuffle className="w-3 h-3" /> Discover a memory
                    </button>
                  )}
                  {(!visibleSections || visibleSections.has('timeline')) && (
                    <button
                      type="button"
                      onClick={() => onNavigate('timeline')}
                      className="hover:text-[#232323] underline underline-offset-4 decoration-[#C8C1B5] hover:decoration-[#445648] cursor-pointer"
                    >
                      Life Timeline
                    </button>
                  )}
                  {(!visibleSections || visibleSections.has('museum')) && (
                    <button
                      type="button"
                      onClick={() => onNavigate('museum')}
                      className="hover:text-[#232323] underline underline-offset-4 decoration-[#C8C1B5] hover:decoration-[#445648] cursor-pointer"
                    >
                      The Museum
                    </button>
                  )}
                </div>

                {totalPhotosCount + conversations.length + memories.length + favorites.length > 0 && (
                  <p className="text-[11px] text-[#524C44] tabular-nums">
                    {[
                      totalPhotosCount > 0 ? `${totalPhotosCount} photos` : '',
                      conversations.length > 0 ? `${conversations.length} conversations` : '',
                      memories.length > 0 ? `${memories.length} shared memories` : '',
                      favorites.length > 0 ? `${favorites.length} saved favorites` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            </div>
          </motion.div>

          {/* Right Layered Archival Chain — Hidden cleanly when no real photos exist */}
          {deckLength > 0 &&
            (!visibilityConfig || isFeatureVisible('home_hero_collage', visibilityConfig, { isAdmin, previewAsVisitor })) && (
          <div
            className="lg:col-span-7 relative"
            onMouseEnter={() => setCollageHovered(true)}
            onMouseLeave={() => setCollageHovered(false)}
            onFocus={() => setCollageHovered(true)}
            onBlur={() => setCollageHovered(false)}
          >
            {/* Desktop / Large Tablet Physical Chain Stage */}
            <motion.div
              style={{ y: primaryY }}
              className="hidden sm:block relative pt-4 pb-6 pr-6 lg:pl-6"
            >
              {/* Subtle warm backing plane anchoring the queue */}
              <div
                aria-hidden="true"
                className="absolute top-1 left-12 lg:left-16 right-16 lg:right-20 bottom-10 bg-[#EDE6DA] border border-[#D8D1C6]/80"
              />

              {/* Persistent card stage — cards keyed by photo.key physically travel slot-to-slot */}
              <div className="relative w-full min-h-[430px] md:min-h-[490px] lg:min-h-[530px]">
                <AnimatePresence initial={false} custom={lastStep}>
                  {chainItems.map(({ item, slot, deckPos }) => {
                    const target = DESKTOP_SLOTS[slot] || DESKTOP_SLOTS[2];
                    const isFront = slot === 0;
                    return (
                      <motion.button
                        key={item.key}
                        type="button"
                        custom={lastStep}
                        initial={getEnterPose(true, lastStep)}
                        animate={target}
                        exit={getExitPose(true, lastStep)}
                        transition={{
                          type: 'spring',
                          stiffness: 165,
                          damping: 24,
                          mass: 0.9,
                        }}
                        style={{
                          transformOrigin: 'top left',
                          zIndex: target.zIndex,
                        }}
                        onClick={() => {
                          if (isFront) {
                            onNavigate(item.target);
                          } else {
                            setLastStep(1);
                            setHeadIndex(deckPos);
                          }
                        }}
                        aria-label={
                          isFront
                            ? `Open ${item.title}`
                            : `Move ${item.title} to front`
                        }
                        className={`group absolute top-3 left-2 lg:left-4 w-[66%] text-left bg-[#FAF7F2] p-2.5 md:p-3 border border-[#D8D1C6] origin-top-left cursor-pointer ${
                          isFront
                            ? 'shadow-[0_28px_56px_-30px_rgba(35,35,35,0.42)]'
                            : 'shadow-[0_18px_36px_-22px_rgba(35,35,35,0.34)]'
                        }`}
                      >
                        <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#E9E1D5]">
                          <ArchiveImage
                            src={item.url}
                            alt={item.title}
                            fallbackTitle={item.title}
                            loading={isFront ? 'eager' : 'lazy'}
                            className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.025]"
                          />
                        </div>
                        <div className="pt-2.5 flex items-baseline justify-between gap-3 text-[11px] text-[#6E675E]">
                          <span className="font-serif italic text-[9.5px] sm:text-[13.5px] text-[#232323] truncate">
                            Fig. {String(deckPos + 1).padStart(2, '0')} · {item.title}
                          </span>
                          <span className="shrink-0 tabular-nums text-[#8B7460]">
                            {isFront ? 'Open' : `Queue #${slot}`}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </AnimatePresence>
              </div>
            </motion.div>

            {/* Mobile Physical Chain Stack */}
            <div className="sm:hidden relative pb-8 px-4 overflow-x-clip">
              <div className="relative w-[92%] mx-auto aspect-[4/4.3]">
                <AnimatePresence initial={false} custom={lastStep}>
                  {chainItems.map(({ item, slot, deckPos }) => {
                    const target = MOBILE_SLOTS[slot] || MOBILE_SLOTS[2];
                    const isFront = slot === 0;
                    return (
                      <motion.button
                        key={item.key}
                        type="button"
                        custom={lastStep}
                        initial={getEnterPose(false, lastStep)}
                        animate={target}
                        exit={getExitPose(false, lastStep)}
                        transition={{
                          type: 'spring',
                          stiffness: 180,
                          damping: 26,
                          mass: 0.85,
                        }}
                        style={{ transformOrigin: 'top left', zIndex: target.zIndex }}
                        onClick={() => (isFront ? onNavigate(item.target) : stepChain(1))}
                        className="absolute inset-x-0 top-0 text-center bg-[#FAF7F2] p-2 border border-[#D8D1C6] shadow-[0_18px_36px_-22px_rgba(35,35,35,0.34)] cursor-pointer"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E9E1D5]">
                          <ArchiveImage
                            src={item.url}
                            alt={item.title}
                            fallbackTitle={item.title}
                            loading={isFront ? 'eager' : 'lazy'}
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div className="pt-2 flex items-baseline justify-center gap-2">
                          <p className="font-serif italic text-xs text-[#232323] truncate">
                            Fig. {String(deckPos + 1).padStart(2, '0')} · {item.title}
                          </p>
                          <span className="text-[10px] text-[#8B7460] shrink-0 tabular-nums">
                            {isFront ? 'Open' : `#${slot}`}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>

            {/* Quiet Sequential Chain Controls (FIFO / LIFO + Step + Pause) */}
            {deckLength > 1 && (
              <div className="mt-2 sm:pl-6 lg:pl-10 flex flex-wrap items-center justify-center sm:justify-between gap-3 text-[11px] text-[#6E675E]">
                <div className="flex items-center gap-3">
                  <span className="tabular-nums">
                    {String((headIndex % deckLength) + 1).padStart(2, '0')} / {String(deckLength).padStart(2, '0')}
                    {paused ? ' · Paused' : collageHovered ? ' · Holding' : ''}
                  </span>
                  <div className="inline-flex border border-[#D8D1C6] bg-[#FAF7F2]" role="group" aria-label="Chain rotation order">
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
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => stepChain(-1)}
                    aria-label="Pull previous photograph to front"
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#232323] hover:border-[#445648] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    aria-label={paused ? 'Resume chain rotation' : 'Pause chain rotation'}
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
                    aria-label="Advance next photograph to front"
                    className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#232323] hover:border-[#445648] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </button>
                </div>
              </div>
            )}
          </div>
          )}
        </div>
      </section>

      {/* Central Philosophy Band */}
      {Boolean(config.centralPhilosophy?.trim()) &&
        (!visibilityConfig || isFeatureVisible('home_philosophy', visibilityConfig, { isAdmin, previewAsVisitor })) && (
        <section className="relative z-10 border-y border-[#D8D1C6] bg-[#EDE6DA]/95 py-8 sm:py-12 md:py-20">
          <div className="max-w-3xl mx-auto px-4 sm:px-5 md:px-10 text-center space-y-4 sm:space-y-5">
            <p className="font-serif italic text-[11px] sm:text-2xl md:text-[30px] leading-[1.38] text-[#232323]">
              “{config.centralPhilosophy}”
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs text-[#6E5B4A]">
              {(!visibleSections || visibleSections.has('reflection')) && (
                <button
                  type="button"
                  onClick={() => onNavigate('reflection')}
                  className="py-1 underline underline-offset-4 decoration-[#B8B3AA] hover:text-[#232323] transition-colors cursor-pointer"
                >
                  Read reflections on human life
                </button>
              )}
              {(!visibleSections || (visibleSections.has('reflection') && visibleSections.has('remembered'))) && (
                <span aria-hidden="true">·</span>
              )}
              {(!visibleSections || visibleSections.has('remembered')) && (
                <button
                  type="button"
                  onClick={() => onNavigate('remembered')}
                  className="py-1 underline underline-offset-4 decoration-[#B8B3AA] hover:text-[#232323] transition-colors cursor-pointer"
                >
                  A life remembered
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Archive Categories Library — dynamically hidden when empty */}
      <section className="relative z-10 max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-9 sm:py-14 md:py-24 overflow-x-clip">
        {catLength > 0 &&
          (!visibilityConfig || isFeatureVisible('home_dimensions_chain', visibilityConfig, { isAdmin, previewAsVisitor })) && (
        <>
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-4 sm:gap-5 pb-5 sm:pb-8 border-b border-[#D8D1C6] text-center lg:text-left">
          <div className="space-y-1.5 sm:space-y-2">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.12em] uppercase">
              Inside the Archive
            </p>
            <h2 className="font-serif text-[12.5px] sm:text-3xl md:text-4xl text-[#232323] leading-tight">
              {catLength === 11 ? 'Eleven Ways Into This Life' : `${catLength} Available ${catLength === 1 ? 'Collection' : 'Collections'}`}
            </h2>
          </div>

          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-x-5 gap-y-3 text-[11px] text-[#5E584F]">
            {(memories.length + quiltTiles.length + gardenPlants.length > 0) && (
              <p className="tabular-nums">
                {[
                  memories.length > 0 ? `${memories.length} memories` : '',
                  quiltTiles.length > 0 ? `${quiltTiles.length} quilt tiles` : '',
                  gardenPlants.length > 0 ? `${gardenPlants.length} garden dedications` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
            <div className="flex items-center gap-3">
              <span className="tabular-nums text-[#6E675E] whitespace-nowrap">
                {String((catHeadIndex % Math.max(catLength, 1)) + 1).padStart(2, '0')} / {String(catLength).padStart(2, '0')}
                {catPaused ? ' · Paused' : catHovered ? ' · Holding' : ''}
              </span>
              <div
                className="inline-flex border border-[#D8D1C6] bg-[#FAF7F2]"
                role="group"
                aria-label="Archive dimensions chain order"
              >
                <button
                  type="button"
                  onClick={() => setCatQueueOrder('fifo')}
                  className={`px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    catQueueOrder === 'fifo'
                      ? 'bg-[#232323] text-[#F5F1E9]'
                      : 'text-[#6E675E] hover:text-[#232323]'
                  }`}
                >
                  FIFO
                </button>
                <button
                  type="button"
                  onClick={() => setCatQueueOrder('lifo')}
                  className={`px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    catQueueOrder === 'lifo'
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
                  onClick={() => stepCatChain(-1)}
                  aria-label="Pull previous archive dimension to front"
                  className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#232323] hover:border-[#445648] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  onClick={() => setCatPaused((p) => !p)}
                  aria-label={catPaused ? 'Resume dimension rotation' : 'Pause dimension rotation'}
                  className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#232323] hover:border-[#445648] transition-colors cursor-pointer"
                >
                  {catPaused ? (
                    <Play className="w-3.5 h-3.5" strokeWidth={1.6} />
                  ) : (
                    <Pause className="w-3.5 h-3.5" strokeWidth={1.6} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => stepCatChain(1)}
                  aria-label="Advance next archive dimension to front"
                  className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#232323] hover:border-[#445648] transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Physical Sequential Chain Stage */}
        <div
          className="relative pt-10 overflow-x-clip"
          onMouseEnter={() => setCatHovered(true)}
          onMouseLeave={() => setCatHovered(false)}
          onFocus={() => setCatHovered(true)}
          onBlur={() => setCatHovered(false)}
        >
          {/* Desktop / Tablet Chain */}
          <div className="hidden md:block relative pt-3 pb-10">
            <div
              aria-hidden="true"
              className="absolute top-0 left-8 right-12 bottom-6 bg-[#EDE6DA]/70 border border-[#D8D1C6]/75"
            />
            <div className="relative w-full min-h-[490px] lg:min-h-[565px] xl:min-h-[580px]">
              <AnimatePresence initial={false} custom={catLastStep}>
                {catChainItems.map(({ cat, slot, deckPos }) => {
                  const target = CAT_DESKTOP_SLOTS[slot] || CAT_DESKTOP_SLOTS[3];
                  const isFront = slot === 0;
                  return (
                    <motion.button
                      key={cat.id}
                      type="button"
                      custom={catLastStep}
                      initial={getCatEnterPose(true, catLastStep)}
                      animate={target}
                      exit={getCatExitPose(true, catLastStep)}
                      transition={{
                        type: 'spring',
                        stiffness: 165,
                        damping: 24,
                        mass: 0.9,
                      }}
                      style={{
                        transformOrigin: 'top left',
                        zIndex: target.zIndex,
                      }}
                      onClick={() => {
                        if (isFront) {
                          onNavigate(cat.id);
                        } else {
                          jumpToCategory(deckPos);
                        }
                      }}
                      aria-label={
                        isFront
                          ? `Open ${cat.title}`
                          : `Move ${cat.title} to front`
                      }
                      className={`group absolute top-4 left-2 lg:left-4 w-[58%] lg:w-[54%] text-left bg-[#FAF7F2] border border-[#D8D1C6] p-4 lg:p-5 cursor-pointer flex flex-col justify-between ${
                        isFront
                          ? 'shadow-[0_28px_56px_-30px_rgba(35,35,35,0.42)] hover:border-[#617565]'
                          : 'shadow-[0_18px_36px_-22px_rgba(35,35,35,0.32)]'
                      }`}
                    >
                      {/* Top Visual Plate — real archive photo when present, else archival index folio */}
                      {cat.image ? (
                        <div className="relative aspect-[16/9] max-h-[295px] w-full overflow-hidden border border-[#D8D1C6] bg-[#E9E1D5]">
                          <ArchiveImage
                            src={cat.image}
                            alt={cat.title}
                            fallbackTitle={cat.title}
                            loading={isFront ? 'eager' : 'lazy'}
                            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                          />
                        </div>
                      ) : (
                        <div className="relative aspect-[16/9] max-h-[295px] w-full overflow-hidden border border-[#D8D1C6] bg-[#EFE9DE] p-5 lg:p-6 flex flex-col justify-between">
                          <div className="flex items-start justify-between gap-4">
                            <span className="text-[11px] uppercase tracking-[0.14em] text-[#6E5B4A]">
                              Archive Folio · {cat.shortLabel}
                            </span>
                            <span className="font-serif text-5xl lg:text-6xl leading-none text-[#232323]/14 tabular-nums select-none">
                              {cat.index}
                            </span>
                          </div>
                          {cat.previews.length > 0 ? (
                            <div className="space-y-2 border-t border-[#D8D1C6] pt-3">
                              {cat.previews.map((line, i) => (
                                <p
                                  key={`${cat.id}-preview-${i}`}
                                  className="font-serif italic text-[10px] lg:text-base text-[#3E3A35] truncate"
                                >
                                  “{line}”
                                </p>
                              ))}
                            </div>
                          ) : (
                            <p className="font-serif italic text-base text-[#6E675E] border-t border-[#D8D1C6] pt-3">
                              Ready for preserved entries in this collection.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Editorial Metadata */}
                      <div className="pt-4 space-y-2">
                        <div className="flex items-baseline justify-between gap-3 text-xs text-[#6E5B4A] tabular-nums">
                          <span>{cat.index} · {cat.shortLabel}</span>
                          <span>{isFront ? cat.countLabel : `Queue #${slot}`}</span>
                        </div>
                        <h3 className="font-serif text-2xl lg:text-[28px] leading-tight text-[#232323] group-hover:text-[#445648] transition-colors">
                          {cat.title}
                        </h3>
                        <p className="text-xs lg:text-[13px] text-[#5E584F] leading-relaxed line-clamp-2">
                          {cat.description}
                        </p>
                      </div>

                      <div className="pt-4 mt-4 border-t border-[#E5DFD3] flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[#445648] font-medium">
                          <span>{isFront ? 'Open collection' : 'Bring to front'}</span>
                          <ArrowRight
                            className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                            strokeWidth={1.5}
                          />
                        </span>
                        <span className="text-[11px] text-[#8B7460] tabular-nums">
                          {cat.countLabel}
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>

          {/* Mobile Compact Chain */}
          <div className="md:hidden relative pb-8 px-2 overflow-x-clip">
            <div className="relative w-full min-h-[225px] sm:min-h-[370px]">
              <AnimatePresence initial={false} custom={catLastStep}>
                {catChainItems.slice(0, 3).map(({ cat, slot }) => {
                  const target = CAT_MOBILE_SLOTS[slot] || CAT_MOBILE_SLOTS[2];
                  const isFront = slot === 0;
                  return (
                    <motion.button
                      key={cat.id}
                      type="button"
                      custom={catLastStep}
                      initial={getCatEnterPose(false, catLastStep)}
                      animate={target}
                      exit={getCatExitPose(false, catLastStep)}
                      transition={{
                        type: 'spring',
                        stiffness: 180,
                        damping: 26,
                        mass: 0.85,
                      }}
                      style={{ transformOrigin: 'top left', zIndex: target.zIndex }}
                      onClick={() => (isFront ? onNavigate(cat.id) : stepCatChain(1))}
                      className="absolute left-[7%] top-0 w-[86%] text-center bg-[#FAF7F2] border border-[#D8D1C6] p-3.5 shadow-[0_18px_36px_-22px_rgba(35,35,35,0.34)] cursor-pointer"
                    >
                      {cat.image ? (
                        <div className="relative aspect-[16/9] w-full overflow-hidden border border-[#D8D1C6] bg-[#E9E1D5]">
                          <ArchiveImage
                            src={cat.image}
                            alt={cat.title}
                            fallbackTitle={cat.title}
                            loading={isFront ? 'eager' : 'lazy'}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="relative aspect-[16/9] w-full overflow-hidden border border-[#D8D1C6] bg-[#EFE9DE] p-4 flex flex-col justify-between text-center">
                          <div className="flex items-center justify-center gap-2">
                            <span className="text-[10.5px] uppercase tracking-[0.12em] text-[#6E5B4A]">
                              Folio · {cat.shortLabel}
                            </span>
                            <span className="font-serif text-xl leading-none text-[#232323]/20 tabular-nums">
                              {cat.index}
                            </span>
                          </div>
                          {cat.previews[0] && (
                            <p className="font-serif italic text-sm text-[#3E3A35] truncate border-t border-[#D8D1C6] pt-2">
                              “{cat.previews[0]}”
                            </p>
                          )}
                        </div>
                      )}
                      <div className="pt-3 space-y-1.5">
                        <div className="flex items-baseline justify-center gap-2 text-[11px] text-[#6E5B4A] tabular-nums">
                          <span>{cat.index}</span>
                          <span>·</span>
                          <span>{isFront ? cat.countLabel : `#${slot}`}</span>
                        </div>
                        <h3 className="font-serif text-xl text-[#232323] leading-snug">
                          {cat.title}
                        </h3>
                        <p className="text-xs text-[#5E584F] leading-relaxed line-clamp-2">
                          {cat.description}
                        </p>
                      </div>
                      <div className="pt-3 mt-3 border-t border-[#E5DFD3] flex items-center justify-center gap-3 text-xs text-[#445648]">
                        <span className="inline-flex items-center gap-1">
                          {isFront ? 'Open collection' : 'Bring to front'}
                          <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
                        </span>
                        <span className="text-[10.5px] text-[#8B7460] tabular-nums">
                          · {cat.countLabel}
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>

          {/* Direct Numbered Jump Index — instant access to all 11 dimensions */}
          <div className="mt-4 pt-5 border-t border-[#D8D1C6] flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2.5">
            {archiveCategories.map((cat, idx) => {
              const isActive = idx === catHeadIndex;
              return (
                <button
                  key={`jump-${cat.id}`}
                  type="button"
                  onClick={() => jumpToCategory(idx)}
                  onDoubleClick={() => onNavigate(cat.id)}
                  className={`relative pb-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    isActive
                      ? 'text-[#232323] font-medium'
                      : 'text-[#6E675E] hover:text-[#232323]'
                  }`}
                >
                  <span className="text-[#8B7460] mr-1">{cat.index}</span>
                  <span>{cat.shortLabel}</span>
                  {isActive && (
                    <motion.span
                      layoutId="dimension-index-rail"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#445648]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
        </>
        )}

        {/* Interactive Memorial Spaces — filtered by active visibility rules */}
        {(() => {
          const spaces = [
            { id: 'museum' as SectionId, title: 'The Museum', note: 'Objects, rooms, and saved details.' },
            { id: 'quilt' as SectionId, title: 'Quilt of Memories', note: 'Short patches written by many hands.' },
            { id: 'garden' as SectionId, title: 'Garden We Keep', note: 'Living park, trees, and remembrance candles.' },
            { id: 'time' as SectionId, title: 'Time That Continues', note: 'Expanding 3D conical spiral of elapsed hours.' },
            { id: 'table' as SectionId, title: 'Table of Memories', note: 'Notes left at a familiar seat.' },
            { id: 'legacy' as SectionId, title: 'Legacy Project', note: 'Good acts carried out in their name.' },
          ].filter((item) => !visibleSections || visibleSections.has(item.id));
          const allowed = !visibilityConfig || isFeatureVisible('home_memorial_spaces', visibilityConfig, { isAdmin, previewAsVisitor });
          if (!allowed || spaces.length === 0) return null;
          const colClassMap: Record<number, string> = {
            1: 'lg:grid-cols-1 max-w-md',
            2: 'lg:grid-cols-2 max-w-2xl',
            3: 'lg:grid-cols-3',
            4: 'lg:grid-cols-4',
            5: 'lg:grid-cols-5',
            6: 'lg:grid-cols-3',
          };
          const colCls = colClassMap[Math.min(spaces.length, 6)] || 'lg:grid-cols-3';
          return (
            <div className={`grid grid-cols-1 sm:grid-cols-2 ${colCls} gap-6 ${catLength > 0 ? 'mt-16 pt-10 border-t border-[#D8D1C6]' : ''}`}>
              {spaces.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="text-center sm:text-left py-2 border-b border-transparent hover:border-[#617565] transition-colors group cursor-pointer"
                >
                  <div className="flex items-center justify-center sm:justify-between gap-2">
                    <span className="font-serif text-xl text-[#232323] group-hover:text-[#445648]">
                      {item.title}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#8B7460] transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
                  </div>
                  <p className="text-xs text-[#635D54] mt-1.5 leading-relaxed">{item.note}</p>
                </button>
              ))}
            </div>
          );
        })()}
      </section>

      {/* Bottom dawn horizon: layered misty hills reflected in calm teal water with real floating flowers */}
      <DawnHorizonWater
        flowers={floatingFlowers}
        paused={waterState.paused}
        tabHidden={waterState.tabHidden}
      />
    </div>
  );
}
