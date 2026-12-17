import { describe, expect, it } from 'vitest';
import { addDays, countDays, isISODate } from './dates';
import { easterSunday, isExcludedDay } from './holidays';
import { resolveRules, validateOverrides } from './rules';
import { actionable, allDeadlines, applicationDeadlines, eventDeadlines, paymentTimeline } from './deadlines';
import { draftApplicationNotice, draftEventNotice } from './notices';
import { deadlinesToICS } from './ics';
import type { PaymentApplication, Project, SiteEvent } from './types';

const app = (o: Partial<PaymentApplication>): PaymentApplication => ({
  id: 'a1',
  projectId: 'p1',
  reference: 'AFP 3',
  valuationDate: '2026-06-30',
  submittedDate: '2026-06-30',
  amountApplied: 50000,
  paymentNoticeDate: null,
  paymentNoticeAmount: null,
  payLessDate: null,
  payLessAmount: null,
  defaultNoticeDate: null,
  paidDate: null,
  paidAmount: null,
  suspensionNoticeDate: null,
  createdAt: '2026-06-30T00:00:00Z',
  ...o,
});

const ev = (o: Partial<SiteEvent>): SiteEvent => ({
  id: 'e1',
  projectId: 'p1',
  title: 'Unexpected obstruction in trench',
  description: 'Old foundations found at gridline C4',
  kind: 'physical_conditions',
  awareDate: '2026-01-05',
  instructedBy: '',
  estCost: 12000,
  estDays: 4,
  status: 'open',
  notifiedDate: null,
  replyReceivedDate: null,
  failureNoticeDate: null,
  quotationInstructedDate: null,
  quotationSubmittedDate: null,
  agreedValue: null,
  createdAt: '2026-01-05T00:00:00Z',
  ...o,
});

const project = (o: Partial<Project> = {}): Project => ({
  id: 'p1',
  name: 'Riverside Block A',
  counterparty: 'BuildCo Ltd',
  contractRef: 'SC-104',
  form: 'scheme',
  overrides: {},
  rulesConfirmed: false,
  createdAt: '2026-01-01T00:00:00Z',
  archived: false,
  ...o,
});

const SCHEME = resolveRules('scheme');
const JCT = resolveRules('jct_dbsub_2016');
const NEC = resolveRules('nec4_ecs');
const find = <T extends { code: string }>(ds: T[], code: string): T | undefined => ds.find((d) => d.code === code);

describe('dates and s116 holidays', () => {
  it('validates ISO dates strictly', () => {
    expect(isISODate('2026-02-28')).toBe(true);
    expect(isISODate('2026-02-30')).toBe(false);
    expect(isISODate('28/02/2026')).toBe(false);
  });

  it('computes Easter Sunday', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(easterSunday(2030)).toBe('2030-04-21');
  });

  it('excludes Good Friday even beyond the holiday list', () => {
    expect(isExcludedDay('2030-04-19')).toBe(true);
    expect(isExcludedDay('2030-12-25')).toBe(true);
  });

  it('excludes Christmas Day on a Saturday and both substitute days', () => {
    // 2027: 25 Sat, 27 and 28 are substitute bank holidays
    expect(addDays('2027-12-23', 3, 'statutory')).toBe('2027-12-29');
  });

  it('skips Easter 2026 when counting forward', () => {
    expect(addDays('2026-03-31', 7, 'statutory')).toBe('2026-04-09');
  });

  it('counts backwards for "n days before"', () => {
    expect(addDays('2026-04-26', -7, 'statutory')).toBe('2026-04-19');
    expect(addDays('2026-04-10', -7, 'statutory')).toBe('2026-04-01'); // skips 6 and 3 April
  });

  it('counts days between dates, excluding holidays', () => {
    expect(countDays('2026-07-12', '2026-07-15', 'statutory')).toBe(3);
    expect(countDays('2026-04-02', '2026-04-07', 'statutory')).toBe(3);
    expect(countDays('2026-04-02', '2026-04-07', 'calendar')).toBe(5);
  });
});

