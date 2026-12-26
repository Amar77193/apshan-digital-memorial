import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { ArchiveImage } from './ArchiveImage';
import { submitVolunteerForm } from '../lib/memorialService';
import type { LegacyInitiative, VolunteerSubmissionType } from '../types/memorial';

interface LegacySectionProps {
  initiatives: LegacyInitiative[];
}

const SUBMISSION_TYPE_LABELS: Record<VolunteerSubmissionType, string> = {
  volunteer: 'Volunteer for this activity',
  interest: 'Express interest',
  suggestion: 'Suggest a new initiative',
  completion: 'Share a completion photograph',
};

export function LegacySection({ initiatives }: LegacySectionProps) {
  const [modalState, setModalState] = useState<{
    initiativeId: string;
    initiativeTitle: string;
    type: VolunteerSubmissionType;
  } | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const openModal = (initiativeId: string, initiativeTitle: string, type: VolunteerSubmissionType) => {
    setModalState({ initiativeId, initiativeTitle, type });
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalState) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (!name.trim() || !message.trim()) {
      setErrorMsg('Please enter your name and message.');
      return;
    }
    if (!consentGiven) {
      setErrorMsg('Please confirm consent before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      await submitVolunteerForm({
        initiativeId: modalState.initiativeId,
        submissionType: modalState.type,
        name,
        email,
        message,
        photoUrl,
        consentGiven,
      });
      setSuccessMsg(
        'Received privately by the memorial administrator. Your contact details are never displayed publicly.',
      );
      setName('');
      setEmail('');
      setMessage('');
      setPhotoUrl('');
      setConsentGiven(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F5F1E9] text-[#232323] min-h-screen">
      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 pt-7 pb-6 sm:pt-12 sm:pb-12 border-b border-[#D8D1C6]">
        <div className="flex flex-col lg:flex-row items-center lg:items-end justify-between gap-4 sm:gap-6 text-center lg:text-left">
          <div className="space-y-2 sm:space-y-3 max-w-2xl mx-auto lg:mx-0">
            <p className="text-[11px] sm:text-xs text-[#6E5B4A] tracking-[0.14em] uppercase">
              Section 06 · Community action
            </p>
            <h1 className="font-serif text-[15px] sm:text-[clamp(2.1rem,4.4vw,3.75rem)] leading-[1.06]">
              The Legacy Project
            </h1>
            <p className="font-serif italic text-[1rem] sm:text-xl text-[#685545]">
              Practical efforts organized by friends and community in his name.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openModal('general', 'New Legacy Suggestion', 'suggestion')}
            className="px-5 min-h-[26px] sm:min-h-[44px] py-2.5 sm:px-6 sm:py-3 bg-[#232323] text-[#F5F1E9] text-sm font-medium hover:bg-[#3A3834] self-center lg:self-auto whitespace-nowrap cursor-pointer"
          >
            Suggest an initiative
          </button>
        </div>
        <p className="text-[11px] sm:text-xs text-[#6B645A] mt-4 sm:mt-6 text-center lg:text-left">
          This platform coordinates volunteers and community suggestions only. No online payment or donation collection is enabled.
        </p>
      </section>

      <section className="max-w-[1320px] mx-auto px-3.5 sm:px-5 md:px-10 py-7 sm:py-14">
        {initiatives.length === 0 ? (
          <div className="border border-[#D8D1C6] bg-[#FAF7F2] p-5 sm:p-10 md:p-14 text-center space-y-3 sm:space-y-4">
            <h2 className="font-serif text-[12px] sm:text-3xl">No active initiatives listed yet</h2>
            <p className="text-[9.5px] sm:text-sm text-[#5E584F] max-w-xl mx-auto leading-relaxed">
              Plantings, book drives, student support, or neighborhood efforts appear here once confirmed. Visitors can still propose ideas privately.
            </p>
            <button
              type="button"
              onClick={() => openModal('general', 'New Legacy Suggestion', 'suggestion')}
              className="px-5 min-h-[26px] sm:min-h-[44px] py-2.5 border border-[#B8B3AA] text-sm hover:border-[#232323] cursor-pointer"
            >
              Submit a community suggestion
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-8">
            {initiatives.map((item) => (
              <article key={item.id} className="border border-[#D8D1C6] bg-[#FAF7F2] flex flex-col">
                {item.photoUrl && (
                  <div className="aspect-[16/9] overflow-hidden border-b border-[#E4DDD1] bg-[#E9E1D5]">
                    <ArchiveImage src={item.photoUrl} alt={item.title} className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="p-4 sm:p-7 space-y-3 sm:space-y-4 flex-1 flex flex-col justify-between text-center sm:text-left">
                  <div className="space-y-2.5 sm:space-y-3">
                    <div className="text-[11px] sm:text-xs text-[#6E5B4A] tabular-nums">
                      {item.category} · {item.statusLabel}
                      {item.plannedDate ? ` · ${item.plannedDate}` : ''}
                    </div>
                    <h2 className="font-serif text-[12px] sm:text-3xl text-[#232323] leading-tight">{item.title}</h2>
                    {item.purpose && (
                      <p className="font-serif italic text-base text-[#685545]">{item.purpose}</p>
                    )}
                    <p className="text-sm text-[#4A4640] leading-relaxed whitespace-pre-line">
                      {item.description}
                    </p>
                    {item.location && (
                      <p className="text-xs text-[#635D54]">Location: {item.location}</p>
                    )}

                    <div className="space-y-1.5 pt-2">
                      <div className="flex justify-between text-xs text-[#5E584F] tabular-nums">
                        <span>Progress</span>
                        <span>{item.progressPercent}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-[#E4DDD1] overflow-hidden">
                        <div
                          style={{ width: `${Math.max(0, Math.min(100, item.progressPercent))}%` }}
                          className="h-full bg-[#617565] transition-all duration-500"
                        />
                      </div>
                    </div>

                    {item.completedActivities && (
                      <p className="text-xs text-[#445648] pt-2 border-t border-[#E4DDD1]">
                        Completed: {item.completedActivities}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-5">
                    <button
                      type="button"
                      onClick={() => openModal(item.id, item.title, 'volunteer')}
                      className="px-4 py-2 bg-[#445648] text-[#F5F1E9] text-xs font-medium hover:bg-[#354539] cursor-pointer"
                    >
                      Volunteer
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal(item.id, item.title, 'interest')}
                      className="px-4 py-2 border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer"
                    >
                      Register interest
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal(item.id, item.title, 'completion')}
                      className="px-4 py-2 border border-[#B8B3AA] text-xs hover:border-[#232323] cursor-pointer"
                    >
                      Share completion photo
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <AnimatePresence>
        {modalState && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModalState(null)}
            className="fixed inset-0 z-50 bg-[#181816]/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-[#F5F1E9] border border-[#D8D1C6] max-h-[92dvh] overflow-y-auto touch-scroll pb-safe"
            >
              <div className="relative px-10 sm:px-6 py-4 sm:py-5 border-b border-[#D8D1C6] flex items-start justify-center sm:justify-between gap-3 text-center sm:text-left">
                <div className="min-w-0">
                  <p className="text-xs text-[#6E5B4A]">{SUBMISSION_TYPE_LABELS[modalState.type]}</p>
                  <h3 className="font-serif text-xl sm:text-2xl mt-0.5 break-words">{modalState.initiativeTitle}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setModalState(null)}
                  aria-label="Close legacy form"
                  className="absolute right-3 top-3 sm:static min-w-[26px] sm:min-w-[44px] min-h-[26px] sm:min-h-[44px] flex items-center justify-center shrink-0 hover:bg-[#E9E1D5] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Your name *</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    maxLength={120}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Email (kept private, administrator only)</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={200}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="block space-y-1 text-xs text-[#5E584F]">
                  <span>Message *</span>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    required
                    rows={4}
                    maxLength={2000}
                    className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                  />
                </label>
                {modalState.type === 'completion' && (
                  <label className="block space-y-1 text-xs text-[#5E584F]">
                    <span>Completion photograph URL (https://)</span>
                    <input
                      value={photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                      maxLength={500}
                      placeholder="https://..."
                      className="w-full bg-[#FAF7F2] border border-[#D8D1C6] px-3.5 py-2.5 text-sm"
                    />
                  </label>
                )}
                <label className="flex items-start gap-2.5 text-xs pt-2 border-t border-[#D8D1C6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentGiven}
                    onChange={(e) => setConsentGiven(e.target.checked)}
                    className="mt-0.5 accent-[#617565]"
                  />
                  <span>
                    I consent to sharing this submission privately with the memorial administrators for coordination.
                  </span>
                </label>
                {errorMsg && <p className="text-xs text-[#8C2D19]">{errorMsg}</p>}
                {successMsg && <p className="text-xs text-[#3C5741]">{successMsg}</p>}
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 bg-[#232323] text-[#F5F1E9] text-sm font-medium hover:bg-[#3A3834] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Sending...' : 'Submit privately'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
