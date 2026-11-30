import { lazy, Suspense, useId, useMemo, useRef, useState } from 'react';
import {
  adx,
  chartSummary,
  distanceFromClose,
  priceLevels,
  resampleBars,
  toFixedHalfUp,
  windowExtremes,
  type BarSummary,
  type ChartMarker,
  type DailyBar,
  type EarningsMove,
  type Timeframe,
} from '@marsad/core';
import type { PriceLine } from '../PriceChart';
import type { ChartExtremes, ChartZone } from '../chart/zones';
import {
  CHART_PRESETS,
  LOWER_PANES,
  presetOf,
  toggleLowerPane,
  useChartPrefs,
  type ChartPreset,
} from '../../lib/chartPrefs';
import { Info } from '../Info';
import { Segmented, SkeletonCards, cardClass, useRemembered, useWide } from '../Card';
import { Num, signedPct } from '../ui/kit';
import { dayMonthYear } from '../../lib/dates';
import type { StudyData } from '../../lib/study';
import { t } from '../../strings';
import { markerLetter } from './markers';
import { useAnalystTargets } from './research/Research';
import { Choice } from './research/shared';

const PriceChart = lazy(() => import('../PriceChart'));

const ui = t.study.ui;
const rc = t.study.research.chart;
const usd = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const RANGES = ['1m', '3m', '6m', 'ytd', '1y', '5y', 'all'] as const;
type Range = (typeof RANGES)[number];
const SESSIONS: Partial<Record<Range, number>> = {
  '1m': 21,
  '3m': 63,
  '6m': 126,
  '1y': 252,
  '5y': 1260,
};
const TIMEFRAMES = ['daily', 'weekly', 'monthly'] as const;
const OVERLAYS = ['results', 'filings', 'dividend', 'split', 'insider', 'halt', 'alert'] as const;
type Overlay = (typeof OVERLAYS)[number];
const overlayOf = (m: ChartMarker): Overlay =>
  m.results
    ? 'results'
    : m.kind === 'high-8k' || m.kind === 'medium-8k'
      ? 'filings'
      : m.kind === 'insider-buy'
        ? 'insider'
        : (m.kind as Overlay);

/** The first date a range shows, or null when fewer bars are stored than it needs. */
function rangeStart(bars: readonly DailyBar[], r: Range): string | null {
  const last = bars.at(-1);
  if (!last) return null;
  if (r === 'all') return bars[0]?.date ?? null;
  if (r === 'ytd')
    return bars.find((b) => b.date >= `${last.date.slice(0, 4)}-01-01`)?.date ?? null;
  const n = SESSIONS[r] as number;
  return bars.length > n ? (bars[bars.length - 1 - n] as DailyBar).date : null;
}

/** One marker in words: "2026-11-23: 8-K: Executive or director change (High)". */
const markerText = (m: ChartMarker) =>
  `${m.date}: ${m.label}${m.materiality ? ` (${t.study.materiality[m.materiality]})` : ''}`;

/** The detail line for the picked session: each marker on it, with the next-session move for results. */
function MarkerDetail({
  markers,
  date,
  moves,
}: {
  markers: readonly ChartMarker[];
  date: string | null;
  moves: ReadonlyMap<string, EarningsMove>;
}) {
  const on = date ? markers.filter((m) => m.date === date) : [];
  return (
    <p aria-live="polite" className="text-xs text-ink2">
      {on.length === 0
        ? markers.length === 0
          ? t.study.noMarkers
          : ui.markerPrompt
        : on.map((m, i) => {
            const move = m.results ? moves.get(m.date) : undefined;
            return (
              <span key={`${m.label}-${i}`} className="block">
                <span className="font-semibold text-ink">{markerLetter(m)}</span>
                {' · '}
                <Num>{dayMonthYear(m.date)}</Num>
                {' · '}
                {m.label}
                {m.materiality ? ` (${t.study.materiality[m.materiality]})` : ''}
                {move && (
                  <>
                    {' · '}
                    <span className={move.pct > 0 ? 'text-up' : move.pct < 0 ? 'text-down' : ''}>
                      <Num>{ui.nextSession(signedPct(move.pct, 1))}</Num>
                    </span>
                    {move.large ? ` (${ui.largeMove})` : ''}
                  </>
                )}
              </span>
            );
          })}
    </p>
  );
}

