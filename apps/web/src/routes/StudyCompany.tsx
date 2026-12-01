import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from '@tanstack/react-router';
import { Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  buildEventMarkers,
  companySnapshot,
  earningsMove,
  estimateNextEarnings,
  etDate,
  mergeFilingEvents,
  normalizeTicker,
  summarizeBars,
  toFixedHalfUp,
  type BarSummary,
  type EarningsEstimate,
  type EarningsMove,
} from '@marsad/core';
import { useQuotePoll } from '../lib/refresh';
import { loadQuoteView, quoteStatus } from '../lib/quotes';
import { loadPreferences } from '../lib/settings';
import { shariahAsOf } from '../lib/shariah';
import { weekdayDayMonth } from '../lib/dates';
import { CompanySearch } from '../components/study/CompanySearch';
import { filingEvents, formatUsd, loadStudy, type StudyData } from '../lib/study';
import { CompanyBrief, type BriefTarget } from '../components/study/CompanyBrief';
import {
  loadChartEvents,
  loadDividends,
  loadEarningsFilings,
  loadFacts,
  loadInsiders,
  loadShortData,
} from '../lib/studyPanels';
import { StudyChart } from '../components/study/StudyChart';
import { SkeletonCards, TabList, TabPanel } from '../components/Card';
import { AutoGrid, Num, Pill, signedPct, type Tone } from '../components/ui/kit';
import { panelTitle, tileClass } from '../components/study/Panel';
import { useView } from '../lib/view';
import { RECENT_MAX, readRecent, rememberViewed } from '../lib/recent';
import { SizeTradeLink } from '../components/journal/SizeTradeLink';
import { PriceBlock, SessionStats, WatchRail, useDelayed } from '../components/study/Rails';
import { Tr } from '../lib/display';
import { useViewportWidth } from '../components/shell/prefs';

/** At this width and wider the page shows its watchlist and quote rails (ADR 0062). */
const RAILS_MIN = 1100;
import { t } from '../strings';

const money = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ui = t.study.ui;

/**
 * Each Study view is its own chunk, loaded the first time its tab opens (ADR 0048: lazy chunks per Study view and
 * a bundle budget); the chart, header and tabs stay in this page's chunk.
 */
const StudyOverview = lazy(async () => ({
  default: (await import('../components/study/views/Overview')).StudyOverview,
}));
const StudyAnalysts = lazy(async () => ({
  default: (await import('../components/study/views/Analysts')).StudyAnalysts,
}));
const StudyNews = lazy(async () => ({
  default: (await import('../components/study/views/News')).StudyNews,
}));
const StudyFilings = lazy(async () => ({
  default: (await import('../components/study/views/Filings')).StudyFilings,
}));
const StudyFinancials = lazy(async () => ({
  default: (await import('../components/study/views/Financials')).StudyFinancials,
}));
const StudyEarnings = lazy(async () => ({
  default: (await import('../components/study/views/Earnings')).StudyEarnings,
}));
const StudyTechnicals = lazy(async () => ({
  default: (await import('../components/study/views/Technicals')).StudyTechnicals,
}));
const StudyOwnership = lazy(async () => ({
  default: (await import('../components/study/views/Ownership')).StudyOwnership,
}));
const StudyDividends = lazy(async () => ({
  default: (await import('../components/study/views/Dividends')).StudyDividends,
}));
const StudyShariah = lazy(async () => ({
  default: (await import('../components/study/views/Shariah')).StudyShariah,
}));

const SHARIAH_TONE: Record<string, Tone> = {
  'passes-ratios': 'up',
  'fails-ratios': 'down',
  unknown: 'neutral',
  off: 'neutral',
};

