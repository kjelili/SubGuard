import { Link } from 'react-router-dom';
import { actionable } from '../engine/deadlines';
import { CONTRACT_FORM_LABELS } from '../engine/rules';
import { useData } from '../lib/data';

export default function Projects() {
  const { projects, deadlines } = useData();
  const live = projects.filter((p) => !p.archived);
  const archived = projects.filter((p) => p.archived);
  const openCount = (id: string) => actionable(deadlines).filter((d) => d.projectId === id).length;

  return (
    <section>
      <header className="page-head">
        <h1>Projects</h1>
        <div className="actions">
          <Link className="button" to="/projects/new">
            New project
          </Link>
        </div>
      </header>
      {live.length === 0 && <p className="muted">No live projects.</p>}
      <ul className="cards">
        {live.map((p) => (
          <li key={p.id} className="card">
            <Link to={`/projects/${p.id}`} className="card-title">
              {p.name}
            </Link>
            <div className="muted">{p.counterparty || 'Contractor not set'}</div>
            <div className="small">{CONTRACT_FORM_LABELS[p.form]}</div>
            <div className="small">
              {openCount(p.id)} open deadline{openCount(p.id) === 1 ? '' : 's'}
              {!p.rulesConfirmed && <span className="tag conf-verify">Periods not confirmed</span>}
            </div>
          </li>
        ))}
      </ul>
      {archived.length > 0 && (
        <details>
          <summary>Archived ({archived.length})</summary>
          <ul>
            {archived.map((p) => (
              <li key={p.id}>
                <Link to={`/projects/${p.id}`}>{p.name}</Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
