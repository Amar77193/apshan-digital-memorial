import { ArchiveImage } from './ArchiveImage';
import { ARCHIVE_IMAGES } from '../lib/assets';
import { QUILT_TEXTURES } from '../lib/defaults';
import { formatContributor } from '../lib/memorialService';
import type { MemorialArchiveData, SectionId } from '../types/memorial';

export function LifeRememberedSection({
  data,
  onNavigate,
}: {
  data: MemorialArchiveData;
  onNavigate: (section: SectionId) => void;
}) {
  const { config, museumItems, memories, audioRecordings, quiltTiles, legacyInitiatives } = data;
  const featuredPhotos = museumItems.filter((i) => i.mediaUrl).slice(0, 3);
  const featuredMemories = memories.slice(0, 3);
  const featuredAudio = audioRecordings[0];
  const quiltPreview = quiltTiles.slice(0, 12);

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1160px] mx-auto px-4 sm:px-5 md:px-10 py-12 md:py-22 space-y-14 sm:space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[4/3] border border-[#D8D1C6] bg-[#E9E1D5] overflow-hidden">
              <ArchiveImage
                src={config.portraitUrl || ARCHIVE_IMAGES.heroLight}
                alt={config.personFullName}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              A life remembered · <span className="tabular-nums">{config.lifeDatesLabel}</span>
            </p>
            <h1 className="font-serif text-[clamp(2.4rem,4.5vw,3.8rem)] leading-[1.06]">
              {config.personFullName}
            </h1>
            <p className="editorial-prose text-[15px] text-[#4A4640] whitespace-pre-line">
              {config.biography}
            </p>
          </div>
        </div>

        {featuredPhotos.length > 0 && (
          <div className="space-y-6">
            <h2 className="font-serif text-3xl border-b border-[#D8D1C6] pb-3">Curated photographs</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {featuredPhotos.map((p) => (
                <figure key={p.id} className="space-y-2">
                  <div className="aspect-[4/3] overflow-hidden border border-[#D8D1C6]">
                    <ArchiveImage src={p.mediaUrl} alt={p.title} className="w-full h-full object-cover" />
                  </div>
                  <figcaption className="font-serif italic text-xs text-[#635D54]">
                    {p.title}{p.dateLabel ? ` · ${p.dateLabel}` : ''}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        )}

        {featuredMemories.length > 0 && (
          <div className="space-y-6">
            <h2 className="font-serif text-3xl border-b border-[#D8D1C6] pb-3">Selected memories</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {featuredMemories.map((m) => (
                <article key={m.id} className="border border-[#D8D1C6] bg-[#FAF7F2] p-6 space-y-3">
                  <h3 className="font-serif text-2xl">{m.title}</h3>
                  <p className="text-sm text-[#4A4640] leading-relaxed line-clamp-5">{m.body}</p>
                  <p className="text-xs text-[#685545] pt-2 border-t border-[#E4DDD1]">
                    {formatContributor(m.contributorName, m.isAnonymous)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        )}

        {featuredAudio && (
          <div className="border border-[#D8D1C6] bg-[#181816] text-[#F5F1E9] p-7 space-y-4">
            <p className="text-xs text-[#C9BEA9]">Featured voice memory · {formatContributor(featuredAudio.contributorName, featuredAudio.isAnonymous)}</p>
            <h3 className="font-serif text-3xl">{featuredAudio.title}</h3>
            {featuredAudio.audioUrl && (
              <audio src={featuredAudio.audioUrl} controls className="w-full" />
            )}
          </div>
        )}

        {quiltPreview.length > 0 && (
          <div className="space-y-5">
            <div className="flex items-end justify-between border-b border-[#D8D1C6] pb-3">
              <h2 className="font-serif text-3xl">From the collective quilt</h2>
              <button
                type="button"
                onClick={() => onNavigate('quilt')}
                className="text-xs text-[#445648] underline underline-offset-4 cursor-pointer"
              >
                Open full quilt
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {quiltPreview.map((tile) => {
                const t = QUILT_TEXTURES[tile.textureTheme] || QUILT_TEXTURES.cream;
                return (
                  <div
                    key={tile.id}
                    className={`aspect-square border ${t.border} ${t.bg} ${t.fg} p-2 flex items-center justify-center text-center text-[10px] overflow-hidden`}
                  >
                    {tile.mediaUrl ? (
                      <ArchiveImage src={tile.mediaUrl} alt={tile.title} className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-serif italic line-clamp-2">{tile.meaningfulWord || tile.title || tile.memoryText}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="border-t border-[#D8D1C6] pt-14 text-center max-w-2xl mx-auto space-y-7">
          <div className="font-serif italic text-xl md:text-[24px] leading-[1.6] text-[#232323] whitespace-pre-line">
            {config.closingMessage}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
            <button
              type="button"
              onClick={() => onNavigate('legacy')}
              className="px-6 py-3 bg-[#445648] text-[#F5F1E9] text-sm hover:bg-[#354539] transition-colors cursor-pointer"
            >
              Visit The Legacy Project ({legacyInitiatives.length})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-5 py-3 border border-[#B8B3AA] text-sm hover:border-[#232323] transition-colors cursor-pointer"
            >
              Return to opening page
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export function AboutSection({
  data,
  onNavigate,
}: {
  data: MemorialArchiveData;
  onNavigate: (section: SectionId) => void;
}) {
  const { config } = data;
  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-3xl mx-auto px-4 sm:px-5 md:px-10 py-12 md:py-22 space-y-12">
        <div className="space-y-3 border-b border-[#D8D1C6] pb-8">
          <p className="text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">About this memorial</p>
          <h1 className="font-serif text-[clamp(2.4rem,4.4vw,3.75rem)] leading-[1.06]">
            Purpose, Privacy & Stewardship
          </h1>
        </div>

        <div className="space-y-4">
          <h2 className="font-serif text-3xl">Why this archive exists</h2>
          <p className="editorial-prose text-[15px] text-[#4A4640] whitespace-pre-line">
            {config.aboutPurpose}
          </p>
        </div>

        <div className="space-y-4 border-t border-[#DED7CA] pt-8">
          <h2 className="font-serif text-3xl">Contributors & moderation</h2>
          <p className="editorial-prose text-[15px] text-[#4A4640] whitespace-pre-line">
            {config.contributorsNote}
          </p>
        </div>

        <div className="space-y-4 border-t border-[#DED7CA] pt-8">
          <h2 className="font-serif text-3xl">Privacy & consent commitments</h2>
          <ul className="space-y-2.5 text-sm text-[#4A4640] leading-relaxed list-disc pl-5">
            <li>No visitor account is required to browse approved public stories and photographs.</li>
            <li>Every memory, recording, quilt patch, plant dedication, and table story enters moderation first.</li>
            <li>Private submissions, volunteer contact details, and consent logs are strictly restricted to verified administrators.</li>
            <li>Microphones are never activated automatically; voice recording begins only on explicit visitor action.</li>
            <li>No fictional biography, personality trait, or generated memory is invented for the person remembered.</li>
          </ul>
        </div>

        <div className="pt-8 border-t border-[#D8D1C6] flex flex-wrap gap-4">
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="px-6 py-3 bg-[#232323] text-[#F5F1E9] text-sm hover:bg-[#3A3834] cursor-pointer"
          >
            Administrator Dashboard
          </button>
          <button
            type="button"
            onClick={() => onNavigate('memories')}
            className="px-5 py-3 border border-[#B8B3AA] text-sm hover:border-[#232323] cursor-pointer"
          >
            Browse public archive
          </button>
        </div>
      </section>
    </div>
  );
}
