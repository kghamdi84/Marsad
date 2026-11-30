import { currentDelayed, type DelayedQuote } from '../../lib/delayed';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import {
  evaluateFreshness,
  sma,
  toFixedHalfUp,
  type DailyBar,
  type MarketCalendar,
} from '@marsad/core';
import { useChartPrefs } from '../../lib/chartPrefs';
import { loadCompanyResearch } from '../../lib/research';
import { loadRecentBars } from '../../lib/watch';
import { formatUsd } from '../../lib/study';
import { weekdayDayMonth } from '../../lib/dates';
import { signedPctText } from '../../lib/home';
import type { StoredSummary } from '../../lib/summary';
import { useQuickLook } from '../QuickLook';
import { useDisplay } from '../../lib/display';
import { Tip } from '../shell/Tip';
import { localFresh, useHomeWatch } from '../shell/prefs';
import { FRESH_CLASS } from '../shell/TickerStrip';
import { PanelEmpty } from './Panel';

const RANGES = ['1D', '5D', '1M', '6M', '1Y'] as const;
type Range = (typeof RANGES)[number];
/** Sessions shown per range, plus one earlier close as the baseline. */
const SESSIONS: Record<Exclude<Range, '1D'>, number> = { '5D': 5, '1M': 21, '6M': 126, '1Y': 252 };

