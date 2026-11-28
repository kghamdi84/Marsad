import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { etDate, lastRegularClose, rankWatchImpact } from '@marsad/core';
import { Segmented, SkeletonCards, useRemembered } from '../components/Card';
import { Cockpit } from '../components/watch/Cockpit';
import { WatchlistCard } from '../components/watch/WatchlistCard';
import { NewsCard } from '../components/watch/NewsCard';
import { CalendarCard } from '../components/watch/CalendarCard';
import { DividendCalendar } from '../components/watch/DividendCalendar';
import { GapsCard, SectorsCard } from '../components/watch/Market';
import { UniverseMoversCard } from '../components/watch/Movers';
import { SeeAll } from '../components/markets/SeeAll';
import { Failure, useNow, v } from '../components/watch/shared';
import { Panel, PanelError, PanelSkeleton } from '../components/home/Panel';
import { CompanyOverview } from '../components/home/CompanyOverview';
import { ImpactList, MarketFeed, NewsList } from '../components/home/lists';
import { useWatchLayout, type PanelId } from '../components/home/layout';
import { useHomeWatch, useViewportWidth, PHONE_MAX } from '../components/shell/prefs';
import { loadHoldings } from '../lib/journal';
import { loadBriefs, loadCalendar, loadCockpit, loadCompanies, loadWatch } from '../lib/watch';
import { loadPulse } from '../lib/pulse';
import { buildFeed, impactCandidates, loadHomeEvents, moveOf } from '../lib/home';
import { useLiveNews } from '../lib/liveNews';
import { t } from '../strings';

/** Filings shown as news and in the feed: the last 10 days. */
const FILING_DAYS = 10;
const FEED_TABS = ['news', 'calendar', 'dividends'] as const;
const MARKET_TABS = ['sectors', 'movers', 'gaps'] as const;
const SEL_KEY = 'marsad-home.sel';

/** The width of an element, followed with a ResizeObserver. */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function readSel(): string | null {
  try {
    return window.localStorage.getItem(SEL_KEY);
  } catch {
    return null;
  }
}

/**
 * Watch, the home screen of the redesign (Claude Design handoff, 2026-11-28). Above the fold: the company overview,
 * highest impact (impact-1) and latest news side by side from 900 px of content width, and the market feed as a
 * right column from 1150 px (docked under the strip below that). Panels reorder, collapse and resize, and the
 * layout is remembered on this device. Below the fold: the existing Watch cards. Every figure is stored data with
 * its date; nothing is sample data.
 */
