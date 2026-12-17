/** The mark: a rounded .cpp extension tile with a gold dot. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={24}
      height={24}
      className={className}
      aria-hidden="true"
    >
      <rect
        x="0.5"
        y="0.5"
        width="31"
        height="31"
        rx="6.5"
        fill="var(--logo-ground)"
        stroke="rgb(160 190 255 / 0.24)"
        strokeWidth="0.85"
      />
      <rect x="3.0" y="16.8" width="3.1" height="3.1" rx="0.7" fill="#FFC93A" />
      <path
        fill="none"
        stroke="#FBFAF6"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12.25 11.7 C11.9 10.85 11.15 10.45 10.25 10.45 C9.0 10.45 8.4 11.25 8.4 12.75 V16.65 C8.4 18.15 9.0 18.95 10.25 18.95 C11.15 18.95 11.9 18.55 12.25 17.7"
      />
      <path
        fill="none"
        stroke="#FBFAF6"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.0 10.45 V23.65 M16.0 12.25 C16.5 10.95 17.35 10.45 18.45 10.45 C19.65 10.45 20.25 11.25 20.25 12.75 V16.65 C20.25 18.15 19.65 18.95 18.45 18.95 C17.35 18.95 16.5 18.45 16.0 17.15"
      />
      <path
        fill="none"
        stroke="#FBFAF6"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M24.0 10.45 V23.65 M24.0 12.25 C24.5 10.95 25.35 10.45 26.45 10.45 C27.65 10.45 28.25 11.25 28.25 12.75 V16.65 C28.25 18.15 27.65 18.95 26.45 18.95 C25.35 18.95 24.5 18.45 24.0 17.15"
      />
    </svg>
  );
}
