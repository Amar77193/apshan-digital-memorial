import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeContentReadiness,
  createDefaultPublicVisibilityConfig,
  createDefaultVisibilityAdminState,
  evaluatePageAccess,
  filterCollectionForVisibility,
  isFeatureVisible,
  resolveNavigationMenu,
  resolvePublicArchiveView,
  resolvePublicLifeEvents,
} from './contentVisibility.ts';
import type { LifeEvent, MemorialArchiveData } from '../types/memorial.ts';

function createBaseArchive(): MemorialArchiveData {
  return {
    config: {
      siteTitle: 'A Life, Preserved',
      siteTagline: 'A quiet archive',
      personFullName: 'Apshan Thapa Magar',
      lifeDatesLabel: '',
      portraitUrl: '',
      heroIntro: 'Intro copy',
      biography: '',
      interestsNote: '',
      centralPhilosophy: 'To remember is to keep.',
      aboutPurpose: 'Purpose',
      contributorsNote: '',
      closingMessage: 'Remembered warmly.',
    },
    rooms: [{ id: 'room1', roomKey: 'early', title: 'Early Years', subtitle: '', description: '', orderIndex: 1, isPublic: true }],
    museumItems: [],
    audioRecordings: [],
    memories: [],
    quiltTiles: [],
    gardenPlants: [],
    gardenEvents: [],
    memorialCandles: [],
    legacyInitiatives: [],
    tableEntries: [],
    reflections: [{ id: 'ref1', title: 'Passage', body: 'Words', pauseNote: '', orderIndex: 1, isPublic: true }],
    conversations: [],
    socialPosts: [],
    sharedLinks: [],
    mediaItems: [],
    favorites: [],
    places: [],
    documents: [],
    people: [],
    memoryLinks: [],
    audioAssets: [],
    pageMusicSettings: [],
    youtubeMusicTracks: [],
    contributionConfig: {
      curatorDriveEmail: '',
      googleFormUrl: 'https://docs.google.com/forms/d/e/example/viewform',
    },
  };
}

test('Scenario 1: Empty sections stay hidden in public view and never leak into navigation', () => {
  const archive = createBaseArchive();
  const cfg = createDefaultPublicVisibilityConfig();
  cfg.siteMode = 'full_public';
  cfg.pages.media.status = 'published';
  cfg.pages.documents.status = 'published';

  const readiness = analyzeContentReadiness(archive, [], {
    publicConfig: cfg,
    adminState: createDefaultVisibilityAdminState(),
  });

  const mediaAccess = evaluatePageAccess('media', archive, cfg, { isAdmin: false });
  assert.equal(mediaAccess.access, 'under_development');

  const menu = resolveNavigationMenu(archive, cfg, readiness, { isAdmin: false });
  assert.equal(menu.some((m) => m.id === 'media'), false);
  assert.equal(menu.some((m) => m.id === 'documents'), false);
  assert.equal(menu.some((m) => m.id === 'garden'), true);
});

test('Scenario 2: Partial content shows only approved selected items and hides private/pending items', () => {
  const archive = createBaseArchive();
  archive.memories = [
    {
      id: 'm_pub_1', promptKey: 'general', format: 'text', title: 'Shared Walk', body: 'Body',
      contributorName: 'Friend', isAnonymous: false, category: '', mediaUrl: '', dateLabel: '2020',
      status: 'approved', isPrivate: false, consentGiven: true,
    },
    {
      id: 'm_pub_2', promptKey: 'general', format: 'text', title: 'Second Story', body: 'Body 2',
      contributorName: 'Sister', isAnonymous: false, category: '', mediaUrl: '', dateLabel: '2021',
      status: 'approved', isPrivate: false, consentGiven: true,
    },
    {
      id: 'm_pending', promptKey: 'general', format: 'text', title: 'Secret Pending', body: 'Private',
      contributorName: 'Anon', isAnonymous: true, category: '', mediaUrl: '', dateLabel: '',
      status: 'pending', isPrivate: false, consentGiven: true,
    },
    {
      id: 'm_priv', promptKey: 'general', format: 'text', title: 'Private Family Note', body: 'Private',
      contributorName: 'Family', isAnonymous: false, category: '', mediaUrl: '', dateLabel: '',
      status: 'approved', isPrivate: true, consentGiven: true,
    },
  ];

  const cfg = createDefaultPublicVisibilityConfig();
  cfg.siteMode = 'public_demo';
  cfg.pages.memories.status = 'demo_preview';
  cfg.pages.memories.includeInDemo = true;
  cfg.demoAllowedIds.memories = ['m_pub_1'];

  const resolved = resolvePublicArchiveView(archive, cfg, { isAdmin: false });
  assert.deepEqual(resolved.memories.map((m) => m.id), ['m_pub_1']);

  // Even if someone mistakenly puts a pending or private ID in demoAllowedIds, security filter drops it!
  cfg.demoAllowedIds.memories = ['m_pub_1', 'm_pending', 'm_priv'];
  const secured = filterCollectionForVisibility('memories', archive.memories, cfg, { isAdmin: false });
  assert.deepEqual(secured.map((m) => m.id), ['m_pub_1']);
});

