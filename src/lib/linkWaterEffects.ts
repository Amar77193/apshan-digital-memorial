import type { SectionId } from '../types/memorial';

export type LinkWaterEffectType =
  | 'photo-frame'
  | 'river-line'
  | 'water-lens'
  | 'chat-bubbles'
  | 'word-reflection'
  | 'sound-ripples'
  | 'lotus-petal'
  | 'clock-dial';

export const LINK_WATER_EFFECT_MAP: Partial<Record<SectionId, LinkWaterEffectType>> = {
  wall: 'photo-frame',
  timeline: 'river-line',
  search: 'water-lens',
  conversations: 'chat-bubbles',
  media: 'word-reflection',
  voices: 'sound-ripples',
  garden: 'lotus-petal',
  time: 'clock-dial',
};

/**
 * Resolve the unique calm water micro-interaction for a given navbar section ID.
 * Returns null for links without a custom touch.
 */
export function getLinkWaterEffect(sectionId: SectionId): LinkWaterEffectType | null {
  return LINK_WATER_EFFECT_MAP[sectionId] ?? null;
}

/**
 * Compute an individual effect duration guaranteed to stay strictly under 900ms.
 */
export function computeLinkEffectDurationMs(baseMs: number, speed = 1): number {
  const safeSpeed = Math.max(0.5, Number.isFinite(speed) ? speed : 1);
  return Math.min(890, Math.max(300, Math.round(baseMs / safeSpeed)));
}
