import { useEffect, useRef, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useParams } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { breadthReading, seriesDifference, type Obs } from '@marsad/core';
import { SkeletonCards, cardClass } from '../components/Card';
import { HistoryChart } from '../components/chart/HistoryChart';
import { Breadth } from '../components/regime/Breadth';
import { Capitulation } from '../components/regime/Capitulation';
import { EventStudy } from '../components/regime/EventStudy';
import { FearGreed } from '../components/regime/FearGreed';
import { Geopolitics } from '../components/regime/Geopolitics';
import { MeasuresCard } from '../components/regime/Measures';
import { QualityScreen } from '../components/regime/QualityScreen';
import { Recession } from '../components/regime/Recession';
import { Rotation } from '../components/regime/Rotation';
import { RegimeSummary } from '../components/regime/SummaryCards';
import { REGIME_CARDS, isRegimeCard, type RegimeCard } from '../components/regime/cards';
import { SummaryOnDetail } from '../components/ui/SummaryCard';
import { PageHeader } from '../components/ui/kit';
import { loadRegime, type RegimeData } from '../lib/regime';
import { t } from '../strings';
import { regimeCards } from '../strings/regimeCards';

const r = t.regime;
const c = regimeCards;

/** The history chart and the full card for each detail page; charts only where a year of stored data exists. */
function content(card: RegimeCard, d: RegimeData): { chart?: ReactNode; body: ReactNode } {
  const s = (k: string): Obs[] => d.series[k] ?? [];
  const v = r.volatility;
  const cr = r.credit;
  const un = r.uncertainty;
  switch (card) {
    case 'recession':
      return {
        chart: (
          <HistoryChart
            id="recession-chart"
            title={r.recession.names['curve'] ?? 'T10Y3M'}
            series={[{ label: 'T10Y3M', points: s('T10Y3M'), tone: 'ink' }]}
            threshold={{ value: 0, label: r.recession.rules['curve'] ?? '' }}
          />
        ),
        body: <Recession data={d} />,
      };
    case 'fear-greed':
      return {
        chart: (
          <HistoryChart
            id="fg-chart"
            title={r.fearGreed.title}
            series={[
              {
                label: r.fearGreed.title,
                points: d.fearGreed.flatMap((x) =>
                  x.composite === null ? [] : [{ date: x.date, value: x.composite }],
                ),
                tone: 'ink',
                digits: 0,
              },
            ]}
            threshold={{ value: 50, label: '50' }}
          />
        ),
        body: <FearGreed data={d} />,
      };
    case 'capitulation':
      return {
        chart: (
          <HistoryChart
            id="cap-chart"
            title={v.vix}
            series={[{ label: v.vix, points: s('VIXCLS'), tone: 'warn' }]}
            threshold={{ value: 30, label: '30' }}
          />
        ),
        body: <Capitulation data={d} />,
      };
    case 'event-study':
      return { body: <EventStudy data={d} /> };
    case 'breadth': {
      const rows = d.breadth.map((x) => breadthReading(x));
      const pts = (k: 'pctAbove50' | 'pctAbove200') =>
        rows.flatMap((x) => (x[k] === null ? [] : [{ date: x.date, value: x[k] as number }]));
      return {
        chart: (
          <HistoryChart
            id="breadth-chart"
            title={r.breadth.title}
            series={[
              { label: c.breadthAbove50, points: pts('pctAbove50'), tone: 'up', digits: 1 },
              {
                label: c.breadthAbove200,
                points: pts('pctAbove200'),
                tone: 'ink',
                dash: 'dashed',
                digits: 1,
              },
            ]}
          />
        ),
        body: <Breadth data={d} />,
      };
    }
    case 'rotation':
      return { body: <Rotation data={d} /> };
    case 'geopolitics':
      return { body: <Geopolitics data={d} /> };
    case 'quality':
      return {
        body: (
          <div className={cardClass}>
            <QualityScreen capitulationOn={d.capitulation.latest?.state === 'on'} />
          </div>
        ),
      };
    case 'volatility':
      return {
        chart: (
          <HistoryChart
            id="vol-chart"
            title={v.title}
            series={[
              { label: v.vix, points: s('VIXCLS'), tone: 'warn' },
              { label: v.vix3m, points: s('VXVCLS'), tone: 'ink', dash: 'dashed' },
            ]}
          />
        ),
        body: (
          <MeasuresCard
            id="volatility-detail"
            title={v.title}
            rows={[
              { label: v.vix, obs: s('VIXCLS') },
              { label: v.vix3m, obs: s('VXVCLS') },
            ]}
            notes={[`${v.contango} ${v.backwardation}`, v.source]}
          />
        ),
      };
    case 'credit':
      return {
        chart: (
          <HistoryChart
            id="credit-chart"
            title={cr.title}
            series={[
              { label: cr.hy, points: s('BAMLH0A0HYM2'), tone: 'down' },
              { label: cr.ig, points: s('BAMLC0A0CM'), tone: 'ink', dash: 'dashed' },
            ]}
          />
        ),
        body: (
          <MeasuresCard
            id="credit-detail"
            title={cr.title}
            rows={[
              { label: cr.hy, obs: s('BAMLH0A0HYM2') },
              { label: cr.ig, obs: s('BAMLC0A0CM') },
              { label: cr.hyIg, obs: seriesDifference(s('BAMLH0A0HYM2'), s('BAMLC0A0CM')) },
              { label: cr.dgs10, obs: s('DGS10') },
              { label: cr.curve3m, obs: s('T10Y3M') },
              { label: cr.curve2y, obs: s('T10Y2Y') },
            ]}
            notes={[cr.source]}
          />
        ),
      };
    case 'uncertainty':
      return {
        chart: (
          <HistoryChart
            id="unc-chart"
            title={un.gpr}
            series={[{ label: un.gpr, points: d.gpr, tone: 'warn', digits: 1 }]}
          />
        ),
        body: (
          <MeasuresCard
            id="uncertainty-detail"
            title={un.title}
            rows={[
              { label: un.gpr, obs: d.gpr, digits: 1 },
              { label: un.epu, obs: s('USEPUINDXD'), digits: 1 },
            ]}
            notes={[un.source]}
          />
        ),
      };
  }
}

