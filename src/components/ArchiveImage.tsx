import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { useResolvedMediaUrl } from '../lib/freeMediaStore';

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
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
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
      src={resolvedSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
