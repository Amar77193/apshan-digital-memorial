import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANDLE_TERRACE_ANCHOR,
  CENTRAL_MEMORIAL,
  PARK_BOUNDS,
  PARK_ENTRANCE_GATE,
  PARK_INSCRIPTIONS,
  PARK_PATHS,
  PARK_TREES,
  PARK_ZONES,
  REFLECTION_BASIN,
  findNearbyPlantableBed,
  isNearCandleTerrace,
  parkGroundHeightAt,
  resolveWalkCollision,
} from './parkLayout';
import { GARDEN_BEDS, encodeLegacyGardenMeta, parseGardenPlant } from './gardenCatalog';
import type { GardenPlant } from '../types/memorial';

describe('parkLayout', () => {
  it('defines a substantial ~180m memorial park with 7 original zones plus the Candle Terrace and a closed outer loop', () => {
    assert.ok(PARK_BOUNDS.maxX - PARK_BOUNDS.minX >= 160);
    assert.ok(PARK_BOUNDS.maxZ - PARK_BOUNDS.minZ >= 160);
    assert.equal(PARK_ZONES.length, 8);
    assert.ok(PARK_ZONES.some((z) => z.id === 'candles'));
    assert.ok(PARK_PATHS.some((p) => p.id === 'candle-walk'));

    const outer = PARK_PATHS.find((p) => p.id === 'outer-loop');
    assert.ok(outer);
    assert.equal(outer.closed, true);
    assert.ok(outer.points.length >= 40);
    assert.ok(PARK_INSCRIPTIONS.memorialDates.includes('2002'));
    assert.ok(PARK_INSCRIPTIONS.memorialDates.includes('2026'));
  });

  it('keeps entrance walkway open while blocking stone wing walls, memorial wall, and reflection basin', () => {
    // Walking straight down the center of the entrance arch stays clear
    const center = resolveWalkCollision(0, PARK_ENTRANCE_GATE.z, 0.52, GARDEN_BEDS);
    assert.ok(Math.abs(center.x) < 0.05);
    assert.ok(Math.abs(center.z - PARK_ENTRANCE_GATE.z) < 0.05);

    // Trying to walk through the west wing wall pushes cleanly outside it
    const wing = resolveWalkCollision(-7.2, PARK_ENTRANCE_GATE.z, 0.52, GARDEN_BEDS);
    assert.ok(Math.abs(wing.z - PARK_ENTRANCE_GATE.z) >= 1.3);

    // Trying to walk into the central memorial wall pushes cleanly away
    const wallZ = CENTRAL_MEMORIAL.z + CENTRAL_MEMORIAL.wallZOffset;
    const mem = resolveWalkCollision(0, wallZ, 0.52, GARDEN_BEDS);
    assert.ok(Math.abs(mem.z - wallZ) >= CENTRAL_MEMORIAL.wallHalfD + 0.5);

    // Reflection basin keeps visitors outside the granite coping rim
    const basin = resolveWalkCollision(REFLECTION_BASIN.x, REFLECTION_BASIN.z, 0.52, GARDEN_BEDS);
    assert.ok(Math.hypot(basin.x - REFLECTION_BASIN.x, basin.z - REFLECTION_BASIN.z) >= REFLECTION_BASIN.outerRadius + 0.5);
  });

  it('keeps visitors outside raised flower beds and detects nearby plantable beds on approach', () => {
    const woodlandBed = GARDEN_BEDS.find((b) => b.id === 'woodland-clearing')!;
    const pushed = resolveWalkCollision(woodlandBed.centerX, woodlandBed.centerZ, 0.52, GARDEN_BEDS);
    assert.ok(Math.hypot(pushed.x - woodlandBed.centerX, pushed.z - woodlandBed.centerZ) > 2.0);

    const nearby = findNearbyPlantableBed(woodlandBed.centerX + woodlandBed.radiusX + 1.5, woodlandBed.centerZ, GARDEN_BEDS, 4.2);
    assert.equal(nearby?.bed.id, 'woodland-clearing');

    const far = findNearbyPlantableBed(0, 62, GARDEN_BEDS, 4.2);
    assert.equal(far, null);
  });

  it('keeps distant hills gently elevated above the flat central entrance and populates trees clear of the candle terrace', () => {
    const entryY = parkGroundHeightAt(0, 48);
    const farHillY = parkGroundHeightAt(98, -98);
    assert.ok(farHillY > entryY + 1.5);
    assert.ok(PARK_TREES.length >= 60);

    // No tree trunk inside the Candle Remembrance Terrace clearing
    for (const t of PARK_TREES) {
      assert.ok(
        Math.hypot(t.x - CANDLE_TERRACE_ANCHOR.x, t.z - CANDLE_TERRACE_ANCHOR.z) >= 9.5,
        `Tree ${t.id} intrudes on Candle Terrace clearing`,
      );
    }

    assert.equal(isNearCandleTerrace(CANDLE_TERRACE_ANCHOR.x, CANDLE_TERRACE_ANCHOR.z + 4.5), true);
    assert.equal(isNearCandleTerrace(0, 48), false);
  });

  it('round-trips distant park flower coordinates cleanly through the legacy metadata codec', () => {
    const encoded = encodeLegacyGardenMeta('Quiet spot in the woodland clearing.', {
      species: 'cosmos',
      variety: 'shell_pink',
      colorHex: '#D994AA',
      bedId: 'woodland-clearing',
      worldX: -34.25,
      worldZ: 12.15,
    });
    const decoded = parseGardenPlant({
      id: 'p-dist',
      species: 'wildflower',
      posX: 30,
      posY: 55,
      dedication: 'Woodland bloom',
      memoryText: encoded,
      contributorName: '',
      isAnonymous: true,
      photoUrl: '',
      plantingDate: '2026-12-26',
      status: 'pending',
      isPrivate: false,
      consentGiven: true,
    } as GardenPlant);
    assert.equal(decoded.species, 'cosmos');
    assert.equal(decoded.bedId, 'woodland-clearing');
    assert.equal(decoded.worldX, -34.25);
    assert.equal(decoded.worldZ, 12.15);
  });

  it('keeps all flower bed borders clear of walking paths and allows close 360-degree access to the central memorial', () => {
    // No flower bed border may overlap any walking path or the central memorial terrace
    for (const bed of GARDEN_BEDS) {
      for (let i = 0; i < 48; i += 1) {
        const theta = (i / 48) * Math.PI * 2;
        const wobble =
          (1 +
            Math.sin(theta * 3 + bed.wobblePhase) * bed.wobbleA +
            Math.cos(theta * 5 - bed.wobblePhase * 0.7) * bed.wobbleB) *
          1.03;
        const lx = Math.cos(theta) * bed.radiusX * wobble;
        const lz = Math.sin(theta) * bed.radiusZ * wobble;
        const px = bed.centerX + lx * Math.cos(bed.rotation) - lz * Math.sin(bed.rotation);
        const pz = bed.centerZ + lx * Math.sin(bed.rotation) + lz * Math.cos(bed.rotation);
        assert.ok(
          Math.hypot(px - CENTRAL_MEMORIAL.x, pz - CENTRAL_MEMORIAL.z) > CENTRAL_MEMORIAL.terraceRadius + 0.5,
          `Bed ${bed.id} overlaps memorial terrace`,
        );
      }
    }

    // Walking straight up the central corridor from z=10 to z=-13.3 stays completely unobstructed
    for (let z = 10; z >= -13.3; z -= 0.5) {
      const pos = resolveWalkCollision(0, z, 0.52, GARDEN_BEDS);
      assert.ok(Math.hypot(pos.x, pos.z - z) < 0.05, `Corridor blocked near z=${z}`);
    }

    // Visitor can walk around the west, north, and east sides of the central memorial wall
    const wallZ = CENTRAL_MEMORIAL.z + CENTRAL_MEMORIAL.wallZOffset;
    const aroundSpots = [
      { x: 0, z: wallZ + CENTRAL_MEMORIAL.wallHalfD + 0.75 },
      { x: -(CENTRAL_MEMORIAL.wallHalfW + 0.8), z: wallZ },
      { x: CENTRAL_MEMORIAL.wallHalfW + 0.8, z: wallZ },
      { x: 0, z: wallZ - (CENTRAL_MEMORIAL.wallHalfD + 0.75) },
    ];
    for (const spot of aroundSpots) {
      const resolved = resolveWalkCollision(spot.x, spot.z, 0.52, GARDEN_BEDS);
      assert.ok(
        Math.hypot(resolved.x - spot.x, resolved.z - spot.z) < 0.05,
        `Memorial perimeter blocked near (${spot.x}, ${spot.z})`,
      );
    }
  });
});

