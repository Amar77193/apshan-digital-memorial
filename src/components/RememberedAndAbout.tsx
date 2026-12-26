import { ArchiveImage } from './ArchiveImage';
import { ARCHIVE_IMAGES } from '../lib/assets';
import { QUILT_TEXTURES } from '../lib/defaults';
import { formatContributor } from '../lib/memorialService';
import { parseMemoryEntry } from '../lib/personalMemoryMeta';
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
      <section className="max-w-[1160px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12 md:py-22 space-y-9 sm:space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[4/3] border border-[#D8D1C6] bg-[#E9E1D5] overflow-hidden">
              <ArchiveImage
                src={config.portraitUrl || ARCHIVE_IMAGES.heroLight}
                alt={config.personFullName}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7 space-y-3 sm:space-y-5 text-center lg:text-left">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              A life remembered · <span className="tabular-nums">{config.lifeDatesLabel}</span>
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.8rem)] leading-[1.06]">
              {config.personFullName}
            </h1>
            <p className="editorial-prose text-[10px] sm:text-[15px] text-[#4A4640] whitespace-pre-line mx-auto lg:mx-0">
              {config.biography}
            </p>
          </div>
        </div>

        {featuredPhotos.length > 0 && (
          <div className="space-y-4 sm:space-y-6">
            <h2 className="font-serif text-[12px] sm:text-3xl border-b border-[#D8D1C6] pb-2.5 sm:pb-3 text-center sm:text-left">Photographs kept</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              {featuredPhotos.map((p) => (
                <figure key={p.id} className="space-y-2 text-center sm:text-left">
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
          <div className="space-y-4 sm:space-y-6">
            <h2 className="font-serif text-[12px] sm:text-3xl border-b border-[#D8D1C6] pb-2.5 sm:pb-3 text-center sm:text-left">Accounts from others</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {featuredMemories.map((m) => (
                <article key={m.id} className="border border-[#D8D1C6] bg-[#FAF7F2] p-4 sm:p-6 space-y-2.5 sm:space-y-3 text-center sm:text-left">
                  <h3 className="font-serif text-[11px] sm:text-2xl">{m.title}</h3>
                  <p className="text-[9.5px] sm:text-sm text-[#4A4640] leading-relaxed line-clamp-5">{parseMemoryEntry(m).cleanBody}</p>
                  <p className="text-xs text-[#685545] pt-2 border-t border-[#E4DDD1]">
                    {formatContributor(m.contributorName, m.isAnonymous)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        )}

        {featuredAudio && (
          <div className="border border-[#D8D1C6] bg-[#181816] text-[#F5F1E9] p-4 sm:p-7 space-y-3 sm:space-y-4 text-center sm:text-left">
            <p className="text-[11px] sm:text-xs text-[#C9BEA9]">Featured voice memory · {formatContributor(featuredAudio.contributorName, featuredAudio.isAnonymous)}</p>
            <h3 className="font-serif text-[12px] sm:text-3xl">{featuredAudio.title}</h3>
            {featuredAudio.audioUrl && (
              <audio src={featuredAudio.audioUrl} controls className="w-full" />
            )}
          </div>
        )}

        {quiltPreview.length > 0 && (
          <div className="space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row items-center sm:items-end justify-center sm:justify-between gap-2 text-center sm:text-left border-b border-[#D8D1C6] pb-2.5 sm:pb-3">
              <h2 className="font-serif text-[12px] sm:text-3xl">From the collective quilt</h2>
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
      <section className="max-w-3xl mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-12 md:py-22 space-y-7 sm:space-y-12">
        <div className="space-y-2 sm:space-y-3 border-b border-[#D8D1C6] pb-5 sm:pb-8 text-center sm:text-left">
          <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">About this memorial</p>
          <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
            Purpose, Privacy & Care
          </h1>
        </div>

        <div className="space-y-3 sm:space-y-4 text-center sm:text-left">
          <h2 className="font-serif text-[12px] sm:text-3xl">What this archive is for</h2>
          <p className="editorial-prose text-[10px] sm:text-[15px] text-[#4A4640] whitespace-pre-line mx-auto sm:mx-0">
            {config.aboutPurpose}
          </p>
        </div>

        <div className="space-y-3 sm:space-y-4 border-t border-[#DED7CA] pt-6 sm:pt-8 text-center sm:text-left">
          <h2 className="font-serif text-[12px] sm:text-3xl">Contributors & moderation</h2>
          <p className="editorial-prose text-[10px] sm:text-[15px] text-[#4A4640] whitespace-pre-line mx-auto sm:mx-0">
            {config.contributorsNote}
          </p>
        </div>

        <div className="space-y-3 sm:space-y-4 border-t border-[#DED7CA] pt-6 sm:pt-8 text-center sm:text-left">
          <h2 className="font-serif text-[12px] sm:text-3xl">Privacy & consent commitments</h2>
          <ul className="space-y-2.5 text-sm text-[#4A4640] leading-relaxed list-disc pl-5 text-left max-w-md mx-auto sm:max-w-none sm:mx-0">
            <li>No visitor account is required to browse approved public stories and photographs.</li>
            <li>Every memory, recording, quilt patch, plant dedication, and table story enters moderation first.</li>
            <li>Private submissions, volunteer contact details, and consent logs are strictly restricted to verified administrators.</li>
            <li>Microphones are never activated automatically; voice recording begins only on explicit visitor action.</li>
            <li>No biographical detail, date, trait, or conversation is ever invented or filled in from guesswork.</li>
          </ul>
        </div>

        <div className="pt-8 border-t border-[#D8D1C6] flex flex-wrap justify-center sm:justify-start gap-4">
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
