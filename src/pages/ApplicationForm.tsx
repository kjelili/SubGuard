import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { formatUK } from '../engine/dates';
import { applicationDeadlines, paymentTimeline, rulesForProject } from '../engine/deadlines';
import type { PaymentApplication } from '../engine/types';
import { Banner, DateInput, DeadlineRow, Field, MoneyInput } from '../components/ui';
import { repo } from '../lib/backend';
import { useData } from '../lib/data';
import { newId } from '../lib/repo';

export function validateApplication(a: PaymentApplication): string[] {
  const errs: string[] = [];
  if (!a.valuationDate) errs.push('Valuation date is required');
  if (!a.submittedDate) errs.push('Date submitted is required');
  if (!(a.amountApplied >= 0)) errs.push('Amount applied must be zero or more');
  if (a.paymentNoticeDate && a.paymentNoticeAmount === null) errs.push('Enter the amount on the payment notice');
  if (a.payLessDate && a.payLessAmount === null) errs.push('Enter the amount on the pay less notice');
  if (a.paidDate && a.paidAmount === null) errs.push('Enter the amount paid');
  for (const [label, d] of [
    ['Payment notice', a.paymentNoticeDate],
    ['Pay less notice', a.payLessDate],
    ['Default notice', a.defaultNoticeDate],
  ] as const) {
    if (d && a.valuationDate && d < a.valuationDate) errs.push(`${label} date cannot be before the valuation date`);
  }
  return errs;
}

export default function ApplicationForm() {
  const { id, appId } = useParams();
  const { projects, applications, today, reload } = useData();
  const nav = useNavigate();
  const project = projects.find((p) => p.id === id);
  const existing = applications.find((a) => a.id === appId);
  const count = applications.filter((a) => a.projectId === id).length;
  const [a, setA] = useState<PaymentApplication>(
    existing ?? {
      id: newId(),
      projectId: id ?? '',
      reference: `Application ${count + 1}`,
      valuationDate: today,
      submittedDate: today,
      amountApplied: 0,
      paymentNoticeDate: null,
      paymentNoticeAmount: null,
      payLessDate: null,
      payLessAmount: null,
      defaultNoticeDate: null,
      paidDate: null,
      paidAmount: null,
      suspensionNoticeDate: null,
      createdAt: new Date().toISOString(),
    },
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const calc = useMemo(() => {
    if (!project || validateApplication(a).length) return null;
    try {
      const rules = rulesForProject(project);
      return { t: paymentTimeline(a, rules), ds: applicationDeadlines(a, rules, today), rules };
    } catch {
      return null;
    }
  }, [a, project, today]);

  if (!project) return <p>Project not found.</p>;
  if (appId && !existing) return <p>Application not found.</p>;
  const set = <K extends keyof PaymentApplication>(k: K, v: PaymentApplication[K]) => setA({ ...a, [k]: v });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs = validateApplication(a);
    if (errs.length) {
      setError(errs.join('. '));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await repo.saveApplication(a);
      await reload();
      nav(`/projects/${project!.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <h1>{existing ? a.reference : 'Log a payment application'}</h1>
      <p className="muted">{project.name}</p>
      <div className="split">
        <form onSubmit={onSubmit} className="form">
          <Field label="Reference">
            <input value={a.reference} onChange={(e) => set('reference', e.target.value)} />
          </Field>
          <div className="row">
            <Field label="Valuation / assessment date" hint="End of the period, or the Interim Valuation Date">
              <DateInput required value={a.valuationDate} onChange={(v) => set('valuationDate', v ?? '')} />
            </Field>
            <Field label="Date you submitted it">
              <DateInput required value={a.submittedDate} onChange={(v) => set('submittedDate', v ?? '')} />
            </Field>
          </div>
          <Field label="Amount applied for (gross of previous payments, as your contract requires)">
            <MoneyInput required value={a.amountApplied} onChange={(v) => set('amountApplied', v ?? 0)} />
          </Field>

          <h2>What the contractor did</h2>
          <div className="row">
            <Field label="Payment notice received">
              <DateInput value={a.paymentNoticeDate} onChange={(v) => set('paymentNoticeDate', v)} />
            </Field>
            <Field label="Payment notice amount">
              <MoneyInput value={a.paymentNoticeAmount} onChange={(v) => set('paymentNoticeAmount', v)} />
            </Field>
          </div>
          <div className="row">
            <Field label="Pay less notice received">
              <DateInput value={a.payLessDate} onChange={(v) => set('payLessDate', v)} />
            </Field>
            <Field label="Pay less amount">
              <MoneyInput value={a.payLessAmount} onChange={(v) => set('payLessAmount', v)} />
            </Field>
          </div>
          <div className="row">
            <Field label="Paid on">
              <DateInput value={a.paidDate} onChange={(v) => set('paidDate', v)} />
            </Field>
            <Field label="Amount paid">
              <MoneyInput value={a.paidAmount} onChange={(v) => set('paidAmount', v)} />
            </Field>
          </div>

          <h2>Notices you sent</h2>
          <div className="row">
            <Field label="Your default notice (s110B)">
              <DateInput value={a.defaultNoticeDate} onChange={(v) => set('defaultNoticeDate', v)} />
            </Field>
            <Field label="Notice of intention to suspend">
              <DateInput value={a.suspensionNoticeDate} onChange={(v) => set('suspensionNoticeDate', v)} />
            </Field>
          </div>

          {error && <Banner kind="error">{error}</Banner>}
          <div className="actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save application'}
            </button>
            <button type="button" className="secondary" onClick={() => nav(-1)}>
              Cancel
            </button>
          </div>
        </form>

        {calc && (
          <aside className="timeline">
            <h2>Payment timeline</h2>
            <dl>
              <dt>Due date</dt>
              <dd>{formatUK(calc.t.dueDate)}</dd>
              <dt>Payment notice by</dt>
              <dd>{formatUK(calc.t.paymentNoticeDeadline)}</dd>
              <dt>Pay less notice by</dt>
              <dd>{formatUK(calc.t.payLessDeadline)}</dd>
              <dt>Final date for payment</dt>
              <dd>
                <strong>{formatUK(calc.t.finalDate)}</strong>
                {calc.t.finalDate !== calc.t.originalFinalDate && <div className="small muted">was {formatUK(calc.t.originalFinalDate)}</div>}
              </dd>
              <dt>Sum to be paid</dt>
              <dd>
                {calc.t.notifiedSum === null ? '—' : `£${calc.t.notifiedSum.toLocaleString('en-GB', { minimumFractionDigits: 2 })}`}
                <div className="small muted">{calc.t.notifiedSumBasis}</div>
              </dd>
            </dl>
            <ul className="deadlines compact">
              {calc.ds.map((d) => (
                <DeadlineRow key={d.key} d={d} today={today} />
              ))}
            </ul>
          </aside>
        )}
      </div>
    </section>
  );
}
