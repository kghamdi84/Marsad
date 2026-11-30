-- Delayed strip prices owner-only (ADR 0057 addendum 2, Khaled 2026-11-30: "make strip prices owner-only for now").
-- Showing Massive Stocks Starter prices to members may count as redistribution under the plan terms, the same reason
-- `market_quotes` is owner-only (ADR 0060). Until Khaled has checked the terms, members read no stored quote; their
-- screens keep the stored daily close, which they still read. No data changes: only the read policy is replaced.
drop policy price_quotes_member_read on public.price_quotes;
create policy price_quotes_owner_read on public.price_quotes
  for select to authenticated using (private.is_mfa() and private.is_app_owner());
