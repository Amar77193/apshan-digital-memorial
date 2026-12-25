import { Play } from 'lucide-react';
import { sanitizeUrl } from '../lib/firebase';

export type ParsedVideo =
  | { type: 'iframe'; embedUrl: string; thumbnailUrl: string; provider: 'YouTube' | 'Vimeo' | 'Google Drive' }
  | { type: 'video'; src: string; thumbnailUrl: ''; provider: 'Video' }
  | null;

export function parseVideoSource(rawUrl: string): ParsedVideo {
  const safe = sanitizeUrl(rawUrl);
  if (!safe) return null;

  // YouTube (watch, youtu.be, shorts, embed)
  const ytMatch =
    safe.match(/(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,15})/) ||
    null;
  if (ytMatch?.[1]) {
    const id = ytMatch[1];
    return {
      type: 'iframe',
      embedUrl: `https://www.youtube.com/embed/${id}?rel=0`,
      thumbnailUrl: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
      provider: 'YouTube',
    };
  }

  // Vimeo
  const vimeoMatch = safe.match(/vimeo\.com\/(?:video\/)?(\d{6,14})/) || null;
  if (vimeoMatch?.[1]) {
    return {
      type: 'iframe',
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      thumbnailUrl: '',
      provider: 'Vimeo',
    };
  }

  // Google Drive shared file link
  const driveMatch =
    safe.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
    safe.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]{10,})/) ||
    null;
  if (driveMatch?.[1]) {
    return {
      type: 'iframe',
      embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
      thumbnailUrl: '',
      provider: 'Google Drive',
    };
  }

  // Direct video file or Storage URL
  return {
    type: 'video',
    src: safe,
    thumbnailUrl: '',
    provider: 'Video',
  };
}

export function isEmbedVideoUrl(rawUrl: string): boolean {
  const parsed = parseVideoSource(rawUrl);
  return parsed?.type === 'iframe';
}

export function VideoPlayer({
  src,
  title = 'Video',
  className = '',
}: {
  src: string;
  title?: string;
  className?: string;
}) {
  const parsed = parseVideoSource(src);
  if (!parsed) return null;

  if (parsed.type === 'iframe') {
    return (
      <div className={`w-full aspect-video bg-[#141412] overflow-hidden ${className}`}>
        <iframe
          src={parsed.embedUrl}
          title={title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }

  return (
    <video
      src={parsed.src}
      controls
      preload="metadata"
      className={className || 'w-full max-h-[70vh] bg-[#141412]'}
    />
  );
}

export function VideoThumbnail({
  src,
  title = 'Video',
  className = 'w-full h-56 object-cover',
}: {
  src: string;
  title?: string;
  className?: string;
}) {
  const parsed = parseVideoSource(src);
  if (!parsed) return null;

  if (parsed.type === 'iframe') {
    return (
      <div className={`relative bg-[#1A1916] overflow-hidden ${className}`}>
        {parsed.thumbnailUrl ? (
          <img
            src={parsed.thumbnailUrl}
            alt={title}
            className="w-full h-full object-cover opacity-90"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full min-h-[160px] flex flex-col items-center justify-center gap-2 text-[#C9BEA9]">
            <span className="text-[11px] uppercase tracking-[0.14em]">{parsed.provider}</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center bg-[#141412]/25">
          <span className="w-12 h-12 rounded-full bg-[#141412]/80 border border-[#F5F1E9]/60 text-[#F5F1E9] flex items-center justify-center">
            <Play className="w-5 h-5 ml-0.5 fill-current" />
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative bg-[#141412] overflow-hidden">
      <video
        src={parsed.src}
        className={className}
        muted
        preload="metadata"
      />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#141412]/20">
        <span className="w-11 h-11 rounded-full bg-[#141412]/75 border border-[#F5F1E9]/50 text-[#F5F1E9] flex items-center justify-center">
          <Play className="w-4 h-4 ml-0.5 fill-current" />
        </span>
      </div>
    </div>
  );
}
