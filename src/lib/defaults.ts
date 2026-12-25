import { ARCHIVE_IMAGES } from './assets';
import type {
  AudioCategory,
  MuseumRoom,
  ReflectionPassage,
  SiteConfig,
  TableCategory,
} from '../types/memorial';

// Authentic, un-fabricated default copy drawn directly from the project vision.
// No biographical details, traits, memories, or names are invented.
export const DEFAULT_SITE_CONFIG: SiteConfig = {
  siteTitle: 'The Human Story',
  siteTagline: 'A life remembered. A story shared. A legacy continued.',
  personFullName: 'A Life Remembered',
  lifeDatesLabel: 'Dates to be added by curator',
  portraitUrl: ARCHIVE_IMAGES.heroLight,
  heroIntro:
    'Every life contains countless stories, most of which are known only to the people who shared them. This is a place to preserve some of those stories, remember the moments and celebrate a life that became part of many others.',
  biography:
    'Use the Administrator Dashboard to add a verified biography, real milestones, and personal photographs supplied by family and close friends. Nothing in this archive is fabricated; every detail belongs to those who knew this life firsthand.',
  interestsNote:
    'Personal interests, favorite places, music, habits, and everyday phrases appear here once confirmed and entered by the memorial administrator or approved contributors.',
  centralPhilosophy:
    "A person's life is much more than the circumstances of their death. It is everything they experienced, everything they loved, the people they met, the moments they shared and the impressions they left behind.",
  aboutPurpose:
    'This digital memorial exists to move beyond a static condolence board. It brings together real photographs, personal keepsakes, oral histories, collaborative art, a living remembrance garden, and community legacy initiatives so that a life can be remembered through its everyday details and enduring connections.',
  contributorsNote:
    'Every visitor may explore freely without an account. Submissions require explicit consent and remain private until reviewed by the memorial administrator.',
  closingMessage:
    'A life is more than the time it occupies. It is made of the people it touches, the moments it creates and the memories that remain.\n\nWe may never be able to hold on to time, but we can preserve parts of what it gave us.\n\nThis is a place to remember not only that a life existed, but how it was lived, what made it unique and the many ways it became part of other lives.\n\nA life remembered. A story shared. A legacy continued.',
};

export const DEFAULT_MUSEUM_ROOMS: MuseumRoom[] = [
  {
    id: 'early-years',
    roomKey: 'early-years',
    title: 'Room A: The Early Years',
    subtitle: 'Childhood photographs, early experiences, and foundational milestones.',
    description:
      'A chronological gallery for confirmed family memories, childhood photographs, and early turning points added by the memorial administrator.',
    orderIndex: 1,
    isPublic: true,
  },
  {
    id: 'the-little-things',
    roomKey: 'the-little-things',
    title: 'Room B: The Little Things',
    subtitle: 'The ordinary details that made one life unmistakably itself.',
    description:
      'Interactive keepsakes representing confirmed habits, music, favorite foods, small rituals, places, and phrases shared by those who knew them closely.',
    orderIndex: 2,
    isPublic: true,
  },
  {
    id: 'the-people',
    roomKey: 'the-people',
    title: 'Room C: The People',
    subtitle: 'Family, childhood companions, classmates, colleagues, and cherished circles.',
    description:
      'A quiet collection dedicated to the relationships that shaped different chapters of a life.',
    orderIndex: 3,
    isPublic: true,
  },
  {
    id: 'dreams',
    roomKey: 'dreams',
    title: 'Room D: Dreams and Aspirations',
    subtitle: 'Ambitions, unfinished plans, and questions still carried forward.',
    description:
      'Confirmed aspirations and personal interests that show every human life holds a wide world of possibility, not merely a sequence of dates.',
    orderIndex: 4,
    isPublic: true,
  },
  {
    id: 'photographs',
    roomKey: 'photographs',
    title: 'Room E: Life in Photographs',
    subtitle: 'An immersive visual gallery with full-screen viewing, zoom, and stories.',
    description:
      'Curated photographs and short films arranged in an editorial sequence for quiet, unhurried exploration.',
    orderIndex: 5,
    isPublic: true,
  },
];

