import type { Notice, PaymentApplication, Project, SiteEvent } from '../engine/types';
import { newId, type Organisation, type Repo } from './repo';

const KEY = 'subguard.demo.v1';

interface Store {
  org: Organisation | null;
  projects: Project[];
  events: SiteEvent[];
  applications: PaymentApplication[];
  notices: Notice[];
}

const empty = (): Store => ({ org: null, projects: [], events: [], applications: [], notices: [] });

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<Store>;
    return { ...empty(), ...parsed };
  } catch {
    return empty();
  }
}

function persist(s: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch (e) {
    throw new Error(`Could not save in this browser: ${(e as Error).message}`);
  }
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i === -1) return [...list, item];
  const copy = [...list];
  copy[i] = item;
  return copy;
}

/** Browser-only storage for trying SubGuard without a Supabase project. */
export function createLocalRepo(): Repo {
  const mutate = <T>(fn: (s: Store) => [Store, T]): T => {
    const [next, out] = fn(load());
    persist(next);
    return out;
  };
  return {
    mode: 'demo',
    async getOrganisation() {
      return load().org;
    },
    async createOrganisation(name) {
      return mutate((s) => {
        const org = { id: newId(), name };
        return [{ ...s, org }, org];
      });
    },
    async listProjects() {
      return load().projects;
    },
    async saveProject(p) {
      return mutate((s) => [{ ...s, projects: upsert(s.projects, p) }, p]);
    },
    async listEvents(projectId) {
      const all = load().events;
      return projectId ? all.filter((e) => e.projectId === projectId) : all;
    },
    async saveEvent(e) {
      return mutate((s) => [{ ...s, events: upsert(s.events, e) }, e]);
    },
    async listApplications(projectId) {
      const all = load().applications;
      return projectId ? all.filter((a) => a.projectId === projectId) : all;
    },
    async saveApplication(a) {
      return mutate((s) => [{ ...s, applications: upsert(s.applications, a) }, a]);
    },
    async listNotices(projectId) {
      const all = load().notices;
      return projectId ? all.filter((n) => n.projectId === projectId) : all;
    },
    async saveNotice(n) {
      return mutate((s) => [{ ...s, notices: upsert(s.notices, n) }, n]);
    },
  };
}

export function clearDemoData(): void {
  localStorage.removeItem(KEY);
}