/** The header's Shariah aid status: the verdict when the aid is on, "off" when it is not. A screening aid, not a ruling. */
function ShariahPill({ cik, bars }: { cik: string | undefined; bars: StudyData['bars'] }) {
  const prefs = useQuery({ queryKey: ['preferences'], queryFn: loadPreferences });
  const sh = prefs.data?.shariah;
  const facts = useQuery({
    queryKey: ['facts', cik],
    queryFn: () => loadFacts(cik as string),
    enabled: !!sh?.enabled && cik !== undefined,
  });
  if (!prefs.data) return null;
  const key = !sh?.enabled
    ? 'off'
    : !cik
      ? 'unknown'
      : facts.data
        ? (shariahAsOf(facts.data, bars, sh, etDate(new Date()))?.verdict ?? 'unknown')
        : null;
  if (key === null) return null;
  return (
    <Pill tone={SHARIAH_TONE[key] ?? 'neutral'}>
      <span className="sr-only">{ui.shariahPrefix} </span>
      {ui.shariahPill[key]}
    </Pill>
  );
}

/** With Tauric chosen as the quote source (ADR 0041), its latest price for this ticker, or why there is none. */
function LatestTauric({ ticker }: { ticker: string }) {
  const quotePoll = useQuotePoll();
  const qv = useQuery({
    queryKey: ['quote-view'],
    queryFn: loadQuoteView,
    // Quotes move only in the session; the rest of the page is end of day (ADR 0042).
    staleTime: 0,
    refetchInterval: quotePoll,
  });
  const tq = qv.data?.source === 'tauric' ? qv.data.quotes[ticker] : undefined;
  const latest = tq && qv.data ? quoteStatus(tq, qv.data, new Date()) : null;
  const notCovered = qv.data?.source === 'tauric' && !tq && qv.data.notCovered.includes(ticker);
  if (tq && latest)
    return (
      <span
        data-testid="latest-quote"
        className={`text-xs tabular-nums ${latest.state === 'stale' ? 'text-warn' : 'text-ink3'}`}
      >
        {ui.latestLine(money(tq.price), latest.label)}
      </span>
    );
  if (notCovered)
    return (
      <span data-testid="latest-quote" className="text-xs text-ink3">
        {ui.latestNotCovered(ticker)}
      </span>
    );
  return null;
}

/**
 * The company header (ADR 0062, after Webull's iPad layout): a round badge with the ticker's letters, the ticker,
 * the company name and the Shariah aid status, with a search button at the end that opens the company search.
 */
function CompanyHeader({ ticker, data }: { ticker: string; data: StudyData | undefined }) {
  // The search opens from an icon, as Webull's header does; the shell's search stays in the top bar.
  const [searching, setSearching] = useState(false);
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span
        aria-hidden="true"
        className="flex size-10 flex-none items-center justify-center rounded-full bg-ink text-[13px] font-bold text-canvas"
      >
        {ticker.slice(0, 2)}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <h1 className="text-[22px] leading-tight font-semibold text-ink">{ticker}</h1>
        {data?.company?.name && (
          <span className="min-w-0 truncate text-[15px] text-ink3">{data.company.name}</span>
        )}
        {data && <ShariahPill cik={data.company?.cik} bars={data.bars} />}
      </div>
      <button
        type="button"
        aria-expanded={searching}
        aria-controls="company-search-box"
        aria-label={ui.searchLabel}
        onClick={() => setSearching((v) => !v)}
        className={`flex size-11 flex-none items-center justify-center rounded-full hover:bg-elev ${
          searching ? 'bg-elev text-accent' : 'text-ink2'
        }`}
      >
        <Search aria-hidden="true" size={22} strokeWidth={1.75} />
      </button>
      {searching && (
        <div id="company-search-box" className="w-full">
          <CompanySearch id="company-search" label={ui.searchLabel} className="w-full" />
        </div>
      )}
    </header>
  );
}

/**
 * The quote rail (ADR 0062): the delayed price while current, else the last close, then the last completed
 * session's figures, the Tauric line when chosen and the position sizer link.
 */
