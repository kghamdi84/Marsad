import { Link } from '@tanstack/react-router';
import { ChevronsLeft, Globe, Moon, Sun, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { LogoMark } from './LogoMark';
import { Tip } from './Tip';
import { MENU, MENU_BOTTOM, type MenuItem, type MenuKey } from './menu';
import { useHome } from './prefs';
import { isDarkTheme, toggledTheme, useDisplay } from '../../lib/display';

/**
 * The left menu of the home redesign: 220 px expanded, 56 px as icons (with tooltips naming the item and its
 * shortcut), or a drawer on phones. The active item has a 3 px start-side marker and a bold label, never colour
 * alone. Status and Settings, the theme, the language and the collapse button are pinned at the bottom.
 */
export function SideMenu({
  expanded,
  active,
  alerts,
  canCollapse,
  onToggle,
  onNavigate,
  drawer = false,
}: {
  expanded: boolean;
  active: MenuKey | null;
  /** New alerts in the last 24 hours, shown as a badge on Alerts. */
  alerts: number;
  /** False when the width forces icons (under 1200 px) or in the phone drawer. */
  canCollapse: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
  drawer?: boolean;
}) {
  const h = useHome();
  const { theme, lastDark, lang, set } = useDisplay();
  const itemH = 'h-9 pointer-coarse:h-11';
  const pad = expanded ? 'px-2' : 'justify-center px-0';
  const item = (m: MenuItem) => {
    const Icon = m.icon;
    const on = active === m.key;
    const label = h.menu[m.key];
    const badge = m.key === 'alerts' && alerts > 0 ? alerts : 0;
    const link = (
      <Link
        to={m.to}
        search={m.view ? { view: m.view } : undefined}
        onClick={onNavigate}
        // The router's own active state ignores `?view=`, so Markets would also light up on Regime; the menu
        // decides with `activeKey` and lets the router mark only an exact match.
        activeOptions={{ exact: true, includeSearch: true }}
        aria-current={on ? 'page' : undefined}
        aria-label={expanded ? undefined : label}
        aria-keyshortcuts={`g ${m.g}`}
        className={`relative flex w-full items-center gap-2.5 rounded-md text-[13px] no-underline hover:bg-elev ${itemH} ${pad} ${
          on ? 'bg-elev font-bold text-ink' : 'text-ink2'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute inset-y-2 start-0 w-[3px] rounded-sm ${on ? 'bg-up' : 'bg-transparent'}`}
        />
        <Icon aria-hidden="true" size={18} strokeWidth={1.6} className="flex-none" />
        {expanded && <span className="min-w-0 flex-1 truncate text-start">{label}</span>}
        {badge > 0 && (
          <span
            className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-up px-1.5 text-[11px] font-bold text-canvas ${
              expanded ? '' : 'absolute end-1.5 top-1'
            }`}
          >
            {badge}
          </span>
        )}
      </Link>
    );
    return (
      <li key={m.key}>
        {expanded ? (
          link
        ) : (
          <Tip text={`${label}|${h.shortcut(`g ${m.g}`)}`} side="end" className="w-full">
            {link}
          </Tip>
        )}
      </li>
    );
  };
  const button = (
    label: string,
    Icon: LucideIcon,
    onClick: () => void,
    extra?: { flip?: boolean; keys?: string; tip?: string },
  ): ReactNode => {
    const b = (
      <button
        type="button"
        onClick={onClick}
        aria-label={expanded ? undefined : label}
        aria-keyshortcuts={extra?.keys}
        className={`flex w-full items-center gap-2.5 rounded-md text-[13px] text-ink2 hover:bg-elev ${itemH} ${pad}`}
      >
        <Icon
          aria-hidden="true"
          size={18}
          strokeWidth={1.6}
          className={`flex-none ${extra?.flip ? 'rotate-180' : ''} rtl:-scale-x-100`}
        />
        {expanded && <span className="min-w-0 flex-1 truncate text-start">{label}</span>}
      </button>
    );
    return expanded ? (
      b
    ) : (
      <Tip text={extra?.tip ?? label} side="end" className="w-full">
        {b}
      </Tip>
    );
  };
  return (
    <nav
      aria-label={h.mainNav}
      className={`flex h-full flex-col overflow-hidden bg-surface ${
        drawer ? 'w-[280px]' : `border-e border-line ${expanded ? 'w-[220px]' : 'w-14'}`
      } transition-[width] duration-150 ease-[var(--ease)]`}
    >
      <div
        className={`flex h-[var(--topbar)] flex-none items-center gap-2.5 border-b border-line ${
          expanded ? 'px-3' : 'justify-center'
        }`}
      >
        <LogoMark size={24} />
        {expanded && (
          <span className="flex min-w-0 flex-col leading-[1.15]">
            <span className="text-sm font-semibold text-ink">Marsad</span>
            <span lang="ar" className="font-arabic text-[11px] text-ink3">
              مرصد
            </span>
          </span>
        )}
      </div>
      <ul className="flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto p-2">
        {MENU.map(item)}
      </ul>
      <ul className="flex flex-none list-none flex-col gap-0.5 border-t border-line p-2">
        {MENU_BOTTOM.map(item)}
        <li>
          {button(
            isDarkTheme(theme) ? h.lightTheme : h.darkTheme,
            isDarkTheme(theme) ? Sun : Moon,
            () => set({ theme: toggledTheme({ theme, lastDark }) }),
          )}
        </li>
        <li>{button(h.language, Globe, () => set({ lang: lang === 'ar' ? 'en' : 'ar' }))}</li>
        {canCollapse && (
          <li>
            {button(expanded ? h.collapseMenu : h.expandMenu, ChevronsLeft, onToggle, {
              flip: !expanded,
              keys: '[',
              tip: `${expanded ? h.collapseMenu : h.expandMenu}|${h.shortcut('[')}`,
            })}
          </li>
        )}
      </ul>
    </nav>
  );
}
