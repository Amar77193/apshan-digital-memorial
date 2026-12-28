import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Grid2X2, Link2, Mic, Sprout, UtensilsCrossed, X } from 'lucide-react';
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
    id: 'drive',
    title: 'Upload Your Memory',
    description: 'Select photographs, videos, audio, or documents directly from your phone or computer for admin review.',
    icon: Link2,
  },
  {
    id: 'memory',
    title: 'Write a memory',
    description: 'Answer a prompt in writing, or attach a photograph, clip, or short note.',
    icon: BookOpen,
  },
  {
    id: 'voice',
    title: 'Record or share a voice',
    description: 'Leave a spoken memory in the listening room with preview and consent.',
    icon: Mic,
  },
  {
    id: 'quilt',
    title: 'Add a patch to the quilt',
    description: 'Pick an open square and add a word, sketch, photograph, or short line.',
    icon: Grid2X2,
  },
  {
    id: 'garden',
    title: 'Dedicate a plant or tree',
    description: 'Place a dedicated plant on the garden grounds alongside your note.',
    icon: Sprout,
  },
  {
    id: 'table',
    title: 'Leave a story at the table',
    description: 'Add a note about a shared meal, inside joke, gratitude, or words left unsaid.',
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
          className="fixed inset-0 z-50 bg-[#181816]/65 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 md:p-6"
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
            <div className="relative px-4 sm:px-6 md:px-9 py-5 sm:py-6 border-b border-[#D8D1C6] flex items-center sm:items-start justify-center sm:justify-between gap-3 text-center sm:text-left">
              <div className="min-w-0 px-6 sm:px-0">
                <h2 className="font-serif text-2xl sm:text-3xl leading-tight">Add to the archive</h2>
                <p className="text-sm text-[#5E584F] mt-1 max-w-md mx-auto sm:mx-0">
                  Every submission asks for explicit consent and is reviewed before appearing publicly.
                </p>
              </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close contribute dialog"
                  className="absolute top-2.5 right-2.5 sm:static min-w-[28px] min-h-[28px] sm:min-w-[44px] sm:min-h-[44px] flex items-center justify-center shrink-0 hover:bg-[#E9E1D5] transition-colors cursor-pointer"
                >
                  <X className="w-[14px] h-[14px] sm:w-5 sm:h-5" strokeWidth={1.5} />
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
                      className="w-full px-4 sm:px-6 md:px-9 py-3.5 sm:py-5 text-center sm:text-left flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-5 hover:bg-[#EFE9DE] transition-colors cursor-pointer group"
                    >
                      <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 flex items-center justify-center border border-[#D8D1C6] bg-[#FAF7F2] text-[#617565] group-hover:border-[#617565] transition-colors mt-0.5">
                        <Icon className="w-4 h-4" strokeWidth={1.6} />
                      </div>
                      <div className="min-w-0 flex-1 w-full">
                        <div className="font-serif text-[12.5px] sm:text-2xl text-[#232323] leading-snug">{choice.title}</div>
                        <p className="text-[9.5px] sm:text-sm text-[#5E584F] mt-0.5 leading-snug sm:leading-relaxed max-w-sm mx-auto sm:mx-0">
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
