import { createContext, useContext, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { Tr } from '../../lib/display';
import { t } from '../../strings';

/**
 * Even cards (ADR 0060). `CardGrid` stretches every row, so the cards in a row share one height and their footers
 * line up; nothing is clipped and nothing scrolls inside a card. Columns follow the grid's own width (a container
 * query): one on phones, two on iPad, three on wide screens. On one column each card takes its natural height.
 */
export function CardGrid({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="@container">
      <div
        className={`grid grid-cols-1 items-stretch gap-3 @3xl:grid-cols-2 @6xl:grid-cols-3 ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

/** The footer link of a summary card: 44 points, names its card for screen readers, mirrors in Arabic. */
export function MoreLink({
  to,
  search,
  hash,
  label = t.common.moreDetails,
  card,
}: {
  to: string;
  search?: Record<string, string>;
  hash?: string;
  label?: string;
  /** The card title, read out after the label ("More details: Fear and Greed"). */
  card: string;
}) {
  return (
    <Link
      to={to as never}
      search={search as never}
      {...(hash ? { hash } : {})}
      aria-label={`${label}: ${card}`}
      className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-link underline-offset-4 hover:underline"
    >
      {label}
      <ChevronRight aria-hidden="true" size={16} className="rtl:rotate-180" />
    </Link>
  );
}

/**
 * Set on a detail page that shows a card's summary above its full content (ADR 0060): the summary keeps its
 * headline, warning and provenance, drops its "More details" link (it would point at the page itself) and takes
 * `-summary` ids, so they never clash with the full card's ids below it.
 */
export const SummaryOnDetail = createContext(false);

/**
 * A summary card (ADR 0060), top to bottom: the title and a state chip in words; one headline figure or state;
 * one line of why; a warning line whenever an input is missing, stale, under 30 cases or lagged; at most five rows;
 * a footer with the source and as-of at the start and "More details" at the end.
 *
 * `state`, `source` and `asOf` are required, so no card reaches the page without its provenance; `asOf` null reads
 * "Data unavailable". The warning is never clamped and never behind a tap.
 */
export function SummaryCard({
  id,
  title,
  state,
  headline,
  why,
  warning,
  source,
  asOf,
  more,
  span = 1,
  children,
}: {
  id: string;
  title: string;
  /** A freshness or state chip with its words (for example a `Pill`). */
  state: ReactNode;
  headline: ReactNode;
  why?: ReactNode;
  warning?: ReactNode;
  source: string;
  asOf: string | null;
  /** Usually a `MoreLink`. */
  more?: ReactNode;
  /** 2 spans two columns where there are two or more (tables, comparisons). */
  span?: 1 | 2;
  children?: ReactNode;
}) {
  const onDetail = useContext(SummaryOnDetail);
  if (onDetail) id = `${id}-summary`;
  return (
    <section
      aria-labelledby={id}
      data-summary-card=""
      className={`flex min-w-0 flex-col rounded-lg border border-line bg-surface ${span === 2 ? '@3xl:col-span-2' : ''}`}
    >
      <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1 ps-3 pe-2">
        <h2 id={id} className="min-w-0 flex-1 text-[13px] leading-[1.4] font-semibold text-ink">
          <Tr text={title} />
          {onDetail && <span className="sr-only">{t.common.summarySuffix}</span>}
        </h2>
        {state}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3 text-[13px] leading-normal">
        <div className="text-[22px] leading-tight font-semibold text-ink tabular-nums">
          {headline}
        </div>
        {why && <p className="text-ink2">{why}</p>}
        {warning && (
          <p data-card-warning="" className="flex items-start gap-1.5 text-warn">
            <AlertTriangle aria-hidden="true" size={14} className="mt-0.5 flex-none" />
            <span>{warning}</span>
          </p>
        )}
        {children && <div className="flex min-w-0 flex-col">{children}</div>}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 border-t border-line ps-3 pe-2">
        <span className="py-2 text-[11px] text-ink3">
          {asOf ? t.common.sourceAsOf(source, asOf) : t.common.sourceUnavailable(source)}
        </span>
        {!onDetail && more}
      </div>
    </section>
  );
}

/** One label and value row of a summary card. */
export function SummaryRow({
  label,
  value,
  note,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="flex min-h-8 items-baseline justify-between gap-3 border-b border-line py-1.5 last:border-b-0">
      <span className="min-w-0 text-ink2">
        {label}
        {note && <span className="block text-[11px] text-ink3">{note}</span>}
      </span>
      <span className="flex-none text-end font-semibold text-ink tabular-nums">{value}</span>
    </div>
  );
}
