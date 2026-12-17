import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { formatUK, isISODate } from '../engine/dates';
import { urgency, type Deadline } from '../engine/deadlines';
import type { Confidence } from '../engine/rules';
import { NOTICE_LABELS } from '../engine/notices';

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function DateInput({
  value,
  onChange,
  required,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  required?: boolean;
}) {
  return (
    <input
      type="date"
      value={value ?? ''}
      required={required}
      onChange={(e) => onChange(isISODate(e.target.value) ? e.target.value : null)}
    />
  );
}

export function MoneyInput({ value, onChange, required }: { value: number | null; onChange: (v: number | null) => void; required?: boolean }) {
  return (
    <div className="money">
      <span>£</span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step="0.01"
        required={required}
        value={value ?? ''}
        onChange={(e) => {
          const v = e.target.value === '' ? null : Number(e.target.value);
          onChange(v === null || Number.isNaN(v) ? null : Math.round(v * 100) / 100);
        }}
      />
    </div>
  );
}

const CONF_LABEL: Record<Confidence, string> = {
  verified: 'Verified',
  verify: 'Check contract',
  practice: 'Good practice',
  user_entry: 'Your contract',
};

export function ConfidenceTag({ c }: { c: Confidence }) {
  return <span className={`tag conf-${c}`}>{CONF_LABEL[c]}</span>;
}

export function Banner({ kind = 'info', children }: { kind?: 'info' | 'warn' | 'error' | 'ok'; children: ReactNode }) {
  return <div className={`banner banner-${kind}`}>{children}</div>;
}

const OWNER_LABEL = { us: 'You', them: 'Contractor', info: 'Info' } as const;

export function DeadlineRow({
  d,
  today,
  projectName,
  showProject,
}: {
  d: Deadline;
  today: string;
  projectName?: string;
  showProject?: boolean;
}) {
  const u = urgency(d.date, today);
  const band = d.state === 'done' ? 'done' : d.state === 'missed' ? 'overdue' : u.band;
  const when =
    d.state === 'done'
      ? 'Done'
      : d.state === 'missed'
        ? 'Missed'
        : u.daysLeft === 0
          ? 'Today'
          : u.daysLeft === 1
            ? 'Tomorrow'
            : u.daysLeft < 0
              ? `${-u.daysLeft} days ago`
              : `${u.daysLeft} days`;
  const link = `/projects/${d.projectId}/${d.sourceType === 'event' ? 'events' : 'applications'}/${d.sourceId}`;
  return (
    <li className={`deadline band-${band}`}>
      <div className="deadline-when">
        <strong>{when}</strong>
        <span>{formatUK(d.date)}</span>
      </div>
      <div className="deadline-body">
        <div className="deadline-title">
          <Link to={link}>{d.title}</Link>
          <span className={`tag owner-${d.owner}`}>{OWNER_LABEL[d.owner]}</span>
          <ConfidenceTag c={d.rule.confidence} />
        </div>
        {showProject && projectName && <div className="muted">{projectName}</div>}
        <div className="muted small">{d.rule.label}</div>
        {d.warning && <div className="warn small">{d.warning}</div>}
        {d.notice && d.state !== 'done' && (
          <Link className="small" to={`/notice/${d.sourceType}/${d.sourceId}/${d.notice}`}>
            Draft: {NOTICE_LABELS[d.notice]}
          </Link>
        )}
      </div>
    </li>
  );
}
