/** A fuel drop that doubles as an upside-down map pin. */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="var(--sign)" />
      <rect x="4.5" y="4.5" width="55" height="55" rx="11" fill="none" stroke="var(--sign-ink)" strokeWidth="2.5" />
      <path fill="var(--sign-ink)" d="M32 13C32 13 19 28.5 19 38a13 13 0 0 0 26 0C45 28.5 32 13 32 13Z" />
      <circle cx="32" cy="38" r="5" fill="var(--sign)" />
    </svg>
  );
}
