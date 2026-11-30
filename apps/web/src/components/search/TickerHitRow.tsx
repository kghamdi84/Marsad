import type { MarketCalendar } from '@marsad/core';
import { Num, Pill, signedPct } from '../ui/kit';
import { localFresh, useHome } from '../shell/prefs';
import { useDisplay } from '../../lib/display';
import { hitPrice, type TickerHit } from '../../lib/tickerSearch';

/**
 * One search result (ADR 0060): the ticker, its name and type on the start side; the delayed price, the change
 * with sign and arrow, and the price's own label on the end side. No price reads "Price unavailable", never zero;
 * a stale price keeps its time; a move above 25% carries "Check". Never the word "Live".
 */
export function TickerHitRow({
  hit,
  now,
  calendar,
}: {
  hit: TickerHit;
  now: Date;
  calendar: MarketCalendar | null;
}) {
  const p = useHome().palette;
  const { lang } = useDisplay();
  const price = hitPrice(hit, now, calendar);
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5">
          <span className="font-mono text-[13px] font-semibold text-ink">{hit.ticker}</span>
          {hit.kind && (
            <span className="rounded border border-line px-1 text-[10px] text-ink3">
              {p.kind[hit.kind] ?? hit.kind}
            </span>
          )}
        </span>
        {hit.name && <span className="truncate text-[11px] text-ink3">{hit.name}</span>}
      </span>
      {price.kind === 'none' ? (
        <span className="text-[11px] text-ink3">{p.priceUnavailable}</span>
      ) : (
        <span className="flex flex-none flex-col items-end">
          <span className="flex items-center gap-1.5">
            <Num className="text-[13px] font-semibold text-ink">{price.price.toFixed(2)}</Num>
            {price.changePct !== null && (
              <Num
                className={`text-[11px] font-medium ${price.changePct >= 0 ? 'text-up' : 'text-down'}`}
              >
                {signedPct(price.changePct)}
              </Num>
            )}
            {price.check && (
              <span title={p.checkNote}>
                <Pill tone="warn">{p.check}</Pill>
                <span className="sr-only">{p.checkNote}</span>
              </span>
            )}
          </span>
          <span className={`text-[10px] ${price.stale ? 'text-warn' : 'text-ink3'}`}>
            {price.stale ? p.stale(price.timeEt ?? '') : localFresh(price.label ?? '', lang)}
          </span>
        </span>
      )}
    </span>
  );
}