describe('PayGuard: Scheme', () => {
  it('builds a plain cycle', () => {
    const t = paymentTimeline(app({}), SCHEME);
    expect(t).toMatchObject({
      dueDate: '2026-07-07',
      paymentNoticeDeadline: '2026-07-12',
      finalDate: '2026-07-24',
      payLessDeadline: '2026-07-17',
    });
  });

  it('builds a cycle across Easter', () => {
    const t = paymentTimeline(app({ valuationDate: '2026-03-31', submittedDate: '2026-03-31' }), SCHEME);
    expect(t.dueDate).toBe('2026-04-09');
    expect(t.paymentNoticeDeadline).toBe('2026-04-14');
    expect(t.finalDate).toBe('2026-04-26');
    expect(t.payLessDeadline).toBe('2026-04-19');
  });

  it('builds a cycle across Christmas 2026', () => {
    const t = paymentTimeline(app({ valuationDate: '2026-12-20', submittedDate: '2026-12-20' }), SCHEME);
    expect(t.dueDate).toBe('2026-12-29');
  });

  it('uses the claim date when the claim is later', () => {
    const t = paymentTimeline(app({ submittedDate: '2026-07-10' }), SCHEME);
    expect(t.dueDate).toBe('2026-07-10');
  });

  it('postpones the final date for a late payee default notice (s110B)', () => {
    const a = app({ defaultNoticeDate: '2026-07-15' });
    const t = paymentTimeline(a, SCHEME);
    expect(t.originalFinalDate).toBe('2026-07-24');
    expect(t.finalDate).toBe('2026-07-27');
    expect(t.payLessDeadline).toBe('2026-07-20');
    expect(t.notifiedSum).toBe(50000);
  });

  it('asks for a default notice when the payment notice is missing', () => {
    const ds = applicationDeadlines(app({}), SCHEME, '2026-07-13');
    expect(find(ds, 'default_notice')).toMatchObject({ owner: 'us', notice: 'default_payment_notice' });
    expect(find(ds, 'payment_notice')?.state).toBe('missed');
  });

  it('ignores a late pay less notice', () => {
    const a = app({ paymentNoticeDate: '2026-07-10', paymentNoticeAmount: 48000, payLessDate: '2026-07-20', payLessAmount: 30000 });
    const t = paymentTimeline(a, SCHEME);
    expect(t.payLessValid).toBe(false);
    expect(t.notifiedSum).toBe(48000);
    expect(find(applicationDeadlines(a, SCHEME, '2026-07-21'), 'pay_less')?.warning).toMatch(/late/);
  });

  it('applies a valid pay less notice', () => {
    const a = app({ paymentNoticeDate: '2026-07-10', paymentNoticeAmount: 48000, payLessDate: '2026-07-16', payLessAmount: 30000 });
    expect(paymentTimeline(a, SCHEME).notifiedSum).toBe(30000);
  });

  it('flags non-payment and then the earliest suspension date', () => {
    const a = app({ paymentNoticeDate: '2026-07-10', paymentNoticeAmount: 48000, paidDate: '2026-07-24', paidAmount: 20000 });
    const ds = applicationDeadlines(a, SCHEME, '2026-07-25');
    expect(find(ds, 'suspension_notice')).toBeTruthy();
    const ds2 = applicationDeadlines({ ...a, suspensionNoticeDate: '2026-07-27' }, SCHEME, '2026-07-28');
    expect(find(ds2, 'may_suspend')?.date).toBe('2026-08-03');
  });

  it('does not suggest suspension before any sum is notified', () => {
    const ds = applicationDeadlines(app({}), SCHEME, '2026-08-10');
    expect(find(ds, 'suspension_notice')).toBeUndefined();
    expect(find(ds, 'default_notice')).toBeTruthy();
  });

  it('labels a passed pay less window plainly', () => {
    expect(find(applicationDeadlines(app({}), SCHEME, '2026-07-20'), 'pay_less')?.title).toBe('No pay less notice given in time');
  });

  it('marks the final date done when paid in full on time', () => {
    const a = app({ paymentNoticeDate: '2026-07-10', paymentNoticeAmount: 48000, paidDate: '2026-07-23', paidAmount: 48000 });
    const ds = applicationDeadlines(a, SCHEME, '2026-08-01');
    expect(find(ds, 'final_date')?.state).toBe('done');
    expect(find(ds, 'suspension_notice')).toBeUndefined();
  });
});

describe('PayGuard: JCT DB Sub 2016', () => {
  it('moves the due date 7 days after a late application', () => {
    const t = paymentTimeline(app({ submittedDate: '2026-07-03' }), JCT);
    expect(t.dueDate).toBe('2026-07-10');
    expect(t.paymentNoticeDeadline).toBe('2026-07-15');
    expect(t.finalDate).toBe('2026-07-29');
    expect(t.payLessDeadline).toBe('2026-07-24');
  });

  it('treats the application as the notified sum when no payment notice is given', () => {
    const t = paymentTimeline(app({}), JCT);
    expect(t.notifiedSum).toBe(50000);
    expect(find(applicationDeadlines(app({}), JCT, '2026-07-20'), 'default_notice')).toBeUndefined();
  });

  it('flags NEC payment defaults as needing a check, not as the user\'s contract', () => {
    expect(NEC.payment.sources.final.confidence).toBe('verify');
  });

  it('applies per-project overrides and marks them as user entry', () => {
    const r = resolveRules('jct_dbsub_2016', { finalDaysAfterDue: 21 });
    expect(r.payment.finalDaysAfterDue).toBe(21);
    expect(r.payment.sources.final.confidence).toBe('user_entry');
    expect(paymentTimeline(app({}), r).finalDate).toBe('2026-07-28');
  });
});

