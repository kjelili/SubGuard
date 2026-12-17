import { addDays, addWeeks, addCalendarDays, countDays, maxDate, daysBetweenCalendar, type ISODate } from './dates';
import { hasHolidayData } from './holidays';
import { resolveRules, type RuleSet, type RuleSource } from './rules';
import type { NoticeType, PaymentApplication, Project, SiteEvent } from './types';

/** Who must act by the date. 'us' = the subcontractor using SubGuard. */
export type Owner = 'us' | 'them' | 'info';
export type DeadlineState = 'open' | 'done' | 'missed';

export interface Deadline {
  key: string; // stable id: `${sourceType}:${sourceId}:${code}`
  projectId: string;
  sourceType: 'event' | 'application';
  sourceId: string;
  code: string;
  title: string;
  date: ISODate;
  owner: Owner;
  state: DeadlineState;
  rule: RuleSource;
  notice?: NoticeType;
  warning?: string;
}

export interface Urgency {
  daysLeft: number;
  band: 'overdue' | 'today' | 'soon' | 'week' | 'later';
}

export function urgency(date: ISODate, today: ISODate): Urgency {
  const daysLeft = daysBetweenCalendar(today, date);
  const band = daysLeft < 0 ? 'overdue' : daysLeft === 0 ? 'today' : daysLeft <= 3 ? 'soon' : daysLeft <= 7 ? 'week' : 'later';
  return { daysLeft, band };
}

const HOLIDAY_WARNING = 'Holiday data does not cover this year; dates may be off by bank holidays. Update holidays.ts.';

function mk(
  base: Pick<Deadline, 'projectId' | 'sourceType' | 'sourceId'>,
  code: string,
  fields: Omit<Deadline, 'key' | 'projectId' | 'sourceType' | 'sourceId' | 'code'>,
): Deadline {
  const d: Deadline = { ...base, code, key: `${base.sourceType}:${base.sourceId}:${code}`, ...fields };
  if (!hasHolidayData(d.date) && !d.warning) d.warning = HOLIDAY_WARNING;
  return d;
}

function stateFor(deadline: ISODate, doneDate: ISODate | null, today: ISODate): DeadlineState {
  if (doneDate) return doneDate <= deadline ? 'done' : 'missed';
  return today > deadline ? 'missed' : 'open';
}

// ---------------------------------------------------------------- TimeBar Guard

const CLOSED_EVENT: SiteEvent['status'][] = ['accepted', 'rejected', 'implemented', 'withdrawn'];

export function eventDeadlines(ev: SiteEvent, rules: RuleSet, today: ISODate): Deadline[] {
  const base = { projectId: ev.projectId, sourceType: 'event' as const, sourceId: ev.id };
  const c = rules.change;
  const out: Deadline[] = [];
  if (ev.status === 'withdrawn') return out;

  if (c.kind === 'variation') {
    const due = addCalendarDays(ev.awareDate, c.confirmInWritingDays);
    out.push(
      mk(base, 'confirm_in_writing', {
        title: 'Confirm the instruction in writing',
        date: due,
        owner: 'us',
        state: stateFor(due, ev.notifiedDate, today),
        rule: c.sources.confirm,
        notice: 'instruction_confirmation',
      }),
    );
    return out;
  }

  // NEC4 ECS compensation events
  const exempt = ev.kind === 'instruction_from_contractor';
  if (!exempt && c.timeBarWeeks !== null) {
    const due = addWeeks(ev.awareDate, c.timeBarWeeks);
    const state = stateFor(due, ev.notifiedDate, today);
    out.push(
      mk(base, 'notify_ce', {
        title: 'Notify compensation event (time-bar)',
        date: due,
        owner: 'us',
        state,
        rule: c.sources.notify,
        notice: 'nec_ce_notification',
        warning:
          state === 'missed'
            ? 'Notified after the time-bar (or not at all): entitlement to time and money may be lost. Take advice.'
            : undefined,
      }),
    );
  } else if (exempt && !ev.notifiedDate) {
    // No time-bar, but notifying promptly is still the safe course.
    const due = addCalendarDays(ev.awareDate, c.confirmInWritingDays);
    out.push(
      mk(base, 'notify_ce_prompt', {
        title: 'Notify compensation event (no time-bar: arises from the contractor\'s instruction)',
        date: due,
        owner: 'us',
        state: stateFor(due, ev.notifiedDate, today),
        rule: c.sources.confirm,
        notice: 'nec_ce_notification',
      }),
    );
  }

  if (ev.notifiedDate && c.replyWeeks !== null && !CLOSED_EVENT.includes(ev.status)) {
    const replyDue = addWeeks(ev.notifiedDate, c.replyWeeks);
    const replyState = stateFor(replyDue, ev.replyReceivedDate, today);
    out.push(
      mk(base, 'contractor_reply', {
        title: 'Contractor to reply to the notification',
        date: replyDue,
        owner: 'them',
        state: ev.replyReceivedDate ? 'done' : replyState,
        rule: c.sources.reply,
      }),
    );
    if (!ev.replyReceivedDate && today > replyDue) {
      if (!ev.failureNoticeDate) {
        out.push(
          mk(base, 'failure_notice', {
            title: 'Send notice of failure to reply',
            date: addCalendarDays(replyDue, 1),
            owner: 'us',
            state: 'open',
            rule: c.sources.deemed,
            notice: 'nec_failure_to_reply',
          }),
        );
      } else if (c.deemedAcceptanceWeeksAfterFailureNotice !== null) {
        out.push(
          mk(base, 'deemed_acceptance', {
            title: 'Deemed accepted as a compensation event if still no reply',
            date: addWeeks(ev.failureNoticeDate, c.deemedAcceptanceWeeksAfterFailureNotice),
            owner: 'info',
            state: 'open',
            rule: c.sources.deemed,
          }),
        );
      }
    }
  }

  // Quotation clock: from the instruction to quote, or from deemed acceptance.
  let quoteStart: ISODate | null = ev.quotationInstructedDate;
  if (!quoteStart && ev.failureNoticeDate && !ev.replyReceivedDate && c.deemedAcceptanceWeeksAfterFailureNotice !== null) {
    const deemed = addWeeks(ev.failureNoticeDate, c.deemedAcceptanceWeeksAfterFailureNotice);
    if (today >= deemed) quoteStart = deemed;
  }
  if (quoteStart && c.quotationWeeks !== null && !['accepted', 'rejected', 'implemented'].includes(ev.status)) {
    const due = addWeeks(quoteStart, c.quotationWeeks);
    out.push(
      mk(base, 'submit_quotation', {
        title: 'Submit quotation',
        date: due,
        owner: 'us',
        state: stateFor(due, ev.quotationSubmittedDate, today),
        rule: c.sources.quotation,
      }),
    );
  }
  return out;
}