test('Scenario 3: Public Demo Mode vs Development Private vs Full Public switches without losing statuses', () => {
  const archive = createBaseArchive();
  archive.mediaItems = [
    {
      id: 'ph1', mediaType: 'photo', title: 'Bridge', caption: '', album: 'Trips', originalDate: '2021',
      datePrecision: 'exact', locationName: '', peopleTags: [], source: 'upload', mediaUrl: 'https://example.com/1.jpg',
      isFeatured: true, isSharedFromChat: false, status: 'approved', isPrivate: false,
    },
    {
      id: 'ph2', mediaType: 'photo', title: 'Valley', caption: '', album: 'Trips', originalDate: '2022',
      datePrecision: 'exact', locationName: '', peopleTags: [], source: 'upload', mediaUrl: 'https://example.com/2.jpg',
      isFeatured: false, isSharedFromChat: false, status: 'approved', isPrivate: false,
    },
  ];

  const cfg = createDefaultPublicVisibilityConfig();
  cfg.pages.media.status = 'published';
  cfg.pages.media.includeInDemo = true;
  cfg.demoAllowedIds.mediaItems = ['ph1'];

  // Private mode exposes zero records
  cfg.siteMode = 'development_private';
  assert.equal(resolvePublicArchiveView(archive, cfg, { isAdmin: false }).mediaItems.length, 0);
  assert.equal(evaluatePageAccess('garden', archive, cfg, { isAdmin: false }).access, 'under_development');

  // Public Demo exposes only ph1
  cfg.siteMode = 'public_demo';
  assert.deepEqual(resolvePublicArchiveView(archive, cfg, { isAdmin: false }).mediaItems.map((m) => m.id), ['ph1']);

  // Full Public exposes both approved photos without losing demoAllowedIds
  cfg.siteMode = 'full_public';
  assert.deepEqual(resolvePublicArchiveView(archive, cfg, { isAdmin: false }).mediaItems.map((m) => m.id), ['ph1', 'ph2']);
  assert.deepEqual(cfg.demoAllowedIds.mediaItems, ['ph1']);
});

test('Scenario 4: Under Development notice resolves custom heading and keeps navigation working', () => {
  const archive = createBaseArchive();
  const cfg = createDefaultPublicVisibilityConfig();
  cfg.pages.timeline.status = 'under_development';
  cfg.pages.timeline.notice = {
    heading: 'Chronology Being Verified',
    message: 'Family members are confirming dates.',
    statusLabel: 'In Review',
  };
  const tlMenu = cfg.menuItems.find((m) => m.id === 'timeline')!;
  tlMenu.mode = 'under_development';

  const decision = evaluatePageAccess('timeline', archive, cfg, { isAdmin: false });
  assert.equal(decision.access, 'under_development');
  if (decision.access === 'under_development') {
    assert.equal(decision.notice.heading, 'Chronology Being Verified');
    assert.equal(decision.notice.expectedDate, '');
  }

  const menu = resolveNavigationMenu(archive, cfg, null, { isAdmin: false });
  const navItem = menu.find((m) => m.id === 'timeline');
  assert.ok(navItem);
  assert.equal(navItem.effectiveAction, 'under_development');
});