describe('TimeBar Guard: NEC4 ECS', () => {
  it('sets the 7-week time-bar', () => {
    const d = find(eventDeadlines(ev({}), NEC, '2026-01-10'), 'notify_ce');
    expect(d).toMatchObject({ date: '2026-02-23', owner: 'us', state: 'open' });
  });

  it('marks a late notification as missed with a warning', () => {
    const d = find(eventDeadlines(ev({ notifiedDate: '2026-02-24', status: 'notified' }), NEC, '2026-02-24'), 'notify_ce');
    expect(d?.state).toBe('missed');
    expect(d?.warning).toMatch(/time-bar/);
  });

  it('has no time-bar for the contractor\'s own instruction', () => {
    const ds = eventDeadlines(ev({ kind: 'instruction_from_contractor' }), NEC, '2026-01-06');
    expect(find(ds, 'notify_ce')).toBeUndefined();
    expect(find(ds, 'notify_ce_prompt')).toBeTruthy();
  });

  it('runs reply, failure notice, deemed acceptance and quotation', () => {
    const notified = ev({ notifiedDate: '2026-03-02', status: 'notified' });
    expect(find(eventDeadlines(notified, NEC, '2026-03-05'), 'contractor_reply')?.date).toBe('2026-03-09');
    expect(find(eventDeadlines(notified, NEC, '2026-03-12'), 'failure_notice')).toBeTruthy();
    const failed = { ...notified, failureNoticeDate: '2026-03-12' };
    expect(find(eventDeadlines(failed, NEC, '2026-03-13'), 'deemed_acceptance')?.date).toBe('2026-03-26');
    expect(find(eventDeadlines(failed, NEC, '2026-03-27'), 'submit_quotation')?.date).toBe('2026-04-09');
  });

  it('starts the quotation clock from an instruction to quote', () => {
    const e = ev({ notifiedDate: '2026-03-02', replyReceivedDate: '2026-03-05', quotationInstructedDate: '2026-03-05', status: 'notified' });
    expect(find(eventDeadlines(e, NEC, '2026-03-06'), 'submit_quotation')?.date).toBe('2026-03-19');
  });

  it('produces nothing for a withdrawn event', () => {
    expect(eventDeadlines(ev({ status: 'withdrawn' }), NEC, '2026-01-10')).toHaveLength(0);
  });
});

describe('TimeBar Guard: JCT and Scheme', () => {
  it('asks to confirm the instruction in writing within 7 days', () => {
    const d = find(eventDeadlines(ev({}), JCT, '2026-01-06'), 'confirm_in_writing');
    expect(d?.date).toBe('2026-01-12');
    expect(d?.rule.confidence).toBe('practice');
  });
});

describe('rules validation', () => {
  it('rejects bad overrides', () => {
    expect(validateOverrides({ timeBarWeeks: 0 })).toHaveLength(1);
    expect(validateOverrides({ finalDaysAfterDue: 3.5 })).toHaveLength(1);
    expect(() => resolveRules('scheme', { payLessDaysBeforeFinal: 20, finalDaysAfterDue: 10 })).toThrow();
  });
});

describe('aggregation, notices and calendar', () => {
  it('sorts deadlines and hides archived projects', () => {
    const p = project();
    const ds = allDeadlines([p, project({ id: 'p2', archived: true })], [ev({}), ev({ id: 'e2', projectId: 'p2' })], [app({})], '2026-01-06');
    expect(ds.every((d) => d.projectId === 'p1')).toBe(true);
    const dates = ds.map((d) => d.date);
    expect([...dates].sort()).toEqual(dates);
    expect(actionable(ds).length).toBeGreaterThan(0);
  });

  it('drafts notices with the facts filled in', () => {
    const p = project({ form: 'nec4_ecs' });
    const ctx = { project: p, rules: NEC, today: '2026-01-10', senderCompany: 'Acme Groundworks Ltd', senderName: 'J Smith' };
    const ce = draftEventNotice('nec_ce_notification', ev({}), ctx);
    expect(ce).toContain('clause 61.3');
    expect(ce).toContain('£12,000.00');
    expect(ce).toContain('BuildCo Ltd');
    const pn = draftApplicationNotice('default_payment_notice', app({}), { ...ctx, project: project(), rules: SCHEME });
    expect(pn).toContain('section 110B');
    expect(pn).toContain('£50,000.00');
    expect(() => draftEventNotice('suspension_notice', ev({}), ctx)).toThrow();
  });

  it('writes a valid calendar file', () => {
    const ds = eventDeadlines(ev({}), NEC, '2026-01-10');
    const ics = deadlinesToICS(ds, { p1: 'Riverside, Block A; phase 1' }, new Date('2026-01-10T09:00:00Z'));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART;VALUE=DATE:20260223');
    expect(ics).toContain('DTEND;VALUE=DATE:20260224');
    expect(ics).toContain('Riverside\\, Block A\\; phase 1');
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});
