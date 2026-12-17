import type { Notice, PaymentApplication, Project, SiteEvent } from '../engine/types';

export interface Organisation {
  id: string;
  name: string;
}

export interface UserProfile {
  email: string;
  companyName: string;
  senderName: string;
}

/** Storage boundary. The UI only talks to this, so demo (local) and Supabase modes behave the same. */
export interface Repo {
  mode: 'demo' | 'supabase';
  getOrganisation(): Promise<Organisation | null>;
  createOrganisation(name: string): Promise<Organisation>;
  listProjects(): Promise<Project[]>;
  saveProject(p: Project): Promise<Project>;
  listEvents(projectId?: string): Promise<SiteEvent[]>;
  saveEvent(e: SiteEvent): Promise<SiteEvent>;
  listApplications(projectId?: string): Promise<PaymentApplication[]>;
  saveApplication(a: PaymentApplication): Promise<PaymentApplication>;
  listNotices(projectId?: string): Promise<Notice[]>;
  saveNotice(n: Notice): Promise<Notice>;
}

export function newId(): string {
  return crypto.randomUUID();
}
