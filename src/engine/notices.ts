import { addDays, formatUK, type ISODate } from './dates';
import { paymentTimeline } from './deadlines';
import { CONTRACT_FORM_LABELS, type RuleSet } from './rules';
import type { NoticeType, PaymentApplication, Project, SiteEvent } from './types';

export const NOTICE_LABELS: Record<NoticeType, string> = {
  nec_ce_notification: 'Notification of compensation event',
  nec_failure_to_reply: 'Notice of failure to reply',
  instruction_confirmation: 'Confirmation of instruction',
  default_payment_notice: "Payee's notice in default (s110B)",
  suspension_notice: 'Notice of intention to suspend performance (s112)',
};

export interface NoticeContext {
  project: Project;
  rules: RuleSet;
  today: ISODate;
  senderCompany: string;
  senderName: string;
}

const money = (n: number | null | undefined) =>
  n === null || n === undefined ? '[amount]' : `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function header(ctx: NoticeContext, title: string): string {
  return [
    `${title.toUpperCase()}`,
    '',
    `To: ${ctx.project.counterparty || '[Contractor]'}`,
    `From: ${ctx.senderCompany || '[Your company]'}`,
    `Project: ${ctx.project.name}`,
    `Subcontract: ${ctx.project.contractRef || '[reference]'} (${CONTRACT_FORM_LABELS[ctx.project.form]})`,
    `Date: ${formatUK(ctx.today)}`,
    '',
  ].join('\n');
}

const footer = (ctx: NoticeContext) =>
  [
    '',
    'Yours faithfully,',
    '',
    ctx.senderName || '[Name]',
    `For and on behalf of ${ctx.senderCompany || '[Your company]'}`,
    '',
    '---',
    'DRAFT prepared with SubGuard. Check it against your subcontract, including its notice clause',
    '(who to serve, address and method), before sending. This is not legal advice.',
  ].join('\n');

export function draftEventNotice(type: NoticeType, ev: SiteEvent, ctx: NoticeContext): string {
  const facts = [
    `Event: ${ev.title}`,
    `Date we became aware: ${formatUK(ev.awareDate)}`,
    ev.instructedBy ? `Instructed / raised by: ${ev.instructedBy}` : null,
    ev.description ? `Description: ${ev.description}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  switch (type) {
    case 'nec_ce_notification':
      return [
        header(ctx, NOTICE_LABELS[type]),
        'We notify you under clause 61.3 of the subcontract of the following event, which we consider to be a',
        'compensation event under clause 60.1.',
        '',
        facts,
        '',
        `Our initial view is that it may affect the Prices${ev.estCost !== null ? ` (estimate ${money(ev.estCost)})` : ''}` +
          ` and the Completion Date${ev.estDays !== null ? ` (estimate ${ev.estDays} days)` : ''}.`,
        'Please reply within the period stated in the subcontract and instruct us to submit a quotation.',
        footer(ctx),
      ].join('\n');
    case 'nec_failure_to_reply':
      return [
        header(ctx, NOTICE_LABELS[type]),
        `We notified you of the compensation event below on ${formatUK(ev.notifiedDate)}.`,
        'You have not replied within the period required by clause 61.4 of the subcontract. We hereby notify',
        'you of that failure. If you do not reply within two weeks of this notification, the event is treated',
        'as a compensation event and as an instruction to submit a quotation.',
        '',
        facts,
        footer(ctx),
      ].join('\n');
    case 'instruction_confirmation':
      return [
        header(ctx, NOTICE_LABELS[type]),
        'We confirm in writing the instruction given to us as follows, and we will treat it as a variation',
        'to be valued under the subcontract.',
        '',
        facts,
        '',
        ev.estCost !== null ? `Our initial estimate of the value is ${money(ev.estCost)}.` : 'We will submit our valuation in due course.',
        'If you do not agree that this is an instruction, please tell us in writing straight away.',
        footer(ctx),
      ].join('\n');
    default:
      throw new Error(`${type} is not an event notice`);
  }
}

export function draftApplicationNotice(type: NoticeType, app: PaymentApplication, ctx: NoticeContext): string {
  const t = paymentTimeline(app, ctx.rules);
  switch (type) {
    case 'default_payment_notice':
      return [
        header(ctx, NOTICE_LABELS[type]),
        'This is a notice under section 110B of the Housing Grants, Construction and Regeneration Act 1996.',
        '',
        `Application: ${app.reference || '[reference]'} (valuation date ${formatUK(app.valuationDate)})`,
        `Payment due date: ${formatUK(t.dueDate)}`,
        `No payment notice was given by ${formatUK(t.paymentNoticeDeadline)}.`,
        '',
        `The sum we consider to be due at the payment due date is ${money(app.amountApplied)}.`,
        'Basis of calculation: as set out in our application, attached.',
        footer(ctx),
      ].join('\n');
    case 'suspension_notice':
      return [
        header(ctx, NOTICE_LABELS[type]),
        'This is a notice under section 112 of the Housing Grants, Construction and Regeneration Act 1996.',
        '',
        `The notified sum of ${money(t.notifiedSum)} for application ${app.reference || '[reference]'} was not paid`,
        `in full by the final date for payment, ${formatUK(t.finalDate)}, and no effective pay less notice was given.`,
        '',
        `We intend to suspend performance of all our obligations under the subcontract. Unless payment in full`,
        `is received first, we will suspend on or after ${formatUK(t.earliestSuspensionDate ?? addDays(ctx.today, ctx.rules.payment.suspensionNoticeDays, ctx.rules.payment.dayCounting))}.`,
        'We reserve our right to a reasonable extension of time and our costs of suspension and remobilisation.',
        footer(ctx),
      ].join('\n');
    default:
      throw new Error(`${type} is not a payment notice`);
  }
}
