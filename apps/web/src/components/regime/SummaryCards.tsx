import { useQuery } from '@tanstack/react-query';
import { breadthReading, seriesSnapshot, topicSummary, type Obs } from '@marsad/core';
import { CardGrid, MoreLink, SummaryCard, SummaryRow } from '../ui/SummaryCard';
import { Num, Pill } from '../ui/kit';
import { HORIZONS, arrowPct, fixed, toneClass } from './format';
import { LEVEL_TONE, signalShort } from './Recession';
import { useRotation } from './Rotation';
import { toneText } from './FearGreed';
import { REGIME_CARDS, type RegimeCard } from './cards';
import { dayMonth } from '../../lib/dates';
import { loadQualityScreen } from '../../lib/quality';
import type { RegimeData } from '../../lib/regime';
import { t } from '../../strings';
import { regimeCards } from '../../strings/regimeCards';

const r = t.regime;
const u = r.ui;
const c = regimeCards;

/** The footer link to a card's detail page (ADR 0060). */
function More({ card }: { card: RegimeCard }) {
  return <MoreLink to={`/markets/regime/${card}`} card={REGIME_CARDS[card].title} />;
}

const unavailable = <span className="text-ink3">{c.unavailable}</span>;

function RecessionSummary({ data }: { data: RegimeData }) {
  const last = data.days.at(-1);
  const missing = last ? last.signals.filter((s) => s.value === null).length : 0;
  return (
    <SummaryCard
      id="recession"
      title={r.recession.title}
      state={
        last ? (
          <Pill tone={LEVEL_TONE[last.recessionLevel] ?? 'neutral'} className="font-semibold">
            {r.recession.level[last.recessionLevel] ?? last.recessionLevel}
          </Pill>
        ) : null
      }
      headline={
        last ? (r.recession.level[last.recessionLevel] ?? last.recessionLevel) : unavailable
      }
      why={last ? c.recessionWhy(last.triggered, last.available) : c.notYet}
      warning={missing > 0 ? c.recessionGap(missing) : undefined}
      source={c.sources.recession}
      asOf={last ? dayMonth(last.date) : null}
      more={<More card="recession" />}
    >
      {last?.signals.map((s) => (
        <SummaryRow
          key={s.id}
          label={r.recession.names[s.id] ?? s.id}
          value={
            <span className={s.state === 'triggered' ? 'text-down' : ''}>
              {signalShort(s)} · {r.recession.states[s.state] ?? s.state}
            </span>
          }
        />
      ))}
    </SummaryCard>
  );
}

function FearGreedSummary({ data }: { data: RegimeData }) {
  const days = data.fearGreed;
  const fg = days.filter((d) => d.composite !== null).at(-1);
  const newest = days.at(-1);
  const value = fg?.composite == null ? null : Math.round(fg.composite);
  const idx = fg ? days.indexOf(fg) : -1;
  const ago = idx >= 21 ? days[idx - 21] : undefined;
  const warnings = [
    fg && fg.available < 7 ? c.fgMissing(7 - fg.available) : null,
    newest && fg && newest.date !== fg.date
      ? c.fgPartial(dayMonth(newest.date), newest.available)
      : null,
  ].filter((x): x is string => x !== null);
  return (
    <SummaryCard
      id="fear-greed"
      title={r.fearGreed.title}
      state={fg ? <Pill tone="neutral">{c.fgWhy(fg.available)}</Pill> : null}
      headline={
        fg && value !== null ? (
          <>
            <Num>{value}</Num>{' '}
            <span className={toneText(value)}>{r.fearGreed.labels[fg.label ?? ''] ?? ''}</span>
          </>
        ) : (
          unavailable
        )
      }
      why={fg ? undefined : r.ui.summary.fgNone}
      warning={warnings.length > 0 ? warnings.join(' ') : undefined}
      source={c.sources.fearGreed}
      asOf={fg ? dayMonth(fg.date) : null}
      more={<More card="fear-greed" />}
    >
      <SummaryRow
        label={c.fgMonthAgo}
        value={ago?.composite == null ? c.unavailable : <Num>{Math.round(ago.composite)}</Num>}
        note={ago ? dayMonth(ago.date) : undefined}
      />
    </SummaryCard>
  );
}

