import { Link } from '@tanstack/react-router';
import { LayoutGrid } from 'lucide-react';
import { MENU, type MenuKey } from './menu';
import { useHome } from './prefs';

/** The four pages on the floating bar; everything else is one tap away under Menu. */
const DOCK: readonly MenuKey[] = ['watch', 'markets', 'study', 'alerts'];

/**
 * The floating tab bar of touch screens and phones (ADR 0062, after Webull's iPad layout): a rounded bar centred
 * over the bottom of the page with the main pages and Menu, which opens the full menu as a drawer. The current page
 * has a raised background and a bold label, never colour alone.
 */
export function Dock({
  active,
  alerts,
  menuOpen,
  onMenu,
}: {
  active: MenuKey | null;
  alerts: number;
  menuOpen: boolean;
  onMenu: () => void;
}) {
  const h = useHome();
  const cell =
    'relative flex min-h-14 min-w-[3.25rem] flex-col items-center justify-center gap-0.5 rounded-full px-1.5 text-[11px] no-underline min-[400px]:min-w-16 min-[400px]:px-3';
  const onCls = 'bg-canvas font-bold text-accent';
  const offCls = 'font-medium text-ink2 hover:text-ink';
  const inDock = active !== null && DOCK.includes(active);
  return (
    <nav
      aria-label={h.dockNav}
      className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-50 flex justify-center px-3"
    >
      <ul className="flex items-center gap-0.5 rounded-full bg-dock p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] min-[400px]:gap-1">
        {DOCK.map((key) => {
          const m = MENU.find((x) => x.key === key);
          if (!m) return null;
          const Icon = m.icon;
          const on = active === key;
          const badge = key === 'alerts' && alerts > 0 ? alerts : 0;
          return (
            <li key={key}>
              <Link
                to={m.to}
                aria-current={on ? 'page' : undefined}
                className={`${cell} ${on ? onCls : offCls}`}
              >
                <Icon aria-hidden="true" size={22} strokeWidth={on ? 2.25 : 1.75} />
                <span>{h.menu[key]}</span>
                {badge > 0 && (
                  <span className="absolute top-1.5 end-3 min-w-4 rounded-full bg-up px-1 text-center text-[10px] leading-4 font-bold text-canvas tabular-nums">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={onMenu}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            className={`${cell} ${!inDock && active !== null ? onCls : offCls}`}
          >
            <LayoutGrid aria-hidden="true" size={22} strokeWidth={1.75} />
            <span>{h.dockMenu}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
