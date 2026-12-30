import assert from 'node:assert/strict';
import test from 'node:test';
import { DAWN_MARGIN_PETALS, selectFloatingGardenFlowers } from './dawnBackdrop.ts';
import type { GardenPlant } from '../types/memorial.ts';

function makePlant(overrides: Partial<GardenPlant> & { id: string }): GardenPlant {
  return {
    species: 'marigold',
    posX: 0,
    posY: 0,
    dedication: 'In remembrance',
    memoryText: '',
    contributorName: 'Visitor',
    isAnonymous: false,
    photoUrl: '',
    plantingDate: '2026-01-01',
    status: 'approved',
    isPrivate: false,
    consentGiven: true,
    ...overrides,
  };
}

test('selectFloatingGardenFlowers filters to public approved flowers and caps at 10', () => {
  const plants: GardenPlant[] = [
    makePlant({ id: 'priv', isPrivate: true }),
    makePlant({ id: 'pend', status: 'pending' }),
    ...Array.from({ length: 14 }, (_, i) =>
      makePlant({ id: `ok-${i}`, colorHex: i % 2 === 0 ? '#E8B8BE' : undefined }),
    ),
  ];

  const selected = selectFloatingGardenFlowers(plants, 10);
  assert.equal(selected.length, 10);
  assert.ok(selected.every((f) => f.id.startsWith('ok-')));
  assert.ok(selected.every((f) => f.leftPct >= 8 && f.leftPct <= 92));
});

test('selectFloatingGardenFlowers returns empty array when no public approved flowers exist', () => {
  assert.deepEqual(selectFloatingGardenFlowers([], 10), []);
  assert.deepEqual(selectFloatingGardenFlowers([makePlant({ id: 'p', isPrivate: true })], 10), []);
});

test('DAWN_MARGIN_PETALS has max 6 desktop and exactly 2 mobile petals', () => {
  assert.equal(DAWN_MARGIN_PETALS.length, 6);
  assert.equal(DAWN_MARGIN_PETALS.filter((p) => p.mobileVisible).length, 2);
});
