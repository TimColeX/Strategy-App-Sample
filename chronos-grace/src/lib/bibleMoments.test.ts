import { beforeEach, describe, expect, it } from "vitest";
import counts from "../data/verseCounts.json";
import { flownToday, markFlown, markWordIntroSeen, nextBibleMilestone, wordIntroSeen } from "./bibleMoments";

beforeEach(() => {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k),
  };
});

describe("nextBibleMilestone", () => {
  it("points at 10% first, with the rest after it", () => {
    const n = nextBibleMilestone(4, {})!;
    expect(n.title).toBe("10% of the Bible");
    expect(n.progress).toBeCloseTo(0.4);
    expect(n.later).toEqual(["25%", "50%", "the New Testament", "the whole Bible"]);
  });
  it("moves on once a milestone is passed", () => {
    expect(nextBibleMilestone(12, {})!.title).toBe("A quarter of the Bible");
    expect(nextBibleMilestone(30, {})!.progress).toBeCloseTo(0.6);
  });
  it("measures the New Testament by its chapters", () => {
    const done: Record<string, { r: number }> = {};
    for (let c = 1; c <= 28; c++) done[`40:${c}`] = { r: 1 }; // all of Matthew
    const n = nextBibleMilestone(55, done)!;
    expect(n.title).toBe("The New Testament");
    expect(n.progress).toBeCloseTo(28 / 260);
  });
  it("is null when every milestone is reached", () => {
    const done: Record<string, { r: number }> = {};
    (counts as number[][]).forEach((book, i) => book.forEach((_, c) => { done[`${i + 1}:${c + 1}`] = { r: 1 }; }));
    expect(nextBibleMilestone(100, done)).toBeNull();
  });
});

describe("the star that flies home", () => {
  it("flies once a day and explains itself once", () => {
    expect(flownToday("2026-12-05")).toBe(false);
    markFlown("2026-12-05");
    expect(flownToday("2026-12-05")).toBe(true);
    expect(flownToday("2026-12-06")).toBe(false);
    expect(wordIntroSeen()).toBe(false);
    markWordIntroSeen();
    expect(wordIntroSeen()).toBe(true);
    expect(flownToday("2026-12-05")).toBe(true);
  });
});
