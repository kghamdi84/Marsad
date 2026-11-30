import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
  Time,
} from 'lightweight-charts';

/**
 * Support and resistance zones (levels-2, ADR 0060), drawn behind the candles by a Lightweight Charts series
 * primitive. The pattern carries the meaning with the words, and colour is the third signal:
 * - support: a solid soft fill with solid edges;
 * - resistance: a diagonal hatch with dashed edges.
 * Strength is the touch count, written in the pill and shown as fill opacity in three steps (2, 3 to 4, 5 or more).
 * Each zone has a pill at the chart's end edge ("R1 · 3 touches · ▲ +4.2%"); the nearest level on each side (R1,
 * S1) has a bolder pill. Pills are moved apart so they never overlap.
 */
export interface ChartZone {
  kind: 'support' | 'resistance';
  low: number;
  high: number;
  /** The first touch (a bar date); the zone runs from it to the right edge. */
  from: string;
  touches: number;
  /** The pill text. */
  label: string;
  nearest: boolean;
}

export interface ZoneColors {
  support: string;
  resistance: string;
  ink: string;
  elev: string;
  /** Daylight draws lighter fills than the dark themes. */
  light: boolean;
}

type Target = Parameters<IPrimitivePaneRenderer['draw']>[0];

/** Fill opacity by strength: 2 touches, 3 to 4, 5 or more (Daylight a little lighter). */
export function zoneAlpha(touches: number, light: boolean): number {
  const step = touches >= 5 ? 2 : touches >= 3 ? 1 : 0;
  return (light ? [0.08, 0.12, 0.18] : [0.1, 0.16, 0.24])[step] as number;
}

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
    private readonly colors: ZoneColors,
  ) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target) => this.drawPills(target),
      drawBackground: (target) => this.drawZones(target),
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

  /** Zones as pixel boxes in media coordinates; a zone off the price scale is left out. */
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
      // At least 3 points tall, so a zone of equal pivots still shows.
      const mid = (yHigh + yLow) / 2;
      const half = Math.max(Math.abs(yLow - yHigh) / 2, 1.5);
      out.push({ z, x, top: mid - half, bottom: mid + half });
    }
    return out;
  }

  private drawZones(target: Target) {
    target.useBitmapCoordinateSpace(
      ({ context: ctx, horizontalPixelRatio: hr, verticalPixelRatio: vr, bitmapSize }) => {
        const width = bitmapSize.width / hr;
        for (const { z, x, top, bottom } of this.boxes(width)) {
          const color = z.kind === 'support' ? this.colors.support : this.colors.resistance;
          const x0 = Math.round(x * hr);
          const x1 = bitmapSize.width;
          const y0 = Math.round(top * vr);
          const y1 = Math.round(bottom * vr);
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, y0, x1 - x0, y1 - y0);
          ctx.clip();
          if (z.kind === 'support') {
            ctx.fillStyle = withAlpha(color, zoneAlpha(z.touches, this.colors.light));
            ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
          } else {
            // A faint fill under a 45-degree hatch, 6 points apart.
            ctx.fillStyle = withAlpha(color, zoneAlpha(z.touches, this.colors.light) / 2);
            ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
            ctx.strokeStyle = withAlpha(color, this.colors.light ? 0.3 : 0.35);
            ctx.lineWidth = Math.max(1, Math.round(hr));
            const step = 6 * hr;
            for (let k = x0 - (y1 - y0); k < x1; k += step) {
              ctx.beginPath();
              ctx.moveTo(k, y1);
              ctx.lineTo(k + (y1 - y0), y0);
              ctx.stroke();
            }
          }
          ctx.restore();
          // Edges: solid for support, dashed for resistance.
          ctx.save();
          ctx.strokeStyle = withAlpha(color, 0.9);
          ctx.lineWidth = Math.max(1, Math.round(hr));
          ctx.setLineDash(z.kind === 'support' ? [] : [4 * hr, 3 * hr]);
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

  private drawPills(target: Target) {
    target.useBitmapCoordinateSpace(
      ({ context: ctx, horizontalPixelRatio: hr, verticalPixelRatio: vr, bitmapSize }) => {
        const width = bitmapSize.width / hr;
        const pills = this.boxes(width)
          .map((b) => ({ ...b, y: (b.top + b.bottom) / 2 }))
          .sort((a, b) => a.y - b.y);
        const h = 18;
        let lastBottom = -Infinity;
        for (const pill of pills) {
          const color = pill.z.kind === 'support' ? this.colors.support : this.colors.resistance;
          ctx.font = `${pill.z.nearest ? 600 : 400} ${11 * vr}px "IBM Plex Sans", system-ui, sans-serif`;
          const textW = ctx.measureText(pill.z.label).width / hr;
          const w = textW + 12;
          // Moved down when it would overlap the pill above.
          const top = Math.max(pill.y - h / 2, lastBottom + 2);
          lastBottom = top + h;
          const x = width - w - 4;
          ctx.save();
          ctx.fillStyle = this.colors.elev;
          ctx.strokeStyle = color;
          ctx.lineWidth = (pill.z.nearest ? 2 : 1) * hr;
          ctx.beginPath();
          ctx.roundRect(x * hr, top * vr, w * hr, h * vr, 4 * hr);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = this.colors.ink;
          ctx.textBaseline = 'middle';
          ctx.fillText(pill.z.label, (x + 6) * hr, (top + h / 2) * vr);
          ctx.restore();
        }
      },
    );
  }
}
