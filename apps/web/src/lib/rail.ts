import { STARTING_TICKERS, type DailyBar } from '@marsad/core';
import { loadDelayedQuotes, type DelayedQuote } from './delayed';
import { supabase } from './supabase';
import { loadRecentBars } from './watch';

/**
 * The watchlist rail beside a company page (ADR 0062, after Webull's iPad layout): the saved watchlist (or the
 * starting list), each with its name, its last two daily bars and, for the owner, the stored delayed quote. A failed
 * name or quote read leaves that part out; a failed list or bar read fails the rail, which then says so.
 */
export interface RailData {
  tickers: string[];
  /** No saved watchlist yet: the starting list is shown. */
  defaultList: boolean;
  names: Record<string, string>;
  bars: Record<string, DailyBar[]>;
  quotes: Record<string, DelayedQuote>;
}

export async function loadRail(): Promise<RailData> {
  if (!supabase) throw new Error('not configured');
  const items = await supabase
    .from('watchlist_items')
    .select('ticker, position')
    .order('position', { ascending: true })
    .limit(100);
  if (items.error) throw new Error(`watchlist_items: ${items.error.message}`);
  const saved = [...new Set(((items.data ?? []) as { ticker: string }[]).map((x) => x.ticker))];
  const tickers = saved.length > 0 ? saved : [...STARTING_TICKERS];
  const [names, bars, quotes] = await Promise.all([
    supabase
      .from('instruments')
      .select('ticker, name')
      .in('ticker', tickers)
      .then((r) => {
        const out: Record<string, string> = {};
        if (r.error) return out;
        for (const x of (r.data ?? []) as { ticker: string; name: string | null }[])
          if (x.name) out[x.ticker] = x.name;
        return out;
      }),
    loadRecentBars(tickers, 2),
    loadDelayedQuotes(tickers),
  ]);
  return { tickers, defaultList: saved.length === 0, names, bars, quotes };
}
