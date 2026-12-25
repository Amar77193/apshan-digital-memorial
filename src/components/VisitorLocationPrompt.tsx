import { useEffect } from 'react';
import {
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
  useEffect(() => {
    let active = true;

    async function run() {
      if (hasLoggedVisitThisSession()) return;

      const perm = await queryGpsPermissionState();
      if (!active) return;

      if (perm === 'denied' || perm === 'unsupported') {
        markGpsPromptDecidedThisSession();
        markVisitLoggedThisSession();
        await recordVisitorLog({
          eventType: 'visit',
          gps: {
            status: perm === 'denied' ? 'denied' : 'unavailable',
            hasGps: false,
            lat: 0,
            lng: 0,
            accuracy: 0,
          },
          activeSection,
        });
        return;
      }

      // Trigger the native browser location prompt directly without an in-page modal.
      const gps = await requestBrowserGps(10_000);
      if (!active) return;
      markGpsPromptDecidedThisSession();
      markVisitLoggedThisSession();
      await recordVisitorLog({
        eventType: 'visit',
        gps,
        activeSection,
      });
    }

    void run();
    return () => {
      active = false;
    };
    // Run once per session arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
