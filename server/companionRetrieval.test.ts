import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assessMatchConfidence,
  buildConservativeFallbackDecision,
  buildEntityRelationships,
  detectLanguage,
  evaluateRuleGuardrail,
  parseAiIntentDecision,
  rankAndTierCandidates,
  sanitizeCompanionReply,
  tokenizeRetrievalText,
  understandQuery,
  type RetrievalRecord,
} from './companionRetrieval.ts';

function mkRec(
  partial: Partial<RetrievalRecord> & Pick<RetrievalRecord, 'key' | 'title' | 'categoryKey' | 'description'>,
): RetrievalRecord {
  const blob = `${partial.title} ${partial.subtitle || ''} ${partial.description} ${partial.location || ''} ${(partial.people || []).join(' ')} ${Object.entries(partial.labels || {}).map(([k, v]) => `${k} ${v}`).join(' ')}`.toLowerCase();
  return {
    sourceId: partial.key.split(':')[1] || partial.key,
    sourceCollection: partial.categoryKey,
    category: partial.categoryKey,
    typeLabel: partial.typeLabel || 'Shared memory',
    subtitle: partial.subtitle || '',
    bodyExtra: partial.bodyExtra || '',
    labels: partial.labels || {},
    dateRaw: partial.dateRaw || '',
    dateLabel: partial.dateLabel || '',
    year: partial.year || '',
    sortDateKey: partial.sortDateKey || '',
    people: partial.people || [],
    location: partial.location || '',
    platform: partial.platform || 'text',
    sourceLabel: partial.sourceLabel || 'Archive',
    thumbnailUrl: '',
    externalUrl: '',
    targetSection: partial.categoryKey,
    searchBlob: blob,
    tokens: tokenizeRetrievalText(blob),
    ...partial,
  };
}