test('Scenario 5: Readiness recalculates dynamically when new content is added', () => {
  const archive = createBaseArchive();
  const cfg = createDefaultPublicVisibilityConfig();
  const adminState = createDefaultVisibilityAdminState();

  const before = analyzeContentReadiness(archive, [], { publicConfig: cfg, adminState });
  assert.equal(before.pages.media.readiness, 'missing_materials');
  assert.equal(before.pages.memories.readiness, 'missing_materials');

  archive.mediaItems = [
    {
      id: 'ph1', mediaType: 'photo', title: 'Mountain', caption: '', album: 'Home', originalDate: '2020',
      datePrecision: 'exact', locationName: '', peopleTags: [], source: 'upload', mediaUrl: 'https://example.com/m.jpg',
      isFeatured: false, isSharedFromChat: false, status: 'approved', isPrivate: false,
    },
  ];
  const after = analyzeContentReadiness(archive, [], { publicConfig: cfg, adminState });
  assert.equal(after.pages.media.readiness, 'ready');
  assert.equal(after.pages.media.publicRecords, 1);
  assert.equal(after.pages.memories.readiness, 'missing_materials');
});

test('Scenario 6: Security & link stripping — hidden records and companion feature never leak', () => {
  const archive = createBaseArchive();
  archive.memories = [
    {
      id: 'mem_visible', promptKey: 'general', format: 'text', title: 'Visible', body: 'ok',
      contributorName: 'A', isAnonymous: false, category: '', mediaUrl: '', dateLabel: '',
      status: 'approved', isPrivate: false, consentGiven: true,
    },
  ];
  archive.documents = [
    {
      id: 'doc_hidden', collectionType: 'writing', title: 'Hidden Diary', description: 'private',
      originalDate: '', datePrecision: 'unknown', mediaUrl: '', relatedNote: '',
      status: 'approved', isPrivate: false,
    },
  ];
  archive.memoryLinks = [
    { id: 'lnk1', sourceKey: 'memory:mem_visible', targetKey: 'document:doc_hidden', note: 'Cross link', isPublic: true },
  ];

  const cfg = createDefaultPublicVisibilityConfig();
  cfg.siteMode = 'full_public';
  cfg.pages.memories.status = 'published';
  cfg.pages.documents.status = 'hidden';
  cfg.pages.companion.status = 'hidden';

  const resolved = resolvePublicArchiveView(archive, cfg, { isAdmin: false });
  assert.equal(resolved.memories.length, 1);
  assert.equal(resolved.documents.length, 0);
  // Link targeting hidden document must be stripped
  assert.equal(resolved.memoryLinks?.length, 0);
  assert.equal(isFeatureVisible('companion', cfg, { isAdmin: false }), false);

  // Admin previewing as visitor also sees zero hidden items
  const preview = resolvePublicArchiveView(archive, cfg, { isAdmin: true, previewAsVisitor: true });
  assert.equal(preview.documents.length, 0);
});

test('Scenario 7: Timeline events respect visibility rules and preserve full access for active admin', () => {
  const events: LifeEvent[] = [
    {
      id: 'ev1', title: 'Born', description: 'Birth', category: 'life_beginning', customCategoryLabel: '',
      accentColor: '#829B82', importance: 'major', dateStart: '2000-01-01', dateEnd: '',
      datePrecision: 'exact', isDateApproximate: false, isOpenEnded: false, isLifePeriod: false,
      chapterId: '', location: '', sourceType: 'family', sourceDescription: '',
      verificationStatus: 'verified', visibility: 'public', displayOrder: 1,
      archiveLinkLabel: '', archiveLinkQuery: '', createdBy: 'admin',
    },
    {
      id: 'ev2', title: 'Internal Note Event', description: '', category: 'childhood', customCategoryLabel: '',
      accentColor: '#C99470', importance: 'minor', dateStart: '2005-01-01', dateEnd: '',
      datePrecision: 'exact', isDateApproximate: false, isOpenEnded: false, isLifePeriod: false,
      chapterId: '', location: '', sourceType: 'family', sourceDescription: '',
      verificationStatus: 'awaiting_verification', visibility: 'private', displayOrder: 2,
      archiveLinkLabel: '', archiveLinkQuery: '', createdBy: 'admin',
    },
  ];

  const cfg = createDefaultPublicVisibilityConfig();
  cfg.siteMode = 'full_public';
  cfg.pages.timeline.status = 'published';

  assert.deepEqual(resolvePublicLifeEvents(events, cfg, { isAdmin: false }).map((e) => e.id), ['ev1']);
  assert.equal(resolvePublicLifeEvents(events, cfg, { isAdmin: true, previewAsVisitor: false }).length, 2);
});

