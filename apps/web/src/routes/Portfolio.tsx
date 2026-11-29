import { Segmented } from '../components/Card';
import { Info } from '../components/Info';
import { PageTitle } from '../components/ui/kit';
import { PORTFOLIO_VIEWS, PortfolioView } from '../components/portfolio/PortfolioViews';
import { PortfolioSummary } from '../components/portfolio/Summary';
import { useView } from '../lib/view';
import { t } from '../strings';

const p = t.portfolio;

/**
 * Portfolio (ADR 0048, taken out of Journal; home redesign layout, ADR 0059): opens on the overview grid (summary,
 * positions, exposure and what needs attention); the other views sit behind the switch in the header. The view is
 * in the URL (`?view=`), so a brief or an alert can link straight to it; the device remembers the last one.
 */
export function Portfolio() {
  const [view, setView] = useView('marsad.portfolio.view', PORTFOLIO_VIEWS, 'overview');
  return (
    <div className="flex flex-col gap-3">
      <PageTitle
        page="portfolio"
        aside={
          <span className="flex flex-wrap items-center gap-2">
            <Segmented
              label={p.viewsLabel}
              options={PORTFOLIO_VIEWS.map((k) => ({ key: k, label: p.views[k] }))}
              value={view}
              onChange={setView}
            />
            <Info>{p.pageIntro}</Info>
          </span>
        }
      />
      {view !== 'overview' && <PortfolioSummary />}
      <PortfolioView view={view} />
    </div>
  );
}
