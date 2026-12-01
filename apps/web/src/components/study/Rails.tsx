import { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { toFixedHalfUp, type BarSummary, type DailyBar } from '@marsad/core';
import { currentDelayed, loadDelayedQuotes, type CurrentDelayed } from '../../lib/delayed';
import { loadPulse } from '../../lib/pulse';
import { loadRail } from '../../lib/rail';
import { useQuotePoll } from '../../lib/refresh';
import { weekdayDayMonth } from '../../lib/dates';
import { Num, signedPct } from '../ui/kit';
import { Tr } from '../../lib/display';
import { t } from '../../strings';

const x = t.study.ui.rail;

const price = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 57.9M, 1.2B: share volumes in a narrow column. */
function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${toFixedHalfUp(n / 1e9, 2)}B`;
  if (a >= 1e6) return `${toFixedHalfUp(n / 1e6, 2)}M`;
  if (a >= 1e3) return `${toFixedHalfUp(n / 1e3, 1)}K`;
  return String(Math.round(n));
}

function toneOf(p: number | null): string {
  return p === null || p === 0 ? 'text-ink3' : p > 0 ? 'text-up' : 'text-down';
}

/** The ET clock time of an ISO instant, e.g. "14:09 ET". */
function etTime(iso: string): string {
  const d = new Date(iso);
  const hm = d.toLocaleTimeString('en-US', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return `${hm} ET`;
}

/** The market calendar the shell already loads, for judging whether a delayed quote is current. */
function useCalendar() {
  const q = useQuery({ queryKey: ['pulse'], queryFn: loadPulse, refetchInterval: 60_000 });
  return q.data?.calendar ?? null;
}

/**
 * The watchlist rail (ADR 0062, after Webull's iPad layout): every watchlist ticker with its name, price and day
 * change, the open company tinted and marked current. The price is the delayed quote while it is current, else the
 * last close; the change always carries its sign and arrow.
 */
export function WatchRail({ ticker }: { ticker: string }) {
  const poll = useQuotePoll();
  const q = useQuery({
    queryKey: ['study-rail'],
    queryFn: loadRail,
    staleTime: 0,
    refetchInterval: poll,
  });
  const calendar = useCalendar();
  const now = new Date();
  return (
    <nav aria-labelledby="rail-watch-h" className="flex min-h-0 flex-col">
      <div className="flex items-baseline justify-between gap-2 px-4 pt-4 pb-2">
        <h2 id="rail-watch-h" className="text-[17px] font-semibold text-ink">
          <Tr text={x.watchTitle} />
        </h2>
        {q.data?.defaultList && <span className="text-xs text-ink3">{x.startingList}</span>}
      </div>
      <div aria-hidden="true" className="flex justify-between px-4 pb-1.5 text-xs text-ink3">
        <span>{x.symbol}</span>
        <span>{x.price}</span>
      </div>
      {q.isError && (
        <p role="alert" className="px-4 text-sm text-crit">
          {x.error}
        </p>
      )}
      <ul className="flex flex-col">
        {(q.data?.tickers ?? []).map((tk) => {
          const bars = q.data?.bars[tk] ?? [];
          const last = bars.at(-1);
          const prev = bars.at(-2);
          const delayed = currentDelayed(q.data?.quotes[tk], last?.date ?? null, now, calendar);
          const p = delayed?.price ?? last?.close ?? null;
          const pct =
            delayed?.changePct ??
            (last && prev && prev.close > 0 ? (last.close / prev.close - 1) * 100 : null);
          const on = tk === ticker;
          return (
            <li key={tk}>
              <Link
                to="/study/$ticker"
                params={{ ticker: tk }}
                aria-current={on ? 'page' : undefined}
                className={`grid min-h-[72px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-b border-elev px-4 py-2.5 no-underline ${
                  on ? 'bg-elev' : 'hover:bg-surface'
                }`}
              >
                <span className="flex min-w-0 flex-col">
                  <span className={`text-[17px] text-ink ${on ? 'font-semibold' : 'font-medium'}`}>
                    {tk}
                  </span>
                  <span className="truncate text-[13px] text-ink3">{q.data?.names[tk] ?? ''}</span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="text-[17px] font-medium text-ink">
                    <Num>{p === null ? x.noPrice : price(p)}</Num>
                  </span>
                  {pct !== null && (
                    <span className={`text-[13px] font-semibold ${toneOf(pct)}`}>
                      <Num>{signedPct(pct, 2)}</Num>
                    </span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The stored delayed quote for one ticker, when current; null otherwise (the close stays). */
export function useDelayed(ticker: string, lastBarDate: string | null): CurrentDelayed | null {
  const poll = useQuotePoll();
  const q = useQuery({
    queryKey: ['delayed', ticker],
    queryFn: () => loadDelayedQuotes([ticker]),
    staleTime: 0,
    refetchInterval: poll,
  });
  const calendar = useCalendar();
  return currentDelayed(q.data?.[ticker], lastBarDate, new Date(), calendar);
}

/** The big price, its change and the line that says what the price is (delayed with its time, or a close). */
export function PriceBlock({
  summary,
  delayed,
  size = 'lg',
}: {
  summary: BarSummary;
  delayed: CurrentDelayed | null;
  size?: 'lg' | 'md';
}) {
  const p = delayed?.price ?? summary.lastClose;
  const pct = delayed ? delayed.changePct : summary.changePct;
  const base = delayed ? (pct === null ? null : p / (1 + pct / 100)) : null;
  const abs =
    delayed && base !== null
      ? p - base
      : summary.previousClose !== null
        ? summary.lastClose - summary.previousClose
        : null;
  return (
    <div className="flex flex-col gap-1" data-testid="price-block">
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
        <span
          className={`leading-none font-semibold tracking-[-0.02em] ${toneOf(pct)} ${
            size === 'lg' ? 'text-[44px]' : 'text-[30px]'
          }`}
        >
          <Num>{price(p)}</Num>
        </span>
        <span className={`flex flex-col text-sm leading-tight font-semibold ${toneOf(pct)}`}>
          {abs !== null && <Num>{`${abs >= 0 ? '+' : '−'}${price(Math.abs(abs))}`}</Num>}
          {pct !== null && <Num>{signedPct(pct, 2)}</Num>}
        </span>
      </div>
      <span className="text-xs text-ink3">
        <Num>
          {delayed
            ? x.delayedAt(delayed.label, etTime(delayed.asOf))
            : x.closeOn(weekdayDayMonth(summary.asOf))}
        </Num>
      </span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs tracking-wide text-ink3 uppercase">{label}</dt>
      <dd className="text-[15px] font-medium text-ink">
        <Num>{value}</Num>
      </dd>
    </div>
  );
}

/**
 * The last completed session's open, high, low, previous close and volume, and the 52-week range from core's bar
 * summary (one calculation engine), with how many sessions it covers when less than a year is stored.
 */
export function SessionStats({
  bars,
  summary,
}: {
  bars: readonly DailyBar[];
  summary: BarSummary;
}) {
  const stats = useMemo(() => {
    const last = bars.at(-1);
    if (!last) return null;
    const vol20 = bars.slice(-20);
    return {
      last,
      prev: bars.at(-2) ?? null,
      avgVol: vol20.reduce((a, b) => a + b.volume, 0) / vol20.length,
    };
  }, [bars]);
  if (!stats) return null;
  const { last, prev } = stats;
  return (
    <section aria-labelledby="rail-session-h" className="flex flex-col gap-2.5">
      <h3 id="rail-session-h" className="text-xs text-ink3">
        <Num>{x.sessionOf(weekdayDayMonth(last.date))}</Num>
      </h3>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Stat label={x.open} value={price(last.open)} />
        <Stat label={x.high} value={price(last.high)} />
        <Stat label={x.prevClose} value={prev ? price(prev.close) : x.noPrice} />
        <Stat label={x.low} value={price(last.low)} />
        <Stat label={x.volume} value={compact(last.volume)} />
        <Stat label={x.avgVolume} value={compact(stats.avgVol)} />
        <Stat label={x.high52} value={price(summary.high52w)} />
        <Stat label={x.low52} value={price(summary.low52w)} />
      </dl>
      {summary.rangeSessions < 252 && (
        <p className="text-xs text-ink3">{x.range52Short(summary.rangeSessions)}</p>
      )}
    </section>
  );
}
