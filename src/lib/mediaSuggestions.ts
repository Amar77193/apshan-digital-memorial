import type { FavoriteKind } from '../types/memorial';

export interface MediaSuggestion {
  kind: FavoriteKind;
  title: string;
  creator: string;
  relatedMediaUrl: string;
}

export function isJpgImageUrl(url: string): boolean {
  return /^https:\/\/[^\s]+\.jpg$/i.test(url.trim());
}

/** Verified .jpg fallback thumbnails for every Music & Entertainment class. */
export const CATEGORY_DEFAULT_JPG: Record<FavoriteKind, string> = {
  song: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/12in-Vinyl-LP-Record-Angle.jpg/960px-12in-Vinyl-LP-Record-Angle.jpg',
  playlist: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f0/Compactcassette.jpg/960px-Compactcassette.jpg',
  artist: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/Shure_mikrofon_55S.jpg/960px-Shure_mikrofon_55S.jpg',
  movie: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b1/Ptuj%2C_city_cinema.jpg/960px-Ptuj%2C_city_cinema.jpg',
  show: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Museum_f%C3%BCr_Kommunikation_-_Depot_Heusenstamm_-_Technik_12_-_Flickr_-_KlausNahr.jpg/960px-Museum_f%C3%BCr_Kommunikation_-_Depot_Heusenstamm_-_Technik_12_-_Flickr_-_KlausNahr.jpg',
  game: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/Nintendo-Switch-Pro-Controller-FL.jpg/960px-Nintendo-Switch-Pro-Controller-FL.jpg',
  sport: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Football_in_Bloomington%2C_Indiana%2C_1995.jpg/960px-Football_in_Bloomington%2C_Indiana%2C_1995.jpg',
  other: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/Gutenberg_Bible%2C_Lenox_Copy%2C_New_York_Public_Library%2C_2009._Pic_01.jpg/960px-Gutenberg_Bible%2C_Lenox_Copy%2C_New_York_Public_Library%2C_2009._Pic_01.jpg',
};

export const FAMOUS_SONGS: MediaSuggestion[] = [
  {
    kind: 'song',
    title: 'Bohemian Rhapsody',
    creator: 'Queen',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/8b/0a/ea/8b0aea60-6f4a-195b-5958-cdf459c2333b/602527644271.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Imagine',
    creator: 'John Lennon',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/21/e3/b0/21e3b048-c917-92c4-bd7d-ace44797b388/13UABIM52808.rgb.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Hotel California',
    creator: 'Eagles',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/88/16/2c/88162c3d-46db-8321-61f3-3a47404cfe76/075596050920.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Fix You',
    creator: 'Coldplay',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/0c/82/48/0c8248a8-4a5b-d30d-8056-f32d650d2fc9/190295978068.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Yellow',
    creator: 'Coldplay',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/f5/93/8c/f5938c49-964c-31d1-4b33-78b634f71fb7/190295978075.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Perfect',
    creator: 'Ed Sheeran',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/15/e6/e8/15e6e8a4-4190-6a8b-86c3-ab4a51b88288/190295851286.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Someone Like You',
    creator: 'Adele',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/eb/ca/25/ebca2596-cd1e-b295-91a3-771c868d0a79/191404113868.png/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Blinding Lights',
    creator: 'The Weeknd',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/03/e1/67/03e167d6-ee05-eb32-55e9-c5040f55a8bf/20UMGIM21166.rgb.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'See You Again',
    creator: 'Wiz Khalifa ft. Charlie Puth',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/e6/8a/68/e68a688e-129e-cb9d-938f-bc3ee37059ae/075679930910.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Let Her Go',
    creator: 'Passenger',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/9b/7e/28/9b7e2896-e049-1663-6791-e0111690ffc1/067003051361.png/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Tum Hi Ho',
    creator: 'Arijit Singh',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/bb/23/ee/bb23eeed-0c35-4f1d-2b11-485622777ae4/8902894353007_cover.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Channa Mereya',
    creator: 'Arijit Singh',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/bc/6e/4d/bc6e4d0c-adec-b431-7b60-16f5689f9664/886446201597.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Kal Ho Naa Ho',
    creator: 'Sonu Nigam',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/fb/82/da/fb82dab1-d0cd-714c-000c-6450774fd5d4/888880945587.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Tujhe Dekha To',
    creator: 'Lata Mangeshkar & Kumar Sanu',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music62/v4/46/58/97/465897ed-fe10-e218-4cac-02c69ca36ad0/191773207717.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Kun Faya Kun',
    creator: 'A.R. Rahman, Javed Ali & Mohit Chauhan',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/56/ac/41/56ac41f7-99f3-3eae-3b07-443167292c4e/8902894697408_cover.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Resham Firiri',
    creator: 'Traditional Nepali Folk',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/bf/3f/ef/bf3fef7f-ed3a-0a66-4fc8-a9d29de7bef6/9789937570534.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Hataarindai, Bataasindai',
    creator: 'Sajjan Raj Vaidya',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music114/v4/96/02/44/9602442d-1751-25e7-6687-e7bf6b1928bd/52201.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Chitthi Bhitra',
    creator: 'Sajjan Raj Vaidya',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/5d/3b/17/5d3b1742-4f0d-2439-e13b-598176127cb2/40566.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Parelima',
    creator: '1974 AD',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music123/v4/72/9f/7c/729f7c80-08ba-2793-c97d-4ede6874f888/859734172725_cover.jpg/600x600bb.jpg',
  },
  {
    kind: 'song',
    title: 'Yo Mann Ta Mero Nepali Ho',
    creator: '1974 AD',
    relatedMediaUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/f6/c9/ea/f6c9ea89-af9d-2a4a-a06f-6025ea5cfa4e/39899.jpg/600x600bb.jpg',
  },
];

