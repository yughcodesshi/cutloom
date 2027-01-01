interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function CutloomMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#1e1e22" />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="13.25"
        stroke="#ededef"
        strokeOpacity="0.12"
        strokeWidth="1.5"
      />
      <path d="M15 19H38.5L31 32H11L15 19Z" fill="#ededef" />
      <path d="M33 32H53L49 45H25.5L33 32Z" fill="#ededef" />
      <path d="M44.5 14L19.5 50" stroke="#ef5b3a" strokeWidth="4" strokeLinecap="round" />
      <circle cx="48" cy="19" r="2.8" fill="#ef5b3a" />
    </svg>
  );
}

export function CutloomLogo({ size = 24, showWordmark = true, className = '' }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <CutloomMark size={size} />
      {showWordmark && (
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#ededef]">
          Cutloom
        </span>
      )}
    </span>
  );
}