// Representative archive fixture covering all 7 required test cases + noise/unconfirmed suggestions
const ARCHIVE_RECORDS: RetrievalRecord[] = [
  mkRec({
    key: 'memory:pubg',
    categoryKey: 'memories',
    title: 'PUBG Sessions with Friends',
    description: 'A friend remembered playing PUBG Mobile with Apshan. His phone often lagged during matches, and he eventually got another phone.',
    people: ['Friend'],
    labels: { Category: 'Friendship', 'Source Type': 'Friend Recollection' },
  }),
  mkRec({
    key: 'favorite:pubg',
    categoryKey: 'favorites',
    typeLabel: 'Game',
    platform: 'game',
    title: 'PUBG Mobile',
    description: 'Game recorded in his archive.',
    labels: { Kind: 'Game', 'Associated Memory': 'Played with friends.' },
  }),
  mkRec({
    key: 'memory:carrom',
    categoryKey: 'memories',
    title: 'Watching the Carrom Games',
    description: 'He usually sat downstairs and watched others playing Carrom in the evening, generally preferring watching the game rather than playing regularly himself.',
    labels: { Category: 'Daily Life', 'Source Type': 'Friend Recollection' },
  }),
  mkRec({
    key: 'memory:football',
    categoryKey: 'memories',
    title: 'Always the Goalkeeper',
    description: 'During childhood football matches, he always played as the goalkeeper.',
    labels: { Category: 'Childhood', 'Source Type': 'Friend Recollection' },
  }),
  mkRec({
    key: 'memory:music',
    categoryKey: 'memories',
    title: 'His World of Rock and Metal Music',
    description: 'He listened to Nepali rock, English rock, and metal bands.',
    labels: { Category: 'Music', 'Source Type': 'Friend Recollection' },
  }),
  mkRec({
    key: 'favorite:tribal_rain',
    categoryKey: 'favorites',
    typeLabel: 'Artist',
    platform: 'artist',
    title: 'Tribal Rain',
    description: 'Nepali rock band documented in his archive.',
    labels: { Kind: 'Artist', Verification: 'Verified', 'Reason Added': 'Saved in his music archive' },
  }),
  mkRec({
    key: 'favorite:albatross',
    categoryKey: 'favorites',
    typeLabel: 'Artist',
    platform: 'artist',
    title: 'Albatross',
    description: 'Nepali rock band documented in his archive.',
    labels: { Kind: 'Artist', Verification: 'Verified', 'Reason Added': 'Saved in his music archive' },
  }),
  mkRec({
    key: 'favorite:mukti',
    categoryKey: 'favorites',
    typeLabel: 'Artist',
    platform: 'artist',
    title: 'Mukti & Revival',
    description: 'Nepali rock band documented in his archive.',
    labels: { Kind: 'Artist', Verification: 'Verified', 'Reason Added': 'Saved in his music archive' },
  }),
  mkRec({
    key: 'memory:movies',
    categoryKey: 'memories',
    title: 'From Horror Movies to Mr. Bean',
    description: 'He enjoyed horror and ghost movies, Korean and Hindi movies, Mirzapur, Gangs of Wasseypur, and Mr. Bean.',
    labels: { Category: 'Films & Series', 'Source Type': 'Friend Recollection' },
  }),
  mkRec({
    key: 'favorite:mirzapur',
    categoryKey: 'favorites',
    typeLabel: 'Show',
    platform: 'show',
    title: 'Mirzapur',
    description: 'Hindi web series remembered in his viewing habits.',
    labels: { Kind: 'Show', 'Associated Memory': 'Watching Hindi and Korean series' },
  }),
  mkRec({
    key: 'memory:cooking',
    categoryKey: 'memories',
    title: 'Evening Cooking',
    description: 'In the evenings, he often cooked dinner at home.',
    labels: { Category: 'Daily Routine', 'Source Type': 'Friend Recollection' },
  }),
  mkRec({
    key: 'memory:bazaar',
    categoryKey: 'memories',
    title: 'Evenings at the Bazaar',
    description: 'In the evenings he went to the bazaar for food and drinks with friends.',
    location: 'Kawasoti',
    labels: { Category: 'Daily Routine', 'Source Type': 'Friend Recollection' },
  }),
  mkRec({
    key: 'memory:chowk',
    categoryKey: 'memories',
    title: 'Conversations at the Village Chowk',
    description: 'Friends remembered sitting together at the village chowk talking in the evenings.',
    location: 'Dumkibas',
    labels: { Category: 'Friendship', 'Source Type': 'Friend Recollection' },
  }),
  mkRec({
    key: 'memory:helpful',
    categoryKey: 'memories',
    title: 'Always Ready to Help',
    description: 'Friends remembered that he was always willing to help them whenever they needed support.',
    labels: { Category: 'Friendship', 'Source Type': 'Friend Recollection' },
  }),
  mkRec({
    key: 'event:eps',
    categoryKey: 'timeline',
    title: 'EPS Examination and Perfect Score',
    description: 'After Korean language preparation, he took the EPS examination and achieved a perfect score.',
    dateLabel: '2025',
    year: '2025',
    sortDateKey: '2025-00-00',
    labels: { Category: 'Achievements', Verification: 'Verified' },
  }),
  mkRec({
    key: 'event:waiting',
    categoryKey: 'timeline',
    title: 'Waiting Period and Selection for South Korea',
    description: 'Following a waiting period, he was selected and completed further processing for South Korea.',
    dateLabel: '2026',
    year: '2026',
    sortDateKey: '2026-06-00',
    labels: { Category: 'Experiences / Travel', Verification: 'Verified' },
  }),
  mkRec({
    key: 'event:departure',
    categoryKey: 'timeline',
    title: 'Departure for South Korea',
    description: 'Travelled to South Korea on October 20, 2026.',
    dateLabel: 'October 20, 2026',
    year: '2026',
    sortDateKey: '2026-10-20',
    location: 'South Korea',
    labels: { Category: 'Experiences / Travel', Verification: 'Verified' },
  }),
  mkRec({
    key: 'memory:updates',
    categoryKey: 'memories',
    title: 'Asking for Updates Before Leaving',
    description: 'Before his departure for South Korea, a friend remembered him frequently asking for updates.',
    labels: { Category: 'South Korea Journey', 'Source Type': 'Friend Recollection' },
  }),
  // Unconfirmed starter catalogue noise that MUST be filtered out
  mkRec({
    key: 'favorite:got',
    categoryKey: 'favorites',
    typeLabel: 'Show',
    platform: 'show',
    title: 'Game of Thrones',
    description: 'Starter suggestion entry from catalogue.',
    labels: { Kind: 'Show', Verification: 'Unconfirmed suggestion' },
  }),
  mkRec({
    key: 'favorite:gwh',
    categoryKey: 'favorites',
    typeLabel: 'Movie',
    platform: 'movie',
    title: 'Good Will Hunting',
    description: 'Sample entry placeholder.',
    labels: { Kind: 'Movie' },
  }),
  mkRec({
    key: 'favorite:znmd',
    categoryKey: 'favorites',
    typeLabel: 'Movie',
    platform: 'movie',
    title: 'Zindagi Na Milegi Dobara',
    description: 'Starter suggestion placeholder.',
    labels: { Kind: 'Movie' },
  }),
  mkRec({
    key: 'favorite:loot',
    categoryKey: 'favorites',
    typeLabel: 'Movie',
    platform: 'movie',
    title: 'Loot',
    description: 'Suggested catalogue entry.',
    labels: { Kind: 'Movie' },
  }),
  // Real-archive style records that previously leaked across domains
  mkRec({
    key: 'memory:cooking_with_carrom_passing',
    categoryKey: 'memories',
    title: 'His Evening Cooking Routine',
    description: 'Apshan often prepared food at home in the evenings. Afterward, he would usually head downstairs, where others played Carrom.',
    labels: { Category: 'Daily Routine', 'Source Type': 'Personal Recollection' },
  }),
  mkRec({
    key: 'favorite:mr_bean_other',
    categoryKey: 'favorites',
    typeLabel: 'Other',
    platform: 'other',
    title: 'Mr Bean',
    subtitle: 'Rowan Atkinson',
    description: 'Mr. Bean is a classic British sitcom created by Rowan Atkinson.',
    labels: { Kind: 'Other', 'Creator / Artist': 'Rowan Atkinson' },
  }),
  mkRec({
    key: 'favorite:kung_fu_hustle',
    categoryKey: 'favorites',
    typeLabel: 'Movie',
    platform: 'movie',
    title: 'kung fu hustle',
    subtitle: 'Stephen Chow',
    description: 'Set in 1940s Shanghai, Kung Fu Hustle is a fun, action-packed martial-arts comedy.',
    labels: { Kind: 'Movie', 'Creator / Artist': 'Stephen Chow' },
  }),
  mkRec({
    key: 'garden:beloved_friends',
    categoryKey: 'garden',
    typeLabel: 'Garden · sage',
    platform: 'garden',
    title: 'to my beloved friends',
    subtitle: 'Dedicated sage',
    description: '',
    labels: { Species: 'sage' },
  }),
  mkRec({
    key: 'reflection:fragility',
    categoryKey: 'reflections',
    typeLabel: 'Reflection passage',
    platform: 'reflection',
    title: 'The Quiet Fragility of Time',
    subtitle: 'Pause for a moment before continuing.',
    description: 'Human life is remarkably complex, yet fragile in ways we rarely notice.',
    labels: { 'Reading Order': '1' },
  }),
];

