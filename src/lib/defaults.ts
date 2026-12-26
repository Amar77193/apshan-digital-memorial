import { ARCHIVE_IMAGES } from './assets';
import type {
  AudioCategory,
  MuseumRoom,
  ReflectionPassage,
  SiteConfig,
  TableCategory,
} from '../types/memorial';

// Authentic, un-fabricated default copy grounded in real shared records.
// No biographical details, traits, memories, or names are invented.
export const DEFAULT_SITE_CONFIG: SiteConfig = {
  siteTitle: 'The Human Story',
  siteTagline: 'What was lived, spoken, and shared — kept in the words and records of those who were there.',
  personFullName: 'A Life Remembered',
  lifeDatesLabel: 'Dates to be added by curator',
  portraitUrl: ARCHIVE_IMAGES.heroLight,
  heroIntro:
    'Most of what defines a person happens in ordinary days—inside messages, familiar habits, passing jokes, and quiet evenings shared with the people around them. This archive gathers those real traces so they remain close and readable.',
  biography:
    'Verified biographical notes, dated milestones, and photographs supplied by family and close friends appear here once entered by the curator. Nothing in this record is assumed or invented.',
  interestsNote:
    'Confirmed interests, favorite music, films, places, and everyday habits are added here as family and friends share verified details.',
  centralPhilosophy:
    'Someone is never summed up by how their life ended. Who they were lives in what they cared about, how they spoke to friends, the places they returned to, and the small moments other people still carry.',
  aboutPurpose:
    'This space goes beyond a guestbook. It keeps actual photographs, message threads, voice notes, shared links, dated milestones, and living dedications together so visitors can meet a real person through ordinary evidence.',
  contributorsNote:
    'Anyone may read this archive freely without an account. Anything submitted by visitors stays private until reviewed and approved by the curator.',
  closingMessage:
    'A human life cannot be reduced to two dates on a page. It belongs to the evenings spent talking, the songs sent to a friend, the small kindnesses, and the ordinary plans still mid-sentence.\n\nWe cannot keep time from moving, yet we can hold onto what was exchanged inside it.\n\nThis archive stays open so the real details—spoken, written, photographed, and remembered—remain easy to return to.',
};

export const DEFAULT_MUSEUM_ROOMS: MuseumRoom[] = [
  {
    id: 'early-years',
    roomKey: 'early-years',
    title: 'Room A: The Early Years',
    subtitle: 'Childhood photographs, early schools, and the first chapters at home.',
    description:
      'Family photographs, verified dates, and early turning points documented by those who grew up beside them.',
    orderIndex: 1,
    isPublic: true,
  },
  {
    id: 'the-little-things',
    roomKey: 'the-little-things',
    title: 'Room B: The Little Things',
    subtitle: 'Everyday habits, familiar tastes, and the small details people still smile about.',
    description:
      'Keepsakes and notes covering music, favorite foods, routine gestures, repeated phrases, and personal quirks remembered firsthand.',
    orderIndex: 2,
    isPublic: true,
  },
  {
    id: 'the-people',
    roomKey: 'the-people',
    title: 'Room C: The People',
    subtitle: 'Family, close friends, classmates, and the circles around them.',
    description:
      'A quiet room honoring the relationships, shared friendships, and conversations that anchored different years.',
    orderIndex: 3,
    isPublic: true,
  },
  {
    id: 'dreams',
    roomKey: 'dreams',
    title: 'Room D: Dreams and Aspirations',
    subtitle: 'Plans in motion, quiet ambitions, and interests carried forward.',
    description:
      'Confirmed hopes, creative interests, and plans that reflect how they looked toward what came next.',
    orderIndex: 4,
    isPublic: true,
  },
  {
    id: 'photographs',
    roomKey: 'photographs',
    title: 'Room E: Life in Photographs',
    subtitle: 'Still frames, short clips, and the places behind them.',
    description:
      'Photographs and video clips arranged without haste so each image can be seen clearly with its own context.',
    orderIndex: 5,
    isPublic: true,
  },
];

