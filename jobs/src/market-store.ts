import { createClient } from '@supabase/supabase-js';
import type { MarketStore } from './market-jobs.js';
import { supabaseStore } from './store.js';

/** Rows per upsert request: about 13,000 tickers go in 14 requests. */
const BATCH = 1000;

/** The search-price jobs' reads and writes with the secret key (ADR 0060). */
export function supabaseMarketStore(url: string, secretKey: string): MarketStore {
  const db = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const main = supabaseStore(url, secretKey);
  return {
    getHolidays: (exchange) => main.getHolidays(exchange),
    recordRun: (run) => main.recordRun(run),
    updateSourceStatus: (u) => main.updateSourceStatus(u),
    async upsertMarketQuotes(quotes, fetchedAt) {
      for (let i = 0; i < quotes.length; i += BATCH) {
        const { error } = await db.from('market_quotes').upsert(
          quotes.slice(i, i + BATCH).map((q) => ({
            ticker: q.ticker,
            price: q.price,
            previous_close: q.previousClose,
            change: q.change,
            day_volume: q.dayVolume,
            quote_kind: q.quoteKind,
            price_time: q.priceTime,
            session_date: q.sessionDate,
            plan_tier: 'delayed',
            fetched_at: fetchedAt.toISOString(),
          })),
          { onConflict: 'ticker' },
        );
        if (error) throw new Error(`market_quotes upsert failed: ${error.message}`);
      }
      return quotes.length;
    },
    async upsertDirectory(rows, seenAt) {
      for (let i = 0; i < rows.length; i += BATCH) {
        const { error } = await db.from('market_tickers').upsert(
          rows.slice(i, i + BATCH).map((d) => ({
            ticker: d.ticker,
            name: d.name,
            type: d.type,
            cik: d.cik,
            composite_figi: d.compositeFigi,
            share_class_figi: d.shareClassFigi,
            primary_exchange: d.primaryExchange,
            active: true,
            seen_at: seenAt.toISOString(),
          })),
          { onConflict: 'ticker' },
        );
        if (error) throw new Error(`market_tickers upsert failed: ${error.message}`);
      }
      // A ticker the directory no longer lists is kept but marked inactive, so search stops offering it.
      const { error } = await db
        .from('market_tickers')
        .update({ active: false })
        .lt('seen_at', seenAt.toISOString());
      if (error) throw new Error(`market_tickers deactivate failed: ${error.message}`);
      return rows.length;
    },
  };
}
