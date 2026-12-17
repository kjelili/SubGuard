import type { DayCounting } from './dates';

export type ContractForm = 'nec4_ecs' | 'jct_dbsub_2016' | 'scheme';

export const CONTRACT_FORM_LABELS: Record<ContractForm, string> = {
  nec4_ecs: 'NEC4 Engineering and Construction Subcontract (ECS)',
  jct_dbsub_2016: 'JCT Design and Build Sub-Contract 2016',
  scheme: 'Scheme for Construction Contracts (England & Wales)',
};

export type Confidence = 'verified' | 'verify' | 'practice' | 'user_entry';

export interface RuleSource {
  label: string;
  confidence: Confidence;
  url?: string;
}

/** How the due date moves when an application arrives after the valuation date. */
export type LateApplicationMode =
  | 'claim_date' // Scheme: due = later of (valuation + n) and the claim date
  | 'claim_plus_due_days'; // JCT 2016: due = n days after receipt of a late application

export interface PaymentRules {
  dueDaysAfterValuation: number;
  lateApplicationMode: LateApplicationMode;
  finalDaysAfterDue: number;
  paymentNoticeDaysAfterDue: number;
  payLessDaysBeforeFinal: number;
  /** True where the contract treats the payee's application as the payee's notice (s110B(4)). */
  applicationIsDefaultNotice: boolean;
  dayCounting: DayCounting;
  suspensionNoticeDays: number; // s112: at least 7 days
  sources: Record<
    'due' | 'final' | 'paymentNotice' | 'payLess' | 'defaultNotice' | 'suspension',
    RuleSource
  >;
}

export interface ChangeRules {
  kind: 'nec_compensation_event' | 'variation';
  /** NEC: weeks from awareness to notify. null = no contractual time-bar. */
  timeBarWeeks: number | null;
  replyWeeks: number | null;
  deemedAcceptanceWeeksAfterFailureNotice: number | null;
  quotationWeeks: number | null;
  /** Good practice: confirm a verbal instruction in writing within this many calendar days. */
  confirmInWritingDays: number;
  sources: Record<'notify' | 'reply' | 'deemed' | 'quotation' | 'confirm', RuleSource>;
}

export interface RuleSet {
  form: ContractForm;
  payment: PaymentRules;
  change: ChangeRules;
}

const ACT = 'https://www.legislation.gov.uk/ukpga/1996/53/part/II';
const SCHEME = 'https://legislation.gov.uk/ukdsi/1998/0110653610/schedule/part/II/data.pdf';
const CECA59 =
  'https://gmhplanning.co.uk/wp-content/uploads/2025/11/CECA-NEC4-Bulletin-No.59-Lack-of-Response-Time-bars-and-Deemed-Acceptances-in-NEC-Contracts-November-2025.pdf';

const statutoryPaymentSources = {
  defaultNotice: { label: "Payee's notice in default, s110B Construction Act", confidence: 'verified', url: ACT },
  suspension: { label: '7 days\' notice of intention to suspend, s112 Construction Act', confidence: 'verified', url: ACT },
} as const;

const noTimeBarChange = (label: string): ChangeRules => ({
  kind: 'variation',
  timeBarWeeks: null,
  replyWeeks: null,
  deemedAcceptanceWeeksAfterFailureNotice: null,
  quotationWeeks: null,
  confirmInWritingDays: 7,
  sources: {
    notify: { label: `${label}: no standard time-bar for variations`, confidence: 'practice' },
    reply: { label: 'Not applicable', confidence: 'practice' },
    deemed: { label: 'Not applicable', confidence: 'practice' },
    quotation: { label: 'Not applicable', confidence: 'practice' },
    confirm: { label: 'Good practice: confirm verbal instructions in writing within 7 days', confidence: 'practice' },
  },
});