function CapitulationSummary({ data }: { data: RegimeData }) {
  const latest = data.capitulation.latest;
  const met = latest ? latest.conditions.filter((x) => x.met === true).length : 0;
  const missing = latest ? latest.conditions.filter((x) => x.value === null).length : 0;
  const failed = latest ? latest.conditions.some((x) => x.met === false) : false;
  // On only when all 4 are met: with inputs missing it reads "Incomplete" unless a known input already fails, and
  // the missing count shows either way. Never a calm state that hides missing data (ADR 0060).
  const word = !latest
    ? null
    : missing > 0 && latest.state !== 'on' && !failed
      ? c.capIncomplete
      : r.capitulation.state[latest.state];
  return (
    <SummaryCard
      id="capitulation"
      title={r.capitulation.title}
      state={
        word ? (
          <Pill tone={latest?.state === 'on' ? 'warn' : missing > 0 ? 'warn' : 'neutral'}>
            <span data-testid="capitulation-summary-state">{word}</span>
          </Pill>
        ) : null
      }
      headline={word ?? unavailable}
      why={latest ? c.capWhy(met) : r.ui.summary.capNone}
      warning={missing > 0 && latest?.state !== 'on' ? c.capMissing(missing) : undefined}
      source={c.sources.capitulation}
      asOf={latest ? dayMonth(latest.date) : null}
      more={<More card="capitulation" />}
    >
      <p className="text-xs text-ink2">{c.capBear}</p>
    </SummaryCard>
  );
}

function EventStudySummary({ data }: { data: RegimeData }) {
  const today = data.days.at(-1)?.label;
  const cond = today ?? 'all-days';
  const at = (h: number) => data.stats.find((x) => x.condition === cond && x.horizon === h);
  const any = data.stats[0];
  return (
    <SummaryCard
      id="study"
      title={r.study.title}
      state={null}
      headline={today ? c.studyHeadline(r.labels[today] ?? today) : unavailable}
      source={c.sources.study}
      asOf={any ? dayMonth(any.dataTo) : null}
      more={<More card="event-study" />}
    >
      {data.stats.length === 0 ? (
        <p className="text-ink3">{c.studyNone}</p>
      ) : (
        HORIZONS.map((h) => {
          const x = at(h);
          return (
            <SummaryRow
              key={h}
              label={c.studyRow(h)}
              value={
                !x || !x.sufficient || x.median === null ? (
                  <span className="text-ink3">{c.studyFew(x?.n ?? 0)}</span>
                ) : (
                  <Num className={toneClass(x.median)}>
                    {c.studyMedian(arrowPct(x.median), x.n)}
                  </Num>
                )
              }
            />
          );
        })
      )}
    </SummaryCard>
  );
}

export function BreadthSummary({ data }: { data: RegimeData }) {
  const last = data.breadth.at(-1);
  const now = last ? breadthReading(last) : null;
  const pctText = (v: number | null) => (v === null ? r.noData : `${fixed(v, 1)}%`);
  return (
    <SummaryCard
      id="breadth"
      title={r.breadth.title}
      state={null}
      headline={now ? c.breadthHeadline(pctText(now.pctAbove200)) : unavailable}
      why={last ? c.breadthMembers(last.members) : c.notYet}
      source={c.sources.breadth}
      asOf={last ? dayMonth(last.date) : null}
      more={<More card="breadth" />}
    >
      {now && (
        <>
          <SummaryRow label={c.breadthAbove50} value={pctText(now.pctAbove50)} />
          <SummaryRow label={c.breadthAbove200} value={pctText(now.pctAbove200)} />
          <SummaryRow label={c.breadthNet} value={<Num>{now.netNewHighs}</Num>} />
          <SummaryRow label={c.breadthUp} value={pctText(now.upVolumePct)} />
        </>
      )}
    </SummaryCard>
  );
}

