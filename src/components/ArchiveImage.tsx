import { useEffect, useMemo, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { extractDriveImageCandidates } from '../lib/driveContributions';
import { isFirestoreMediaUrl, useResolvedMediaUrl } from '../lib/freeMediaStore';

const SAFE_RESOLVED_DATA_IMAGE_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;

interface ArchiveImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  dark?: boolean;
  loading?: 'lazy' | 'eager';
}

export function ArchiveImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackTitle,
  dark = false,
  loading = 'lazy',
}: ArchiveImageProps) {
  const resolvedSrc = useResolvedMediaUrl(src);
  const isFsMedia = useMemo(() => isFirestoreMediaUrl(src || ''), [src]);
  const candidates = useMemo(() => {
    if (isFsMedia) {
      return SAFE_RESOLVED_DATA_IMAGE_RE.test(resolvedSrc) ? [resolvedSrc] : [];
    }
    return extractDriveImageCandidates(resolvedSrc);
  }, [isFsMedia, resolvedSrc]);
  const [candidateIndex, setCandidateIndex] = useState(0);

  useEffect(() => {
    setCandidateIndex(0);
  }, [resolvedSrc]);

  const activeSrc = candidates[candidateIndex] || '';

  if (!activeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center p-6 text-center ${
          dark
            ? 'bg-[#24231F] text-[#B8B3AA]'
            : 'bg-[#E9E1D5] text-[#685545]'
        } ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-5 h-5 mb-2 opacity-60" strokeWidth={1.5} />
        <span className="font-serif italic text-sm opacity-80">
          {fallbackTitle || alt || 'Archival frame'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setCandidateIndex((i) => i + 1)}
      className={className}
    />
  );
}