export const FAMOUS_MOVIES: MediaSuggestion[] = [
  {
    kind: 'movie',
    title: 'The Shawshank Redemption',
    creator: 'Frank Darabont',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BMDAyY2FhYjctNDc5OS00MDNlLThiMGUtY2UxYWVkNGY2ZjljXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Interstellar',
    creator: 'Christopher Nolan',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Inception',
    creator: 'Christopher Nolan',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'The Godfather',
    creator: 'Francis Ford Coppola',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BNGEwYjgwOGQtYjg5ZS00Njc1LTk2ZGEtM2QwZWQ2NjdhZTE5XkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Forrest Gump',
    creator: 'Robert Zemeckis',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BNDYwNzVjMTItZmU5YS00YjQ5LTljYjgtMjY2NDVmYWMyNWFmXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'The Dark Knight',
    creator: 'Christopher Nolan',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BMTMxNTMwODM0NF5BMl5BanBnXkFtZTcwODAyMTk2Mw@@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Titanic',
    creator: 'James Cameron',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BYzYyN2FiZmUtYWYzMy00MzViLWJkZTMtOGY1ZjgzNWMwN2YxXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Spirited Away',
    creator: 'Hayao Miyazaki',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BNTEyNmEwOWUtYzkyOC00ZTQ4LTllZmUtMjk0Y2YwOGUzYjRiXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Parasite',
    creator: 'Bong Joon-ho',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BYjk1Y2U4MjQtY2ZiNS00OWQyLWI3MmYtZWUwNmRjYWRiNWNhXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'La La Land',
    creator: 'Damien Chazelle',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BMDllYjliOTUtMDJjZC00ODIzLWJmNGMtOWI2NzQxMjA2NzdlXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'The Pursuit of Happyness',
    creator: 'Gabriele Muccino',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BMTQ5NjQ0NDI3NF5BMl5BanBnXkFtZTcwNDI0MjEzMw@@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Good Will Hunting',
    creator: 'Gus Van Sant',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BNDdjZGQ5YzEtNTc2My00Mjc0LWFlMTctYzkwMzZlNzdiZWYzXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: '3 Idiots',
    creator: 'Rajkumar Hirani',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BNzc4ZWQ3NmYtODE0Ny00YTQ4LTlkZWItNTBkMGQ0MmUwMmJlXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Zindagi Na Milegi Dobara',
    creator: 'Zoya Akhtar',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BOGIzYzg5NzItNDRkYS00NmIzLTk3NzQtZWYwY2VlZDhiYWQ4XkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Dilwale Dulhania Le Jayenge',
    creator: 'Aditya Chopra',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BMDQyMDI4ZGMtYjI5MS00YTk1LTk3ZDgtZTA3MzQ5YWQ4Y2Q4XkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Lagaan',
    creator: 'Ashutosh Gowariker',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BM2FmODM4OTktOTRjOS00ZTIzLWIzZjAtMDBhOGEzYThkNzMzXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Kabhi Khushi Kabhie Gham',
    creator: 'Karan Johar',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BN2MyZGVhNmMtY2JkNy00ZmIzLTkwOGItY2NiM2MyOGMxODkzXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Pashupati Prasad',
    creator: 'Dipendra K. Khanal',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BNGQ2NGIzY2YtMGVhZC00ODFmLWEwOTYtOGUyYTdiN2QzOGYyXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Kabaddi',
    creator: 'Ram Babu Gurung',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BMzU1YWQyNGYtODVjMi00ZGYwLTllZGItNjJkMzA1NGVmMWFiXkEyXkFqcGc@._V1_UX600_.jpg',
  },
  {
    kind: 'movie',
    title: 'Loot',
    creator: 'Nischal Basnet',
    relatedMediaUrl: 'https://m.media-amazon.com/images/M/MV5BZWI3MDc2ODgtYjcwNS00ZTdiLThhZmYtY2QwYTNlZDM1ZTE4XkEyXkFqcGc@._V1_UX600_.jpg',
  },
];

