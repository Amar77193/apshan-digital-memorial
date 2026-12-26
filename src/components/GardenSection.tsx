import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sprout, X } from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { MediaInput } from './MediaInput';
import { ARCHIVE_IMAGES } from '../lib/assets';
import { formatContributor, submitGardenPlant } from '../lib/memorialService';
import type { GardenEvent, GardenPlant, GardenSpecies } from '../types/memorial';

interface GardenSectionProps {
  plants: GardenPlant[];
  events: GardenEvent[];
  autoOpenForm?: boolean;
  onConsumeAutoOpen?: () => void;
}

const SPECIES_LABELS: Record<GardenSpecies, string> = {
  olive: 'Olive tree',
  cypress: 'Cypress',
  oak: 'Oak sapling',
  fern: 'Woodland fern',
  wildflower: 'Wildflower patch',
  sage: 'Garden sage',
};

function BotanicalGlyph({ species, bloomStage }: { species: GardenSpecies; bloomStage: number }) {
  const leafColor = bloomStage >= 2 ? '#4D6B52' : '#617565';
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 drop-shadow-sm" aria-hidden="true">
      {species === 'olive' || species === 'oak' ? (
        <>
          <line x1="18" y1="31" x2="18" y2="18" stroke="#6E5B4A" strokeWidth="2" />
          <circle cx="18" cy="14" r={bloomStage >= 3 ? 10 : 8} fill={leafColor} opacity="0.92" />
          <circle cx="13" cy="16" r="5" fill="#788D7B" opacity="0.7" />
          {bloomStage >= 2 && <circle cx="22" cy="11" r="1.8" fill="#F5F1E9" />}
        </>
      ) : species === 'cypress' ? (
        <>
          <line x1="18" y1="32" x2="18" y2="24" stroke="#6E5B4A" strokeWidth="2" />
          <ellipse cx="18" cy="15" rx="5.5" ry={bloomStage >= 3 ? 12 : 10} fill={leafColor} />
        </>
      ) : species === 'wildflower' ? (
        <>
          <line x1="18" y1="31" x2="18" y2="16" stroke={leafColor} strokeWidth="1.6" />
          <circle cx="18" cy="14" r={bloomStage >= 2 ? 4.5 : 3.2} fill="#E9DFCE" />
          <circle cx="18" cy="14" r="1.8" fill="#8B7460" />
          <circle cx="12" cy="20" r="2.6" fill="#D5C8B5" />
          <circle cx="24" cy="19" r="2.4" fill="#F5F1E9" />
        </>
      ) : (
        <>
          <path d="M18 30C12 24 10 17 12 10" stroke={leafColor} strokeWidth="2" fill="none" />
          <path d="M18 30C24 24 26 17 24 10" stroke={leafColor} strokeWidth="2" fill="none" />
          <path d="M18 30V13" stroke={leafColor} strokeWidth="1.6" fill="none" />
        </>
      )}
    </svg>
  );
}

