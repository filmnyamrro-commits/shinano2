import React from 'react';
import { FootballClub } from '../types/game';

interface ClubBadgeProps {
  club: FootballClub;
  size?: 'sm' | 'md' | 'lg';
}

export const ClubBadge: React.FC<ClubBadgeProps> = ({ club, size = 'md' }) => {
  const px = size === 'sm' ? 32 : size === 'lg' ? 56 : 42;

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 64 64"
      className="shrink-0"
      aria-label={`${club.name} crest`}
    >
      <defs>
        <clipPath id={`crest-${club.id}-${size}`}>
          {club.crestStyle === 'circle' ? (
            <circle cx="32" cy="32" r="28" />
          ) : club.crestStyle === 'diamond' ? (
            <polygon points="32,3 60,32 32,61 4,32" />
          ) : club.crestStyle === 'banner' ? (
            <path d="M10,6 H54 V40 L32,60 L10,40 Z" />
          ) : (
            <path d="M10,8 H54 V34 C54,48 32,59 32,59 C32,59 10,48 10,34 Z" />
          )}
        </clipPath>
      </defs>

      <g clipPath={`url(#crest-${club.id}-${size})`}>
        <rect x="0" y="0" width="64" height="64" fill={club.primaryColor} />
        {club.pattern === 'stripes' && (
          <>
            <rect x="10" y="0" width="11" height="64" fill={club.secondaryColor} />
            <rect x="32" y="0" width="11" height="64" fill={club.secondaryColor} />
            <rect x="54" y="0" width="11" height="64" fill={club.secondaryColor} />
          </>
        )}
        {club.pattern === 'hoops' && (
          <>
            <rect x="0" y="12" width="64" height="12" fill={club.secondaryColor} />
            <rect x="0" y="36" width="64" height="12" fill={club.secondaryColor} />
          </>
        )}
        {club.pattern === 'halves' && (
          <rect x="32" y="0" width="32" height="64" fill={club.secondaryColor} />
        )}
        {club.pattern === 'sash' && (
          <polygon points="-8,48 48,-8 68,12 12,68" fill={club.secondaryColor} />
        )}
        {club.pattern === 'chevron' && (
          <polygon points="0,24 32,38 64,24 64,38 32,52 0,38" fill={club.secondaryColor} />
        )}
        {club.pattern === 'solid' && (
          <rect x="0" y="44" width="64" height="20" fill={club.secondaryColor} opacity="0.88" />
        )}

        {/* Center ribbon for crisp short code legibility */}
        <rect x="8" y="23" width="48" height="18" rx="2" fill="#0f172a" fillOpacity="0.88" />
      </g>

      {/* Outer metallic border */}
      {club.crestStyle === 'circle' ? (
        <circle
          cx="32"
          cy="32"
          r="28"
          fill="none"
          stroke={club.accentColor}
          strokeWidth="3"
        />
      ) : club.crestStyle === 'diamond' ? (
        <polygon
          points="32,3 60,32 32,61 4,32"
          fill="none"
          stroke={club.accentColor}
          strokeWidth="3"
        />
      ) : club.crestStyle === 'banner' ? (
        <path
          d="M10,6 H54 V40 L32,60 L10,40 Z"
          fill="none"
          stroke={club.accentColor}
          strokeWidth="3"
        />
      ) : (
        <path
          d="M10,8 H54 V34 C54,48 32,59 32,59 C32,59 10,48 10,34 Z"
          fill="none"
          stroke={club.accentColor}
          strokeWidth="3"
        />
      )}

      <text
        x="32"
        y="36"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="12"
        fontWeight="700"
        fontFamily="Chakra Petch, sans-serif"
        letterSpacing="0.8"
      >
        {club.shortCode}
      </text>
    </svg>
  );
};
