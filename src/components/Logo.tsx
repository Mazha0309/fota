export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="FOTA logo">
      <rect x="3" y="3" width="58" height="58" rx="15" fill="#ff4d94" stroke="#1b1730" strokeWidth="4" />
      <circle cx="32" cy="25" r="6.5" fill="#fbf5e9" stroke="#1b1730" strokeWidth="3" />
      <path d="M32 31.5 L24.5 52 H39.5 Z" fill="#fbf5e9" stroke="#1b1730" strokeWidth="3" strokeLinejoin="round" />
      <path d="M18 16 C10.5 23.5 10.5 31.5 18 39" fill="none" stroke="#1b1730" strokeWidth="3" strokeLinecap="round" />
      <path d="M46 16 C53.5 23.5 53.5 31.5 46 39" fill="none" stroke="#1b1730" strokeWidth="3" strokeLinecap="round" />
      <path d="M13 10 C2.5 21 2.5 33.5 13 44.5" fill="none" stroke="#ffd166" strokeWidth="3" strokeLinecap="round" />
      <path d="M51 10 C61.5 21 61.5 33.5 51 44.5" fill="none" stroke="#ffd166" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <LogoMark size={40} />
      <span className="brand-copy">
        <span className="brand-name">FOTA</span>
        {!compact && <span className="brand-tag">Femboys On The Air</span>}
      </span>
    </span>
  );
}