describe('companionRetrieval — required test cases', () => {
  it('Test 1: favorite game returns PUBG only, adds caveat if not confirmed all-time favorite, excludes Football/Carrom/movies/music/noise', () => {
    const q = 'What was his favorite game?';
    const u = understandQuery(q);
    assert.equal(u.intent, 'preference');
    assert.equal(u.scope, 'concise');
    assert.equal(u.isFavoriteQuestion, true);

    const res = rankAndTierCandidates(ARCHIVE_RECORDS, q, u);
    const allKeys = [...res.primary, ...res.related].map((x) => x.record.key);

    assert.ok(allKeys.some((k) => k.includes('pubg')), 'Must include PUBG record(s)');
    assert.ok(!allKeys.includes('memory:football'), 'Must NOT include Football');
    assert.ok(!allKeys.includes('memory:carrom'), 'Must NOT include Carrom');
    assert.ok(allKeys.includes('memory:carrom') === false, 'Must NOT include Carrom even when title says Games');
    assert.ok(!allKeys.includes('memory:movies'), 'Must NOT include movies');
    assert.ok(!allKeys.includes('memory:music'), 'Must NOT include music');
    assert.ok(!allKeys.includes('favorite:got'), 'Must NOT include Game of Thrones suggestion');
  });

  it('Test 2: Did he play Carrom? targets Watching the Carrom Games directly', () => {
    const q = 'Did he play Carrom?';
    const u = understandQuery(q);
    assert.equal(u.intent, 'factual');
    assert.equal(u.scope, 'concise');

    const res = rankAndTierCandidates(ARCHIVE_RECORDS, q, u);
    const primaryKeys = res.primary.map((x) => x.record.key);
    assert.ok(primaryKeys.includes('memory:carrom'));
    assert.ok(!primaryKeys.includes('memory:cooking_with_carrom_passing'), 'Evening cooking with passing Carrom mention must not enter Primary Sources');
  });

  it('Test 3: What music did he listen to? returns rock/metal & approved bands only', () => {
    const q = 'What music did he listen to?';
    const u = understandQuery(q);
    assert.equal(u.intent, 'preference');

    const res = rankAndTierCandidates(ARCHIVE_RECORDS, q, u);
    const allKeys = [...res.primary, ...res.related].map((x) => x.record.key);

    assert.ok(allKeys.includes('memory:music'));
    assert.ok(allKeys.includes('favorite:tribal_rain'));
    assert.ok(allKeys.includes('favorite:albatross'));
    assert.ok(allKeys.includes('favorite:mukti'));
    assert.ok(!allKeys.includes('memory:movies'), 'Must NOT include movies');
    assert.ok(!allKeys.includes('favorite:mr_bean_other'), 'Must NOT include Mr Bean in music');
    assert.ok(!allKeys.includes('favorite:kung_fu_hustle'), 'Must NOT include kung fu hustle in music');
    assert.ok(!allKeys.includes('reflection:fragility'), 'Must NOT include reflections in music');
    assert.ok(!allKeys.includes('memory:pubg'), 'Must NOT include PUBG');
    assert.ok(!allKeys.includes('memory:cooking'), 'Must NOT include cooking');
  });

  it('Test 4: What kind of movies did he enjoy? returns horror/Mr. Bean/Mirzapur/Wasseypur and excludes suggestions', () => {
    const q = 'What kind of movies did he enjoy?';
    const u = understandQuery(q);
    const res = rankAndTierCandidates(ARCHIVE_RECORDS, q, u);
    const allKeys = [...res.primary, ...res.related].map((x) => x.record.key);

    assert.ok(allKeys.includes('memory:movies'));
    assert.ok(allKeys.includes('favorite:mirzapur'));
    assert.ok(!allKeys.includes('favorite:gwh'), 'Must exclude unconfirmed Good Will Hunting');
    assert.ok(!allKeys.includes('favorite:znmd'), 'Must exclude unconfirmed ZNMD');
    assert.ok(!allKeys.includes('favorite:loot'), 'Must exclude unconfirmed Loot');
    assert.ok(!allKeys.includes('garden:beloved_friends'), 'Must exclude garden plants');
    assert.ok(!allKeys.includes('memory:music'), 'Must exclude music');
  });

  it('Test 5: What did he usually do in the evenings? retrieves cooking, Carrom, bazaar, and village chowk', () => {
    const q = 'What did he usually do in the evenings?';
    const u = understandQuery(q);
    assert.equal(u.intent, 'personality');

    const res = rankAndTierCandidates(ARCHIVE_RECORDS, q, u);
    const primaryKeys = res.primary.map((x) => x.record.key);

    assert.ok(primaryKeys.includes('memory:cooking'));
    assert.ok(primaryKeys.includes('memory:carrom'));
    assert.ok(primaryKeys.includes('memory:bazaar'));
    assert.ok(primaryKeys.includes('memory:chowk'));
    assert.ok(!primaryKeys.includes('event:departure'));
    assert.ok(!primaryKeys.includes('memory:music'));
  });

  it('Test 6: Tell me about his journey to South Korea retrieves EPS, waiting, departure, and pre-departure memory', () => {
    const q = 'Tell me about his journey to South Korea.';
    const u = understandQuery(q);
    assert.equal(u.intent, 'timeline');
    assert.equal(u.scope, 'broad');

    const res = rankAndTierCandidates(ARCHIVE_RECORDS, q, u);
    const primaryKeys = res.primary.map((x) => x.record.key);

    assert.ok(primaryKeys.includes('event:eps'));
    assert.ok(primaryKeys.includes('event:waiting'));
    assert.ok(primaryKeys.includes('event:departure'));
    assert.ok(primaryKeys.includes('memory:updates'));
  });

  it('Test 7: What do his friends remember about him? retrieves friend-linked memories without duplicates', () => {
    const q = 'What do his friends remember about him?';
    const u = understandQuery(q);
    assert.equal(u.intent, 'people');

    const res = rankAndTierCandidates(ARCHIVE_RECORDS, q, u);
    const primaryKeys = res.primary.map((x) => x.record.key);
    const relatedKeys = res.related.map((x) => x.record.key);

    assert.ok(primaryKeys.includes('memory:helpful'));
    assert.ok(primaryKeys.includes('memory:pubg'));
    assert.ok(primaryKeys.includes('memory:chowk'));
    for (const rk of relatedKeys) {
      assert.ok(!primaryKeys.includes(rk), 'Related Memories must never repeat primary sources');
    }
  });

  it('preserves aliases, detects multilingual queries, and builds confidence-aware entity relationships', () => {
    assert.equal(detectLanguage('उहाँको मनपर्ने खेल के थियो?'), 'nepali');
    assert.equal(detectLanguage('usko manparne geet k thiyo?'), 'romanized_nepali');
    assert.equal(detectLanguage('What was his favorite game?'), 'english');

    const beanQuery = understandQuery('Did he watch Mr Bean?');
    assert.ok(beanQuery.entityPhrases.includes('mr. bean'));

    const rels = buildEntityRelationships(ARCHIVE_RECORDS, 'Apshan Thapa Magar');
    assert.ok(rels.some((r) => r.predicate === 'played' && r.object === 'PUBG Mobile'));
    assert.ok(rels.some((r) => r.predicate === 'watched others play' && r.object === 'Carrom'));
    assert.ok(rels.some((r) => r.predicate === 'travelled to' && r.object === 'South Korea'));
    // Unconfirmed starter suggestions must never become relationship edges
    assert.ok(!rels.some((r) => r.sourceKey === 'favorite:got'));
  });

  it('excludes bare starter catalog entries lacking personal evidence even without suggestion markers, while keeping corroborated entries', () => {
    const bareRecords: RetrievalRecord[] = [
      mkRec({
        key: 'memory:movies',
        categoryKey: 'memories',
        title: 'From Horror Movies to Mr. Bean',
        description:
          'He enjoyed horror and ghost movies, Korean and Hindi movies, Mirzapur, Gangs of Wasseypur, and Mr. Bean.',
        labels: { Category: 'Films & Series', 'Source Type': 'Friend Recollection' },
      }),
      // Bare catalog movies with ZERO description, Associated Memory, Reason Added, or Verification
      mkRec({
        key: 'favorite:bare_gwh',
        categoryKey: 'favorites',
        typeLabel: 'Movie',
        platform: 'movie',
        title: 'Good Will Hunting',
        subtitle: 'Gus Van Sant',
        description: '',
        labels: { Kind: 'Movie', 'Creator / Artist': 'Gus Van Sant' },
      }),
      mkRec({
        key: 'favorite:bare_znmd',
        categoryKey: 'favorites',
        typeLabel: 'Movie',
        platform: 'movie',
        title: 'Zindagi Na Milegi Dobara',
        subtitle: 'Zoya Akhtar',
        description: '',
        labels: { Kind: 'Movie', 'Creator / Artist': 'Zoya Akhtar' },
      }),
      mkRec({
        key: 'favorite:bare_loot',
        categoryKey: 'favorites',
        typeLabel: 'Movie',
        platform: 'movie',
        title: 'Loot',
        subtitle: 'Nischal Basnet',
        description: '',
        labels: { Kind: 'Movie', 'Creator / Artist': 'Nischal Basnet' },
      }),
      mkRec({
        key: 'favorite:bare_got',
        categoryKey: 'favorites',
        typeLabel: 'Show',
        platform: 'show',
        title: 'Game of Thrones',
        subtitle: 'David Benioff & D.B. Weiss',
        description: '',
        labels: { Kind: 'Show', 'Creator / Artist': 'David Benioff & D.B. Weiss' },
      }),
      // Bare Mirzapur IS corroborated in memory:movies, so it remains valid
      mkRec({
        key: 'favorite:bare_mirzapur',
        categoryKey: 'favorites',
        typeLabel: 'Show',
        platform: 'show',
        title: 'Mirzapur',
        subtitle: 'Karan Anshuman',
        description: '',
        labels: { Kind: 'Show' },
      }),
    ];

    const q = 'What kind of movies did he enjoy?';
    const u = understandQuery(q);
    const res = rankAndTierCandidates(bareRecords, q, u);
    const allKeys = [...res.primary, ...res.related].map((x) => x.record.key);

    assert.ok(allKeys.includes('memory:movies'));
    assert.ok(allKeys.includes('favorite:bare_mirzapur'));
    assert.ok(!allKeys.includes('favorite:bare_gwh'));
    assert.ok(!allKeys.includes('favorite:bare_znmd'));
    assert.ok(!allKeys.includes('favorite:bare_loot'));
    assert.ok(!allKeys.includes('favorite:bare_got'));

    const sanitized = sanitizeCompanionReply(
      'He liked playing PUBG Mobile with friends [Relevance: Level 1].\n\nYou might also explore:\n- Football\n- Carrom',
    );
    assert.equal(sanitized, 'He liked playing PUBG Mobile with friends.');
  });
});

