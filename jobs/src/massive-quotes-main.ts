/**
 * Entry point for the delayed-quotes job (GitHub Actions, every 5 minutes in the session; ADR 0057). Reads
 * MASSIVE_API_KEY, SUPABASE_URL and SUPABASE_SECRET_KEY from the environment; never logs them.
 */
import {
  HttpClient,
  TokenBucket,
  type Clock,
  type FetchLike,
  type MassiveConfig,
} from '@marsad/core';
import { runMassiveQuotesJob } from './massive-quotes-job.js';
import { supabaseMassiveQuotesStore } from './massive-quotes-store.js';
import { runMarketQuotesJob } from './market-jobs.js';
import { supabaseMarketStore } from './market-store.js';

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

const clock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
const fetchLike: FetchLike = (url, init) =>
  fetch(url, init?.headers ? { headers: init.headers } : undefined);

// Two or three requests a run (100 tickers each, then the whole market). Stocks Starter has no call limit; one call a second keeps the
// pace polite and leaves the bars and news jobs' own limits untouched.
const http = new HttpClient({
  fetch: fetchLike,
  clock,
  bucket: new TokenBucket(1, 1, clock),
  maxRetries: 2,
  baseDelayMs: 2000,
});
const cfg: MassiveConfig = {
  apiKey: need('MASSIVE_API_KEY'),
  planTier: 'delayed',
  now: () => new Date(),
};
const runs = [
  await runMassiveQuotesJob({
    http,
    cfg,
    store: supabaseMassiveQuotesStore(need('SUPABASE_URL'), need('SUPABASE_SECRET_KEY')),
    now: () => new Date(),
  }),
  // The whole market for search (ADR 0060): one more request, its own job_runs row.
  await runMarketQuotesJob({
    http,
    cfg,
    store: supabaseMarketStore(need('SUPABASE_URL'), need('SUPABASE_SECRET_KEY')),
    now: () => new Date(),
  }),
];
for (const run of runs)
  console.log(
    `${run.job}: ${run.status}, rows ${run.rows_written ?? 0}, ${run.latency_ms} ms${run.error ? `, error: ${run.error}` : ''} details: ${JSON.stringify(run.details)}`,
  );
if (runs.some((run) => run.status === 'error')) process.exitCode = 1;
