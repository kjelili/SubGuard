import type { SupabaseClient } from '@supabase/supabase-js';
import type { Notice, PaymentApplication, Project, SiteEvent } from '../engine/types';
import type { Organisation, Repo } from './repo';

type Row = Record<string, unknown>;

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  if (res.data === null) throw new Error(`${what}: no data returned`);
  return res.data;
}

const toProject = (r: Row): Project => ({
  id: r.id as string,
  name: r.name as string,
  counterparty: (r.counterparty as string) ?? '',
  contractRef: (r.contract_ref as string) ?? '',
  form: r.contract_form as Project['form'],
  overrides: (r.overrides as Project['overrides']) ?? {},
  rulesConfirmed: !!r.rules_confirmed,
  createdAt: r.created_at as string,
  archived: !!r.archived,
});

const fromProject = (p: Project, orgId: string): Row => ({
  id: p.id,
  org_id: orgId,
  name: p.name,
  counterparty: p.counterparty,
  contract_ref: p.contractRef,
  contract_form: p.form,
  overrides: p.overrides,
  rules_confirmed: p.rulesConfirmed,
  archived: p.archived,
});

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

const toEvent = (r: Row): SiteEvent => ({
  id: r.id as string,
  projectId: r.project_id as string,
  title: r.title as string,
  description: (r.description as string) ?? '',
  kind: r.kind as SiteEvent['kind'],
  awareDate: r.aware_date as string,
  instructedBy: (r.instructed_by as string) ?? '',
  estCost: num(r.est_cost),
  estDays: num(r.est_days),
  status: r.status as SiteEvent['status'],
  notifiedDate: (r.notified_date as string) ?? null,
  replyReceivedDate: (r.reply_received_date as string) ?? null,
  failureNoticeDate: (r.failure_notice_date as string) ?? null,
  quotationInstructedDate: (r.quotation_instructed_date as string) ?? null,
  quotationSubmittedDate: (r.quotation_submitted_date as string) ?? null,
  agreedValue: num(r.agreed_value),
  createdAt: r.created_at as string,
});

const fromEvent = (e: SiteEvent, orgId: string): Row => ({
  id: e.id,
  org_id: orgId,
  project_id: e.projectId,
  title: e.title,
  description: e.description,
  kind: e.kind,
  aware_date: e.awareDate,
  instructed_by: e.instructedBy,
  est_cost: e.estCost,
  est_days: e.estDays,
  status: e.status,
  notified_date: e.notifiedDate,
  reply_received_date: e.replyReceivedDate,
  failure_notice_date: e.failureNoticeDate,
  quotation_instructed_date: e.quotationInstructedDate,
  quotation_submitted_date: e.quotationSubmittedDate,
  agreed_value: e.agreedValue,
});

const toApp = (r: Row): PaymentApplication => ({
  id: r.id as string,
  projectId: r.project_id as string,
  reference: (r.reference as string) ?? '',
  valuationDate: r.valuation_date as string,
  submittedDate: r.submitted_date as string,
  amountApplied: Number(r.amount_applied),
  paymentNoticeDate: (r.payment_notice_date as string) ?? null,
  paymentNoticeAmount: num(r.payment_notice_amount),
  payLessDate: (r.pay_less_date as string) ?? null,
  payLessAmount: num(r.pay_less_amount),
  defaultNoticeDate: (r.default_notice_date as string) ?? null,
  paidDate: (r.paid_date as string) ?? null,
  paidAmount: num(r.paid_amount),
  suspensionNoticeDate: (r.suspension_notice_date as string) ?? null,
  createdAt: r.created_at as string,
});

const fromApp = (a: PaymentApplication, orgId: string): Row => ({
  id: a.id,
  org_id: orgId,
  project_id: a.projectId,
  reference: a.reference,
  valuation_date: a.valuationDate,
  submitted_date: a.submittedDate,
  amount_applied: a.amountApplied,
  payment_notice_date: a.paymentNoticeDate,
  payment_notice_amount: a.paymentNoticeAmount,
  pay_less_date: a.payLessDate,
  pay_less_amount: a.payLessAmount,
  default_notice_date: a.defaultNoticeDate,
  paid_date: a.paidDate,
  paid_amount: a.paidAmount,
  suspension_notice_date: a.suspensionNoticeDate,
});

const toNotice = (r: Row): Notice => ({
  id: r.id as string,
  projectId: r.project_id as string,
  sourceType: r.source_type as Notice['sourceType'],
  sourceId: r.source_id as string,
  type: r.notice_type as Notice['type'],
  body: r.body as string,
  sentDate: (r.sent_date as string) ?? null,
  createdAt: r.created_at as string,
});

const fromNotice = (n: Notice, orgId: string): Row => ({
  id: n.id,
  org_id: orgId,
  project_id: n.projectId,
  source_type: n.sourceType,
  source_id: n.sourceId,
  notice_type: n.type,
  body: n.body,
  sent_date: n.sentDate,
});

export function createSupabaseRepo(sb: SupabaseClient): Repo {
  let orgCache: Organisation | null = null;

  async function orgId(): Promise<string> {
    if (orgCache) return orgCache.id;
    const org = await repo.getOrganisation();
    if (!org) throw new Error('No organisation set up for this account yet');
    return org.id;
  }

  const listBy = async <T>(table: string, map: (r: Row) => T, projectId?: string, order = 'created_at'): Promise<T[]> => {
    let q = sb.from(table).select('*').order(order, { ascending: true });
    if (projectId) q = q.eq('project_id', projectId);
    return check(await q, `Loading ${table}`).map(map);
  };

  const upsert = async <T>(table: string, row: Row, map: (r: Row) => T): Promise<T> =>
    map(check(await sb.from(table).upsert(row).select('*').single(), `Saving to ${table}`));

  const repo: Repo = {
    mode: 'supabase',
    async getOrganisation() {
      // Always re-read: the signed-in user may have changed since the last call.
      const res = await sb.from('organisations').select('id, name').limit(1).maybeSingle();
      if (res.error) throw new Error(`Loading organisation: ${res.error.message}`);
      orgCache = res.data ? { id: res.data.id as string, name: res.data.name as string } : null;
      return orgCache;
    },
    async createOrganisation(name) {
      const id = check(await sb.rpc('create_organisation', { org_name: name }), 'Creating organisation') as string;
      orgCache = { id, name };
      return orgCache;
    },
    listProjects: () => listBy('projects', toProject),
    async saveProject(p) {
      return upsert('projects', fromProject(p, await orgId()), toProject);
    },
    listEvents: (projectId) => listBy('events', toEvent, projectId),
    async saveEvent(e) {
      return upsert('events', fromEvent(e, await orgId()), toEvent);
    },
    listApplications: (projectId) => listBy('applications', toApp, projectId),
    async saveApplication(a) {
      return upsert('applications', fromApp(a, await orgId()), toApp);
    },
    listNotices: (projectId) => listBy('notices', toNotice, projectId),
    async saveNotice(n) {
      return upsert('notices', fromNotice(n, await orgId()), toNotice);
    },
  };
  return repo;
}
