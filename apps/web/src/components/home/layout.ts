import { useCallback, useState } from 'react';

/** The three main panels of Watch (home redesign): company overview, highest impact, latest news. */
export type PanelId = 'co' | 'imp' | 'news';

export interface WatchLayout {
  order: PanelId[];
  shut: PanelId[];
  /** The overview's share against one part per other panel: 1 to 3, in quarter steps. */
  coFlex: number;
  feedShut: boolean;
}

const KEY = 'marsad-home.layout';
export const DEFAULT_LAYOUT: WatchLayout = {
  order: ['co', 'imp', 'news'],
  shut: [],
  coFlex: 1.5,
  feedShut: false,
};

const IDS: readonly PanelId[] = ['co', 'imp', 'news'];

/** A stored layout, repaired: unknown ids dropped, missing ones appended, the share clamped. */
export function parseLayout(raw: string | null): WatchLayout {
  if (!raw) return DEFAULT_LAYOUT;
  try {
    const v = JSON.parse(raw) as Partial<WatchLayout>;
    const order = (Array.isArray(v.order) ? v.order : []).filter(
      (x, i, a): x is PanelId => IDS.includes(x as PanelId) && a.indexOf(x) === i,
    );
    for (const id of IDS) if (!order.includes(id)) order.push(id);
    const shut = (Array.isArray(v.shut) ? v.shut : []).filter((x): x is PanelId =>
      IDS.includes(x as PanelId),
    );
    const coFlex = clampShare(typeof v.coFlex === 'number' ? v.coFlex : DEFAULT_LAYOUT.coFlex);
    return { order, shut, coFlex, feedShut: v.feedShut === true };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function clampShare(x: number): number {
  if (!Number.isFinite(x)) return DEFAULT_LAYOUT.coFlex;
  return Math.min(3, Math.max(1, Math.round(x * 4) / 4));
}

/** Moves a panel one place earlier (-1) or later (+1); at an end nothing changes. */
export function movePanel(order: readonly PanelId[], id: PanelId, dir: -1 | 1): PanelId[] {
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return [...order];
  const next = [...order];
  [next[i], next[j]] = [next[j] as PanelId, next[i] as PanelId];
  return next;
}

/** Puts `id` where `target` is (drag and drop). */
export function dropPanel(order: readonly PanelId[], id: PanelId, target: PanelId): PanelId[] {
  if (id === target) return [...order];
  const without = order.filter((x) => x !== id);
  const at = without.indexOf(target);
  const from = order.indexOf(id);
  const to = order.indexOf(target);
  without.splice(from < to ? at + 1 : at, 0, id);
  return without;
}

/** The layout, remembered on this device. */
export function useWatchLayout() {
  const [layout, setLayout] = useState<WatchLayout>(() => {
    try {
      return parseLayout(window.localStorage.getItem(KEY));
    } catch {
      return DEFAULT_LAYOUT;
    }
  });
  const update = useCallback((f: (l: WatchLayout) => WatchLayout) => {
    setLayout((prev) => {
      const next = f(prev);
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Storage blocked: the layout lasts for this visit only.
      }
      return next;
    });
  }, []);
  return {
    layout,
    move: (id: PanelId, dir: -1 | 1) =>
      update((l) => ({ ...l, order: movePanel(l.order, id, dir) })),
    drop: (id: PanelId, target: PanelId) =>
      update((l) => ({ ...l, order: dropPanel(l.order, id, target) })),
    toggle: (id: PanelId) =>
      update((l) => ({
        ...l,
        shut: l.shut.includes(id) ? l.shut.filter((x) => x !== id) : [...l.shut, id],
      })),
    setShare: (x: number) => update((l) => ({ ...l, coFlex: clampShare(x) })),
    toggleFeed: () => update((l) => ({ ...l, feedShut: !l.feedShut })),
  };
}
