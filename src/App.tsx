import { useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import type { ComponentType } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Banner } from './components/ui';
import { repo, supabase } from './lib/backend';
import { DataProvider, useData } from './lib/data';
import { clearDemoData } from './lib/localRepo';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import ProjectForm from './pages/ProjectForm';
import ProjectDetail from './pages/ProjectDetail';
import EventForm from './pages/EventForm';
import ApplicationForm from './pages/ApplicationForm';
import NoticeDraft from './pages/NoticeDraft';
import { Onboarding, SignIn } from './pages/Auth';

/** Remount a form when its URL changes, so its state is rebuilt from the right record. */
function Keyed({ C }: { C: ComponentType }) {
  const { pathname } = useLocation();
  return <C key={pathname} />;
}

function Shell() {
  const { org, loading, error } = useData();
  if (loading && !org) return <p className="centre muted">Loading…</p>;
  if (error && !org) return <Banner kind="error">{error}</Banner>;
  if (!org) return <Onboarding />;

  return (
    <>
      <header className="topbar">
        <NavLink to="/" className="brand">
          SubGuard
        </NavLink>
        <nav>
          <NavLink to="/" end>
            Deadlines
          </NavLink>
          <NavLink to="/projects">Projects</NavLink>
        </nav>
        <div className="topbar-right">
          <span className="muted small">{org.name}</span>
          {repo.mode === 'demo' ? (
            <button
              className="link small"
              onClick={() => {
                if (confirm('Delete all demo data in this browser?')) {
                  clearDemoData();
                  location.reload();
                }
              }}
            >
              Reset demo
            </button>
          ) : (
            <button className="link small" onClick={() => supabase?.auth.signOut()}>
              Sign out
            </button>
          )}
        </div>
      </header>
      {repo.mode === 'demo' && (
        <div className="demo-strip">Demo mode: data is kept in this browser only. Add Supabase keys to go live.</div>
      )}
      {error && <Banner kind="error">{error}</Banner>}
      <main>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/new" element={<Keyed C={ProjectForm} />} />
          <Route path="/projects/:id" element={<ProjectDetail />} />
          <Route path="/projects/:id/edit" element={<Keyed C={ProjectForm} />} />
          <Route path="/projects/:id/events/new" element={<Keyed C={EventForm} />} />
          <Route path="/projects/:id/events/:eventId" element={<Keyed C={EventForm} />} />
          <Route path="/projects/:id/applications/new" element={<Keyed C={ApplicationForm} />} />
          <Route path="/projects/:id/applications/:appId" element={<Keyed C={ApplicationForm} />} />
          <Route path="/notice/:sourceType/:sourceId/:type" element={<Keyed C={NoticeDraft} />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
      <footer className="footer muted small">
        SubGuard calculates dates and drafts notices. It is not legal advice; check your subcontract.
      </footer>
    </>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!ready) return <p className="centre muted">Loading…</p>;
  if (supabase && !session) return <SignIn />;

  return (
    <BrowserRouter>
      {/* Remount data when the signed-in user changes */}
      <DataProvider key={session?.user.id ?? 'demo'}>
        <Shell />
      </DataProvider>
    </BrowserRouter>
  );
}
