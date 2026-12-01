import { useEffect, useState, type ReactNode } from 'react';
import { t } from '../strings';
import { Tr } from '../lib/display';

/** Cards (ADR 0062, after Webull's iPad layout): 16 px radius, 16 px padding, no border and no shadow. */
export const cardClass = 'flex min-w-0 flex-col gap-3 rounded-2xl bg-surface p-4';

/**
 * A titled page card (the redesign's PageCard): a 36 px title bar with a line under it, the note or control on the
 * end side, then the body. The title labels the region for assistive technology.
 */
export function Card({
  id,
  title,
  subtitle,
  aside,
  className = '',
  children,
}: {
  id: string;
  title: string;
  subtitle?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex min-w-0 flex-col rounded-2xl bg-surface ${className}`}
    >
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 pt-3 ps-4 pe-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 id={id} className="text-[17px] leading-[1.35] font-semibold text-ink">
            <Tr text={title} />
          </h2>
          {subtitle && <p className="text-xs leading-[1.4] text-ink3">{subtitle}</p>}
        </div>
        {aside}
      </div>
      <div className="flex min-w-0 flex-col gap-3 px-4 pt-2 pb-4 text-[14px] leading-normal">
        {children}
      </div>
    </section>
  );
}

/** Full tables, rules and sources: one tap away, never dropped. */
export function Details({ children }: { children: ReactNode }) {
  return (
    <details className="group rounded-xl bg-elev">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-up select-none">
        {t.common.showDetails}
      </summary>
      <div className="flex flex-col gap-3 p-3">{children}</div>
    </details>
  );
}

export function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-elev px-3 py-2.5">
      <span className="truncate text-[11px] text-ink3">{label}</span>
      <span className="truncate text-sm font-semibold text-ink tabular-nums">{value}</span>
      {note && <span className="text-[11px] text-ink2">{note}</span>}
    </div>
  );
}

/** A segmented control: one choice of a few, each a 44-point button with its pressed state announced. */
export function Segmented<K extends string>({
  label,
  options,
  value,
  onChange,
  stretch = false,
}: {
  label: string;
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  /** Fill the width with equal segments (phones). */
  stretch?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`${stretch ? 'grid auto-cols-fr grid-flow-col' : 'inline-flex max-w-full flex-wrap self-start'} gap-0.5 rounded-full bg-elev p-0.5`}
    >
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={o.key === value}
          onClick={() => onChange(o.key)}
          className={`min-h-7 min-w-8 rounded-full px-3 text-xs font-semibold whitespace-nowrap pointer-coarse:min-h-11 pointer-coarse:text-[13px] ${
            o.key === value ? 'bg-accent-soft text-accent' : 'text-ink3 hover:text-ink'
          }`}
        >
          <Tr text={o.label} />
        </button>
      ))}
    </div>
  );
}

/**
 * A small line chart of the last values (aria-hidden: the numbers beside it carry the meaning). Draws nothing
 * with fewer than two points.
 */
export function Sparkline({
  values,
  className = 'text-muted',
  height = 24,
}: {
  values: readonly number[];
  className?: string;
  height?: number;
}) {
  if (values.length < 2) return <span aria-hidden="true" style={{ height }} />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * 100).toFixed(2)},${(22 - ((v - lo) / span) * 20).toFixed(2)}`,
    )
    .join(' ');
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      className={`w-full ${className}`}
      style={{ height }}
    >
      <polyline
        points={pts}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** A box that scrolls sideways (a wide table on a narrow screen): reachable by keyboard and named (WCAG 2.1.1). */
export function ScrollX({
  label,
  className = '',
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className={`overflow-x-auto focus:outline focus:outline-focus ${className}`}
    >
      {children}
    </div>
  );
}

/** Pulsing placeholder cards while a page's data first loads; the text says Loading for screen readers. */
export function SkeletonCards({ heights = ['7rem', '11rem', '16rem'] }: { heights?: string[] }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">{t.loading}</span>
      {heights.map((h, i) => (
        <div
          key={i}
          aria-hidden="true"
          style={{ height: h }}
          className="flex animate-pulse flex-col gap-2.5 rounded-2xl bg-surface p-4 motion-reduce:animate-none tablet:rounded-xl"
        >
          <span className="h-3 w-2/5 rounded-md bg-muted/15" />
          <span className="h-5 w-3/5 rounded-md bg-muted/10" />
        </div>
      ))}
    </div>
  );
}

