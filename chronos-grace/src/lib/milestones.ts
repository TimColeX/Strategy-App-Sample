import { YMD, ageOn, dateOfDay, diffDays } from "./dates";

export type MilestoneKind = "major" | "round" | "pattern" | "time";

export interface Milestone {
  dayNumber: number;
  kind: MilestoneKind;
  title: string;
  subtitle: string;
}

export interface MilestoneDetail extends Milestone {
  date: YMD;
  age: { years: number; days: number };
  /** Positive = in the future, 0 = today, negative = already passed. */
  daysRemaining: number;
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function under1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (r) parts.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : ""));
  return parts.join(" ");
}

export function numberToWords(n: number): string {
  if (n === 0) return "Zero";
  const th = Math.floor(n / 1000);
  const r = n % 1000;
  return [th ? `${under1000(th)} Thousand` : "", r ? under1000(r) : ""].filter(Boolean).join(" ");
}

function isRepdigit(n: number) {
  const s = String(n);
  return s.length >= 4 && /^(\d)\1+$/.test(s);
}

function isSequential(n: number) {
  const s = String(n);
  if (s.length < 4) return false;
  let up = true, down = true;
  for (let i = 1; i < s.length; i++) {
    if (+s[i] !== +s[i - 1] + 1) up = false;
    if (+s[i] !== +s[i - 1] - 1) down = false;
  }
  return up || down;
}

function isPowerOfTwo(n: number) {
  return n >= 1024 && (n & (n - 1)) === 0;
}

const TIME_MARKERS: Milestone[] = [
  { dayNumber: 11_574, kind: "time", title: "One Billion Seconds", subtitle: "A billion heartbeats of time, give or take" },
  { dayNumber: 20_833, kind: "time", title: "Half a Million Hours", subtitle: "500,000 hours lived" },
  { dayNumber: 23_148, kind: "time", title: "Two Billion Seconds", subtitle: "2,000,000,000 seconds of grace" },
];

/** Every milestone from day 1 to `horizon`, sorted by day number. */
export function allMilestones(horizon: number): Milestone[] {
  const map = new Map<number, Milestone>();
  for (const t of TIME_MARKERS) if (t.dayNumber <= horizon) map.set(t.dayNumber, t);

  for (let n = 1000; n <= horizon; n++) {
    if (map.has(n)) continue;
    if (n % 1000 === 0) {
      const major = n % 5000 === 0;
      map.set(n, {
        dayNumber: n,
        kind: major ? "major" : "round",
        title: `${numberToWords(n)} Days of Grace`,
        subtitle: major ? "A major round milestone" : "A round thousand",
      });
    } else if (isRepdigit(n)) {
      map.set(n, { dayNumber: n, kind: "pattern", title: `Day ${n.toLocaleString("en-US")}`, subtitle: "Repeating digits" });
    } else if (isSequential(n)) {
      map.set(n, { dayNumber: n, kind: "pattern", title: `Day ${n.toLocaleString("en-US")}`, subtitle: "Sequential digits" });
    } else if (isPowerOfTwo(n)) {
      map.set(n, {
        dayNumber: n, kind: "pattern", title: `Binary Day ${n.toLocaleString("en-US")}`,
        subtitle: `2^${Math.log2(n)}: written ${n.toString(2)} in binary`,
      });
    }
  }
  return [...map.values()].sort((a, b) => a.dayNumber - b.dayNumber);
}

export function detail(m: Milestone, birth: YMD, today: YMD, inclusive: boolean): MilestoneDetail {
  const date = dateOfDay(birth, m.dayNumber, inclusive);
  return { ...m, date, age: ageOn(birth, date), daysRemaining: diffDays(today, date) };
}

export function nextMilestone(list: Milestone[], currentDay: number, kinds?: MilestoneKind[]): Milestone | undefined {
  return list.find((m) => m.dayNumber > currentDay && (!kinds || kinds.includes(m.kind)));
}
