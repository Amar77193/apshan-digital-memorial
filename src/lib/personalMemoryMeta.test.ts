import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  APSHAN_PERSONAL_MEMORIES,
  APSHAN_PERSONAL_MEMORY_LINKS,
} from './apshanPersonalMemories';
import {
  encodeMemoryBodyWithMeta,
  findMatchingMemory,
  parseMemoryEntry,
} from './personalMemoryMeta';
import type { MemoryEntry } from '../types/memorial';

describe('apshanPersonalMemories', () => {
  it('contains exactly 20 unique draft personal memories within Firestore body limits', () => {
    assert.equal(APSHAN_PERSONAL_MEMORIES.length, 20);
    const ids = new Set(APSHAN_PERSONAL_MEMORIES.map((m) => m.id));
    const codes = new Set(APSHAN_PERSONAL_MEMORIES.map((m) => m.entryCode));
    assert.equal(ids.size, 20);
    assert.equal(codes.size, 20);

    for (const draft of APSHAN_PERSONAL_MEMORIES) {
      assert.ok(draft.title.length >= 1 && draft.title.length <= 160, draft.entryCode);
      assert.ok(draft.category.length <= 60, `${draft.entryCode} category too long`);
      assert.ok(draft.dateLabel.length <= 60, `${draft.entryCode} dateLabel too long`);

      const encoded = encodeMemoryBodyWithMeta(draft.description, {
        entryCode: draft.entryCode,
        subtitle: draft.subtitle,
        memoryType: draft.memoryType,
        location: draft.location,
        relatedPeople: draft.relatedPeople,
        relatedPlaces: draft.relatedPlaces,
        tags: draft.tags,
        mediaSuitability: draft.mediaSuitability,
        verificationStatus: draft.verificationStatus,
        reviewTier: draft.reviewTier,
        requiresExtraReview: draft.reviewTier !== 'standard_review',
        factualNote: draft.factualNote,
      });
      assert.ok(encoded.length <= 4000, `${draft.entryCode} encoded body exceeds 4000 chars`);
      // Private source notes must NEVER be leaked into the memories body field
      assert.ok(!encoded.includes('original recollection'), `${draft.entryCode} leaked private note`);
    }
  });

  it('preserves exact place spellings, named people, Carrom factual correction, and privacy tiers', () => {
    const byCode = new Map(APSHAN_PERSONAL_MEMORIES.map((m) => [m.entryCode, m]));

    assert.match(byCode.get('ENTRY_01')!.location, /Kawasoti/);
    assert.match(byCode.get('ENTRY_01')!.location, /Bharatpur/);
    assert.match(byCode.get('ENTRY_01')!.description, /Converse/);

    assert.match(byCode.get('ENTRY_02')!.location, /Kudapani Hotel/);
    assert.ok(byCode.get('ENTRY_02')!.relatedPeople.includes('Bisu'));

    assert.match(byCode.get('ENTRY_04')!.description, /watching the game rather than playing it himself/i);
    assert.match(byCode.get('ENTRY_04')!.factualNote || '', /do not describe him as a regular Carrom player/i);

    assert.ok(byCode.get('ENTRY_07')!.relatedPeople.includes('Bhavisara'));
    assert.match(byCode.get('ENTRY_08')!.location, /Dumkibas/);
    assert.equal(byCode.get('ENTRY_08')!.reviewTier, 'extra_review');
    assert.equal(byCode.get('ENTRY_06')!.reviewTier, 'extra_review');
    assert.equal(byCode.get('ENTRY_16')!.reviewTier, 'family_review');
    assert.equal(byCode.get('ENTRY_17')!.reviewTier, 'extra_review');
    assert.equal(byCode.get('ENTRY_18')!.reviewTier, 'extra_review');
    assert.match(byCode.get('ENTRY_19')!.location, /Baragare Dhara/);
    assert.match(byCode.get('ENTRY_20')!.dateLabel, /October 20, 2026/);
    assert.match(byCode.get('ENTRY_20')!.dateLabel, /Kartik 3, 2083 BS/);
    assert.ok(byCode.get('ENTRY_20')!.relatedPeople.includes('Phupu'));
    assert.ok(byCode.get('ENTRY_20')!.relatedPeople.includes('Phupaju'));
  });

  it('round-trips structured metadata cleanly and leaves ordinary memories untouched', () => {
    const ordinary: MemoryEntry = {
      id: 'mem_ordinary',
      promptKey: 'general',
      format: 'text',
      title: 'A simple note',
      body: 'Plain text story with no metadata.',
      contributorName: 'Friend',
      isAnonymous: false,
      category: 'Shared memory',
      mediaUrl: '',
      dateLabel: '',
      status: 'approved',
      isPrivate: false,
      consentGiven: true,
    };
    const parsedOrdinary = parseMemoryEntry(ordinary);
    assert.equal(parsedOrdinary.cleanBody, ordinary.body);
    assert.deepEqual(parsedOrdinary.meta, {});

    const sample = APSHAN_PERSONAL_MEMORIES[1];
    const encoded = encodeMemoryBodyWithMeta(sample.description, {
      entryCode: sample.entryCode,
      subtitle: sample.subtitle,
      memoryType: sample.memoryType,
      location: sample.location,
      relatedPeople: sample.relatedPeople,
      relatedPlaces: sample.relatedPlaces,
      tags: sample.tags,
      mediaSuitability: sample.mediaSuitability,
      verificationStatus: sample.verificationStatus,
      reviewTier: sample.reviewTier,
      requiresExtraReview: sample.reviewTier !== 'standard_review',
    });

    const parsedSample = parseMemoryEntry({ ...ordinary, id: sample.id, body: encoded });
    assert.equal(parsedSample.cleanBody, sample.description);
    assert.equal(parsedSample.meta.entryCode, 'ENTRY_02');
    assert.equal(parsedSample.meta.subtitle, sample.subtitle);
    assert.equal(parsedSample.meta.location, 'Kudapani Hotel, Bazaar');
    assert.deepEqual(parsedSample.meta.relatedPeople, ['Apshan', 'Bisu', 'Contributor']);
    assert.ok(parsedSample.meta.tags?.includes('Kudapani Hotel'));
  });

  it('detects existing memories by ID, entry code, or normalized title to prevent duplicates', () => {
    const sample = APSHAN_PERSONAL_MEMORIES[0];
    const base: MemoryEntry = {
      id: 'other_id',
      promptKey: 'general',
      format: 'text',
      title: 'his love for fashion and good clothes!',
      body: 'Already saved earlier.',
      contributorName: '',
      isAnonymous: true,
      category: 'Favorites / Personal Style',
      mediaUrl: '',
      dateLabel: 'Everyday',
      status: 'pending',
      isPrivate: true,
      consentGiven: true,
    };
    assert.equal(findMatchingMemory(sample, [base])?.reason, 'same_title');
    assert.equal(findMatchingMemory(sample, [{ ...base, id: sample.id, title: 'Different' }])?.reason, 'same_id');
    assert.equal(
      findMatchingMemory(sample, [
        {
          ...base,
          title: 'Renamed title',
          body: encodeMemoryBodyWithMeta('Updated text', { entryCode: 'ENTRY_01' }),
        },
      ])?.reason,
      'same_entry_code',
    );
  });

  it('defines valid non-self cross-links referencing only existing draft memory IDs', () => {
    const validIds = new Set(APSHAN_PERSONAL_MEMORIES.map((m) => m.id));
    for (const link of APSHAN_PERSONAL_MEMORY_LINKS) {
      assert.match(link.id, /^[a-zA-Z0-9_-]+$/);
      assert.notEqual(link.sourceId, link.targetId);
      assert.ok(validIds.has(link.sourceId), `Unknown sourceId ${link.sourceId}`);
      assert.ok(validIds.has(link.targetId), `Unknown targetId ${link.targetId}`);
      assert.ok(link.note.length <= 300);
    }
  });
});
