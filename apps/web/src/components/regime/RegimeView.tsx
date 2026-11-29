import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { seriesDifference } from '@marsad/core';
import { Info } from '../Info';
import { SkeletonCards, cardClass } from '../Card';
import { AutoGrid } from '../ui/kit';
import { Breadth } from './Breadth';
import { Capitulation } from './Capitulation';
import { EventStudy } from './EventStudy';
import { FearGreed } from './FearGreed';
import { Geopolitics } from './Geopolitics';
import { Hero } from './Hero';
import { MeasuresCard } from './Measures';
import { QualityScreen } from './QualityScreen';
import { Recession } from './Recession';
import { Rotation } from './Rotation';
import { HEADING_ID, WHY_ID, type Target } from './areas';
import { loadRegime, type RegimeData } from '../../lib/regime';
import { t } from '../../strings';

const r = t.regime;

/** Move focus to a summary row's target after the view has rendered, without a second scroll. */
function focusTarget(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

/** Volatility, uncertainty and credit with the date and 1-year percentile of each series. */
function Measures({ d }: { d: RegimeData }) {
  const v = r.volatility;
  const c = r.credit;
  const un = r.uncertainty;
  return (
    <div className="flex flex-col gap-3">
      <AutoGrid min={380} className="items-start">
        <MeasuresCard
          id="volatility"
          title={v.title}
          rows={[
            { label: v.vix, obs: d.series['VIXCLS'] ?? [] },
            { label: v.vix3m, obs: d.series['VXVCLS'] ?? [] },
          ]}
          notes={[`${v.contango} ${v.backwardation}`, v.source]}
        />
        <MeasuresCard
          id="uncertainty"
          title={un.title}
          rows={[
            { label: un.gpr, obs: d.gpr, digits: 1 },
            { label: un.epu, obs: d.series['USEPUINDXD'] ?? [], digits: 1 },
          ]}
          notes={[un.source]}
        />
      </AutoGrid>
      <MeasuresCard
        id="credit"
        title={c.title}
        rows={[
          { label: c.hy, obs: d.series['BAMLH0A0HYM2'] ?? [] },
          { label: c.ig, obs: d.series['BAMLC0A0CM'] ?? [] },
          {
            label: c.hyIg,
            obs: seriesDifference(d.series['BAMLH0A0HYM2'] ?? [], d.series['BAMLC0A0CM'] ?? []),
          },
          { label: c.dgs10, obs: d.series['DGS10'] ?? [] },
          { label: c.curve3m, obs: d.series['T10Y3M'] ?? [] },
          { label: c.curve2y, obs: d.series['T10Y2Y'] ?? [] },
        ]}
        notes={[c.source]}
      />
    </div>
  );
}

/**
 * The Markets page's regime view (ADR 0048; it was the Regime page), laid out as the home redesign's Regime page
 * (ADR 0059): the label card with "Why this label" first, then every gauge and context card in the 380 px grid,
 * none behind a switch. A summary row scrolls to its card and moves focus there.
 */
export function RegimeView() {
  const q = useQuery({ queryKey: ['regime'], queryFn: loadRegime });
  const [jump, setJump] = useState<{ id: string; n: number } | null>(null);
  useEffect(() => {
    if (!jump) return;
    document.getElementById(jump.id)?.scrollIntoView({ block: 'start' });
    focusTarget(jump.id);
  }, [jump]);
  const go = (to: Target) => {
    const n = (jump?.n ?? 0) + 1;
    setJump({ id: to.area === 'why' ? WHY_ID : HEADING_ID[to.view], n });
  };
  const d = q.data;
  return (
    <div className="flex flex-col gap-3">
      <Info>{r.intro}</Info>
      {q.isPending && <SkeletonCards />}
      {q.isError && (
        <p role="alert" className="text-down">
          {q.error.message}
        </p>
      )}
      {d && (
        <>
          <Hero data={d} go={go} />
          <AutoGrid min={380} className="items-start">
            <Recession data={d} />
            <FearGreed data={d} />
            <Capitulation data={d} />
            <EventStudy data={d} />
            <Breadth data={d} />
            <Rotation data={d} />
            <Geopolitics data={d} />
            <div className={cardClass}>
              <QualityScreen capitulationOn={d.capitulation.latest?.state === 'on'} />
            </div>
          </AutoGrid>
          <Measures d={d} />
        </>
      )}
    </div>
  );
}
