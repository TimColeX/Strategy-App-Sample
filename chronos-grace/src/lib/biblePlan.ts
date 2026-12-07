import { useSyncExternalStore } from "react";
import counts from "../data/verseCounts.json";
import { BOOKS } from "../data/books";
import { onChapterFinished } from "./bibleProgress";
import { addDays, diffDays, parseISODate, toISO, type YMD } from "./dates";

/**
 * Bible in a Year (and its gentler and shorter paces).
 * - The plan's year starts on the day the person begins, never January 1st.
 * - Every plan starts fresh: chapters read before it still count toward the
 *   Bible journey, but the plan's own days begin at Day 1.
 * - Reading ahead counts: a later day's chapters read early show that day as done.
 * - Lives on this device, as a fixed list worked out here: no server, no cost.
 */
export type PlanPace = "year" | "two" | "nt90";
export type PlanOrder = "front" | "chrono" | "mix";
export interface Plan { pace: PlanPace; order: PlanOrder; start: string; pausedAt?: string; read: string[] }

export const PACES: { key: PlanPace; title: string; line: string; days: number }[] = [
  { key: "year", title: "The Bible in a year", line: "About 15 minutes a day · 365 days", days: 365 },
  { key: "two", title: "The Bible in two years", line: "About 8 minutes a day · gentler", days: 730 },
  { key: "nt90", title: "The New Testament in 90 days", line: "About 10 minutes a day · a good first step", days: 90 },
];
export const ORDERS: { key: PlanOrder; title: string; line: string }[] = [
  { key: "front", title: "Front to back", line: "Genesis to Revelation, in Bible order" },
  { key: "chrono", title: "Chronological", line: "In the order events happened" },
  { key: "mix", title: "A daily mix", line: "Some Old Testament, New Testament and a Psalm or Proverb each day" },
];

const VERSES = counts as number[][];
type Ch = [number, number]; // [book, chapter]
const chaptersOf = (b: number, from = 1, to = VERSES[b - 1].length): Ch[] => Array.from({ length: to - from + 1 }, (_, i) => [b, from + i]);
const books = (from: number, to: number): Ch[] => { const out: Ch[] = []; for (let b = from; b <= to; b++) out.push(...chaptersOf(b)); return out; };
const seq = (parts: (number | [number, number, number])[]): Ch[] => parts.flatMap((p) => (typeof p === "number" ? chaptersOf(p) : chaptersOf(p[0], p[1], p[2])));

/**
 * A widely used chronological order, by whole chapters: Job beside Genesis,
 * David's psalms with his life, the prophets beside the kings they spoke to,
 * and the letters placed within Acts.
 */
const CHRONO_OT = seq([
  [1, 1, 11], 18, [1, 12, 50], 2, 3, 4, 5, [19, 90, 90], 6, 7, 8, 9, [13, 1, 10],
  10, [13, 11, 29], [19, 1, 72], [11, 1, 11], [14, 1, 9], 20, 22, 21, [19, 73, 89],
  [11, 12, 22], [12, 1, 14], 32, 30, 28, [12, 15, 17], [23, 1, 39], 33, 29, 31, [12, 18, 25], [14, 10, 36],
  [23, 40, 66], 34, 36, 35, 24, 25, 26, 27, [15, 1, 6], 37, 38, 17, [15, 7, 10], 16, [19, 91, 150], 39,
]);
const CHRONO_NT = seq([
  40, 41, 42, 43, [44, 1, 14], 59, 48, [44, 15, 17], 52, 53, [44, 18, 19], 46, 47, 45, [44, 20, 28],
  49, 50, 51, 57, 54, 56, 60, 58, 55, 61, 65, 62, 63, 64, 66,
]);

const versesOf = ([b, c]: Ch) => VERSES[b - 1][c - 1];

/**
 * Spread chapters over `n` days, keeping their order and balancing reading time
 * by verses. `fill` = every day gets at least one chapter (a stream that is
 * the whole plan); otherwise a day may have none from this stream.
 */
function spread(chs: Ch[], n: number, fill: boolean): Ch[][] {
  const days: Ch[][] = Array.from({ length: n }, () => []);
  const total = chs.reduce((s, c) => s + versesOf(c), 0);
  let acc = 0, d = 0;
  chs.forEach((ch, i) => {
    days[d].push(ch);
    acc += versesOf(ch);
    const left = chs.length - i - 1;
    if (fill) {
      if (d < n - 1 && left > 0 && (acc >= (total * (d + 1)) / n || left <= n - 1 - d)) d++;
    } else {
      while (d < n - 1 && acc >= (total * (d + 1)) / n) d++;
    }
  });
  return days;
}