test('Scenario 8: Original Site Mode shows all pages, empty sections, and features while keeping private/pending records protected', () => {
  const archive = createBaseArchive();
  archive.memories = [
    {
      id: 'm_ok', promptKey: 'general', format: 'text', title: 'Approved Memory', body: 'Body',
      contributorName: 'Friend', isAnonymous: false, category: '', mediaUrl: '', dateLabel: '2020',
      status: 'approved', isPrivate: false, consentGiven: true,
    },
    {
      id: 'm_pending', promptKey: 'general', format: 'text', title: 'Pending', body: 'Hidden',
      contributorName: 'Anon', isAnonymous: true, category: '', mediaUrl: '', dateLabel: '',
      status: 'pending', isPrivate: false, consentGiven: true,
    },
    {
      id: 'm_private', promptKey: 'general', format: 'text', title: 'Private', body: 'Hidden',
      contributorName: 'Family', isAnonymous: false, category: '', mediaUrl: '', dateLabel: '',
      status: 'approved', isPrivate: true, consentGiven: true,
    },
  ];
  archive.documents = [
    {
      id: 'd_ok', collectionType: 'writing', title: 'Kept Note', description: 'text',
      originalDate: '', datePrecision: 'unknown', mediaUrl: '', relatedNote: '',
      status: 'approved', isPrivate: false,
    },
  ];

  const cfg = createDefaultPublicVisibilityConfig();
  cfg.siteMode = 'original';
  cfg.pages.documents.status = 'hidden';
  cfg.pages.media.status = 'missing_materials';
  cfg.pages.companion.status = 'hidden';
  cfg.demoAllowedIds.memories = ['m_ok'];
  const docMenu = cfg.menuItems.find((m) => m.id === 'documents')!;
  docMenu.mode = 'hidden';

  const resolved = resolvePublicArchiveView(archive, cfg, { isAdmin: false });
  assert.deepEqual(resolved.memories.map((m) => m.id), ['m_ok']);
  assert.deepEqual(resolved.documents.map((d) => d.id), ['d_ok']);
  assert.equal(evaluatePageAccess('media', archive, cfg, { isAdmin: false }).access, 'allow');
  assert.equal(evaluatePageAccess('documents', archive, cfg, { isAdmin: false }).access, 'allow');
  assert.equal(isFeatureVisible('companion', cfg, { isAdmin: false }), true);
  assert.equal(isFeatureVisible('music_system', cfg, { isAdmin: false }), true);

  const menu = resolveNavigationMenu(archive, cfg, null, { isAdmin: false });
  assert.equal(menu.some((m) => m.id === 'media'), true);
  assert.equal(menu.some((m) => m.id === 'documents'), true);
  assert.equal(menu.length, cfg.menuItems.length);
  assert.deepEqual(cfg.demoAllowedIds.memories, ['m_ok']);

  const readiness = analyzeContentReadiness(archive, [], {
    publicConfig: cfg,
    adminState: createDefaultVisibilityAdminState(),
  });
  assert.equal(readiness.pages.media.effectivePublicVisibility, 'visible');
  assert.equal(readiness.pages.documents.effectivePublicVisibility, 'visible');
});

