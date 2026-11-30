import { useRef, useState, type KeyboardEvent } from 'react';
import { Pause, Play } from 'lucide-react';
import {
  US_EASTERN,
  clusterNews,
  formatClock,
  toFixedHalfUp,
  type NewsItem,
  type WatchImpactItem,
} from '@marsad/core';
import {
  feedTime,
  filingLabel,
  signedPctText,
  type FeedEvent,
  type FeedKind,
} from '../../lib/home';
import { weekdayDayMonth } from '../../lib/dates';
import { useQuickLook } from '../QuickLook';
import { useHomeWatch } from '../shell/prefs';
import { HoverPreview } from './HoverPreview';
import { PanelEmpty } from './Panel';

/** A ticker chip: a click opens quick look (handoff). At least 24 px tall (WCAG 2.2 target size). */
export function TickerChip({
  ticker,
  chipRef,
  tabIndex,
  onKeyDown,
}: {
  ticker: string;
  chipRef?: (el: HTMLButtonElement | null) => void;
  tabIndex?: number;
  onKeyDown?: (e: KeyboardEvent) => void;
}) {
  const open = useQuickLook();
  return (
    <HoverPreview ticker={ticker}>
      <button
        ref={chipRef}
        type="button"
        tabIndex={tabIndex}
        onKeyDown={onKeyDown}
        aria-haspopup="dialog"
        onClick={(e) => {
          e.stopPropagation();
          open(ticker);
        }}
        className="inline-flex min-h-6 flex-none items-center rounded border border-line-strong bg-elev px-1.5 text-[11px] font-semibold whitespace-nowrap text-ink hover:border-ink3 pointer-coarse:min-h-11"
      >
        {ticker}
      </button>
    </HoverPreview>
  );
}

/** j and k (or arrows) move a cursor through rows; Enter opens the row. */
function useCursor(count: number, open: (i: number) => void) {
  const [cur, setCur] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      open(i);
      return;
    }
    const down = e.key === 'j' || e.key === 'ArrowDown';
    const up = e.key === 'k' || e.key === 'ArrowUp';
    if (!down && !up) return;
    e.preventDefault();
    const next = down ? Math.min(count - 1, i + 1) : Math.max(0, i - 1);
    setCur(next);
    refs.current[next]?.focus();
  };
  return { cur, setCur, refs, onKey };
}

