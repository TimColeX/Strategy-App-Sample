import { addDays, ageOn, dateOfDay, diffDays, fmt, isLeap, toUTCDay, type YMD } from "./dates";
import { allMilestones, type Milestone } from "./milestones";

/** One day the search can fly to. */
export interface DayHit {
  dayNumber: number;
  /** Star index (days since birth). */
  index: number;
  date: YMD;
  title: string;
  /** "in 1,540 days" · "Today" · "17 years ago" */
  when: string;
  daysAway: number;
  milestone?: Milestone;
}

export interface SearchCtx { birth: YMD; today: YMD; inclusive: boolean; /** Highest star index the sky can show. */ maxIndex: number }

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "in 1,540 days", "Today", "Yesterday", "3 years ago". */
export function relative(daysAway: number): string {
  if (daysAway === 0) return "Today";
  if (daysAway === 1) return "Tomorrow";
  if (daysAway === -1) return "Yesterday";
  if (daysAway > 0) return `in ${fmt(daysAway)} days`;
  const d = -daysAway;
  if (d < 60) return `${d} days ago`;
  if (d < 730) return `${Math.round(d / 30.44)} months ago`;
  return `${Math.floor(d / 365.25)} years ago`;
}

function valid(y: number, m: number, d: number): YMD | null {
  if (m < 1 || m > 12 || d < 1) return null;
  const dim = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  return d <= dim ? { y, m, d } : null;
}

/**
 * Reads a date typed in common ways: 2009-02-14, 14/02/2009, 2/14/2009,
 * 14 Feb 2009, Feb 14 2009, 14 February 2009. With slashes, day-first unless the
 * phone's language is US English (or the first number can't be a month).
 */
export function parseDate(q: string, usFirst = typeof navigator !== "undefined" && /^en-US/i.test(navigator.language)): YMD | null {
  const s = q.trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/,/g, " ").replace(/\s+/g, " ");
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) {
    const a = +m[1], b = +m[2], y = +m[3];
    const monthFirst = a > 12 ? false : b > 12 ? true : usFirst;
    return monthFirst ? valid(y, a, b) : valid(y, b, a);
  }
  const mon = (w: string) => MONTHS.findIndex((x) => w.startsWith(x)) + 1;
  m = /^(\d{1,2}) ([a-z]+) (\d{4})$/.exec(s);
  if (m && mon(m[2])) return valid(+m[3], mon(m[2]), +m[1]);
  m = /^([a-z]+) (\d{1,2}) (\d{4})$/.exec(s);
  if (m && mon(m[1])) return valid(+m[3], mon(m[1]), +m[2]);
  return null;
}

function hit(ctx: SearchCtx, dayNumber: number, milestone?: Milestone, title?: string): DayHit | null {
  const index = dayNumber - (ctx.inclusive ? 1 : 0);
  if (index < 0) return null;
  const date = dateOfDay(ctx.birth, dayNumber, ctx.inclusive);
  const daysAway = diffDays(ctx.today, date);
  return { dayNumber, index, date, daysAway, milestone, when: relative(daysAway), title: title ?? milestone?.title ?? `Day ${fmt(dayNumber)}` };
}

/** Birthdays as day hits: the next few, or every one if `all`. */
function birthdays(ctx: SearchCtx, count: number): DayHit[] {
  const out: DayHit[] = [];
  const age = ageOn(ctx.birth, ctx.today).years;
  for (let n = age + 1; out.length < count && n < age + 1 + count; n++) {
    const raw = { y: ctx.birth.y + n, m: ctx.birth.m, d: ctx.birth.d };
    const date = valid(raw.y, raw.m, raw.d) ?? { y: raw.y, m: 2, d: 28 };
    const dn = diffDays(ctx.birth, date) + (ctx.inclusive ? 1 : 0);
    const h = hit(ctx, dn, undefined, `${n}${["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]} birthday`);
    if (h) out.push(h);
  }
  return out;
}

const KEYWORDS: [RegExp, (m: Milestone) => boolean][] = [
  [/binary|power/, (m) => m.title.startsWith("Binary")],
  [/billion|second/, (m) => /Seconds/.test(m.title)],
  [/hour/, (m) => /Hours/.test(m.title)],
  [/round|thousand|1,?000/, (m) => m.kind === "round" || m.kind === "major"],
  [/major|5,?000/, (m) => m.kind === "major"],
  [/repeat|same/, (m) => m.subtitle === "Repeating digits"],
  [/sequen|order|1234/, (m) => m.subtitle === "Sequential digits"],
];

/** What the search box shows for a query. Empty query: the next milestones. */
export function searchDays(query: string, ctx: SearchCtx, limit = 6): DayHit[] {
  const q = query.trim().toLowerCase();
  const todayN = diffDays(ctx.birth, ctx.today) + (ctx.inclusive ? 1 : 0);
  const all = allMilestones(ctx.maxIndex + 1);
  const byNumber = new Map(all.map((m) => [m.dayNumber, m]));
  const keep = (hs: (DayHit | null)[]) => hs.filter((h): h is DayHit => !!h && h.index <= ctx.maxIndex).slice(0, limit);
  const upcoming = (filter: (m: Milestone) => boolean) => all.filter((m) => m.dayNumber > todayN && filter(m)).map((m) => hit(ctx, m.dayNumber, m));

  if (!q || /^next/.test(q)) return keep(upcoming(() => true));
  if (/birth/.test(q)) return keep(birthdays(ctx, limit));
  if (/^today|^now/.test(q)) return keep([hit(ctx, todayN, byNumber.get(todayN), "Today")]);

  const date = parseDate(q);
  if (date) {
    if (toUTCDay(date) < toUTCDay(ctx.birth)) return [];
    const dn = diffDays(ctx.birth, date) + (ctx.inclusive ? 1 : 0);
    return keep([hit(ctx, dn, byNumber.get(dn))]);
  }

  const digits = q.replace(/[,\s]/g, "");
  if (/^\d+$/.test(digits)) {
    const n = Number(digits);
    const exact = n >= 1 ? [hit(ctx, n, byNumber.get(n))] : [];
    // Milestones whose number starts with what's typed, nearest to today first.
    const near = all.filter((m) => m.dayNumber !== n && String(m.dayNumber).startsWith(digits))
      .sort((a, b) => Math.abs(a.dayNumber - todayN) - Math.abs(b.dayNumber - todayN))
      .map((m) => hit(ctx, m.dayNumber, m));
    return keep([...exact, ...near]);
  }

  const rule = KEYWORDS.find(([re]) => re.test(q));
  const match = rule ? rule[1] : (m: Milestone) => m.title.toLowerCase().includes(q) || m.subtitle.toLowerCase().includes(q);
  const future = all.filter((m) => m.dayNumber > todayN && match(m));
  const past = all.filter((m) => m.dayNumber <= todayN && match(m)).reverse();
  return keep([...future.slice(0, 4), ...past].map((m) => hit(ctx, m.dayNumber, m)));
}

export { addDays };