function RotationSummary({ data }: { data: RegimeData }) {
  const { rot, rows } = useRotation(data);
  const ranked = rows.filter((x) => x.m1 !== null);
  const top = ranked.slice(0, 2);
  const bottom = ranked.length > 2 ? ranked.slice(-2) : [];
  const lead = ranked[0];
  const lag = ranked.at(-1);
  const name = (tk: string) => r.rotation.names[tk] ?? tk;
  return (
    <SummaryCard
      id="rotation"
      title={r.rotation.title}
      state={null}
      headline={
        lead && lag && ranked.length > 1 ? c.rotationHeadline(lead.ticker, lag.ticker) : unavailable
      }
      why={c.rotationWhy}
      source={c.sources.rotation}
      asOf={rot.asOf ? dayMonth(rot.asOf) : null}
      more={<More card="rotation" />}
    >
      {[...top, ...bottom].map((x) => (
        <SummaryRow
          key={x.ticker}
          label={`${x.ticker} · ${name(x.ticker)}`}
          value={<Num className={toneClass(x.m1 ?? 0)}>{arrowPct(x.m1 ?? 0)}</Num>}
        />
      ))}
    </SummaryCard>
  );
}

function GeopoliticsSummary({ data }: { data: RegimeData }) {
  const last = data.topics.at(-1);
  const sum = last ? topicSummary(data.topics, last.date) : null;
  const top = sum
    ? [...sum.readings].sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1))[0]
    : undefined;
  const gpr = seriesSnapshot(data.gpr);
  const epu = seriesSnapshot(data.series['USEPUINDXD'] ?? []);
  const g = r.geopolitics;
  return (
    <SummaryCard
      id="geopolitics"
      title={g.title}
      state={null}
      headline={
        top && top.ratio !== null
          ? c.geoHeadline(g.names[top.topic] ?? top.topic, u.ratioX(fixed(top.ratio, 1)))
          : c.geoNoTopic
      }
      why={c.geoWhy}
      warning={gpr && gpr.n < 252 ? r.ui.summary.fewDays('GPR', gpr.n) : undefined}
      source={c.sources.geopolitics}
      asOf={last ? dayMonth(last.date) : null}
      more={<More card="geopolitics" />}
    >
      {gpr && (
        <SummaryRow
          label="GPR"
          value={c.percentileOf(r.ordinal(Math.round(gpr.percentile)))}
          note={gpr.date}
        />
      )}
      {epu && (
        <SummaryRow
          label="EPU"
          value={c.percentileOf(r.ordinal(Math.round(epu.percentile)))}
          note={epu.date}
        />
      )}
    </SummaryCard>
  );
}

function QualitySummary() {
  const q = useQuery({ queryKey: ['quality-screen'], queryFn: loadQualityScreen });
  const run = q.data?.run ?? null;
  return (
    <SummaryCard
      id="quality"
      title={r.quality.title}
      state={null}
      headline={
        run ? c.qualityHeadline(run.passed, run.eligible) : q.isError ? unavailable : c.qualityNone
      }
      why={run ? c.qualityWhy(run.fiscalYear) : undefined}
      warning={run?.insufficient ?? undefined}
      source={c.sources.quality}
      asOf={run ? dayMonth(run.asOf) : null}
      more={<More card="quality" />}
    >
      {(q.data?.rows ?? []).slice(0, 4).map((x) => (
        <SummaryRow
          key={x.ticker}
          label={
            <span className="block truncate">
              <span className="font-semibold text-ink">{x.ticker}</span> {x.name}
            </span>
          }
          value={<Num>{`${x.quality} · ${x.value}`}</Num>}
        />
      ))}
    </SummaryCard>
  );
}

/** One FRED series with its value, date and 1-year percentile. */
function MeasureRow({ label, obs, digits = 2 }: { label: string; obs: Obs[]; digits?: number }) {
  const snap = seriesSnapshot(obs);
  return (
    <SummaryRow
      label={label}
      note={
        snap
          ? `${snap.date} · ${c.percentileOf(r.ordinal(Math.round(snap.percentile)))}`
          : undefined
      }
      value={
        snap ? (
          <Num>{fixed(snap.value, digits)}</Num>
        ) : (
          <span className="text-ink3">{c.unavailable}</span>
        )
      }
    />
  );
}

