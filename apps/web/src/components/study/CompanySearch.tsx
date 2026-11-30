import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { normalizeTicker } from '@marsad/core';
import {
  loadMarketCalendar,
  searchText,
  searchTickers,
  type TickerHit,
} from '../../lib/tickerSearch';
import { TickerHitRow } from '../search/TickerHitRow';
import { t } from '../../strings';

const s = t.study;

/**
 * Search by ticker or company name. Stocks and ETFs with their delayed prices appear while you type (ADR 0060);
 * Enter opens an exact ticker, or the only match, or the text as a ticker when it is a valid one.
 */
export function CompanySearch({
  id,
  label,
  showLabel = false,
  button = false,
  className = '',
}: {
  id: string;
  label: string;
  /** Show the label above the field (the list page); otherwise it names the field for assistive technology. */
  showLabel?: boolean;
  /** An Open button beside the field (the list page); the header submits with Enter. */
  button?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [term, setTerm] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setTerm(searchText(text)), 200);
    return () => clearTimeout(id);
  }, [text]);
  const found = useQuery({
    queryKey: ['ticker-search', term],
    queryFn: () => searchTickers(term),
    enabled: term !== '',
    staleTime: 60_000,
  });
  const calendar = useQuery({ queryKey: ['market-calendar'], queryFn: loadMarketCalendar });
  const matches: TickerHit[] = term !== '' ? (found.data ?? []) : [];

  const go = (ticker: string) => {
    setText('');
    setTerm('');
    void navigate({ to: '/study/$ticker', params: { ticker } });
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const q = text.trim();
    if (q === '') return;
    setError(null);
    const hits = await searchTickers(q).catch(() => [] as TickerHit[]);
    const asTicker = normalizeTicker(q);
    const exact = hits.find((m) => m.ticker === asTicker);
    if (exact) return go(exact.ticker);
    if (hits.length === 1 && hits[0]) return go(hits[0].ticker);
    if (hits.length > 1) return setTerm(searchText(q));
    if (asTicker) return go(asTicker);
    setError(/^[A-Za-z0-9 .&-]+$/.test(q) ? s.ui.searchNone(q) : s.badTicker(q));
  }

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <form onSubmit={submit} role="search" className="flex flex-col gap-1.5">
        <label htmlFor={id} className={showLabel ? 'text-sm text-ink3' : 'sr-only'}>
          {label}
        </label>
        <div className="flex gap-2">
          <span className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              size={16}
              className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink3"
            />
            <input
              id={id}
              type="search"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              placeholder={s.search}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby={error ? `${id}-error` : undefined}
              className="min-h-11 w-full rounded-[10px] border border-line-strong bg-surface ps-9 pe-3 text-[15px] text-ink placeholder:text-ink3"
            />
          </span>
          {button && (
            <button
              type="submit"
              className="min-h-11 rounded-lg bg-accent px-5 text-sm font-semibold text-accent-ink"
            >
              {s.open}
            </button>
          )}
        </div>
      </form>
      {term !== '' && found.isFetching && (
        <p role="status" className="text-xs text-ink3">
          {s.ui.searching}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-crit">
          {error}
        </p>
      )}
      {matches.length > 0 && (
        <nav aria-label={s.ui.searchMatches}>
          <ul className="flex flex-col rounded-[10px] border border-line bg-surface">
            {matches.map((m) => (
              <li key={m.ticker} className="border-b border-line last:border-b-0">
                <Link
                  to="/study/$ticker"
                  params={{ ticker: m.ticker }}
                  onClick={() => go(m.ticker)}
                  className="flex min-h-11 items-center gap-3 px-3 py-1 text-sm"
                >
                  <TickerHitRow hit={m} now={new Date()} calendar={calendar.data ?? null} />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