test('Scenario 9: keepTopMenuVisible and Under Dev menu mode keep top headings visible with Soon badge while protecting content', () => {
  const archive = createBaseArchive();
  const cfg = createDefaultPublicVisibilityConfig();
  cfg.siteMode = 'development_private';
  cfg.keepTopMenuVisible = false;

  const wallMenu = cfg.menuItems.find((m) => m.id === 'wall')!;
  wallMenu.mode = 'under_development';
  const hiddenMenu = cfg.menuItems.find((m) => m.id === 'social')!;
  hiddenMenu.mode = 'hidden';

  // Per-item Under Dev stays visible even in Private mode without global toggle
  const menuSelective = resolveNavigationMenu(archive, cfg, null, { isAdmin: false });
  const wallItem = menuSelective.find((m) => m.id === 'wall');
  assert.ok(wallItem);
  assert.equal(wallItem.effectiveAction, 'under_development');
  assert.equal(wallItem.effectiveBadge, 'In Progress');
  assert.equal(menuSelective.some((m) => m.id === 'timeline'), false);
  assert.equal(menuSelective.some((m) => m.id === 'social'), false);

  // Global keepTopMenuVisible keeps non-hidden menu headings visible across Private & Public Demo modes
  cfg.keepTopMenuVisible = true;
  const menuPrivate = resolveNavigationMenu(archive, cfg, null, { isAdmin: false });
  const tlPrivate = menuPrivate.find((m) => m.id === 'timeline');
  assert.ok(tlPrivate);
  assert.equal(tlPrivate.effectiveAction, 'under_development');
  assert.equal(tlPrivate.effectiveBadge, 'In Progress');
  assert.equal(menuPrivate.some((m) => m.id === 'social'), false); // explicitly hidden stays hidden
  assert.equal(evaluatePageAccess('timeline', archive, cfg, { isAdmin: false }).access, 'under_development');

  cfg.siteMode = 'public_demo';
  const menuDemo = resolveNavigationMenu(archive, cfg, null, { isAdmin: false });
  const gardenDemo = menuDemo.find((m) => m.id === 'garden');
  assert.ok(gardenDemo);
  assert.equal(gardenDemo.effectiveAction, 'open');
  const mediaDemo = menuDemo.find((m) => m.id === 'media');
  assert.ok(mediaDemo);
  assert.equal(mediaDemo.effectiveAction, 'under_development');
  assert.equal(mediaDemo.effectiveBadge, 'In Progress');
  assert.equal(resolvePublicArchiveView(archive, cfg, { isAdmin: false }).mediaItems.length, 0);
});

test('Scenario 10: Menu Under Dev blocks access & records, and keepTopMenuVisible strictly obeys active site mode status labels', () => {
  const archive = createBaseArchive();
  archive.memories = [
    {
      id: 'mem1', promptKey: 'general', format: 'text', title: 'Published Story', body: 'Body',
      contributorName: 'Friend', isAnonymous: false, category: '', mediaUrl: '', dateLabel: '2020',
      status: 'approved', isPrivate: false, consentGiven: true,
    },
  ];

  const cfg = createDefaultPublicVisibilityConfig();
  cfg.siteMode = 'full_public';
  cfg.keepTopMenuVisible = true;
  cfg.pages.memories.status = 'published';
  cfg.pages.memories.includeInDemo = true;
  const memMenu = cfg.menuItems.find((m) => m.id === 'memories')!;
  memMenu.mode = 'under_development';

  // Even though pageRule is published, menu mode Under Dev MUST block page access & records
  const memAccess = evaluatePageAccess('memories', archive, cfg, { isAdmin: false });
  assert.equal(memAccess.access, 'under_development');
  assert.equal(resolvePublicArchiveView(archive, cfg, { isAdmin: false }).memories.length, 0);

  // Private mode shows Private Preparation notice label on click, never content
  cfg.siteMode = 'development_private';
  memMenu.mode = 'visible';
  const privAccess = evaluatePageAccess('memories', archive, cfg, { isAdmin: false });
  assert.equal(privAccess.access, 'under_development');
  assert.equal(privAccess.notice.statusLabel, 'Private Preparation');

  // Public Demo mode shows Not in Public Demo notice for non-demo page while keeping heading visible
  cfg.siteMode = 'public_demo';
  cfg.pages.memories.includeInDemo = false;
  const demoMenu = resolveNavigationMenu(archive, cfg, null, { isAdmin: false });
  assert.equal(demoMenu.find((m) => m.id === 'memories')?.effectiveAction, 'under_development');
  const demoAccess = evaluatePageAccess('memories', archive, cfg, { isAdmin: false });
  assert.equal(demoAccess.access, 'hidden');
  assert.equal(demoAccess.notice.statusLabel, 'Not in Public Demo');
  assert.equal(resolvePublicArchiveView(archive, cfg, { isAdmin: false }).memories.length, 0);
});

