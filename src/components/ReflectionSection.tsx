import { motion } from 'framer-motion';
import type { ReflectionPassage, SectionId } from '../types/memorial';

interface ReflectionSectionProps {
  passages: ReflectionPassage[];
  onNavigate: (section: SectionId) => void;
}

export function ReflectionSection({ passages, onNavigate }: ReflectionSectionProps) {
  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-3xl mx-auto px-3.5 sm:px-5 md:px-10 pt-8 pb-7 sm:pt-16 sm:pb-14 border-b border-[#D8D1C6] text-center space-y-2.5 sm:space-y-4">
        <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
          Section 08 · Editorial reflection
        </p>
        <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.9rem)] leading-[1.06]">
          A Reflection on Human Life
        </h1>
        <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
          Short passages on ordinary time, the shape of a life, and what remains with the people left behind.
        </p>
      </section>

      <section className="max-w-2xl mx-auto px-4 sm:px-5 md:px-10 py-9 sm:py-16 md:py-24 space-y-10 sm:space-y-20">
        {passages.map((passage, idx) => (
          <motion.article
            key={passage.id}
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-3.5 sm:space-y-6 text-center sm:text-left"
          >
            <div className="text-[11px] sm:text-xs text-[#8B7460] tabular-nums">
              0{idx + 1} · {passage.title}
            </div>
            <p className="font-serif text-[1.125rem] sm:text-xl md:text-[25px] leading-[1.6] sm:leading-[1.65] text-[#232323] whitespace-pre-line">
              {passage.body}
            </p>
            {passage.pauseNote && (
              <p className="font-serif italic text-sm text-[#6E5B4A] pt-4 border-t border-[#DED7CA]">
                {passage.pauseNote}
              </p>
            )}
          </motion.article>
        ))}

        <div className="pt-10 border-t border-[#D8D1C6] flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('remembered')}
            className="px-6 py-3 bg-[#232323] text-[#F5F1E9] text-sm hover:bg-[#3A3834] transition-colors cursor-pointer"
          >
            Continue to A Life Remembered
          </button>
          <button
            type="button"
            onClick={() => onNavigate('legacy')}
            className="px-5 py-3 border border-[#B8B3AA] text-sm hover:border-[#232323] transition-colors cursor-pointer"
          >
            Explore The Legacy Project
          </button>
        </div>
      </section>
    </div>
  );
}
