/**
 * The ticker directory (ADR 0060): names, types and identifiers of every active US stock and ETF, from Massive
 * reference tickers. Endpoint and fields confirmed with the Massive connector's endpoint search and a real response
 * recorded on 2026-11-30 (fixtures/massive/reference-tickers-etf-2026-11-30-sample.json). Search uses it to name ETFs
 * and to match by CIK or FIGI, not by ticker alone (integrity rule 8). A row without a ticker or a name is skipped.
 */
import type { HttpClient } from '../http.js';
import type { MassiveConfig } from './massive.js';
import { paged } from './massive-breadth.js';
import type { AdapterResult } from './result.js';

/** Common stocks, ETFs and ADRs: what a search for a listed ticker can mean. */
export const DIRECTORY_TYPES = ['CS', 'ETF', 'ADRC'] as const;
export type DirectoryType = (typeof DIRECTORY_TYPES)[number];

export interface DirectoryTicker {
  ticker: string;
  name: string;
  type: DirectoryType;
  cik: string | null;
  compositeFigi: string | null;
  shareClassFigi: string | null;
  primaryExchange: string | null;
}

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const CIK = /^[0-9]{10}$/;
const FIGI = /^BBG[A-Z0-9]{9}$/;

const str = (v: unknown, re?: RegExp): string | null =>
  typeof v === 'string' && v.trim() !== '' && (!re || re.test(v)) ? v.trim() : null;

/** Parses one page of reference tickers of `type`; rows of another type, or without a ticker or name, are skipped. */
export function parseDirectory(items: readonly unknown[], type: DirectoryType): DirectoryTicker[] {
  const out: DirectoryTicker[] = [];
  for (const it of items) {
    if (!it || typeof it !== 'object') continue;
    const r = it as Record<string, unknown>;
    const ticker = str(r['ticker'], TICKER);
    const name = str(r['name']);
    if (!ticker || !name || r['type'] !== type) continue;
    out.push({
      ticker,
      name: name.slice(0, 200),
      type,
      cik: str(r['cik'], CIK),
      compositeFigi: str(r['composite_figi'], FIGI),
      shareClassFigi: str(r['share_class_figi'], FIGI),
      primaryExchange: str(r['primary_exchange']),
    });
  }
  return out;
}

/** Every active ticker of one type, 1,000 a page. */
export function fetchTickerDirectory(
  http: HttpClient,
  cfg: MassiveConfig,
  type: DirectoryType,
): Promise<AdapterResult<DirectoryTicker[]>> {
  return paged(
    http,
    cfg,
    `/v3/reference/tickers?market=stocks&type=${type}&active=true&limit=1000`,
    '/v3/reference/tickers',
    (items) => parseDirectory(items, type),
    30,
  );
}
