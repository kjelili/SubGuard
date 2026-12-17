import type { ISODate } from './dates';
import type { ContractForm, RuleOverrides } from './rules';

export interface Project {
  id: string;
  name: string;
  counterparty: string; // the main contractor
  contractRef: string;
  form: ContractForm;
  overrides: RuleOverrides;
  rulesConfirmed: boolean;
  createdAt: string;
  archived: boolean;
}

export type EventKind =
  | 'instruction_from_contractor' // NEC: time-bar does not apply to events arising from the Contractor's instruction
  | 'physical_conditions'
  | 'access_or_information_delay'
  | 'other';

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  instruction_from_contractor: 'Instruction from the contractor',
  physical_conditions: 'Physical / ground conditions',
  access_or_information_delay: 'Access or information delay',
  other: 'Other',
};

export type EventStatus = 'open' | 'notified' | 'quoted' | 'accepted' | 'rejected' | 'implemented' | 'withdrawn';

export interface SiteEvent {
  id: string;
  projectId: string;
  title: string;
  description: string;
  kind: EventKind;
  awareDate: ISODate;
  instructedBy: string;
  estCost: number | null;
  estDays: number | null;
  status: EventStatus;
  notifiedDate: ISODate | null;
  replyReceivedDate: ISODate | null;
  failureNoticeDate: ISODate | null;
  quotationInstructedDate: ISODate | null;
  quotationSubmittedDate: ISODate | null;
  agreedValue: number | null;
  createdAt: string;
}

export interface PaymentApplication {
  id: string;
  projectId: string;
  reference: string;
  valuationDate: ISODate;
  submittedDate: ISODate;
  amountApplied: number;
  paymentNoticeDate: ISODate | null;
  paymentNoticeAmount: number | null;
  payLessDate: ISODate | null;
  payLessAmount: number | null;
  defaultNoticeDate: ISODate | null;
  paidDate: ISODate | null;
  paidAmount: number | null;
  suspensionNoticeDate: ISODate | null;
  createdAt: string;
}

export type NoticeType =
  | 'nec_ce_notification'
  | 'nec_failure_to_reply'
  | 'instruction_confirmation'
  | 'default_payment_notice'
  | 'suspension_notice';

export interface Notice {
  id: string;
  projectId: string;
  sourceType: 'event' | 'application';
  sourceId: string;
  type: NoticeType;
  body: string;
  sentDate: ISODate | null;
  createdAt: string;
}
