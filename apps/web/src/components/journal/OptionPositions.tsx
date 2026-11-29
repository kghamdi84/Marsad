import { Tr } from '../../lib/display';
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MAX_LEGS,
  etDate,
  normalizeTicker,
  optionExitSignals,
  optionPositionView,
  toFixedHalfUp,
  validateOptionPosition,
  type OptionPosition,
} from '@marsad/core';
import { Button, ErrorText, Field } from '../ui';
import { Pill } from '../ui/kit';
import {
  addOptionPosition,
  closeOptionPosition,
  loadOptionPositions,
  type StoredOptionPosition,
} from '../../lib/optionPositions';
import { Sheet } from '../Sheet';
import { dayMonthYear } from '../../lib/dates';
import { t } from '../../strings';

const x = t.journal.options;
const usd = (v: number) => `${v < 0 ? '-' : ''}$${toFixedHalfUp(Math.abs(v), 2)}`;
const selectCls = 'min-h-11 rounded-lg border border-line-strong bg-canvas px-2 text-ink';
const usd0 = (v: number) => Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 });

function PositionCard({
  p,
  close,
}: {
  p: StoredOptionPosition;
  close: { value: number; asOf: string } | null;
}) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const today = etDate(new Date());
  const v = optionPositionView(p, close, today);
  const signals = optionExitSignals(p, v);
  const done = useMutation({
    mutationFn: () => closeOptionPosition(p.id, today, note),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['option-positions'] }),
  });
  const [open, setOpen] = useState(false);
  const legText = p.legs
    .map(
      (l) =>
        `${l.qty > 0 ? '+' : ''}${l.qty} ${p.underlying} ${l.strike} ${l.type} at ${toFixedHalfUp(l.price, 2)}`,
    )
    .join('; ');
  const sizes = [...new Set(p.legs.map((l) => Math.abs(l.qty)))];
  const legs = x.legLine(
    p.legs.map((l, i) => x.legShort(l.qty > 0, String(l.strike), l.type, i === 0)).join(', '),
    sizes.length === 1 ? x.nContracts(sizes[0] ?? 0) : sizes.map(x.nContracts).join(', '),
  );
  const gainFlex = v.maxGain ?? v.maxLoss;
  const met = signals.filter((sg) => sg.met);
  return (
    <li className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-ink">{p.label}</h3>
        <Pill>{x.dteLabel(v.dte)}</Pill>
      </div>
      <span className="text-xs text-ink3">{legs}</span>
      <div
        role="img"
        aria-label={x.barAria(
          `$${usd0(v.maxLoss)}`,
          v.maxGain === null ? x.unlimited : `$${usd0(v.maxGain)}`,
        )}
        className="flex h-[30px] overflow-hidden rounded-lg text-[13px] font-semibold whitespace-nowrap tabular-nums"
      >
        <span
          aria-hidden="true"
          className="flex items-center bg-down-soft px-2.5 text-down"
          style={{ flex: Math.abs(v.maxLoss) }}
        >
          ▼ −${usd0(v.maxLoss)}
        </span>
        <span aria-hidden="true" className="w-[3px] bg-ink" />
        <span
          aria-hidden="true"
          className="flex items-center justify-end bg-up-soft px-2.5 text-up"
          style={{ flex: Math.abs(gainFlex) }}
        >
          {v.maxGain === null ? x.unlimited : `▲ +$${usd0(v.maxGain)}`}
        </span>
      </div>
      <span className="text-[13px] text-ink2">
        {x.beExpiry(
          v.breakevens.map((be) => toFixedHalfUp(be, 2)).join(', '),
          dayMonthYear(p.expiry),
        )}
        {' \u00B7 '}
        {x.definedRisk}
      </span>
      {met.map((sg) => (
        <span key={sg.rule} className="text-[13px] font-semibold text-warn">
          {sg.text}
        </span>
      ))}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 self-end px-1 text-xs text-ink3 underline"
      >
        {x.details}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={x.detailsTitle(p.label)}>
        <div className="flex flex-col gap-1.5 text-sm">
          <p className="font-mono text-xs">{legText}</p>
          <p>
            {x.premium(v.netPremium >= 0, usd(Math.abs(v.netPremium)))}.{' '}
            {x.risk(usd(v.maxLoss), v.maxGain === null ? x.unlimited : usd(v.maxGain))}.
          </p>
          <p>{x.breakevens(v.breakevens.map((be) => toFixedHalfUp(be, 2)).join(', '))}.</p>
          <p>{x.dte(v.dte, p.expiry)}.</p>
          <p>
            {v.close === null || v.atExpiryIfUnchanged === null
              ? x.noClose
              : x.atClose(
                  usd(v.atExpiryIfUnchanged),
                  toFixedHalfUp(v.close.value, 2),
                  v.close.asOf,
                )}
          </p>
          <p className="text-muted">{x.unavailable}</p>
          <ul className="list-disc ps-5">
            {signals.map((sg) => (
              <li key={sg.rule} className={sg.met ? 'font-medium' : ''}>
                {sg.met ? 'Now: ' : ''}
                {sg.text}
              </li>
            ))}
          </ul>
          <p>
            <span className="font-medium">{x.bearCase}:</span> {p.bearCase}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <Field
              id={`close-note-${p.id}`}
              label={x.closeNote}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button type="button" disabled={done.isPending} onClick={() => done.mutate()}>
              {x.close}
            </Button>
          </div>
          {done.isError && <ErrorText message={done.error.message} />}
        </div>
      </Sheet>
    </li>
  );
}

