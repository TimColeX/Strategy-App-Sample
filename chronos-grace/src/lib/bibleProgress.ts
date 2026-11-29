import { useSyncExternalStore } from "react";
import counts from "../data/verseCounts.json";

/**
 * Bible journey: which chapters have been read or listened to, on this device.
 * The percentage is weighted by verses (Psalm 119 counts for far more than
 * Psalm 117), out of the 31,102 verses of the KJV numbering.
 */
const VERSES = counts as number[][];
export const TOTAL_VERSES = VERSES.reduce((s, b) => s + b.reduce((x, y) => x + y, 0), 0);
export const TOTAL_CHAPTERS = VERSES.reduce((s, b) => s + b.length, 0);

export interface ChapterProgress { r?: number; l?: number } // timestamps: read / listened
const KEY = "chronos-grace:bible-progress";

let done: Record<string, ChapterProgress> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } })();
const listeners = new Set<() => void>();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(done)); } catch { /* ignore */ } listeners.forEach((l) => l()); };

export function markChapter(b: number, c: number, how: "read" | "listened") {
  const k = `${b}:${c}`;
  const cur = done[k] ?? {};
  if (how === "read" ? cur.r : cur.l) return false;
  done = { ...done, [k]: { ...cur, [how === "read" ? "r" : "l"]: Date.now() } };
  save();
  return true;
}

export const isChapterDone = (b: number, c: number) => !!done[`${b}:${c}`];

export function summary(d = done) {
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

export function bookProgress(b: number, d = done) {
  let n = 0;
  for (let c = 1; c <= VERSES[b - 1].length; c++) if (d[`${b}:${c}`]) n++;
  return { done: n, total: VERSES[b - 1].length };
}

/** "12.4%" below 100 shows one decimal so early progress is visible. */
export const formatPercent = (p: number) => (p > 0 && p < 0.1 ? "<0.1%" : p >= 100 ? "100%" : `${p.toFixed(1)}%`);

export const useProgress = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => done);
export const chapterVerseCount = (b: number, c: number) => VERSES[b - 1]?.[c - 1] ?? 0;
