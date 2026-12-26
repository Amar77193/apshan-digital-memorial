import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOWER_CATALOG,
  FLOWER_SPECIES_LIST,
  GARDEN_BEDS,
  QUIET_CORNER_BENCH,
  encodeLegacyGardenMeta,
  findSuggestedPlantingSpot,
  getRemainingPlantCooldownMs,
  groundHeightAt,
  isPointOnPath,
  isPointPlantable,
  parseGardenPlant,
  pathCenterZ,
  resolvePlantWorldPos,
  soilSurfaceHeightAt,
  worldToLegacyPercent,
} from './gardenCatalog';
import type { GardenPlant } from '../types/memorial';

function makePlant(overrides: Partial<GardenPlant> = {}): GardenPlant {
  return {
    id: 'p-1',
    species: 'rose',
    variety: 'crimson',
    colorHex: '#9E2A35',
    bedId: 'new-south',
    posX: 50,
    posY: 60,
    worldX: GARDEN_BEDS[2].centerX,
    worldZ: GARDEN_BEDS[2].centerZ,
    dedication: 'In quiet remembrance',
    memoryText: '',
    contributorName: '',
    isAnonymous: true,
    photoUrl: '',
    plantingDate: '2026-05-01',
    status: 'approved',
    isPrivate: false,
    consentGiven: true,
    ...overrides,
  };
}

