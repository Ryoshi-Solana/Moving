/**
 * The MOVING lockup as inline SVG so the wordmark follows the theme
 * (the badge is the same in both). Static files in /public are the dark-theme
 * lockup for places that cannot read CSS (social, token pages).
 */
export function Logo({ className, id = 'logo' }: { className?: string; id?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 210 38" className={className} role="img" aria-label="MOVING">
      <defs>
        <linearGradient id={`${id}-g`} x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#B5D9FD" />
          <stop offset="1" stopColor="#1A8DFF" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill={`url(#${id}-g)`} />
      <path d="M8 27.5V11l8.5 10.5L27 9" fill="none" stroke="#07162B" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 8.5h8v8" fill="none" stroke="#07162B" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      <g transform="translate(49 6)" fill="none" stroke="rgb(var(--c-ink))" strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M0 24V0l11 15L22 0v24" />
        <ellipse cx="42" cy="12" rx="11" ry="12" />
        <path d="M62 0l11 24L84 0" />
        <path d="M93 0v24" />
        <path d="M102 24V0l22 24V0" />
        <path d="M153 5.1A11 12 0 1 0 155 12H145" />
      </g>
    </svg>
  );
}
