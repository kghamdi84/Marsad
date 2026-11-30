import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
} from 'lightweight-charts';

/**
 * Support and resistance, drawn quietly behind the candles by a Lightweight Charts series primitive (ADR 0061, which
 * replaces ADR 0060's hatched zones and pills):
 * - each level is a band from its lowest to its highest turn, outlined at 1 point;
 * - resistance has a dashed edge, support a solid edge, so the shape and the word carry the meaning and colour is
 *   third;
 * - the nearest level on each side has a faint fill (8%), the others none;
 * - a small word sits at the band's start ("Resistance", "Support", or "R2" for the further ones).
 *
 * No arrow, plus sign, percentage or pill is drawn: next to a level they read as a target. Distances and touch counts
 * are in the text under the chart. The same primitive marks the visible window's highest high and lowest low with
 * their values, so the range is read right even where no level exists.
 */
export interface ChartZone {
  kind: 'support' | 'resistance';
  low: number;
  high: number;
  /** The first touch (a bar date); the band runs from it to the right edge. */
  from: string;
  touches: number;
  /** The small word at the band's start. */
  label: string;
  nearest: boolean;
}

export interface ChartExtremes {
  high: { value: number; date: string; label: string };
  low: { value: number; date: string; label: string };
}

export interface ZoneColors {
  support: string;
  resistance: string;
  /** Muted text for the words and the extreme values. */
  ink: string;
  /** Daylight draws a little lighter. */
  light: boolean;
}

type Target = Parameters<IPrimitivePaneRenderer['draw']>[0];

/** The nearest level's fill; further levels are outlines only. */
export const NEAREST_FILL = 0.08;

function withAlpha(color: string, alpha: number): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!hex) return color;
  const h = hex[1] as string;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export class ZonesPrimitive implements ISeriesPrimitive<Time> {
  private p: SeriesAttachedParameter<Time> | null = null;
  private readonly view: IPrimitivePaneView;

  constructor(
    private readonly zones: readonly ChartZone[],
    private readonly extremes: ChartExtremes | null,
    private readonly colors: ZoneColors,
  ) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => this.drawText(target),
      drawBackground: (target) => this.drawBands(target),
    };
    this.view = { zOrder: () => 'bottom', renderer: () => renderer };
  }

  attached(p: SeriesAttachedParameter<Time>) {
    this.p = p;
  }

  detached() {
    this.p = null;
  }

  paneViews() {
    return [this.view];
  }

  /** Bands as boxes in media coordinates; a band off the price scale is left out. */
  private boxes(width: number) {
    const p = this.p;
    if (!p) return [];
    const out: { z: ChartZone; x: number; top: number; bottom: number }[] = [];
    for (const z of this.zones) {
      const yHigh = p.series.priceToCoordinate(z.high);
      const yLow = p.series.priceToCoordinate(z.low);
      if (yHigh === null || yLow === null) continue;
      const xFrom = p.chart.timeScale().timeToCoordinate(z.from as Time);
      const x = xFrom === null ? 0 : Math.max(0, Math.min(width, xFrom));
      // At least 3 points tall, so a band of equal turns still shows.
      const mid = (yHigh + yLow) / 2;
      const half = Math.max(Math.abs(yLow - yHigh) / 2, 1.5);
      out.push({ z, x, top: mid - half, bottom: mid + half });
    }
    return out;
  }

  private drawBands(target: Target) {
    target.useBitmapCoordinateSpace(
      ({ context: ctx, horizontalPixelRatio: hr, verticalPixelRatio: vr, bitmapSize }) => {
        const width = bitmapSize.width / hr;
        for (const { z, x, top, bottom } of this.boxes(width)) {
          const color = z.kind === 'support' ? this.colors.support : this.colors.resistance;
          const x0 = Math.round(x * hr);
          const x1 = bitmapSize.width;
          const y0 = Math.round(top * vr);
          const y1 = Math.round(bottom * vr);
          if (z.nearest) {
            ctx.fillStyle = withAlpha(color, this.colors.light ? NEAREST_FILL * 0.8 : NEAREST_FILL);
            ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
          }
          ctx.save();
          ctx.strokeStyle = withAlpha(color, z.nearest ? 0.75 : 0.45);
          ctx.lineWidth = Math.max(1, Math.round(hr));
          ctx.setLineDash(z.kind === 'support' ? [] : [5 * hr, 4 * hr]);
          for (const y of [y0, y1]) {
            ctx.beginPath();
            ctx.moveTo(x0, y + 0.5);
            ctx.lineTo(x1, y + 0.5);
            ctx.stroke();
          }
          ctx.restore();
        }
      },
    );
  }

  private drawText(target: Target) {
    const p = this.p;
    if (!p) return;
    target.useBitmapCoordinateSpace(
      ({ context: ctx, horizontalPixelRatio: hr, verticalPixelRatio: vr, bitmapSize }) => {
        const width = bitmapSize.width / hr;
        const height = bitmapSize.height / vr;
        ctx.save();
        ctx.fillStyle = this.colors.ink;
        ctx.font = `400 ${10 * vr}px "IBM Plex Sans", system-ui, sans-serif`;
        // The word sits just above the band's top edge at its start, inside the plot.
        for (const { z, x, top } of this.boxes(width)) {
          ctx.textBaseline = 'bottom';
          ctx.textAlign = 'left';
          ctx.fillText(z.label, (Math.max(x, 0) + 4) * hr, Math.max(top - 2, 11) * vr);
        }
        const ex = this.extremes;
        if (ex) {
          ctx.textAlign = 'center';
          const place = (pt: { value: number; date: string; label: string }, above: boolean) => {
            const y = p.series.priceToCoordinate(pt.value);
            const xc = p.chart.timeScale().timeToCoordinate(pt.date as Time);
            if (y === null || xc === null) return;
            const half = ctx.measureText(pt.label).width / hr / 2 + 2;
            const xx = Math.min(Math.max(xc, half), width - half);
            ctx.textBaseline = above ? 'bottom' : 'top';
            const yy = above ? Math.max(y - 4, 11) : Math.min(y + 4, height - 11);
            ctx.fillText(pt.label, xx * hr, yy * vr);
          };
          place(ex.high, true);
          place(ex.low, false);
        }
        ctx.restore();
      },
    );
  }
}
