import React, { useState, useEffect } from 'react';
import { BookOpen, Clapperboard, Film, Sparkles, Tv } from 'lucide-react';
import type { MediaType } from '../types/media';
import { buildCoverDisplayUrl, MEDIA_TYPE_LABELS } from '../types/media';

interface CoverArtProps {
  coverUrl: string | null | undefined;
  title: string;
  creator?: string | null;
  mediaType: MediaType;
  className?: string;
}

export const CoverArt: React.FC<CoverArtProps> = ({
  coverUrl,
  title,
  creator,
  mediaType,
  className = '',
}) => {
  const resolvedSrc = buildCoverDisplayUrl(coverUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  const Icon =
    mediaType === 'book'
      ? BookOpen
      : mediaType === 'series'
      ? Tv
      : mediaType === 'movie'
      ? Film
      : Clapperboard;

  if (!resolvedSrc || failed) {
    // Editorial clothbound fallback cover when an external image is unavailable
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-b from-[#E7EDE9] to-[#D7E2DC] dark:from-[#1E2924] dark:to-[#161E1A] border border-[#D4DDD7] dark:border-[#293630] flex flex-col justify-between p-4 select-none ${className}`}
      >
        <div className="flex items-center justify-between text-[11px] text-[#53645B] dark:text-[#8FA59A]">
          <span>{MEDIA_TYPE_LABELS[mediaType]}</span>
          <Icon className="w-3.5 h-3.5 opacity-75" />
        </div>
        <div className="my-auto py-2">
          <p className="font-serif text-sm font-medium leading-snug text-[#18201C] dark:text-[#ECF0ED] line-clamp-4">
            {title}
          </p>
          {creator && (
            <p className="mt-1.5 text-[11px] text-[#5B6660] dark:text-[#94A19A] line-clamp-2">
              {creator}
            </p>
          )}
        </div>
        <div className="h-px w-8 bg-[#9BB3A8] dark:bg-[#3A4D44]" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#EAECE9] dark:bg-[#1A221E] ${className}`}>
      <img
        src={resolvedSrc}
        alt={`Couverture officielle de ${title}`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
      />
    </div>
  );
};
