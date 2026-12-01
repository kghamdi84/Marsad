import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { Activity, RefreshCw } from 'lucide-react';
import {
  DEFAULT_LOCAL_ZONE,
  US_EASTERN,
  dualClock,
  etDate,
  evaluateFreshness,
  formatClock,
  nextRegularOpen,
  type MarketCalendar,
  type SessionInfo,
} from '@marsad/core';
import { QuickLookProvider, useQuickLook } from './QuickLook';
import { loadPulse, viewPulse, type PulseView } from '../lib/pulse';
import { loadStrip, loadWatch } from '../lib/watch';
import { countRecentAlerts } from '../lib/alerts';
import { stripAsOf, stripCells, withDelayed } from '../lib/strip';
import { supabase } from '../lib/supabase';
import { t } from '../strings';
import { zoneName } from './Clock';
import { isDarkTheme, toggledTheme, useDisplay, useShellText } from '../lib/display';
import { Sheet } from './Sheet';
import { SideMenu } from './shell/SideMenu';
import { Dock } from './shell/Dock';
import { TopBar, type SessionChip } from './shell/TopBar';
import { TickerStrip, type FreshChip } from './shell/TickerStrip';
import { CommandPalette, type PaletteItem } from './shell/CommandPalette';
import { useShellShortcuts } from './shell/shortcuts';
import { ALL_MENU, activeKey } from './shell/menu';
import {
  PHONE_MAX,
  localFresh,
  useCoarsePointer,
  useDensity,
  useHome,
  useMenuState,
  useViewportWidth,
} from './shell/prefs';

export { LogoMark } from './shell/LogoMark';

const s = t.shell;

function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function sessionLabel(x: SessionInfo): string {
  const m = s.market;
  if (!x.calendarCovered) return m.uncovered;
  switch (x.state) {
    case 'regular':
      return x.earlyClose ? m.earlyClose : m.regular;
    case 'pre-market':
      return m.preMarket;
    case 'after-hours':
      return m.afterHours;
    case 'closed':
      return x.holidayName ? m.holiday(x.holidayName) : m.closed;
  }
}

interface Health {
  label: string;
  /** True when the label is a count of sources that need a look (shown as text on phones). */
  count?: boolean;
  /** Dot and text colour classes; the label always says the state in words. */
  dot: string;
  text: string;
}

function healthOf(v: PulseView | null, sources: number, failed: boolean): Health {
  if (failed || !v) return { label: s.healthUnknown, dot: 'bg-faint', text: 'text-muted' };
  if (sources === 0) return { label: s.noSources, dot: 'bg-faint', text: 'text-muted' };
  if (v.stale.length > 0)
    return { label: s.stale(v.stale.length), dot: 'bg-warn', text: 'text-warn', count: true };
  if (v.unchecked.length > 0)
    return {
      label: s.unchecked(v.unchecked.length),
      dot: 'bg-faint',
      text: 'text-muted',
      count: true,
    };
  return { label: s.fresh, dot: 'bg-up', text: 'text-fg' };
}

/** The market chip and the freshness dot: what the market is doing and whether the data can be trusted. */
function usePulse() {
  const q = useQuery({ queryKey: ['pulse'], queryFn: loadPulse, refetchInterval: 60_000 });
  const now = useNow();
  const view = q.data ? viewPulse(q.data, now) : null;
  const market = view ? sessionLabel(view.session) : s.market.unknown;
  const tone = !view?.session.calendarCovered
    ? 'bg-faint/15 text-muted'
    : view.session.state === 'regular'
      ? 'bg-up/15 text-up'
      : 'bg-warn/15 text-warn';
  const health = healthOf(view, q.data?.sources.length ?? 0, q.isError);
  return { q, now, view, market, tone, health };
}

type PullPhase = 'idle' | 'pulling' | 'armed' | 'refreshing' | 'done';
const PULL_ARM = 72;

/**
 * Pull to refresh on phones: a downward drag from the top of the page refetches every query on screen. Home
 * Screen apps have no browser reload, so this is the way to fetch fresh data there.
 */
