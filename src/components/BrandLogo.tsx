import { useId } from 'react';

interface BrandLogoProps {
  variant?: 'default' | 'inverse';
  size?: 'sm' | 'md';
}

export function BrandLogo({ variant = 'default', size = 'md' }: BrandLogoProps) {
  const gradId = useId();
  const isInverse = variant === 'inverse';
  const iconBox = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className={`${iconBox} shrink-0 drop-shadow-xs`}
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isInverse ? '#4f46e5' : '#4338ca'} />
            <stop offset="100%" stopColor={isInverse ? '#818cf8' : '#6366f1'} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="32" height="32" rx="9" fill={`url(#${gradId})`} />
        <path
          d="M11 8.5v3.5M25 8.5v3.5"
          stroke="#e0e7ff"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <rect
          x="7.5"
          y="10.5"
          width="21"
          height="17.5"
          rx="4"
          stroke="#ffffff"
          strokeWidth="2"
          fill="none"
          opacity="0.92"
        />
        <path
          d="M10.5 20.5h3.3l2.2-5 3 9 2.3-4h4.2"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="26" cy="14" r="1.4" fill="#fde68a" />
      </svg>
      <span
        className={`font-display ${textSize} font-bold tracking-tight ${
          isInverse ? 'text-white' : 'text-slate-900'
        }`}
      >
        Campus<span className={isInverse ? 'text-indigo-200' : 'text-indigo-700'}>Pulse</span>
      </span>
    </span>
  );
}