function QuoteRail({ ticker, data, s }: { ticker: string; data: StudyData; s: BarSummary | null }) {
  const delayed = useDelayed(ticker, s?.asOf ?? null);
  const stale = !!s && !!data.lastCompletedDay && s.asOf < data.lastCompletedDay;
  return (
    <aside aria-label={ui.rail.quoteTitle} className="flex flex-col gap-5 p-4">
      {s && (
        <>
          <div className="flex flex-col gap-1.5">
            <PriceBlock summary={s} delayed={delayed} />
            {stale && !delayed && (
              <span className="text-xs font-semibold text-warn">{ui.staleBadge}</span>
            )}
            <LatestTauric ticker={ticker} />
          </div>
          <SessionStats bars={data.bars} summary={s} />
        </>
      )}
      <SizeTradeLink ticker={ticker} className="self-start" />
    </aside>
  );
}

/** On narrow screens the quote sits under the header instead of in a rail. */
function QuoteStrip({ ticker, s }: { ticker: string; s: BarSummary | null }) {
  const delayed = useDelayed(ticker, s?.asOf ?? null);
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        {s && <PriceBlock summary={s} delayed={delayed} size="md" />}
        <LatestTauric ticker={ticker} />
      </div>
      <SizeTradeLink ticker={ticker} />
    </div>
  );
}

const SECTIONS = [
  'chart',
  'overview',
  'analysts',
  'financials',
  'earnings',
  'technicals',
  'dividends',
  'ownership',
  'news',
  'filings',
  'shariah',
] as const;
type SectionKey = (typeof SECTIONS)[number];

/** The top tabs and the views each holds, in order (ADR 0062). */
const PRIMARY = {
  chart: ['chart'],
  news: ['news', 'filings'],
  analysis: ['analysts', 'earnings', 'technicals'],
  company: ['overview', 'financials', 'dividends', 'ownership', 'shariah'],
} as const satisfies Record<string, readonly SectionKey[]>;
type PrimaryKey = keyof typeof PRIMARY;
const PRIMARY_KEYS = Object.keys(PRIMARY) as PrimaryKey[];
const primaryOf = (k: SectionKey): PrimaryKey =>
  PRIMARY_KEYS.find((p) => (PRIMARY[p] as readonly SectionKey[]).includes(k)) ?? 'chart';