export const DEFAULT_RULES: Record<ContractForm, RuleSet> = {
  scheme: {
    form: 'scheme',
    payment: {
      dueDaysAfterValuation: 7,
      lateApplicationMode: 'claim_date',
      finalDaysAfterDue: 17,
      paymentNoticeDaysAfterDue: 5,
      payLessDaysBeforeFinal: 7,
      applicationIsDefaultNotice: false,
      dayCounting: 'statutory',
      suspensionNoticeDays: 7,
      sources: {
        due: { label: 'Scheme Part II para 4: later of 7 days after the period or the claim', confidence: 'verified', url: SCHEME },
        final: { label: 'Scheme Part II para 8: 17 days after the due date', confidence: 'verified', url: SCHEME },
        paymentNotice: { label: 'Scheme Part II para 9 / s110A: within 5 days after the due date', confidence: 'verified', url: SCHEME },
        payLess: { label: 'Scheme Part II para 10: not later than 7 days before the final date', confidence: 'verified', url: SCHEME },
        ...statutoryPaymentSources,
      },
    },
    change: noTimeBarChange('Scheme'),
  },
  jct_dbsub_2016: {
    form: 'jct_dbsub_2016',
    payment: {
      dueDaysAfterValuation: 7,
      lateApplicationMode: 'claim_plus_due_days',
      finalDaysAfterDue: 19,
      paymentNoticeDaysAfterDue: 5,
      payLessDaysBeforeFinal: 5,
      applicationIsDefaultNotice: true,
      dayCounting: 'statutory',
      suspensionNoticeDays: 7,
      sources: {
        due: { label: 'JCT 2016: 7 days after the Interim Valuation Date — check your sub-contract particulars', confidence: 'verify' },
        final: { label: 'JCT 2016 sub-contract: main contract 14 days + 5 — check your sub-contract particulars', confidence: 'verify' },
        paymentNotice: { label: "Contractor's payment notice within 5 days after the due date — check", confidence: 'verify' },
        payLess: { label: 'Pay less notice not later than 5 days before the final date — check', confidence: 'verify' },
        ...statutoryPaymentSources,
      },
    },
    change: noTimeBarChange('JCT DB Sub-Contract'),
  },
  nec4_ecs: {
    form: 'nec4_ecs',
    payment: {
      // ECS payment periods come from the Subcontract Data; Scheme values are the starting point.
      dueDaysAfterValuation: 7,
      lateApplicationMode: 'claim_date',
      finalDaysAfterDue: 17,
      paymentNoticeDaysAfterDue: 5,
      payLessDaysBeforeFinal: 7,
      applicationIsDefaultNotice: false,
      dayCounting: 'statutory',
      suspensionNoticeDays: 7,
      sources: {
        due: { label: 'Scheme default shown: enter the due date period from your Subcontract Data', confidence: 'verify' },
        final: { label: 'Scheme default shown: enter the final date period from your Subcontract Data / Y(UK)2', confidence: 'verify' },
        paymentNotice: { label: 'Scheme default shown: check your Subcontract Data / Y(UK)2', confidence: 'verify' },
        payLess: { label: 'Scheme default shown: check your Subcontract Data / Y(UK)2', confidence: 'verify' },
        ...statutoryPaymentSources,
      },
    },
    change: {
      kind: 'nec_compensation_event',
      timeBarWeeks: 7,
      replyWeeks: 1,
      deemedAcceptanceWeeksAfterFailureNotice: 2,
      quotationWeeks: 2,
      confirmInWritingDays: 7,
      sources: {
        notify: { label: 'ECS cl. 61.3: notify within 7 weeks of becoming aware (ECC is 8)', confidence: 'verified', url: CECA59 },
        reply: { label: 'Contractor replies within 1 week (cl. 61.4 pattern) — check', confidence: 'verify' },
        deemed: { label: 'After a failure-to-reply notice, 2 more weeks gives deemed acceptance — check', confidence: 'verify' },
        quotation: { label: 'Quotation period set to 2 weeks (earliest plausible; ECC is 3) — check', confidence: 'verify' },
        confirm: { label: 'Good practice: confirm verbal instructions in writing within 7 days', confidence: 'practice' },
      },
    },
  },
};