test('Scenario 11: keepTopMenuVisible round-trips through JSON config and shows Top Bar headings in Private mode without exposing content', () => {
  const archive = createBaseArchive();
  const cfg = createDefaultPublicVisibilityConfig();
  cfg.siteMode = 'development_private';
  cfg.keepTopMenuVisible = true;

  // Simulate Firestore configJson save + load round-trip
  const reloaded = JSON.parse(JSON.stringify(cfg));
  assert.equal(reloaded.keepTopMenuVisible, true);
  assert.equal(reloaded.siteMode, 'development_private');

  const resolvedMenu = resolveNavigationMenu(archive, reloaded, null, { isAdmin: false });
  const topBarItems = resolvedMenu.filter(
    (m) => m.showDesktop && m.showInPrimaryBar && m.id !== 'home' && m.effectiveAction !== 'hide',
  );
  assert.deepEqual(topBarItems.map((m) => m.id), ['wall', 'timeline', 'garden', 'time']);
  assert.ok(topBarItems.every((m) => m.effectiveAction === 'under_development' && m.effectiveBadge === 'In Progress'));
  for (const item of topBarItems) {
    const access = evaluatePageAccess(item.id, archive, reloaded, { isAdmin: false });
    assert.equal(access.access, 'under_development');
  }
});

