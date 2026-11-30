import { useEffect, useMemo, useRef } from 'react';
import { useDisplay } from '../lib/display';
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  TrackingModeExitMode,
  createChart,
  createSeriesMarkers,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import {
  atr,
  bollinger as bands,
  ema,
  macd,
  rsi,
  sma,
  toFixedHalfUp,
  type ChartMarker,
  type DailyBar,
} from '@marsad/core';
import { t } from '../strings';
import { markerLetter } from './study/markers';
import { ZonesPrimitive, type ChartExtremes, type ChartZone } from './chart/zones';

/** A horizontal line across the price pane: an analyst target or a support or resistance level. */
export interface PriceLine {
  price: number;
  title: string;
  tone: 'up' | 'down' | 'ink' | 'muted';
  style: 'dashed' | 'dotted';
  /** Only the label on the price axis, no line (a zone draws the level itself). */
  axisOnly?: boolean;
  /** Off: no label on the price axis either (ADR 0061 keeps at most three permanent axis labels). */
  axisLabel?: boolean;
}

export interface ChartToggles {
  sma50: boolean;
  sma200: boolean;
  ema20: boolean;
  rsi: boolean;
  volume: boolean;
  /** Study only: MACD (12, 26, 9) and ATR 14 in a lower pane; at most one lower pane (ADR 0061). */
  macd?: boolean;
  atr?: boolean;
}