function usePullToRefresh(onRefresh: () => Promise<unknown>) {
  const [phase, setPhase] = useState<PullPhase>('idle');
  const [doneAt, setDoneAt] = useState<Date | null>(null);
  const refresh = useRef(onRefresh);
  useEffect(() => {
    refresh.current = onRefresh;
  });
  useEffect(() => {
    let startY: number | null = null;
    let armed = false;
    let busy = false;
    let hide: ReturnType<typeof setTimeout> | undefined;
    const phone = () => window.matchMedia('(max-width: 699.98px)').matches;
    const onStart = (e: TouchEvent) => {
      const target = e.target as Element | null;
      if (busy || window.scrollY > 0 || e.touches.length !== 1 || !phone()) return;
      if (target?.closest('dialog')) return;
      startY = e.touches[0]?.clientY ?? null;
      armed = false;
    };
    const onMove = (e: TouchEvent) => {
      if (startY === null) return;
      const dy = (e.touches[0]?.clientY ?? startY) - startY;
      if (dy <= 8 || window.scrollY > 0) {
        setPhase('idle');
        armed = false;
        return;
      }
      armed = dy >= PULL_ARM;
      setPhase(armed ? 'armed' : 'pulling');
    };
    const onEnd = () => {
      if (startY === null) return;
      startY = null;
      if (!armed) {
        setPhase('idle');
        return;
      }
      armed = false;
      busy = true;
      setPhase('refreshing');
      void refresh.current().finally(() => {
        busy = false;
        setDoneAt(new Date());
        setPhase('done');
        clearTimeout(hide);
        hide = setTimeout(() => setPhase('idle'), 2500);
      });
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      clearTimeout(hide);
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, []);
  const text =
    phase === 'pulling'
      ? s.pull.idle
      : phase === 'armed'
        ? s.pull.release
        : phase === 'refreshing'
          ? s.pull.refreshing
          : phase === 'done' && doneAt
            ? s.pull.updated(dualClock(doneAt, DEFAULT_LOCAL_ZONE).et)
            : '';
  return { phase, text };
}

function MarketSheetBody({
  view,
  calendar,
  now,
  health,
}: {
  view: PulseView | null;
  calendar: MarketCalendar | null;
  now: Date;
  health: Health;
}) {
  const { zone } = useDisplay();
  const c = dualClock(now, zone);
  const next = view?.session.calendarCovered && calendar ? nextRegularOpen(now, calendar) : null;
  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-0.5 rounded-xl bg-surface p-3.5">
          <span className="text-[0.8125rem] text-muted">{s.newYork}</span>
          <span className="text-[1.75rem] font-bold text-ink tabular-nums">{c.et}</span>
          <span className="text-[0.8125rem] text-muted">{etDate(now)}</span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-xl bg-surface p-3.5">
          <span className="text-[0.8125rem] text-muted">{zoneName(zone)}</span>
          <span className="text-[1.75rem] font-bold text-ink tabular-nums">{c.local}</span>
          <span className="text-[0.8125rem] text-muted">{etDate(now)}</span>
        </div>
      </div>
      <div className="flex flex-col gap-1 rounded-xl bg-surface p-3.5 text-[0.9375rem]">
        <span className="font-semibold text-ink">
          {view ? sessionLabel(view.session) : s.market.unknown}
        </span>
        {view && !view.session.calendarCovered && (
          <span className="text-muted">{s.uncoveredNote}</span>
        )}
        {next && (
          <span className="text-fg">
            {s.nextOpen(`${etDate(next)} ${dualClock(next, zone).label}`)}
          </span>
        )}
      </div>
      <SourceAttention view={view} health={health} />
    </div>
  );
}

function SourceAttention({ view, health }: { view: PulseView | null; health: Health }) {
  const stale = view?.stale ?? [];
  const unchecked = view?.unchecked ?? [];
  const n = stale.length + unchecked.length;
  return (
    <div className="flex flex-col gap-2.5">
      <span role="status" className={`text-[0.9375rem] ${n > 0 ? 'text-fg' : health.text}`}>
        {view ? s.attention(n) : health.label}
      </span>
      {stale.map((name) => (
        <div key={name} className="flex items-start gap-3 rounded-xl bg-surface p-3.5">
          <span className="rounded bg-warn/20 px-2 py-1 text-[0.8125rem] font-semibold text-warn">
            {s.badgeStale}
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="font-bold text-ink">{name}</span>
            <span className="text-[0.9375rem] text-fg">{s.staleTitle}</span>
          </span>
        </div>
      ))}
      {unchecked.map((name) => (
        <div key={name} className="flex items-start gap-3 rounded-xl bg-surface p-3.5">
          <span className="rounded bg-muted/15 px-2 py-1 text-[0.8125rem] font-semibold text-fg">
            {s.badgeUnchecked}
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="font-bold text-ink">{name}</span>
            <span className="text-[0.9375rem] text-muted">{s.uncheckedTitle}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

type HomeText = ReturnType<typeof useHome>;

/** The session chip: Pre, Open, After or Closed, a short note, and the time in ET and the second zone. */
function sessionChip(
  view: PulseView | null,
  calendar: MarketCalendar | null,
  now: Date,
  zone: string,
  h: HomeText,
  lang: 'en' | 'ar',
): SessionChip {
  const clock = dualClock(now, zone);
  const zoneLabel = zone === 'Asia/Riyadh' ? h.riyadh : zoneName(zone);
  const at = (d: Date | null) => (d ? formatClock(d, US_EASTERN) : '');
  const base = { et: clock.et, local: clock.local, zone: zoneLabel };
  const chip = (label: string, dot: string, note: string): SessionChip => ({
    ...base,
    label,
    dot,
    note,
    tip: h.session.tip(note, zoneLabel),
  });
  if (!view) return chip(h.session.unknown, 'bg-ink3', h.session.unknown);
  const x = view.session;
  if (!x.calendarCovered) return chip(h.session.unknown, 'bg-ink3', h.session.uncovered);
  switch (x.state) {
    case 'regular':
      return chip(
        h.session.open,
        'bg-up',
        x.earlyClose
          ? h.session.earlyClose(at(x.regularClose))
          : h.session.closesAt(at(x.regularClose)),
      );
    case 'pre-market':
      return chip(h.session.pre, 'bg-warn', h.session.opensAt(at(x.regularOpen)));
    case 'after-hours':
      return chip(h.session.after, 'bg-warn', h.session.afterTo(at(x.afterHoursEnd)));
    case 'closed': {
      const next = calendar ? nextRegularOpen(now, calendar) : null;
      const when = next
        ? `${new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en-GB', {
            timeZone: US_EASTERN,
            weekday: 'short',
            day: '2-digit',
            month: 'short',
          }).format(next)} ${at(next)}`
        : '';
      const note = x.holidayName
        ? h.session.holiday(x.holidayName)
        : when
          ? h.session.nextOpen(when)
          : '';
      return chip(h.session.closed, 'bg-ink3', note);
    }
  }
}

/**
 * The freshness of the strip's prices, judged by `@marsad/core` (`evaluateFreshness`): "Delayed 15 min" (or
 * "Market closed, last value 16:00 ET") while a current delayed snapshot is shown (ADR 0057), otherwise "End of
 * day, DATE" from the daily bars. Drawn neutral, never "Live" (handoff rule 1).
 */
function freshChip(
  asOf: string | null,
  calendar: MarketCalendar | null,
  now: Date,
  state: { loading: boolean; failed: boolean },
  h: HomeText,
  lang: 'en' | 'ar',
  delayed: { label: string; at: string } | null = null,
): FreshChip {
  const tail = `${h.fresh.tipFilings}|${h.fresh.tipHalts}`;
  if (state.loading || (!calendar && !state.failed))
    return { label: h.fresh.checking, tone: 'neutral', tip: h.fresh.checking };
  // A delayed snapshot price is on the strip (ADR 0057): core already called it current, with its own words.
  if (delayed && !state.failed) {
    const label = localFresh(delayed.label, lang);
    return {
      label,
      tone: 'neutral',
      tip: `${h.fresh.tipPrices(label)}|${h.fresh.tipDelayed}|${tail}`,
    };
  }
  if (state.failed || !asOf || !calendar)
    return { label: h.fresh.unavailable, tone: 'crit', tip: `${h.fresh.tipNone}|${tail}` };
  const f = evaluateFreshness({
    asOf: new Date(`${asOf}T21:00:00Z`),
    now,
    planTier: 'end-of-day',
    calendar,
  });
  // Without a loaded calendar core says only "End of day"; the date is always shown with it.
  const label = localFresh(f.label === 'End of day' ? `End of day, ${asOf}` : f.label, lang);
  const tone = f.state === 'stale' ? 'warn' : f.state === 'unavailable' ? 'crit' : 'neutral';
  return { label, tone, tip: `${h.fresh.tipPrices(label)}|${h.fresh.lastClose(asOf)}|${tail}` };
}

/**
 * The app shell of the home redesign (Claude Design handoff, 2026-11-28): a left menu (220 px, 56 px as icons,
 * a drawer under 700 px), a top bar with the session and freshness chips, the ticker strip, the command palette
 * and the shortcuts. No top navigation and no bottom tab bar.
 */
export function Shell() {
  return (
    <QuickLookProvider>
      <ShellFrame />
    </QuickLookProvider>
  );
}

function ShellFrame() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const openQuickLook = useQuickLook();
  const h = useHome();
  const text = useShellText();
  const display = useDisplay();
  const { zone, lang } = display;
  const width = useViewportWidth();
  const coarse = useCoarsePointer();
  const phone = width < PHONE_MAX;
  // Touch screens (Khaled's iPad) and phones get the floating tab bar instead of the side menu (ADR 0062).
  const dock = phone || coarse;
  const menu = useMenuState(width);
  const [density, setDensity] = useDensity();
  const [drawerWanted, setDrawer] = useState(false);
  // The drawer exists only with the tab bar; widening the window closes it without an effect.
  const drawer = drawerWanted && dock;
  const [palette, setPalette] = useState(false);
  const [sheet, setSheet] = useState(false);
  const { q, now, view, health } = usePulse();
  const pull = usePullToRefresh(() => qc.refetchQueries({ type: 'active' }));
  const location = useRouterState({ select: (r) => r.location });
  // Watch reads everything the strip needs in its own query; other pages read only the strip's few rows.
  const onWatch = location.pathname === '/';
  // A company page lays out its own rails edge to edge (ADR 0062).
  const isCompany = location.pathname.startsWith('/study/');
  const full = useQuery({ queryKey: ['watch'], queryFn: loadWatch, enabled: onWatch });
  const light = useQuery({ queryKey: ['strip'], queryFn: loadStrip, enabled: !onWatch });
  const watch = onWatch ? full : light;
  const alertsQ = useQuery({
    queryKey: ['alerts-recent'],
    queryFn: () => countRecentAlerts(),
    refetchInterval: 60_000,
  });
  const alerts = alertsQ.data ?? 0;
  const view_ = (location.search as { view?: unknown }).view;
  const active = activeKey(location.pathname, typeof view_ === 'string' ? view_ : undefined);
  const calendar = q.data?.calendar ?? null;
  const cells = useMemo(
    () => (watch.data ? withDelayed(stripCells(watch.data), watch.data.quotes, now, calendar) : []),
    [watch.data, now, calendar],
  );
  const fresh = freshChip(
    stripAsOf(cells),
    calendar,
    now,
    { loading: watch.isPending, failed: watch.isError },
    h,
    lang,
    cells.find((c) => c.delayed)?.delayed ?? null,
  );
  const session = sessionChip(view, calendar, now, zone, h, lang);
  const signOut = useCallback(() => void supabase?.auth.signOut(), []);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!drawer) return;
    drawerRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);

  const go = useCallback(
    (letter: string) => {
      const m = ALL_MENU.find((x) => x.g === letter);
      if (!m) return false;
      void navigate({ to: m.to, search: m.view ? { view: m.view } : {} });
      return true;
    },
    [navigate],
  );
  useShellShortcuts({
    palette: () => setPalette(true),
    go,
    toggleMenu: () => {
      if (!menu.forced) menu.toggle();
    },
  });

  const items = useMemo<PaletteItem[]>(() => {
    const pages: PaletteItem[] = ALL_MENU.map((m) => ({
      id: `p:${m.key}`,
      group: 'pages',
      label: h.menu[m.key],
      hint: `g ${m.g}`,
      run: () => void navigate({ to: m.to, search: m.view ? { view: m.view } : {} }),
    }));
    const tickers: PaletteItem[] = (watch.data?.tickers ?? []).map((tk) => ({
      id: `t:${tk}`,
      group: 'tickers',
      label: h.palette.openTicker(tk),
      run: () => openQuickLook(tk),
    }));
    const actions: PaletteItem[] = [
      {
        id: 'a:theme',
        group: 'actions',
        label: isDarkTheme(display.theme) ? h.lightTheme : h.darkTheme,
        run: () => display.set({ theme: toggledTheme(display) }),
      },
      {
        id: 'a:lang',
        group: 'actions',
        label: h.language,
        run: () => display.set({ lang: lang === 'ar' ? 'en' : 'ar' }),
      },
      ...(menu.forced
        ? []
        : [
            {
              id: 'a:menu',
              group: 'actions' as const,
              label: menu.expanded ? h.collapseMenu : h.expandMenu,
              hint: '[',
              run: menu.toggle,
            },
          ]),
      ...(coarse
        ? []
        : [
            {
              id: 'a:density',
              group: 'actions' as const,
              label: density === 'compact' ? h.comfortable : h.compact,
              run: () => setDensity(density === 'compact' ? 'comfortable' : 'compact'),
            },
          ]),
      { id: 'a:signout', group: 'actions', label: h.signOut, run: signOut },
    ];
    return [...tickers, ...pages, ...actions];
  }, [
    h,
    watch.data,
    navigate,
    openQuickLook,
    display,
    lang,
    menu,
    coarse,
    density,
    setDensity,
    signOut,
  ]);
  const adhoc = useCallback(
    (tk: string): PaletteItem[] => [
      {
        id: `q:${tk}`,
        group: 'tickers',
        label: h.palette.openTicker(tk),
        run: () => openQuickLook(tk),
      },
      {
        id: `s:${tk}`,
        group: 'tickers',
        label: h.palette.studyTicker(tk),
        run: () => void navigate({ to: '/study/$ticker', params: { ticker: tk } }),
      },
    ],
    [h, openQuickLook, navigate],
  );

  const clock = dualClock(now, zone);
  const isWatch = location.pathname === '/';
  return (
    <div className="flex min-h-dvh">
      {!dock && (
        <div className="sticky top-0 h-dvh flex-none">
          <SideMenu
            expanded={menu.expanded}
            active={active}
            alerts={alerts}
            canCollapse={!menu.forced}
            onToggle={menu.toggle}
          />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-40 bg-canvas pt-[env(safe-area-inset-top)]">
          <TopBar
            phone={phone}
            menuButton={!dock}
            wide={width >= 1180}
            coarse={coarse}
            session={session}
            fresh={fresh}
            attention={health.count ? health.label : null}
            alerts={alerts}
            density={density}
            onDensity={setDensity}
            onOpenMenu={() => setDrawer(true)}
            menuOpen={drawer}
            onSearch={() => setPalette(true)}
            onSession={() => setSheet(true)}
            onSignOut={signOut}
          />
          {/* A company page's rails carry the quote and the watchlist on wide screens (ADR 0062). */}
          {!(isCompany && width >= 1100) && (
            <TickerStrip cells={cells} fresh={fresh} loading={watch.isPending} />
          )}
        </div>
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+6rem)] z-30 flex justify-center"
        >
          {pull.phase !== 'idle' && (
            <span className="flex items-center gap-2 rounded-full bg-raised px-3.5 py-2 text-[0.8125rem] text-fg shadow-lg">
              <RefreshCw
                aria-hidden="true"
                size={16}
                className={
                  pull.phase === 'refreshing' ? 'animate-spin motion-reduce:animate-none' : ''
                }
              />
              {pull.text}
            </span>
          )}
        </div>
        <main
          className={`w-full flex-1 ${dock ? 'min-h-dvh pb-28' : 'pb-[calc(env(safe-area-inset-bottom)+1.5rem)]'} ${
            isWatch ? 'p-3' : isCompany ? '' : 'mx-auto max-w-[1280px] p-4 tablet:p-6'
          }`}
        >
          <Outlet />
        </main>
        <footer
          className={`flex w-full flex-wrap items-center justify-between gap-2 border-t border-line px-4 pt-3 text-xs text-ink3 ${
            dock
              ? 'pb-[calc(env(safe-area-inset-bottom)+6.5rem)]'
              : 'pb-[calc(env(safe-area-inset-bottom)+0.75rem)]'
          }`}
        >
          <span>{text.footer}</span>
          <span dir="ltr" className="tabular-nums">
            {etDate(now)} · {clock.et} {t.clock.et} ({clock.local} {zoneName(zone)})
          </span>
        </footer>
      </div>

      {dock && (
        <Dock active={active} alerts={alerts} menuOpen={drawer} onMenu={() => setDrawer(true)} />
      )}

      {drawer && (
        <>
          <div aria-hidden="true" onClick={closeDrawer} className="fixed inset-0 z-[70] bg-scrim" />
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={h.mainNav}
            className="fixed inset-y-0 start-0 z-[71] pt-[env(safe-area-inset-top)] shadow-2xl"
          >
            <SideMenu
              drawer
              expanded
              active={active}
              alerts={alerts}
              canCollapse={false}
              onToggle={menu.toggle}
              onNavigate={closeDrawer}
            />
          </div>
        </>
      )}

      <CommandPalette
        open={palette}
        onClose={() => setPalette(false)}
        items={items}
        adhoc={adhoc}
      />

      <Sheet open={sheet} onClose={() => setSheet(false)} title={s.marketTitle}>
        <MarketSheetBody view={view} calendar={calendar} now={now} health={health} />
        <Link
          to="/status"
          onClick={() => setSheet(false)}
          className="flex min-h-14 items-center gap-3 rounded-xl bg-surface px-4 text-[0.9375rem] font-semibold text-ink"
        >
          <Activity aria-hidden="true" size={22} className="text-up" />
          <span className="flex-1">{s.openStatus}</span>
        </Link>
      </Sheet>
    </div>
  );
}