/**
 * A Regime card's detail page (ADR 0060): the back link to the grid, the card's title, its summary (the headline,
 * any warning, the source and as-of), a history chart where a year of stored data exists, then the full card as before, with every figure, source, date and warning. It reads
 * the same query as the grid, so it opens at once from there and loads on its own from a link.
 */
export function RegimeDetail() {
  const { card } = useParams({ from: '/markets/regime/$card' });
  const q = useQuery({ queryKey: ['regime'], queryFn: loadRegime });
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    h1.current?.focus({ preventScroll: true });
  }, [card]);
  if (!isRegimeCard(card)) return <Navigate to="/markets" search={{ view: 'regime' }} />;
  const meta = REGIME_CARDS[card];
  const view = q.data ? content(card, q.data) : null;
  return (
    <div className="flex flex-col gap-3">
      <Link
        to="/markets"
        search={{ view: 'regime' }}
        hash={meta.heading}
        className="-mb-1 inline-flex min-h-11 items-center gap-1 self-start text-sm text-ink3 underline underline-offset-4"
      >
        <ChevronLeft aria-hidden="true" size={16} className="rtl:rotate-180" />
        {c.back}
      </Link>
      <div ref={h1} tabIndex={-1} className="outline-none focus-visible:outline-none">
        <PageHeader title={meta.title} subtitle={c.detailSubtitle} />
      </div>
      {q.isPending && <SkeletonCards heights={['15rem', '20rem']} />}
      {q.isError && (
        <p role="alert" className="text-down">
          {q.error.message}
        </p>
      )}
      {q.data && (
        <SummaryOnDetail.Provider value={true}>
          <RegimeSummary card={card} data={q.data} />
        </SummaryOnDetail.Provider>
      )}
      {view?.chart && <section className={cardClass}>{view.chart}</section>}
      {view?.body}
    </div>
  );
}
