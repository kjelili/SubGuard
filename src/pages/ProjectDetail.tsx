import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatUK } from '../engine/dates';
import { actionable, paymentTimeline, rulesForProject } from '../engine/deadlines';
import { CONTRACT_FORM_LABELS } from '../engine/rules';
import { EVENT_KIND_LABELS } from '../engine/types';
import { Banner, DeadlineRow } from '../components/ui';
import { useData } from '../lib/data';

const gbp = (n: number | null) => (n === null ? '—' : `£${n.toLocaleString('en-GB', { maximumFractionDigits: 2 })}`);

export default function ProjectDetail() {
  const { id } = useParams();
  const { projects, events, applications, deadlines, today } = useData();
  const [tab, setTab] = useState<'deadlines' | 'events' | 'applications'>('deadlines');
  const project = projects.find((p) => p.id === id);
  if (!project) return <p>Project not found.</p>;

  const rules = rulesForProject(project);
  const evs = events.filter((e) => e.projectId === project.id).sort((a, b) => (a.awareDate < b.awareDate ? 1 : -1));
  const apps = applications.filter((a) => a.projectId === project.id).sort((a, b) => (a.valuationDate < b.valuationDate ? 1 : -1));
  const ds = actionable(deadlines).filter((d) => d.projectId === project.id);
  const changeWord = rules.change.kind === 'nec_compensation_event' ? 'Compensation events' : 'Instructions & variations';

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>{project.name}</h1>
          <div className="muted">
            {project.counterparty || 'Contractor not set'} · {CONTRACT_FORM_LABELS[project.form]}
            {project.contractRef && ` · ${project.contractRef}`}
          </div>
        </div>
        <div className="actions">
          <Link className="button" to={`/projects/${project.id}/events/new`}>
            Log site event
          </Link>
          <Link className="button" to={`/projects/${project.id}/applications/new`}>
            Log application
          </Link>
          <Link className="button secondary" to={`/projects/${project.id}/edit`}>
            Contract settings
          </Link>
        </div>
      </header>

      {!project.rulesConfirmed && (
        <Banner kind="warn">
          Periods are defaults and not yet confirmed against the subcontract.{' '}
          <Link to={`/projects/${project.id}/edit`}>Check them now</Link>.
        </Banner>
      )}
      {project.archived && <Banner>This project is archived; its deadlines are hidden.</Banner>}

      <nav className="tabs">
        <button className={tab === 'deadlines' ? 'active' : ''} onClick={() => setTab('deadlines')}>
          Deadlines ({ds.length})
        </button>
        <button className={tab === 'events' ? 'active' : ''} onClick={() => setTab('events')}>
          {changeWord} ({evs.length})
        </button>
        <button className={tab === 'applications' ? 'active' : ''} onClick={() => setTab('applications')}>
          Payment applications ({apps.length})
        </button>
      </nav>

      {tab === 'deadlines' &&
        (ds.length ? (
          <ul className="deadlines">
            {ds.map((d) => (
              <DeadlineRow key={d.key} d={d} today={today} />
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing needs action on this project.</p>
        ))}

      {tab === 'events' && (
        <table className="table">
          <thead>
            <tr>
              <th>Event</th>
              <th>Type</th>
              <th>Aware</th>
              <th>Notified</th>
              <th>Status</th>
              <th>Estimate</th>
            </tr>
          </thead>
          <tbody>
            {evs.map((e) => (
              <tr key={e.id}>
                <td>
                  <Link to={`/projects/${project.id}/events/${e.id}`}>{e.title}</Link>
                </td>
                <td>{EVENT_KIND_LABELS[e.kind]}</td>
                <td>{formatUK(e.awareDate)}</td>
                <td>{e.notifiedDate ? formatUK(e.notifiedDate) : <span className="warn">Not yet</span>}</td>
                <td>{e.status}</td>
                <td>{gbp(e.agreedValue ?? e.estCost)}</td>
              </tr>
            ))}
            {evs.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  No events logged.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      {tab === 'applications' && (
        <table className="table">
          <thead>
            <tr>
              <th>Application</th>
              <th>Valuation</th>
              <th>Applied</th>
              <th>Final date</th>
              <th>Notified sum</th>
              <th>Paid</th>
            </tr>
          </thead>
          <tbody>
            {apps.map((a) => {
              const t = paymentTimeline(a, rules);
              return (
                <tr key={a.id}>
                  <td>
                    <Link to={`/projects/${project.id}/applications/${a.id}`}>{a.reference || 'Application'}</Link>
                  </td>
                  <td>{formatUK(a.valuationDate)}</td>
                  <td>{gbp(a.amountApplied)}</td>
                  <td>{formatUK(t.finalDate)}</td>
                  <td title={t.notifiedSumBasis}>{gbp(t.notifiedSum)}</td>
                  <td>{a.paidDate ? `${gbp(a.paidAmount)} on ${formatUK(a.paidDate)}` : <span className="muted">Unpaid</span>}</td>
                </tr>
              );
            })}
            {apps.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  No applications logged.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </section>
  );
}
