import { useId, useState, type ReactElement, type ReactNode } from 'react';

/**
 * A small tooltip for provenance and shortcuts (the handoff's `data-tip`): lines separated by `|`, shown on hover
 * and on keyboard focus, and named by `aria-describedby` so screen readers hear it too. Positioned with logical
 * properties, so it mirrors in Arabic.
 */
export function Tip({
  text,
  children,
  side = 'below',
  className = '',
}: {
  text: string;
  children: ReactNode;
  side?: 'below' | 'end';
  className?: string;
}): ReactElement {
  const id = useId();
  const [open, setOpen] = useState(false);
  const lines = text.split('|').filter((l) => l.trim() !== '');
  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {open && lines.length > 0 && (
        <span
          id={id}
          role="tooltip"
          className={`pointer-events-none absolute z-[90] flex w-max max-w-72 flex-col gap-0.5 rounded-md border border-line-strong bg-elev px-2.5 py-1.5 text-[11px] leading-snug font-normal whitespace-normal text-ink2 shadow-lg ${
            side === 'end' ? 'start-full top-1/2 ms-2 -translate-y-1/2' : 'end-0 top-full mt-1.5'
          }`}
        >
          {lines.map((l, i) => (
            <span key={i} className={i === 0 ? 'font-semibold text-ink' : ''}>
              {l}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
