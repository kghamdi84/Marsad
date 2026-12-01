import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Bell, Clock3, LogOut, Menu, Search, UserRound } from 'lucide-react';
import { Tip } from './Tip';
import { FRESH_CLASS, type FreshChip } from './TickerStrip';
import { useHome, type Density } from './prefs';

export interface SessionChip {
  label: string;
  /** Dot colour class; the label always says the state in words. */
  dot: string;
  note: string;
  et: string;
  local: string;
  zone: string;
  tip: string;
}

const iconBtn =
  'inline-flex size-8 flex-none items-center justify-center rounded-md text-ink3 hover:bg-elev hover:text-ink pointer-coarse:size-11';

function AccountMenu({ onSignOut }: { onSignOut: () => void }) {
  const h = useHome();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', close);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={h.account}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={iconBtn}
      >
        <UserRound aria-hidden="true" size={17} strokeWidth={1.6} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute end-0 top-full z-[80] mt-1 min-w-44 rounded-[10px] border border-line-strong bg-elev p-1 shadow-xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={onSignOut}
            className="flex min-h-9 w-full items-center gap-2 rounded-md px-2.5 text-start text-[13px] text-ink2 hover:bg-surface pointer-coarse:min-h-11"
          >
            <LogOut aria-hidden="true" size={16} />
            {h.signOut}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The top bar (40 px, 48 on touch): menu button on phones, the search that opens the command palette, the
 * density switch on wide pointer screens, the session chip (ET and Riyadh), the freshness chip, alerts and account.
 */
export function TopBar({
  phone,
  menuButton = true,
  wide,
  coarse,
  session,
  fresh,
  attention,
  alerts,
  density,
  onDensity,
  onOpenMenu,
  menuOpen,
  onSearch,
  onSession,
  onSignOut,
}: {
  phone: boolean;
  /** False when the floating tab bar carries Menu (ADR 0062). */
  menuButton?: boolean;
  wide: boolean;
  coarse: boolean;
  session: SessionChip;
  fresh: FreshChip;
  /** Sources past their silence limit ("1 stale"), so silence never looks like calm; null when all are fresh. */
  attention: string | null;
  alerts: number;
  density: Density;
  onDensity: (d: Density) => void;
  onOpenMenu: () => void;
  menuOpen: boolean;
  onSearch: () => void;
  onSession: () => void;
  onSignOut: () => void;
}) {
  const h = useHome();
  return (
    <header className="flex h-[var(--topbar)] flex-none items-center gap-2 border-b border-divider bg-canvas px-2">
      {phone && menuButton && (
        <button
          type="button"
          aria-label={h.openMenu}
          aria-expanded={menuOpen}
          onClick={onOpenMenu}
          className={iconBtn}
        >
          <Menu aria-hidden="true" size={18} strokeWidth={1.6} />
        </button>
      )}
      <button
        type="button"
        onClick={onSearch}
        aria-keyshortcuts="/ Meta+K Control+K"
        className={`flex h-7 max-w-[380px] min-w-11 items-center gap-2 rounded-xl bg-elev px-2 text-xs text-ink3 pointer-coarse:h-10 ${
          phone ? 'flex-[1_1_0%]' : 'flex-[1_1_auto]'
        }`}
      >
        <Search aria-hidden="true" size={14} strokeWidth={1.6} className="flex-none" />
        <span className="min-w-0 flex-1 truncate text-start">{h.search}</span>
        {!phone && (
          <span aria-hidden="true" className="flex gap-1">
            <kbd className="inline-flex h-[18px] items-center rounded border border-line-strong px-1.5 font-sans text-[11px]">
              /
            </kbd>
            <kbd className="inline-flex h-[18px] items-center rounded border border-line-strong px-1.5 font-sans text-[11px]">
              ⌘K
            </kbd>
          </span>
        )}
      </button>
      {!phone && <span className="flex-[1_1_0]" />}
      {wide && !coarse && (
        <div
          role="group"
          aria-label={h.density}
          className="inline-flex flex-none rounded-xl bg-elev p-0.5"
        >
          {(['compact', 'comfortable'] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={density === d}
              onClick={() => onDensity(d)}
              className={`h-6 rounded px-2 text-[11px] font-semibold ${
                density === d ? 'bg-accent-soft text-accent' : 'text-ink3'
              }`}
            >
              {h[d]}
            </button>
          ))}
        </div>
      )}
      <Tip text={session.tip} className="min-w-0">
        <button
          type="button"
          onClick={onSession}
          className="inline-flex h-[26px] min-w-0 items-center gap-1.5 overflow-hidden rounded-full border border-line px-2.5 text-xs whitespace-nowrap text-ink2"
        >
          <span aria-hidden="true" className={`size-[7px] flex-none rounded-full ${session.dot}`} />
          <strong className="min-w-0 truncate font-semibold text-ink">{session.label}</strong>
          {wide && <span className="text-ink3">{session.note}</span>}
          <span dir="ltr" className="flex-none">
            {session.et} ET
          </span>
          {!phone && (
            <span dir="ltr" className="text-ink3">
              {session.local} {session.zone}
            </span>
          )}
        </button>
      </Tip>
      {!phone && (
        <Tip text={fresh.tip}>
          <span
            tabIndex={0}
            className={`inline-flex h-[26px] flex-none items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap ${FRESH_CLASS[fresh.tone]}`}
          >
            <Clock3 aria-hidden="true" size={13} strokeWidth={1.6} />
            {fresh.label}
          </span>
        </Tip>
      )}
      {attention && (
        <button
          type="button"
          onClick={onSession}
          className="inline-flex h-[26px] flex-none items-center gap-1.5 rounded-full bg-warn-soft px-2.5 text-xs font-semibold whitespace-nowrap text-warn"
        >
          <span aria-hidden="true" className="size-[7px] rounded-full bg-warn" />
          {attention}
        </button>
      )}
      <Tip text={h.alertsTip}>
        <Link to="/alerts" aria-label={h.alertsAria(alerts)} className={`relative ${iconBtn}`}>
          <Bell aria-hidden="true" size={17} strokeWidth={1.6} />
          {alerts > 0 && (
            <span className="absolute end-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-up px-1 text-[10px] font-bold text-canvas">
              {alerts}
            </span>
          )}
        </Link>
      </Tip>
      {!phone && <AccountMenu onSignOut={onSignOut} />}
    </header>
  );
}