test('Scenario 12: Selective allowInPrivate opens chosen tabs in Private Mode without switching siteMode or leaking other collections', () => {
  const archive = createBaseArchive();
  archive.conversations = [
    {
      id: 'conv_pub',
      platform: 'whatsapp',
      title: 'Evening Check-in',
      groupType: 'private',
      participants: ['Friend'],
      sourceLabel: 'WhatsApp',
      dateStart: '2022',
      dateEnd: '2022',
      description: 'Approved conversation',
      messageCount: 12,
      status: 'approved',
      isPrivate: false,
    },
    {
      id: 'conv_priv',
      platform: 'whatsapp',
      title: 'Private Note',
      groupType: 'private',
      participants: ['Family'],
      sourceLabel: 'WhatsApp',
      dateStart: '2022',
      dateEnd: '2022',
      description: 'Private conversation',
      messageCount: 5,
      status: 'approved',
      isPrivate: true,
    },
  ];
  archive.mediaItems = [
    {
      id: 'ph1',
      mediaType: 'photo',
      title: 'Mountain',
      caption: '',
      album: 'Trips',
      originalDate: '2021',
      datePrecision: 'exact',
      locationName: '',
      peopleTags: [],
      source: 'upload',
      mediaUrl: 'https://example.com/1.jpg',
      isFeatured: true,
      isSharedFromChat: false,
      status: 'approved',
      isPrivate: false,
    },
  ];
  const events: LifeEvent[] = [
    {
      id: 'ev_pub',
      title: 'Graduation',
      description: 'Milestone',
      category: 'education',
      customCategoryLabel: '',
      accentColor: '#829B82',
      importance: 'major',
      dateStart: '2020-06-01',
      dateEnd: '',
      datePrecision: 'exact',
      isDateApproximate: false,
      isOpenEnded: false,
      isLifePeriod: false,
      chapterId: '',
      location: '',
      sourceType: 'family',
      sourceDescription: '',
      verificationStatus: 'verified',
      visibility: 'public',
      displayOrder: 1,
      archiveLinkLabel: '',
      archiveLinkQuery: '',
      createdBy: 'admin',
    },
    {
      id: 'ev_priv',
      title: 'Hidden Milestone',
      description: '',
      category: 'childhood',
      customCategoryLabel: '',
      accentColor: '#C99470',
      importance: 'minor',
      dateStart: '2008-01-01',
      dateEnd: '',
      datePrecision: 'exact',
      isDateApproximate: false,
      isOpenEnded: false,
      isLifePeriod: false,
      chapterId: '',
      location: '',
      sourceType: 'family',
      sourceDescription: '',
      verificationStatus: 'verified',
      visibility: 'private',
      displayOrder: 2,
      archiveLinkLabel: '',
      archiveLinkQuery: '',
      createdBy: 'admin',
    },
  ];

  const cfg = createDefaultPublicVisibilityConfig();
  cfg.siteMode = 'development_private';
  cfg.keepTopMenuVisible = true;
  // Explicitly allow ONLY conversations ('Chats') and timeline while staying in Private Mode
  cfg.pages.conversations.status = 'published';
  cfg.pages.conversations.allowInPrivate = true;
  cfg.pages.timeline.status = 'published';
  cfg.pages.timeline.allowInPrivate = true;
  cfg.pages.media.status = 'published'; // Even if status is published, allowInPrivate is false

  assert.equal(cfg.siteMode, 'development_private');

  // Chosen pages open normally without Demo badge; private records still filtered out
  const convAccess = evaluatePageAccess('conversations', archive, cfg, { isAdmin: false });
  assert.equal(convAccess.access, 'allow');
  if (convAccess.access === 'allow') {
    assert.equal(convAccess.showDemoBadge, false);
  }
  const tlAccess = evaluatePageAccess('timeline', archive, cfg, { isAdmin: false, lifeEventsCount: 1 });
  assert.equal(tlAccess.access, 'allow');

  // Non-selected pages stay behind Private Preparation notice
  const mediaAccess = evaluatePageAccess('media', archive, cfg, { isAdmin: false });
  assert.equal(mediaAccess.access, 'under_development');
  assert.equal(mediaAccess.notice.statusLabel, 'Private Preparation');
  assert.equal(evaluatePageAccess('garden', archive, cfg, { isAdmin: false }).access, 'under_development');
  assert.equal(evaluatePageAccess('home', archive, cfg, { isAdmin: false }).access, 'under_development');

  // Only approved public records for allowed collections appear
  const resolved = resolvePublicArchiveView(archive, cfg, { isAdmin: false });
  assert.deepEqual(resolved.conversations.map((c) => c.id), ['conv_pub']);
  assert.equal(resolved.mediaItems.length, 0);
  assert.deepEqual(resolvePublicLifeEvents(events, cfg, { isAdmin: false }).map((e) => e.id), ['ev_pub']);

  // Navigation keeps selected tabs open without Soon badge and other tabs as Soon
  const readiness = analyzeContentReadiness(archive, events, {
    publicConfig: cfg,
    adminState: createDefaultVisibilityAdminState(),
  });
  assert.equal(readiness.pages.conversations.effectivePublicVisibility, 'visible');
  assert.equal(readiness.pages.timeline.effectivePublicVisibility, 'visible');
  assert.equal(readiness.pages.media.effectivePublicVisibility, 'hidden');

  const menu = resolveNavigationMenu(archive, cfg, readiness, { isAdmin: false, lifeEventsCount: 1 });
  const chatsMenu = menu.find((m) => m.id === 'conversations');
  const tlMenu = menu.find((m) => m.id === 'timeline');
  const wallMenu = menu.find((m) => m.id === 'wall');
  assert.ok(chatsMenu && tlMenu && wallMenu);
  assert.equal(chatsMenu.effectiveAction, 'open');
  assert.equal(chatsMenu.effectiveBadge, undefined);
  assert.equal(tlMenu.effectiveAction, 'open');
  assert.equal(tlMenu.effectiveBadge, undefined);
  assert.equal(wallMenu.effectiveAction, 'under_development');
  assert.equal(wallMenu.effectiveBadge, 'In Progress');
});
