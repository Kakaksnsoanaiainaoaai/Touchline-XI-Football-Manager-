import type { EmblemShape } from '../engine/types';

interface ClubCrestProps {
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  shape?: EmblemShape;
  size?: number;
  className?: string;
}

export function ClubCrest({
  shortName,
  primaryColor,
  secondaryColor,
  shape = 'shield',
  size = 40,
  className = '',
}: ClubCrestProps) {
  const abbr = shortName.slice(0, 3).toUpperCase();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {shape === 'shield' && (
        <>
          <path
            d="M24 4L40 10V23C40 33.5 32.8 41.2 24 44C15.2 41.2 8 33.5 8 23V10L24 4Z"
            fill={primaryColor}
            stroke={secondaryColor}
            strokeWidth="2.5"
          />
          <path
            d="M24 6.5V41.5C16.8 38.8 10.5 32 10.5 23V11.6L24 6.5Z"
            fill="rgba(0,0,0,0.18)"
          />
        </>
      )}

      {shape === 'crest' && (
        <>
          <path
            d="M10 8H38V26C38 35 31.5 41.5 24 44C16.5 41.5 10 35 10 26V8Z"
            fill={primaryColor}
            stroke={secondaryColor}
            strokeWidth="2.5"
          />
          <path d="M12 16H36V22H12V16Z" fill={secondaryColor} fillOpacity="0.22" />
        </>
      )}

      {shape === 'diamond' && (
        <>
          <path
            d="M24 4L43 24L24 44L5 24L24 4Z"
            fill={primaryColor}
            stroke={secondaryColor}
            strokeWidth="2.5"
          />
          <path d="M24 9L38 24L24 39L10 24L24 9Z" fill="rgba(0,0,0,0.15)" />
        </>
      )}

      {shape === 'banner' && (
        <>
          <path
            d="M11 6H37V34L24 43L11 34V6Z"
            fill={primaryColor}
            stroke={secondaryColor}
            strokeWidth="2.5"
          />
          <path d="M19 8H29V39L24 41.5L19 39V8Z" fill={secondaryColor} fillOpacity="0.24" />
        </>
      )}

      <text
        x="24"
        y="27"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="11"
        fontWeight="700"
        fontFamily="Barlow Condensed, sans-serif"
        letterSpacing="0.06em"
        style={{ paintOrder: 'stroke', stroke: 'rgba(11,17,23,0.8)', strokeWidth: 3 }}
      >
        {abbr}
      </text>
    </svg>
  );
}

export function TrophyCupIcon({ size = 64, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 12H46V24C46 33.5 39.8 40 32 40C24.2 40 18 33.5 18 24V12Z"
        fill="#F59E0B"
        stroke="#FDE68A"
        strokeWidth="2"
      />
      <path
        d="M18 16H10C10 24 13.5 28.5 18.5 29.5"
        stroke="#F59E0B"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M46 16H54C54 24 50.5 28.5 45.5 29.5"
        stroke="#F59E0B"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect x="29" y="40" width="6" height="10" fill="#D97706" />
      <path d="M20 50H44L47 56H17L20 50Z" fill="#1E293B" stroke="#F59E0B" strokeWidth="2" />
    </svg>
  );
}
