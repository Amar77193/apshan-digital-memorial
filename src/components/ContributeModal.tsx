import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Grid2X2, Mic, Sprout, UtensilsCrossed, X } from 'lucide-react';
import type { ContributionTarget } from '../types/memorial';

interface ContributeModalProps {
  open: boolean;
  onClose: () => void;
  onChoose: (target: ContributionTarget) => void;
}

const CHOICES: {
  id: ContributionTarget;
  title: string;
  description: string;
  icon: typeof BookOpen;
}[] = [
  {
    id: 'memory',
    title: 'Write a memory',
    description: 'Answer a reflection prompt with words, a photograph, video, or note.',
    icon: BookOpen,
  },
  {
    id: 'voice',
    title: 'Record or share a voice',
    description: 'Speak a story into the listening room with microphone preview and consent.',
    icon: Mic,
  },
  {
    id: 'quilt',
    title: 'Add a patch to the quilt',
    description: 'Select an open square and compose a word, texture, illustration, or photo tile.',
    icon: Grid2X2,
  },
  {
    id: 'garden',
    title: 'Dedicate a plant or tree',
    description: 'Place a living symbol in the remembrance garden paired with a dedication.',
    icon: Sprout,
  },
  {
    id: 'table',
    title: 'Leave a story at the table',
    description: 'Share a conversation, laughter, gratitude, or words left unsaid.',
    icon: UtensilsCrossed,
  },
];

export function ContributeModal({ open, onClose, onChoose }: ContributeModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-[#181816]/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 md:p-6"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-[#F5F1E9] border border-[#D8D1C6] text-[#232323] max-h-[92dvh] overflow-y-auto touch-scroll pb-safe"
          >
            <div className="px-4 sm:px-6 md:px-9 py-5 sm:py-6 border-b border-[#D8D1C6] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-serif text-2xl sm:text-3xl leading-tight">Contribute to the archive</h2>
                <p className="text-sm text-[#5E584F] mt-1">
                  Every contribution asks for explicit consent and awaits moderation before public display.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close contribute dialog"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 hover:bg-[#E9E1D5] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={1.5} />
              </button>
            </div>
            <div className="divide-y divide-[#E4DDD1]">
              {CHOICES.map((choice) => {
                const Icon = choice.icon;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => onChoose(choice.id)}
                    className="w-full px-4 sm:px-6 md:px-9 py-4 sm:py-5 text-left flex items-start gap-4 sm:gap-5 hover:bg-[#EFE9DE] transition-colors cursor-pointer group"
                  >
                    <div className="w-10 h-10 shrink-0 flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#617565] group-hover:border-[#617565] transition-colors mt-0.5">
                      <Icon className="w-4 h-4" strokeWidth={1.6} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-serif text-xl sm:text-2xl text-[#232323] leading-snug">{choice.title}</div>
                      <p className="text-sm text-[#5E584F] mt-0.5 leading-relaxed">
                        {choice.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
