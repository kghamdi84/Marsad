/** The observatory mark: a dial with a blue centre (v2 handoff, kept in the home redesign). */
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="flex-none"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        stroke="var(--color-ink3)"
        strokeWidth="1.4"
        fill="var(--color-elev)"
      />
      <circle cx="16" cy="16" r="8" stroke="var(--color-ink3)" strokeWidth="1.2" />
      <path
        d="M16 5V9M16 23V27M5 16H9M23 16H27"
        stroke="var(--color-up)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="2.6" fill="var(--color-up)" />
    </svg>
  );
}