interface LegDraft {
  type: 'call' | 'put';
  side: 'long' | 'short';
  contracts: string;
  strike: string;
  price: string;
}
const NEW_LEG: LegDraft = { type: 'call', side: 'long', contracts: '1', strike: '', price: '' };

function NewPosition() {
  const qc = useQueryClient();
  const today = etDate(new Date());
  const [f, setF] = useState({
    underlying: '',
    label: '',
    expiry: '',
    openedOn: today,
    exitDte: '21',
    profitTake: '50',
    lossLimit: '',
    bear: '',
  });
  const [legs, setLegs] = useState<LegDraft[]>([NEW_LEG]);
  const [errors, setErrors] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: addOptionPosition,
    onSuccess: () => {
      setMsg(x.saved);
      setLegs([NEW_LEG]);
      void qc.invalidateQueries({ queryKey: ['option-positions'] });
    },
  });
  const num = (v: string) => (v.trim() === '' ? null : Number(v));
  const pct = (v: string) => (v.trim() === '' ? null : Number(v) / 100);
  const setLeg = (i: number, patch: Partial<LegDraft>) =>
    setLegs(legs.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const p: OptionPosition = {
      underlying: normalizeTicker(f.underlying) ?? f.underlying.trim().toUpperCase(),
      label: f.label,
      expiry: f.expiry.trim(),
      legs: legs.map((l) => ({
        type: l.type,
        strike: Number(l.strike),
        qty: (l.side === 'short' ? -1 : 1) * Number(l.contracts),
        price: Number(l.price),
      })),
      openedOn: f.openedOn.trim(),
      exitDte: num(f.exitDte),
      profitTakePct: pct(f.profitTake),
      lossLimitPct: pct(f.lossLimit),
      bearCase: f.bear,
    };
    const errs = validateOptionPosition(p, today);
    setErrors(errs);
    if (errs.length === 0) save.mutate(p);
  };
  const field = (k: keyof typeof f) => ({
    value: f[k],
    onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }),
  });
  return (
    <form onSubmit={submit} aria-label={x.add} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field id="op-underlying" label={x.underlying} {...field('underlying')} />
        <Field id="op-label" label={x.label} {...field('label')} />
        <Field id="op-expiry" label={x.expiry} {...field('expiry')} />
      </div>
      {legs.map((l, i) => (
        <fieldset
          key={i}
          className="flex flex-wrap items-end gap-2 rounded-sm border border-line p-2"
        >
          <legend className="px-1 text-sm">{x.leg(i + 1)}</legend>
          <label className="flex flex-col gap-1 text-sm text-muted">
            {x.legType}
            <select
              className={selectCls}
              value={l.type}
              onChange={(e) => setLeg(i, { type: e.target.value === 'put' ? 'put' : 'call' })}
            >
              <option value="call">call</option>
              <option value="put">put</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted">
            {x.side}
            <select
              className={selectCls}
              value={l.side}
              onChange={(e) => setLeg(i, { side: e.target.value === 'short' ? 'short' : 'long' })}
            >
              <option value="long">{x.long}</option>
              <option value="short">{x.definedOnly}</option>
            </select>
          </label>
          <Field
            id={`op-contracts-${i}`}
            label={x.contracts}
            inputMode="numeric"
            value={l.contracts}
            onChange={(e) => setLeg(i, { contracts: e.target.value })}
          />
          <Field
            id={`op-strike-${i}`}
            label={x.strike}
            inputMode="decimal"
            value={l.strike}
            onChange={(e) => setLeg(i, { strike: e.target.value })}
          />
          <Field
            id={`op-price-${i}`}
            label={x.price}
            inputMode="decimal"
            value={l.price}
            onChange={(e) => setLeg(i, { price: e.target.value })}
          />
          {legs.length > 1 && (
            <Button type="button" onClick={() => setLegs(legs.filter((_, k) => k !== i))}>
              {x.removeLeg(i + 1)}
            </Button>
          )}
        </fieldset>
      ))}
      {legs.length < MAX_LEGS && (
        <Button type="button" className="self-start" onClick={() => setLegs([...legs, NEW_LEG])}>
          {x.addLeg}
        </Button>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id="op-opened" label={x.openedOn} {...field('openedOn')} />
        <Field id="op-dte" label={x.exitDte} inputMode="numeric" {...field('exitDte')} />
        <Field id="op-take" label={x.profitTake} inputMode="decimal" {...field('profitTake')} />
        <Field id="op-loss" label={x.lossLimit} inputMode="decimal" {...field('lossLimit')} />
      </div>
      <Field id="op-bear" label={x.bear} {...field('bear')} />
      <Button type="submit" className="self-start" disabled={save.isPending}>
        {x.save}
      </Button>
      {errors.map((e) => (
        <ErrorText key={e} message={e} />
      ))}
      {save.isError && <ErrorText message={save.error.message} />}
      {msg && <p className="text-sm">{msg}</p>}
    </form>
  );
}

/** Options positions on the Journal page (ADR 0034). */
export function OptionPositions() {
  const q = useQuery({ queryKey: ['option-positions'], queryFn: loadOptionPositions });
  const [adding, setAdding] = useState(false);
  return (
    <section aria-labelledby="option-positions" className="flex flex-col gap-4">
      <h2 id="option-positions" className="sr-only">
        <Tr text={x.title} />
      </h2>
      <p className="text-xs text-ink3">{x.definedOnly}</p>
      {q.isError && <ErrorText message={q.error.message} />}
      {q.data &&
        (q.data.positions.length === 0 ? (
          <p className="text-sm text-ink3">{x.none}</p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))] gap-4">
            {q.data.positions.map((p) => (
              <PositionCard key={p.id} p={p} close={q.data.closes[p.underlying] ?? null} />
            ))}
          </ul>
        ))}
      <button
        type="button"
        aria-expanded={adding}
        aria-controls="option-new"
        onClick={() => setAdding(!adding)}
        className="min-h-11 self-start rounded-lg border border-line-strong px-4 text-[13px] font-semibold text-ink"
      >
        {x.add}
      </button>
      {adding && (
        <div id="option-new" className="rounded-lg border border-line bg-surface p-3">
          <NewPosition />
        </div>
      )}
    </section>
  );
}
