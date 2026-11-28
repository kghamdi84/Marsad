import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { DailyBar } from '@marsad/core';
import { barCell, sparkPath } from '../../lib/strip';
import type { WatchData } from '../../lib/watch';
import { weekdayDayMonth } from '../../lib/dates';
import { useHomeWatch } from '../shell/prefs';

/** The handoff's hover delay before the preview opens. */
export const HOVER_MS = 350;
const WIDTH = 224;

/** The stored bars for a ticker already in the query cache (Watch or the strip); never a new request. */
function cachedBars(
  get: (key: readonly unknown[]) => unknown,
  ticker: string,
): readonly DailyBar[] | undefined {
  for (const key of [['watch'], ['strip']]) {
    const d = get(key) as Pick<WatchData, 'bars'> | undefined;
    const bars = d?.bars?.[ticker];
    if (bars && bars.length > 0) return bars;
  }
  return undefined;
}

/**
 * The hover preview of the handoff: after 350 ms over a ticker chip with a mouse, a small card with the last
 * stored close, its change, a 20-session sparkline and the as-of date. Touch and keyboard users open quick look
 * with the chip itself, so the preview is extra and never the only way to the numbers.
 */
export function HoverPreview({ ticker, children }: { ticker: string; children: ReactNode }) {
  const hw = useHomeWatch();
  const qc = useQueryClient();
  const id = useId();
  const timer = useRef<number | undefined>(undefined);
  const host = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ top: number; start: number } | null>(null);
  const open = at !== null;
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const enter = () => {
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = host.current?.getBoundingClientRect();
      if (!r) return;
      // Fixed to the viewport and rendered on the body, so a scrolling panel never clips it. The start edge follows
      // the page direction; the card stays inside the window.
      const rtl = document.documentElement.dir === 'rtl';
      const edge = rtl ? window.innerWidth - r.right : r.left;
      setAt({
        top: r.bottom + 6,
        start: Math.max(8, Math.min(edge, window.innerWidth - WIDTH - 8)),
      });
    }, HOVER_MS);
  };
  const leave = () => {
    window.clearTimeout(timer.current);
    setAt(null);
  };
  const cell = open
    ? barCell(
        ticker,
        cachedBars((k) => qc.getQueryData(k), ticker),
      )
    : null;
  const tone = cell?.dir === 'up' ? 'text-up' : cell?.dir === 'down' ? 'text-down' : 'text-ink2';
  return (
    <span
      ref={host}
      className="inline-flex"
      onMouseEnter={enter}
      onMouseLeave={leave}
      onMouseDownCapture={leave}
      aria-describedby={open ? id : undefined}
    >
      {children}
      {cell &&
        at &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            style={{ top: at.top, insetInlineStart: at.start, width: WIDTH }}
            className="pointer-events-none fixed z-[90] flex flex-col gap-1 rounded-md border border-line-strong bg-elev p-2.5 text-[11px] leading-snug font-normal whitespace-normal text-ink2 shadow-lg"
          >
            <span className="text-[13px] font-semibold text-ink">{ticker}</span>
            {cell.price === null ? (
              <span>{hw.preview.unavailable}</span>
            ) : (
              <>
                <span className="flex items-baseline justify-between gap-2">
                  <span>{hw.preview.lastClose}</span>
                  <span dir="ltr" className="font-semibold text-ink tabular-nums">
                    {cell.price}
                  </span>
                </span>
                {cell.change && (
                  <span dir="ltr" className={`self-end font-semibold tabular-nums ${tone}`}>
                    {cell.change}
                  </span>
                )}
                {cell.spark.length > 1 && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 200 32"
                    preserveAspectRatio="none"
                    className={`h-8 w-full ${tone}`}
                  >
                    <path
                      d={sparkPath(cell.spark, 200, 32, 2)}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.5}
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                )}
                {cell.asOf && (
                  <span className="text-ink3">{hw.preview.asOf(weekdayDayMonth(cell.asOf))}</span>
                )}
              </>
            )}
            <span className="text-ink3">{hw.preview.open}</span>
          </span>,
          document.body,
        )}
    </span>
  );
}