export type RuleOverrides = Partial<{
  dueDaysAfterValuation: number;
  finalDaysAfterDue: number;
  paymentNoticeDaysAfterDue: number;
  payLessDaysBeforeFinal: number;
  applicationIsDefaultNotice: boolean;
  timeBarWeeks: number;
  replyWeeks: number;
  quotationWeeks: number;
}>;

const NUMERIC_LIMITS: Record<string, [number, number]> = {
  dueDaysAfterValuation: [0, 90],
  finalDaysAfterDue: [0, 120],
  paymentNoticeDaysAfterDue: [0, 30],
  payLessDaysBeforeFinal: [0, 60],
  timeBarWeeks: [1, 52],
  replyWeeks: [1, 12],
  quotationWeeks: [1, 12],
};

export function validateOverrides(o: RuleOverrides): string[] {
  const errors: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    if (k === 'applicationIsDefaultNotice') {
      if (typeof v !== 'boolean') errors.push(`${k} must be true or false`);
      continue;
    }
    const lim = NUMERIC_LIMITS[k];
    if (!lim) {
      errors.push(`Unknown setting ${k}`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isInteger(v) || v < lim[0] || v > lim[1]) {
      errors.push(`${k} must be a whole number from ${lim[0]} to ${lim[1]}`);
    }
  }
  return errors;
}

/** Defaults for the form with the project's own periods applied. Overridden rules are marked user_entry. */
export function resolveRules(form: ContractForm, overrides: RuleOverrides = {}): RuleSet {
  const errors = validateOverrides(overrides);
  if (errors.length) throw new Error(`Invalid contract settings: ${errors.join('; ')}`);
  const base = DEFAULT_RULES[form];
  const p = { ...base.payment, sources: { ...base.payment.sources } };
  const c = { ...base.change, sources: { ...base.change.sources } };
  const own = (label: string): RuleSource => ({ label: `${label} (from your contract)`, confidence: 'user_entry' });

  if (overrides.dueDaysAfterValuation !== undefined) {
    p.dueDaysAfterValuation = overrides.dueDaysAfterValuation;
    p.sources.due = own(`Due ${overrides.dueDaysAfterValuation} days after valuation`);
  }
  if (overrides.finalDaysAfterDue !== undefined) {
    p.finalDaysAfterDue = overrides.finalDaysAfterDue;
    p.sources.final = own(`Final date ${overrides.finalDaysAfterDue} days after due`);
  }
  if (overrides.paymentNoticeDaysAfterDue !== undefined) {
    p.paymentNoticeDaysAfterDue = overrides.paymentNoticeDaysAfterDue;
    p.sources.paymentNotice = own(`Payment notice within ${overrides.paymentNoticeDaysAfterDue} days after due`);
  }
  if (overrides.payLessDaysBeforeFinal !== undefined) {
    p.payLessDaysBeforeFinal = overrides.payLessDaysBeforeFinal;
    p.sources.payLess = own(`Pay less notice ${overrides.payLessDaysBeforeFinal} days before final date`);
  }
  if (overrides.applicationIsDefaultNotice !== undefined) {
    p.applicationIsDefaultNotice = overrides.applicationIsDefaultNotice;
  }
  if (c.kind === 'nec_compensation_event') {
    if (overrides.timeBarWeeks !== undefined) {
      c.timeBarWeeks = overrides.timeBarWeeks;
      c.sources.notify = own(`Notify within ${overrides.timeBarWeeks} weeks of awareness`);
    }
    if (overrides.replyWeeks !== undefined) {
      c.replyWeeks = overrides.replyWeeks;
      c.sources.reply = own(`Reply within ${overrides.replyWeeks} weeks`);
    }
    if (overrides.quotationWeeks !== undefined) {
      c.quotationWeeks = overrides.quotationWeeks;
      c.sources.quotation = own(`Quotation within ${overrides.quotationWeeks} weeks`);
    }
  }
  if (p.payLessDaysBeforeFinal > p.finalDaysAfterDue) {
    throw new Error('Pay less period cannot be longer than the period from due date to final date');
  }
  return { form, payment: p, change: c };
}