function token(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function line(dates: readonly string[], values: readonly (number | null)[]) {
  const out: { time: Time; value: number }[] = [];
  values.forEach((v, i) => {
    if (v !== null) out.push({ time: dates[i] as Time, value: v });
  });
  return out;
}

/**
 * Daily candlesticks with the indicators of choice and event markers (TradingView Lightweight Charts, whose
 * attribution logo is left on as the licence asks). Blue is up and orange is down; the shape of a candle and
 * the numbers on the page carry the same information, so colour is never the only signal.
 */
export default function PriceChart({
  bars,
  markers,
  toggles,
  height = 420,
  visibleSessions,
  onPick,
  bollinger = false,
  priceLines,
  zones,
  extremes,
  resetKey = 0,
}: {
  bars: readonly DailyBar[];
  markers: readonly ChartMarker[];
  toggles: ChartToggles;
  height?: number;
  /** Show only the newest sessions (the rest stay loaded, so long averages are drawn from full history). */
  visibleSessions?: number;
  /** Called with a bar date when a click or tap lands on a session that carries a marker. */
  onPick?: (date: string) => void;
  /** Bollinger Bands (20, 2) over the closes. */
  bollinger?: boolean;
  priceLines?: readonly PriceLine[];
  /** Support and resistance zones (levels-2, ADR 0060), drawn behind the candles. */
  zones?: readonly ChartZone[];
  /** The visible window's highest high and lowest low, marked with their values (ADR 0061). */
  extremes?: ChartExtremes | null;
  /** Changing it re-applies the visible range (the Reset view button). */
  resetKey?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLDivElement>(null);
  // Kept in a ref so a new callback does not redraw the chart.
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  const { theme } = useDisplay();
  // The legend (ADR 0061): every drawn line named once, with its style and newest value, above the plot, so nothing
  // is written inside it and nothing but the scale is on the axis.
  const legend = useMemo(() => {
    const closes = bars.map((b) => b.close);
    const lastOf = (v: readonly (number | null)[]) => {
      for (let i = v.length - 1; i >= 0; i -= 1) if (v[i] !== null) return v[i] as number;
      return null;
    };
    const L = t.study.ui.legendNames;
    const out: {
      key: string;
      label: string;
      value: number | null;
      color: string;
      dash?: string;
    }[] = [];
    if (toggles.sma50)
      out.push({
        key: 'sma50',
        label: L.sma50,
        value: lastOf(sma(closes, 50)),
        color: 'var(--color-ink3)',
      });
    if (toggles.sma200)
      out.push({
        key: 'sma200',
        label: L.sma200,
        value: lastOf(sma(closes, 200)),
        color: 'var(--color-warn)',
        dash: '6 3',
      });
    if (toggles.ema20)
      out.push({
        key: 'ema20',
        label: L.ema20,
        value: lastOf(ema(closes, 20)),
        color: 'var(--color-ema, #c9a8ff)',
        dash: '2 2',
      });
    if (bollinger) {
      const bb = bands(closes, 20, 2);
      out.push({
        key: 'bbu',
        label: L.bbUpper,
        value: lastOf(bb.upper),
        color: 'var(--color-ink2)',
      });
      out.push({
        key: 'bbl',
        label: L.bbLower,
        value: lastOf(bb.lower),
        color: 'var(--color-ink2)',
      });
    }
    return out;
  }, [bars, toggles, bollinger]);
  useEffect(() => {
    const el = host.current;
    if (!el || bars.length === 0) return;
    const up = token('--color-up', '#5aa9ff');
    const down = token('--color-down', '#ff9f43');
    const text = token('--color-ink3', '#b7c1d2');
    const grid = token('--color-line', '#263241');
    const warn = token('--color-warn', '#ffd166');
    const fg = token('--color-ink2', '#e8ecf3');
    const crit = token('--color-crit', '#ff6b70');
    const emaColor = token('--color-ema', '#c9a8ff');

    const chart = createChart(el, {
      autoSize: true,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: text,
        fontFamily: 'IBM Plex Sans, system-ui, sans-serif',
        panes: { separatorColor: grid },
      },
      grid: { vertLines: { visible: false }, horzLines: { color: grid } },
      // The axis is a scale (ADR 0061): its own ticks plus at most the last close, R1 and S1.
      rightPriceScale: { borderColor: grid, minimumWidth: 64 },
      // The newest bar stays at the right edge, a few bars in; scrolling cannot leave an empty quarter.
      timeScale: {
        borderColor: grid,
        fixRightEdge: true,
        rightOffset: 3,
      },
      // On a touch screen, touch and hold shows the crosshair; it goes when the finger lifts.
      trackingMode: { exitMode: TrackingModeExitMode.OnTouchEnd },
    });

    const dates = bars.map((b) => b.date);
    const closes = bars.map((b) => b.close);
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: up,
      borderUpColor: up,
      wickUpColor: up,
      downColor: down,
      borderDownColor: down,
      wickDownColor: down,
    });
    candles.setData(
      bars.map((b) => ({
        time: b.date as Time,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      })),
    );

    candles.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.08 } });
    // Panes: price (1), then volume (0.15) and at most one indicator pane (0.3), so price keeps most of the height.
    let pane = 0;
    const stretch: number[] = [1];
    if (toggles.volume) {
      pane += 1;
      stretch.push(0.15);
      const vol = chart.addSeries(
        HistogramSeries,
        {
          // No values on the volume pane's axis (ADR 0061): bars only. Hiding the scale itself breaks the layout.
          priceFormat: { type: 'custom', formatter: () => '', minMove: 1 },
          color: grid,
          lastValueVisible: false,
          priceLineVisible: false,
        },
        pane,
      );
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.1, bottom: 0 } });
      vol.setData(
        bars.map((b, i) => ({
          time: b.date as Time,
          value: b.volume,
          color: i > 0 && b.close < (bars[i - 1] as DailyBar).close ? `${down}66` : `${up}66`,
        })),
      );
    }
    if (toggles.sma50)
      chart
        .addSeries(LineSeries, {
          color: text,
          lineWidth: 1,
          lastValueVisible: false,
          priceLineVisible: false,
        })
        .setData(line(dates, sma(closes, 50)));
    if (toggles.sma200)
      chart
        .addSeries(LineSeries, {
          color: warn,
          lineWidth: 2,
          // Long dash, so the two averages differ without colour (ADR 0060).
          lineStyle: 3,
          lastValueVisible: false,
          priceLineVisible: false,
        })
        .setData(line(dates, sma(closes, 200)));
    if (toggles.ema20)
      chart
        .addSeries(LineSeries, {
          color: emaColor,
          lineWidth: 1,
          lineStyle: 1,
          lastValueVisible: false,
          priceLineVisible: false,
        })
        .setData(line(dates, ema(closes, 20)));
    if (bollinger) {
      const bb = bands(closes, 20, 2);
      for (const [k, v] of [
        ['BB upper', bb.upper],
        ['BB 20', bb.middle],
        ['BB lower', bb.lower],
      ] as const)
        chart
          .addSeries(LineSeries, {
            color: k === 'BB 20' ? text : fg,
            lineWidth: 1,
            lineStyle: k === 'BB 20' ? 2 : 0,
            lastValueVisible: false,
            priceLineVisible: false,
          })
          .setData(line(dates, v));
    }
    for (const pl of priceLines ?? [])
      candles.createPriceLine({
        price: pl.price,
        color: pl.tone === 'up' ? up : pl.tone === 'down' ? down : pl.tone === 'ink' ? fg : text,
        lineStyle: pl.style === 'dashed' ? 2 : 1,
        lineWidth: 1,
        lineVisible: !pl.axisOnly,
        axisLabelVisible: pl.axisLabel !== false,
        title: pl.title,
      });
    if ((zones && zones.length > 0) || extremes)
      candles.attachPrimitive(
        new ZonesPrimitive(zones ?? [], extremes ?? null, {
          support: up,
          resistance: down,
          ink: token('--color-ink3', '#b7c1d2'),
          light: document.documentElement.dataset['theme'] === 'light',
        }),
      );
    // One lower pane at most (RSI, MACD or ATR); the Indicators sheet keeps it to one (ADR 0061).
    if (toggles.rsi) {
      pane += 1;
      stretch.push(0.3);
      const r = chart.addSeries(
        LineSeries,
        { color: fg, lineWidth: 1, priceLineVisible: false },
        pane,
      );
      r.setData(line(dates, rsi(closes, 14)));
      r.createPriceLine({ price: 70, color: text, lineStyle: 2, lineWidth: 1, title: '' });
      r.createPriceLine({ price: 30, color: text, lineStyle: 2, lineWidth: 1, title: '' });
    }
    if (toggles.macd) {
      pane += 1;
      stretch.push(0.3);
      const m = macd(closes, 12, 26, 9);
      chart
        .addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane)
        .setData(
          m.histogram.flatMap((v, i) =>
            v === null
              ? []
              : [{ time: dates[i] as Time, value: v, color: v >= 0 ? `${up}99` : `${down}99` }],
          ),
        );
      chart
        .addSeries(LineSeries, { color: fg, lineWidth: 1, priceLineVisible: false }, pane)
        .setData(line(dates, m.line));
      chart
        .addSeries(
          LineSeries,
          {
            color: text,
            lineWidth: 1,
            lineStyle: 2,
            lastValueVisible: false,
            priceLineVisible: false,
          },
          pane,
        )
        .setData(line(dates, m.signal));
    }
    if (toggles.atr) {
      pane += 1;
      stretch.push(0.3);
      chart
        .addSeries(LineSeries, { color: fg, lineWidth: 1, priceLineVisible: false }, pane)
        .setData(
          line(
            dates,
            atr(
              bars.map((b) => b.high),
              bars.map((b) => b.low),
              closes,
              14,
            ),
          ),
        );
    }

    chart.panes().forEach((p, i) => p.setStretchFactor(stretch[i] ?? 0.3));

    const barDates = new Set(dates);
    const placed: SeriesMarker<Time>[] = markers
      .filter((m) => barDates.has(m.date))
      .map((m) => ({
        time: m.date as Time,
        // Dividends and insider buys sit below the bar so they never hide an 8-K, split, halt or alert above it.
        position: m.kind === 'dividend' || m.kind === 'insider-buy' ? 'belowBar' : 'aboveBar',
        shape: m.kind === 'split' || m.kind === 'halt' ? 'square' : 'circle',
        // As in the design: results in the warn colour, Marsad alerts in the up colour, halts critical, the rest muted.
        color: m.results
          ? warn
          : m.kind === 'alert'
            ? up
            : m.kind === 'halt'
              ? crit
              : m.kind === 'high-8k'
                ? warn
                : text,
        text: markerLetter(m),
      }));
    createSeriesMarkers(candles, placed);

    // A click or tap on a session with a marker picks it; the detail shows under the chart.
    const markedDates = new Set(placed.map((p) => p.time as string));
    chart.subscribeClick((param) => {
      const day = typeof param.time === 'string' ? param.time : null;
      if (day && markedDates.has(day)) pick.current?.(day);
    });

    // The day and close under the crosshair (pointer or touch and hold); hidden when the crosshair leaves.
    const byDate = new Map(bars.map((b) => [b.date, b.close]));
    chart.subscribeCrosshairMove((param) => {
      const box = readout.current;
      if (!box) return;
      const day = typeof param.time === 'string' ? param.time : null;
      const close = day ? byDate.get(day) : undefined;
      if (!day || close === undefined || !param.point) {
        box.hidden = true;
        return;
      }
      const label = new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      });
      box.textContent = t.study.ui.readout(label, toFixedHalfUp(close, 2));
      box.hidden = false;
    });

    chart.timeScale().fitContent();
    if (visibleSessions && bars.length > visibleSessions)
      chart.timeScale().setVisibleLogicalRange({
        from: bars.length - visibleSessions,
        to: bars.length - 0.5,
      });
    return () => chart.remove();
    // The theme is a dependency: the colours are read from the theme tokens when the chart is drawn.
  }, [
    bars,
    markers,
    toggles,
    height,
    visibleSessions,
    theme,
    bollinger,
    priceLines,
    zones,
    extremes,
    resetKey,
  ]);

  return (
    <div className="relative">
      {legend.length > 0 && (
        <p
          data-testid="chart-legend"
          className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 pt-2 text-[11px] text-ink3"
        >
          {legend.map((l) => (
            <span key={l.key} className="inline-flex items-center gap-1.5">
              <svg aria-hidden="true" width="18" height="6">
                <line
                  x1="0"
                  y1="3"
                  x2="18"
                  y2="3"
                  stroke={l.color}
                  strokeWidth="2"
                  strokeDasharray={l.dash}
                />
              </svg>
              <span>
                {l.label}{' '}
                <span className="text-ink2 tabular-nums">
                  {l.value === null ? t.study.ui.legendNone : toFixedHalfUp(l.value, 2)}
                </span>
              </span>
            </span>
          ))}
        </p>
      )}
      <div ref={host} className="w-full" style={{ minHeight: height }} />
      <div
        ref={readout}
        hidden
        aria-hidden="true"
        data-testid="chart-readout"
        className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-raised px-2 py-1 text-xs font-semibold text-ink tabular-nums shadow"
      />
    </div>
  );
}
