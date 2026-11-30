import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Info } from '../Info';
import { SkeletonCards } from '../Card';
import { Hero } from './Hero';
import { RegimeSummaryGrid } from './SummaryCards';
import { HEADING_ID, WHY_ID, type Target } from './areas';
import { loadRegime } from '../../lib/regime';
import { t } from '../../strings';

const r = t.regime;

/** Move focus to a summary row's target after the view has rendered, without a second scroll. */
function focusTarget(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

/**
 * The Markets page's regime view (ADR 0048; it was the Regime page): the label card with "Why this label" first,
 * then one even summary card per gauge (ADR 0060), each opening its own detail page with a history chart and the
 * full card. A summary row scrolls to its card and moves focus there.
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
          <RegimeSummaryGrid data={d} />
        </>
      )}
    </div>
  );
}
