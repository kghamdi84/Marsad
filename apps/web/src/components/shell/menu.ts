import {
  Activity,
  BookOpen,
  BriefcaseBusiness,
  Bell,
  ChartCandlestick,
  Compass,
  Eye,
  FlaskConical,
  LineChart,
  ListFilter,
  MessageCircleQuestionMark,
  Settings,
  type LucideIcon,
} from 'lucide-react';

export type MenuKey =
  | 'watch'
  | 'markets'
  | 'portfolio'
  | 'screener'
  | 'study'
  | 'journal'
  | 'lab'
  | 'alerts'
  | 'regime'
  | 'ask'
  | 'status'
  | 'settings';

export interface MenuItem {
  key: MenuKey;
  to:
    | '/'
    | '/markets'
    | '/portfolio'
    | '/screener'
    | '/study'
    | '/journal'
    | '/lab'
    | '/alerts'
    | '/ask'
    | '/status'
    | '/settings';
  /** `?view=` for items that open a view of a page (Regime is the Markets regime view, ADR 0048). */
  view?: string;
  icon: LucideIcon;
  /** The letter after `g` (handoff shortcut map). */
  g: string;
}

/** The handoff's menu order; Status and Settings are pinned at the bottom. */
export const MENU: readonly MenuItem[] = [
  { key: 'watch', to: '/', icon: Eye, g: 'w' },
  { key: 'markets', to: '/markets', icon: LineChart, g: 'm' },
  { key: 'portfolio', to: '/portfolio', icon: BriefcaseBusiness, g: 'p' },
  { key: 'screener', to: '/screener', icon: ListFilter, g: 'f' },
  { key: 'study', to: '/study', icon: ChartCandlestick, g: 's' },
  { key: 'journal', to: '/journal', icon: BookOpen, g: 'j' },
  { key: 'lab', to: '/lab', icon: FlaskConical, g: 'l' },
  { key: 'alerts', to: '/alerts', icon: Bell, g: 'a' },
  { key: 'regime', to: '/markets', view: 'regime', icon: Compass, g: 'r' },
  { key: 'ask', to: '/ask', icon: MessageCircleQuestionMark, g: 'k' },
];
export const MENU_BOTTOM: readonly MenuItem[] = [
  { key: 'status', to: '/status', icon: Activity, g: 'u' },
  { key: 'settings', to: '/settings', icon: Settings, g: 'e' },
];
export const ALL_MENU: readonly MenuItem[] = [...MENU, ...MENU_BOTTOM];

/** Which menu item the current location belongs to. */
export function activeKey(pathname: string, view: string | undefined): MenuKey | null {
  if (pathname === '/') return 'watch';
  if (pathname.startsWith('/markets')) return view === 'regime' ? 'regime' : 'markets';
  const hit = ALL_MENU.find((m) => m.to !== '/' && !m.view && pathname.startsWith(m.to));
  return hit?.key ?? null;
}
