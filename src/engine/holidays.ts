// England and Wales bank holidays, from https://www.gov.uk/bank-holidays (checked 2026-12-17).
// s116(3) Construction Act excludes Christmas Day, Good Friday and England & Wales bank holidays
// from statutory periods. Update this list each year from the gov.uk feed.

export const EW_BANK_HOLIDAYS: readonly string[] = [
  // 2021
  '2021-01-01', '2021-04-02', '2021-04-05', '2021-05-03', '2021-05-31', '2021-08-30', '2021-12-27', '2021-12-28',
  // 2022
  '2022-01-03', '2022-04-15', '2022-04-18', '2022-05-02', '2022-06-02', '2022-06-03', '2022-08-29', '2022-09-19',
  '2022-12-26', '2022-12-27',
  // 2023
  '2023-01-02', '2023-04-07', '2023-04-10', '2023-05-01', '2023-05-08', '2023-05-29', '2023-08-28', '2023-12-25',
  '2023-12-26',
  // 2024
  '2024-01-01', '2024-03-29', '2024-04-01', '2024-05-06', '2024-05-27', '2024-08-26', '2024-12-25', '2024-12-26',
  // 2025
  '2025-01-01', '2025-04-18', '2025-04-21', '2025-05-05', '2025-05-26', '2025-08-25', '2025-12-25', '2025-12-26',
  // 2026
  '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28',
  // 2027
  '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28',
  // 2028
  '2028-01-03', '2028-04-14', '2028-04-17', '2028-05-01', '2028-05-29', '2028-08-28', '2028-12-25', '2028-12-26',
  // 2029
  '2029-01-01', '2029-03-30', '2029-04-02', '2029-05-07', '2029-05-28', '2029-08-27', '2029-12-25', '2029-12-26',
];

export const HOLIDAY_DATA_FIRST_YEAR = 2021;
export const HOLIDAY_DATA_LAST_YEAR = 2029;

/** Western Easter Sunday (Anonymous Gregorian algorithm). Used to add Good Friday every year. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const cache = new Map<number, Set<string>>();

/** Days excluded under s116(3) for a given year. */
export function excludedDaysForYear(year: number): Set<string> {
  const hit = cache.get(year);
  if (hit) return hit;
  const set = new Set<string>(EW_BANK_HOLIDAYS.filter((d) => d.startsWith(`${year}-`)));
  // Christmas Day is excluded even when it falls at a weekend (the substitute day is a bank holiday as well).
  set.add(`${year}-12-25`);
  // Good Friday, computed so it is always present.
  const easter = new Date(`${easterSunday(year)}T00:00:00Z`);
  easter.setUTCDate(easter.getUTCDate() - 2);
  set.add(easter.toISOString().slice(0, 10));
  cache.set(year, set);
  return set;
}

export function isExcludedDay(iso: string): boolean {
  return excludedDaysForYear(Number(iso.slice(0, 4))).has(iso);
}

export function hasHolidayData(iso: string): boolean {
  const y = Number(iso.slice(0, 4));
  return y >= HOLIDAY_DATA_FIRST_YEAR && y <= HOLIDAY_DATA_LAST_YEAR;
}
