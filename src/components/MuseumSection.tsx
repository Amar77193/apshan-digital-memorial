import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Coffee,
  Film,
  Headphones,
  Heart,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { ItemAccessGateShell } from './access/CloseFriendsGateView';
import { isEmbedVideoUrl, VideoPlayer, VideoThumbnail } from './VideoEmbed';
import { ARCHIVE_IMAGES } from '../lib/assets';
import type { MemorialArchiveData, MuseumItem, SectionId } from '../types/memorial';

interface MuseumSectionProps {
  data: MemorialArchiveData;
  onNavigate: (section: SectionId) => void;
}

const OBJECT_ICON_MAP = {
  headphones: Headphones,
  camera: Camera,
  coffee: Coffee,
  map: MapPin,
  compass: Compass,
  heart: Heart,
  film: Film,
  sparkles: Sparkles,
  users: Users,
} as const;

export function MuseumSection({ data, onNavigate }: MuseumSectionProps) {
  const { config, rooms, museumItems } = data;
  const [selectedRoomId, setSelectedRoomId] = useState<string>(rooms[0]?.id || 'early-years');
  const [activeObject, setActiveObject] = useState<MuseumItem | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [peopleFilter, setPeopleFilter] = useState<string>('all');

  useEffect(() => {
    if (!rooms.some((r) => r.id === selectedRoomId) && rooms[0]) {
      setSelectedRoomId(rooms[0].id);
    }
  }, [rooms, selectedRoomId]);

  const currentRoom = rooms.find((r) => r.id === selectedRoomId) || rooms[0];

  const roomItems = useMemo(
    () => museumItems.filter((item) => item.roomId === currentRoom?.id),
    [museumItems, currentRoom],
  );

  const photoItems = useMemo(
    () =>
      museumItems.filter(
        (item) => item.roomId === 'photographs' || item.kind === 'photo' || item.kind === 'video',
      ),
    [museumItems],
  );

  const peopleCategories = useMemo(() => {
    const cats = new Set<string>();
    roomItems.forEach((item) => {
      if (item.category) cats.add(item.category);
    });
    return ['all', ...Array.from(cats)];
  }, [roomItems]);

  const filteredRoomItems = useMemo(() => {
    if (currentRoom?.roomKey !== 'the-people' || peopleFilter === 'all') return roomItems;
    return roomItems.filter((item) => item.category === peopleFilter);
  }, [roomItems, currentRoom, peopleFilter]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % Math.max(1, photoItems.length)));
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) =>
          i === null ? null : (i - 1 + photoItems.length) % Math.max(1, photoItems.length),
        );
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, photoItems.length]);

  const currentLightboxItem = lightboxIndex !== null ? photoItems[lightboxIndex] : null;

  const roomBannerImage =
    currentRoom?.roomKey === 'the-little-things'
      ? ARCHIVE_IMAGES.museumObjects
      : currentRoom?.roomKey === 'photographs'
        ? ARCHIVE_IMAGES.galleryRoad
        : ARCHIVE_IMAGES.heroLight;

  const openLightbox = (item: MuseumItem) => {
    const idx = photoItems.findIndex((p) => p.id === item.id);
    if (idx >= 0) {
      setLightboxIndex(idx);
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  };

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      {/* Header Banner */}
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-8 items-center lg:items-end text-center lg:text-left">
          <div className="lg:col-span-8 space-y-2 sm:space-y-3">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Section 01 · Digital exhibition
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              The Museum of a Life
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Rooms arranged around photographs, familiar objects, and the people who knew him.
            </p>
          </div>
          <div className="lg:col-span-4 text-[9.5px] sm:text-sm text-[#5E584F] leading-relaxed text-center lg:text-right">
            Every photograph, keepsake, relationship, and note shown here is placed by the archive curator. Only confirmed details belong in these rooms.
          </div>
        </div>
      </section>

      {/* Room Navigation Rail */}
      <div className="border-b border-[#D8D1C6] bg-[#EFE9DE] sticky top-14 md:top-16 z-20">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-5 md:px-10 overflow-x-auto touch-scroll">
          <div className="flex items-center gap-6 md:gap-8 py-3.5 min-w-max w-fit max-w-none mx-auto lg:mx-0">
            {rooms.map((room, idx) => {
              const active = room.id === currentRoom?.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => {
                    setSelectedRoomId(room.id);
                    setPeopleFilter('all');
                  }}
                  className={`text-sm whitespace-nowrap shrink-0 pb-1.5 border-b transition-colors cursor-pointer ${
                    active
                      ? 'border-[#232323] text-[#232323] font-medium'
                      : 'border-transparent text-[#665F55] hover:text-[#232323]'
                  }`}
                >
                  <span className="tabular-nums text-xs text-[#8B7460] mr-2">
                    0{idx + 1}
                  </span>
                  {room.title.replace(/^Room [A-Z]:\s*/, '')}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Exhibition Room */}
      <AnimatePresence mode="wait">
        {currentRoom && (
          <motion.section
            key={currentRoom.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-14 md:py-20"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-10 items-center pb-7 sm:pb-14 border-b border-[#D8D1C6]">
              <div className="lg:col-span-6 space-y-2.5 sm:space-y-4 text-center lg:text-left">
                <h2 className="font-serif text-[1.4rem] sm:text-3xl md:text-4xl text-[#232323] leading-tight">
                  {currentRoom.title}
                </h2>
                <p className="font-serif italic text-[0.98rem] sm:text-lg text-[#685545]">
                  {currentRoom.subtitle}
                </p>
                <p className="editorial-prose text-[9.5px] sm:text-[15px] text-[#4A4640] mx-auto lg:mx-0">
                  {currentRoom.description}
                </p>
                {currentRoom.roomKey === 'the-little-things' && (
                  <p className="text-xs text-[#5E584F] pt-2">{config.interestsNote}</p>
                )}
              </div>
              <div className="lg:col-span-6">
                <div className="aspect-[16/10] border border-[#D8D1C6] overflow-hidden bg-[#E9E1D5]">
                  <ArchiveImage
                    src={roomBannerImage}
                    alt={currentRoom.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Room C Category Filter */}
            {currentRoom.roomKey === 'the-people' && peopleCategories.length > 1 && (
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-8">
                {peopleCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPeopleFilter(cat)}
                    className={`px-3.5 py-1.5 text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      peopleFilter === cat
                        ? 'bg-[#232323] text-[#F5F1E9]'
                        : 'border border-[#D8D1C6] text-[#5E584F] hover:border-[#232323]'
                    }`}
                  >
                    {cat === 'all' ? 'All circles' : cat}
                  </button>
                ))}
              </div>
            )}

            {/* Room Exhibits */}
            <div className="pt-7 sm:pt-12">
              {filteredRoomItems.length === 0 ? (
                <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 sm:p-10 md:p-14 text-center space-y-3 sm:space-y-4">
                  <h3 className="font-serif text-[1.25rem] sm:text-2xl md:text-3xl text-[#232323]">
                    This room is empty for now
                  </h3>
                  <p className="text-sm text-[#5E584F] max-w-xl mx-auto leading-relaxed">
                    {currentRoom.roomKey === 'the-little-things'
                      ? 'Confirmed personal keepsakes—foods, music, habits, places, or familiar sayings—can be added from the Museum Manager. Each object opens to show the note behind it.'
                      : currentRoom.roomKey === 'photographs'
                        ? 'Confirmed photographs and clips appear here with full-screen zoom, captions, and dates once added by the curator.'
                        : 'Confirmed milestones, photographs, notes, or relationships appear here once added from the Administrator Dashboard.'}
                  </p>
                  <div className="pt-2 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('admin')}
                      className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-sm hover:bg-[#3A3834] transition-colors cursor-pointer"
                    >
                      Open Museum Manager
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('memories')}
                      className="px-5 py-2.5 border border-[#B8B3AA] text-[#232323] text-sm hover:border-[#232323] transition-colors cursor-pointer"
                    >
                      Explore shared memories
                    </button>
                  </div>

                  {/* Interactive Exhibit Schema Preview strictly framed as unpopulated slots */}
                  {currentRoom.roomKey === 'the-little-things' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto pt-8 text-center sm:text-left">
                      {[
                        { label: 'Favorite music', icon: Headphones },
                        { label: 'Keepsake photograph', icon: Camera },
                        { label: 'Daily ritual', icon: Coffee },
                        { label: 'Meaningful place', icon: MapPin },
                      ].map((slot) => {
                        const Icon = slot.icon;
                        return (
                          <div
                            key={slot.label}
                            className="border border-dashed border-[#CEC5B6] bg-[#F5F1E9] p-4 flex flex-col items-center sm:items-start gap-2"
                          >
                            <Icon className="w-4 h-4 text-[#8B7460]" strokeWidth={1.5} />
                            <span className="font-serif text-lg text-[#3A3631]">{slot.label}</span>
                            <span className="text-[11px] text-[#7A7368]">Awaiting curator entry</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : currentRoom.roomKey === 'photographs' ? (
                <div className="columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6">
                  {filteredRoomItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openLightbox(item)}
                      className="block w-full break-inside-avoid text-center sm:text-left group cursor-pointer bg-[#FAF7F2] border border-[#D8D1C6] p-3"
                    >
                      <div className="overflow-hidden bg-[#E9E1D5]">
                        {item.kind === 'video' && item.mediaUrl ? (
                          <VideoThumbnail
                            src={item.mediaUrl}
                            title={item.title}
                            className="w-full h-auto max-h-80 object-cover"
                          />
                        ) : (
                          <ArchiveImage
                            src={item.mediaUrl || ARCHIVE_IMAGES.galleryRoad}
                            alt={item.title}
                            className="w-full h-auto max-h-96 object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                          />
                        )}
                      </div>
                      <div className="pt-3 px-1">
                        <div className="font-serif text-xl text-[#232323]">{item.title}</div>
                        <div className="text-xs text-[#6E675E] mt-1 tabular-nums">
                          {item.dateLabel || 'Undated'}
                          {item.category ? ` · ${item.category}` : ''}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : currentRoom.roomKey === 'the-little-things' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredRoomItems.map((item) => {
                    const Icon =
                      OBJECT_ICON_MAP[item.objectIcon as keyof typeof OBJECT_ICON_MAP] || Sparkles;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveObject(item)}
                        className="text-center sm:text-left border border-[#D8D1C6] bg-[#FAF7F2] p-4 sm:p-7 hover:border-[#617565] transition-colors flex flex-col justify-between gap-4 sm:gap-6 cursor-pointer group"
                      >
                        <div className="flex flex-col sm:flex-row items-center sm:items-start justify-center sm:justify-between gap-2 sm:gap-4">
                          <div className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center bg-[#EFE9DE] text-[#617565] border border-[#D8D1C6]">
                            <Icon className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={1.5} />
                          </div>
                          <span className="text-[11px] sm:text-xs text-[#7D756A]">{item.category || 'Keepsake'}</span>
                        </div>
                        <div>
                          <h3 className="font-serif text-[1.15rem] sm:text-2xl text-[#232323] group-hover:text-[#445648] transition-colors">
                            {item.title}
                          </h3>
                          {item.subtitle && (
                            <p className="font-serif italic text-sm text-[#685545] mt-1">
                              {item.subtitle}
                            </p>
                          )}
                          <p className="text-xs text-[#5E584F] mt-3 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-8">
                  {filteredRoomItems.map((item, idx) => (
                    <article
                      key={item.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start pb-8 border-b border-[#E0D9CD] text-center md:text-left"
                    >
                      <div className="md:col-span-3 space-y-1">
                        <div className="text-xs text-[#8B7460] tabular-nums">
                          {item.dateLabel || `Entry 0${idx + 1}`}
                        </div>
                        <div className="text-xs text-[#665F55]">{item.category || item.kind}</div>
                      </div>
                      <div className="md:col-span-5 space-y-3">
                        <h3 className="font-serif text-2xl md:text-3xl text-[#232323]">
                          {item.title}
                        </h3>
                        {item.subtitle && (
                          <p className="font-serif italic text-base text-[#685545]">
                            {item.subtitle}
                          </p>
                        )}
                        <p className="text-sm text-[#4A4640] leading-relaxed whitespace-pre-line">
                          {item.description}
                        </p>
                      </div>
                      <div className="md:col-span-4">
                        {item.mediaUrl && (
                          <button
                            type="button"
                            onClick={() => openLightbox(item)}
                            className="w-full overflow-hidden border border-[#D8D1C6] bg-[#E9E1D5] aspect-[4/3] block cursor-pointer"
                          >
                            <ArchiveImage
                              src={item.mediaUrl}
                              alt={item.title}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Interactive Object Detail Modal */}
      <AnimatePresence>
        {activeObject && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveObject(null)}
            className="fixed inset-0 z-50 bg-[#181816]/70 backdrop-blur-[2px] flex items-center justify-center p-4 md:p-8"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-[#F5F1E9] border border-[#D8D1C6] overflow-hidden max-h-[92dvh] flex flex-col"
            >
              {activeObject.mediaUrl && (
                <div className="aspect-[16/9] bg-[#E9E1D5] overflow-hidden border-b border-[#D8D1C6] shrink-0">
                  <ArchiveImage
                    src={activeObject.mediaUrl}
                    alt={activeObject.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-5 sm:p-7 md:p-9 space-y-4 overflow-y-auto touch-scroll pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-[#6E5B4A]">
                      {activeObject.category || 'Personal object'}
                      {activeObject.dateLabel ? ` · ${activeObject.dateLabel}` : ''}
                    </p>
                    <h3 className="font-serif text-2xl sm:text-3xl text-[#232323] mt-1 break-words">
                      {activeObject.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveObject(null)}
                    aria-label="Close object detail"
                    className="min-w-[26px] sm:min-w-[44px] min-h-[26px] sm:min-h-[44px] flex items-center justify-center shrink-0 hover:bg-[#E9E1D5] cursor-pointer"
                  >
                    <X className="w-5 h-5" strokeWidth={1.5} />
                  </button>
                </div>
                <ItemAccessGateShell collection="museumItems" recordId={activeObject.id}>
                  <div className="space-y-4">
                    {activeObject.subtitle && (
                      <p className="font-serif italic text-lg text-[#685545]">
                        {activeObject.subtitle}
                      </p>
                    )}
                    <p className="editorial-prose text-[10px] sm:text-[15px] text-[#3F3B35] whitespace-pre-line">
                      {activeObject.description}
                    </p>
                  </div>
                </ItemAccessGateShell>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Screen Photographic Lightbox with Zoom & Pan */}
      <AnimatePresence>
        {currentLightboxItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 h-dvh z-50 bg-[#141412] text-[#F5F1E9] flex flex-col"
          >
            <div className="px-3.5 sm:px-5 md:px-8 pt-safe min-h-[56px] border-b border-[#2C2B27] flex items-center justify-between gap-2 sm:gap-4 shrink-0">
              <div className="min-w-0">
                <span className="font-serif text-lg sm:text-xl truncate block">{currentLightboxItem.title}</span>
              </div>
              <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => {
                    const next = Math.max(1, zoom - 0.35);
                    setZoom(next);
                    if (next === 1) setPan({ x: 0, y: 0 });
                  }}
                  className="min-w-[24px] sm:min-w-[38px] min-h-[24px] sm:min-h-[38px] flex items-center justify-center hover:bg-[#2A2925] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="hidden sm:inline-block text-xs tabular-nums w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(3, z + 0.35))}
                  className="min-w-[24px] sm:min-w-[38px] min-h-[24px] sm:min-h-[38px] flex items-center justify-center hover:bg-[#2A2925] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Reset zoom"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="min-w-[24px] sm:min-w-[38px] min-h-[24px] sm:min-h-[38px] flex items-center justify-center hover:bg-[#2A2925] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Close lightbox"
                  onClick={() => setLightboxIndex(null)}
                  className="min-w-[42px] min-h-[42px] flex items-center justify-center hover:bg-[#2A2925] sm:ml-2 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div
              className={`flex-1 relative overflow-hidden flex items-center justify-center p-4 md:p-10 ${
                zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
              onPointerDown={(e) => {
                if (zoom <= 1) return;
                setDragging(true);
                setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
              }}
              onPointerMove={(e) => {
                if (!dragging || zoom <= 1) return;
                setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
              }}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => setDragging(false)}
            >
              {photoItems.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photograph"
                    onClick={() => {
                      setLightboxIndex((i) =>
                        i === null ? null : (i - 1 + photoItems.length) % photoItems.length,
                      );
                      setZoom(1);
                      setPan({ x: 0, y: 0 });
                    }}
                    className="absolute left-3 md:left-6 z-10 p-3 bg-[#1F1E1B]/80 hover:bg-[#2F2E29] cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photograph"
                    onClick={() => {
                      setLightboxIndex((i) => (i === null ? null : (i + 1) % photoItems.length));
                      setZoom(1);
                      setPan({ x: 0, y: 0 });
                    }}
                    className="absolute right-3 md:right-6 z-10 p-3 bg-[#1F1E1B]/80 hover:bg-[#2F2E29] cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              <div
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                  transition: dragging ? 'none' : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                className="max-h-full max-w-full flex items-center justify-center"
              >
                {currentLightboxItem.kind === 'video' && currentLightboxItem.mediaUrl ? (
                  <VideoPlayer
                    src={currentLightboxItem.mediaUrl}
                    title={currentLightboxItem.title}
                    className={
                      isEmbedVideoUrl(currentLightboxItem.mediaUrl)
                        ? 'w-[min(88vw,960px)]'
                        : 'max-h-[70vh] max-w-[88vw]'
                    }
                  />
                ) : (
                  <ArchiveImage
                    src={currentLightboxItem.mediaUrl || ARCHIVE_IMAGES.galleryRoad}
                    alt={currentLightboxItem.title}
                    dark
                    className="max-h-[70vh] max-w-[88vw] object-contain select-none"
                  />
                )}
              </div>
            </div>

            <div className="px-4 sm:px-6 md:px-10 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-[#2C2B27] bg-[#181816] flex flex-col md:flex-row items-center justify-between gap-4 shrink-0 text-center md:text-left">
              <div className="space-y-1 max-w-3xl">
                <p className="text-xs text-[#B8B3AA] tabular-nums">
                  {currentLightboxItem.dateLabel || 'Undated'}
                  {currentLightboxItem.category ? ` · ${currentLightboxItem.category}` : ''}
                  {photoItems.length > 1
                    ? ` · ${(lightboxIndex ?? 0) + 1} of ${photoItems.length}`
                    : ''}
                </p>
                <p className="text-sm text-[#EAE4D9] leading-relaxed">
                  {currentLightboxItem.description}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
