/**
 * Entry point for the Massive jobs (run by GitHub Actions): `reference`, `reconcile`, `bars`, `news`, `study`, `sections`, `breadth`, `topics` or `directory`.
 * Reads MASSIVE_API_KEY, SUPABASE_URL and SUPABASE_SECRET_KEY from the environment; never logs them.
 */
import {
  HttpClient,
  TokenBucket,
  TtlCache,
  type Clock,
  type FetchLike,
  type MassiveConfig,
} from '@marsad/core';
import { runBarsJob } from './bars-job.js';
import { runTopicsJob } from './topics-job.js';
import { runBreadthJob } from './breadth-job.js';
import { runNewsJob } from './news-job.js';
import { runSectionsJob } from './sections-job.js';
import { runStudyDataJob } from './study-data-job.js';
import { runMassiveReferenceJob } from './massive-reference-job.js';
import { runDirectoryJob } from './market-jobs.js';
import { supabaseMarketStore } from './market-store.js';
import { runReconcileJob } from './reconcile-job.js';
import { supabaseStore } from './store.js';

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

const which = process.argv[2];
const MODES = [
  'reference',
  'reconcile',
  'bars',
  'news',
  'study',
  'sections',
  'breadth',
  'topics',
  'directory',
] as const;
type Mode = (typeof MODES)[number];
if (!MODES.includes(which as Mode)) throw new Error(`usage: massive-main.ts ${MODES.join('|')}`);

const clock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
const fetchLike: FetchLike = (url, init) =>
  fetch(url, init?.headers ? { headers: init.headers } : undefined);

// The free plan allows about 5 calls a minute. A bucket that starts with 5 tokens refilling at 5 per minute still
// sends about 9 calls in the first minute (the 5 at once, then one every 12 seconds), which the vendor refused with a
// 429 on 2026-11-24 (OKLO, after earlier calls had used the retries). A bucket of 1 spaces every call 12 seconds apart,
// so no minute ever holds more than 5.
// Plans above Basic have no call limit (Massive plan table, checked 2026-11-28), so MASSIVE_CALLS_PER_MINUTE may
// raise the pace; unset it stays at the free plan's 5. Still one token at a time, so calls stay evenly spaced.
const callsPerMinute = (() => {
  const raw = process.env['MASSIVE_CALLS_PER_MINUTE']?.trim();
  if (!raw) return 5;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 120)
    throw new Error('MASSIVE_CALLS_PER_MINUTE must be a whole number from 1 to 120');
  return n;
})();
const http = new HttpClient({
  fetch: fetchLike,
  clock,
  bucket: new TokenBucket(1, callsPerMinute / 60, clock),
  cache: new TtlCache<string>(),
  maxRetries: 3,
  baseDelayMs: 2000,
});
const cfg: MassiveConfig = {
  apiKey: need('MASSIVE_API_KEY'),
  planTier: 'end-of-day',
  now: () => new Date(),
};
const store = supabaseStore(need('SUPABASE_URL'), need('SUPABASE_SECRET_KEY'));
const now = () => new Date();

const jobs = {
  reference: () => runMassiveReferenceJob({ http, cfg, store, now }),
  reconcile: () => runReconcileJob({ http, cfg, store, now }),
  bars: () => runBarsJob({ http, cfg, store, now }),
  news: () => runNewsJob({ http, cfg, store, now }),
  study: () => runStudyDataJob({ http, cfg, store, now }),
  sections: () => runSectionsJob({ http, cfg, store, now }),
  breadth: () => runBreadthJob({ http, cfg, store, now }),
  topics: () => runTopicsJob({ http, cfg, store, now }),
  directory: () =>
    runDirectoryJob({
      http,
      cfg,
      store: supabaseMarketStore(need('SUPABASE_URL'), need('SUPABASE_SECRET_KEY')),
      now,
    }),
} satisfies Record<Mode, () => Promise<unknown>>;
const run = await jobs[which as Mode]();
console.log(
  `${run.job}: ${run.status}, rows ${run.rows_written ?? 0}, ${run.latency_ms} ms${run.error ? `, error: ${run.error}` : ''}${run.status === 'ok' ? ` details: ${JSON.stringify(run.details)}` : ''}`,
);
if (run.status === 'error') process.exitCode = 1;
