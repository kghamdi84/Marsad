import { Suspense, lazy } from 'react';

// The dialog is its own chunk: it loads on the first `/` or Cmd+K, not with the app (bundle budget, ADR 0053).
const PaletteDialog = lazy(() =>
  import('./PaletteDialog').then((m) => ({ default: m.PaletteDialog })),
);

export interface PaletteItem {
  id: string;
  group: 'pages' | 'tickers' | 'actions';
  label: string;
  /** Shortcut or note shown at the end of the row. */
  hint?: string;
  run: () => void;
}

const TICKER = /^[A-Za-z][A-Za-z.]{0,5}$/;

/** Items matching the query, then "Quick look" and "Open in Study" for a ticker the lists do not hold. */
export function filterPalette(
  items: readonly PaletteItem[],
  query: string,
  adhoc: (ticker: string) => PaletteItem[],
): PaletteItem[] {
  const q = query.trim().toLowerCase();
  const hits = q === '' ? [...items] : items.filter((i) => i.label.toLowerCase().includes(q));
  if (TICKER.test(query.trim())) {
    const tk = query.trim().toUpperCase();
    const known = items.some((i) => i.group === 'tickers' && i.id === `t:${tk}`);
    // Pages and known tickers come first ("Ask" opens Ask); a typed ticker follows them.
    if (!known) hits.push(...adhoc(tk));
  }
  return hits;
}

/**
 * The command palette (`/` or Cmd+K): tickers, pages and actions in one list. Arrow keys move, Enter runs, Esc
 * closes. A modal dialog over a scrim; focus returns to where it was when it closes.
 */
export function CommandPalette(props: {
  open: boolean;
  onClose: () => void;
  items: readonly PaletteItem[];
  adhoc: (ticker: string) => PaletteItem[];
}) {
  // Mounted only while open, so every opening starts with an empty query and the first row selected.
  return props.open ? (
    <Suspense fallback={null}>
      <PaletteDialog {...props} />
    </Suspense>
  ) : null;
}