/**
 * The Study price chart (ADR 0061, after the day-trader council): a clean default that answers where the stock is
 * against its range, how far the nearest turns are, and whether volume is unusual, with every other indicator and
 * event one tap away in the Indicators sheet.
 *
 * - The axis is a scale: real ticks plus the last close and the nearest level on each side (R1, S1).
 * - Levels are quiet outlined bands with a word at their start, never a pill, arrow or signed figure.
 * - Volume has its own short pane; at most one indicator pane; the window's high and low are marked with their values.
 * - Three lines under the chart (core chart-summary-1); everything else is in "Chart details".
 */
export function StudyChart({
  data,
  summary,
  markers,
  moves,
}: {
  data: StudyData;
  summary: BarSummary;
  markers: readonly ChartMarker[];
  moves: ReadonlyMap<string, EarningsMove>;
}) {
  const ticker = data.ticker;
  const bars = data.bars;
  const wide = useWide();
  const sheetId = useId();
  const [toggles, setToggles] = useChartPrefs();
  const [range, setRange] = useRemembered<Range>('marsad.study.range', RANGES, '1y');
  const [tf, setTf] = useRemembered<Timeframe>('marsad.study.timeframe', TIMEFRAMES, 'daily');
  const [bollinger, setBollinger] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const figure = useRef<HTMLDivElement>(null);
  // On a phone the sheet covers the lower half, so the chart moves to the top of the screen to stay in view.
  const toggleSheet = () => {
    const open = !sheetOpen;
    setSheetOpen(open);
    if (open && !wide) figure.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  const [resetKey, setResetKey] = useState(0);
  // Events: earnings and splits by default (ADR 0061); a split explains a gap that would otherwise read as a crash.
  const [ov, setOv] = useState<Record<Overlay, boolean>>({
    results: true,
    filings: false,
    dividend: false,
    split: true,
    insider: false,
    halt: false,
    alert: false,
  });
  const [targets, setTargets] = useState(false);
  const levelsOn = toggles.levels;
  const [picked, setPicked] = useState<string | null>(null);
  const analyst = useAnalystTargets(ticker);
  const a = analyst.ok ? analyst.value : null;

  const last = bars.at(-1) as DailyBar;
  const startOf = (r: Range) => rangeStart(bars, r);
  const shown = useMemo(() => resampleBars(bars, tf), [bars, tf]);
  const start = useMemo(
    () => rangeStart(bars, range) ?? bars[0]?.date ?? (bars.at(-1) as DailyBar).date,
    [bars, range],
  );
  const visible = shown.filter((b) => b.date >= start).length;
  // A marker sits on the candle whose period holds its day (each candle is dated by its last session).
  const placed = useMemo(() => {
    const dates = shown.map((b) => b.date);
    return markers
      .filter((m) => ov[overlayOf(m)])
      .flatMap((m) => {
        const d = tf === 'daily' ? m.date : dates.find((dd) => dd >= m.date);
        return d ? [{ ...m, date: d }] : [];
      });
  }, [markers, ov, shown, tf]);
  const levels = useMemo(() => priceLevels(bars), [bars]);
  const cs = useMemo(() => chartSummary(bars, levels.levels), [bars, levels]);
  const adxNow = useMemo(() => {
    const v = adx(
      bars.map((b) => b.high),
      bars.map((b) => b.low),
      bars.map((b) => b.close),
      14,
    ).adx.at(-1);
    return v === null || v === undefined ? null : toFixedHalfUp(v, 1);
  }, [bars]);
  // Ranked by distance from the close on each side: R1 and S1 are the nearest; the rest only with "All levels".
  const ranked = useMemo(() => {
    const rank = (kind: 'support' | 'resistance') =>
      levels.levels
        .filter((l) => l.kind === kind)
        .sort((x, y) => Math.abs(x.distancePct) - Math.abs(y.distancePct))
        .map((l, i) => ({
          ...l,
          name: `${kind === 'support' ? 'S' : 'R'}${i + 1}`,
          nearest: i === 0,
        }));
    return [...rank('resistance'), ...rank('support')];
  }, [levels]);
  const drawn = useMemo(
    () => (levelsOn ? ranked.filter((l) => l.nearest || (toggles.allLevels && wide)) : []),
    [levelsOn, ranked, toggles.allLevels, wide],
  );
  const zones = useMemo<ChartZone[]>(
    () =>
      drawn.map((l) => ({
        kind: l.kind,
        low: l.low,
        high: l.high,
        from: l.from,
        touches: l.touches,
        nearest: l.nearest,
        label: rc.zoneWord(l.name, l.kind, l.nearest),
      })),
    [drawn],
  );
  const extremes = useMemo<ChartExtremes | null>(() => {
    const e = windowExtremes(shown, start);
    if (!e) return null;
    return {
      high: { ...e.high, label: toFixedHalfUp(e.high.value, 2) },
      low: { ...e.low, label: toFixedHalfUp(e.low.value, 2) },
    };
  }, [shown, start]);
  const lines = useMemo(() => {
    const out: PriceLine[] = [];
    if (targets && a) {
      if (a.target_high_price !== null)
        out.push({
          price: a.target_high_price,
          title: rc.targetHigh,
          tone: 'up',
          style: 'dashed',
          axisLabel: false,
        });
      if (a.target_mean_price !== null)
        out.push({
          price: a.target_mean_price,
          title: rc.targetMean,
          tone: 'ink',
          style: 'dashed',
          axisLabel: false,
        });
      if (a.target_low_price !== null)
        out.push({
          price: a.target_low_price,
          title: rc.targetLow,
          tone: 'down',
          style: 'dashed',
          axisLabel: false,
        });
    }
    // The nearest level on each side keeps its price on the axis (at most three permanent labels with the close).
    for (const l of drawn)
      if (l.nearest)
        // The band's edge nearest the close, so the axis and the text name the same price.
        out.push({
          price: l.kind === 'resistance' ? l.low : l.high,
          title: l.name,
          tone: 'muted',
          style: 'dotted',
          axisOnly: true,
        });
    return out;
  }, [targets, a, drawn]);

  // The picked session only: the detail line appears after a marker is tapped (ADR 0061).
  const shownDate = picked;
  const stale = !!data.lastCompletedDay && summary.asOf < data.lastCompletedDay;
  const preset = presetOf(toggles);
  const lowerOn = LOWER_PANES.find((k) => toggles[k]) ?? 'none';
  const onCount =
    (['sma50', 'sma200', 'ema20', 'volume'] as const).filter((k) => toggles[k]).length +
    (lowerOn === 'none' ? 0 : 1) +
    (bollinger ? 1 : 0) +
    (levelsOn ? 1 : 0) +
    OVERLAYS.filter((k) => ov[k]).length +
    (targets ? 1 : 0);
  const unavailable = RANGES.filter((r) => startOf(r) === null).map(
    (r) => `${rc.ranges[r] ?? r}: ${rc.short(SESSIONS[r] ?? 0, bars.length)}`,
  );
  const fmt = (n: number) => toFixedHalfUp(Math.abs(n), 2);
  const pct1 = (n: number) => toFixedHalfUp(Math.abs(n), 1);

  const row = 'flex min-h-11 items-center gap-2.5 text-sm text-ink2';
  const check = (checked: boolean, label: string, on: () => void, key: string) => (
    <label key={key} className={row}>
      <input
        type="checkbox"
        checked={checked}
        onChange={on}
        className="size-4 accent-[var(--color-accent)]"
      />
      {label}
    </label>
  );
  const radio = (name: string, checked: boolean, label: string, on: () => void, key: string) => (
    <label key={key} className={row}>
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={on}
        className="size-4 accent-[var(--color-accent)]"
      />
      {label}
    </label>
  );
  const S = ui.sheet;
  const L = ui.lines;
  // With no level on a side, the window's high or low is named with its distance (core distanceFromClose).
  const noLevelText = (kind: 'support' | 'resistance') => {
    const pt = kind === 'support' ? extremes?.low : extremes?.high;
    if (!cs || !pt || (kind === 'support' ? pt.value >= cs.close : pt.value <= cs.close))
      return L.noLevel(kind);
    const d = distanceFromClose(cs.close, pt.value, cs.atr14);
    return L.noLevelWindow(
      kind,
      L.windows[range] ?? range,
      fmt(pt.value),
      dayMonthYear(pt.date),
      pct1(d.pct),
      d.atrMultiple === null ? null : toFixedHalfUp(d.atrMultiple, 1),
    );
  };

  return (
    <section aria-labelledby="chart-h" className={`${cardClass} gap-2.5`}>
      <h2 id="chart-h" className="sr-only">
        {t.study.chart}
      </h2>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={sheetOpen}
            aria-controls={sheetId}
            onClick={toggleSheet}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line-strong px-3 text-xs font-semibold text-ink pointer-coarse:min-h-11"
          >
            {S.button}
            <span className="rounded bg-elev px-1.5 text-[11px] text-ink3 tabular-nums">
              {preset ? (S.presets[preset] ?? preset) : `${S.custom} · ${onCount}`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setResetKey((k) => k + 1)}
            className="min-h-9 rounded-lg border border-line px-3 text-xs font-semibold text-ink3 pointer-coarse:min-h-11"
          >
            {ui.resetView}
          </button>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Segmented
            label={rc.timeframe}
            options={TIMEFRAMES.map((k) => ({ key: k, label: rc.timeframes[k] ?? k }))}
            value={tf}
            onChange={setTf}
          />
          <Choice
            label={ui.chartRange}
            value={range}
            onChange={setRange}
            inlineReasons={false}
            options={RANGES.map((r) => ({
              key: r,
              label: rc.ranges[r] ?? r,
              disabled: startOf(r) === null ? rc.short(SESSIONS[r] ?? 0, bars.length) : null,
            }))}
          />
        </div>
      </div>
      {sheetOpen && !wide && (
        <button
          type="button"
          aria-label={ui.done}
          tabIndex={-1}
          onClick={() => setSheetOpen(false)}
          className="fixed inset-0 z-40 bg-black/40"
        />
      )}
      {sheetOpen && (
        <div
          id={sheetId}
          role="region"
          aria-label={S.title}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSheetOpen(false);
          }}
          // On a phone the sheet is an overlay from the bottom (ADR 0061 final review), so the chart stays in view.
          className={
            wide
              ? 'grid gap-x-6 gap-y-2 rounded-lg border border-line bg-elev p-3 @3xl:grid-cols-2 @6xl:grid-cols-4'
              : 'fixed inset-x-0 bottom-0 z-50 grid max-h-[55dvh] grid-cols-2 gap-x-4 gap-y-2 overflow-y-auto rounded-t-xl border-t border-line-strong bg-elev p-3 pb-[max(12px,env(safe-area-inset-bottom))]'
          }
        >
          {!wide && (
            <div className="col-span-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">{S.title}</span>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="min-h-11 rounded-lg border border-line-strong px-4 text-sm font-semibold text-ink"
              >
                {ui.done}
              </button>
            </div>
          )}
          <fieldset className="flex flex-col">
            <legend className="mb-1 text-xs font-semibold text-ink">{S.preset}</legend>
            {(Object.keys(CHART_PRESETS) as ChartPreset[]).map((k) =>
              radio(
                `${sheetId}-preset`,
                preset === k,
                S.presets[k] ?? k,
                () => {
                  setToggles(CHART_PRESETS[k]);
                  setBollinger(false);
                },
                k,
              ),
            )}
            <span className="mt-1 text-xs text-ink3">{preset ? '' : S.custom}</span>
          </fieldset>
          <fieldset className="flex flex-col">
            <legend className="mb-1 text-xs font-semibold text-ink">{S.lines}</legend>
            {check(
              toggles.sma50,
              t.study.sma50,
              () => setToggles({ ...toggles, sma50: !toggles.sma50 }),
              'sma50',
            )}
            {check(
              toggles.sma200,
              t.study.sma200,
              () => setToggles({ ...toggles, sma200: !toggles.sma200 }),
              'sma200',
            )}
            {check(
              toggles.ema20,
              t.study.ema20,
              () => setToggles({ ...toggles, ema20: !toggles.ema20 }),
              'ema20',
            )}
            {check(
              bollinger,
              rc.indicatorNames['bollinger'] ?? '',
              () => setBollinger(!bollinger),
              'bollinger',
            )}
            {check(
              toggles.volume,
              S.volume,
              () => setToggles({ ...toggles, volume: !toggles.volume }),
              'volume',
            )}
          </fieldset>
          <fieldset className="flex flex-col">
            <legend className="mb-1 text-xs font-semibold text-ink">{S.lowerPane}</legend>
            {radio(
              `${sheetId}-pane`,
              lowerOn === 'none',
              S.none,
              () => setToggles({ ...toggles, rsi: false, macd: false, atr: false }),
              'none',
            )}
            {radio(
              `${sheetId}-pane`,
              lowerOn === 'rsi',
              ui.rsiChip(summary.rsi14 === null ? null : toFixedHalfUp(summary.rsi14, 1)),
              () => setToggles(toggleLowerPane({ ...toggles, rsi: false }, 'rsi')),
              'rsi',
            )}
            {radio(
              `${sheetId}-pane`,
              lowerOn === 'macd',
              ui.macdChip,
              () => setToggles(toggleLowerPane({ ...toggles, macd: false }, 'macd')),
              'macd',
            )}
            {radio(
              `${sheetId}-pane`,
              lowerOn === 'atr',
              ui.atrChip,
              () => setToggles(toggleLowerPane({ ...toggles, atr: false }, 'atr')),
              'atr',
            )}
            <legend className="mt-2 mb-1 text-xs font-semibold text-ink">{S.levels}</legend>
            {(['off', 'nearest', 'all'] as const).map((k) =>
              radio(
                `${sheetId}-levels`,
                k === 'off'
                  ? !levelsOn
                  : k === 'nearest'
                    ? levelsOn && !toggles.allLevels
                    : levelsOn && toggles.allLevels,
                S.levelChoice[k] ?? k,
                () => setToggles({ ...toggles, levels: k !== 'off', allLevels: k === 'all' }),
                `lv-${k}`,
              ),
            )}
          </fieldset>
          <fieldset className="flex flex-col">
            <legend className="mb-1 text-xs font-semibold text-ink">{S.events}</legend>
            {OVERLAYS.map((k) =>
              check(ov[k], rc.overlayNames[k] ?? k, () => setOv({ ...ov, [k]: !ov[k] }), k),
            )}
            {a && check(targets, rc.targets, () => setTargets(!targets), 'targets')}
          </fieldset>
        </div>
      )}
      <div
        ref={figure}
        role="figure"
        aria-label={
          tf === 'daily'
            ? t.study.chartLabel(ticker, summary.asOf)
            : rc.aria(ticker, rc.timeframes[tf] ?? tf, summary.asOf)
        }
        className="scroll-mt-[calc(var(--topbar)+var(--strip)+8px)] overflow-hidden rounded-[10px] bg-elev"
      >
        <Suspense fallback={<SkeletonCards heights={[wide ? '300px' : '240px']} />}>
          <PriceChart
            bars={shown}
            markers={placed}
            toggles={toggles}
            // Volume and the one lower pane add room, so the price keeps its height (ADR 0061).
            height={
              (wide ? 330 : 260) +
              (toggles.volume ? (wide ? 50 : 40) : 0) +
              (lowerOn === 'none' ? 0 : wide ? 100 : 80)
            }
            visibleSessions={visible}
            onPick={setPicked}
            bollinger={bollinger}
            priceLines={lines}
            zones={zones}
            extremes={extremes}
            resetKey={resetKey}
          />
        </Suspense>
      </div>
      {cs && (
        <div
          data-testid="chart-lines"
          className="flex flex-col gap-1 text-[13px] leading-snug text-ink2"
        >
          <p>
            <Num>
              {cs.pctFromHigh52 > -0.05
                ? L.atHigh(
                    usd(cs.close),
                    dayMonthYear(cs.asOf),
                    cs.high52.sessions,
                    cs.atr14 === null ? null : usd(cs.atr14),
                    cs.atrPct === null ? null : toFixedHalfUp(cs.atrPct, 1),
                  )
                : L.close(
                    usd(cs.close),
                    dayMonthYear(cs.asOf),
                    pct1(cs.pctFromHigh52),
                    usd(cs.high52.value),
                    cs.high52.sessions,
                    cs.atr14 === null ? null : usd(cs.atr14),
                    cs.atrPct === null ? null : toFixedHalfUp(cs.atrPct, 1),
                  )}
            </Num>
          </p>
          <p>
            <Num>
              {(() => {
                const line = L.trend(
                  cs.vsSma50 === null ? null : L.vs(pct1(cs.vsSma50), cs.vsSma50 >= 0),
                  cs.sma50 === null ? null : usd(cs.sma50),
                  cs.vsSma200 === null ? null : L.vs(pct1(cs.vsSma200), cs.vsSma200 >= 0),
                  cs.sma200 === null ? null : usd(cs.sma200),
                  cs.rvol20 === null ? null : toFixedHalfUp(cs.rvol20, 2),
                );
                return line.charAt(0).toUpperCase() + line.slice(1);
              })()}
            </Num>
          </p>
          {levelsOn && (
            <p data-testid="chart-levels-line">
              <Num>
                {[cs.resistance, cs.support]
                  .map((l, i) =>
                    l === null
                      ? noLevelText(i === 0 ? 'resistance' : 'support')
                      : L.level(
                          l.kind,
                          fmt(l.low),
                          fmt(l.high),
                          pct1(l.pct),
                          l.atrMultiple === null ? null : toFixedHalfUp(l.atrMultiple, 1),
                        ),
                  )
                  .map((x, i) => (i === 0 ? x.charAt(0).toUpperCase() + x.slice(1) : x))
                  .join(' · ')}
                . {L.levelsTail}
              </Num>
            </p>
          )}
        </div>
      )}
      {(
        [
          ['sma50', t.study.sma50, 50],
          ['sma200', t.study.sma200, 200],
          ['ema20', t.study.ema20, 20],
        ] as const
      )
        .filter(([k, , need]) => toggles[k] && bars.length < need)
        .map(([k, name, need]) => (
          <p key={k} data-testid={`short-${k}`} className="text-xs text-warn">
            <Num>{ui.shortHistory(name, bars.length, need)}</Num>
          </p>
        ))}
      {shownDate && <MarkerDetail markers={placed} date={shownDate} moves={moves} />}
      {/* Freshness stays on the face of the card: silence never looks like calm. */}
      <p className={stale ? 'text-sm text-warn' : 'text-xs text-ink3'} role="status">
        {stale
          ? t.study.stale(summary.asOf, data.lastCompletedDay as string)
          : ui.barsCurrent(dayMonthYear(summary.asOf))}
      </p>
      <details className="rounded-lg border border-line">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-ink2 select-none">
          {ui.chartDetails}
        </summary>
        <div className="flex flex-col gap-2 border-t border-line p-3 text-xs text-ink3">
          <p className="text-ink2">
            <Num>
              {ranked.length === 0
                ? rc.noLevels
                : ranked
                    .map((l) =>
                      rc.zoneShort(
                        l.name,
                        l.kind === 'support' ? rc.support : rc.resistance,
                        l.touches,
                        toFixedHalfUp(l.low, 2),
                        toFixedHalfUp(l.high, 2),
                        rc.aboveBelow(pct1(l.distancePct), l.distancePct >= 0),
                      ),
                    )
                    .join(' · ')}
            </Num>
          </p>
          <p>
            <Num>{rc.levelsNote(dayMonthYear(last.date), levels.formulaVersion)}</Num>
          </p>
          <p>
            <Num>
              {ui.readouts(
                adxNow,
                cs?.atr14 === null || !cs ? null : usd(cs.atr14),
                cs?.atrPct === null || !cs ? null : toFixedHalfUp(cs.atrPct, 1),
                cs?.rvol20 === null || !cs ? null : toFixedHalfUp(cs.rvol20, 2),
              )}
            </Num>
          </p>
          <p>
            <Num>
              {ui.legend(
                t.study.range(summary.rangeSessions),
                usd(summary.low52w),
                usd(summary.high52w),
              )}
            </Num>
          </p>
          {unavailable.length > 0 && (
            <p>
              <Num>{`${ui.unavailableRanges}: ${unavailable.join(' · ')}`}</Num>
            </p>
          )}
          <p>{rc.intraday}</p>
          {placed.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="font-semibold text-ink2">{ui.markersAll(placed.length)}</p>
              <Info>{t.study.markersNote}</Info>
              <ul className="flex max-h-72 flex-col overflow-y-auto">
                {[...placed].reverse().map((m, i) => (
                  <li key={`${m.date}-${m.label}-${i}`}>
                    <button
                      type="button"
                      aria-pressed={shownDate === m.date}
                      onClick={() => setPicked(m.date)}
                      className="flex min-h-11 w-full items-center gap-3 border-b border-line py-1.5 text-start text-sm text-ink2"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-7 flex-none items-center justify-center rounded-full border bg-surface text-[11px] font-bold ${
                          m.results || m.kind === 'high-8k'
                            ? 'border-warn text-warn'
                            : m.kind === 'alert'
                              ? 'border-up text-up'
                              : m.kind === 'halt'
                                ? 'border-crit text-crit'
                                : 'border-line-strong text-ink3'
                        }`}
                      >
                        {markerLetter(m)}
                      </span>
                      <span>{markerText(m)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p>{t.study.noMarkers}</p>
          )}
        </div>
      </details>
      <p className="text-xs text-ink3">
        {t.study.provenance(summary.asOf, summary.sessions, summary.formulaVersion)}
      </p>
    </section>
  );
}
