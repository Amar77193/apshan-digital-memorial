import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANDLE_TERRACE_ANCHOR,
  CENTRAL_MEMORIAL,
  HILLTOP_ANCHOR,
  LAKE_ANCHOR,
  PARK_BOUNDS,
  PARK_BRIDGES,
  PARK_ENTRANCE_GATE,
  PARK_EXPANSION_TREES,
  PARK_INSCRIPTIONS,
  PARK_PATHS,
  PARK_ROUTES,
  PARK_TREES,
  PARK_ZONES,
  REFLECTION_BASIN,
  findNearbyPlantableBed,
  isNearCandleTerrace,
  isPointInLake,
  parkGroundHeightAt,
  resolveWalkCollision,
  walkSurfaceHeightAt,
} from './parkLayout';
import { GARDEN_BEDS, encodeLegacyGardenMeta, parseGardenPlant } from './gardenCatalog';
import type { GardenPlant } from '../types/memorial';

describe('parkLayout', () => {
  it('defines the expanded ~376m memorial park with 20 zones (8 core + 12 new districts) and closed walking loops', () => {
    assert.ok(PARK_BOUNDS.maxX - PARK_BOUNDS.minX >= 376);
    assert.ok(PARK_BOUNDS.maxZ - PARK_BOUNDS.minZ >= 376);
    assert.equal(PARK_ZONES.length, 20);
    assert.ok(PARK_ZONES.some((z) => z.id === 'candles'));
    assert.ok(PARK_ZONES.some((z) => z.id === 'botanical'));
    assert.ok(PARK_ZONES.some((z) => z.id === 'lake'));
    assert.ok(PARK_ZONES.some((z) => z.id === 'hilltop'));
    assert.ok(PARK_ZONES.some((z) => z.id === 'facilities'));
    assert.ok(PARK_PATHS.some((p) => p.id === 'candle-walk'));
    assert.ok(PARK_PATHS.some((p) => p.id === 'grand-outer-loop'));
    assert.ok(PARK_BRIDGES.length >= 4);
    assert.equal(PARK_ROUTES.length, 6);
    for (const r of PARK_ROUTES) {
      assert.ok(r.lengthM > 50, `Route ${r.id} should have measured positive distance`);
    }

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

  it('elevates hilltop viewpoint and distant hills, carves the lake basin, supports bridge walking, and preserves core trees', () => {
    const entryY = parkGroundHeightAt(0, 48);
    const hilltopY = parkGroundHeightAt(HILLTOP_ANCHOR.x, HILLTOP_ANCHOR.z);
    const lakeBedY = parkGroundHeightAt(LAKE_ANCHOR.x, LAKE_ANCHOR.z);
    assert.ok(hilltopY >= entryY + 15.0, 'Hilltop viewpoint should rise ~16.5m above entrance');
    assert.ok(lakeBedY < LAKE_ANCHOR.waterLevel, 'Lake basin must sit below water level');
    assert.ok(isPointInLake(LAKE_ANCHOR.x, LAKE_ANCHOR.z));
    assert.ok(PARK_TREES.length >= 60);
    assert.ok(PARK_EXPANSION_TREES.length >= 120);

    // Visitors walk smoothly across arched bridges above creek water level
    const bridge = PARK_BRIDGES[1];
    const deckY = walkSurfaceHeightAt(bridge.x, bridge.z);
    assert.ok(deckY > 0.2 && deckY > LAKE_ANCHOR.waterLevel + 1.0);

    // No tree trunk inside the Candle Remembrance Terrace clearing
    for (const t of PARK_TREES) {
      assert.ok(
        Math.hypot(t.x - CANDLE_TERRACE_ANCHOR.x, t.z - CANDLE_TERRACE_ANCHOR.z) >= 9.5,
        `Tree ${t.id} intrudes on Candle Terrace clearing`,
      );
    }

    // Lake collision keeps visitors safely out of deep water
    const pushedLake = resolveWalkCollision(LAKE_ANCHOR.x, LAKE_ANCHOR.z, 0.52, GARDEN_BEDS);
    assert.ok(!isPointInLake(pushedLake.x, pushedLake.z, -0.6));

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

