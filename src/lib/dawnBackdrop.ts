import type { GardenPlant } from '../types/memorial';

export interface FloatingGardenFlower {
  id: string;
  species: string;
  color: string;
  leftPct: number;
  bottomPx: number;
  scale: number;
  durationSec: number;
  delaySec: number;
}

const DEFAULT_FLOWER_COLORS: Record<string, string> = {
  rose: '#C98F96',
  marigold: '#D8A262',
  chrysanthemum: '#E9DFCF',
  cosmos: '#DFB6C0',
  zinnia: '#CF8A7E',
  pansy: '#A79BBF',
  wildflower: '#E7CFC9',
  sage: '#9EB3A9',
  fern: '#8CA397',
  olive: '#99A694',
};

const SAFE_HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;

/**
 * Select up to `maxCount` (default 10) real public, approved memorial garden flowers
 * for the calm dawn water horizon. Never invents fake flowers when none exist.
 */
export function selectFloatingGardenFlowers(
  plants: GardenPlant[] | undefined,
  maxCount = 10,
): FloatingGardenFlower[] {
  if (!Array.isArray(plants) || plants.length === 0 || maxCount <= 0) {
    return [];
  }

  const publicApproved = plants.filter(
    (p) => p && !p.isPrivate && p.status === 'approved',
  );

  // Prefer flower-like entries first if mixed with trees/bushes
  const prioritized = [...publicApproved].sort((a, b) => {
    const aIsTree = /tree|pine|oak|cedar|willow|cherry/i.test(String(a.species || ''));
    const bIsTree = /tree|pine|oak|cedar|willow|cherry/i.test(String(b.species || ''));
    return Number(aIsTree) - Number(bIsTree);
  });

  const picked = prioritized.slice(0, maxCount);
  const count = picked.length;

  return picked.map((plant, idx) => {
    const rawColor = plant.colorHex?.trim();
    const speciesKey = String(plant.species || '').toLowerCase();
    const color =
      rawColor && SAFE_HEX_COLOR.test(rawColor)
        ? rawColor
        : DEFAULT_FLOWER_COLORS[speciesKey] || '#E7CFC9';

    // Distribute gracefully across the still water width (10%..90%)
    const slot = count === 1 ? 0.5 : idx / (count - 1);
    const jitter = (((idx * 37) % 11) - 5) * 0.45;
    const leftPct = Number(Math.min(92, Math.max(8, 10 + slot * 80 + jitter)).toFixed(1));
    const bottomPx = 12 + ((idx * 13) % 24);
    const scale = Number((0.86 + ((idx * 7) % 4) * 0.08).toFixed(2));
    const durationSec = 8.5 + (idx % 4) * 1.4;
    const delaySec = Number(((idx * 1.3) % 5).toFixed(1));

    return {
      id: plant.id,
      species: speciesKey,
      color,
      leftPct,
      bottomPx,
      scale,
      durationSec,
      delaySec,
    };
  });
}

export interface DawnPetalSpec {
  id: string;
  side: 'left' | 'right';
  offsetPct: number;
  mobileVisible: boolean;
  durationSec: number;
  delaySec: number;
  color: string;
  sizePx: number;
}

/**
 * Side-margin drifting flower petals: max 6 on desktop, max 2 on mobile.
 */
export const DAWN_MARGIN_PETALS: readonly DawnPetalSpec[] = [
  { id: 'p1', side: 'left', offsetPct: 3.5, mobileVisible: true, durationSec: 22, delaySec: 0, color: '#E8CBC5', sizePx: 8 },
  { id: 'p2', side: 'right', offsetPct: 4.5, mobileVisible: true, durationSec: 25, delaySec: 6.5, color: '#F1DEC8', sizePx: 7.5 },
  { id: 'p3', side: 'left', offsetPct: 7.5, mobileVisible: false, durationSec: 28, delaySec: 11, color: '#F0E6DB', sizePx: 7 },
  { id: 'p4', side: 'right', offsetPct: 8, mobileVisible: false, durationSec: 24, delaySec: 3, color: '#D7E3DF', sizePx: 8.5 },
  { id: 'p5', side: 'left', offsetPct: 1.8, mobileVisible: false, durationSec: 26, delaySec: 15, color: '#E4C2BE', sizePx: 6.5 },
  { id: 'p6', side: 'right', offsetPct: 2.2, mobileVisible: false, durationSec: 29, delaySec: 18.5, color: '#EEDCC6', sizePx: 7.5 },
];