export function Watch() {
  const h = useHomeWatch();
  const now = useNow();
  const today = etDate(now);
  const viewport = useViewportWidth();
  const phone = viewport < PHONE_MAX;
  const [box, cw] = useWidth<HTMLDivElement>();
  const three = !phone && cw >= 900;
  const feedRight = !phone && cw >= 1150;
  const { layout, move, drop, toggle, setShare, toggleFeed } = useWatchLayout();

  const cal = useQuery({ queryKey: ['calendar'], queryFn: loadCalendar });
  const wq = useQuery({ queryKey: ['watch'], queryFn: loadWatch });
  const pulse = useQuery({ queryKey: ['pulse'], queryFn: loadPulse, refetchInterval: 60_000 });
  const live = useLiveNews();
  const bq = useQuery({ queryKey: ['briefs'], queryFn: loadBriefs });
  const hq = useQuery({ queryKey: ['holdings'], queryFn: loadHoldings });
  const cq = useQuery({ queryKey: ['cockpit', today], queryFn: () => loadCockpit(today) });
  const heldList = useMemo(
    () => [...new Set((hq.data?.holdings ?? []).map((x) => x.ticker))].sort(),
    [hq.data],
  );
  const held = useMemo(() => new Set(heldList), [heldList]);
  const companyTickers = useMemo(
    () => [...new Set([...(wq.data?.tickers ?? []), ...heldList])].sort(),
    [wq.data, heldList],
  );
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - FILING_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const co = useQuery({
    queryKey: ['companies', companyTickers, since],
    queryFn: () => loadCompanies(companyTickers, since),
    enabled: !!wq.data && !hq.isPending,
  });
  const feedSince = new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0, 13);
  const ev = useQuery({
    queryKey: ['home-events', companyTickers, feedSince],
    queryFn: () => loadHomeEvents(companyTickers, `${feedSince}:00:00Z`),
    enabled: !!wq.data && !hq.isPending,
    refetchInterval: 60_000,
  });

  const bars = useMemo(
    () => ({ ...(hq.data?.bars ?? {}), ...(wq.data?.bars ?? {}) }),
    [hq.data, wq.data],
  );
  const moves = useMemo(
    () =>
      companyTickers
        .map((tk) => moveOf(tk, bars[tk]))
        .filter((m): m is NonNullable<typeof m> => m !== null),
    [companyTickers, bars],
  );
  const calendar = pulse.data?.calendar ?? null;
  const lastClose = calendar ? lastRegularClose(now, calendar) : null;
  const sinceClose = (lastClose ?? new Date(now.getTime() - 86_400_000)).toISOString();
  const impact = useMemo(
    () =>
      rankWatchImpact(
        impactCandidates({
          filings: co.data?.filings ?? [],
          halts: ev.data?.halts ?? [],
          moves,
          summaries: wq.data?.summary ?? {},
          tickers: wq.data?.tickers ?? [],
          held,
          sinceIso: sinceClose,
        }),
        today,
      ),
    [co.data, ev.data, moves, wq.data, held, sinceClose, today],
  );
  const feed = useMemo(
    () =>
      buildFeed({
        filings: (co.data?.filings ?? []).filter(
          (f) =>
            Date.parse(f.acceptedAt ?? `${f.filingDate}T21:00:00Z`) >=
            now.getTime() - 2 * 86_400_000,
        ),
        halts: ev.data?.halts ?? [],
        alerts: ev.data?.alerts ?? [],
        news: (wq.data?.news ?? []).filter(
          (n) => Date.parse(n.publishedAt) >= now.getTime() - 2 * 86_400_000,
        ),
        moves,
      }),
    [co.data, ev.data, wq.data, moves, now],
  );
  const [shown, setShown] = useState<ReadonlySet<string> | null>(null);
  const paused = shown !== null;
  const togglePause = () => setShown(paused ? null : new Set(feed.map((e) => e.id)));

  const tickers = wq.data?.tickers ?? [];
  const [selWanted, setSelWanted] = useState<string | null>(readSel);
  const sel = selWanted && tickers.includes(selWanted) ? selWanted : (tickers[0] ?? null);
  const pick = (tk: string) => {
    setSelWanted(tk);
    try {
      window.localStorage.setItem(SEL_KEY, tk);
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
  };

  const [feedTab, setFeedTab] = useRemembered('marsad.watch.feed', FEED_TABS, 'news');
  const [market, setMarket] = useRemembered('marsad.watch.market', MARKET_TABS, 'sectors');
  const sw = v.switch;

  // Above the fold the panels fill the window when they sit side by side.
  const panelH = three
    ? feedRight
      ? 'calc(100dvh - var(--topbar) - var(--strip) - 24px)'
      : 'calc(100dvh - var(--topbar) - var(--strip) - 24px - 180px)'
    : undefined;
  const openOthers = layout.order.filter((x) => x !== 'co' && !layout.shut.includes(x)).length;
  const panelStyle = (id: PanelId): CSSProperties => {
    const shut = layout.shut.includes(id);
    return {
      order: layout.order.indexOf(id),
      flex: !three ? undefined : shut ? '0 0 44px' : id === 'co' ? `${layout.coFlex} 1 0` : '1 1 0',
      height: shut ? undefined : panelH,
      minHeight: !three && !shut && id !== 'co' ? undefined : undefined,
    };
  };
  const resizer =
    three && !layout.shut.includes('co') ? (
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={h.resize}
        aria-valuenow={Math.round(layout.coFlex * 100)}
        aria-valuemin={100}
        aria-valuemax={300}
        tabIndex={0}
        onKeyDown={(e) => {
          const rtl = document.documentElement.dir === 'rtl';
          if (e.key === 'ArrowRight') setShare(layout.coFlex + (rtl ? -0.25 : 0.25));
          if (e.key === 'ArrowLeft') setShare(layout.coFlex + (rtl ? 0.25 : -0.25));
        }}
        onPointerDown={(e) => {
          const startX = e.clientX;
          const start = layout.coFlex;
          const unit = cw / (layout.coFlex + Math.max(1, openOthers));
          const rtl = document.documentElement.dir === 'rtl';
          const onMove = (m: PointerEvent) =>
            setShare(start + ((m.clientX - startX) / unit) * (rtl ? -1 : 1));
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        }}
        className="absolute inset-y-2 -end-[9px] z-[3] flex w-2 cursor-col-resize justify-center"
      >
        <span className="h-full w-0.5 rounded-sm bg-line" />
      </div>
    ) : null;

  const stateOf = (q: {
    isPending: boolean;
    isError: boolean;
    error: Error | null;
    refetch: () => unknown;
  }) =>
    q.isPending ? (
      <PanelSkeleton />
    ) : q.isError ? (
      <PanelError message={q.error?.message ?? ''} onRetry={() => void q.refetch()} />
    ) : null;

  const feedSection = (docked: boolean) => (
    <section
      aria-labelledby="h-feed"
      className={`flex min-w-0 flex-col rounded-lg border border-line bg-surface text-[13px] leading-[1.4] text-ink ${
        docked
          ? ''
          : 'w-[var(--feed-col)] flex-none self-start sticky top-[calc(var(--topbar)+var(--strip)+12px)]'
      }`}
      style={docked ? undefined : { height: 'calc(100dvh - var(--topbar) - var(--strip) - 24px)' }}
    >
      <div className="flex min-h-9 items-center gap-2 border-b border-line ps-3 pe-1">
        <h2 id="h-feed" className="m-0 flex-1 text-[13px] font-semibold text-ink">
          {h.feed}
        </h2>
        <button
          type="button"
          onClick={toggleFeed}
          aria-expanded={!layout.feedShut}
          aria-label={layout.feedShut ? h.expand(h.feed) : h.collapse}
          className="inline-flex size-7 items-center justify-center rounded-md text-ink3 hover:bg-elev pointer-coarse:size-11"
        >
          <span aria-hidden="true">{layout.feedShut ? '+' : '−'}</span>
        </button>
      </div>
      {!layout.feedShut && (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {stateOf(wq) ?? (
            <MarketFeed
              events={feed}
              now={now}
              docked={docked}
              paused={paused}
              onPause={togglePause}
              shown={shown}
            />
          )}
        </div>
      )}
    </section>
  );

  const names = co.data?.names ?? {};
  return (
    <div ref={box} className="flex flex-col gap-3">
      <h1 className="sr-only">{t.home.menu.watch}</h1>
      {!feedRight && feedSection(true)}
      <div className="flex gap-3">
        <div className={`flex min-w-0 flex-1 gap-3 ${three ? 'flex-row' : 'flex-col'}`}>
          <Panel
            id="co"
            title={h.overview}
            open={!layout.shut.includes('co')}
            onToggle={() => toggle('co')}
            onMove={(d) => move('co', d)}
            onDrop={(x) => drop(x, 'co')}
            style={panelStyle('co')}
            railVertical={three}
            after={resizer}
            aside={
              tickers.length > 0 && sel ? (
                <select
                  value={sel}
                  onChange={(e) => pick(e.target.value)}
                  aria-label={h.selTicker}
                  className="h-7 rounded-md border border-line-strong bg-elev px-1.5 text-xs font-semibold text-ink pointer-coarse:h-11"
                >
                  {tickers.map((tk) => (
                    <option key={tk} value={tk}>
                      {tk}
                    </option>
                  ))}
                </select>
              ) : undefined
            }
          >
            {stateOf(wq) ?? (
              <CompanyOverview
                ticker={sel}
                name={sel ? names[sel] : undefined}
                bars={sel ? (bars[sel] ?? []) : []}
                summary={sel ? wq.data?.summary[sel] : undefined}
                now={now}
                calendar={calendar}
              />
            )}
          </Panel>
          <Panel
            id="imp"
            title={h.impact}
            aside={<span className="text-[11px] whitespace-nowrap text-ink3">{h.since}</span>}
            open={!layout.shut.includes('imp')}
            onToggle={() => toggle('imp')}
            onMove={(d) => move('imp', d)}
            onDrop={(x) => drop(x, 'imp')}
            style={panelStyle('imp')}
            railVertical={three}
          >
            {stateOf(wq) ?? <ImpactList items={impact} now={now} />}
          </Panel>
          <Panel
            id="news"
            title={h.news}
            aside={<span className="text-[11px] whitespace-nowrap text-ink3">{h.clustered}</span>}
            open={!layout.shut.includes('news')}
            onToggle={() => toggle('news')}
            onMove={(d) => move('news', d)}
            onDrop={(x) => drop(x, 'news')}
            style={panelStyle('news')}
            railVertical={three}
          >
            {stateOf(wq) ?? <NewsList news={wq.data?.news ?? []} now={now} />}
          </Panel>
        </div>
        {feedRight && feedSection(false)}
      </div>

      {/* Below the fold: the Watch cards from before the redesign, so nothing is lost. */}
      <div className="flex flex-col gap-5 pt-2">
        <Cockpit
          now={now}
          briefs={{ data: bq.data, error: bq.error }}
          watch={wq.data}
          cal={{ data: cal.data, error: cal.error }}
          cockpit={{ data: cq.data, error: cq.error }}
          filings={{ data: co.data?.filings, error: co.error }}
          holdings={{ data: hq.data, error: hq.error }}
        />
        {wq.isPending && <SkeletonCards />}
        {wq.isError && <Failure message={wq.error.message} />}
        {wq.data && <WatchlistCard data={wq.data} names={names} held={held} />}
        <div className="flex flex-col gap-2.5">
          <Segmented
            label={sw.feedLabel}
            options={FEED_TABS.map((key) => ({ key, label: sw.feed[key] }))}
            value={feedTab}
            onChange={setFeedTab}
          />
          {feedTab === 'news' ? (
            wq.data && (
              <NewsCard
                data={wq.data}
                filings={co.data?.filings ?? []}
                holdings={heldList}
                topics={cq.data?.topics ?? []}
                readAt={wq.dataUpdatedAt}
                live={live}
              />
            )
          ) : feedTab === 'dividends' ? (
            <>
              <DividendCalendar tickers={companyTickers} bars={bars} names={names} now={now} />
              <SeeAll view="calendar" />
            </>
          ) : (
            <>
              {cal.isPending && <SkeletonCards heights={['14rem']} />}
              {cal.isError && <Failure message={cal.error.message} />}
              {cal.data && <CalendarCard data={cal.data} now={now} />}
              <SeeAll view="calendar" />
            </>
          )}
        </div>
        {wq.data && (
          <div className="flex flex-col gap-2.5">
            <Segmented
              label={sw.marketLabel}
              options={MARKET_TABS.map((key) => ({ key, label: sw.market[key] }))}
              value={market}
              onChange={setMarket}
            />
            {market === 'sectors' && (
              <>
                <SectorsCard data={wq.data} />
                <SeeAll view="sectors" />
              </>
            )}
            {market === 'movers' && (
              <>
                <UniverseMoversCard movers={wq.data.movers} />
                <SeeAll view="movers" />
              </>
            )}
            {market === 'gaps' && <GapsCard data={wq.data} />}
          </div>
        )}
      </div>
    </div>
  );
}
