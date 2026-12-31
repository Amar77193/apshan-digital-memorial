import type { CloseFriendGatePublic } from '../types/accessGate';
import type { LifeChapter, LifeEvent } from '../types/memorial';
import {
  computeTimelineBlurLockCore,
  type TimelineBlurLockState,
} from './timelineLockCore';

export type { TimelineBlurLockState };

/**
 * Computes which timeline events and chapters fall up to (and including) the
 * "completed higher education" milestone so only that earlier portion is blurred
 * while later milestones remain open and clear.
 */
export function computeTimelineBlurLock(
  events: LifeEvent[],
  chapters: LifeChapter[],
): TimelineBlurLockState {
  return computeTimelineBlurLockCore(events, chapters);
}

/**
 * Selects the active Close Friends gate used to unlock the blurred timeline section.
 * Prefers a timeline/education-specific gate, then a global/group gate, then the first active gate.
 */
export function pickTimelineUnlockGate(
  gates: CloseFriendGatePublic[],
): CloseFriendGatePublic | null {
  const active = gates.filter((g) => g.active);
  if (active.length === 0) return null;

  const timelineMatch = active.find((g) =>
    /\b(timeline|life\s*story|early\s*life|education|biography)\b/i.test(
      `${g.label} ${g.groupKey}`,
    ),
  );
  if (timelineMatch) return timelineMatch;

  const globalMatch = active.find((g) =>
    /\b(global|all|close\s*friends?)\b/i.test(`${g.label} ${g.groupKey}`),
  );
  if (globalMatch) return globalMatch;

  const groupMatch = active.find((g) => g.scope === 'group');
  if (groupMatch) return groupMatch;

  return active[0];
}