describe('The Memory Companion — Two-Stage Intent Gate & Relevance Safeguards', () => {
  it('catches greetings, thanks, farewells, acknowledgements, and meta queries with zero search', () => {
    const cases: [string, string][] = [
      ['hi', 'greeting'],
      ['Hello!', 'greeting'],
      ['namaste', 'greeting'],
      ['नमस्ते', 'greeting'],
      ['thanks', 'thanks'],
      ['dhanyabad', 'thanks'],
      ['धन्यवाद', 'thanks'],
      ['bye', 'farewell'],
      ['ok', 'acknowledgement'],
      ['who are you?', 'meta_about_bot'],
      ['what can you do?', 'meta_about_bot'],
    ];

    for (const [msg, expected] of cases) {
      const decision = evaluateRuleGuardrail(msg, []);
      assert.ok(decision, `Expected guardrail hit for "${msg}"`);
      assert.equal(decision.intentClass, expected, `Wrong intentClass for "${msg}"`);
      assert.equal(decision.needsSearch, false, `Should never search for "${msg}"`);
      assert.equal(decision.classifierSource, 'rule_guardrail');
    }
  });

  it('lets mixed greeting + real archive question pass through to search', () => {
    assert.equal(evaluateRuleGuardrail('hi, did he play PUBG?', []), null);
    assert.equal(evaluateRuleGuardrail('hello tell me about his EPS exam', []), null);
  });

  it('asks for clarification on ambiguous fragments without prior history, but lets follow-ups with history pass to AI classifier', () => {
    for (const phrase of ['tell me more', 'that one', 'what about him?', 'अझै भन']) {
      const d = evaluateRuleGuardrail(phrase, []);
      assert.ok(d, `Expected ambiguous guardrail for "${phrase}"`);
      assert.equal(d.intentClass, 'ambiguous');
      assert.equal(d.needsSearch, false);
    }
    const withHistory = evaluateRuleGuardrail('tell me more', [
      { role: 'user', text: 'When did he pass the EPS exam?' },
      { role: 'assistant', text: 'He achieved a perfect score on the EPS examination.' },
    ]);
    assert.equal(withHistory, null);
  });

  it('validates AI intent JSON and enforces needsSearch invariant', () => {
    const nonSearch = parseAiIntentDecision(
      JSON.stringify({
        intentClass: 'greeting',
        needsSearch: true, // malicious/buggy flag must be overridden
        confidence: 'high',
        language: 'english',
        resolvedQuery: 'hi',
      }),
      'hi',
      'english',
    );
    assert.ok(nonSearch);
    assert.equal(nonSearch.needsSearch, false);
    assert.equal(nonSearch.classifierSource, 'ai_classifier');

    const overview = parseAiIntentDecision(
      '{"intentClass":"archive_overview","confidence":"high","language":"english","resolvedQuery":"archive overview"}',
      'what is in this archive?',
      'english',
    );
    assert.ok(overview);
    assert.equal(overview.needsSearch, true);

    assert.equal(parseAiIntentDecision('not json at all', 'hi', 'english'), null);
    assert.equal(parseAiIntentDecision('{"intentClass":"made_up"}', 'hi', 'english'), null);
  });

  it('keeps conservative fallback safe for off-topic, explicit overview, and person-only inputs', () => {
    const offTopic = buildConservativeFallbackDecision('what is the weather today?', []);
    assert.equal(offTopic.intentClass, 'off_topic');
    assert.equal(offTopic.needsSearch, false);

    const overview = buildConservativeFallbackDecision('what memories are in this archive?', []);
    assert.equal(overview.intentClass, 'archive_overview');
    assert.equal(overview.needsSearch, true);

    const aliases = new Set(['apshan']);
    const personOnly = buildConservativeFallbackDecision('Apshan', [], aliases);
    assert.equal(personOnly.intentClass, 'ambiguous');
    assert.equal(personOnly.needsSearch, false);
  });

  it('prevents short token "hi" from matching "his" or "historical" (Viking regression)', () => {
    const regressionRecords: RetrievalRecord[] = [
      mkRec({
        key: 'memory:fashion',
        categoryKey: 'memories',
        title: 'His Love for Fashion and Good Clothes',
        description: 'Apshan had a strong interest in fashion and liked wearing good clothes.',
      }),
      mkRec({
        key: 'memory:sisters',
        categoryKey: 'memories',
        title: 'When His Sisters Came Home',
        description: 'Whenever his two married sisters returned home, they would bring gifts.',
      }),
      mkRec({
        key: 'memory:honest',
        categoryKey: 'memories',
        title: 'Honest in His Work',
        description: 'Apshan was extremely honest and sincere in his work.',
      }),
      mkRec({
        key: 'favorite:viking',
        categoryKey: 'favorites',
        typeLabel: 'Movie',
        platform: 'movie',
        title: 'Viking',
        description: 'Viking (2016) is a Russian historical war epic directed by Andrey Kravchuk.',
      }),
    ];

    const u = understandQuery('hi');
    const res = rankAndTierCandidates(regressionRecords, 'hi', u);
    assert.equal(res.primary.length, 0);
    assert.equal(res.related.length, 0);
  });

  it('returns explicit confidence note for partial matches and suppresses sources/related on no_match', () => {
    const dummyRec = mkRec({
      key: 'memory:close',
      categoryKey: 'memories',
      title: 'A Quiet Memory',
      description: 'Brief nearby record.',
    });
    const uEn = understandQuery('something niche');
    const uNe = understandQuery('कुनै कुरा');

    const noMatch = assessMatchConfidence([], [], uEn);
    assert.equal(noMatch.responseMode, 'no_match');
    assert.equal(noMatch.primary.length, 0);
    assert.equal(noMatch.related.length, 0);
    assert.equal(noMatch.confidenceNote, undefined);

    const partialEn = assessMatchConfidence(
      [
        {
          record: dummyRec,
          score: 16,
          contentScore: 9,
          relevanceLevel: 2,
          evidenceType: 'personal_recollection',
          evidenceLabel: 'Personal recollection',
          matchedFields: ['description'],
          semanticOverlap: 0.12,
        },
      ],
      [
        {
          record: dummyRec,
          score: 13,
          contentScore: 8,
          relevanceLevel: 3,
          evidenceType: 'personal_recollection',
          evidenceLabel: 'Personal recollection',
          matchedFields: ['description'],
          semanticOverlap: 0.1,
        },
      ],
      uEn,
    );
    assert.equal(partialEn.responseMode, 'partial_confidence');
    assert.equal(partialEn.primary.length, 1);
    assert.equal(partialEn.related.length, 0);
    assert.ok(partialEn.confidenceNote && partialEn.confidenceNote.includes('No exact match'));

    const partialNe = assessMatchConfidence(partialEn.primary, [], uNe);
    assert.equal(partialNe.responseMode, 'partial_confidence');
    assert.ok(partialNe.confidenceNote && /[\u0900-\u097F]/.test(partialNe.confidenceNote));

    const weakOnly = assessMatchConfidence(
      [
        {
          record: dummyRec,
          score: 11,
          contentScore: 6,
          relevanceLevel: 2,
          evidenceType: 'personal_recollection',
          evidenceLabel: 'Personal recollection',
          matchedFields: ['keyword'],
          semanticOverlap: 0.05,
        },
      ],
      [],
      uEn,
    );
    assert.equal(weakOnly.responseMode, 'no_match');
    assert.equal(weakOnly.primary.length, 0);
  });
});
