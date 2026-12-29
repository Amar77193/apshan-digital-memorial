import {
  Archive,
  BookOpen,
  Clock,
  Compass,
  FileText,
  Film,
  Flower2,
  Grid2x2,
  Heart,
  Home,
  Info,
  Landmark,
  Link2,
  MapPin,
  MessageCircle,
  Mic,
  Music,
  Search,
  Share2,
  Shield,
  Sparkles,
  Upload,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import type { SectionId } from '../../types/memorial';
import type { MenuGroupKey } from '../../types/visibility';

export type DrawerGroupLabel =
  | 'Essential Views'
  | 'Saved Records'
  | 'Memorial Spaces'
  | 'Reflections & Care';

export interface NavEntry {
  id: SectionId;
  label: string;
  badge?: string;
}

export interface DrawerSectionItem {
  id: SectionId;
  index: string;
  label: string;
  subtitle: string;
  group: DrawerGroupLabel;
  badge?: string;
  effectiveAction?: 'open' | 'under_development' | 'hide';
}

export const MENU_GROUP_TO_DRAWER: Record<MenuGroupKey, DrawerGroupLabel> = {
  essential: 'Essential Views',
  saved_records: 'Saved Records',
  memorial_spaces: 'Memorial Spaces',
  reflections_care: 'Reflections & Care',
};

export const DRAWER_GROUPS: DrawerGroupLabel[] = [
  'Essential Views',
  'Saved Records',
  'Memorial Spaces',
  'Reflections & Care',
];

export const PRIMARY_NAV: { id: SectionId; label: string }[] = [
  { id: 'wall', label: 'Memory Wall' },
  { id: 'timeline', label: 'Life Timeline' },
  { id: 'memories', label: 'Memories' },
  { id: 'media', label: 'Media' },
  { id: 'conversations', label: 'Chats' },
  { id: 'voices', label: 'Voices' },
  { id: 'garden', label: 'Garden' },
  { id: 'time', label: 'Time' },
  { id: 'search', label: 'Search' },
];

export const MOBILE_QUICK_NAV: { id: SectionId; label: string }[] = [
  ...PRIMARY_NAV,
  { id: 'museum', label: 'Museum' },
  { id: 'table', label: 'Table' },
  { id: 'legacy', label: 'Legacy' },
];

export const ALL_SECTIONS: Omit<DrawerSectionItem, 'badge' | 'effectiveAction'>[] = [
  { id: 'home', index: '00', label: 'Opening Page', subtitle: 'Main archive overview and doorway', group: 'Essential Views' },
  { id: 'wall', index: '01', label: 'Memory Wall', subtitle: 'Gallery, open canvas, and linked records', group: 'Essential Views' },
  { id: 'timeline', index: '02', label: 'Life Timeline', subtitle: 'Recorded milestones placed in order', group: 'Essential Views' },
  { id: 'search', index: '03', label: 'Search & Discovery', subtitle: 'Find a record or open one at random', group: 'Essential Views' },

  { id: 'conversations', index: '04', label: 'Conversations & Messages', subtitle: 'Messenger, WhatsApp, Viber, Instagram, and SMS', group: 'Saved Records' },
  { id: 'media', index: '05', label: 'Photographs & Videos', subtitle: 'Albums, dated photos, and clips', group: 'Saved Records' },
  { id: 'voices', index: '06', label: 'Voice & Audio', subtitle: 'Spoken recollections and listening room', group: 'Saved Records' },
  { id: 'favorites', index: '07', label: 'Music & Entertainment', subtitle: 'Songs, films, shows, games, and sports', group: 'Saved Records' },
  { id: 'places', index: '08', label: 'Places & Experiences', subtitle: 'Documented places on the map', group: 'Saved Records' },
  { id: 'documents', index: '09', label: 'Personal Documents', subtitle: 'Schools, writings, awards, and keepsakes', group: 'Saved Records' },
  { id: 'people', index: '10', label: 'People & Relationships', subtitle: 'People around them and shared ties', group: 'Saved Records' },
  { id: 'social', index: '11', label: 'Social Media Archive', subtitle: 'Saved posts, captions, and links', group: 'Saved Records' },
  { id: 'links', index: '12', label: 'Shared Links & Footprints', subtitle: 'Saved links and context notes', group: 'Saved Records' },

  { id: 'memories', index: '13', label: 'Memories from Others', subtitle: 'Firsthand accounts from friends and family', group: 'Memorial Spaces' },
  { id: 'museum', index: '14', label: 'The Museum', subtitle: 'Exhibition rooms and personal keepsakes', group: 'Memorial Spaces' },
  { id: 'garden', index: '15', label: 'The Garden We Keep', subtitle: 'Plantings and outdoor dedications', group: 'Memorial Spaces' },
  { id: 'time', index: '16', label: 'The Time That Continues', subtitle: '3D expanding conical spiral of elapsed hours', group: 'Memorial Spaces' },
  { id: 'quilt', index: '17', label: 'Quilt of Memories', subtitle: 'Patches written by those who knew them', group: 'Memorial Spaces' },
  { id: 'table', index: '18', label: 'Table of Memories', subtitle: 'Notes left around a shared table', group: 'Memorial Spaces' },
  { id: 'legacy', index: '19', label: 'The Legacy Project', subtitle: 'Practical acts carried out in their name', group: 'Memorial Spaces' },

  { id: 'reflection', index: '20', label: 'Reflection on Life', subtitle: 'Quiet notes on time, company, and memory', group: 'Reflections & Care' },
  { id: 'remembered', index: '21', label: 'A Life Remembered', subtitle: 'Closing portrait and written summary', group: 'Reflections & Care' },
  { id: 'about', index: '22', label: 'About & Privacy', subtitle: 'Why this archive exists and consent rules', group: 'Reflections & Care' },
  { id: 'contribute', index: '23', label: 'Contribute to the Archive', subtitle: 'Share photos, audio, or records via Google Drive', group: 'Reflections & Care' },
  { id: 'admin', index: '24', label: 'Administrator', subtitle: 'Imports, moderation, and private layer', group: 'Reflections & Care' },
];

export const SECTION_ICONS: Record<SectionId, LucideIcon> = {
  home: Home,
  wall: Grid2x2,
  timeline: Clock,
  search: Search,
  conversations: MessageCircle,
  media: Film,
  voices: Mic,
  favorites: Music,
  places: MapPin,
  documents: FileText,
  people: Users,
  social: Share2,
  links: Link2,
  memories: Heart,
  museum: Landmark,
  garden: Flower2,
  time: Compass,
  quilt: Sparkles,
  table: UtensilsCrossed,
  legacy: Archive,
  reflection: BookOpen,
  remembered: BookOpen,
  about: Info,
  contribute: Upload,
  admin: Shield,
};
