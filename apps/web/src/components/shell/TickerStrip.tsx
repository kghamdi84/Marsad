import { Clock3 } from 'lucide-react';
import { sparkPath, type StripCell } from '../../lib/strip';
import { useQuickLook } from '../QuickLook';
import { Tip } from './Tip';
import { useHome } from './prefs';

export type FreshTone = 'live' | 'neutral' | 'warn' | 'crit';

export interface FreshChip {
  label: string;
  tone: FreshTone;
  /** Tooltip lines separated by `|`. */
  tip: string;
}

/** Freshness colours repeat the words, never replace them (handoff rule 1). */
export const FRESH_CLASS: Record<FreshTone, string> = {
  live: 'bg-up-soft text-up',
  neutral: 'bg-sub text-ink2',
  warn: 'bg-warn-soft text-warn',
  crit: 'bg-crit-soft text-crit',
};
const FRESH_TEXT: Record<FreshTone, string> = {
  live: 'text-up',
  neutral: 'text-ink2',
  warn: 'text-warn',
  crit: 'text-crit',
};

function provenance(c: StripCell): string {
  if (c.source === 'fred')
    return `Source: FRED ${c.series ?? ''}|As of: ${c.asOf ?? 'not available'}|Published with a lag of one business day or more`;
  if (c.delayed)
    return `Source: Massive stocks snapshot (Stocks Starter)|As of: ${c.delayed.at.slice(0, 16).replace('T', ' ')} UTC|${c.delayed.label}`;
  return `Source: Massive daily bars|As of: close ${c.asOf ?? 'not available'}|End of day`;
}

function Cell({ c }: { c: StripCell }) {
  const h = useHome();
  const open = useQuickLook();
  const tone = c.dir === 'up' ? 'text-up' : c.dir === 'down' ? 'text-down' : 'text-ink3';
  const body = (
    <>
      <span className="text-[11px] font-semibold text-ink2">{c.label}</span>{' '}
      {c.price === null ? (
        <span className="text-[11px] font-semibold text-crit">{h.noValue}</span>
      ) : (
        <span dir="ltr" className="text-xs font-semibold text-ink">
          {c.price}
        </span>
      )}{' '}
      {c.change && (
        <>
          <span dir="ltr" className={`text-[11px] font-semibold ${tone}`}>
            {c.change}
          </span>
          <svg width="40" height="14" viewBox="0 0 40 14" aria-hidden="true" className="flex-none">
            <path
              d={sparkPath(c.spark)}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinejoin="round"
              className={tone}
            />
          </svg>
        </>
      )}
    </>
  );
  const cls = `flex h-full flex-none items-center gap-2 border-e border-line px-3 whitespace-nowrap ${
    c.watchStart ? 'border-s-[3px] border-s-line' : ''
  }`;
  // The visible text names the cell (WCAG 2.5.3); the date and the action follow for screen readers only.
  const extra = (
    <span className="sr-only">
      {`, ${c.asOf ?? h.noValue}`}
      {c.ticker ? `. ${h.palette.openTicker(c.ticker)}` : ''}
    </span>
  );
  return (
    <Tip text={provenance(c)} className="h-full">
      {c.ticker ? (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => open(c.ticker as string)}
          className={`${cls} hover:bg-elev`}
        >
          {body}
          {extra}
        </button>
      ) : (
        <span tabIndex={0} className={cls}>
          {body}
          {extra}
        </span>
      )}
    </Tip>
  );
}

/**
 * The ticker strip (36 px): the freshness of its prices first, then the market cells and the watchlist. Static and
 * scrolls sideways; no marquee. A cell with no stored value says "Data unavailable" instead of a number.
 */
export function TickerStrip({
  cells,
  fresh,
  loading,
}: {
  cells: readonly StripCell[];
  fresh: FreshChip;
  loading: boolean;
}) {
  const h = useHome();
  return (
    <div
      role="region"
      aria-label={h.strip}
      className="flex h-[var(--strip)] flex-none items-stretch overflow-x-auto overflow-y-hidden border-b border-line bg-surface [scrollbar-width:thin]"
    >
      <Tip text={fresh.tip} className="h-full">
        <span
          tabIndex={0}
          className={`flex h-full flex-none items-center gap-1.5 border-e border-line px-3 text-[11px] font-semibold whitespace-nowrap ${FRESH_TEXT[fresh.tone]}`}
        >
          <Clock3 aria-hidden="true" size={12} strokeWidth={1.6} />
          {fresh.label}
        </span>
      </Tip>
      {loading ? (
        <span aria-hidden="true" className="flex flex-1 items-center gap-6 px-3">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="h-2.5 w-[110px] flex-none rounded bg-sub" />
          ))}
        </span>
      ) : (
        cells.map((c) => <Cell key={c.key} c={c} />)
      )}
    </div>
  );
}
