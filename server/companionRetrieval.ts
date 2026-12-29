/**
 * Pure, testable query understanding, hybrid retrieval, multi-stage relevance ranking,
 * entity relationship graph, and evidence attribution module for The Memory Companion.
 * Zero network or Firebase side effects.
 */

export type RetrievalCategoryKey =
  | 'profile'
  | 'timeline'
  | 'media'
  | 'conversations'
  | 'audio'
  | 'favorites'
  | 'social'
  | 'links'
  | 'documents'
  | 'places'
  | 'people'
  | 'museum'
  | 'memories'
  | 'quilt'
  | 'garden'
  | 'legacy'
  | 'table'
  | 'reflections';

export type RetrievalIntent =
  | 'factual'
  | 'preference'
  | 'personality'
  | 'specific_memory'
  | 'people'
  | 'place'
  | 'timeline'
  | 'conversation'
  | 'photo'
  | 'video'
  | 'audio'
  | 'music_links'
  | 'comparison'
  | 'collection'
  | 'overview'
  | 'reflection'
  | 'date'
  | 'related'
  | 'complex'
  | 'conversational'
  | 'clarifying'
  | 'off_topic'
  | 'general';

export type IntentClass =
  | 'greeting'
  | 'thanks'
  | 'farewell'
  | 'acknowledgement'
  | 'meta_about_bot'
  | 'chitchat'
  | 'off_topic'
  | 'ambiguous'
  | 'archive_overview'
  | 'archive_search';

export type ResponseMode =
  | 'conversational'
  | 'clarifying'
  | 'off_topic'
  | 'grounded'
  | 'partial_confidence'
  | 'no_match';

export type IntentConfidence = 'high' | 'medium' | 'low';

export type ClassifierSource = 'rule_guardrail' | 'ai_classifier' | 'rule_fallback';

export interface IntentDecision {
  intentClass: IntentClass;
  needsSearch: boolean;
  confidence: IntentConfidence;
  language: ResponseLanguage;
  resolvedQuery: string;
  topicHint?: string;
  clarificationPrompt?: string;
  classifierSource: ClassifierSource;
}

export type ResponseScope = 'concise' | 'context' | 'broad' | 'collection';

export type ResponseLanguage = 'english' | 'nepali' | 'romanized_nepali';

export type TopicFocus =
  | 'game'
  | 'carrom'
  | 'football'
  | 'music'
  | 'movie'
  | 'evening'
  | 'korea'
  | 'friends'
  | 'family'
  | 'fashion'
  | 'food'
  | 'fears'
  | 'places'
  | 'timeline'
  | 'conversation'
  | 'media'
  | 'general';

export type EvidenceType =
  | 'documented_fact'
  | 'personal_recollection'
  | 'awaiting_verification'
  | 'unverified_suggestion';

export type RelevanceLevel = 1 | 2 | 3 | 4;

export type RelationshipConfidence =
  | 'confirmed_in_record'
  | 'remembered_by_contributor'
  | 'inferred_connection'
  | 'unverified';

export interface EntityRelationship {
  subject: string;
  predicate: string;
  object: string;
  sourceKey: string;
  sourceTitle: string;
  confidence: RelationshipConfidence;
}

export interface RetrievalRecord {
  key: string;
  sourceId: string;
  categoryKey: Exclude<RetrievalCategoryKey, 'profile'>;
  sourceCollection: string;
  category: string;
  typeLabel: string;
  title: string;
  subtitle: string;
  description: string;
  bodyExtra: string;
  labels: Record<string, string>;
  dateRaw: string;
  dateLabel: string;
  year: string;
  sortDateKey: string;
  people: string[];
  location: string;
  platform: string;
  sourceLabel: string;
  archiveLinkQuery?: string;
  thumbnailUrl: string;
  externalUrl: string;
  targetSection: string;
  searchBlob: string;
  tokens: Set<string>;
  messageCount?: number;
}

export interface QueryUnderstanding {
  intent: RetrievalIntent;
  scope: ResponseScope;
  language: ResponseLanguage;
  topics: TopicFocus[];
  isFavoriteQuestion: boolean;
  isYesNoQuestion: boolean;
  isCollectionRequest: boolean;
  targetCategories: RetrievalCategoryKey[];
  expandedTerms: string[];
  entityPhrases: string[];
  yearHint: string;
  candidateLimit: number;
  primaryLimit: number;
  relatedLimit: number;
  thinkingLevel: 'minimal' | 'low' | 'medium';
  useFastModel: boolean;
  includeFullDossier: boolean;
  dossierSections: (RetrievalCategoryKey | 'stats')[];
  includeFullThreadSample: boolean;
}

export interface RankedRecord {
  record: RetrievalRecord;
  score: number;
  contentScore?: number;
  relevanceLevel: RelevanceLevel;
  evidenceType: EvidenceType;
  evidenceLabel: string;
  matchedFields: string[];
  semanticOverlap: number;
}

export interface TieredRetrievalOutput {
  primary: RankedRecord[];
  related: RankedRecord[];
  excludedCount: number;
  favoriteEvidenceNote?: string;
  contradictions: string[];
}

export const ALL_RETRIEVAL_CATEGORIES: RetrievalCategoryKey[] = [
  'profile',
  'timeline',
  'media',
  'conversations',
  'audio',
  'favorites',
  'social',
  'links',
  'documents',
  'places',
  'people',
  'museum',
  'memories',
  'quilt',
  'garden',
  'legacy',
  'table',
  'reflections',
];

// -----------------------------------------------------------------------------
// Stop Words & Controlled Aliases (NO cross-topic pollution!)
// -----------------------------------------------------------------------------
export const RETRIEVAL_STOP_WORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'what', 'which', 'who', 'whom', 'where', 'when', 'why', 'how',
  'a', 'an', 'in', 'on', 'at', 'to', 'of', 'for', 'from', 'with', 'about', 'and', 'or', 'but',
  'this', 'that', 'these', 'those', 'his', 'him', 'he', 'there', 'here', 'have', 'has', 'had',
  'can', 'could', 'would', 'should', 'do', 'does', 'did', 'me', 'tell', 'show', 'find', 'give',
  'list', 'any', 'some', 'all', 'please', 'archived', 'archive', 'memory', 'memories', 'usually',
  'often', 'always', 'ever', 'kind', 'type', 'really', 'very', 'much', 'many', 'also', 'just',
  'like', 'liked', 'enjoy', 'enjoyed', 'remember', 'remembered', 'known', 'recorded', 'saved',
  'k', 'ko', 'ma', 'lai', 'xa', 'cha', 'thiyo', 'ke', 'kaha', 'kasari', 'bhan', 'bhana', 'bata',
  'dekhau', 'dekhaunu', 'barema', 'sabai', 'pani', 'ra', 'ni', 'ho', 'hun', 'garna', 'gara',
  'usko', 'unle', 'unako', 'tapai', 'malai', 'kasto', 'kun',
  'hi', 'hello', 'hey', 'namaste', 'namaskar', 'thanks', 'thank', 'bye', 'goodbye', 'ok', 'okay',
  'dhanyabad', 'hola', 'hmm', 'uh',
]);

// Spelling-preserving canonical alias groups (never merges distinct entities)
const ENTITY_ALIAS_GROUPS: { canonical: string; aliases: string[] }[] = [
  { canonical: 'pubg mobile', aliases: ['pubg', 'pubg mobile', 'battlegrounds'] },
  { canonical: 'mr. bean', aliases: ['mr. bean', 'mr bean', 'mister bean'] },
  { canonical: 'gangs of wasseypur', aliases: ['gangs of wasseypur', 'wasseypur'] },
  { canonical: 'kawasoti', aliases: ['kawasoti', 'kawasoti, nepal', 'kawasoti nepal'] },
  { canonical: 'south korea', aliases: ['south korea', 'korea', 'korean', 'eps'] },
  { canonical: 'mukti & revival', aliases: ['mukti & revival', 'mukti and revival', 'mukti revival'] },
  { canonical: 'tribal rain', aliases: ['tribal rain'] },
  { canonical: 'albatross', aliases: ['albatross'] },
  { canonical: 'mirzapur', aliases: ['mirzapur'] },
  { canonical: 'kudapani hotel', aliases: ['kudapani hotel', 'kudapani'] },
  { canonical: 'baragare dhara', aliases: ['baragare dhara', 'baragare'] },
  { canonical: 'dumkibas', aliases: ['dumkibas'] },
  { canonical: 'village chowk', aliases: ['village chowk', 'chowk'] },
  { canonical: 'carrom', aliases: ['carrom', 'carrom board'] },
];

