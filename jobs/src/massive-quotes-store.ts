import { createClient } from '@supabase/supabase-js';
import type { MassiveQuotesStore } from './massive-quotes-job.js';
import { supabaseStore } from './store.js';

/** The delayed-quotes job's reads and writes with the secret key (ADR 0057). */
export function supabaseMassiveQuotesStore(url: string, secretKey: string): MassiveQuotesStore {
  const db = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const main = supabaseStore(url, secretKey);
  return {
    getHolidays: (exchange) => main.getHolidays(exchange),
    getWatchlistTickers: () => main.getWatchlistTickers(),
    async getHoldingTickers() {
      return [...new Set((await main.getOpenHoldings()).map((h) => h.ticker))];
    },
    recordRun: (run) => main.recordRun(run),
    updateSourceStatus: (u) => main.updateSourceStatus(u),
    async upsertQuotes(quotes, fetchedAt) {
      if (quotes.length === 0) return 0;
      const { error } = await db.from('price_quotes').upsert(
        quotes.map((q) => ({
          ticker: q.ticker,
          source: 'massive',
          price: q.price,
          quote_kind: q.quoteKind,
          price_time: q.priceTime,
          session_date: q.sessionDate,
          previous_close: q.previousClose,
          previous_close_date: q.previousCloseDate,
          change: q.change,
          day_volume: q.dayVolume,
          market_state: q.marketState,
          vendor_refreshed_at: q.vendorRefreshedAt,
          plan_tier: 'delayed',
          fetched_at: fetchedAt.toISOString(),
        })),
        { onConflict: 'ticker,source' },
      );
      if (error) throw new Error(`price_quotes upsert failed: ${error.message}`);
      return quotes.length;
    },
  };
}
