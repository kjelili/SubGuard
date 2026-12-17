import { isExcludedDay } from './holidays';

/** Calendar date as 'YYYY-MM-DD'. No time zone; all maths in UTC to avoid DST drift. */
export type ISODate = string;

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(v: unknown): v is ISODate {
  if (typeof v !== 'string' || !ISO_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function assertISODate(v: unknown, field: string): ISODate {
  if (!isISODate(v)) throw new Error(`${field} must be a valid date (YYYY-MM-DD), got ${String(v)}`);
  return v;
}

function toDate(iso: ISODate): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function fromDate(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addCalendarDays(iso: ISODate, n: number): ISODate {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return fromDate(d);
}

export function addWeeks(iso: ISODate, weeks: number): ISODate {
  return addCalendarDays(iso, weeks * 7);
}

export type DayCounting = 'statutory' | 'calendar';

/**
 * Move n counted days from a date. The period starts the day after the date (s116(2)).
 * 'statutory' skips Christmas Day, Good Friday and E&W bank holidays (s116(3)).
 * n > 0 moves forward ("within n days after"), n < 0 moves back ("n days before").
 */
export function addDays(iso: ISODate, n: number, counting: DayCounting): ISODate {
  if (!Number.isInteger(n)) throw new Error(`Day count must be a whole number, got ${n}`);
  if (counting === 'calendar' || n === 0) return addCalendarDays(iso, n);
  const step = n > 0 ? 1 : -1;
  let remaining = Math.abs(n);
  let cur = iso;
  while (remaining > 0) {
    cur = addCalendarDays(cur, step);
    if (!isExcludedDay(cur)) remaining -= 1;
  }
  return cur;
}

/** Number of counted days from a (exclusive) to b (inclusive). Negative if b is before a. */
export function countDays(a: ISODate, b: ISODate, counting: DayCounting): number {
  if (a === b) return 0;
  if (b < a) return -countDays(b, a, counting);
  let cur = a;
  let count = 0;
  while (cur !== b) {
    cur = addCalendarDays(cur, 1);
    if (counting === 'calendar' || !isExcludedDay(cur)) count += 1;
  }
  return count;
}

export function maxDate(...dates: (ISODate | null | undefined)[]): ISODate | null {
  const valid = dates.filter((d): d is ISODate => !!d);
  if (valid.length === 0) return null;
  return valid.reduce((m, d) => (d > m ? d : m));
}

export function compareISO(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function daysBetweenCalendar(a: ISODate, b: ISODate): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000);
}

export function todayISO(now: Date = new Date()): ISODate {
  // Local calendar date of the user (UK users: Europe/London).
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatUK(iso: ISODate | null | undefined): string {
  if (!iso) return '';
  const d = toDate(iso);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