export const FAMOUS_SHOWS: MediaSuggestion[] = [
  {
    kind: 'show',
    title: 'Breaking Bad',
    creator: 'Vince Gilligan',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/501/1253519.jpg',
  },
  {
    kind: 'show',
    title: 'Friends',
    creator: 'David Crane & Marta Kauffman',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/41/104565.jpg',
  },
  {
    kind: 'show',
    title: 'Game of Thrones',
    creator: 'David Benioff & D.B. Weiss',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/498/1245274.jpg',
  },
  {
    kind: 'show',
    title: 'Stranger Things',
    creator: 'Matt & Ross Duffer',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/595/1489169.jpg',
  },
  {
    kind: 'show',
    title: 'The Office (US)',
    creator: 'Greg Daniels',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/481/1204342.jpg',
  },
  {
    kind: 'show',
    title: 'Sherlock',
    creator: 'Mark Gatiss & Steven Moffat',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/171/428042.jpg',
  },
  {
    kind: 'show',
    title: 'Attack on Titan',
    creator: 'Hajime Isayama',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/632/1582290.jpg',
  },
  {
    kind: 'show',
    title: 'Death Note',
    creator: 'Tsugumi Ohba & Takeshi Obata',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/499/1249019.jpg',
  },
  {
    kind: 'show',
    title: 'Naruto',
    creator: 'Masashi Kishimoto',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/3/9744.jpg',
  },
  {
    kind: 'show',
    title: 'One Piece',
    creator: 'Eiichiro Oda',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/617/1543011.jpg',
  },
  {
    kind: 'show',
    title: 'Money Heist',
    creator: 'Álex Pina',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/376/940830.jpg',
  },
  {
    kind: 'show',
    title: 'Peaky Blinders',
    creator: 'Steven Knight',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/48/122213.jpg',
  },
  {
    kind: 'show',
    title: 'Better Call Saul',
    creator: 'Vince Gilligan & Peter Gould',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/501/1253515.jpg',
  },
  {
    kind: 'show',
    title: 'Dark',
    creator: 'Baran bo Odar & Jantje Friese',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/504/1262352.jpg',
  },
  {
    kind: 'show',
    title: 'Chernobyl',
    creator: 'Craig Mazin',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/193/482599.jpg',
  },
  {
    kind: 'show',
    title: 'How I Met Your Mother',
    creator: 'Carter Bays & Craig Thomas',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/0/2451.jpg',
  },
  {
    kind: 'show',
    title: 'Avatar: The Last Airbender',
    creator: 'Michael Dante DiMartino & Bryan Konietzko',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/633/1582667.jpg',
  },
  {
    kind: 'show',
    title: 'Planet Earth',
    creator: 'BBC Natural History Unit',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/6/15320.jpg',
  },
  {
    kind: 'show',
    title: 'Sacred Games',
    creator: 'Vikramaditya Motwane & Anurag Kashyap',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/204/511629.jpg',
  },
  {
    kind: 'show',
    title: 'Mirzapur',
    creator: 'Karan Anshuman & Puneet Krishna',
    relatedMediaUrl: 'https://static.tvmaze.com/uploads/images/original_untouched/619/1549499.jpg',
  },
];

export const ALL_MEDIA_SUGGESTIONS: MediaSuggestion[] = [
  ...FAMOUS_SONGS,
  ...FAMOUS_MOVIES,
  ...FAMOUS_SHOWS,
];

const SUGGESTION_THUMB_MAP = new Map<string, string>(
  ALL_MEDIA_SUGGESTIONS.filter((s) => isJpgImageUrl(s.relatedMediaUrl)).map((s) => [
    `${s.kind}::${s.title.trim().toLowerCase()}`,
    s.relatedMediaUrl,
  ]),
);

/**
 * Resolves a verified `.jpg` thumbnail for any Music & Entertainment item:
 * exact title match first, then class-level `.jpg` fallback.
 */
export function resolveFavoriteThumbnailUrl(item: {
  kind: FavoriteKind;
  title: string;
}): string {
  const exact = SUGGESTION_THUMB_MAP.get(
    `${item.kind}::${item.title.trim().toLowerCase()}`,
  );
  if (exact && isJpgImageUrl(exact)) return exact;
  const fallback = CATEGORY_DEFAULT_JPG[item.kind] || CATEGORY_DEFAULT_JPG.other;
  return isJpgImageUrl(fallback) ? fallback : '';
}