/** True at 760 px and wider (the tablet and desktop layout); follows rotation and window resizes. */
export function useWide(): boolean {
  const query = '(min-width: 47.5rem)';
  const [wide, setWide] = useState(() =>
    typeof window === 'undefined' ? true : window.matchMedia(query).matches,
  );
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

/** A choice remembered in this browser only; storage can be missing or blocked, so every access is guarded. */
export function useRemembered<K extends string>(key: string, allowed: readonly K[], fallback: K) {
  const [v, setV] = useState<K>(() => {
    try {
      const s = localStorage.getItem(key);
      return s && (allowed as readonly string[]).includes(s) ? (s as K) : fallback;
    } catch {
      return fallback;
    }
  });
  const set = (k: K) => {
    setV(k);
    try {
      localStorage.setItem(key, k);
    } catch {
      // Not remembered; the choice still applies to this visit.
    }
  };
  return [v, set] as const;
}

type TabVariant = 'row' | 'pill' | 'header';
const TAB_LIST: Record<TabVariant, string> = {
  row: 'flex flex-wrap gap-1.5 pb-1',
  /** The design's phone tab bar: a rounded track (3 px padding, surface) with the selected tab on raised. */
  pill: 'flex overflow-x-auto rounded-xl bg-surface p-[3px] [scrollbar-width:none]',
  /** Header tabs (ADR 0062, Webull's secondary tabs): free-standing pills, scrolling sideways on narrow screens. */
  header: 'flex max-w-full gap-1 self-start overflow-x-auto [scrollbar-width:none]',
};
const TAB_BUTTON: Record<TabVariant, (on: boolean) => string> = {
  row: (on) =>
    `min-h-8 flex-none rounded-full px-3 text-[13px] font-semibold whitespace-nowrap pointer-coarse:min-h-11 pointer-coarse:text-[13px] ${
      on ? 'bg-accent-soft text-accent' : 'text-ink3 hover:text-ink'
    }`,
  pill: (on) =>
    `min-h-11 flex-[1_0_auto] rounded-[9px] px-2.5 text-[0.8125rem] font-semibold whitespace-nowrap ${
      on ? 'bg-accent-soft text-accent' : 'text-ink3'
    }`,
  header: (on) =>
    `min-h-9 flex-none rounded-full px-4 text-[15px] font-medium whitespace-nowrap pointer-coarse:min-h-11 ${
      on ? 'bg-elev text-accent' : 'text-ink3 hover:text-ink'
    }`,
};

/**
 * The tab row of accessible tabs: arrow keys move between tabs. Pair it with `TabPanel` (same `idPrefix`) when
 * the row sits away from its panel, as in a page header; `Tabs` keeps both together.
 */
export function TabList<K extends string>({
  label,
  idPrefix,
  options,
  value,
  onChange,
  variant = 'row',
}: {
  label: string;
  idPrefix: string;
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  variant?: TabVariant;
}) {
  const move = (dir: number) => {
    const i = options.findIndex((o) => o.key === value);
    const next = options[(i + dir + options.length) % options.length];
    if (!next) return;
    onChange(next.key);
    document.getElementById(`${idPrefix}-tab-${next.key}`)?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className={TAB_LIST[variant]}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') move(1);
        if (e.key === 'ArrowLeft') move(-1);
      }}
    >
      {options.map((o) => (
        <button
          key={o.key}
          id={`${idPrefix}-tab-${o.key}`}
          type="button"
          role="tab"
          aria-selected={o.key === value}
          aria-controls={`${idPrefix}-panel-${o.key}`}
          tabIndex={o.key === value ? 0 : -1}
          onClick={() => onChange(o.key)}
          className={TAB_BUTTON[variant](o.key === value)}
        >
          <Tr text={o.label} />
        </button>
      ))}
    </div>
  );
}

/** The panel of the selected tab, labelled by its tab in the `TabList` with the same `idPrefix`. */
export function TabPanel({
  idPrefix,
  value,
  className = 'flex flex-col gap-4',
  children,
}: {
  idPrefix: string;
  value: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      id={`${idPrefix}-panel-${value}`}
      role="tabpanel"
      aria-labelledby={`${idPrefix}-tab-${value}`}
      className={className}
    >
      {children}
    </div>
  );
}

/** Accessible tabs: one panel at a time, arrow keys move between tabs, the tab row scrolls on narrow screens. */
export function Tabs<K extends string>({
  label,
  idPrefix,
  options,
  value,
  onChange,
  children,
  pill = false,
}: {
  label: string;
  idPrefix: string;
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
  children: ReactNode;
  /** The design's phone tab bar: a rounded track (3 px padding, surface) with the selected tab on raised. */
  pill?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <TabList
        label={label}
        idPrefix={idPrefix}
        options={options}
        value={value}
        onChange={onChange}
        variant={pill ? 'pill' : 'row'}
      />
      <TabPanel idPrefix={idPrefix} value={value}>
        {children}
      </TabPanel>
    </div>
  );
}
