import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { actionable } from '../engine/deadlines';
import { addCalendarDays } from '../engine/dates';
import { deadlinesToICS } from '../engine/ics';
import { Banner, DeadlineRow } from '../components/ui';
import { useData } from '../lib/data';

export default function Dashboard() {
  const { deadlines, projects, today } = useData();
  const [showAll, setShowAll] = useState(false);
  const names = useMemo(() => Object.fromEntries(projects.map((p) => [p.id, p.name])), [projects]);
  const list = showAll ? deadlines : actionable(deadlines);
  const overdue = actionable(deadlines).filter((d) => d.state === 'missed' || d.date < today).length;
  const thisWeek = actionable(deadlines).filter((d) => d.state === 'open' && d.date >= today && d.date <= addCalendarDays(today, 7)).length;
  const unconfirmed = projects.filter((p) => !p.archived && !p.rulesConfirmed);

  function exportICS() {
    const ours = actionable(deadlines).filter((d) => d.state === 'open');
    const blob = new Blob([deadlinesToICS(ours, names)], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'subguard-deadlines.ics';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <section>
      <header className="page-head">
        <h1>Deadlines</h1>
        <div className="actions">
          <button className="secondary" onClick={exportICS} disabled={list.length === 0}>
            Export to calendar
          </button>
        </div>
      </header>

      <div className="stats">
        <div className={`stat ${overdue ? 'stat-bad' : ''}`}>
          <strong>{overdue}</strong>
          <span>overdue or missed</span>
        </div>
        <div className="stat">
          <strong>{thisWeek}</strong>
          <span>due in 7 days</span>
        </div>
        <div className="stat">
          <strong>{projects.filter((p) => !p.archived).length}</strong>
          <span>live projects</span>
        </div>
      </div>

      {unconfirmed.length > 0 && (
        <Banner kind="warn">
          Contract periods not yet confirmed for:{' '}
          {unconfirmed.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ', '}
              <Link to={`/projects/${p.id}/edit`}>{p.name}</Link>
            </span>
          ))}
          . Dates use default periods until you check them against the subcontract.
        </Banner>
      )}

      {projects.length === 0 ? (
        <div className="empty">
          <p>No projects yet. Add your first subcontract to start tracking deadlines.</p>
          <Link className="button" to="/projects/new">
            Add a project
          </Link>
        </div>
      ) : (
        <>
          <label className="toggle">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show completed and passed
          </label>
          {list.length === 0 ? (
            <p className="muted">Nothing needs action. Log a site event or a payment application from a project.</p>
          ) : (
            <ul className="deadlines">
              {list.map((d) => (
                <DeadlineRow key={d.key} d={d} today={today} projectName={names[d.projectId]} showProject />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