const cache = new Map<string, Ch[][]>();
/** The plan's readings, day by day (index 0 = Day 1). */
export function planDays(pace: PlanPace, order: PlanOrder): Ch[][] {
  const key = `${pace}:${order}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const n = PACES.find((p) => p.key === pace)!.days;
  const nt = pace === "nt90";
  let days: Ch[][];
  if (order === "mix") {
    const streams = nt
      ? [books(40, 44), books(45, 66)] // Gospels and Acts · the letters and Revelation
      : [books(1, 39).filter(([b]) => b !== 19 && b !== 20), books(40, 66), [...books(19, 20)]];
    const parts = streams.map((s) => spread(s, n, s.length >= n)); // a long enough stream reads every day
    days = Array.from({ length: n }, (_, i) => parts.flatMap((p) => p[i]));
  } else {
    const all = order === "chrono" ? (nt ? CHRONO_NT : [...CHRONO_OT, ...CHRONO_NT]) : nt ? books(40, 66) : books(1, 66);
    days = spread(all, n, true);
  }
  cache.set(key, days);
  return days;
}
/** Every chapter in the canonical chronological lists, for checks. */
export const _chrono = { ot: CHRONO_OT, nt: CHRONO_NT };

/** "Genesis 1–3 · Matthew 1 · Psalm 1" (runs of one book joined). */
export function describeDay(chs: Ch[]): string {
  const runs: { b: number; from: number; to: number }[] = [];
  for (const [b, c] of chs) {
    const last = runs[runs.length - 1];
    if (last && last.b === b && last.to === c - 1) last.to = c;
    else runs.push({ b, from: c, to: c });
  }
  return runs.map((r) => {
    const name = r.b === 19 ? (r.from === r.to ? "Psalm" : "Psalms") : BOOKS[r.b - 1][0];
    const one = VERSES[r.b - 1].length === 1;
    return one ? name : `${name} ${r.from}${r.to > r.from ? `–${r.to}` : ""}`;
  }).join(" · ");
}

// --- The person's plan ----------------------------------------------------------
const KEY = "astarinus:bible-plan";
let plan: Plan | null = (() => { try { const v = localStorage.getItem(KEY); return v ? (JSON.parse(v) as Plan) : null; } catch { return null; } })();
const listeners = new Set<() => void>();
function save(next: Plan | null) {
  plan = next;
  try { if (next) localStorage.setItem(KEY, JSON.stringify(next)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}
export const getPlan = () => plan;
export const usePlan = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => plan);

const todayISO = (now = new Date()) => toISO({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });
export function startPlan(pace: PlanPace, order: PlanOrder, today = todayISO()) { save({ pace, order, start: today, read: [] }); }
export function endPlan() { save(null); }
export function pausePlan(today = todayISO()) { if (plan && !plan.pausedAt) save({ ...plan, pausedAt: today }); }
export function resumePlan(today = todayISO()) {
  if (!plan?.pausedAt) return;
  const away = diffDays(parseISODate(plan.pausedAt)!, parseISODate(today)!);
  save({ ...plan, pausedAt: undefined, start: toISO(addDays(parseISODate(plan.start)!, away)) });
}

/** A chapter finished in the reader (read to the end or heard through) counts toward the plan. */
onChapterFinished.add((b, c) => {
  if (!plan) return;
  const k = `${b}:${c}`;
  if (plan.read.includes(k)) return;
  const inPlan = planDays(plan.pace, plan.order).some((d) => d.some(([x, y]) => x === b && y === c));
  if (inPlan) save({ ...plan, read: [...plan.read, k] });
});
/** The reader should wait for the end of this chapter even if it was read before the plan. */
export function planWants(b: number, c: number) {
  if (!plan) return false;
  const k = `${b}:${c}`;
  return !plan.read.includes(k) && planDays(plan.pace, plan.order).some((d) => d.some(([x, y]) => x === b && y === c));
}

export interface PlanStatus {
  plan: Plan; total: number; day: number; finished: boolean; paused: boolean;
  /** Earlier plan days not yet complete. */
  behind: number;
  today: Ch[]; todayDone: boolean;
  /** The next chapter to read for today (or the first missed one), to open in the reader. */
  next: Ch | null;
  /** When behind: the first unfinished earlier day (1-based) and its chapters still to read. */
  catchUpDay: number; catchUp: Ch[];
  percent: number; ends: YMD;
  dayDone: (i: number) => boolean;
}
export function planStatus(p: Plan | null, today = todayISO()): PlanStatus | null {
  if (!p) return null;
  const days = planDays(p.pace, p.order);
  const total = days.length;
  const read = new Set(p.read);
  const dayDone = (i: number) => days[i].every(([b, c]) => read.has(`${b}:${c}`));
  const asOf = parseISODate(p.pausedAt ?? today)!;
  const day = Math.min(total, Math.max(1, diffDays(parseISODate(p.start)!, asOf) + 1));
  let behind = 0, firstMissed = -1;
  for (let i = 0; i < day - 1; i++) if (!dayDone(i)) { behind++; if (firstMissed < 0) firstMissed = i; }
  const chapters = days.reduce((s, d) => s + d.length, 0);
  const finished = days.every((_, i) => dayDone(i));
  const todayChs = days[day - 1];
  const todayDone = dayDone(day - 1);
  const pick = (i: number) => days[i].find(([b, c]) => !read.has(`${b}:${c}`)) ?? null;
  let next: Ch | null = firstMissed >= 0 ? pick(firstMissed) : pick(day - 1);
  if (!next) for (let i = day; i < total && !next; i++) next = pick(i);
  const catchUp = firstMissed >= 0 ? days[firstMissed].filter(([b, c]) => !read.has(`${b}:${c}`)) : [];
  return {
    plan: p, total, day, finished, paused: !!p.pausedAt, behind, today: todayChs, todayDone, next,
    catchUpDay: firstMissed + 1, catchUp,
    percent: (100 * p.read.length) / chapters, ends: addDays(parseISODate(p.start)!, total - 1), dayDone,
  };
}
/** "Carry on from today": the first unfinished day becomes today; nothing read is lost. */
export function carryOn(today = todayISO()) {
  const s = planStatus(plan, today);
  if (!plan || !s || s.behind === 0) return;
  let first = 0;
  while (first < s.total && s.dayDone(first)) first++;
  save({ ...plan, start: toISO(addDays(parseISODate(today)!, -first)) });
}
