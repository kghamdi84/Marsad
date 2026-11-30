import { useEffect, useRef } from 'react';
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
import { ZonesPrimitive, type ChartZone } from './chart/zones';

/** A horizontal line across the price pane: an analyst target or a support or resistance level. */
export interface PriceLine {
  price: number;
  title: string;
  tone: 'up' | 'down' | 'ink' | 'muted';
  style: 'dashed' | 'dotted';
  /** Only the label on the price axis, no line (a zone draws the level itself). */
  axisOnly?: boolean;
}

export interface ChartToggles {
  sma50: boolean;
  sma200: boolean;
  ema20: boolean;
  rsi: boolean;
  volume: boolean;
  /** Study only (ADR 0060): MACD (12, 26, 9) and ATR 14 in lower panes, at most two lower panes. */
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
}) {
  const host = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLDivElement>(null);
  // Kept in a ref so a new callback does not redraw the chart.
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  const { theme } = useDisplay();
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
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { borderColor: grid },
      timeScale: { borderColor: grid },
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

    if (toggles.volume) {
      const vol = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
        color: grid,
      });
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      // Prices stop above the volume bars, so a support zone near the lows is never hidden under them.
      candles.priceScale().applyOptions({ scaleMargins: { top: 0.06, bottom: 0.2 } });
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
          title: 'SMA 50',
          lastValueVisible: false,
        })
        .setData(line(dates, sma(closes, 50)));
    if (toggles.sma200)
      chart
        .addSeries(LineSeries, {
          color: warn,
          lineWidth: 2,
          // Long dash, so the two averages differ without colour (ADR 0060).
          lineStyle: 3,
          title: 'SMA 200',
          lastValueVisible: false,
        })
        .setData(line(dates, sma(closes, 200)));
    if (toggles.ema20)
      chart
        .addSeries(LineSeries, {
          color: emaColor,
          lineWidth: 1,
          lineStyle: 1,
          title: 'EMA 20',
          lastValueVisible: false,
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
            title: k,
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
        title: pl.title,
      });
    if (zones && zones.length > 0)
      candles.attachPrimitive(
        new ZonesPrimitive(zones, {
          support: up,
          resistance: down,
          ink: token('--color-ink', '#ffffff'),
          elev: token('--color-elev', '#002475'),
          light: document.documentElement.dataset['theme'] === 'light',
        }),
      );
    // Lower panes in a fixed order (RSI, MACD, ATR); the Study switch keeps at most two on.
    let pane = 0;
    if (toggles.rsi) {
      pane += 1;
      const r = chart.addSeries(LineSeries, { color: fg, lineWidth: 1, title: 'RSI 14' }, pane);
      r.setData(line(dates, rsi(closes, 14)));
      r.createPriceLine({ price: 70, color: down, lineStyle: 2, lineWidth: 1, title: '70' });
      r.createPriceLine({ price: 30, color: up, lineStyle: 2, lineWidth: 1, title: '30' });
    }
    if (toggles.macd) {
      pane += 1;
      const m = macd(closes, 12, 26, 9);
      chart
        .addSeries(
          HistogramSeries,
          { title: 'MACD hist', priceLineVisible: false, lastValueVisible: false },
          pane,
        )
        .setData(
          m.histogram.flatMap((v, i) =>
            v === null
              ? []
              : [{ time: dates[i] as Time, value: v, color: v >= 0 ? `${up}99` : `${down}99` }],
          ),
        );
      chart
        .addSeries(LineSeries, { color: fg, lineWidth: 1, title: 'MACD 12, 26' }, pane)
        .setData(line(dates, m.line));
      chart
        .addSeries(
          LineSeries,
          { color: text, lineWidth: 1, lineStyle: 2, title: 'Signal 9', lastValueVisible: false },
          pane,
        )
        .setData(line(dates, m.signal));
    }
    if (toggles.atr) {
      pane += 1;
      chart.addSeries(LineSeries, { color: fg, lineWidth: 1, title: 'ATR 14' }, pane).setData(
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
  }, [bars, markers, toggles, height, visibleSessions, theme, bollinger, priceLines, zones]);

  return (
    <div className="relative">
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
