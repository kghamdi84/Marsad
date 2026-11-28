import { useCallback, useEffect, useState } from 'react';
import { t, homeAr, homeWatchAr } from '../../strings';
import { useDisplay } from '../../lib/display';

/**
 * Shell preferences of the home redesign. They belong to this device, like the theme, so they live in
 * localStorage (keys from the design handoff) and the shell still works when storage is blocked.
 */
const MENU_KEY = 'marsad-home.menu';
const DENSITY_KEY = 'marsad-home.density';

function readKey(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
}

/** The window width, updated on resize. */
export function useViewportWidth(): number {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? 1440 : window.innerWidth));
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return w;
}

/** True on touch screens: targets grow to 44 px and the density switch hides (comfortable is automatic). */
export function useCoarsePointer(): boolean {
  const query = '(pointer: coarse)';
  const [coarse, setCoarse] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches,
  );
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const on = () => setCoarse(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return coarse;
}

/** Breakpoints of the handoff: the menu is a drawer under 700 px and forced to icons under 1200 px. */
export const PHONE_MAX = 700;
export const MENU_FORCED_MAX = 1200;

/** The menu's expanded state (remembered), and what the width allows. */
export function useMenuState(width: number): {
  expanded: boolean;
  forced: boolean;
  toggle: () => void;
} {
  const [stored, setStored] = useState(() => readKey(MENU_KEY) !== '0');
  const forced = width < MENU_FORCED_MAX;
  const toggle = useCallback(() => {
    setStored((prev) => {
      writeKey(MENU_KEY, prev ? '0' : '1');
      return !prev;
    });
  }, []);
  return { expanded: !forced && stored, forced, toggle };
}

export type Density = 'compact' | 'comfortable';

/** Row density: compact 28 px or comfortable 36 px, set on <html> so every table follows. */
export function useDensity(): [Density, (d: Density) => void] {
  const [d, setD] = useState<Density>(() =>
    readKey(DENSITY_KEY) === 'comfortable' ? 'comfortable' : 'compact',
  );
  useEffect(() => {
    document.documentElement.dataset['density'] = d;
  }, [d]);
  const set = useCallback((next: Density) => {
    writeKey(DENSITY_KEY, next);
    setD(next);
  }, []);
  return [d, set];
}

/** The shell's labels in the chosen language. */
export function useHome() {
  const { lang } = useDisplay();
  return lang === 'ar' ? homeAr : t.home;
}

/** Freshness labels from `@marsad/core` are English; the shell shows them in Arabic when Arabic is chosen. */
export function localFresh(label: string, lang: 'en' | 'ar'): string {
  if (lang === 'en') return label;
  return label
    .replace(/^End of day, /, 'نهاية اليوم، ')
    .replace(/^End of day$/, 'نهاية اليوم')
    .replace(/^Delayed 15 min/, 'متأخرة 15 دقيقة')
    .replace(/^Delay not confirmed/, 'التأخير غير مؤكد')
    .replace(/^Market closed, last value (.+) ET$/, 'السوق مغلق، آخر قيمة $1 بتوقيت نيويورك')
    .replace(/^Stale, (.+) old$/, 'قديمة، منذ $1')
    .replace(/^Unavailable$/, 'غير متاح')
    .replace(/^Live$/, 'مباشر');
}

/** The Watch home's labels in the chosen language. */
export function useHomeWatch() {
  const { lang } = useDisplay();
  return lang === 'ar' ? homeWatchAr : t.homeWatch;
}
