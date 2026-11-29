import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { seriesDifference } from '@marsad/core';
import { Card, SkeletonCards } from '../Card';
import { Tip } from '../shell/Tip';
import { AutoGrid } from '../ui/kit';
import { Breadth } from '../regime/Breadth';
import { MeasuresCard } from '../regime/Measures';
import { SectorsCard } from '../watch/Market';
import { UniverseMoversCard } from '../watch/Movers';
import { Failure } from '../watch/shared';
import { MarketsSummary } from './Summary';
import type { MarketsView } from './SeeAll';
import { loadPulse } from '../../lib/pulse';
import { loadRegime } from '../../lib/regime';
import { stripCells, withDelayed, type StripCell } from '../../lib/strip';
import { loadWatch } from '../../lib/watch';
import { t } from '../../strings';

const o = t.markets.overview;

function provenance(c: StripCell): string {
  if (c.source === 'fred')
    return `Source: FRED ${c.series ?? ''}|As of: ${c.asOf ?? 'not available'}|Published with a lag of one business day or more`;
  if (c.delayed)
    return `Source: Massive stocks snapshot (Stocks Starter)|As of: ${c.delayed.at.slice(0, 16).replace('T', ' ')} UTC|${c.delayed.label}`;
  return `Source: Massive daily bars|As of: close ${c.asOf ?? 'not available'}|End of day`;
}

/** One instrument: name, value, signed change and its as-of words; "Data unavailable" when nothing is stored. */
function IndexTile({ c }: { c: StripCell }) {
  const tone = c.dir === 'up' ? 'text-up' : c.dir === 'down' ? 'text-down' : 'text-ink3';
  const when = c.delayed
    ? c.delayed.label
    : c.asOf
      ? c.source === 'fred'
        ? o.fredAsOf(c.asOf)
        : o.endOfDay(c.asOf)
      : null;
  return (
    <Tip text={provenance(c)} className="min-w-0">
      <div
        tabIndex={0}
        className="flex w-full min-w-0 flex-col gap-0.5 rounded-md bg-elev px-2.5 py-2"
      >
        <span className="truncate text-[11px] text-ink3">
          <span className="font-semibold text-ink2">{c.label}</span>
          {o.names[c.label] ? ` · ${o.names[c.label]}` : ''}
        </span>
        {c.price === null ? (
          <span className="text-[13px] font-semibold text-crit">{o.unavailable}</span>
        ) : (
          <span dir="ltr" className="text-sm font-semibold text-ink tabular-nums">
            {c.price}
          </span>
        )}
        <span className="flex flex-wrap items-baseline gap-x-1.5 text-[11px] text-ink3">
          {c.change && (
            <span dir="ltr" className={`font-semibold ${tone}`}>
              {c.change}
            </span>
          )}
          {when && <span>{when}</span>}
        </span>
      </div>
    </Tip>
  );
}

/**
 * Markets overview (home redesign, ADR 0059): indexes and macro, today's summary, sectors against SPY, the
 * universe's movers, breadth, and rates and spreads, side by side. Every figure is the newest stored value (or the
 * delayed snapshot while current, ADR 0057) with its source; nothing is guessed.
 */
export function MarketsOverview({ go, now }: { go: (v: MarketsView) => void; now: Date }) {
  const wq = useQuery({ queryKey: ['watch'], queryFn: loadWatch });
  const rq = useQuery({ queryKey: ['regime'], queryFn: loadRegime });
  const pq = useQuery({ queryKey: ['pulse'], queryFn: loadPulse, refetchInterval: 60_000 });
  const calendar = pq.data?.calendar ?? null;
  const tiles = useMemo(
    () =>
      wq.data
        ? withDelayed(stripCells(wq.data), wq.data.quotes, now, calendar).filter(
            (c) => !c.watchStart && o.names[c.label],
          )
        : [],
    [wq.data, now, calendar],
  );
  const d = rq.data;
  const c = t.regime.credit;
  return (
    <div className="flex flex-col gap-3">
      <Card
        id="markets-indexes-h"
        title={o.indexes}
        aside={<span className="text-[11px] text-ink3">{o.indexesNote}</span>}
      >
        {wq.isPending && <SkeletonCards heights={['5rem']} />}
        {wq.isError && <Failure message={wq.error.message} />}
        {tiles.length > 0 && (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
            {tiles.map((x) => (
              <IndexTile key={x.key} c={x} />
            ))}
          </div>
        )}
      </Card>
      <AutoGrid min={380} className="items-start">
        <MarketsSummary go={go} now={now} />
        {wq.data && <SectorsCard data={wq.data} />}
        {wq.data && <UniverseMoversCard movers={wq.data.movers} />}
        {d && <Breadth data={d} />}
        {d && (
          <MeasuresCard
            id="markets-rates-h"
            title={c.title}
            rows={[
              { label: c.dgs10, obs: d.series['DGS10'] ?? [] },
              { label: c.curve3m, obs: d.series['T10Y3M'] ?? [] },
              { label: c.curve2y, obs: d.series['T10Y2Y'] ?? [] },
              { label: c.hy, obs: d.series['BAMLH0A0HYM2'] ?? [] },
              { label: c.ig, obs: d.series['BAMLC0A0CM'] ?? [] },
              {
                label: c.hyIg,
                obs: seriesDifference(d.series['BAMLH0A0HYM2'] ?? [], d.series['BAMLC0A0CM'] ?? []),
              },
            ]}
            notes={[c.source]}
          />
        )}
        {rq.isError && <Failure message={rq.error.message} />}
      </AutoGrid>
    </div>
  );
}
