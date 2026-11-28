import type { UseQueryResult } from '@tanstack/react-query';
import type { DailyBar } from '@marsad/core';
import { Segmented, SkeletonCards, useRemembered } from '../Card';
import { Cockpit } from '../watch/Cockpit';
import { WatchlistCard } from '../watch/WatchlistCard';
import { NewsCard } from '../watch/NewsCard';
import { CalendarCard } from '../watch/CalendarCard';
import { DividendCalendar } from '../watch/DividendCalendar';
import { GapsCard, SectorsCard } from '../watch/Market';
import { UniverseMoversCard } from '../watch/Movers';
import { SeeAll } from '../markets/SeeAll';
import { Failure, v } from '../watch/shared';
import type { loadHoldings } from '../../lib/journal';
import type {
  loadBriefs,
  loadCalendar,
  loadCockpit,
  loadCompanies,
  loadWatch,
} from '../../lib/watch';
import type { useLiveNews } from '../../lib/liveNews';

const FEED_TABS = ['news', 'calendar', 'dividends'] as const;
const MARKET_TABS = ['sectors', 'movers', 'gaps'] as const;

type Q<F extends (...a: never[]) => Promise<unknown>> = UseQueryResult<Awaited<ReturnType<F>>>;

/**
 * Watch below the fold (home redesign, ADR 0055): the cards Watch had before, so nothing is lost. Its own lazy
 * chunk, so the first screen loads without it (bundle budget, ADR 0053). Every query comes from Watch, so this
 * adds no request.
 */
export function BelowFold({
  now,
  bq,
  wq,
  cal,
  cq,
  co,
  hq,
  names,
  held,
  heldList,
  companyTickers,
  bars,
  live,
}: {
  now: Date;
  bq: Q<typeof loadBriefs>;
  wq: Q<typeof loadWatch>;
  cal: Q<typeof loadCalendar>;
  cq: Q<typeof loadCockpit>;
  co: Q<typeof loadCompanies>;
  hq: Q<typeof loadHoldings>;
  names: Record<string, string>;
  held: Set<string>;
  heldList: string[];
  companyTickers: string[];
  bars: Record<string, DailyBar[]>;
  live: ReturnType<typeof useLiveNews>;
}) {
  const [feedTab, setFeedTab] = useRemembered('marsad.watch.feed', FEED_TABS, 'news');
  const [market, setMarket] = useRemembered('marsad.watch.market', MARKET_TABS, 'sectors');
  const sw = v.switch;
  return (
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
  );
}