/** The top tabs: text with a bold selected tab and a caret under it, as in Webull's company page. */
function PrimaryTabs({
  value,
  onChange,
}: {
  value: PrimaryKey;
  onChange: (k: PrimaryKey) => void;
}) {
  const move = (dir: number) => {
    const i = PRIMARY_KEYS.indexOf(value);
    const next = PRIMARY_KEYS[(i + dir + PRIMARY_KEYS.length) % PRIMARY_KEYS.length];
    if (!next) return;
    onChange(next);
    document.getElementById(`study-top-tab-${next}`)?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={ui.primaryLabel}
      className="flex gap-6 overflow-x-auto border-b border-divider [scrollbar-width:none]"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') move(1);
        if (e.key === 'ArrowLeft') move(-1);
      }}
    >
      {PRIMARY_KEYS.map((k) => {
        const on = k === value;
        return (
          <button
            key={k}
            id={`study-top-tab-${k}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls="study-top-panel"
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(k)}
            className={`relative min-h-11 flex-none text-[17px] whitespace-nowrap ${
              on ? 'font-bold text-ink' : 'font-normal text-ink2 hover:text-ink'
            }`}
          >
            <Tr text={ui.primaryNames[k] ?? k} />
            <span
              aria-hidden="true"
              className={`absolute bottom-0 left-1/2 size-0 -translate-x-1/2 border-x-[6px] border-b-[6px] border-x-transparent ${
                on ? 'border-b-accent' : 'border-b-transparent'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

/**
 * The company switcher on narrow screens, where the watchlist rail is hidden: the companies viewed on this device
 * as a row of chips that scrolls sideways, the open one first and marked current (ADR 0059, restyled in ADR 0062).
 */
function Switcher({ ticker }: { ticker: string }) {
  const [recent] = useState(readRecent);
  const chips = [ticker, ...recent.filter((x) => x !== ticker)].slice(0, RECENT_MAX);
  if (chips.length < 2) return null;
  return (
    <nav
      aria-label={ui.switcherLabel}
      className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]"
    >
      <ul className="flex gap-2">
        {chips.map((x) => (
          <li key={x}>
            <Link
              to="/study/$ticker"
              params={{ ticker: x }}
              aria-current={x === ticker ? 'page' : undefined}
              className={`inline-flex min-h-9 items-center rounded-full px-3.5 text-[13px] font-semibold no-underline pointer-coarse:min-h-11 ${
                x === ticker ? 'bg-accent-soft text-accent' : 'bg-elev text-ink2 hover:text-ink'
              }`}
            >
              {x}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function SnapTile({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode | undefined;
  tone?: string | undefined;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-elev p-2.5">
      <span className="text-xs text-ink3">{label}</span>
      <span
        className={`min-w-0 text-lg font-semibold [overflow-wrap:anywhere] ${tone ?? 'text-ink'}`}
      >
        {value}
      </span>
      {sub && <span className="text-xs text-ink2">{sub}</span>}
    </div>
  );
}

/** Snapshot (v2): market value, revenue over four quarters, net margin and the next earnings estimate. */
function Snapshot({
  ticker,
  cik,
  s,
  earnings,
}: {
  ticker: string;
  cik: string | undefined;
  s: BarSummary;
  earnings: EarningsEstimate | null | undefined;
}) {
  const x = ui.snapshot;
  // Shares its cache with the Short data panel, so the tile and the table read the same stored rows.
  const short = useQuery({ queryKey: ['short', ticker], queryFn: () => loadShortData(ticker) });
  const si = short.data?.interest[0];
  const facts = useQuery({
    queryKey: ['facts', cik],
    queryFn: () => loadFacts(cik as string),
    enabled: cik !== undefined,
  });
  const today = etDate(new Date());
  const snap = useMemo(
    () => (facts.data ? companySnapshot(facts.data, today, s.lastClose) : null),
    [facts.data, today, s.lastClose],
  );
  const pending = cik !== undefined && facts.isPending;
  const missing = cik === undefined ? x.noFiler : x.notReported;
  const fact = (v: string | null) =>
    pending ? <span className="text-sm text-ink3">{t.loading}</span> : (v ?? missing);
  const yoy = snap?.revenueTtmYoYPct ?? null;
  return (
    <section aria-label={x.title} className="flex flex-col gap-2">
      {facts.isError && (
        <p role="alert" className="text-sm text-crit">
          {t.study.panelError(x.title, facts.error.message)}
        </p>
      )}
      <AutoGrid min={128} gap="gap-2.5">
        <SnapTile
          label={x.marketValue}
          value={fact(snap?.marketValue == null ? null : formatUsd(snap.marketValue))}
          sub={
            snap?.sharesOutstanding && snap.marketValue !== null ? (
              <Num>
                {x.mvSub(
                  `${toFixedHalfUp(snap.sharesOutstanding.value / 1e9, 2)}B`,
                  money(s.lastClose),
                )}
              </Num>
            ) : undefined
          }
        />
        <SnapTile
          label={x.revenue}
          value={fact(snap?.revenueTtm?.value == null ? null : formatUsd(snap.revenueTtm.value))}
          tone={yoy === null ? undefined : yoy >= 0 ? 'text-up' : 'text-down'}
          sub={
            yoy !== null ? (
              <Num>{x.revenueYoY(signedPct(yoy, 0))}</Num>
            ) : snap?.revenueTtmEnd ? (
              <Num>{x.revenueTo(snap.revenueTtmEnd)}</Num>
            ) : undefined
          }
        />
        <SnapTile
          label={x.netMargin}
          value={fact(
            snap?.netMarginTtmPct == null ? null : `${toFixedHalfUp(snap.netMarginTtmPct, 1)}%`,
          )}
          sub={snap?.netMarginTtmPct == null ? undefined : x.netMarginSub}
        />
        <SnapTile
          label={x.nextEarnings}
          value={
            earnings === undefined ? (
              <span className="text-sm text-ink3">{t.loading}</span>
            ) : earnings === null ? (
              <span className="text-sm font-normal text-ink3">{ui.noEarnings}</span>
            ) : (
              <Num>{`~ ${weekdayDayMonth(earnings.date)}`}</Num>
            )
          }
          sub={
            earnings ? (
              <>
                {x.nextSub}
                {earnings.overdue && <span className="block text-warn">{ui.earningsOverdue}</span>}
              </>
            ) : undefined
          }
        />
        <SnapTile
          label={x.shortInterest}
          value={
            short.isPending ? (
              <span className="text-sm text-ink3">{t.loading}</span>
            ) : !si ? (
              <span className="text-sm font-normal text-ink3">
                {short.isError
                  ? t.study.panelError(x.shortInterest, short.error.message)
                  : ui.noShort}
              </span>
            ) : (
              <Num>{ui.shortShares(toFixedHalfUp(si.shortInterest / 1e6, 1))}</Num>
            )
          }
          sub={
            si ? (
              <Num>
                {ui.shortSub(
                  si.daysToCover === null ? null : toFixedHalfUp(si.daysToCover, 1),
                  si.date,
                )}
              </Num>
            ) : undefined
          }
        />
      </AutoGrid>
      {snap && (
        <p className="text-xs text-ink3">{x.provenance(snap.asOf, s.asOf, snap.formulaVersion)}</p>
      )}
    </section>
  );
}

export function StudyCompany() {
  const { ticker: raw } = useParams({ from: '/study/$ticker' });
  const ticker = normalizeTicker(raw);
  const width = useViewportWidth();
  // A new key, so every device opens on the Chart tab once after the layout change (ADR 0062).
  const [section, setSection] = useView<SectionKey>('marsad.study.section.v2', SECTIONS, 'chart');
  const primary = primaryOf(section);
  // Recently viewed on Study's index (ADR 0048), kept on this device only.
  useEffect(() => {
    if (ticker !== null) rememberViewed(ticker);
  }, [ticker]);
  // A brief block's link: choose that view and bring the area into view.
  const openSection = (k: BriefTarget) => {
    setSection(k);
    requestAnimationFrame(() =>
      document.getElementById('study-area')?.scrollIntoView({ block: 'start' }),
    );
  };
  const q = useQuery({
    queryKey: ['study', ticker],
    queryFn: () => loadStudy(ticker as string),
    enabled: ticker !== null,
  });
  const summary = useMemo(() => (q.data ? summarizeBars(q.data.bars) : null), [q.data]);
  // Dividends load on their own: if they fail the chart still shows, just without their markers.
  const dividends = useQuery({
    queryKey: ['dividends', ticker],
    queryFn: () => loadDividends(ticker as string),
    enabled: ticker !== null,
  });
  // The page's filings list keeps the newest 200 rows; results 8-Ks are asked for on their own so older earnings
  // still get their marker. Shares its cache entry with the Earnings panel.
  const cik = q.data?.company?.cik;
  const results = useQuery({
    queryKey: ['earnings-filings', cik],
    queryFn: () => loadEarningsFilings(cik as string),
    enabled: cik !== undefined,
  });
  // Halts, Marsad's alerts and insider purchases mark the chart too; each loads on its own, and the insiders query
  // shares its cache with the Insiders panel.
  const events = useQuery({
    queryKey: ['chart-events', ticker],
    queryFn: () => loadChartEvents(ticker as string),
    enabled: ticker !== null,
  });
  const insiders = useQuery({
    queryKey: ['insiders', cik],
    queryFn: () => loadInsiders(cik as string),
    enabled: cik !== undefined,
  });
  // Estimated from the stored results 8-Ks (item 2.02), like the Watch calendar; undefined while loading.
  const earningsEstimate = useMemo(
    () =>
      results.data
        ? estimateNextEarnings(
            results.data.map((f) => f.filingDate),
            etDate(new Date()),
          )
        : cik === undefined && q.data
          ? null
          : undefined,
    [results.data, cik, q.data],
  );
  const markers = useMemo(
    () =>
      q.data
        ? buildEventMarkers(
            mergeFilingEvents(filingEvents(q.data.filings), filingEvents(results.data ?? [])),
            q.data.splits,
            q.data.bars.map((b) => b.date),
            dividends.data ?? [],
            {
              // Open-market purchases only (code P), original filings, placed when they became public.
              insiderBuys: (insiders.data?.rows ?? []).flatMap((r) =>
                r.code === 'P' &&
                !r.isAmendment &&
                r.table === 'non-derivative' &&
                r.acquiredDisposed === 'A' &&
                r.filedAt
                  ? [
                      {
                        filedAt: r.filedAt,
                        owner: r.ownerName,
                        valueUsd: r.valueUsd,
                        plan10b5: r.plan10b5,
                      },
                    ]
                  : [],
              ),
              halts: events.data?.halts ?? [],
              alerts: events.data?.alerts ?? [],
            },
          )
        : [],
    [q.data, dividends.data, results.data, insiders.data, events.data],
  );
  // The move after each results release, keyed by the session that could first trade on it (the E marker's bar).
  const moves = useMemo(() => {
    const out = new Map<string, EarningsMove>();
    if (!q.data) return out;
    for (const f of results.data ?? []) {
      const r = earningsMove(f, q.data.bars, q.data.splits);
      if ('move' in r) out.set(r.move.reactionDate, r.move);
    }
    return out;
  }, [q.data, results.data]);

  if (ticker === null)
    return (
      <p role="alert" className="text-crit">
        {t.study.badTicker(raw)}
      </p>
    );

  const render = (k: SectionKey): React.ReactNode => {
    if (!q.data) return null;
    const cikOf = q.data.company?.cik;
    switch (k) {
      case 'chart':
        return summary ? (
          <StudyChart data={q.data} summary={summary} markers={markers} moves={moves} />
        ) : null;
      case 'overview':
        return (
          <StudyOverview
            data={q.data}
            brief={
              <CompanyBrief
                data={q.data}
                earnings={earningsEstimate}
                results={results}
                insiders={insiders}
                events={events}
                dividends={dividends}
                onOpen={openSection}
              />
            }
          />
        );
      case 'analysts':
        return <StudyAnalysts data={q.data} />;
      case 'news':
        return <StudyNews data={q.data} />;
      case 'filings':
        return <StudyFilings data={q.data} />;
      case 'financials':
        return (
          <StudyFinancials
            data={q.data}
            lead={
              summary && (
                <Snapshot ticker={ticker} cik={cikOf} s={summary} earnings={earningsEstimate} />
              )
            }
          />
        );
      case 'earnings':
        return (
          <StudyEarnings
            data={q.data}
            estimate={earningsEstimate}
            lead={
              <section aria-labelledby="next-results" className={tileClass}>
                <h2 id="next-results" className={panelTitle}>
                  {ui.nextResults}
                </h2>
                {earningsEstimate === undefined ? (
                  <p className="text-sm text-ink3">{t.loading}</p>
                ) : earningsEstimate === null ? (
                  <p className="text-sm text-ink3">{ui.noEarnings}</p>
                ) : (
                  <>
                    <span className="text-[22px] font-semibold text-ink">
                      <Num>{`~ ${weekdayDayMonth(earningsEstimate.date)} ${earningsEstimate.date.slice(0, 4)}`}</Num>
                    </span>
                    <p className="text-xs text-ink3">{ui.nextResultsSub}</p>
                    <p className="text-sm text-ink2">
                      <Num>{ui.earningsRange(earningsEstimate.from, earningsEstimate.to)}</Num>
                    </p>
                    {earningsEstimate.overdue && (
                      <p className="text-xs text-warn">{ui.earningsOverdue}</p>
                    )}
                  </>
                )}
                <p className="text-[13px] text-ink2">{ui.impliedMissing}</p>
              </section>
            }
          />
        );
      case 'technicals':
        return <StudyTechnicals data={q.data} />;
      case 'ownership':
        return <StudyOwnership data={q.data} />;
      case 'dividends':
        return <StudyDividends data={q.data} rows={dividends.data ?? []} />;
      case 'shariah':
        return <StudyShariah data={q.data} />;
    }
  };

  const subs = PRIMARY[primary] as readonly SectionKey[];
  // One layout at a time, so nothing is rendered twice (the rails, or the quote strip and the chips).
  const rails = width >= RAILS_MIN;
  return (
    <div
      className={`grid min-h-full ${
        rails ? 'grid-cols-[minmax(200px,17%)_minmax(0,1fr)_minmax(260px,24%)]' : 'grid-cols-1'
      }`}
    >
      {rails && (
        <div className="border-e border-divider">
          <div className="sticky top-[var(--topbar)] max-h-[calc(100dvh-var(--topbar))] overflow-y-auto">
            <WatchRail ticker={ticker} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-4 p-4 tablet:px-6">
        {!rails && (
          <Link
            to="/study"
            className="-mb-2 inline-flex min-h-11 items-center self-start text-sm text-ink3 underline underline-offset-4"
          >
            {t.study.back}
          </Link>
        )}
        <CompanyHeader ticker={ticker} data={q.data} />
        {!rails && q.data && <QuoteStrip ticker={ticker} s={summary} />}
        {!rails && <Switcher ticker={ticker} />}
        {q.isPending && <SkeletonCards heights={['6rem', '22rem', '7rem']} />}
        {q.isError && (
          <p role="alert" className="text-crit">
            {q.error.message}
          </p>
        )}
        {q.data && !q.data.company && <p className="text-sm text-ink3">{t.study.noCompany}</p>}
        {q.data && q.data.bars.length === 0 && (
          <p className="text-sm text-ink3">{t.study.noBars}</p>
        )}

        {q.data && (
          <>
            <PrimaryTabs value={primary} onChange={(p) => setSection(PRIMARY[p][0])} />
            <div
              id="study-top-panel"
              role="tabpanel"
              aria-labelledby={`study-top-tab-${primary}`}
              className="flex flex-col gap-4"
            >
              {subs.length > 1 && (
                <TabList
                  label={ui.sections}
                  idPrefix="study"
                  variant="header"
                  options={subs.map((k) => ({ key: k, label: ui.sectionNames[k] ?? k }))}
                  value={section}
                  onChange={setSection}
                />
              )}
              <section
                id="study-area"
                aria-label={ui.details}
                className="scroll-mt-4 [&>div]:gap-8"
              >
                {subs.length > 1 ? (
                  <TabPanel idPrefix="study" value={section}>
                    <Suspense fallback={<SkeletonCards heights={['14rem']} />}>
                      {render(section)}
                    </Suspense>
                  </TabPanel>
                ) : (
                  <Suspense fallback={<SkeletonCards heights={['14rem']} />}>
                    {render(section)}
                  </Suspense>
                )}
              </section>
            </div>
          </>
        )}
      </div>

      {rails && (
        <div className="border-s border-divider">
          <div className="sticky top-[var(--topbar)]">
            {q.data && <QuoteRail ticker={ticker} data={q.data} s={summary} />}
          </div>
        </div>
      )}
    </div>
  );
}
