/**
 * Deterministic date math. Every calendar date is turned into a UTC-midnight
 * timestamp before differences are taken, so DST changes never make a day
 * count drift.
 */
export const MS_PER_DAY = 86_400_000;

export interface YMD {
  y: number;
  m: number; // 1-12
  d: number;
}

export function parseISODate(iso: string): YMD | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const ymd = { y: +m[1], m: +m[2], d: +m[3] };
  const t = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d));
  // Reject impossible dates such as 2023-02-30.
  if (t.getUTCFullYear() !== ymd.y || t.getUTCMonth() !== ymd.m - 1 || t.getUTCDate() !== ymd.d) return null;
  return ymd;
}

export function toUTCDay(ymd: YMD): number {
  return Date.UTC(ymd.y, ymd.m - 1, ymd.d);
}

/** Today's calendar date in the user's local timezone. */
export function localToday(now: Date = new Date()): YMD {
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

export function toISO(ymd: YMD): string {
  return `${ymd.y}-${String(ymd.m).padStart(2, "0")}-${String(ymd.d).padStart(2, "0")}`;
}

export function addDays(ymd: YMD, days: number): YMD {
  const t = new Date(toUTCDay(ymd) + days * MS_PER_DAY);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function diffDays(from: YMD, to: YMD): number {
  return Math.round((toUTCDay(to) - toUTCDay(from)) / MS_PER_DAY);
}

/**
 * Days lived. Exclusive by default (the birth day itself is day 0);
 * `inclusive` counts the birth day as day 1.
 */
export function daysLived(birth: YMD, today: YMD, inclusive = false): number {
  return diffDays(birth, today) + (inclusive ? 1 : 0);
}

/** The calendar date on which a given day number falls. */
export function dateOfDay(birth: YMD, dayNumber: number, inclusive = false): YMD {
  return addDays(birth, dayNumber - (inclusive ? 1 : 0));
}

/** Age in whole years plus remaining days, birthday-anniversary based. */
export function ageOn(birth: YMD, on: YMD): { years: number; days: number } {
  let years = on.y - birth.y;
  const anniversary = (y: number): YMD => {
    // Feb 29 birthdays celebrate on Feb 28 in non-leap years.
    const d = birth.m === 2 && birth.d === 29 && !isLeap(y) ? 28 : birth.d;
    return { y, m: birth.m, d };
  };
  if (toUTCDay(anniversary(on.y)) > toUTCDay(on)) years -= 1;
  const days = diffDays(anniversary(birth.y + years), on);
  return { years, days };
}

export function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function weekday(ymd: YMD): string {
  return WEEKDAYS[new Date(toUTCDay(ymd)).getUTCDay()];
}

export function formatDate(ymd: YMD, withWeekday = true): string {
  const base = `${MONTHS[ymd.m - 1]} ${ymd.d}, ${ymd.y}`;
  return withWeekday ? `${weekday(ymd)}, ${base}` : base;
}

export function formatAge(a: { years: number; days: number }): string {
  return `${a.years} year${a.years === 1 ? "" : "s"}, ${a.days} day${a.days === 1 ? "" : "s"}`;
}

export const fmt = (n: number) => n.toLocaleString("en-US");
