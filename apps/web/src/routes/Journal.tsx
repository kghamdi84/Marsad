import { useSearch } from '@tanstack/react-router';
import { Info } from '../components/Info';
import { TabList, TabPanel } from '../components/Card';
import { PageTitle } from '../components/ui/kit';
import { Sizer } from '../components/journal/Sizer';
import { Trades } from '../components/journal/Trades';
import { WeeklyReview } from '../components/journal/WeeklyReview';
import { useView } from '../lib/view';
import { t } from '../strings';

const j = t.journal;

/** What Khaled did (ADR 0048); the holdings and portfolio views moved to the Portfolio page. */
export const JOURNAL_VIEWS = ['trades', 'sizer', 'review'] as const;
const TABS = JOURNAL_VIEWS;
type JournalTab = (typeof TABS)[number];

/** A ticker passed by a "Size a trade" link (`?ticker=`), when it looks like one. */
function useTickerParam(): string {
  const { ticker }: { ticker?: unknown } = useSearch({ strict: false });
  return typeof ticker === 'string' && /^[A-Za-z][A-Za-z0-9.-]{0,9}$/.test(ticker)
    ? ticker.toUpperCase()
    : '';
}

function Section({ tab }: { tab: JournalTab }) {
  const ticker = useTickerParam();
  // A new ticker from a link starts a fresh sizer with it filled in.
  if (tab === 'sizer') return <Sizer key={ticker} initialTicker={ticker} />;
  if (tab === 'review') return <WeeklyReview />;
  return <Trades />;
}

/**
 * Journal (ADR 0048): what Khaled did. Trades with their adherence, the sizer with the checklist and the manual
 * Sahm ticket, and the weekly review, one at a time behind the header tabs (home redesign, ADR 0059); the view
 * is in the URL (`?view=`).
 */
export function Journal() {
  const [tab, setTab] = useView<JournalTab>('marsad.journal.tab', TABS, 'trades');
  return (
    <div className="flex flex-col gap-3">
      <PageTitle
        page="journal"
        aside={
          <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
            <TabList
              label={j.ui.tabsLabel}
              idPrefix="journal"
              variant="header"
              options={TABS.map((k) => ({ key: k, label: j.ui.tabs[k] ?? k }))}
              value={tab}
              onChange={setTab}
            />
            <Info>{j.intro}</Info>
          </div>
        }
      />
      <TabPanel idPrefix="journal" value={tab}>
        <Section tab={tab} />
      </TabPanel>
    </div>
  );
}