export const DEFAULT_REFLECTIONS: ReflectionPassage[] = [
  {
    id: 'reflection_01',
    orderIndex: 1,
    title: 'The Quiet Fragility of Time',
    body: 'Human life is remarkably complex, yet fragile in ways we rarely notice. We spend years building identities, pursuing ambitions and imagining futures, without knowing how much time we have to experience them. Perhaps the uncertainty of existence is one of the few realities shared by everyone. We are all living through a period of time whose length we cannot know, trying to understand what it means to be here at all.',
    pauseNote: 'Pause for a moment before continuing.',
    isPublic: true,
  },
  {
    id: 'reflection_02',
    orderIndex: 2,
    title: 'How Relationships Shape Us',
    body: 'A person does not exist entirely inside their own timeline. Much of who we become is formed in ordinary conversations, shared meals, unspoken kindnesses, and brief crossings that neither person realizes will matter years later. When we remember someone, we are also remembering the version of ourselves that existed in their company.',
    pauseNote: 'Every memory holds more than one witness.',
    isPublic: true,
  },
  {
    id: 'reflection_03',
    orderIndex: 3,
    title: 'Unfinished Possibilities',
    body: 'No life ends with every question answered or every plan completed. To acknowledge unfinished hopes is not to diminish what was lived; it is to honor the honesty of being human. What remains unfinished reminds us that a life was genuinely in motion — curious, hopeful, and still reaching toward tomorrow.',
    pauseNote: 'A life is measured in depth, not only duration.',
    isPublic: true,
  },
  {
    id: 'reflection_04',
    orderIndex: 4,
    title: 'Why We Keep the Record',
    body: 'We cannot preserve time or bring back the moments that have passed. But we can preserve the stories, voices, experiences and memories that made those moments meaningful. And through the people who continue to remember, a life remains part of the world in ways that are still meaningful.',
    pauseNote: 'Editable anytime from the administrator dashboard.',
    isPublic: true,
  },
];

export const AUDIO_CATEGORY_LABELS: Record<AudioCategory, string> = {
  friends: 'Stories from friends',
  family: 'Family memories',
  funny: 'Funny moments',
  remembered: 'What people remember most',
  personal: 'Personal messages',
  music: 'Favorite songs and sounds',
};

export const MEMORY_PROMPTS = [
  {
    key: 'remember_most' as const,
    question: 'What do you remember most?',
    hint: 'A habit, a voice, a small gesture, or a quiet presence.',
  },
  {
    key: 'never_forget' as const,
    question: 'What is one moment you will never forget?',
    hint: 'A day, a journey, or an unexpected turn you shared.',
  },
  {
    key: 'made_you_smile' as const,
    question: 'What was something that always made you smile about them?',
    hint: 'An expression, a joke, or a familiar phrase.',
  },
  {
    key: 'others_remember' as const,
    question: 'What would you like others to remember about them?',
    hint: 'Something essential you hope future visitors know.',
  },
] as const;

export const TABLE_CATEGORIES: {
  key: TableCategory;
  label: string;
  objectLabel: string;
  prompt: string;
  x: number;
  y: number;
}[] = [
  {
    key: 'funny',
    label: 'A funny memory',
    objectLabel: 'Ceramic mug',
    prompt: 'Share a lighthearted moment or laughter that still comes back easily.',
    x: 64,
    y: 48,
  },
  {
    key: 'conversation',
    label: 'A memorable conversation',
    objectLabel: 'Folded letter',
    prompt: 'Recall a talk—short or late into the night—that stayed with you.',
    x: 45,
    y: 52,
  },
  {
    key: 'unforgettable',
    label: 'An unforgettable experience',
    objectLabel: 'Matte photographs',
    prompt: 'Write about a trip, milestone, or ordinary day that felt lasting.',
    x: 74,
    y: 65,
  },
  {
    key: 'unsaid',
    label: 'Something never said',
    objectLabel: 'Open envelope',
    prompt: 'Leave words you wished to share, publicly or kept private for the archive.',
    x: 52,
    y: 44,
  },
  {
    key: 'appreciated',
    label: 'Something deeply appreciated',
    objectLabel: 'Wildflower jar',
    prompt: 'Name a kindness, patience, or steadiness you remain grateful for.',
    x: 82,
    y: 35,
  },
  {
    key: 'future',
    label: 'A story for future visitors',
    objectLabel: 'The open chair',
    prompt: 'Tell someone who visits years from now what made this life real.',
    x: 26,
    y: 56,
  },
];

export const QUILT_TEXTURES: Record<
  'ivory' | 'cream' | 'forest' | 'earth' | 'stone' | 'charcoal',
  { label: string; bg: string; fg: string; border: string }
> = {
  ivory: { label: 'Warm Ivory', bg: 'bg-[#F5F1E9]', fg: 'text-[#232323]', border: 'border-[#D8D1C6]' },
  cream: { label: 'Soft Cream', bg: 'bg-[#E9E1D5]', fg: 'text-[#232323]', border: 'border-[#CEC5B6]' },
  forest: { label: 'Muted Forest', bg: 'bg-[#617565]', fg: 'text-[#F5F1E9]', border: 'border-[#4D5E50]' },
  earth: { label: 'Warm Earth', bg: 'bg-[#8B7460]', fg: 'text-[#F5F1E9]', border: 'border-[#735F4D]' },
  stone: { label: 'Soft Stone', bg: 'bg-[#B8B3AA]', fg: 'text-[#232323]', border: 'border-[#9F9A90]' },
  charcoal: { label: 'Deep Charcoal', bg: 'bg-[#232323]', fg: 'text-[#F5F1E9]', border: 'border-[#383834]' },
};
