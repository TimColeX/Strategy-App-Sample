import { bookName } from "./bible";
import { TOTAL_CHAPTERS, type ChapterProgress } from "./bibleProgress";
import counts from "../data/verseCounts.json";

/**
 * Moments in the Bible journey that light up the sky:
 * - Word stars: each day with a chapter read or heard glows gold for ever.
 * - Milestones: 10%, 25% and 50% of the Bible, the New Testament, the whole
 *   Bible. Each is celebrated once per journey with a shooting star and a card.
 */
const VERSES = counts as number[][];
const localDay = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;

export interface DayReading { book: number; chapter: number; listened: boolean }

/** The chapters read or heard on a local date (yyyy-mm-dd), in Bible order. */
export function chaptersOnDay(done: Record<string, ChapterProgress>, iso: string): DayReading[] {
  const out: DayReading[] = [];
  for (const [k, p] of Object.entries(done)) {
    const r = p.r && localDay(new Date(p.r)) === iso, l = p.l && localDay(new Date(p.l)) === iso;
    if (!r && !l) continue;
    const [book, chapter] = k.split(":").map(Number);
    out.push({ book, chapter, listened: !r });
  }
  return out.sort((a, b) => a.book - b.book || a.chapter - b.chapter);
}

/** "Genesis 1–3, Psalm 23 · John 3 (heard)": consecutive chapters of a book run together. */
export function describeReading(list: DayReading[]): string[] {
  const lines: string[] = [];
  let i = 0;
  while (i < list.length) {
    let j = i;
    while (j + 1 < list.length && list[j + 1].book === list[i].book && list[j + 1].chapter === list[j].chapter + 1) j++;
    const a = list[i], b = list[j];
    const name = bookName(a.book) === "Psalms" && a === b ? "Psalm" : bookName(a.book);
    const heard = list.slice(i, j + 1).every((x) => x.listened);
    lines.push(`${name} ${a.chapter}${b.chapter !== a.chapter ? `–${b.chapter}` : ""}${heard ? " (heard)" : ""}`);
    i = j + 1;
  }
  return lines;
}

export interface BibleMilestone {
  key: string;
  title: string;
  line: string;
  ref: string;
  text: string;
}

const MILESTONES: (BibleMilestone & { reached: (pct: number, nt: boolean) => boolean })[] = [
  { key: "p10", title: "10% of the Bible", line: "A tenth of the whole Word, read and heard.", ref: "Psalm 119:105", text: "Thy word is a lamp unto my feet, and a light unto my path.", reached: (p) => p >= 10 },
  { key: "p25", title: "A quarter of the Bible", line: "One in every four verses, now part of your journey.", ref: "Psalm 119:103", text: "How sweet are thy words unto my taste! yea, sweeter than honey to my mouth!", reached: (p) => p >= 25 },
  { key: "p50", title: "Half of the Bible", line: "Halfway through the whole Word of God.", ref: "Isaiah 40:8", text: "The grass withereth, the flower fadeth: but the word of our God shall stand for ever.", reached: (p) => p >= 50 },
  { key: "nt", title: "The New Testament", line: "Every chapter from Matthew to Revelation.", ref: "John 20:31", text: "But these are written, that ye might believe that Jesus is the Christ, the Son of God; and that believing ye might have life through his name.", reached: (_, nt) => nt },
  { key: "all", title: "The whole Bible", line: `All ${TOTAL_CHAPTERS.toLocaleString("en-US")} chapters, Genesis to Revelation.`, ref: "2 Timothy 4:7", text: "I have fought a good fight, I have finished my course, I have kept the faith.", reached: (p) => p >= 100 },
];

/** Every chapter of Matthew (40) to Revelation (66) done. */
export function newTestamentDone(done: Record<string, ChapterProgress>) {
  for (let b = 40; b <= 66; b++) for (let c = 1; c <= VERSES[b - 1].length; c++) if (!done[`${b}:${c}`]) return false;
  return true;
}

const SEEN_KEY = "astarinus:bible-moments";

/**
 * The milestone to celebrate now, if any: the highest one reached and not yet
 * celebrated in this journey. All reached ones are then marked as celebrated,
 * so a person who passes two at once sees only the bigger moment.
 */
export function takeBibleMilestone(percent: number, done: Record<string, ChapterProgress>, journeyStart: number): BibleMilestone | null {
  let seen: string[] = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]"); } catch { /* ignore */ }
  const nt = percent >= 20 && newTestamentDone(done);
  const fresh = MILESTONES.filter((m) => m.reached(percent, nt) && !seen.includes(`${journeyStart}:${m.key}`));
  if (!fresh.length) return null;
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, ...fresh.map((m) => `${journeyStart}:${m.key}`)].slice(-60))); } catch { /* ignore */ }
  const { reached: _r, ...m } = fresh[fresh.length - 1];
  return m;
}

/** Streak glow on the Bible tab: 0 (none) to 1 (seven days or more), softer when today isn't read yet. */
export function streakGlow(s: { current: number; today: boolean }) {
  if (s.current <= 0) return 0;
  const g = Math.min(1, 0.45 + 0.08 * s.current);
  return s.today ? g : g * 0.6;
}

/** Short names for the milestones, as used in running text. */
export const MILESTONE_SHORT: Record<string, string> = { p10: "10%", p25: "25%", p50: "50%", nt: "the New Testament", all: "the whole Bible" };

/** The next shooting star to reach, how close it is (0–1), and the ones after it. */
export function nextBibleMilestone(percent: number, done: Record<string, ChapterProgress>): { title: string; progress: number; later: string[] } | null {
  let ntChapters = 0, ntTotal = 0;
  for (let b = 40; b <= 66; b++) for (let c = 1; c <= VERSES[b - 1].length; c++) { ntTotal++; if (done[`${b}:${c}`]) ntChapters++; }
  const nt = ntChapters === ntTotal;
  const short = MILESTONE_SHORT;
  const goal = (key: string) => key === "nt" ? ntChapters / ntTotal : Math.min(1, percent / ({ p10: 10, p25: 25, p50: 50, all: 100 } as Record<string, number>)[key]);
  const open = MILESTONES.filter((m) => !m.reached(percent, nt));
  if (!open.length) return null;
  const [first, ...rest] = open;
  return { title: first.title, progress: goal(first.key), later: rest.map((m) => short[m.key]) };
}

/**
 * The star that flies home: the first chapter of a day sends a gold star from
 * the page to today's star on Home, once a day. The first time, a short card
 * explains what it means.
 */
const FLIGHT_KEY = "astarinus:word-flight";
interface FlightState { last?: string; intro?: boolean }
const readFlight = (): FlightState => { try { return JSON.parse(localStorage.getItem(FLIGHT_KEY) ?? "{}"); } catch { return {}; } };
const writeFlight = (s: FlightState) => { try { localStorage.setItem(FLIGHT_KEY, JSON.stringify(s)); } catch { /* ignore */ } };
export const flownToday = (iso: string) => readFlight().last === iso;
export const markFlown = (iso: string) => writeFlight({ ...readFlight(), last: iso });
export const wordIntroSeen = () => !!readFlight().intro;
export const markWordIntroSeen = () => writeFlight({ ...readFlight(), intro: true });

/** The highest milestone already reached in this journey, to watch its shooting star again. */
export function lastBibleMilestone(percent: number, done: Record<string, ChapterProgress>): BibleMilestone | null {
  const nt = percent >= 20 && newTestamentDone(done);
  const reached = MILESTONES.filter((m) => m.reached(percent, nt));
  if (!reached.length) return null;
  const { reached: _r, ...m } = reached[reached.length - 1];
  return m;
}
