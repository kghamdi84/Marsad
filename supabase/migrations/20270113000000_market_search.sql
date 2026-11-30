-- Search with current prices (ADR 0060). Additive: two tables, one search function, two source_status rows.
--
-- market_quotes: the whole-market delayed snapshot, one row per ticker, overwritten each run (no history). Written by
-- the massive-quotes workflow with the secret key. Owner-only: showing Massive Stocks Starter prices to members may
-- count as redistribution under the plan terms, so members do not read it until Khaled has checked them.
create table public.market_quotes (
  ticker text primary key check (ticker ~ '^[A-Z][A-Z0-9.-]{0,9}$'),
  price numeric not null check (price > 0),
  previous_close numeric check (previous_close > 0),
  change numeric,
  day_volume numeric check (day_volume >= 0),
  quote_kind text not null check (quote_kind in ('snapshot', 'last_close')),
  price_time timestamptz,
  session_date date,
  plan_tier text not null default 'delayed' check (plan_tier in ('real-time', 'delayed', 'end-of-day', 'unknown')),
  fetched_at timestamptz not null
) with (fillfactor = 80);

alter table public.market_quotes enable row level security;
create policy market_quotes_owner_read on public.market_quotes
  for select to authenticated using (private.is_mfa() and private.is_app_owner());
revoke all on public.market_quotes from anon, authenticated;
grant select on public.market_quotes to authenticated;

-- market_tickers: the ticker directory (names, types, CIK and FIGI of every active stock, ETF and ADR), refreshed
-- daily with the reference data. Members read it, like `instruments`: it names what can be searched, not prices.
create table public.market_tickers (
  ticker text primary key check (ticker ~ '^[A-Z][A-Z0-9.-]{0,9}$'),
  name text not null check (char_length(name) between 1 and 200),
  type text not null check (type in ('CS', 'ETF', 'ADRC')),
  cik text check (cik ~ '^[0-9]{10}$'),
  composite_figi text check (composite_figi ~ '^BBG[A-Z0-9]{9}$'),
  share_class_figi text check (share_class_figi ~ '^BBG[A-Z0-9]{9}$'),
  primary_exchange text,
  active boolean not null default true,
  seen_at timestamptz not null
);
create index market_tickers_name_idx on public.market_tickers (lower(name) text_pattern_ops);

alter table public.market_tickers enable row level security;
create policy market_tickers_member_read on public.market_tickers
  for select to authenticated using (private.is_member());
revoke all on public.market_tickers from anon, authenticated;
grant select on public.market_tickers to authenticated;

-- Ticker or company search with the delayed price, in one round trip. Security invoker: it runs as the caller, so
-- row-level security applies (a member gets names without prices). An exact ticker comes first, then tickers that
-- start with the text, then names that contain it; the directory and the SEC instruments are merged by ticker.
create function public.search_tickers(q text, lim integer default 8)
returns table (
  ticker text,
  name text,
  kind text,
  cik text,
  figi text,
  price numeric,
  previous_close numeric,
  change numeric,
  quote_kind text,
  price_time timestamptz,
  fetched_at timestamptz,
  plan_tier text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with term as (
    -- Letters, digits, spaces, dots, ampersands and dashes only: LIKE wildcards never reach the patterns.
    select upper(btrim(regexp_replace(coalesce(q, ''), '[^A-Za-z0-9 .&-]', '', 'g'))) as up,
           lower(btrim(regexp_replace(coalesce(q, ''), '[^A-Za-z0-9 .&-]', '', 'g'))) as low
  ),
  found as (
    select t.ticker, t.name, t.type as kind, t.cik, t.composite_figi as figi, 0 as src
    from public.market_tickers t, term
    where term.up <> '' and t.active
      and (t.ticker like term.up || '%' or lower(t.name) like '%' || term.low || '%')
    union all
    select i.ticker, i.name, null, i.cik, i.figi, 1
    from public.instruments i, term
    where term.up <> '' and i.active
      and (i.ticker like term.up || '%' or lower(i.name) like '%' || term.low || '%')
  ),
  one as (
    select distinct on (f.ticker) f.* from found f order by f.ticker, f.src
  )
  select o.ticker, o.name, o.kind, o.cik, o.figi,
         m.price, m.previous_close, m.change, m.quote_kind, m.price_time, m.fetched_at, m.plan_tier
  from one o
  cross join term
  left join public.market_quotes m on m.ticker = o.ticker
  order by
    case when o.ticker = term.up then 0 when o.ticker like term.up || '%' then 1 else 2 end,
    char_length(o.ticker),
    o.ticker
  limit least(greatest(coalesce(lim, 8), 1), 20)
$$;
revoke execute on function public.search_tickers(text, integer) from public, anon;
grant execute on function public.search_tickers(text, integer) to authenticated;

insert into public.source_status (source, display_name, plan_tier, note)
values
  (
    'massive_market',
    'Massive (prices for search)',
    'delayed',
    'Whole-market snapshot, 15 minutes delayed (ADR 0060). Every 5 minutes in the regular session.'
  ),
  (
    'massive_directory',
    'Massive (ticker directory)',
    'end-of-day',
    'Names, types and identifiers of every active stock, ETF and ADR, daily (ADR 0060).'
  )
on conflict (source) do nothing;