/** The "Highest impact" list: impact-1's top five with the level as a word, the time, why and the source. */
export function ImpactList({
  items,
  now,
  stale,
}: {
  items: readonly WatchImpactItem[];
  now: Date;
  /** Names of stale feeds, or null while the feed status is not loaded (ADR 0060). */
  stale?: readonly string[] | null;
}) {
  const h = useHomeWatch();
  const open = useQuickLook();
  const { cur, setCur, refs, onKey } = useCursor(items.length, (i) => {
    const it = items[i];
    if (it) open(it.ticker);
  });
  if (items.length === 0)
    return (
      <PanelEmpty>
        {h.emptyImp}
        <span
          data-testid="impact-feeds"
          className={`mt-1 block text-[11px] ${stale && stale.length > 0 ? 'text-warn' : 'text-ink3'}`}
        >
          {h.impFeeds(stale ?? [], stale === null || stale === undefined)}
        </span>
      </PanelEmpty>
    );
  const why = (x: WatchImpactItem) => {
    switch (x.kind) {
      case 'halt':
        return h.why.halt('');
      case 'filing':
        return x.form?.startsWith('8-K')
          ? h.why.filing8k(filingLabel(x.form, x.items ?? []))
          : h.why.periodic(x.form ?? '');
      case 'move':
        return h.why.move(signedPctText(x.changePct ?? 0), toFixedHalfUp(x.volumeRatio ?? 0, 1));
      case 'earnings':
        return h.why.earnings(x.date ? weekdayDayMonth(x.date) : '');
    }
  };
  const src = (x: WatchImpactItem) =>
    x.kind === 'halt'
      ? h.src.halts
      : x.kind === 'filing'
        ? h.src.sec
        : x.kind === 'move'
          ? h.src.bars
          : h.src.calendar;
  return (
    <>
      <div role="list" aria-label={h.impact} className="flex flex-col">
        {items.map((x, i) => (
          <div role="listitem" key={`${x.kind}:${x.ticker}:${x.at ?? x.date}`}>
            {/* The row is clickable with a mouse; the keyboard reaches it through its ticker chip (one tab stop,
                j and k move between rows), so no interactive element sits inside another. */}
            <div
              onClick={() => {
                setCur(i);
                open(x.ticker);
              }}
              className={`flex min-h-[var(--row-h)] cursor-pointer flex-col gap-1 border-b border-line px-3 py-2 hover:bg-elev ${
                x.level === 'High'
                  ? 'border-s-[3px] border-s-warn'
                  : 'border-s-[3px] border-s-line-strong'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <TickerChip
                  ticker={x.ticker}
                  chipRef={(el) => {
                    refs.current[i] = el;
                  }}
                  tabIndex={i === cur ? 0 : -1}
                  onKeyDown={(e) => onKey(e, i)}
                />
                <span
                  className={`inline-flex items-center rounded px-1.5 py-px text-[11px] font-semibold whitespace-nowrap ${
                    x.level === 'High' ? 'bg-warn-soft text-warn' : 'bg-sub text-ink2'
                  }`}
                >
                  {h.levels[x.level]}
                </span>
                <span className="flex-1" />
                <span className="text-[11px] whitespace-nowrap text-ink3" dir="ltr">
                  {x.at
                    ? `${feedTime(x.at, now)}${feedTime(x.at, now).includes(':') ? ' ET' : ''}`
                    : h.src.calendar.split(' · ')[0]}
                </span>
              </span>
              <span className="leading-snug text-ink">{why(x)}</span>
              <span className="text-[11px] text-ink3">{src(x)}</span>
            </div>
          </div>
        ))}
      </div>
      <span className="px-3 py-2 text-[11px] text-ink3">{h.impactNote}</span>
    </>
  );
}

const minutesAgo = (iso: string, now: Date) =>
  Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000));
function ago(iso: string, now: Date): string {
  const m = minutesAgo(iso, now);
  if (m < 60) return `${m} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

/** "Latest news": six clustered stories with the outlet, the best tier, the age, ticker chips and similar count. */
export function NewsList({ news, now }: { news: readonly NewsItem[]; now: Date }) {
  const h = useHomeWatch();
  const clusters = clusterNews(news)
    .sort(
      (a, b) =>
        Date.parse(b.articles.at(-1)?.publishedAt ?? b.earliest) -
        Date.parse(a.articles.at(-1)?.publishedAt ?? a.earliest),
    )
    .slice(0, 6);
  if (clusters.length === 0) return <PanelEmpty>{h.emptyNews}</PanelEmpty>;
  return (
    <div role="list" aria-label={h.news} className="flex flex-col">
      {clusters.map((c) => {
        const head = c.articles[0];
        if (!head) return null;
        const newest = c.articles.at(-1) ?? head;
        const tickers = [...new Set(c.articles.flatMap((a) => a.tickers))].slice(0, 3);
        return (
          <article
            role="listitem"
            key={c.id}
            className="flex flex-col gap-1 border-b border-line px-3 py-2"
          >
            <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink3">
              {c.opinionOnly && (
                <span className="rounded bg-warn-soft px-1.5 py-px font-semibold text-warn">
                  {h.opinion}
                </span>
              )}
              <span>{head.publisher}</span>
              <span aria-hidden="true">·</span>
              <span>{h.tier(c.bestTier)}</span>
              <span aria-hidden="true">·</span>
              <span>{ago(newest.publishedAt, now)}</span>
            </span>
            <a
              href={head.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[13px] leading-snug font-semibold text-ink no-underline hover:underline"
            >
              {head.title}
            </a>
            <span className="flex flex-wrap items-center gap-1.5">
              {tickers.map((t) => (
                <TickerChip key={t} ticker={t} />
              ))}
              {c.outlets.length > 1 && (
                <span className="text-[11px] text-up">{h.similar(c.outlets.length - 1)}</span>
              )}
            </span>
          </article>
        );
      })}
    </div>
  );
}

const KIND_CLASS: Record<FeedKind, string> = {
  filing: 'bg-up-soft text-up',
  halt: 'bg-crit-soft text-crit',
  alert: 'bg-warn-soft text-warn',
  news: 'bg-sub text-ink2',
  mover: 'bg-sub text-ink2',
};
const FILTERS = ['all', 'filing', 'halt', 'alert', 'news', 'mover'] as const;
type Filter = (typeof FILTERS)[number];

/**
 * The market feed: filings, halts, alerts, news and moves, newest first, with filter chips and Pause. While paused,
 * new events wait in a queue and a note counts them; Resume shows them. `docked` draws horizontal cards.
 */
export function MarketFeed({
  events,
  now,
  docked,
  paused,
  onPause,
  shown,
}: {
  events: readonly FeedEvent[];
  now: Date;
  docked: boolean;
  paused: boolean;
  onPause: () => void;
  /** Ids visible when Pause was pressed; null when not paused. */
  shown: ReadonlySet<string> | null;
}) {
  const h = useHomeWatch();
  const [filter, setFilter] = useState<Filter>('all');
  const visible = events.filter((e) => !paused || !shown || shown.has(e.id));
  const queued = paused && shown ? events.filter((e) => !shown.has(e.id)).length : 0;
  const list = visible.filter((e) => filter === 'all' || e.kind === filter);
  const time = (iso: string) => {
    const t = feedTime(iso, now);
    return t.includes(':') ? t : t;
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-1 px-3 py-1.5">
        <div className="flex min-w-0 flex-[1_1_200px] flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`min-h-6 flex-none rounded-full border px-2.5 text-[11px] font-semibold whitespace-nowrap pointer-coarse:min-h-11 ${
                filter === f ? 'border-accent bg-accent text-accent-ink' : 'border-line text-ink2'
              }`}
            >
              {h.filters[f]}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={paused}
          onClick={onPause}
          className="inline-flex min-h-6 items-center gap-1.5 rounded-md border border-line-strong px-2 text-[11px] font-semibold whitespace-nowrap text-ink pointer-coarse:min-h-11"
        >
          {paused ? <Play aria-hidden="true" size={12} /> : <Pause aria-hidden="true" size={12} />}
          {paused ? h.resume : h.pause}
        </button>
      </div>
      <span className="px-3 text-[11px] text-ink3">{h.feedNote}</span>
      {queued > 0 && (
        <button
          type="button"
          onClick={onPause}
          className="mx-3 mt-2 rounded-md border border-warn bg-warn-soft px-2.5 py-1 text-start text-xs font-semibold text-warn"
        >
          {h.queued(queued)}
        </button>
      )}
      {list.length === 0 ? (
        <PanelEmpty>{h.emptyFeed}</PanelEmpty>
      ) : (
        <div
          role="log"
          aria-live="polite"
          aria-label={h.feed}
          className={docked ? 'flex gap-2 overflow-x-auto px-3 pt-2 pb-3' : 'flex flex-col'}
        >
          {list.map((e) => (
            <div
              key={e.id}
              className={
                docked
                  ? 'flex w-[236px] flex-none flex-col gap-1 rounded-md border border-line px-2.5 py-2'
                  : 'flex flex-col gap-1 border-b border-line px-3 py-2'
              }
            >
              <span className="flex items-center gap-1.5">
                <span className="text-[11px] text-ink3" dir="ltr">
                  {time(e.at)}
                </span>
                <span
                  className={`rounded px-1.5 py-px text-[11px] font-semibold whitespace-nowrap ${KIND_CLASS[e.kind]}`}
                >
                  {h.kinds[e.kind]}
                </span>
                {e.ticker && <TickerChip ticker={e.ticker} />}
              </span>
              <span className="text-xs leading-snug text-ink2">{e.text}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** "12:41 ET" for an ISO time. */
export const etClock = (iso: string) => `${formatClock(new Date(iso), US_EASTERN)} ET`;
