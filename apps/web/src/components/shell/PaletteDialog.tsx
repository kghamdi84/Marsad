import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { filterPalette, type PaletteItem } from './CommandPalette';
import { useHome } from './prefs';
import { TickerHitRow } from '../search/TickerHitRow';
import { loadMarketCalendar, searchText, searchTickers } from '../../lib/tickerSearch';

/** Wait this long after the last key before asking the database (ADR 0060). */
const SEARCH_DEBOUNCE_MS = 200;

/** The open command palette; see `CommandPalette`. */
export function PaletteDialog({
  onClose,
  items,
  adhoc,
}: {
  onClose: () => void;
  items: readonly PaletteItem[];
  adhoc: (ticker: string) => PaletteItem[];
}) {
  const h = useHome();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  // Stocks and ETFs with their delayed prices (ADR 0060), asked for once typing pauses.
  const [term, setTerm] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setTerm(searchText(query)), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [query]);
  const market = useQuery({
    queryKey: ['ticker-search', term],
    queryFn: () => searchTickers(term),
    enabled: term !== '',
    staleTime: 60_000,
  });
  const calendar = useQuery({ queryKey: ['market-calendar'], queryFn: loadMarketCalendar });
  const now = new Date();
  const list = useMemo(() => {
    const local = filterPalette(items, query, adhoc);
    const hits: PaletteItem[] = (term !== '' ? (market.data ?? []) : []).map((hit) => ({
      id: `m:${hit.ticker}`,
      group: 'market',
      label: hit.ticker,
      hit,
      // Study opens it; Quick look stays in the ticker rows.
      run: adhoc(hit.ticker).find((i) => i.id.startsWith('s:'))?.run ?? (() => undefined),
    }));
    // The local order stays (pages first, so "Ask" then Enter opens Ask); market results follow it.
    return [...local, ...hits];
  }, [items, query, adhoc, term, market.data]);
  useEffect(() => {
    const back = document.activeElement;
    requestAnimationFrame(() => input.current?.focus());
    return () => {
      if (back instanceof HTMLElement) back.focus();
    };
  }, []);
  const run = (i: PaletteItem | undefined) => {
    if (!i) return;
    onClose();
    i.run();
  };
  const groups = (['tickers', 'pages', 'market', 'actions'] as const).filter((g) =>
    list.some((i) => i.group === g),
  );
  const label = {
    tickers: h.palette.tickers,
    market: h.palette.market,
    pages: h.palette.pages,
    actions: h.palette.actions,
  };
  return (
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-[100] bg-scrim" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={h.palette.title}
        className="fixed start-1/2 top-[12vh] z-[101] flex w-[min(560px,calc(100vw-32px))] -translate-x-1/2 flex-col overflow-hidden rounded-[10px] border border-line-strong bg-surface shadow-2xl rtl:translate-x-1/2"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setCursor((c) => Math.min(c + 1, list.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setCursor((c) => Math.max(c - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            run(list[cursor]);
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-line px-3 text-ink3">
          <Search aria-hidden="true" size={16} strokeWidth={1.6} />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            placeholder={h.palette.placeholder}
            aria-label={h.palette.placeholder}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={list[cursor] ? `pal-${cursor}` : undefined}
            className="h-11 min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink3"
          />
        </div>
        <div
          id="palette-list"
          role="listbox"
          aria-label={h.palette.title}
          className="max-h-[52vh] overflow-y-auto p-1.5"
        >
          {list.length === 0 && !market.isFetching && (
            <p className="px-2.5 py-3 text-[13px] text-ink3">{h.palette.none}</p>
          )}
          {term !== '' && market.isFetching && (
            <p role="status" className="px-2.5 py-1.5 text-[11px] text-ink3">
              {h.palette.searching}
            </p>
          )}
          {market.isError && (
            <p role="alert" className="px-2.5 py-1.5 text-[11px] text-warn">
              {h.palette.searchFailed}
            </p>
          )}
          {groups.map((g) => (
            <div key={g} role="group" aria-label={label[g]}>
              <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-ink3">{label[g]}</p>
              {list.map((it, idx) =>
                it.group !== g ? null : (
                  <div
                    key={it.id}
                    id={`pal-${idx}`}
                    role="option"
                    aria-selected={idx === cursor}
                    onMouseEnter={() => setCursor(idx)}
                    onClick={() => run(it)}
                    className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 text-[13px] pointer-coarse:min-h-11 ${it.hit ? 'min-h-11 py-1' : ''} ${
                      idx === cursor ? 'bg-elev text-ink' : 'text-ink2'
                    }`}
                  >
                    {it.hit ? (
                      <TickerHitRow hit={it.hit} now={now} calendar={calendar.data ?? null} />
                    ) : (
                      <>
                        <span className="min-w-0 flex-1 truncate">{it.label}</span>
                        {it.hint && <span className="text-[11px] text-ink3">{it.hint}</span>}
                      </>
                    )}
                  </div>
                ),
              )}
            </div>
          ))}
        </div>
        <p className="border-t border-line px-3 py-2 text-[11px] text-ink3">{h.palette.hint}</p>
      </div>
    </>
  );
}