describe('gardenCatalog', () => {
  it('defines all six requested flower species with natural varieties and mature widths', () => {
    assert.deepEqual(FLOWER_SPECIES_LIST, [
      'rose',
      'marigold',
      'chrysanthemum',
      'cosmos',
      'zinnia',
      'pansy',
    ]);
    for (const species of FLOWER_SPECIES_LIST) {
      const meta = FLOWER_CATALOG[species];
      assert.ok(meta.botanicalName.length > 0);
      assert.ok(meta.varieties.length >= 4);
      assert.ok(meta.matureHeightM > 0.2 && meta.matureHeightM < 1.2);
      assert.ok(meta.spacingRadiusM >= 0.25 && meta.spacingRadiusM <= 0.6);
    }
  });

  it('rejects planting on the walking path, on grass outside beds, and around the bench', () => {
    const pathPt = { x: 0, z: pathCenterZ(0) };
    assert.equal(isPointOnPath(pathPt.x, pathPt.z), true);
    assert.equal(isPointPlantable(pathPt.x, pathPt.z, 'cosmos', []).reason, 'on_path');

    const benchRes = isPointPlantable(QUIET_CORNER_BENCH.x, QUIET_CORNER_BENCH.z, 'pansy', []);
    assert.equal(benchRes.valid, false);
    assert.equal(benchRes.reason, 'near_bench');

    const outsideRes = isPointPlantable(-12, 9.5, 'marigold', []);
    assert.equal(outsideRes.valid, false);
    assert.equal(outsideRes.reason, 'outside_bed');
  });

  it('allows planting in prepared soil beds and blocks overlapping flowers', () => {
    const bed = GARDEN_BEDS.find((b) => b.id === 'new-south')!;
    const first = isPointPlantable(bed.centerX, bed.centerZ, 'rose', []);
    assert.equal(first.valid, true);
    assert.equal(first.zone, 'new_planting');

    const existing = [makePlant({ worldX: bed.centerX, worldZ: bed.centerZ, species: 'rose' })];
    const tooClose = isPointPlantable(bed.centerX + 0.2, bed.centerZ + 0.1, 'marigold', existing);
    assert.equal(tooClose.valid, false);
    assert.equal(tooClose.reason, 'too_close');

    const spaced = isPointPlantable(bed.centerX + 1.2, bed.centerZ, 'marigold', existing);
    assert.equal(spaced.valid, true);
  });

  it('keeps soil surface slightly raised above lawn terrain and maps world coordinates to Firestore legacy bounds', () => {
    const bed = GARDEN_BEDS[0];
    const groundY = groundHeightAt(bed.centerX, bed.centerZ);
    const soilY = soilSurfaceHeightAt(bed.centerX, bed.centerZ);
    assert.ok(soilY > groundY + 0.08);

    const pct = worldToLegacyPercent(bed.centerX, bed.centerZ);
    assert.ok(pct.posX >= 4 && pct.posX <= 96);
    assert.ok(pct.posY >= 12 && pct.posY <= 92);
  });

  it('resolves legacy plants without worldX/worldZ deterministically into valid beds', () => {
    const legacy = makePlant({
      id: 'legacy-olive-1',
      species: 'olive',
      worldX: undefined,
      worldZ: undefined,
      bedId: undefined,
      posX: 50,
      posY: 50,
    });
    const first = resolvePlantWorldPos(legacy);
    const second = resolvePlantWorldPos(legacy);
    assert.deepEqual(first, second);
    assert.equal(isPointOnPath(first.x, first.z), false);
  });

  it('suggests an open planting spot avoiding existing flowers and applies submit cooldown', () => {
    const bed = GARDEN_BEDS.find((b) => b.id === 'new-south')!;
    const existing = [makePlant({ worldX: bed.centerX, worldZ: bed.centerZ, species: 'rose' })];
    const spot = findSuggestedPlantingSpot('zinnia', existing);
    assert.equal(isPointPlantable(spot.x, spot.z, 'zinnia', existing).valid, true);

    assert.equal(getRemainingPlantCooldownMs(15_000, 10_000), 7_000);
    assert.equal(getRemainingPlantCooldownMs(30_000, 10_000), 0);
  });

  it('round-trips botanical flower metadata cleanly through the legacy memoryText fallback', () => {
    const encoded = encodeLegacyGardenMeta('Always remembered in autumn.', {
      species: 'marigold',
      variety: 'saffron',
      colorHex: '#E09A1F',
      bedId: 'new-south',
      worldX: -1.85,
      worldZ: 5.02,
    });
    assert.ok(encoded.length <= 1600);
    const decoded = parseGardenPlant(
      makePlant({
        species: 'wildflower',
        variety: undefined,
        colorHex: undefined,
        bedId: undefined,
        worldX: undefined,
        worldZ: undefined,
        memoryText: encoded,
      }),
    );
    assert.equal(decoded.species, 'marigold');
    assert.equal(decoded.variety, 'saffron');
    assert.equal(decoded.colorHex, '#E09A1F');
    assert.equal(decoded.bedId, 'new-south');
    assert.equal(decoded.worldX, -1.85);
    assert.equal(decoded.worldZ, 5.02);
    assert.equal(decoded.memoryText, 'Always remembered in autumn.');
  });

  it('keeps soil height below bed curbing borders and relocates legacy path-overlapping flowers safely', () => {
    for (const bed of GARDEN_BEDS) {
      const groundY = groundHeightAt(bed.centerX, bed.centerZ);
      const soilY = soilSurfaceHeightAt(bed.centerX, bed.centerZ);
      assert.ok(soilY - groundY <= 0.12, `Soil exceeds 0.145m curbing height in ${bed.id}`);
    }

    // Valid saved coordinate stays intact
    const validBed = GARDEN_BEDS.find((b) => b.id === 'new-south')!;
    const validFlower = makePlant({
      id: 'valid-saved-1',
      bedId: 'new-south',
      worldX: validBed.centerX + 0.25,
      worldZ: validBed.centerZ - 0.15,
    });
    const kept = resolvePlantWorldPos(validFlower);
    assert.equal(kept.x, validBed.centerX + 0.25);
    assert.equal(kept.z, validBed.centerZ - 0.15);

    // Older flower saved on a now-cleared walking route moves cleanly into its soil bed
    const onClearedPath = makePlant({
      id: 'legacy-on-path-1',
      bedId: 'new-south',
      worldX: 0,
      worldZ: 4.5,
    });
    const relocated = resolvePlantWorldPos(onClearedPath);
    assert.equal(isPointOnPath(relocated.x, relocated.z), false);
    assert.equal(relocated.bedId, 'new-south');
  });
});