function chartPath(values: readonly number[], w = 600, h = 200, pad = 12) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const y = (v: number) => pad + (1 - (v - lo) / span) * (h - 2 * pad);
  const pts = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * w, y(v)] as const);
  const line = pts
    .map(([x, yy], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${yy.toFixed(1)}`)
    .join(' ');
  return { line, area: `${line} L${w} ${h} L0 ${h} Z`, y, lo, hi };
}

/**
 * The company overview (home redesign): the selected ticker, its price with the freshness pill, a range chart with
 * a crosshair readout, four stats with provenance, the next results date, a one-line description, and links to
 * Study and quick look. Prices are Massive daily bars, with the delayed snapshot over the close while it is current (ADR 0057); a missing figure says "Data unavailable", never a guess.
 */
export function CompanyOverview({
  ticker,
  name,
  bars,
  summary,
  now,
  calendar,
  quote,
}: {
  ticker: string | null;
  name: string | undefined;
  bars: readonly DailyBar[];
  summary: StoredSummary | undefined;
  now: Date;
  calendar: MarketCalendar | null;
  /** The delayed snapshot for this ticker (ADR 0057), shown over the close while core calls it current. */
  quote?: DelayedQuote | undefined;
}) {
  const h = useHomeWatch();
  const { lang } = useDisplay();
  const openQuickLook = useQuickLook();
  const [range, setRange] = useState<Range>('1M');
  const [cross, setCross] = useState<number | null>(null);
  const research = useQuery({
    queryKey: ['research', ticker],
    queryFn: () => loadCompanyResearch(ticker as string),
    enabled: !!ticker,
  });
  const long = range === '6M' || range === '1Y';
  // A year of bars for the long ranges, the 50- and 200-session averages and the levels (ADR 0060).
  const year = useQuery({
    queryKey: ['bars-year', ticker],
    queryFn: () => loadRecentBars([ticker as string], 260),
    enabled: !!ticker,
  });
  const [prefs] = useChartPrefs();
  const full = useMemo(() => year.data?.[ticker ?? ''] ?? bars, [year.data, ticker, bars]);
  const averages = useMemo(() => {
    const closes = full.map((b) => b.close);
    const by = (vals: readonly (number | null)[]) =>
      new Map(full.map((b, i) => [b.date, vals[i] ?? null] as const));
    return { sma50: by(sma(closes, 50)), sma200: by(sma(closes, 200)) };
  }, [full]);
  const levelsQuery = useQuery({
    queryKey: ['nearest-levels', ticker, full.length, full.at(-1)?.date],
    queryFn: () => import('../../lib/nearestLevels').then((m) => m.nearestLevels(full)),
    enabled: prefs.levels && full.length > 0,
    staleTime: Infinity,
  });
  const nearest = levelsQuery.data ?? { support: null, resistance: null };
  const series = useMemo(() => {
    if (range === '1D') return [];
    const source = long ? (year.data?.[ticker ?? ''] ?? []) : bars;
    return source.slice(-(SESSIONS[range] + 1));
  }, [range, long, year.data, ticker, bars]);

  if (!ticker) return <PanelEmpty>{h.emptyCo}</PanelEmpty>;

  const last = bars.at(-1);
  const prev = bars.at(-2);
  const delayed = currentDelayed(quote, last?.date ?? null, now, calendar);
  const change = delayed
    ? delayed.changePct
    : last && prev && prev.close !== 0
      ? (last.close / prev.close - 1) * 100
      : null;
  const fresh =
    last && calendar
      ? evaluateFreshness({
          asOf: new Date(`${last.date}T21:00:00Z`),
          now,
          planTier: 'end-of-day',
          calendar,
        })
      : null;
  const freshLabel = delayed
    ? localFresh(delayed.label, lang)
    : fresh
      ? localFresh(
          fresh.label === 'End of day' && last ? `End of day, ${last.date}` : fresh.label,
          lang,
        )
      : h.unavailable;
  const freshTone = delayed
    ? 'neutral'
    : !fresh || fresh.state === 'unavailable'
      ? 'crit'
      : fresh.state === 'stale'
        ? 'warn'
        : 'neutral';
  const priceProv = delayed
    ? `Source: Massive stocks snapshot (Stocks Starter)|As of: ${delayed.asOf.slice(0, 16).replace('T', ' ')} UTC|${delayed.label}`
    : `Source: Massive daily bars|As of: close ${last?.date ?? 'not available'}|End of day`;
  const shown = delayed ? delayed.price : (last?.close ?? null);
  const profile = research.data?.profile.ok ? research.data.profile.value : null;
  const profileAsOf = research.data?.profile.ok
    ? (research.data.profile.asOf ?? 'not stated')
    : null;
  const tone = change === null ? 'text-ink3' : change >= 0 ? 'text-up' : 'text-down';

  const values = series.map((b) => b.close);
  const ok = values.length >= 2;
  const p = ok ? chartPath(values) : null;
  const up = ok && (values.at(-1) as number) >= (values[0] as number);
  // An average's line over the shown sessions, where it has a value (none before 50 or 200 sessions of history).
  const avgPath = (m: Map<string, number | null>) => {
    if (!p) return null;
    const pts = series.flatMap((b, i) => {
      const v = m.get(b.date);
      return v === null || v === undefined
        ? []
        : [`${(i / Math.max(1, series.length - 1)) * 600},${p.y(v).toFixed(1)}`];
    });
    return pts.length > 1 ? `M${pts.join(' L')}` : null;
  };
  // A level's zone when it falls inside the shown prices; out of range, only the line under the chart names it.
  const zoneRect = (l: { low: number; high: number } | null) => {
    if (!p || !l || l.high < p.lo || l.low > p.hi) return null;
    const top = p.y(Math.min(l.high, p.hi));
    const bottom = p.y(Math.max(l.low, p.lo));
    return { y: top - 1.5, height: Math.max(bottom - top, 0) + 3 };
  };
  const s1 = zoneRect(prefs.levels ? nearest.support : null);
  const r1 = zoneRect(prefs.levels ? nearest.resistance : null);
  const sma50Path = prefs.sma50 ? avgPath(averages.sma50) : null;
  const sma200Path = prefs.sma200 ? avgPath(averages.sma200) : null;
  const levelText = (l: { price: number; distancePct: number } | null) =>
    l
      ? `${toFixedHalfUp(l.price, 2)} (${signedPctText(l.distancePct, 1).replace(/[▲▼] /, '')})`
      : null;
  const crossAt = cross !== null && ok ? Math.round(cross * (values.length - 1)) : null;

  const pe = summary?.pe_ratio ?? profile?.pe_ratio ?? null;
  const stats: { k: string; v: string | null; prov: string; bar?: number | null }[] = [
    {
      k: h.stats.marketCap,
      v: profile?.market_cap ? formatUsd(profile.market_cap) : null,
      prov: `Source: Tauric company profile|As of: ${profileAsOf ?? 'not available'}|Display only`,
    },
    {
      k: h.stats.pe,
      v: pe !== null ? toFixedHalfUp(pe, 1) : null,
      prov: `Source: ${summary?.pe_ratio != null ? 'nightly summary' : 'Tauric company profile'}|As of: ${summary?.date ?? profileAsOf ?? 'not available'}`,
    },
    {
      k: h.stats.range52,
      v:
        summary?.low_52w != null && summary.high_52w != null
          ? h.rangeText(toFixedHalfUp(summary.low_52w, 2), toFixedHalfUp(summary.high_52w, 2))
          : null,
      bar: summary?.range_position_52w ?? null,
      prov: `Source: Massive daily bars (nightly summary)|As of: close ${summary?.close_date ?? 'not available'}`,
    },
    {
      k: h.stats.volume,
      v:
        summary?.volume_ratio_20 != null
          ? h.paceText(toFixedHalfUp(summary.volume_ratio_20, 1))
          : null,
      prov: `Source: Massive daily bars (nightly summary)|Against the 20-session average|As of: close ${summary?.close_date ?? 'not available'}`,
    },
  ];
  const earnings = summary?.next_earnings_date ? weekdayDayMonth(summary.next_earnings_date) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="text-[17px] font-semibold text-ink">{ticker}</span>
            {name && <span className="truncate text-[13px] text-ink2">{name}</span>}
          </span>
          <span className="flex flex-wrap items-baseline gap-2">
            <Tip text={priceProv}>
              <span
                tabIndex={0}
                dir="ltr"
                className={`leading-[1.15] font-semibold ${shown !== null ? 'text-[26px] text-ink' : 'text-lg text-crit'}`}
              >
                {shown !== null ? toFixedHalfUp(shown, 2) : h.unavailable}
              </span>
            </Tip>
            {change !== null && (
              <span dir="ltr" className={`text-sm font-semibold ${tone}`}>
                {signedPctText(change, 2)}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${FRESH_CLASS[freshTone]}`}
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
              {freshLabel}
            </span>
          </span>
        </div>
        <div
          role="tablist"
          aria-label={h.ranges}
          className="inline-flex flex-none rounded-md border border-line bg-elev p-0.5"
        >
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={range === r}
              onClick={() => {
                setRange(r);
                setCross(null);
              }}
              className={`min-h-7 min-w-[34px] rounded px-2 text-xs pointer-coarse:min-h-11 ${
                range === r ? 'bg-accent font-bold text-accent-ink' : 'font-semibold text-ink3'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {range === '1D' || !ok || !p ? (
        <div
          className={`flex min-h-[120px] flex-1 flex-col items-center justify-center gap-1.5 rounded-md border border-dashed p-3 text-center ${
            range === '1D' ? 'border-line-strong bg-elev' : 'border-crit bg-crit-soft'
          }`}
        >
          {range === '1D' ? (
            <span className="text-xs text-ink2">{h.intraday}</span>
          ) : long && year.isPending ? (
            <span className="text-xs text-ink2">{h.loading}</span>
          ) : (
            <>
              <span className="font-semibold text-crit">{h.unavailable}</span>
              <span className="text-xs text-ink2">{h.noPrice}</span>
            </>
          )}
        </div>
      ) : (
        <div dir="ltr" className="relative min-h-[160px] flex-1 rounded-md bg-elev">
          <svg
            viewBox="0 0 600 200"
            preserveAspectRatio="none"
            role="img"
            aria-label={`${ticker} ${range} chart, ${up ? 'up' : 'down'} ${signedPctText(((values.at(-1) as number) / (values[0] as number) - 1) * 100, 2).replace(/[▲▼] /, '')}`}
            className="absolute inset-0 size-full"
          >
            <defs>
              <pattern
                id="co-hatch"
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke="var(--color-down)"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                />
              </pattern>
            </defs>
            <path
              d="M0 50H600M0 100H600M0 150H600"
              stroke="var(--color-line)"
              vectorEffect="non-scaling-stroke"
            />
            {s1 && (
              <rect
                data-zone="support"
                x="0"
                width="600"
                y={s1.y}
                height={s1.height}
                fill="var(--color-up-soft)"
                stroke="var(--color-up)"
                strokeOpacity="0.8"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {r1 && (
              <rect
                data-zone="resistance"
                x="0"
                width="600"
                y={r1.y}
                height={r1.height}
                fill="url(#co-hatch)"
                stroke="var(--color-down)"
                strokeOpacity="0.8"
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
              />
            )}
            <path
              d={p.area}
              fill={up ? 'var(--color-up-soft)' : 'var(--color-down-soft)'}
              stroke="none"
            />
            <path
              d={p.line}
              fill="none"
              stroke={up ? 'var(--color-up)' : 'var(--color-down)'}
              strokeWidth="1.8"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {sma50Path && (
              <path
                d={sma50Path}
                fill="none"
                stroke="var(--color-ink2)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {sma200Path && (
              <path
                d={sma200Path}
                fill="none"
                stroke="var(--color-ink3)"
                strokeWidth="1"
                strokeDasharray="6 3"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          <div
            aria-hidden="true"
            className="absolute inset-0 cursor-crosshair touch-pan-y"
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setCross(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
            }}
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setCross(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
            }}
            onPointerLeave={() => setCross(null)}
          />
          {crossAt !== null && (
            <>
              <span
                className="pointer-events-none absolute inset-y-0 w-px bg-ink3"
                style={{ left: `${(crossAt / (values.length - 1)) * 100}%` }}
              />
              <span
                className="pointer-events-none absolute top-1.5 rounded border border-line-strong bg-surface px-2 py-0.5 text-[11px] whitespace-nowrap text-ink"
                style={{
                  left: `${(crossAt / (values.length - 1)) * 100}%`,
                  transform:
                    crossAt / (values.length - 1) > 0.65
                      ? 'translateX(calc(-100% - 8px))'
                      : 'translateX(8px)',
                }}
              >
                {series[crossAt]?.date} · {toFixedHalfUp(values[crossAt] as number, 2)}
              </span>
            </>
          )}
          <span className="pointer-events-none absolute end-2 top-1.5 text-[11px] text-ink3">
            {toFixedHalfUp(p.hi, 2)}
          </span>
          <span className="pointer-events-none absolute end-2 bottom-1.5 text-[11px] text-ink3">
            {toFixedHalfUp(p.lo, 2)}
          </span>
          <span className="pointer-events-none absolute start-2 bottom-1.5 text-[11px] text-ink3">
            {series[0]?.date}
          </span>
        </div>
      )}

      {p && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-ink3">
          {sma50Path && (
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true" className="inline-block h-px w-4 bg-ink2" />
              {h.sma50}
            </span>
          )}
          {sma200Path && (
            <span className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="inline-block w-4 border-t border-dashed border-ink3"
              />
              {h.sma200}
            </span>
          )}
          {year.isSuccess &&
            (
              [
                [prefs.sma50, h.sma50, 50],
                [prefs.sma200, h.sma200, 200],
              ] as const
            )
              .filter(([on, , need]) => on && full.length < need)
              .map(([, name, need]) => (
                <span key={need} data-testid={`co-short-${need}`}>
                  {h.shortHistory(name, full.length, need)}
                </span>
              ))}
          {prefs.levels && levelsQuery.data && (
            <span data-testid="co-levels">
              {h.nearest(levelText(nearest.support), levelText(nearest.resistance))}
            </span>
          )}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(128px,1fr))] gap-2">
        {stats.map((s) => (
          <Tip key={s.k} text={s.prov} className="min-w-0">
            <div
              tabIndex={0}
              className="flex w-full min-w-0 flex-col gap-[3px] rounded-md bg-elev px-2.5 py-2"
            >
              <span className="text-[11px] whitespace-nowrap text-ink3">{s.k}</span>
              <span
                className={`text-[13px] leading-snug font-semibold [overflow-wrap:anywhere] ${s.v === null ? 'text-crit' : 'text-ink'}`}
                dir={s.v === null ? undefined : 'ltr'}
              >
                {s.v ?? h.unavailable}
              </span>
              {s.bar != null && (
                <span className="relative h-1 rounded-sm bg-sub">
                  <span
                    className="absolute -top-0.5 h-2 w-[3px] rounded-[1px] bg-ink"
                    style={{
                      insetInlineStart: `${Math.round(Math.min(1, Math.max(0, s.bar)) * 100)}%`,
                    }}
                  />
                </span>
              )}
            </div>
          </Tip>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <span>
          <span className="text-ink3">{h.nextEarnings}</span>{' '}
          <span className="text-ink">{earnings ?? h.noEarnings}</span>
        </span>
        {profile?.description && (
          <span className="line-clamp-2 text-ink2">{profile.description}</span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          to="/study/$ticker"
          params={{ ticker }}
          className="inline-flex min-h-7 items-center gap-1.5 rounded-md bg-accent px-2.5 text-xs font-semibold whitespace-nowrap text-accent-ink no-underline pointer-coarse:min-h-11"
        >
          {h.openStudy}
          <ArrowUpRight aria-hidden="true" size={14} className="rtl:-scale-x-100" />
        </Link>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => openQuickLook(ticker)}
          className="inline-flex min-h-7 items-center rounded-md border border-line-strong px-2.5 text-xs font-semibold whitespace-nowrap text-ink pointer-coarse:min-h-11"
        >
          {h.quickLook}
        </button>
      </div>
    </div>
  );
}
