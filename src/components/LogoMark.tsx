/** The mark: a cartographic reticle and memory-grid compass with a gold waypoint. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={24}
      height={24}
      className={className}
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="16" fill="var(--logo-ground)" />
      <path
        d="M16 5.5V26.5M5.5 16H26.5"
        stroke="#FBFAF6"
        strokeOpacity="0.28"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <circle
        cx="16"
        cy="16"
        r="8.5"
        fill="none"
        stroke="#FBFAF6"
        strokeOpacity="0.82"
        strokeWidth="1.4"
      />
      <circle cx="16" cy="16" r="1.4" fill="#FBFAF6" />
      <circle cx="21.5" cy="10.5" r="3.2" fill="#FFC93A" />
    </svg>
  );
}