export const DEFAULT_REFLECTIONS: ReflectionPassage[] = [
  {
    id: 'reflection_01',
    orderIndex: 1,
    title: 'The Quiet Fragility of Time',
    body: 'We move through most weeks assuming there will always be another chance to reply, meet up, or finish a thought. How short our shared window turns out to be only becomes clear when ordinary routines suddenly stop.',
    pauseNote: 'Take a breath before moving on.',
    isPublic: true,
  },
  {
    id: 'reflection_02',
    orderIndex: 2,
    title: 'How Relationships Shape Us',
    body: 'No one lives strictly inside their own timeline. Much of who we are takes shape across late-night chats, shared meals, small favors, and passing remarks nobody thought to record at the time. Remembering someone also recalls who we were when they were beside us.',
    pauseNote: 'Every memory holds more than one witness.',
    isPublic: true,
  },
  {
    id: 'reflection_03',
    orderIndex: 3,
    title: 'Unfinished Possibilities',
    body: 'Few lives close with every project settled or every hope fulfilled. Naming what remained unfinished does not diminish the life; it shows someone was genuinely active, curious, and still making plans for tomorrow.',
    pauseNote: 'Presence matters more than completeness.',
    isPublic: true,
  },
  {
    id: 'reflection_04',
    orderIndex: 4,
    title: 'Why We Keep the Record',
    body: 'Keeping photographs, voice notes, and ordinary messages will not turn back the clock, yet it prevents small truths from slipping out of reach. As long as people return to these traces and add their own, what mattered stays clear.',
    pauseNote: 'Left open for those who return.',
    isPublic: true,
  },
];

export const AUDIO_CATEGORY_LABELS: Record<AudioCategory, string> = {
  friends: 'Stories from friends',
  family: 'Family memories',
  funny: 'Funny moments',
  remembered: 'What stays with people',
  personal: 'Personal messages',
  music: 'Favorite songs and sounds',
};

export const MEMORY_PROMPTS = [
  {
    key: 'remember_most' as const,
    question: 'What stays with you most?',
    hint: 'A habit, a tone of voice, a small gesture, or a quiet evening together.',
  },
  {
    key: 'never_forget' as const,
    question: 'Which specific moment do you still return to?',
    hint: 'An afternoon, a trip, or an ordinary turn that stayed clear.',
  },
  {
    key: 'made_you_smile' as const,
    question: 'What about them still brings a smile?',
    hint: 'A phrase they repeated, a look, or a shared joke.',
  },
  {
    key: 'others_remember' as const,
    question: 'What should someone reading years from now know?',
    hint: 'Something real and particular that captures how they lived.',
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
    prompt: 'Write down a moment of laughter that still comes back intact.',
    x: 64,
    y: 48,
  },
  {
    key: 'conversation',
    label: 'A memorable conversation',
    objectLabel: 'Folded letter',
    prompt: 'Recall an exchange—brief or late into the night—that stayed with you.',
    x: 45,
    y: 52,
  },
  {
    key: 'unforgettable',
    label: 'An unforgettable experience',
    objectLabel: 'Matte photographs',
    prompt: 'Describe an outing, milestone, or ordinary day you still picture clearly.',
    x: 74,
    y: 65,
  },
  {
    key: 'unsaid',
    label: 'Something left unsaid',
    objectLabel: 'Open envelope',
    prompt: 'Write words you never got to say, either shared here or kept private.',
    x: 52,
    y: 44,
  },
  {
    key: 'appreciated',
    label: 'Something deeply appreciated',
    objectLabel: 'Wildflower jar',
    prompt: 'Name a steady kindness, patience, or small gesture you are grateful for.',
    x: 82,
    y: 35,
  },
  {
    key: 'future',
    label: 'A note for future visitors',
    objectLabel: 'The open chair',
    prompt: 'Tell someone visiting later on what made their presence distinct.',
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
