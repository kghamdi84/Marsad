-- Delayed quotes from the Massive stocks snapshot (ADR 0057). Additive: `price_quotes` accepts a second source,
-- the quotes job gets its own source_status row, and Supabase Cron starts its workflow. Display only: daily bars stay
-- the source of record for indicators, rules, backtests and alerts.
alter table public.price_quotes drop constraint price_quotes_source_check;
alter table public.price_quotes
  add constraint price_quotes_source_check check (source in ('tauric', 'massive'));

insert into public.source_status (source, display_name, plan_tier, note)
values (
  'massive_quotes',
  'Massive (delayed quotes)',
  'delayed',
  'Stocks Starter snapshot, 15 minutes delayed (ADR 0057). Polled every 5 minutes in the regular session.'
)
on conflict (source) do nothing;

-- The schedule copies the `cron:` line of .github/workflows/massive-quotes.yml exactly (UTC); the scheduler test
-- fails if they drift apart (ADR 0008).
select cron.schedule('gh-massive-quotes', '*/5 13-21 * * 1-5', $$select private.dispatch_workflow('massive-quotes.yml')$$);
