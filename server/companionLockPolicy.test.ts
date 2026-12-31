import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACCESS_GATE_COLLECTIONS,
  TIMELINE_EARLY_LIFE_RECORD_ID,
} from '../src/types/accessGate.ts';
import {
  assertLockFetchSafe,
  COMPANION_COLLECTION_TO_KEY_PREFIX,
  COMPANION_GATE_FETCH_LIMIT,
  COMPANION_PAYLOAD_FETCH_LIMIT,
  computeLockedCompanionKeys,
  filterMemoryLinks,
} from './companionLockPolicy.ts';

test('all 18 Access & Questions collections are mapped to Companion record prefixes', () => {
  assert.equal(ACCESS_GATE_COLLECTIONS.length, 18);
  for (const col of ACCESS_GATE_COLLECTIONS) {
    const prefix = COMPANION_COLLECTION_TO_KEY_PREFIX[col.key];
    assert.ok(prefix && prefix.length > 0, `Missing Companion key prefix for ${col.key}`);
  }
});

test('close_preview_only locks block all 18 collections including the 8 previously missed ones', () => {
  const closeGateDocs = [
    { id: 'g1', data: { id: 'g1', active: true } },
    { id: 'g_off', data: { id: 'g_off', active: false } },
  ];
  const closePayloadDocs = ACCESS_GATE_COLLECTIONS.map((col) => ({
    id: `p_${col.key}`,
    data: {
      collection: col.key,
      recordId: `rec_${col.key}`,
      gateId: 'g1',
      appearance: 'close_preview_only',
      active: true,
    },
  }));
  // Add an inactive-gate payload and a public_plus_close payload that should NOT be blocked
  closePayloadDocs.push(
    {
      id: 'p_inactive_gate',
      data: {
        collection: 'people',
        recordId: 'person_open',
        gateId: 'g_off',
        appearance: 'close_preview_only',
        active: true,
      },
    },
    {
      id: 'p_public_plus_close',
      data: {
        collection: 'memories',
        recordId: 'memory_teaser',
        gateId: 'g1',
        appearance: 'public_plus_close',
        active: true,
      },
    },
  );

  const result = computeLockedCompanionKeys({
    closeGateDocs,
    closePayloadDocs,
    lifeEventDocs: [],
    lifeChapterDocs: [],
  });

  for (const col of ACCESS_GATE_COLLECTIONS) {
    const expectedKey = `${COMPANION_COLLECTION_TO_KEY_PREFIX[col.key]}:rec_${col.key}`;
    assert.equal(
      result.lockedPreviewKeys.has(expectedKey),
      true,
      `Expected ${expectedKey} to be locked`,
    );
  }
  assert.equal(result.lockedPreviewKeys.has('person:person_open'), false);
  assert.equal(result.lockedPreviewKeys.has('memory:memory_teaser'), false);
  assert.equal(result.timelineEarlyLifeLocked, false);
});

test('timeline-early-life lock blocks school and early chapters regardless of appearance', () => {
  const closeGateDocs = [{ id: 'g_tl', data: { id: 'g_tl', active: true } }];
  const lifeChapterDocs = [
    { id: 'ch_early', data: { id: 'ch_early', title: 'Childhood & School', endYearHint: 2022 } },
    { id: 'ch_later', data: { id: 'ch_later', title: 'Later Years', endYearHint: 2025 } },
  ];
  const lifeEventDocs = [
    {
      id: 'ev_birth',
      data: {
        id: 'ev_birth',
        title: 'Born in Dumkibas',
        category: 'life_beginning',
        dateStart: '2004-05-01',
        datePrecision: 'exact',
        chapterId: 'ch_early',
      },
    },
    {
      id: 'ev_school',
      data: {
        id: 'ev_school',
        title: 'Started High School',
        description: 'Studied at Local Secondary School',
        category: 'education',
        dateStart: '2018-04-01',
        datePrecision: 'month_year',
        chapterId: 'ch_early',
      },
    },
    {
      id: 'ev_higher_ed',
      data: {
        id: 'ev_higher_ed',
        title: 'Completed Higher Education',
        category: 'education',
        dateStart: '2022-09-01',
        datePrecision: 'month_year',
        chapterId: 'ch_early',
      },
    },
    {
      id: 'ev_after',
      data: {
        id: 'ev_after',
        title: 'Moved to Japan',
        category: 'experiences',
        dateStart: '2024-03-01',
        datePrecision: 'month_year',
        chapterId: 'ch_later',
      },
    },
  ];

  // Even with appearance = 'public_plus_close', early-life lock must block early events & chapter
  const locked = computeLockedCompanionKeys({
    closeGateDocs,
    closePayloadDocs: [
      {
        id: 'tl_payload',
        data: {
          collection: 'lifeEvents',
          recordId: TIMELINE_EARLY_LIFE_RECORD_ID,
          gateId: 'g_tl',
          appearance: 'public_plus_close',
          active: true,
        },
      },
    ],
    lifeEventDocs,
    lifeChapterDocs,
  });

  assert.equal(locked.timelineEarlyLifeLocked, true);
  assert.equal(locked.lockedPreviewKeys.has('event:ev_birth'), true);
  assert.equal(locked.lockedPreviewKeys.has('event:ev_school'), true);
  assert.equal(locked.lockedPreviewKeys.has('event:ev_higher_ed'), true);
  assert.equal(locked.lockedPreviewKeys.has('chapter:ch_early'), true);
  assert.equal(locked.lockedPreviewKeys.has('event:ev_after'), false);
  assert.equal(locked.lockedPreviewKeys.has('chapter:ch_later'), false);

  // Removing the lock frees everything immediately
  const unlocked = computeLockedCompanionKeys({
    closeGateDocs,
    closePayloadDocs: [],
    lifeEventDocs,
    lifeChapterDocs,
  });
  assert.equal(unlocked.timelineEarlyLifeLocked, false);
  assert.equal(unlocked.lockedPreviewKeys.size, 0);
});

test('filterMemoryLinks removes links touching locked, excluded, or missing records', () => {
  const links = [
    { sourceKey: 'memory:pub1', targetKey: 'place:pub2', note: 'open link' },
    { sourceKey: 'memory:pub1', targetKey: 'event:ev_school', note: 'leaks locked school' },
    { sourceKey: 'person:locked1', targetKey: 'memory:pub1', note: 'leaks locked person' },
    { sourceKey: 'memory:pub1', targetKey: 'memory:missing', note: 'dangling' },
  ];
  const filtered = filterMemoryLinks(
    links,
    new Set(['event:ev_school', 'person:locked1']),
    new Set(['memory:pub1', 'place:pub2']),
  );
  assert.deepEqual(filtered, [
    { sourceKey: 'memory:pub1', targetKey: 'place:pub2', note: 'open link' },
  ]);
});

test('assertLockFetchSafe fails closed with 503 when rule query hits truncation limit', () => {
  assert.doesNotThrow(() => assertLockFetchSafe(10, COMPANION_GATE_FETCH_LIMIT, 'access gate'));
  assert.throws(
    () => assertLockFetchSafe(COMPANION_PAYLOAD_FETCH_LIMIT, COMPANION_PAYLOAD_FETCH_LIMIT, 'protected item'),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      const meta = err as Error & { statusCode?: number; privacyCheckFailed?: boolean };
      assert.equal(meta.statusCode, 503);
      assert.equal(meta.privacyCheckFailed, true);
      return true;
    },
  );
});
