import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { eventDeadlines, rulesForProject } from '../engine/deadlines';
import { EVENT_KIND_LABELS, type EventKind, type EventStatus, type SiteEvent } from '../engine/types';
import { Banner, DateInput, DeadlineRow, Field, MoneyInput } from '../components/ui';
import { repo } from '../lib/backend';
import { useData } from '../lib/data';
import { newId } from '../lib/repo';

const STATUSES: EventStatus[] = ['open', 'notified', 'quoted', 'accepted', 'rejected', 'implemented', 'withdrawn'];

export function validateEvent(e: SiteEvent): string[] {
  const errs: string[] = [];
  if (!e.title.trim()) errs.push('Title is required');
  if (!e.awareDate) errs.push('Date you became aware is required');
  if (e.notifiedDate && e.notifiedDate < e.awareDate) errs.push('Notified date cannot be before the date you became aware');
  if (e.replyReceivedDate && !e.notifiedDate) errs.push('Enter the notified date before a reply date');
  if (e.replyReceivedDate && e.notifiedDate && e.replyReceivedDate < e.notifiedDate) errs.push('Reply cannot be before the notification');
  if (e.failureNoticeDate && !e.notifiedDate) errs.push('Enter the notified date before a failure-to-reply notice');
  if (e.failureNoticeDate && e.notifiedDate && e.failureNoticeDate < e.notifiedDate) errs.push('Failure notice cannot be before the notification');
  if (e.quotationSubmittedDate && e.quotationInstructedDate && e.quotationSubmittedDate < e.quotationInstructedDate)
    errs.push('Quotation cannot be submitted before it was instructed');
  return errs;
}

export default function EventForm() {
  const { id, eventId } = useParams();
  const { projects, events, today, reload } = useData();
  const nav = useNavigate();
  const project = projects.find((p) => p.id === id);
  const existing = events.find((e) => e.id === eventId);
  const [e, setE] = useState<SiteEvent>(
    existing ?? {
      id: newId(),
      projectId: id ?? '',
      title: '',
      description: '',
      kind: 'other',
      awareDate: today,
      instructedBy: '',
      estCost: null,
      estDays: null,
      status: 'open',
      notifiedDate: null,
      replyReceivedDate: null,
      failureNoticeDate: null,
      quotationInstructedDate: null,
      quotationSubmittedDate: null,
      agreedValue: null,
      createdAt: new Date().toISOString(),
    },
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const preview = useMemo(() => {
    if (!project || !e.awareDate || validateEvent(e).length) return [];
    try {
      return eventDeadlines(e, rulesForProject(project), today);
    } catch {
      return [];
    }
  }, [e, project, today]);

  if (!project) return <p>Project not found.</p>;
  if (eventId && !existing) return <p>Event not found.</p>;
  const nec = project.form === 'nec4_ecs';
  const set = <K extends keyof SiteEvent>(k: K, v: SiteEvent[K]) => setE({ ...e, [k]: v });

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    const errs = validateEvent(e);
    if (errs.length) {
      setError(errs.join('. '));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const status: EventStatus = e.status === 'open' && e.notifiedDate ? 'notified' : e.status;
      await repo.saveEvent({ ...e, title: e.title.trim(), status });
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
      <h1>{existing ? e.title : nec ? 'Log a possible compensation event' : 'Log an instruction or variation'}</h1>
      <p className="muted">{project.name}</p>
      <form onSubmit={onSubmit} className="form">
        <Field label="What happened (short title)">
          <input required value={e.title} onChange={(x) => set('title', x.target.value)} placeholder="e.g. Told to move drainage run on gridline C" />
        </Field>
        <Field label="Type">
          <select value={e.kind} onChange={(x) => set('kind', x.target.value as EventKind)}>
            {(Object.keys(EVENT_KIND_LABELS) as EventKind[]).map((k) => (
              <option key={k} value={k}>
                {EVENT_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date you became aware" hint={nec ? 'The time-bar runs from this date.' : undefined}>
          <DateInput required value={e.awareDate} onChange={(v) => set('awareDate', v ?? '')} />
        </Field>
        <Field label="Instructed or raised by">
          <input value={e.instructedBy} onChange={(x) => set('instructedBy', x.target.value)} placeholder="Name and role" />
        </Field>
        <Field label="Details">
          <textarea rows={4} value={e.description} onChange={(x) => set('description', x.target.value)} />
        </Field>
        <div className="row">
          <Field label="Rough cost estimate">
            <MoneyInput value={e.estCost} onChange={(v) => set('estCost', v)} />
          </Field>
          <Field label="Rough delay (days)">
            <input
              type="number"
              min={0}
              step={1}
              value={e.estDays ?? ''}
              onChange={(x) => set('estDays', x.target.value === '' ? null : Math.max(0, Math.round(Number(x.target.value))))}
            />
          </Field>
        </div>

        <h2>Progress</h2>
        <div className="row">
          <Field label={nec ? 'Notified to contractor' : 'Confirmed in writing'}>
            <DateInput value={e.notifiedDate} onChange={(v) => set('notifiedDate', v)} />
          </Field>
          {nec && (
            <Field label="Contractor replied">
              <DateInput value={e.replyReceivedDate} onChange={(v) => set('replyReceivedDate', v)} />
            </Field>
          )}
        </div>
        {nec && (
          <div className="row">
            <Field label="Failure-to-reply notice sent">
              <DateInput value={e.failureNoticeDate} onChange={(v) => set('failureNoticeDate', v)} />
            </Field>
            <Field label="Instructed to quote">
              <DateInput value={e.quotationInstructedDate} onChange={(v) => set('quotationInstructedDate', v)} />
            </Field>
            <Field label="Quotation submitted">
              <DateInput value={e.quotationSubmittedDate} onChange={(v) => set('quotationSubmittedDate', v)} />
            </Field>
          </div>
        )}
        <div className="row">
          <Field label="Status">
            <select value={e.status} onChange={(x) => set('status', x.target.value as EventStatus)}>
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Agreed value">
            <MoneyInput value={e.agreedValue} onChange={(v) => set('agreedValue', v)} />
          </Field>
        </div>

        {preview.length > 0 && (
          <>
            <h2>Deadlines for this event</h2>
            <ul className="deadlines">
              {preview.map((d) => (
                <DeadlineRow key={d.key} d={d} today={today} />
              ))}
            </ul>
            {!existing && <p className="muted small">Save the event first to draft notices.</p>}
          </>
        )}

        {error && <Banner kind="error">{error}</Banner>}
        <div className="actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save event'}
          </button>
          <button type="button" className="secondary" onClick={() => nav(-1)}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
