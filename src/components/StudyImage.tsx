import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface StudyImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}

export function StudyImage({ src, alt, className = '', fallbackTitle }: StudyImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#E7F2EF] text-[#0D7366] p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-8 h-8 mb-2 opacity-75" />
        <span className="text-sm font-medium text-[#0F2927]">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
