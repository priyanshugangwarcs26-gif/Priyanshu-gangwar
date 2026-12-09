import { useState } from 'react';
import { Calendar } from 'lucide-react';
import { resolveEventImage } from '../utils/eventImages';

interface EventImageProps {
  title: string;
  imageUrl?: string;
  alt?: string;
  className?: string;
}

export function EventImage({ title, imageUrl, alt, className = '' }: EventImageProps) {
  const [failed, setFailed] = useState(false);
  const src = resolveEventImage(title, imageUrl);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt ?? `${title} campus event`}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-900 p-4 text-center text-white ${className}`}
      >
        <Calendar className="h-7 w-7 text-indigo-200" aria-hidden="true" />
        <span className="mt-2 line-clamp-2 max-w-xs text-xs font-medium text-slate-200">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt ?? `${title} — campus event photography`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