// Tight domain-scoped synonyms (keeps games, music, movies strictly isolated!)
const SCOPED_SYNONYMS: Record<string, string[]> = {
  // Nepali/English music
  geet: ['song', 'music', 'band', 'artist', 'rock', 'metal'],
  gana: ['song', 'music', 'band', 'artist'],
  sangit: ['song', 'music', 'band'],
  गीत: ['song', 'music', 'band', 'artist'],
  संगीत: ['music', 'song', 'band'],
  music: ['song', 'songs', 'band', 'bands', 'artist', 'artists', 'rock', 'metal', 'playlist'],
  song: ['songs', 'music', 'band', 'artist'],
  songs: ['song', 'music', 'band', 'artist'],
  band: ['bands', 'music', 'rock', 'metal', 'artist'],
  bands: ['band', 'music', 'rock', 'metal', 'artist'],
  listen: ['music', 'song', 'rock', 'metal', 'band', 'playlist'],
  listened: ['music', 'song', 'rock', 'metal', 'band', 'playlist'],
  // Movies / series (strictly isolated from music/games)
  film: ['movie', 'movies', 'cinema', 'series', 'show'],
  films: ['movie', 'movies', 'cinema', 'series', 'show'],
  movie: ['movies', 'film', 'films', 'series', 'show', 'horror', 'ghost', 'comedy'],
  movies: ['movie', 'film', 'films', 'series', 'show', 'horror', 'ghost', 'comedy'],
  series: ['show', 'shows', 'movie', 'movies', 'mirzapur'],
  shows: ['show', 'series', 'movie', 'movies'],
  फिल्म: ['movie', 'film', 'series', 'show'],
  // Games (strictly isolated — does NOT pull Carrom/Football into favorite game!)
  pubg: ['pubg mobile', 'game', 'gaming', 'match', 'matches', 'phone'],
  game: ['gaming', 'pubg', 'played'],
  games: ['game', 'gaming', 'pubg', 'played'],
  gaming: ['game', 'games', 'pubg'],
  खेल: ['game', 'games', 'pubg', 'football'],
  // Carrom (explicitly distinct)
  carrom: ['carrom', 'watching', 'board'],
  // Evening routines
  evening: ['evenings', 'cooking', 'cook', 'dinner', 'carrom', 'bazaar', 'food', 'drinks', 'chowk'],
  evenings: ['evening', 'cooking', 'cook', 'dinner', 'carrom', 'bazaar', 'food', 'drinks', 'chowk'],
  beluka: ['evening', 'cooking', 'bazaar', 'chowk', 'carrom'],
  साँझ: ['evening', 'cooking', 'bazaar', 'chowk'],
  // People / friends / family
  sathi: ['friend', 'friends', 'friendship', 'bisu', 'helpful', 'together'],
  साथी: ['friend', 'friends', 'friendship'],
  साथि: ['friend', 'friends', 'friendship'],
  friend: ['friends', 'friendship', 'sathi', 'together', 'helpful'],
  friends: ['friend', 'friendship', 'sathi', 'together', 'helpful'],
  parivar: ['family', 'parent', 'father', 'mother', 'sister', 'sisters', 'brother', 'phupu', 'phupaju'],
  परिवार: ['family', 'parent', 'father', 'mother', 'sister', 'brother'],
  // South Korea journey
  korea: ['south korea', 'korean', 'eps', 'exam', 'score', 'waiting', 'departure', 'farewell', 'visa', 'flight'],
  eps: ['korean', 'exam', 'score', 'south korea', 'language'],
  travel: ['journey', 'trip', 'departure', 'place', 'visited', 'south korea'],
  journey: ['travel', 'preparation', 'eps', 'waiting', 'selection', 'departure'],
  // Photos / videos / audio / conversations
  tasbir: ['photo', 'photograph', 'image', 'picture'],
  फोटो: ['photo', 'photograph'],
  तस्बिर: ['photo', 'photograph'],
  photo: ['photograph', 'picture', 'album'],
  photos: ['photograph', 'picture', 'album'],
  भिडियो: ['video'],
  kura: ['conversation', 'chat', 'message', 'messenger', 'whatsapp'],
  kurakani: ['conversation', 'chat', 'message'],
  कुराकानी: ['conversation', 'chat', 'message'],
  awaj: ['audio', 'voice', 'recording'],
  आवाज: ['audio', 'voice', 'recording'],
  // Fashion / clothes
  fashion: ['clothes', 'clothing', 'dressing', 'style', 'converse', 'shoes', 'outfit'],
  clothes: ['fashion', 'dressing', 'style', 'converse', 'shoes'],
  shoes: ['converse', 'clothes', 'fashion'],
  // Places
  thau: ['place', 'location', 'visited'],
  ठाउँ: ['place', 'location'],
  // Timeline
  janma: ['birth', 'born', 'beginning'],
  जन्म: ['birth', 'born', 'beginning'],
  balyakal: ['childhood', 'early', 'young'],
  बाल्यकाल: ['childhood', 'early', 'young'],
  padhai: ['education', 'school', 'college', 'study', 'korean'],
  काम: ['work', 'job', 'career'],
  kam: ['work', 'job', 'career'],
};

const KNOWN_UNCONFIRMED_CATALOGUE_MARKERS = [
  'starter suggestion',
  'suggested catalogue',
  'sample entry',
  'placeholder',
  'not confirmed',
  'unconfirmed suggestion',
  'demo entry',
];

// Generic famous starter titles that can be bulk-seeded without personal confirmation.
// Excluded unless they carry personal evidence (Associated Memory / Reason Added / description / Verified)
// or are directly corroborated in a personal recollection or timeline record.
const STARTER_CATALOGUE_TITLES = new Set([
  'bohemian rhapsody', 'imagine', 'hotel california', 'fix you', 'yellow',
  'perfect', 'someone like you', 'blinding lights', 'see you again', 'let her go',
  'tum hi ho', 'channa mereya', 'kal ho naa ho', 'tujhe dekha to', 'kun faya kun',
  'resham firiri', 'hataarindai, bataasindai', 'chitthi bhitra', 'parelima', 'yo mann ta mero nepali ho',
  'the shawshank redemption', 'interstellar', 'inception', 'the godfather', 'forrest gump',
  'the dark knight', 'titanic', 'spirited away', 'parasite', 'la la land',
  'the pursuit of happyness', 'good will hunting', '3 idiots', 'zindagi na milegi dobara',
  'dilwale dulhania le jayenge', 'lagaan', 'kabhi khushi kabhie gham', 'pashupati prasad',
  'kabaddi', 'loot', 'breaking bad', 'friends', 'game of thrones', 'stranger things',
  'the office (us)', 'sherlock', 'attack on titan', 'death note', 'naruto', 'one piece',
  'money heist', 'peaky blinders', 'better call saul', 'dark', 'chernobyl',
  'how i met your mother', 'avatar: the last airbender', 'planet earth', 'sacred games',
  'mirzapur',
]);