export function GardenSection({
  plants,
  events,
  autoOpenForm = false,
  onConsumeAutoOpen,
}: GardenSectionProps) {
  const [selectedPlant, setSelectedPlant] = useState<GardenPlant | null>(null);
  const [plantingOpen, setPlantingOpen] = useState(autoOpenForm);
  const [posX, setPosX] = useState(50);
  const [posY, setPosY] = useState(64);
  const [species, setSpecies] = useState<GardenSpecies>('olive');
  const [dedication, setDedication] = useState('');
  const [memoryText, setMemoryText] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [photoUrl, setPhotoUrl] = useState('');
  const [plantingDate, setPlantingDate] = useState(new Date().toISOString().slice(0, 10));
  const [isPrivate, setIsPrivate] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (autoOpenForm) {
      setPlantingOpen(true);
      onConsumeAutoOpen?.();
    }
  }, [autoOpenForm, onConsumeAutoOpen]);

  // Symbolic growth stage reflects approved community contributions
  const bloomStage = plants.length >= 12 ? 3 : plants.length >= 5 ? 2 : 1;

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setPosX(Math.max(6, Math.min(94, x)));
    setPosY(Math.max(18, Math.min(88, y)));
    setErrorMsg('');
    setSuccessMsg('');
    setPlantingOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!dedication.trim()) {
      setErrorMsg('Please write a brief dedication.');
      return;
    }
    if (!consentGiven) {
      setErrorMsg('Please confirm consent before submitting this dedication.');
      return;
    }
    setSubmitting(true);
    try {
      await submitGardenPlant({
        species,
        posX,
        posY,
        dedication,
        memoryText,
        contributorName,
        isAnonymous,
        photoUrl,
        plantingDate,
        isPrivate,
        consentGiven,
      });
      setSuccessMsg(
        isPrivate
          ? 'Saved privately for the curator. It will not appear in the public garden.'
          : 'Your dedication has been submitted for moderation. Once approved, it will take root in the garden.',
      );
      setDedication('');
      setMemoryText('');
      setPhotoUrl('');
      setConsentGiven(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save dedication.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-10 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-4 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl mx-auto lg:mx-0">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Section 05 · Living remembrance
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              The Garden We Keep
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Dedicated plantings and outdoor stewardship kept in his name.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPlantingOpen(true);
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className="inline-flex items-center justify-center gap-2 px-5 min-h-[26px] sm:min-h-[44px] py-2.5 sm:px-6 sm:py-3 bg-[#445648] text-[#F5F1E9] text-sm font-medium hover:bg-[#354539] transition-colors self-center lg:self-auto whitespace-nowrap cursor-pointer"
          >
            <Sprout className="w-4 h-4" strokeWidth={1.6} />
            <span>Dedicate a plant or tree</span>
          </button>
        </div>
      </section>

      {/* Interactive Sanctuary Scene */}
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12 space-y-4 sm:space-y-6">
        <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2 sm:gap-4 text-[11px] sm:text-xs text-[#5E584F] text-center sm:text-left">
          <span>Tap anywhere along the garden ground to place a new dedication, or select an existing plant.</span>
          <span className="tabular-nums">
            {plants.length} approved dedications · Symbolic growth stage {bloomStage} of 3
          </span>
        </div>

        <div
          onClick={handleMapClick}
          className="relative aspect-[16/9] min-h-[150px] sm:min-h-[340px] w-full overflow-hidden border border-[#D8D1C6] bg-[#DDE2D8] cursor-crosshair select-none"
        >
          <ArchiveImage
            src={ARCHIVE_IMAGES.gardenSanctuary}
            alt="Peaceful walled remembrance garden sanctuary"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E241E]/45 via-transparent to-[#F5F1E9]/10 pointer-events-none" />

          {plants.map((plant, idx) => (
            <motion.button
              key={plant.id}
              type="button"
              onClick={() => setSelectedPlant(plant)}
              aria-label={`Read dedication: ${plant.dedication}`}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4, delay: Math.min(0.4, idx * 0.04) }}
              style={{ left: `${plant.posX}%`, top: `${plant.posY}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer focus-visible:outline-none"
            >
              <div className="p-1.5 rounded-full bg-[#F5F1E9]/90 border border-[#617565]/50 shadow-sm transition-transform duration-300 group-hover:scale-115">
                <BotanicalGlyph species={plant.species} bloomStage={bloomStage} />
              </div>
              <span className="mt-1 px-2 py-0.5 bg-[#232323]/85 text-[#F5F1E9] text-[10px] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity block">
                {plant.dedication.slice(0, 28)}
              </span>
            </motion.button>
          ))}
        </div>

        <p className="text-xs italic text-[#6B645A] text-center sm:text-left">
          Foliage fills in gradually as approved dedications are placed on the garden grounds.
        </p>
      </section>

      {/* Real-World Tree Planting & Gardening Events */}
      <section className="border-t border-[#D8D1C6] bg-[#EDE6DA]">
        <div className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-8 sm:py-14 md:py-20 space-y-5 sm:space-y-8">
          <div className="space-y-1.5 sm:space-y-2 text-center sm:text-left">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">Real-world stewardship</p>
            <h2 className="font-serif text-[1.4rem] sm:text-3xl md:text-4xl leading-tight">Field notes & planting events</h2>
            <p className="text-[9.5px] sm:text-sm text-[#5E584F] max-w-2xl mx-auto sm:mx-0">
              Real trees, local plantings, and outdoor care documented as they take place.
            </p>
          </div>

          {events.length === 0 ? (
            <div className="border border-[#D8D1C6] bg-[#F5F1E9] p-4 sm:p-8 text-[9.5px] sm:text-sm text-[#5E584F] text-center sm:text-left">
              No planting events have been added yet. Confirmed dates, places, photographs, and progress notes appear here once published.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-7">
              {events.map((ev) => (
                <article key={ev.id} className="border border-[#D8D1C6] bg-[#FAF7F2] overflow-hidden flex flex-col">
                  {ev.photoUrl && (
                    <div className="aspect-[16/9] overflow-hidden bg-[#E9E1D5]">
                      <ArchiveImage src={ev.photoUrl} alt={ev.title} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="p-4 sm:p-6 space-y-2.5 sm:space-y-3 flex-1 text-center sm:text-left">
                    <div className="text-[11px] sm:text-xs text-[#6E5B4A] tabular-nums">
                      {ev.dateLabel} · {ev.location}
                    </div>
                    <h3 className="font-serif text-[1.15rem] sm:text-2xl">{ev.title}</h3>
                    <p className="text-[9.5px] sm:text-sm text-[#4A4640] leading-relaxed">{ev.description}</p>
                    {ev.progressReport && (
                      <p className="text-xs text-[#445648] pt-3 border-t border-[#E4DDD1]">
                        {ev.progressReport}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Plant Dedication Form Modal */}
      <AnimatePresence>
        {plantingOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPlantingOpen(false)}
            className="fixed inset-0 z-50 bg-[#181816]/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl bg-[#F5F1E9] border border-[#D8D1C6] max-h-[92dvh] overflow-y-auto touch-scroll pb-safe"
            >
              <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#D8D1C6] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-serif text-2xl sm:text-3xl leading-tight">Dedicate a plant or tree</h2>
                  <p className="text-xs text-[#635D54] tabular-nums mt-0.5">
                    Selected placement: {posX}% across, {posY}% down
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPlantingOpen(false)}
                  aria-label="Close dedication form"
                  className="min-w-[26px] sm:min-w-[44px] min-h-[26px] sm:min-h-[44px] flex items-center justify-center shrink-0 hover:bg-[#E9E1D5] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(Object.entries(SPECIES_LABELS) as [GardenSpecies, string][]).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSpecies(key)}
                      className={`p-2.5 border text-left flex items-center gap-2 text-xs cursor-pointer ${
                        species === key ? 'border-[#445648] bg-[#E8EFE9]' : 'border-[#D8D1C6] bg-[#FAF7F2]'
                      }`}
                    >
                      <BotanicalGlyph species={key} bloomStage={2} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Dedication *</span>
                  <input
                    value={dedication}
                    onChange={(e) => setDedication(e.target.value)}
                    required
                    maxLength={180}
                    placeholder="In remembrance of..."
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                  />
                </label>

                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Associated memory (optional)</span>
                  <textarea
                    value={memoryText}
                    onChange={(e) => setMemoryText(e.target.value)}
                    rows={3}
                    maxLength={1600}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Planting date</span>
                    <input
                      type="date"
                      value={plantingDate}
                      onChange={(e) => setPlantingDate(e.target.value)}
                      className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm tabular-nums"
                    />
                  </label>
                </div>

                <MediaInput
                  label="Optional photograph"
                  value={photoUrl}
                  onChange={setPhotoUrl}
                  kind="image"
                  folder="garden"
                />

                <div className="space-y-2 pt-2 border-t border-[#D8D1C6]">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} className="accent-[#617565]" />
                    <span>Dedicate anonymously</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} className="accent-[#617565]" />
                    <span>Keep private (curator only)</span>
                  </label>
                  <label className="flex items-start gap-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={consentGiven} onChange={(e) => setConsentGiven(e.target.checked)} className="mt-0.5 accent-[#617565]" />
                    <span>I consent to archiving this dedication and understand it awaits moderation before public display.</span>
                  </label>
                </div>

                {errorMsg && <p className="text-xs text-[#8C2D19]">{errorMsg}</p>}
                {successMsg && <p className="text-xs text-[#3C5741]">{successMsg}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 bg-[#445648] text-[#F5F1E9] text-sm font-medium hover:bg-[#354539] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit dedication'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Read Plant Dedication Modal */}
      <AnimatePresence>
        {selectedPlant && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedPlant(null)}
            className="fixed inset-0 z-50 bg-[#181816]/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-[#F5F1E9] border border-[#D8D1C6] p-5 sm:p-7 space-y-4 max-h-[90dvh] overflow-y-auto touch-scroll pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <BotanicalGlyph species={selectedPlant.species} bloomStage={bloomStage} />
                  <div className="min-w-0">
                    <p className="text-xs text-[#6E5B4A] tabular-nums">
                      {SPECIES_LABELS[selectedPlant.species]} · {selectedPlant.plantingDate}
                    </p>
                    <h3 className="font-serif text-xl sm:text-2xl break-words">{selectedPlant.dedication}</h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPlant(null)}
                  aria-label="Close plant dedication"
                  className="min-w-[26px] sm:min-w-[44px] min-h-[26px] sm:min-h-[44px] flex items-center justify-center shrink-0 hover:bg-[#E9E1D5] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {selectedPlant.photoUrl && (
                <div className="aspect-[16/10] overflow-hidden border border-[#D8D1C6]">
                  <ArchiveImage src={selectedPlant.photoUrl} alt={selectedPlant.dedication} className="w-full h-full object-cover" />
                </div>
              )}
              {selectedPlant.memoryText && (
                <p className="text-sm text-[#4A4640] leading-relaxed whitespace-pre-line">
                  {selectedPlant.memoryText}
                </p>
              )}
              <p className="text-xs text-[#685545] pt-3 border-t border-[#E4DDD1]">
                Dedicated by {formatContributor(selectedPlant.contributorName, selectedPlant.isAnonymous)}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
