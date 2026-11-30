import type { Obs } from '@marsad/core';
import { Num } from '../ui/kit';
import { t } from '../../strings';
import { regimeCards } from '../../strings/regimeCards';

/**
 * A history chart for the detail pages (ADR 0060): one or more stored series over the same dates, each with its own
 * line style as well as its colour (solid, dashed, dotted), an optional threshold line, the first and last date and
 * the range on the axes. The table under it is the chart's text alternative: the last values of every series.
 */
export interface HistorySeries {
  label: string;
  points: readonly Obs[];
  tone: 'up' | 'down' | 'ink' | 'warn';
  dash?: 'solid' | 'dashed' | 'dotted';
  digits?: number;
}

const COLOR = {
  up: 'var(--color-up)',
  down: 'var(--color-down)',
  ink: 'var(--color-ink2)',
  warn: 'var(--color-warn)',
} as const;
const DASH = { solid: undefined, dashed: '6 4', dotted: '2 3' } as const;

export function HistoryChart({
  id,
  title,
  series,
  threshold,
  rows = 10,
}: {
  id: string;
  title: string;
  series: readonly HistorySeries[];
  threshold?: { value: number; label: string };
  /** How many of the newest dates the table lists. */
  rows?: number;
}) {
  const c = regimeCards;
  const shown = series.filter((s) => s.points.length > 1);
  if (shown.length === 0) return <p className="text-sm text-ink3">{c.unavailable}</p>;
  const all = shown.flatMap((s) => s.points.map((p) => p.value));
  if (threshold) all.push(threshold.value);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const dates = [...new Set(shown.flatMap((s) => s.points.map((p) => p.date)))].sort();
  const first = dates[0] as string;
  const last = dates.at(-1) as string;
  const t0 = Date.parse(first);
  const t1 = Date.parse(last) || t0 + 1;
  const W = 800;
  const H = 240;
  const x = (d: string) => ((Date.parse(d) - t0) / Math.max(1, t1 - t0)) * W;
  const y = (v: number) => 8 + (1 - (v - lo) / span) * (H - 16);
  const path = (pts: readonly Obs[]) =>
    pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
  const digits = shown[0]?.digits ?? 2;
  const tableDates = dates.slice(-rows).reverse();
  const valueOn = (s: HistorySeries, d: string) => s.points.find((p) => p.date === d)?.value;
  return (
    <figure aria-labelledby={`${id}-cap`} className="flex flex-col gap-2">
      <figcaption
        id={`${id}-cap`}
        className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink2"
      >
        <span className="font-semibold text-ink">{title}</span>
        {shown.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <svg aria-hidden="true" width="22" height="6">
              <line
                x1="0"
                y1="3"
                x2="22"
                y2="3"
                stroke={COLOR[s.tone]}
                strokeWidth="2"
                strokeDasharray={DASH[s.dash ?? 'solid']}
              />
            </svg>
            {s.label}
          </span>
        ))}
        {threshold && <span className="text-ink3">{threshold.label}</span>}
      </figcaption>
      <div dir="ltr" className="relative h-60 rounded-md bg-elev">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 size-full"
        >
          <path
            d={`M0 ${H / 4}H${W}M0 ${H / 2}H${W}M0 ${(3 * H) / 4}H${W}`}
            stroke="var(--color-line)"
            vectorEffect="non-scaling-stroke"
          />
          {threshold && (
            <path
              d={`M0 ${y(threshold.value).toFixed(1)}H${W}`}
              stroke="var(--color-ink3)"
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {shown.map((s) => (
            <path
              key={s.label}
              d={path(s.points)}
              fill="none"
              stroke={COLOR[s.tone]}
              strokeWidth="1.6"
              strokeDasharray={DASH[s.dash ?? 'solid']}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        <span className="pointer-events-none absolute end-2 top-1 text-[11px] text-ink3">
          <Num>{hi.toFixed(digits)}</Num>
        </span>
        <span className="pointer-events-none absolute end-2 bottom-5 text-[11px] text-ink3">
          <Num>{lo.toFixed(digits)}</Num>
        </span>
        <span className="pointer-events-none absolute start-2 bottom-1 text-[11px] text-ink3">
          {first}
        </span>
        <span className="pointer-events-none absolute end-2 bottom-1 text-[11px] text-ink3">
          {last}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table aria-label={c.historyTable(title)} className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="text-ink3">
              <th scope="col" className="border-b border-line py-1 pe-3 text-start font-medium">
                {c.colDate}
              </th>
              {shown.map((s) => (
                <th
                  key={s.label}
                  scope="col"
                  className="border-b border-line py-1 ps-3 text-end font-medium"
                >
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tableDates.map((d) => (
              <tr key={d}>
                <th
                  scope="row"
                  className="border-b border-line py-1 pe-3 text-start font-normal text-ink2"
                >
                  {d}
                </th>
                {shown.map((s) => {
                  const v = valueOn(s, d);
                  return (
                    <td
                      key={s.label}
                      className="border-b border-line py-1 ps-3 text-end text-ink tabular-nums"
                    >
                      {v === undefined ? '' : v.toFixed(s.digits ?? digits)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