export function sanitizeCompanionReply(text: string): string {
  if (!text) return '';
  let cleaned = text.trim();
  // Strip any accidental trailing unsolicited recommendation / raw section blocks
  cleaned = cleaned.replace(
    /\n{1,2}(?:#{1,4}\s*)?(?:\*\*)?(?:You might also explore|Related Memories|Related records|Suggested follow-ups|Sources)(?:\*\*)?\s*:[\s\S]*$/i,
    '',
  );
  // Strip any accidental leaked internal relevance/score annotations
  cleaned = cleaned.replace(/\s*\[(?:Relevance:\s*Level\s*\d+|Score:\s*[\d.]+)\]/gi, '');
  return cleaned.trim();
}

export function tokenizeRetrievalText(text: string): Set<string> {
  const out = new Set<string>();
  const parts = text.toLowerCase().split(/[\s,?.!;:()[\]{}"'`।/_—–-]+/);
  for (const raw of parts) {
    const t = raw.trim();
    if (t.length >= 2 && !RETRIEVAL_STOP_WORDS.has(t)) {
      out.add(t);
    }
  }
  return out;
}

function buildCharBigrams(text: string): Set<string> {
  const clean = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const out = new Set<string>();
  const words = clean.split(/\s+/).filter((w) => w.length >= 3 && !RETRIEVAL_STOP_WORDS.has(w));
  for (const w of words) {
    if (w.length <= 3) {
      out.add(w);
      continue;
    }
    for (let i = 0; i < w.length - 2; i += 1) {
      out.add(w.slice(i, i + 3));
    }
  }
  return out;
}

export function detectLanguage(query: string): ResponseLanguage {
  if (/[\u0900-\u097F]/.test(query)) return 'nepali';
  const q = query.toLowerCase();
  const romanizedMarkers = [
    /\b(k|ke|ko|ma|lai|xa|cha|thiyo|thiyen|kasto|kaha|kasari|kina|bhan|bhana|dekhau|barema|sabai|usko|unako|sathi|parivar|manparne|beluka|geet|gana|tasbir|kurakani|namaste|namaskar|dhanyabad|sanchai|huncha|thik)\b/,
  ];
  if (romanizedMarkers.some((re) => re.test(q))) return 'romanized_nepali';
  return 'english';
}

// -----------------------------------------------------------------------------
// Stage 0: Instant Rule Guardrails & Conservative Fallback (Before DB Search)
// -----------------------------------------------------------------------------
function normalizeGuardrailInput(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[!?.,;:~"'`()[\]{}।—–-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isExplicitOverviewQuery(query: string): boolean {
  const q = normalizeGuardrailInput(query);
  if (!q) return false;
  return [
    /\b(overview|summary|archive summary|full story|life story|whole story|tell me about his life|about his life|who was he|who is he|who was apshan|who is apshan)\b/,
    /\b(what is in this archive|what s in this archive|what is saved here|what memories are in this archive|what memories are here|what do you have|what can i find here|show everything|tell me everything|all categories|archive stats|statistics)\b/,
    /\b(apshan barema|usko barema sabai|yo archive ma ke ke cha|ke ke cha yaha|k k cha yaha|pura jankari|jivan barema)\b/,
    /(के के छ|के-के छ|सारांश|जीवन बारेमा|पूरा जानकारी|को हुन्|को थिए|आर्काइभमा के छ)/,
  ].some((re) => re.test(q));
}

export function evaluateRuleGuardrail(
  query: string,
  history?: { role: 'user' | 'assistant'; text: string }[],
): IntentDecision | null {
  const raw = query.trim();
  const norm = normalizeGuardrailInput(raw);
  const language = detectLanguage(raw);
  const hasHistory = Boolean(history && history.some((h) => h.text.trim().length > 0));

  if (!norm) {
    return {
      intentClass: 'ambiguous',
      needsSearch: false,
      confidence: 'high',
      language,
      resolvedQuery: '',
      classifierSource: 'rule_guardrail',
    };
  }

  // Exact/short greetings (never catch "hi, did he play PUBG?")
  if (
    /^(?:hi+|hello+|hey+|heyy+|yo+|hola|hii+|sup|good morning|good afternoon|good evening|namaste+|namaskar+|pranam|salam|sanchai|sanchai hunuhuncha|sanchai xau|sanchai chau|k cha|ke cha|k xa|ke xa|kasto cha|kasto xa|how are you|how r u|how are u|hi there|hello there|hey there|नमस्ते|नमस्कार|प्रणाम|सन्चै हुनुहुन्छ|सन्चै छ|के छ|कस्तो छ)(?: (?:there|friend|companion|bro|bhai|dai|didi|sir|madam|ji))?$/.test(
      norm,
    )
  ) {
    return {
      intentClass: 'greeting',
      needsSearch: false,
      confidence: 'high',
      language,
      resolvedQuery: raw,
      classifierSource: 'rule_guardrail',
    };
  }

  // Thanks / gratitude
  if (
    /^(?:thanks?|thank you(?: so much| very much)?|thank u|thx|ty|tysm|appreciate it|much appreciated|cheers|dhanyabad|dhanyawad|dherai dhanyabad|धन्यवाद|धेरै धन्यवाद)(?: (?:a lot|very much|so much|ji))?$/.test(
      norm,
    )
  ) {
    return {
      intentClass: 'thanks',
      needsSearch: false,
      confidence: 'high',
      language,
      resolvedQuery: raw,
      classifierSource: 'rule_guardrail',
    };
  }

  // Farewells
  if (
    /^(?:bye+|goodbye+|good bye|see you(?: soon| later)?|cya|take care|good night|goodnight|gn|tata|bida|la bye|फेरि भेटौंला|शुभ रात्री|बाइ|बिदा)$/.test(
      norm,
    )
  ) {
    return {
      intentClass: 'farewell',
      needsSearch: false,
      confidence: 'high',
      language,
      resolvedQuery: raw,
      classifierSource: 'rule_guardrail',
    };
  }

  // Short acknowledgements / fillers
  if (
    /^(?:ok+|okay+|kk?|got it|gotcha|understood|sure|cool|nice|great|awesome|wonderful|lovely|alright|right|fine|sounds good|makes sense|hmm+|hm+|oh+|ah+|uh+|wow|yes|yeah|yep|yup|no|nope|thik cha|thik xa|thikai cha|huncha|hunxa|la|lala|हुन्छ|ठिक छ|ल|बुझेँ|ए|ओके|अँ)$/.test(
      norm,
    )
  ) {
    return {
      intentClass: 'acknowledgement',
      needsSearch: false,
      confidence: 'high',
      language,
      resolvedQuery: raw,
      classifierSource: 'rule_guardrail',
    };
  }

  // Meta questions about the companion itself
  if (
    /^(?:who are you|what are you|what is this|what can you do|what do you do|how do you work|how can you help(?: me)?|help|help me|introduce yourself|what should i ask|what can i ask|timi ko hau|tapai ko hunuhuncha|timi ke garna sakchau|tapai ke garna saknuhuncha|तिमी को हौ|तपाईं को हुनुहुन्छ|के गर्न सक्छौ|के सोध्न सक्छु)$/.test(
      norm,
    )
  ) {
    return {
      intentClass: 'meta_about_bot',
      needsSearch: false,
      confidence: 'high',
      language,
      resolvedQuery: raw,
      classifierSource: 'rule_guardrail',
    };
  }

  // Unresolved ambiguous fragments when no conversation subject exists yet
  const isAmbiguousFragment =
    /^(?:tell me more|more|more please|what else|anything else|that one|that|this one|this|it|about him|him|what about him|and him|and then|what then|continue|go on|keep going|explain|explain more|elaborate|details|more details|say more|yes tell me|ajhai bhana|ajhai bhanana|aru ke|aru kehi|tyo|yo|त्यो|यो|अझै भन|अरु के|अरु केही|थप भन)$/.test(
      norm,
    );
  if (isAmbiguousFragment && !hasHistory) {
    return {
      intentClass: 'ambiguous',
      needsSearch: false,
      confidence: 'high',
      language,
      resolvedQuery: raw,
      classifierSource: 'rule_guardrail',
    };
  }

  return null;
}

const VALID_INTENT_CLASSES = new Set<IntentClass>([
  'greeting',
  'thanks',
  'farewell',
  'acknowledgement',
  'meta_about_bot',
  'chitchat',
  'off_topic',
  'ambiguous',
  'archive_overview',
  'archive_search',
]);

export function parseAiIntentDecision(
  rawJson: string,
  originalQuery: string,
  defaultLanguage: ResponseLanguage,
): IntentDecision | null {
  try {
    const trimmed = rawJson.trim();
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    const rawIntent = typeof parsed.intentClass === 'string' ? parsed.intentClass.trim() : '';
    if (!VALID_INTENT_CLASSES.has(rawIntent as IntentClass)) return null;
    const intentClass = rawIntent as IntentClass;

    // Enforce invariant: only archive_overview and archive_search may search the database
    const needsSearch = intentClass === 'archive_overview' || intentClass === 'archive_search';
    const rawConf = typeof parsed.confidence === 'string' ? parsed.confidence : 'medium';
    const confidence: IntentConfidence =
      rawConf === 'high' || rawConf === 'medium' || rawConf === 'low' ? rawConf : 'medium';

    const rawLang = typeof parsed.language === 'string' ? parsed.language : '';
    const language: ResponseLanguage =
      rawLang === 'nepali' || rawLang === 'romanized_nepali' || rawLang === 'english'
        ? rawLang
        : defaultLanguage;

    const resolvedQuery =
      typeof parsed.resolvedQuery === 'string' && parsed.resolvedQuery.trim().length > 0
        ? parsed.resolvedQuery.trim().slice(0, 300)
        : originalQuery.trim().slice(0, 300);

    const topicHint =
      typeof parsed.topicHint === 'string' && parsed.topicHint.trim().length > 0
        ? parsed.topicHint.trim().slice(0, 80)
        : undefined;

    const clarificationPrompt =
      typeof parsed.clarificationPrompt === 'string' && parsed.clarificationPrompt.trim().length > 0
        ? parsed.clarificationPrompt.trim().slice(0, 260)
        : undefined;

    return {
      intentClass,
      needsSearch,
      confidence,
      language,
      resolvedQuery,
      topicHint,
      clarificationPrompt,
      classifierSource: 'ai_classifier',
    };
  } catch {
    return null;
  }
}

export function buildConservativeFallbackDecision(
  query: string,
  history?: { role: 'user' | 'assistant'; text: string }[],
  personAliases?: Set<string>,
): IntentDecision {
  const guard = evaluateRuleGuardrail(query, history);
  if (guard) return { ...guard, classifierSource: 'rule_fallback' };

  const raw = query.trim();
  const norm = normalizeGuardrailInput(raw);
  const language = detectLanguage(raw);

  // Obvious off-topic queries that should never trigger archive search
  if (
    /\b(weather|forecast|temperature|stock price|bitcoin|crypto|python code|javascript code|write code|debug|recipe for|capital of|who won the world cup|tell me a joke|translate this|math problem|calculate)\b/.test(
      norm,
    )
  ) {
    return {
      intentClass: 'off_topic',
      needsSearch: false,
      confidence: 'medium',
      language,
      resolvedQuery: raw,
      classifierSource: 'rule_fallback',
    };
  }

  // Explicit archive overview only
  if (isExplicitOverviewQuery(raw)) {
    return {
      intentClass: 'archive_overview',
      needsSearch: true,
      confidence: 'medium',
      language,
      resolvedQuery: raw,
      classifierSource: 'rule_fallback',
    };
  }

  // If ultra-short with zero archive-relevant tokens, ask for clarification instead of blind search
  const tokens = Array.from(tokenizeRetrievalText(norm));
  const nonPerson =
    personAliases && personAliases.size > 0
      ? tokens.filter((t) => !personAliases.has(t))
      : tokens;
  if (nonPerson.length === 0 && !/\b(19|20)\d{2}\b/.test(norm)) {
    return {
      intentClass: 'ambiguous',
      needsSearch: false,
      confidence: 'low',
      language,
      resolvedQuery: raw,
      classifierSource: 'rule_fallback',
    };
  }

  return {
    intentClass: 'archive_search',
    needsSearch: true,
    confidence: 'medium',
    language,
    resolvedQuery: raw,
    classifierSource: 'rule_fallback',
  };
}

export function buildConfidenceNote(language: ResponseLanguage): string {
  if (language === 'nepali') {
    return 'आर्काइभमा ठ्याक्कै मिल्दो रेकर्ड प्रमाणित भएन; यी सबैभन्दा नजिकका सम्बन्धित रेकर्डहरू हुन्।';
  }
  if (language === 'romanized_nepali') {
    return 'Archive ma thakkai mildo record pramanit bhayena; yi sabai bhanda najikka sambandhit record haru hun.';
  }
  return 'No exact match was confirmed in the archive; these are the closest related records.';
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesTokenInText(text: string, tok: string): boolean {
  if (!tok || !text) return false;
  // Require strict word boundaries for short ASCII tokens so "hi" never matches "his" / "historical"
  const isAscii = /^[a-z0-9]+$/.test(tok);
  if (isAscii && tok.length <= 4) {
    return new RegExp(`\\b${escapeRegExp(tok)}\\b`).test(text);
  }
  return text.includes(tok);
}

// -----------------------------------------------------------------------------
// Stage 1: Query Understanding & Intent Classification
// -----------------------------------------------------------------------------
export function understandQuery(
  query: string,
  context?: { activeSection?: string; selectedMemoryKey?: string; selectedConversationId?: string },
  personAliases?: Set<string>,
): QueryUnderstanding {
  const q = query.trim().toLowerCase();
  const matchAny = (patterns: RegExp[]) => patterns.some((p) => p.test(q));
  const yearHint = q.match(/\b((?:19|20)\d{2})\b/)?.[1] || '';
  const language = detectLanguage(query);

  const rawTokens = Array.from(tokenizeRetrievalText(q));
  const mentionsPerson =
    personAliases && personAliases.size > 0
      ? rawTokens.some((t) => personAliases.has(t))
      : false;
  const nonPersonTokens =
    personAliases && personAliases.size > 0
      ? rawTokens.filter((t) => !personAliases.has(t))
      : rawTokens;

  // Entity phrases preserved with exact aliases
  const entityPhrases: string[] = [];
  for (const grp of ENTITY_ALIAS_GROUPS) {
    if (grp.aliases.some((alias) => q.includes(alias))) {
      for (const alias of grp.aliases) {
        if (!entityPhrases.includes(alias)) entityPhrases.push(alias);
      }
    }
  }

  // Detect focused topic(s)
  const topics: TopicFocus[] = [];
  if (matchAny([/\b(carrom)\b/, /(क्यारम)/])) topics.push('carrom');
  if (matchAny([/\b(pubg|game|games|gaming|video game|mobile game)\b/, /(खेल)/]) && !matchAny([/\b(carrom)\b/])) {
    topics.push('game');
  }
  if (matchAny([/\b(football|soccer|goalkeeper|goalie)\b/, /(फुटबल)/])) topics.push('football');
  if (matchAny([/\b(music|song|songs|band|bands|rock|metal|singer|artist|playlist|listen|listened|geet|gana|sangit)\b/, /(गीत|संगीत)/])) {
    topics.push('music');
  }
  if (matchAny([/\b(movie|movies|film|films|cinema|series|show|shows|horror|ghost|mirzapur|wasseypur|mr\.?\s*bean|korean drama|k-drama)\b/, /(फिल्म)/])) {
    topics.push('movie');
  }
  if (matchAny([/\b(evening|evenings|beluka|night|routine|daily routine|after work|free time)\b/, /(साँझ|बेलुका)/])) {
    topics.push('evening');
  }
  if (matchAny([/\b(south korea|korea|korean|eps|departure|flight|left for korea|going to korea|going abroad)\b/, /(कोरिया)/])) {
    topics.push('korea');
  }
  if (matchAny([/\b(friend|friends|friendship|sathi|bisu|buddy|companions)\b/, /(साथी|साथि)/])) {
    topics.push('friends');
  }
  if (matchAny([/\b(family|father|mother|parent|parents|sister|sisters|brother|bhavisara|phupu|phupaju|parivar)\b/, /(परिवार|बुबा|आमा|दिदी|बहिनी)/])) {
    topics.push('family');
  }
  if (matchAny([/\b(fashion|clothes|clothing|dress|dressing|style|outfit|shoes|converse|wear|wore)\b/, /(लुगा|जुत्ता)/])) {
    topics.push('fashion');
  }
  if (matchAny([/\b(food|eat|ate|cook|cooking|meal|tea|drinks|kudapani|bazaar|khana)\b/, /(खाना)/])) {
    topics.push('food');
  }
  if (matchAny([/\b(fear|fears|afraid|scared|phobia|worry)\b/, /(डर)/])) {
    topics.push('fears');
  }

  // Detect question form
  const isFavoriteQuestion = matchAny([
    /\b(favorite|favourite|fav|most liked|best loved|manparne|pasand|prefer|preferred)\b/,
    /(मनपर्ने)/,
  ]);
  const isYesNoQuestion = matchAny([
    /^\s*(did|was|were|is|are|had|could|does|do)\b/,
    /^(?!\s*(what|which|who|whom|where|when|why|how)\b).*\b(did he|was he|ever play|ever visit|ever go)\b/,
  ]);
  const isCollectionRequest = matchAny([
    /\b(all|every|complete|full list|entire|list all|show all|every known)\b/,
    /(सबै|पूरा)/,
  ]) && nonPersonTokens.length >= 2;
  const isComparison = matchAny([
    /\b(compare|comparison|difference|versus|vs\.?|between .* and)\b/,
  ]);
  const isRelated =
    Boolean(context?.selectedMemoryKey) &&
    matchAny([/\b(this|related|connected|same place|same date|same day|more about|explain this|yo|yas)\b/]);

  const isOverview =
    matchAny([
      /\b(overview|summary|everything|all categories|all details|full details|full story|life story|what is in this archive|what's in this archive|what is here|how many|stats|statistics|what do you know|who is|who was)\b/,
      /\b(tell me about|sabai|barema|pura|jankari|ke ke cha|k k cha|ke xa|k xa)\b/,
      /(के के छ|के-के छ|सारांश|सबै|बारेमा|जानकारी|को हुन्|को हो)/,
    ]) && topics.length === 0;

  const isTimeline = matchAny([
    /\b(timeline|chapter|chapters|milestone|milestones|event|events|born|birth|janma|childhood|balyakal|school|college|education|padhai|career|job|work|achievement|achievements|award|verified|end of life|died|death|passing|life journey|journey|dates|age|history|itihas)\b/,
    /(जन्म|बाल्यकाल|स्कुल|कलेज|शिक्षा|उपलब्धि|जीवनरेखा|घटना|इतिहास|मृत्यु|यात्रा)/,
  ]);
  const isConversation = matchAny([
    /\b(conversation|conversations|messenger|whatsapp|viber|sms|chat|chats|message|messages|dm|thread|texted|said|quote|quoted|kura|kurakani|talked|told)\b/,
    /(कुराकानी|च्याट|मेसेज)/,
  ]);
  const isPhoto = matchAny([
    /\b(photo|photos|photograph|photographs|picture|pictures|pic|pics|image|images|album|albums|tasbir|selfie)\b/,
    /(फोटो|तस्बिर)/,
  ]);
  const isVideo = matchAny([/\b(video|videos|reel|reels|clip|clips|youtube)\b/, /(भिडियो)/]);
  const isAudio = matchAny([/\b(audio|voice|recording|recordings|transcript|awaj|heard|spoke)\b/, /(आवाज|रेकर्ड)/]);
  const isPlace = matchAny([
    /\b(place|places|travel|trip|picnic|city|pokhara|kathmandu|kawasoti|bharatpur|dumkibas|kudapani|baragare|visited|map|location|thau|yatra)\b/,
    /(ठाउँ|यात्रा)/,
  ]);
  const isDoc = matchAny([/\b(document|documents|letter|letters|writing|certificate|keepsake|patra|diary)\b/, /(कागजात|पत्र)/]);
  const isPeople = matchAny([
    /\b(friend|friends|family|parent|father|mother|brother|sister|sisters|people|person|relationship|relationships|sathi|parivar|who are|remember about him)\b/,
    /(साथी|परिवार)/,
  ]);
  const isPersonality = matchAny([
    /\b(what was he like|personality|character|nature|habit|habits|routine|behave|behavior|behaviour|usually do|kind of person|kasto)\b/,
    /(कस्तो)/,
  ]);
  const isReflection = matchAny([/\b(reflection|reflections|passage|passages|pause|philosophy|meaning|purpose|closing message)\b/]);
  const isMuseum = matchAny([/\b(museum|room|rooms|exhibit|exhibits|object|objects|gallery)\b/]);
  const isGarden = matchAny([/\b(garden|plant|plants|tree|dedication|bagaicha|biruwa)\b/]);
  const isQuilt = matchAny([/\b(quilt|tile|tiles|handwritten)\b/]);
  const isLegacy = matchAny([/\b(legacy|initiative|initiatives|volunteer)\b/]);

  // Build internal expanded terms (never exposed to visitors)
  const expanded = new Set<string>(rawTokens);
  for (const tok of rawTokens) {
    const syns = SCOPED_SYNONYMS[tok];
    if (syns) syns.forEach((s) => expanded.add(s));
  }
  for (const phrase of entityPhrases) {
    expanded.add(phrase);
    tokenizeRetrievalText(phrase).forEach((t) => expanded.add(t));
  }
  if (topics.includes('korea')) {
    ['korean', 'eps', 'exam', 'score', 'waiting', 'departure', 'farewell', 'south korea', 'october', '2026', 'kartik'].forEach((t) =>
      expanded.add(t),
    );
  }
  if (topics.includes('evening')) {
    ['evening', 'evenings', 'cooking', 'cook', 'carrom', 'bazaar', 'food', 'drinks', 'chowk'].forEach((t) => expanded.add(t));
  }
  if (topics.includes('friends')) {
    ['friend', 'friends', 'friendship', 'help', 'helpful', 'pubg', 'chowk', 'bisu', 'outing'].forEach((t) => expanded.add(t));
  }
  if (topics.includes('music')) {
    ['rock', 'metal', 'nepali', 'english', 'band', 'music', 'song', 'tribal rain', 'albatross', 'mukti'].forEach((t) =>
      expanded.add(t),
    );
  }
  if (topics.includes('movie')) {
    ['horror', 'ghost', 'korean', 'hindi', 'movie', 'movies', 'film', 'mirzapur', 'wasseypur', 'bean'].forEach((t) =>
      expanded.add(t),
    );
  }
  if (topics.includes('game')) {
    ['pubg', 'pubg mobile', 'game', 'gaming', 'lag', 'phone', 'matches'].forEach((t) => expanded.add(t));
  }

  // Decide Intent, Scope, and Targeted Collections
  const mk = (
    partial: Partial<QueryUnderstanding> &
      Pick<QueryUnderstanding, 'intent' | 'scope' | 'targetCategories' | 'dossierSections'>,
  ): QueryUnderstanding => ({
    language,
    topics,
    isFavoriteQuestion,
    isYesNoQuestion,
    isCollectionRequest,
    expandedTerms: Array.from(expanded),
    entityPhrases,
    yearHint,
    candidateLimit: 18,
    primaryLimit: 5,
    relatedLimit: 3,
    thinkingLevel: 'low',
    useFastModel: false,
    includeFullDossier: false,
    includeFullThreadSample: false,
    ...partial,
  });

  // 1. Explicit comparison
  if (isComparison) {
    return mk({
      intent: 'comparison',
      scope: 'context',
      targetCategories: ALL_RETRIEVAL_CATEGORIES,
      dossierSections: ['stats', 'profile'],
      candidateLimit: 20,
      primaryLimit: 6,
      relatedLimit: 3,
      thinkingLevel: 'low',
    });
  }

  // 2. Direct yes/no or narrow single-entity factual (e.g. "Did he play Carrom?")
  if (topics.includes('carrom') || (isYesNoQuestion && topics.length === 1 && !topics.includes('korea'))) {
    return mk({
      intent: 'factual',
      scope: 'concise',
      targetCategories: ['memories', 'favorites', 'timeline', 'conversations', 'table'],
      dossierSections: [],
      candidateLimit: 12,
      primaryLimit: 3,
      relatedLimit: 2,
      thinkingLevel: 'minimal',
      useFastModel: true,
    });
  }

  // 3. Explicit favorite / preference question (game, music, movie, fashion, food)
  if (
    (isFavoriteQuestion || topics.includes('game') || topics.includes('music') || topics.includes('movie') || topics.includes('fashion')) &&
    !isOverview &&
    !topics.includes('korea') &&
    !topics.includes('evening')
  ) {
    const scope: ResponseScope = isCollectionRequest ? 'collection' : topics.includes('game') ? 'concise' : 'context';
    const cats: RetrievalCategoryKey[] = ['favorites', 'memories', 'museum', 'social', 'links', 'conversations'];
    if (topics.includes('fashion') || topics.includes('food')) cats.push('media', 'places');
    return mk({
      intent: isCollectionRequest ? 'collection' : 'preference',
      scope,
      targetCategories: Array.from(new Set(cats)),
      dossierSections: isCollectionRequest ? ['favorites', 'memories'] : [],
      candidateLimit: isCollectionRequest ? 40 : 14,
      primaryLimit: isCollectionRequest ? 24 : topics.includes('game') ? 3 : 5,
      relatedLimit: topics.includes('game') ? 2 : 3,
      thinkingLevel: scope === 'concise' ? 'minimal' : 'low',
      useFastModel: scope === 'concise',
    });
  }

  // 4. Journey to South Korea (cross-collection timeline + memories + conversations + places)
  if (topics.includes('korea')) {
    return mk({
      intent: 'timeline',
      scope: 'broad',
      targetCategories: ['timeline', 'memories', 'conversations', 'places', 'documents', 'media', 'profile'],
      dossierSections: ['profile', 'timeline'],
      candidateLimit: 26,
      primaryLimit: 10,
      relatedLimit: 3,
      thinkingLevel: 'low',
      includeFullThreadSample: true,
    });
  }

  // 5. Evening routine / habits / personality
  if (topics.includes('evening') || isPersonality) {
    return mk({
      intent: 'personality',
      scope: topics.includes('evening') ? 'context' : 'broad',
      targetCategories: ['memories', 'table', 'people', 'conversations', 'places', 'timeline'],
      dossierSections: topics.includes('evening') ? [] : ['profile'],
      candidateLimit: 20,
      primaryLimit: topics.includes('evening') ? 6 : 8,
      relatedLimit: 3,
      thinkingLevel: 'low',
    });
  }

  // 6. Friends / Family / People recollections
  if (topics.includes('friends') || topics.includes('family') || isPeople) {
    return mk({
      intent: 'people',
      scope: isCollectionRequest ? 'collection' : 'broad',
      targetCategories: ['memories', 'people', 'table', 'conversations', 'quilt', 'timeline'],
      dossierSections: ['people'],
      candidateLimit: 24,
      primaryLimit: isCollectionRequest ? 16 : 8,
      relatedLimit: 3,
      thinkingLevel: 'low',
      includeFullThreadSample: false,
    });
  }

  // 7. Related context follow-up
  if (isRelated) {
    return mk({
      intent: 'related',
      scope: 'context',
      targetCategories: ALL_RETRIEVAL_CATEGORIES,
      dossierSections: [],
      candidateLimit: 14,
      primaryLimit: 4,
      relatedLimit: 3,
    });
  }

  // 8. Explicit collection request (timeline, photos, videos, audio, etc.)
  if (isCollectionRequest) {
    const cats: RetrievalCategoryKey[] = [];
    if (isTimeline) cats.push('timeline');
    if (isPhoto || isVideo) cats.push('media');
    if (isAudio) cats.push('audio');
    if (isDoc) cats.push('documents');
    if (isPlace) cats.push('places', 'memories');
    if (isConversation) cats.push('conversations');
    if (isMuseum) cats.push('museum');
    if (isGarden) cats.push('garden');
    if (isQuilt) cats.push('quilt');
    if (isLegacy) cats.push('legacy');
    if (isReflection) cats.push('reflections');
    return mk({
      intent: 'collection',
      scope: 'collection',
      targetCategories: cats.length > 0 ? cats : ALL_RETRIEVAL_CATEGORIES,
      dossierSections: cats.length > 0 ? cats : ['stats', 'profile'],
      candidateLimit: 45,
      primaryLimit: 30,
      relatedLimit: 2,
    });
  }

  // 9. Broad overview ("tell me about Apshan", "who was he?")
  if (isOverview || (mentionsPerson && nonPersonTokens.length <= 2)) {
    return mk({
      intent: 'overview',
      scope: 'broad',
      targetCategories: ALL_RETRIEVAL_CATEGORIES,
      dossierSections: ['stats', ...ALL_RETRIEVAL_CATEGORIES],
      candidateLimit: 24,
      primaryLimit: 8,
      relatedLimit: 3,
      includeFullDossier: true,
      includeFullThreadSample: false,
    });
  }

  // 10. Specific archive domains
  if (isConversation) {
    return mk({
      intent: 'conversation',
      scope: 'context',
      targetCategories: ['conversations', 'people', 'memories', 'links'],
      dossierSections: [],
      candidateLimit: 16,
      primaryLimit: 5,
      relatedLimit: 2,
      includeFullThreadSample: true,
    });
  }
  if (isTimeline) {
    return mk({
      intent: 'timeline',
      scope: 'broad',
      targetCategories: ['timeline', 'profile', 'memories', 'places', 'museum'],
      dossierSections: ['profile', 'timeline'],
      candidateLimit: 24,
      primaryLimit: 10,
      relatedLimit: 3,
    });
  }
  if (isPlace) {
    return mk({
      intent: 'place',
      scope: 'context',
      targetCategories: ['places', 'memories', 'media', 'timeline'],
      dossierSections: [],
      candidateLimit: 16,
      primaryLimit: 5,
      relatedLimit: 3,
    });
  }
  if (isPhoto && !isVideo) {
    return mk({
      intent: 'photo',
      scope: 'context',
      targetCategories: ['media', 'museum', 'memories'],
      dossierSections: [],
      candidateLimit: 18,
      primaryLimit: 6,
      relatedLimit: 2,
    });
  }
  if (isVideo) {
    return mk({
      intent: 'video',
      scope: 'context',
      targetCategories: ['media', 'social', 'links'],
      dossierSections: [],
      candidateLimit: 16,
      primaryLimit: 6,
      relatedLimit: 2,
    });
  }
  if (isAudio) {
    return mk({
      intent: 'audio',
      scope: 'context',
      targetCategories: ['audio', 'memories'],
      dossierSections: [],
      candidateLimit: 14,
      primaryLimit: 5,
      relatedLimit: 2,
    });
  }
  if (isReflection) {
    return mk({
      intent: 'reflection',
      scope: 'context',
      targetCategories: ['reflections', 'profile', 'museum'],
      dossierSections: ['profile'],
      candidateLimit: 14,
      primaryLimit: 4,
      relatedLimit: 2,
    });
  }
  if (isMuseum) {
    return mk({
      intent: 'specific_memory',
      scope: 'context',
      targetCategories: ['museum', 'memories', 'media'],
      dossierSections: [],
      candidateLimit: 14,
      primaryLimit: 5,
      relatedLimit: 3,
    });
  }
  if (isGarden) {
    return mk({
      intent: 'specific_memory',
      scope: 'context',
      targetCategories: ['garden', 'memories'],
      dossierSections: [],
      candidateLimit: 14,
      primaryLimit: 5,
      relatedLimit: 2,
    });
  }
  if (yearHint) {
    return mk({
      intent: 'date',
      scope: 'context',
      targetCategories: ALL_RETRIEVAL_CATEGORIES,
      dossierSections: [],
      candidateLimit: 18,
      primaryLimit: 6,
      relatedLimit: 3,
    });
  }

  // 11. Default targeted factual/memory query (NO random dossier dump!)
  return mk({
    intent: nonPersonTokens.length <= 4 ? 'factual' : 'specific_memory',
    scope: nonPersonTokens.length <= 4 ? 'concise' : 'context',
    targetCategories: ALL_RETRIEVAL_CATEGORIES,
    dossierSections: [],
    candidateLimit: 16,
    primaryLimit: 4,
    relatedLimit: 3,
  });
}

// -----------------------------------------------------------------------------
// Evidence Classification & Suggestion Filtering
// -----------------------------------------------------------------------------
export function findCorroboratedFavoriteTitles(records: RetrievalRecord[]): Set<string> {
  const favTitles = new Set<string>();
  for (const rec of records) {
    if (rec.categoryKey === 'favorites' && rec.title.trim().length >= 3) {
      favTitles.add(rec.title.trim().toLowerCase());
    }
  }
  const corroborated = new Set<string>();
  if (favTitles.size === 0) return corroborated;

  const narrativeBlob = records
    .filter((r) => r.categoryKey !== 'favorites')
    .map((r) => `${r.title} ${r.subtitle} ${r.description} ${r.bodyExtra} ${Object.values(r.labels).join(' ')}`)
    .join(' \n ')
    .toLowerCase();

  for (const titleLower of favTitles) {
    if (narrativeBlob.includes(titleLower)) {
      corroborated.add(titleLower);
    }
  }
  return corroborated;
}

export function classifyEvidenceType(
  rec: RetrievalRecord,
  options?: { corroboratedTitles?: Set<string> },
): {
  evidenceType: EvidenceType;
  evidenceLabel: string;
} {
  const combined = `${rec.title} ${rec.subtitle} ${rec.description} ${rec.labels['Source Note'] || ''} ${rec.labels['Reason Added'] || ''} ${rec.labels.Verification || ''}`.toLowerCase();

  // Filter out unconfirmed starter/catalogue suggestions with zero personal evidence
  const looksLikeSuggestion = KNOWN_UNCONFIRMED_CATALOGUE_MARKERS.some((m) => combined.includes(m));
  if (looksLikeSuggestion) {
    return { evidenceType: 'unverified_suggestion', evidenceLabel: 'Unverified suggestion' };
  }

  const verif = (rec.labels.Verification || rec.labels['Verification Status'] || '').toLowerCase();
  const srcType = (rec.labels['Source Type'] || '').toLowerCase();

  if (
    rec.categoryKey === 'memories' ||
    rec.categoryKey === 'table' ||
    srcType.includes('friend') ||
    srcType.includes('recollection') ||
    verif.includes('unverified recollection')
  ) {
    return { evidenceType: 'personal_recollection', evidenceLabel: 'Personal recollection' };
  }

  if (verif.includes('awaiting') || verif.includes('partially') || verif.includes('unverified')) {
    return { evidenceType: 'awaiting_verification', evidenceLabel: 'Awaiting verification' };
  }

  if (
    rec.categoryKey === 'favorites' &&
    !rec.labels['Associated Memory'] &&
    !rec.labels['Reason Added'] &&
    !rec.description.trim() &&
    verif !== 'verified'
  ) {
    const titleKey = rec.title.trim().toLowerCase();
    if (options?.corroboratedTitles?.has(titleKey)) {
      return { evidenceType: 'personal_recollection', evidenceLabel: 'Corroborated archive entry' };
    }
    if (STARTER_CATALOGUE_TITLES.has(titleKey)) {
      return { evidenceType: 'unverified_suggestion', evidenceLabel: 'Unverified suggestion' };
    }
    // Bare catalogue favorite without personal context still requires direct title/creator match
    return { evidenceType: 'awaiting_verification', evidenceLabel: 'Saved archive entry' };
  }

  if (rec.categoryKey === 'timeline' || rec.categoryKey === 'documents' || verif === 'verified') {
    return { evidenceType: 'documented_fact', evidenceLabel: 'Documented record' };
  }

  if (rec.categoryKey === 'conversations' || rec.categoryKey === 'audio') {
    return { evidenceType: 'documented_fact', evidenceLabel: 'Archived record' };
  }

  return { evidenceType: 'documented_fact', evidenceLabel: 'Archive record' };
}

// -----------------------------------------------------------------------------
// Precomputed Confidence-Aware Entity Relationship Graph
// -----------------------------------------------------------------------------
const ENTITY_PATTERNS: { predicate: string; object: string; regex: RegExp }[] = [
  { predicate: 'played', object: 'PUBG Mobile', regex: /\bpubg\b/i },
  { predicate: 'watched others play', object: 'Carrom', regex: /\bcarrom\b/i },
  { predicate: 'played', object: 'Football (goalkeeper)', regex: /\b(football|goalkeeper)\b/i },
  { predicate: 'listened to', object: 'Nepali rock bands', regex: /\bnepali\s+rock\b/i },
  { predicate: 'listened to', object: 'English rock and metal', regex: /\b(english\s+rock|metal)\b/i },
  { predicate: 'listened to', object: 'Tribal Rain', regex: /\btribal\s+rain\b/i },
  { predicate: 'listened to', object: 'Albatross', regex: /\balbatross\b/i },
  { predicate: 'listened to', object: 'Mukti & Revival', regex: /\bmukti\s*(&|and)\s*revival\b/i },
  { predicate: 'enjoyed', object: 'Horror movies', regex: /\bhorror\b/i },
  { predicate: 'watched', object: 'Mr. Bean', regex: /\bmr\.?\s*bean\b/i },
  { predicate: 'watched', object: 'Mirzapur', regex: /\bmirzapur\b/i },
  { predicate: 'watched', object: 'Gangs of Wasseypur', regex: /\bwasseypur\b/i },
  { predicate: 'wore', object: 'Converse shoes', regex: /\bconverse\b/i },
  { predicate: 'visited', object: 'Kudapani Hotel', regex: /\bkudapani\b/i },
  { predicate: 'visited', object: 'Baragare Dhara', regex: /\bbaragare\b/i },
  { predicate: 'spent time with', object: 'Bisu', regex: /\bbisu\b/i },
  { predicate: 'prepared for', object: 'EPS examination', regex: /\beps\b/i },
  { predicate: 'travelled to', object: 'South Korea', regex: /\bsouth\s+korea\b/i },
];

export function buildEntityRelationships(
  records: RetrievalRecord[],
  subjectName = 'Apshan',
): EntityRelationship[] {
  const shortName = subjectName.trim().split(' ')[0] || 'Apshan';
  const corroboratedTitles = findCorroboratedFavoriteTitles(records);
  const rels: EntityRelationship[] = [];
  const seen = new Set<string>();

  for (const rec of records) {
    const { evidenceType } = classifyEvidenceType(rec, { corroboratedTitles });
    if (evidenceType === 'unverified_suggestion') continue;
    const confidence: RelationshipConfidence =
      evidenceType === 'documented_fact'
        ? 'confirmed_in_record'
        : evidenceType === 'personal_recollection'
          ? 'remembered_by_contributor'
          : 'unverified';
    const text = `${rec.title} ${rec.subtitle} ${rec.description}`;
    for (const pat of ENTITY_PATTERNS) {
      if (!pat.regex.test(text)) continue;
      // Guard Carrom carefully so a watching recollection is never mislabeled as playing
      const sig = `${pat.predicate}|${pat.object}|${rec.key}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      rels.push({
        subject: shortName,
        predicate: pat.predicate,
        object: pat.object,
        sourceKey: rec.key,
        sourceTitle: rec.title,
        confidence,
      });
    }
  }
  return rels;
}

// -----------------------------------------------------------------------------
// Stage 2 & 3: Hybrid Retrieval, Topic Guardrails, Deduplication & Tiering
// -----------------------------------------------------------------------------
function computeSemanticSimilarity(queryBigrams: Set<string>, recordText: string): number {
  if (queryBigrams.size === 0) return 0;
  const recBigrams = buildCharBigrams(recordText);
  if (recBigrams.size === 0) return 0;
  let shared = 0;
  for (const g of queryBigrams) {
    if (recBigrams.has(g)) shared += 1;
  }
  return shared / Math.max(1, Math.min(queryBigrams.size, 24));
}

function checkTopicConflict(
  rec: RetrievalRecord,
  understanding: QueryUnderstanding,
): 'allow' | 'penalize' | 'block' {
  const { topics, isFavoriteQuestion } = understanding;
  if (topics.length === 0) return 'allow';

  const text = `${rec.title} ${rec.subtitle} ${rec.description} ${rec.platform} ${rec.typeLabel}`.toLowerCase();
  const favPlat = rec.platform.toLowerCase();

  // "What was his favorite game?" -> keep PUBG / video games, block football, carrom, movies, music, unrelated sections!
  if (topics.includes('game') && !topics.includes('football') && !topics.includes('carrom')) {
    const hasVideoGameSignal =
      /\b(pubg|video game|mobile game|battlegrounds|esports|playstation|xbox|pc game)\b/.test(text) ||
      (rec.categoryKey === 'favorites' && favPlat === 'game');
    const hasOtherSportOrBoard = /\b(football|soccer|goalkeeper|carrom)\b/.test(text);
    if (hasOtherSportOrBoard && !hasVideoGameSignal) return 'block';

    const hasGeneralGameSignal = hasVideoGameSignal || /\b(gaming|played)\b/.test(text);
    const hasOtherDomain = /\b(movie|film|horror|mr\.?\s*bean|mirzapur|wasseypur|rock|metal|music|band|song|tribal rain|albatross|mukti)\b/.test(text);
    if (hasOtherDomain && !hasVideoGameSignal) return 'block';
    if (!hasGeneralGameSignal && (isFavoriteQuestion || rec.categoryKey === 'favorites')) return 'block';
    if (rec.categoryKey === 'garden' || rec.categoryKey === 'reflections' || rec.categoryKey === 'timeline') {
      if (!hasVideoGameSignal) return 'block';
    }
  }

  // "Did he play Carrom?" -> keep Carrom records; block unrelated games/movies/music
  if (topics.length === 1 && topics[0] === 'carrom') {
    if (/\bcarrom\b/.test(text)) return 'allow';
    return 'block';
  }

  // "What music did he listen to?" -> exclude movies/shows/games/carrom/football/garden/reflections
  if (topics.length === 1 && topics[0] === 'music') {
    if (rec.categoryKey === 'favorites' && ['movie', 'show', 'series', 'film', 'game', 'sport'].includes(favPlat)) {
      return 'block';
    }
    const isMusicPlatform = favPlat === 'song' || favPlat === 'artist' || favPlat === 'playlist' || favPlat === 'music';
    const hasMusicSignal =
      isMusicPlatform ||
      /\b(music|song|songs|band|bands|rock|metal|playlist|guitar|vocal|album|tribal rain|albatross|mukti|singer|track|listen|listened)\b/.test(
        text,
      );
    if (!hasMusicSignal) return 'block';
    const hasOtherDomain = /\b(movie|film|sitcom|horror|mr\.?\s*bean|mirzapur|wasseypur|pubg|carrom|football|cooking|eps|korea)\b/.test(text);
    const titleHasOtherDomain = /\b(movie|movies|film|films|horror|mr\.?\s*bean|mirzapur|wasseypur|pubg|carrom|football|cooking)\b/.test(rec.title.toLowerCase());
    if (!isMusicPlatform && titleHasOtherDomain && !/\b(music|rock|metal|band|song)\b/.test(rec.title.toLowerCase())) {
      return 'block';
    }
    if (!isMusicPlatform && hasOtherDomain && !/\b(music|rock|metal|band|song)\b/.test(`${rec.title} ${rec.description}`.toLowerCase())) {
      return 'block';
    }
  }

  // "What kind of movies did he enjoy?" -> exclude music/games/carrom/football/garden/reflections/unrelated timeline
  if (topics.length === 1 && topics[0] === 'movie') {
    if (rec.categoryKey === 'favorites' && ['song', 'artist', 'playlist', 'music', 'game', 'sport'].includes(favPlat)) {
      return 'block';
    }
    const isMoviePlatform = favPlat === 'movie' || favPlat === 'show' || favPlat === 'series' || favPlat === 'film';
    const hasMovieSignal =
      isMoviePlatform ||
      /\b(movie|movies|film|films|cinema|series|show|shows|horror|ghost|mirzapur|wasseypur|mr\.?\s*bean|sitcom|comedy|kung fu)\b/.test(
        text,
      );
    if (!hasMovieSignal) return 'block';
    const hasOtherDomain = /\b(pubg|carrom|football|cooking|eps|rock|metal|tribal rain|albatross|mukti|converse)\b/.test(text);
    if (!isMoviePlatform && hasOtherDomain && !/\b(movie|movies|film|films|horror|mr\.?\s*bean|mirzapur|wasseypur)\b/.test(text)) {
      return 'block';
    }
  }

  // "What did he usually do in the evenings?" -> keep routine/cooking/carrom/bazaar/chowk/evening
  if (topics.length === 1 && topics[0] === 'evening') {
    const hasEveningSignal = /\b(evening|evenings|cook|cooking|dinner|carrom|bazaar|food|drink|drinks|chowk|tea|hang out|routine|night)\b/.test(text);
    if (!hasEveningSignal) return 'block';
  }

  // "Journey to South Korea" -> exclude unrelated hobby entries
  if (topics.includes('korea') && topics.length === 1) {
    const hasKoreaSignal = /\b(korea|korean|eps|exam|score|waiting|selection|departure|farewell|airport|flight|october 20|kartik|abroad|visa|processing|phupu|phupaju|before leaving|updates)\b/.test(text);
    if (!hasKoreaSignal) return 'penalize';
  }

  return 'allow';
}

function normalizeDedupKey(rec: RetrievalRecord): string {
  return rec.title
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F]+/g, ' ')
    .trim();
}

export function rankAndTierCandidates(
  records: RetrievalRecord[],
  query: string,
  understanding: QueryUnderstanding,
  options?: {
    linkedKeys?: Set<string>;
    selectedMemoryKey?: string;
    relationships?: EntityRelationship[];
  },
): TieredRetrievalOutput {
  const qLower = query.trim().toLowerCase();
  const queryBigrams = buildCharBigrams(qLower);
  const allowedCats = new Set<RetrievalCategoryKey>(understanding.targetCategories);
  const linkedKeys = options?.linkedKeys || new Set<string>();
  const corroboratedTitles = findCorroboratedFavoriteTitles(records);
  const scored: RankedRecord[] = [];
  let excludedCount = 0;

  for (const rec of records) {
    const { evidenceType, evidenceLabel } = classifyEvidenceType(rec, { corroboratedTitles });
    // Hard-exclude unconfirmed catalogue/starter suggestions from personal archive evidence!
    if (evidenceType === 'unverified_suggestion') {
      excludedCount += 1;
      continue;
    }

    const isSelected = Boolean(options?.selectedMemoryKey && rec.key === options.selectedMemoryKey);
    const conflict = isSelected ? 'allow' : checkTopicConflict(rec, understanding);
    if (conflict === 'block') {
      excludedCount += 1;
      continue;
    }

    const inTargetCat = allowedCats.has(rec.categoryKey);
    const titleL = rec.title.toLowerCase();
    const subL = rec.subtitle.toLowerCase();
    const peopleL = rec.people.join(' ').toLowerCase();
    const locL = rec.location.toLowerCase();
    const descL = rec.description.toLowerCase();
    // Match against label VALUES only so label keys like "Creator / Artist" don't falsely match "artist"
    const labelL = Object.values(rec.labels).join(' · ').toLowerCase();
    const combinedText = `${titleL} ${subL} ${peopleL} ${locL} ${descL} ${labelL}`;

    let contentScore = 0;
    let metaBonus = 0;
    const matchedFields = new Set<string>();

    if (isSelected) {
      contentScore += 50;
      matchedFields.add('context');
    }

    // A. Exact entity & phrase matching
    for (const phrase of understanding.entityPhrases) {
      if (titleL.includes(phrase)) {
        contentScore += 24;
        matchedFields.add('title');
      } else if (descL.includes(phrase) || labelL.includes(phrase)) {
        contentScore += 14;
        matchedFields.add('description');
      }
    }
    if (qLower.length >= 4 && titleL.includes(qLower)) {
      contentScore += 22;
      matchedFields.add('title');
    }

    // B. Keyword & domain-expanded token matching (word-boundary safe for short tokens)
    let directHits = 0;
    for (const tok of understanding.expandedTerms) {
      if (tok.length < 2) continue;
      let hit = false;
      if (matchesTokenInText(titleL, tok)) {
        contentScore += 9;
        matchedFields.add('title');
        hit = true;
      }
      if (matchesTokenInText(peopleL, tok)) {
        contentScore += 7;
        matchedFields.add('people');
        hit = true;
      }
      if (matchesTokenInText(locL, tok)) {
        contentScore += 7;
        matchedFields.add('location');
        hit = true;
      }
      if (matchesTokenInText(labelL, tok)) {
        contentScore += 5;
        matchedFields.add('label');
        hit = true;
      }
      if (matchesTokenInText(subL, tok)) {
        contentScore += 4;
        matchedFields.add('subtitle');
        hit = true;
      }
      if (rec.platform.toLowerCase() === tok) {
        contentScore += 7;
        matchedFields.add('category');
        hit = true;
      }
      if (matchesTokenInText(descL, tok)) {
        contentScore += 4;
        matchedFields.add('description');
        hit = true;
      } else if (rec.tokens.has(tok)) {
        contentScore += 2;
        matchedFields.add('keyword');
        hit = true;
      }
      if (hit) directHits += 1;
    }

    // C. Lightweight semantic overlap (character trigram similarity)
    const semanticOverlap = computeSemanticSimilarity(queryBigrams, combinedText);
    if (semanticOverlap >= 0.14) {
      contentScore += Math.round(semanticOverlap * 18);
      matchedFields.add('semantic');
    }

    // D. Special high-precision intent boosts
    if (understanding.topics.includes('game') && /\bpubg\b/.test(combinedText)) {
      contentScore += 28;
      matchedFields.add('entity');
    }
    if (understanding.topics.includes('friends') && (/\b(friend|friends|helpful|pubg|chowk|bisu)\b/.test(combinedText) || rec.people.length > 0)) {
      contentScore += 12;
      matchedFields.add('friends');
    }
    if (understanding.yearHint && rec.year === understanding.yearHint) {
      contentScore += 16;
      matchedFields.add('year');
    }

    // E. Metadata & evidence quality weighting (kept separate from contentScore!)
    if (inTargetCat) metaBonus += 6;
    if (evidenceType === 'documented_fact') metaBonus += 5;
    if (evidenceType === 'personal_recollection') metaBonus += 4;
    if (rec.categoryKey === 'favorites' && (rec.labels['Associated Memory'] || rec.labels['Reason Added'] || rec.description.length > 20)) {
      metaBonus += 6; // Prefer favorites with real personal evidence
    }
    if (linkedKeys.has(rec.key)) metaBonus += 3;

    let score = contentScore + metaBonus;
    if (conflict === 'penalize') score = Math.max(0, score - 14);

    // Prevent bare catalogue favorites with zero personal evidence from matching purely on generic genre words
    const isBareFavoriteWithoutContext =
      rec.categoryKey === 'favorites' &&
      evidenceType === 'awaiting_verification' &&
      !rec.labels['Associated Memory'] &&
      !rec.labels['Reason Added'] &&
      !rec.description.trim();
    if (
      isBareFavoriteWithoutContext &&
      !isSelected &&
      !matchedFields.has('title') &&
      !matchedFields.has('subtitle')
    ) {
      excludedCount += 1;
      continue;
    }

    // Filter out pure noise (require genuine content overlap, not just category/fact bonuses!)
    if (!isSelected && directHits === 0 && semanticOverlap < 0.22 && !linkedKeys.has(rec.key)) {
      excludedCount += 1;
      continue;
    }
    if (!isSelected && contentScore < 6 && !linkedKeys.has(rec.key)) {
      excludedCount += 1;
      continue;
    }
    if (score < 10) {
      excludedCount += 1;
      continue;
    }

    // Assign initial Relevance Level (1–4)
    let relevanceLevel: RelevanceLevel = 4;
    const hasTitleOrEntity = matchedFields.has('title') || matchedFields.has('entity') || matchedFields.has('context');
    if (isSelected || (hasTitleOrEntity && score >= 18) || contentScore >= 24) {
      relevanceLevel = 1;
    } else if (score >= 16 && contentScore >= 10 && (inTargetCat || matchedFields.has('description') || matchedFields.has('people') || matchedFields.has('location'))) {
      relevanceLevel = 2;
    } else if (contentScore >= 8 || (linkedKeys.has(rec.key) && inTargetCat)) {
      relevanceLevel = 3;
    } else {
      relevanceLevel = 4;
    }

    // For single-entity concise queries (e.g. "Did he play Carrom?"), passing mentions in an
    // unrelated memory title (e.g. "His Evening Cooking Routine") belong at Level 3 (Related), not Primary Sources
    if (
      understanding.topics.length === 1 &&
      understanding.topics[0] === 'carrom' &&
      !titleL.includes('carrom') &&
      !subL.includes('carrom')
    ) {
      relevanceLevel = 3;
    }

    if (relevanceLevel === 4) {
      excludedCount += 1;
      continue;
    }

    scored.push({
      record: rec,
      score,
      contentScore,
      relevanceLevel,
      evidenceType,
      evidenceLabel,
      matchedFields: Array.from(matchedFields),
      semanticOverlap,
    });
  }

  // Sort strictly by relevance level first, then score, then verification strength
  scored.sort((a, b) => {
    if (a.relevanceLevel !== b.relevanceLevel) return a.relevanceLevel - b.relevanceLevel;
    if (b.score !== a.score) return b.score - a.score;
    return b.record.sortDateKey.localeCompare(a.record.sortDateKey);
  });

  // Deduplicate identical titles/entries (keeping strongest evidence version)
  const seenKeys = new Set<string>();
  const seenTitles = new Set<string>();
  const deduped: RankedRecord[] = [];
  for (const item of scored) {
    const tKey = normalizeDedupKey(item.record);
    if (seenKeys.has(item.record.key)) continue;
    // Allow distinct records with different collections (e.g. a Favorite item "PUBG Mobile" + a Memory "PUBG Sessions with Friends")
    const dupBucket = `${item.record.sourceCollection}:${tKey}`;
    if (tKey && seenTitles.has(dupBucket)) {
      excludedCount += 1;
      continue;
    }
    seenKeys.add(item.record.key);
    if (tKey) seenTitles.add(dupBucket);
    deduped.push(item);
  }

  // Separate Primary (Levels 1 & 2) from Related Memories (Level 3, or secondary supporting link)
  const l12 = deduped.filter((x) => x.relevanceLevel === 1 || x.relevanceLevel === 2);
  const l3 = deduped.filter((x) => x.relevanceLevel === 3);

  const primary = l12.slice(0, understanding.primaryLimit);
  const primaryKeys = new Set(primary.map((p) => p.record.key));

  // If a concise favorite query has e.g. both a bare Favorite record AND a rich Memory recollection,
  // keep the primary concise and surface the extra Level 1/2 recollection cleanly under Related Memories
  const overflowSupporting = l12.slice(understanding.primaryLimit).filter((x) => !primaryKeys.has(x.record.key));
  // If primary is empty, Related Memories must strictly stay empty (never show orphan related cards!)
  const related: RankedRecord[] = [];
  if (primary.length > 0) {
    const usedRelated = new Set<string>();
    for (const cand of [...l3, ...overflowSupporting]) {
      if (primaryKeys.has(cand.record.key) || usedRelated.has(cand.record.key)) continue;
      // Only show genuinely relevant items in Related Memories (never fill just to hit a count)
      if (cand.score < 12 && !linkedKeys.has(cand.record.key)) continue;
      usedRelated.add(cand.record.key);
      related.push(cand);
      if (related.length >= understanding.relatedLimit) break;
    }
  }

  // Check favorite confirmation caveat
  let favoriteEvidenceNote: string | undefined;
  if (understanding.isFavoriteQuestion && primary.length > 0) {
    const hasExplicitFavorite = primary.some(
      (p) =>
        p.record.categoryKey === 'favorites' &&
        (p.evidenceType === 'documented_fact' ||
          /\b(favorite|favourite|all-time|most liked)\b/i.test(
            `${p.record.description} ${p.record.labels['Reason Added'] || ''}`,
          )),
    );
    if (!hasExplicitFavorite) {
      favoriteEvidenceNote =
        'The archive documents this item in his memories/records, but does not explicitly confirm whether it was his all-time favorite.';
    }
  }

  // Simple contradiction check (e.g. "played" vs "watched others play" on same topic)
  const contradictions: string[] = [];
  if (understanding.topics.includes('carrom') && primary.length > 1) {
    const watched = primary.some((p) => /\bwatch(ed|ing)?\b/i.test(p.record.description));
    const played = primary.some((p) => /\bregular(ly)?\s+play|played\s+carrom\b/i.test(p.record.description));
    if (watched && played) {
      contradictions.push(
        'Records contain differing accounts about whether he regularly played Carrom or mostly watched others play. Present both accurately without silently picking one.',
      );
    }
  }

  return {
    primary,
    related,
    excludedCount,
    favoriteEvidenceNote,
    contradictions,
  };
}

export interface ConfidenceAssessment {
  responseMode: 'grounded' | 'partial_confidence' | 'no_match';
  primary: RankedRecord[];
  related: RankedRecord[];
  confidenceNote?: string;
}

export function assessMatchConfidence(
  primaryRanked: RankedRecord[],
  relatedRanked: RankedRecord[],
  understanding: QueryUnderstanding,
  options?: { isExplicitOverview?: boolean; isCollectionRequest?: boolean },
): ConfidenceAssessment {
  if (primaryRanked.length === 0) {
    return {
      responseMode: 'no_match',
      primary: [],
      related: [],
    };
  }

  // Explicit overview or collection requests with valid curated records are grounded
  if (options?.isExplicitOverview || options?.isCollectionRequest) {
    return {
      responseMode: 'grounded',
      primary: primaryRanked,
      related: relatedRanked,
    };
  }

  // Strong exact match: at least one Level 1 record OR solid Level 2 record with clear content overlap
  const hasStrongMatch = primaryRanked.some((p) => {
    const cScore = typeof p.contentScore === 'number' ? p.contentScore : p.score - 6;
    if (p.relevanceLevel === 1) return true;
    return p.relevanceLevel === 2 && p.score >= 20 && cScore >= 12;
  });

  if (hasStrongMatch) {
    return {
      responseMode: 'grounded',
      primary: primaryRanked,
      related: relatedRanked,
    };
  }

  // Partial / close match: keep only genuinely close matches above minimum floor + explicit note
  const closeHits = primaryRanked
    .filter((p) => {
      const cScore = typeof p.contentScore === 'number' ? p.contentScore : p.score - 6;
      return cScore >= 8 && p.score >= 14;
    })
    .slice(0, 3);

  if (closeHits.length === 0) {
    return {
      responseMode: 'no_match',
      primary: [],
      related: [],
    };
  }

  return {
    responseMode: 'partial_confidence',
    primary: closeHits,
    related: [],
    confidenceNote: buildConfidenceNote(understanding.language),
  };
}
