import assert from 'node:assert/strict';
import test from 'node:test';
import type { CloseFriendGatePublic } from '../types/accessGate';
import type { LifeChapter, LifeEvent } from '../types/memorial';
import { computeTimelineBlurLock, pickTimelineUnlockGate } from './timelineLock';

function makeEvent(overrides: Partial<LifeEvent> & Pick<LifeEvent, 'id' | 'title' | 'dateStart'>): LifeEvent {
  return {
    description: '',
    category: 'education',
    customCategoryLabel: '',
    accentColor: '',
    importance: 'important',
    dateEnd: '',
    datePrecision: 'year',
    isDateApproximate: false,
    isOpenEnded: false,
    isLifePeriod: false,
    chapterId: '',
    location: '',
    sourceType: 'family',
    sourceDescription: '',
    verificationStatus: 'verified',
    visibility: 'public',
    displayOrder: 0,
    archiveLinkLabel: '',
    archiveLinkQuery: '',
    createdBy: 'admin',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function makeChapter(overrides: Partial<LifeChapter> & Pick<LifeChapter, 'id' | 'title'>): LifeChapter {
  return {
    subtitle: '',
    description: '',
    orderIndex: 0,
    startYearHint: 0,
    endYearHint: 0,
    accentColor: '',
    isPublic: true,
    createdBy: 'admin',
    createdAt: '',
    updatedAt: '',
    ...overrides,
  };
}

function makeGate(
  overrides: Partial<CloseFriendGatePublic> & Pick<CloseFriendGatePublic, 'id' | 'label'>,
): CloseFriendGatePublic {
  return {
    scope: 'item',
    groupKey: '',
    question: 'Who was your favorite teacher?',
    hint: '',
    noticeTitle: 'Close Friends & Relatives Only',
    noticeBody: 'Restricted for privacy.',
    cooldownSeconds: 30,
    maxAttempts: 3,
    allowAiCheck: false,
    active: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('locks events up to and including Completed Higher Education and leaves later events open', () => {
  const chapters = [
    makeChapter({ id: 'ch-early', title: 'Childhood & School', orderIndex: 1 }),
    makeChapter({ id: 'ch-mixed', title: 'Transition Years', orderIndex: 2 }),
    makeChapter({ id: 'ch-adult', title: 'Career & Life', orderIndex: 3 }),
  ];

  const events = [
    makeEvent({
      id: 'ev-birth',
      title: 'Birth',
      category: 'life_beginning',
      dateStart: '1998-04-10',
      datePrecision: 'exact',
    }),
    makeEvent({
      id: 'ev-school',
      title: 'Primary School',
      dateStart: '2004',
      chapterId: 'ch-early',
    }),
    makeEvent({
      id: 'ev-higher-ed',
      title: 'Completed Higher Education',
      dateStart: '2019',
      chapterId: 'ch-mixed',
    }),
    makeEvent({
      id: 'ev-first-job',
      title: 'First Engineering Role',
      category: 'career',
      dateStart: '2020',
      chapterId: 'ch-mixed',
    }),
    makeEvent({
      id: 'ev-move',
      title: 'Moved to Kathmandu',
      category: 'experiences',
      dateStart: '2022',
      chapterId: 'ch-adult',
    }),
  ];

  const state = computeTimelineBlurLock(events, chapters);
  assert.equal(state.hasCutoff, true);
  assert.equal(state.cutoffEventId, 'ev-higher-ed');
  assert.equal(state.lockedEventIds.has('ev-birth'), true);
  assert.equal(state.lockedEventIds.has('ev-school'), true);
  assert.equal(state.lockedEventIds.has('ev-higher-ed'), true);
  assert.equal(state.lockedEventIds.has('ev-first-job'), false);
  assert.equal(state.lockedEventIds.has('ev-move'), false);

  // Fully locked chapter blurs, mixed and later chapters stay unblurred
  assert.equal(state.lockedChapterKeys.has('ch-early'), true);
  assert.equal(state.lockedChapterKeys.has('ch-mixed'), false);
  assert.equal(state.lockedChapterKeys.has('ch-adult'), false);
});

test('handles spelling variant "Complted Higher Education" and ignores end_of_life', () => {
  const events = [
    makeEvent({ id: 'ev-1', title: 'Started School', dateStart: '2003' }),
    makeEvent({ id: 'ev-2', title: 'Complted higher education', dateStart: '2021' }),
    makeEvent({ id: 'ev-3', title: 'After Graduation', category: 'personal_milestone', dateStart: '2022' }),
    makeEvent({ id: 'ev-end', title: 'End of life', category: 'end_of_life', dateStart: '2025' }),
  ];

  const state = computeTimelineBlurLock(events, []);
  assert.equal(state.hasCutoff, true);
  assert.equal(state.cutoffEventId, 'ev-2');
  assert.equal(state.lockedEventIds.has('ev-1'), true);
  assert.equal(state.lockedEventIds.has('ev-2'), true);
  assert.equal(state.lockedEventIds.has('ev-3'), false);
  assert.equal(state.lockedEventIds.has('ev-end'), false);
});

test('falls back safely when no higher-education milestone exists', () => {
  const events = [
    makeEvent({ id: 'ev-1', title: 'Family Trip', category: 'experiences', dateStart: '2015' }),
  ];
  const state = computeTimelineBlurLock(events, []);
  assert.equal(state.hasCutoff, false);
  assert.equal(state.cutoffEventId, null);
  assert.equal(state.lockedCount, 0);
});

test('pickTimelineUnlockGate prefers timeline gate, then global/group gate, ignoring inactive gates', () => {
  const inactiveTimeline = makeGate({ id: 'g-in', label: 'Timeline Gate', active: false });
  const itemGate = makeGate({ id: 'g-item', label: 'Photo 1', scope: 'item' });
  const globalGate = makeGate({
    id: 'g-global',
    label: 'GlobalAcessID',
    groupKey: 'GlobalAccess',
    scope: 'group',
  });
  const timelineGate = makeGate({ id: 'g-tl', label: 'Early Timeline', scope: 'group' });

  assert.equal(pickTimelineUnlockGate([inactiveTimeline, itemGate, globalGate])?.id, 'g-global');
  assert.equal(
    pickTimelineUnlockGate([inactiveTimeline, itemGate, globalGate, timelineGate])?.id,
    'g-tl',
  );
  assert.equal(pickTimelineUnlockGate([inactiveTimeline]), null);
});