// ---------------------------------------------------------------- PayGuard

export interface PaymentTimeline {
  dueDate: ISODate;
  paymentNoticeDeadline: ISODate;
  finalDate: ISODate;
  /** Final date before any s110B postponement. */
  originalFinalDate: ISODate;
  payLessDeadline: ISODate;
  /** The sum the payer must pay by the final date, if it can be worked out. */
  notifiedSum: number | null;
  notifiedSumBasis: string;
  payLessValid: boolean | null;
  earliestSuspensionDate: ISODate | null;
}

export function paymentTimeline(app: PaymentApplication, rules: RuleSet): PaymentTimeline {
  const p = rules.payment;
  const dc = p.dayCounting;
  const fromValuation = addDays(app.valuationDate, p.dueDaysAfterValuation, dc);
  let dueDate: ISODate;
  if (app.submittedDate > app.valuationDate) {
    dueDate =
      p.lateApplicationMode === 'claim_date'
        ? (maxDate(fromValuation, app.submittedDate) as ISODate)
        : (maxDate(fromValuation, addDays(app.submittedDate, p.dueDaysAfterValuation, dc)) as ISODate);
  } else {
    dueDate = fromValuation;
  }
  const paymentNoticeDeadline = addDays(dueDate, p.paymentNoticeDaysAfterDue, dc);
  const originalFinalDate = addDays(dueDate, p.finalDaysAfterDue, dc);

  const validPaymentNotice = !!app.paymentNoticeDate && app.paymentNoticeDate <= paymentNoticeDeadline;
  let finalDate = originalFinalDate;
  // s110B(3): if the payee gives its own notice late in default, the final date moves back by the days late.
  if (!validPaymentNotice && !p.applicationIsDefaultNotice && app.defaultNoticeDate && app.defaultNoticeDate > paymentNoticeDeadline) {
    finalDate = addDays(originalFinalDate, countDays(paymentNoticeDeadline, app.defaultNoticeDate, dc), dc);
  }
  const payLessDeadline = addDays(finalDate, -p.payLessDaysBeforeFinal, dc);

  let notifiedSum: number | null = null;
  let notifiedSumBasis = 'Not yet known';
  if (validPaymentNotice && app.paymentNoticeAmount !== null) {
    notifiedSum = app.paymentNoticeAmount;
    notifiedSumBasis = "Contractor's payment notice";
  } else if (p.applicationIsDefaultNotice) {
    notifiedSum = app.amountApplied;
    notifiedSumBasis = app.paymentNoticeDate
      ? 'Your application (the payment notice was late)'
      : 'Your application (no payment notice given)';
  } else if (app.defaultNoticeDate) {
    notifiedSum = app.amountApplied;
    notifiedSumBasis = "Your payee's notice in default (s110B)";
  }

  let payLessValid: boolean | null = null;
  if (app.payLessDate) {
    payLessValid = app.payLessDate <= payLessDeadline;
    if (payLessValid && app.payLessAmount !== null) {
      notifiedSum = app.payLessAmount;
      notifiedSumBasis = 'Pay less notice';
    }
  }

  const earliestSuspensionDate = app.suspensionNoticeDate ? addDays(app.suspensionNoticeDate, p.suspensionNoticeDays, dc) : null;

  return {
    dueDate,
    paymentNoticeDeadline,
    finalDate,
    originalFinalDate,
    payLessDeadline,
    notifiedSum,
    notifiedSumBasis,
    payLessValid,
    earliestSuspensionDate,
  };
}

