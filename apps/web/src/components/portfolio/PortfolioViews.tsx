import { useNavigate } from '@tanstack/react-router';
import { OptionPositions } from '../journal/OptionPositions';
import { Positions } from '../journal/Positions';
import { AnalysisView } from './AnalysisView';
import { DividendCompare } from './DividendCompare';
import { HoldingsTable } from './HoldingsTable';
import { IncomeView } from './IncomeView';
import { NewsView } from './NewsView';
import { PerformanceView } from './PerformanceView';
import { ReviewView } from './ReviewView';
import { ExposureOnly, ExposurePanel, SummaryCard } from './Summary';
import { AutoGrid } from '../ui/kit';

/** The views ADR 0048 gives the Portfolio page, in its order; Review first. */
export const PORTFOLIO_VIEWS = [
  'overview',
  'review',
  'holdings',
  'analysis',
  'performance',
  'income',
  'news',
] as const;
export type PortfolioViewKey = (typeof PORTFOLIO_VIEWS)[number];

/**
 * One view by key. Each view loads its own data. Holdings carries the position cards (exit rules, edits and the
 * Sahm CSV import) and the options positions; Analysis carries exposure and the ETF look-through, all moved from
 * Journal (ADR 0048: Journal keeps what Khaled did, Portfolio what he holds).
 */
export function PortfolioView({ view }: { view: PortfolioViewKey }) {
  const navigate = useNavigate();
  // The home redesign's Portfolio page (ADR 0059): the summary, the positions table, then exposure (sectors,
  // correlated pairs, stress scenarios) beside the review of what needs attention.
  if (view === 'overview')
    return (
      <div className="flex flex-col gap-3">
        <SummaryCard />
        <HoldingsTable />
        <AutoGrid min={380} className="items-start">
          <ExposureOnly />
          <ReviewView />
        </AutoGrid>
      </div>
    );
  if (view === 'review') return <ReviewView />;
  if (view === 'holdings')
    return (
      <div className="flex flex-col gap-3">
        <HoldingsTable />
        <Positions onTrade={() => void navigate({ to: '/journal', search: { view: 'sizer' } })} />
        <OptionPositions />
      </div>
    );
  if (view === 'analysis')
    return (
      <AutoGrid min={380} className="items-start">
        <AnalysisView />
        <ExposurePanel />
      </AutoGrid>
    );
  if (view === 'performance') return <PerformanceView />;
  if (view === 'income')
    return (
      <AutoGrid min={380} className="items-start">
        <IncomeView />
        <DividendCompare />
      </AutoGrid>
    );
  return <NewsView />;
}
