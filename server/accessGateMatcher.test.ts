import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateStageOneAnswer,
  foldPhoneticAscii,
  normalizeGateAnswer,
} from './accessGateMatcher.ts';

test('normalizeGateAnswer preserves Devanagari and strips punctuation', () => {
  assert.equal(normalizeGateAnswer('  Koteshwor, Kathmandu! '), 'koteshwor kathmandu');
  assert.equal(normalizeGateAnswer('नेपाल  काठमाडौँ!'), 'नेपाल काठमाडौँ');
});

test('foldPhoneticAscii aligns common Romanized Nepali spelling variations', () => {
  assert.equal(foldPhoneticAscii('koteshwor'), foldPhoneticAscii('koteswor'));
  assert.equal(foldPhoneticAscii('phulbari'), foldPhoneticAscii('fulbari'));
});

test('matches exact primary answer case-insensitively', () => {
  const res = evaluateStageOneAnswer('Pokhara Lakeside', {
    primaryAnswer: 'pokhara lakeside',
    acceptedVariants: [],
    keywords: [],
    sensitivity: 'balanced',
  });
  assert.equal(res.matched, true);
  assert.equal(res.method, 'exact');
});

test('matches accepted variants', () => {
  const res = evaluateStageOneAnswer('Fewa Lake', {
    primaryAnswer: 'Pokhara Lakeside',
    acceptedVariants: ['Phewa Lake', 'Fewa Lake'],
    keywords: [],
    sensitivity: 'balanced',
  });
  assert.equal(res.matched, true);
  assert.equal(res.method, 'variant');
});

test('matches minor typos and Romanized Nepali spelling differences', () => {
  const res = evaluateStageOneAnswer('Koteswor', {
    primaryAnswer: 'Koteshwor',
    acceptedVariants: [],
    keywords: [],
    sensitivity: 'balanced',
  });
  assert.equal(res.matched, true);
  assert.equal(res.method, 'fuzzy');
});

test('matches keyword coverage when worded naturally', () => {
  const res = evaluateStageOneAnswer('We used to eat momo near Baneshwor chowk', {
    primaryAnswer: 'Baneshwor momo shop',
    acceptedVariants: [],
    keywords: ['momo', 'baneshwor'],
    sensitivity: 'balanced',
  });
  assert.equal(res.matched, true);
  assert.ok(res.method === 'keyword' || res.method === 'fuzzy');
});

test('rejects unrelated answers without leaking expected answer', () => {
  const res = evaluateStageOneAnswer('London Bridge', {
    primaryAnswer: 'Koteshwor Tea Shop',
    acceptedVariants: ['Chiya pasal'],
    keywords: ['koteshwor', 'tea'],
    sensitivity: 'balanced',
  });
  assert.equal(res.matched, false);
  assert.equal(res.method, 'none');
  assert.equal(res.reason.toLowerCase().includes('koteshwor'), false);
  assert.equal(res.reason.toLowerCase().includes('chiya'), false);
});

test('prevents short substring false positives like "hi" inside "his"', () => {
  const res = evaluateStageOneAnswer('his history', {
    primaryAnswer: 'hi',
    acceptedVariants: [],
    keywords: [],
    sensitivity: 'balanced',
  });
  assert.equal(res.matched, false);
});

test('supports Devanagari exact match', () => {
  const res = evaluateStageOneAnswer('पोखरा', {
    primaryAnswer: 'पोखरा',
    acceptedVariants: ['Pokhara'],
    keywords: [],
    sensitivity: 'balanced',
  });
  assert.equal(res.matched, true);
});
