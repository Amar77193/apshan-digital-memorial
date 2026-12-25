import { useEffect, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import {
  hasDecidedGpsPromptThisSession,
  hasLoggedVisitThisSession,
  markGpsPromptDecidedThisSession,
  markVisitLoggedThisSession,
  queryGpsPermissionState,
  recordVisitorLog,
  requestBrowserGps,
} from '../lib/visitorLogService';
import type { SectionId } from '../types/memorial';

interface VisitorLocationPromptProps {
  activeSection: SectionId;
}

export function VisitorLocationPrompt({ activeSection }: VisitorLocationPromptProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const writeStartedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      const perm = await queryGpsPermissionState();
      if (cancelled) return;

      // Always record the visit immediately (IP, country, timestamp) if not yet saved this session.
      // Only mark the session as logged AFTER Firestore confirms the write succeeded.
      if (perm === 'granted') {
        if (!hasLoggedVisitThisSession() && !writeStartedRef.current) {
          writeStartedRef.current = true;
          const gps = await requestBrowserGps(8000);
          const ok = await recordVisitorLog({
            eventType: 'visit',
            gps,
            activeSection,
          });
          if (ok) markVisitLoggedThisSession();
          else writeStartedRef.current = false;
        }
        markGpsPromptDecidedThisSession();
        return;
      }

      if (!hasLoggedVisitThisSession() && !writeStartedRef.current) {
        writeStartedRef.current = true;
        void recordVisitorLog({
          eventType: 'visit',
          gps: {
            status: perm === 'denied' ? 'denied' : perm === 'unsupported' ? 'unavailable' : 'skipped',
            hasGps: false,
            lat: 0,
            lng: 0,
            accuracy: 0,
          },
          activeSection,
        }).then((ok) => {
          if (ok) markVisitLoggedThisSession();
          else writeStartedRef.current = false;
        });
      }

      // Show a clean location popup immediately on arrival so the browser GPS prompt triggers from a user click.
      if (!hasDecidedGpsPromptThisSession() && perm !== 'unsupported') {
        setOpen(true);
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
    // Run once per session arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAllowGps = async () => {
    // Hide the dialog immediately while the browser prompt / GPS turns on.
    setBusy(true);
    setGpsError('');
    setOpen(false);

    const gps = await requestBrowserGps(12_000);
    setBusy(false);

    if (gps.hasGps) {
      markGpsPromptDecidedThisSession();
      const ok = await recordVisitorLog({
        eventType: 'gps_granted',
        gps,
        activeSection,
      });
      if (ok) markVisitLoggedThisSession();
      return;
    }

    // Reopen only when explicitly needed so the user sees how to proceed or dismiss.
    if (gps.status === 'denied') {
      markGpsPromptDecidedThisSession();
      setGpsError(
        'Location is blocked in your browser. Turn on location in your browser/phone settings, then tap Retry.',
      );
      setOpen(true);
    } else {
      setGpsError(
        'GPS appears to be turned off or unavailable. Please turn on device location and tap Retry.',
      );
      setOpen(true);
    }
  };

  const handleSkip = () => {
    markGpsPromptDecidedThisSession();
    setGpsError('');
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="visitor-gps-title"
      className="fixed inset-0 z-50 bg-[#1B1A17]/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center px-3 pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4"
    >
      <div className="w-full max-w-[min(92vw,390px)] bg-[#FAF7F2] border border-[#D8D1C6] shadow-2xl px-5 py-6 sm:p-6 space-y-5 relative text-center rounded-sm sm:rounded-none">
        <button
          type="button"
          onClick={handleSkip}
          disabled={busy}
          aria-label="Close location prompt"
          className="absolute top-2 right-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#77736C] hover:text-[#232323] cursor-pointer disabled:opacity-40"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-11 h-11 mx-auto bg-[#EBF1EB] border border-[#617565]/40 flex items-center justify-center text-[#445648]">
          <MapPin className="w-5 h-5" strokeWidth={1.6} />
        </div>

        <div className="space-y-2 px-1">
          <h2 id="visitor-gps-title" className="font-serif text-[1.65rem] sm:text-2xl leading-tight text-[#232323]">
            {gpsError ? 'Turn On Location' : 'Where His Story Travels'}
          </h2>
          <p className="text-[13.5px] sm:text-xs text-[#5E584F] leading-relaxed">
            {gpsError
              ? gpsError
              : "Help us remember how far Apshan's story travels by telling us where you are from."}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleAllowGps}
            disabled={busy}
            className="w-full min-h-[48px] px-4 py-3 bg-[#232323] text-[#F5F1E9] text-sm sm:text-xs font-medium tracking-[0.01em] hover:bg-[#3A3834] active:bg-[#181816] cursor-pointer disabled:opacity-50"
          >
            {gpsError ? 'Retry Location' : 'Share Location'}
          </button>
          <button
            type="button"
            onClick={handleSkip}
            disabled={busy}
            className="w-full min-h-[44px] px-4 py-2.5 bg-[#FFFFFF] border border-[#D8D1C6] text-[#5E584F] text-sm sm:text-xs hover:border-[#232323] cursor-pointer disabled:opacity-50"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
