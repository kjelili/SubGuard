import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CONTRACT_FORM_LABELS, DEFAULT_RULES, resolveRules, validateOverrides, type ContractForm, type RuleOverrides, type RuleSource } from '../engine/rules';
import type { Project } from '../engine/types';
import { Banner, ConfidenceTag, Field } from '../components/ui';
import { repo } from '../lib/backend';
import { useData } from '../lib/data';
import { newId } from '../lib/repo';

type NumKey = Exclude<keyof RuleOverrides, 'applicationIsDefaultNotice'>;

const PAYMENT_FIELDS: { key: NumKey; label: string; unit: string }[] = [
  { key: 'dueDaysAfterValuation', label: 'Due date: days after valuation date', unit: 'days' },
  { key: 'paymentNoticeDaysAfterDue', label: "Contractor's payment notice: within days after due date", unit: 'days' },
  { key: 'finalDaysAfterDue', label: 'Final date for payment: days after due date', unit: 'days' },
  { key: 'payLessDaysBeforeFinal', label: 'Pay less notice: days before final date', unit: 'days' },
];

const NEC_FIELDS: { key: NumKey; label: string; unit: string }[] = [
  { key: 'timeBarWeeks', label: 'Compensation event time-bar', unit: 'weeks' },
  { key: 'replyWeeks', label: "Contractor's reply to a notification", unit: 'weeks' },
  { key: 'quotationWeeks', label: 'Quotation period', unit: 'weeks' },
];

export default function ProjectForm() {
  const { id } = useParams();
  const { projects, reload } = useData();
  const nav = useNavigate();
  const existing = projects.find((p) => p.id === id);
  const [p, setP] = useState<Project>(
    existing ?? {
      id: newId(),
      name: '',
      counterparty: '',
      contractRef: '',
      form: 'jct_dbsub_2016',
      overrides: {},
      rulesConfirmed: false,
      createdAt: new Date().toISOString(),
      archived: false,
    },
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (id && !existing) return <p>Project not found.</p>;

  const defaults = DEFAULT_RULES[p.form];
  let resolved = null as ReturnType<typeof resolveRules> | null;
  let ruleError: string | null = null;
  try {
    resolved = resolveRules(p.form, p.overrides);
  } catch (e) {
    ruleError = (e as Error).message;
  }

  const defaultFor = (k: NumKey): number | null => {
    switch (k) {
      case 'dueDaysAfterValuation':
      case 'paymentNoticeDaysAfterDue':
      case 'finalDaysAfterDue':
      case 'payLessDaysBeforeFinal':
        return defaults.payment[k];
      default:
        return defaults.change[k];
    }
  };

  const setOverride = (k: NumKey, raw: string) => {
    const next = { ...p.overrides };
    if (raw === '') delete next[k];
    else next[k] = Number(raw);
    setP({ ...p, overrides: next, rulesConfirmed: false });
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const errs = validateOverrides(p.overrides);
    if (!p.name.trim()) errs.push('Project name is required');
    if (ruleError) errs.push(ruleError);
    if (errs.length) {
      setError(errs.join('. '));
      return;
    }
    setSaving(true);
    try {
      await repo.saveProject({ ...p, name: p.name.trim() });
      await reload();
      nav(`/projects/${p.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const sourceFor = (k: NumKey) => {
    if (!resolved) return null;
    const map: Record<NumKey, RuleSource> = {
      dueDaysAfterValuation: resolved.payment.sources.due,
      paymentNoticeDaysAfterDue: resolved.payment.sources.paymentNotice,
      finalDaysAfterDue: resolved.payment.sources.final,
      payLessDaysBeforeFinal: resolved.payment.sources.payLess,
      timeBarWeeks: resolved.change.sources.notify,
      replyWeeks: resolved.change.sources.reply,
      quotationWeeks: resolved.change.sources.quotation,
    };
    return map[k];
  };

  const periodRow = (f: { key: NumKey; label: string; unit: string }) => {
    const src = sourceFor(f.key);
    return (
      <Field
        key={f.key}
        label={`${f.label} (${f.unit})`}
        hint={
          src && (
            <>
              <ConfidenceTag c={src.confidence} /> {src.label}
            </>
          )
        }
      >
        <input
          type="number"
          min={0}
          step={1}
          placeholder={`Default ${defaultFor(f.key)}`}
          value={p.overrides[f.key] ?? ''}
          onChange={(e) => setOverride(f.key, e.target.value)}
        />
      </Field>
    );
  };

  return (
    <section>
      <h1>{existing ? 'Edit project' : 'New project'}</h1>
      <form onSubmit={onSubmit} className="form">
        <Field label="Project name">
          <input required value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
        </Field>
        <Field label="Main contractor (who you send notices to)">
          <input value={p.counterparty} onChange={(e) => setP({ ...p, counterparty: e.target.value })} />
        </Field>
        <Field label="Subcontract reference">
          <input value={p.contractRef} onChange={(e) => setP({ ...p, contractRef: e.target.value })} />
        </Field>
        <Field label="Contract form">
          <select
            value={p.form}
            onChange={(e) => setP({ ...p, form: e.target.value as ContractForm, overrides: {}, rulesConfirmed: false })}
          >
            {(Object.keys(CONTRACT_FORM_LABELS) as ContractForm[]).map((f) => (
              <option key={f} value={f}>
                {CONTRACT_FORM_LABELS[f]}
              </option>
            ))}
          </select>
        </Field>

        <h2>Payment periods</h2>
        <p className="muted small">
          Leave blank to use the default. Enter your subcontract's own periods if they are amended. Periods in days exclude
          Christmas Day, Good Friday and bank holidays (s116 Construction Act).
        </p>
        {PAYMENT_FIELDS.map(periodRow)}

        {p.form === 'nec4_ecs' && (
          <>
            <h2>Compensation events</h2>
            {NEC_FIELDS.map(periodRow)}
          </>
        )}

        {ruleError && <Banner kind="error">{ruleError}</Banner>}

        <label className="toggle confirm">
          <input type="checkbox" checked={p.rulesConfirmed} onChange={(e) => setP({ ...p, rulesConfirmed: e.target.checked })} />I
          have checked these periods against the signed subcontract.
        </label>
        {existing && (
          <label className="toggle">
            <input type="checkbox" checked={p.archived} onChange={(e) => setP({ ...p, archived: e.target.checked })} /> Archive this
            project (hides its deadlines)
          </label>
        )}
        {error && <Banner kind="error">{error}</Banner>}
        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save project'}
          </button>
          <button type="button" className="secondary" onClick={() => nav(-1)}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
