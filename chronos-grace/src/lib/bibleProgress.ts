import { useSyncExternalStore } from "react";
import counts from "../data/verseCounts.json";

/**
 * Bible journey, on this device.
 * - One combined percentage: a chapter counts once, read or heard, in any translation.
 * - Weighted by verses (Psalm 119 counts far more than Psalm 117), out of 31,102.
 * - A journey can be restarted; finished journeys are kept as history.
 * - "Days in the Word": a day counts when at least one chapter is completed.
 */
const VERSES = counts as number[][];
export const TOTAL_VERSES = VERSES.reduce((s, b) => s + b.reduce((x, y) => x + y, 0), 0);
export const TOTAL_CHAPTERS = VERSES.reduce((s, b) => s + b.length, 0);

export interface ChapterProgress { r?: number; l?: number } // timestamps: read / listened
export interface PastJourney { startedAt: number; endedAt: number; percent: number; chapters: number }
interface State {
  done: Record<string, ChapterProgress>;
  startedAt: number;
  history: PastJourney[];
  days: string[]; // local dates (YYYY-MM-DD) with at least one chapter completed
}

const KEY = "chronos-grace:bible-progress";
const META_KEY = "chronos-grace:bible-journey";
const read = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };

let state: State = (() => {
  const meta = read<{ startedAt?: number; history?: PastJourney[]; days?: string[] }>(META_KEY, {});
  return { done: read(KEY, {}), startedAt: meta.startedAt ?? Date.now(), history: meta.history ?? [], days: meta.days ?? [] };
})();
const listeners = new Set<() => void>();
function save(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state.done));
    localStorage.setItem(META_KEY, JSON.stringify({ startedAt: state.startedAt, history: state.history, days: state.days }));
  } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

/** The journey as the account backup stores it. */
export interface ProgressSnapshot { done: Record<string, ChapterProgress>; startedAt: number; history: PastJourney[]; days: string[] }
export const getProgress = (): ProgressSnapshot => ({ done: state.done, startedAt: state.startedAt, history: state.history, days: state.days });
/** The account backup combined this device's journey with another's. */
export function replaceProgress(p: ProgressSnapshot) { save({ ...state, ...p }); }

const localDay = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;

/** Told each time a chapter is finished, even one read before (a reading plan counts it again). */
export const onChapterFinished = new Set<(b: number, c: number) => void>();

export function markChapter(b: number, c: number, how: "read" | "listened") {
  onChapterFinished.forEach((f) => f(b, c));
  const k = `${b}:${c}`;
  const cur = state.done[k] ?? {};
  if (how === "read" ? cur.r : cur.l) return false;
  const today = localDay();
  save({
    ...state,
    done: { ...state.done, [k]: { ...cur, [how === "read" ? "r" : "l"]: Date.now() } },
    days: state.days.includes(today) ? state.days : [...state.days, today].slice(-800),
  });
  return true;
}

/** Keep this journey in history and begin again at 0%. */
export function startNewJourney() {
  const s = summary(state.done);
  save({
    ...state,
    done: {},
    startedAt: Date.now(),
    history: s.chapters > 0 ? [{ startedAt: state.startedAt, endedAt: Date.now(), percent: s.percent, chapters: s.chapters }, ...state.history] : state.history,
  });
}

export const isChapterDone = (b: number, c: number) => !!state.done[`${b}:${c}`];

export function summary(d = state.done) {
  let verses = 0, chapters = 0, read = 0, listened = 0;
  for (const [k, p] of Object.entries(d)) {
    const [b, c] = k.split(":").map(Number);
    verses += VERSES[b - 1]?.[c - 1] ?? 0;
    chapters += 1;
    if (p.r) read += 1;
    if (p.l) listened += 1;
  }
  return { percent: (verses / TOTAL_VERSES) * 100, chapters, read, listened };
}

export function bookProgress(b: number, d = state.done) {
  let n = 0;
  for (let c = 1; c <= VERSES[b - 1].length; c++) if (d[`${b}:${c}`]) n++;
  return { done: n, total: VERSES[b - 1].length };
}

/** Current streak (alive if today or yesterday has a completed chapter) and the best ever. */
export function streak(days = state.days, now = new Date()) {
  const set = new Set(days);
  const step = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  let cursor = set.has(localDay(now)) ? now : step(now, -1);
  let current = 0;
  while (set.has(localDay(cursor))) { current++; cursor = step(cursor, -1); }
  let best = 0, run = 0, prev: string | null = null;
  for (const d of [...set].sort()) {
    run = prev && localDay(step(new Date(`${prev}T12:00:00`), 1)) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best, today: set.has(localDay(now)) };
}

/** "12.4%" below 100 shows one decimal so early progress is visible. */
export const formatPercent = (p: number) => (p > 0 && p < 0.1 ? "<0.1%" : p >= 100 ? "100%" : `${p.toFixed(1)}%`);

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Run after any change to the journey (Read Together keeps the shared numbers current). */
export const subscribeProgress = subscribe;
export const useProgress = () => useSyncExternalStore(subscribe, () => state.done);
export const useJourney = () => useSyncExternalStore(subscribe, () => state);
export const chapterVerseCount = (b: number, c: number) => VERSES[b - 1]?.[c - 1] ?? 0;