function isPaidInFull(app: PaymentApplication, t: PaymentTimeline): boolean {
  if (!app.paidDate) return false;
  if (t.notifiedSum === null) return true; // paid; no notified sum to compare against
  return (app.paidAmount ?? 0) + 0.005 >= t.notifiedSum;
}

export function applicationDeadlines(app: PaymentApplication, rules: RuleSet, today: ISODate): Deadline[] {
  const base = { projectId: app.projectId, sourceType: 'application' as const, sourceId: app.id };
  const s = rules.payment.sources;
  const t = paymentTimeline(app, rules);
  const out: Deadline[] = [];
  const paidInFull = isPaidInFull(app, t);

  out.push(
    mk(base, 'payment_notice', {
      title: "Contractor's payment notice due",
      date: t.paymentNoticeDeadline,
      owner: 'them',
      state: stateFor(t.paymentNoticeDeadline, app.paymentNoticeDate, today),
      rule: s.paymentNotice,
      warning:
        !app.paymentNoticeDate && today > t.paymentNoticeDeadline
          ? rules.payment.applicationIsDefaultNotice
            ? 'No payment notice: your application is the notified sum.'
            : 'No payment notice: send your payee\'s notice in default.'
          : app.paymentNoticeDate && app.paymentNoticeDate > t.paymentNoticeDeadline
            ? 'Payment notice was late.'
            : undefined,
    }),
  );

  if (!rules.payment.applicationIsDefaultNotice && !app.paymentNoticeDate && !app.defaultNoticeDate && today > t.paymentNoticeDeadline) {
    out.push(
      mk(base, 'default_notice', {
        title: "Send payee's notice in default (s110B)",
        date: addCalendarDays(t.paymentNoticeDeadline, 1),
        owner: 'us',
        state: 'open',
        rule: s.defaultNotice,
        notice: 'default_payment_notice',
        warning: 'Each day of delay pushes the final date for payment back by a day.',
      }),
    );
  }

  const payLessPassedWithout = !app.payLessDate && today > t.payLessDeadline;
  out.push(
    mk(base, 'pay_less', {
      title: payLessPassedWithout ? 'No pay less notice given in time' : 'Last day for a pay less notice',
      date: t.payLessDeadline,
      owner: 'info',
      state: app.payLessDate ? (t.payLessValid ? 'done' : 'missed') : today > t.payLessDeadline ? 'done' : 'open',
      rule: s.payLess,
      warning: t.payLessValid === false ? 'Pay less notice was late, so it is not valid: the notified sum is payable.' : undefined,
    }),
  );

  out.push(
    mk(base, 'final_date', {
      title: 'Final date for payment',
      date: t.finalDate,
      owner: 'them',
      state: paidInFull ? (app.paidDate! <= t.finalDate ? 'done' : 'missed') : today > t.finalDate ? 'missed' : 'open',
      rule: s.final,
      warning: t.finalDate !== t.originalFinalDate ? `Moved from ${t.originalFinalDate} by your late default notice (s110B).` : undefined,
    }),
  );

  // Suspension needs a notified sum: without one, the payee's default notice comes first.
  if (!paidInFull && today > t.finalDate && t.notifiedSum !== null && t.notifiedSum > 0) {
    if (!app.suspensionNoticeDate) {
      out.push(
        mk(base, 'suspension_notice', {
          title: 'Unpaid: consider notice of intention to suspend (s112)',
          date: addCalendarDays(t.finalDate, 1),
          owner: 'us',
          state: 'open',
          rule: s.suspension,
          notice: 'suspension_notice',
        }),
      );
    } else if (t.earliestSuspensionDate) {
      out.push(
        mk(base, 'may_suspend', {
          title: 'Earliest date you may suspend performance',
          date: t.earliestSuspensionDate,
          owner: 'info',
          state: 'open',
          rule: s.suspension,
        }),
      );
    }
  }
  return out;
}

// ---------------------------------------------------------------- aggregate

export function rulesForProject(project: Project): RuleSet {
  return resolveRules(project.form, project.overrides);
}

export function allDeadlines(
  projects: Project[],
  events: SiteEvent[],
  apps: PaymentApplication[],
  today: ISODate,
): Deadline[] {
  const byId = new Map(projects.filter((p) => !p.archived).map((p) => [p.id, p]));
  const out: Deadline[] = [];
  for (const ev of events) {
    const p = byId.get(ev.projectId);
    if (p) out.push(...eventDeadlines(ev, rulesForProject(p), today));
  }
  for (const a of apps) {
    const p = byId.get(a.projectId);
    if (p) out.push(...applicationDeadlines(a, rulesForProject(p), today));
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key.localeCompare(b.key)));
}

/** Deadlines still needing attention: open ones, plus actions of ours that were missed. */
export function actionable(deadlines: Deadline[]): Deadline[] {
  return deadlines.filter((d) => d.state === 'open' || (d.state === 'missed' && d.owner !== 'info'));
}