export function MeasureSummary({
  id,
  card,
  title,
  rows,
  data,
}: {
  id: string;
  card: RegimeCard;
  title: string;
  rows: { label: string; key: string; digits?: number; obs?: Obs[] }[];
  data: RegimeData;
}) {
  const obsOf = (x: (typeof rows)[number]) => x.obs ?? data.series[x.key] ?? [];
  const first = rows[0] ? seriesSnapshot(obsOf(rows[0])) : null;
  return (
    <SummaryCard
      id={id}
      title={title}
      state={null}
      headline={first ? <Num>{fixed(first.value, rows[0]?.digits ?? 2)}</Num> : unavailable}
      why={rows[0]?.label}
      source={c.sources.measures}
      asOf={first ? first.date : null}
      more={<More card={card} />}
    >
      {rows.slice(1).map((x) => (
        <MeasureRow
          key={x.label}
          label={x.label}
          obs={obsOf(x)}
          {...(x.digits ? { digits: x.digits } : {})}
        />
      ))}
    </SummaryCard>
  );
}

/** One Regime card's summary, for the grid and for the top of its detail page. */
export function RegimeSummary({ card, data }: { card: RegimeCard; data: RegimeData }) {
  const v = r.volatility;
  const cr = r.credit;
  const un = r.uncertainty;
  switch (card) {
    case 'recession':
      return <RecessionSummary data={data} />;
    case 'fear-greed':
      return <FearGreedSummary data={data} />;
    case 'capitulation':
      return <CapitulationSummary data={data} />;
    case 'event-study':
      return <EventStudySummary data={data} />;
    case 'breadth':
      return <BreadthSummary data={data} />;
    case 'rotation':
      return <RotationSummary data={data} />;
    case 'geopolitics':
      return <GeopoliticsSummary data={data} />;
    case 'quality':
      return <QualitySummary />;
    case 'volatility':
      return (
        <MeasureSummary
          id="volatility"
          card="volatility"
          title={v.title}
          data={data}
          rows={[
            { label: v.vix, key: 'VIXCLS' },
            { label: v.vix3m, key: 'VXVCLS' },
          ]}
        />
      );
    case 'credit':
      return (
        <MeasureSummary
          id="credit"
          card="credit"
          title={cr.title}
          data={data}
          rows={[
            { label: cr.hy, key: 'BAMLH0A0HYM2' },
            { label: cr.ig, key: 'BAMLC0A0CM' },
            { label: cr.dgs10, key: 'DGS10' },
            { label: cr.curve3m, key: 'T10Y3M' },
          ]}
        />
      );
    case 'uncertainty':
      return (
        <MeasureSummary
          id="uncertainty"
          card="uncertainty"
          title={un.title}
          data={data}
          rows={[
            { label: un.gpr, key: 'gpr', obs: data.gpr, digits: 1 },
            { label: un.epu, key: 'USEPUINDXD', digits: 1 },
          ]}
        />
      );
  }
}

/** The grid's order: the regime calls first, then the measures. */
const GRID_ORDER: readonly RegimeCard[] = [
  'recession',
  'fear-greed',
  'capitulation',
  'event-study',
  'breadth',
  'rotation',
  'geopolitics',
  'quality',
  'volatility',
  'credit',
  'uncertainty',
];

/**
 * The Regime grid (ADR 0060): one summary card per gauge, even in height, each opening its own detail page. Every
 * value comes from the same stored rows and core functions as the detail cards; warnings stay on the summary.
 */
export function RegimeSummaryGrid({ data }: { data: RegimeData }) {
  return (
    <CardGrid>
      {GRID_ORDER.map((card) => (
        <RegimeSummary key={card} card={card} data={data} />
      ))}
    </CardGrid>
  );
}
