import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { allDeadlines, type Deadline } from '../engine/deadlines';
import { todayISO } from '../engine/dates';
import type { Notice, PaymentApplication, Project, SiteEvent } from '../engine/types';
import { repo } from './backend';
import type { Organisation } from './repo';

interface DataState {
  org: Organisation | null;
  projects: Project[];
  events: SiteEvent[];
  applications: PaymentApplication[];
  notices: Notice[];
  deadlines: Deadline[];
  today: string;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const Ctx = createContext<DataState | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [org, setOrg] = useState<Organisation | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [events, setEvents] = useState<SiteEvent[]>([]);
  const [applications, setApplications] = useState<PaymentApplication[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const today = todayISO();

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const o = await repo.getOrganisation();
      if (o) {
        const [p, e, a, n] = await Promise.all([repo.listProjects(), repo.listEvents(), repo.listApplications(), repo.listNotices()]);
        setProjects(p);
        setEvents(e);
        setApplications(a);
        setNotices(n);
      }
      // Set last so pages never render with the organisation but without its data.
      setOrg(o);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const deadlines = useMemo(() => {
    try {
      return allDeadlines(projects, events, applications, today);
    } catch (err) {
      console.error(err);
      return [];
    }
  }, [projects, events, applications, today]);

  const value = { org, projects, events, applications, notices, deadlines, today, loading, error, reload };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData(): DataState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData must be used inside DataProvider');
  return v;
}
