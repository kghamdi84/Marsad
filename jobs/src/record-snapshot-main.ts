/**
 * Fixture recorder for a delayed-quote source (manual, GitHub Actions, workflow `record-fixtures` with script
 * `record-snapshot-main.ts`). Records, with the project key, the stocks snapshot for a few tickers, so the plan's
 * actual fields (lastTrade, min, day, prevDay, updated) can be seen before any adapter is written. Bodies only, never
 * keys or headers; all public market data.
 */
const key = process.env['MASSIVE_API_KEY']?.trim();
if (!key) throw new Error('Missing environment variable MASSIVE_API_KEY');
const endpoint = '/v2/snapshot/locale/us/markets/stocks/tickers?tickers=SPY,NVDA,GLD,AAPL';
const res = await fetch(`https://api.massive.com${endpoint}`, {
  headers: { Authorization: `Bearer ${key}` },
});
const text = await res.text();
let body: unknown = text.slice(0, 2000);
try {
  body = JSON.parse(text);
} catch {
  // Not JSON (an error page): kept as text.
}
console.log(`snapshot: status ${res.status}`);
console.log('FIXTURE_BEGIN massive-snapshot-stocks');
console.log(
  JSON.stringify({
    recordedAt: new Date().toISOString(),
    source: 'massive',
    endpoint,
    status: res.status,
    body,
  }),
);
console.log('FIXTURE_END massive-snapshot-stocks');

// The official daily bars for the same session, to see which snapshot field equals the close of record.
const day = process.env['SNAPSHOT_COMPARE_DATE']?.trim() || '2026-11-27';
for (const t of ['SPY', 'NVDA', 'GLD', 'AAPL']) {
  await new Promise((r) => setTimeout(r, 13_000)); // about 5 calls a minute
  const path = `/v2/aggs/ticker/${t}/range/1/day/${day}/${day}?adjusted=true`;
  const r = await fetch(`https://api.massive.com${path}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  console.log(`daily ${t} ${day}: status ${r.status} ${(await r.text()).slice(0, 600)}`);
}
export {};
