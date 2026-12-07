import { describe, expect, it, beforeEach } from "vitest";
import { _chrono, carryOn, describeDay, endPlan, getPlan, planDays, planStatus, startPlan, ORDERS, PACES } from "./biblePlan";
import { markChapter } from "./bibleProgress";
import counts from "../data/verseCounts.json";

const all = (counts as number[][]).flatMap((b, i) => b.map((_, c) => `${i + 1}:${c + 1}`));
const nt = all.filter((k) => Number(k.split(":")[0]) >= 40);
const keys = (days: [number, number][][]) => days.flat().map(([b, c]) => `${b}:${c}`);

describe("reading plans", () => {
  it("chronological lists hold every chapter exactly once", () => {
    const ot = _chrono.ot.map(([b, c]) => `${b}:${c}`), n = _chrono.nt.map(([b, c]) => `${b}:${c}`);
    expect(new Set(ot).size).toBe(ot.length);
    expect([...ot, ...n].sort()).toEqual([...all].sort());
  });
  for (const p of PACES) for (const o of ORDERS) {
    it(`${p.key} · ${o.key}: every chapter once, every day has reading`, () => {
      const days = planDays(p.key, o.key);
      expect(days.length).toBe(p.days);
      const k = keys(days);
      expect(new Set(k).size).toBe(k.length);
      expect([...k].sort()).toEqual([...(p.key === "nt90" ? nt : all)].sort());
      expect(days.every((d) => d.length > 0)).toBe(true);
    });
  }
  it("front to back starts at Genesis and a mix day has three parts", () => {
    expect(describeDay(planDays("year", "front")[0])).toMatch(/^Genesis 1/);
    expect(describeDay(planDays("year", "mix")[0])).toMatch(/^Genesis 1.* · Matthew 1.* · Psalm/);
    expect(describeDay([[19, 1], [19, 2]])).toBe("Psalms 1–2");
    expect(describeDay([[57, 1]])).toBe("Philemon");
  });
});

describe("a plan in progress", () => {
  beforeEach(() => endPlan());
  it("counts the day from its own start, and reading ahead", () => {
    startPlan("year", "front", "2026-11-03");
    const s = planStatus(getPlan(), "2026-12-06")!;
    expect(s.day).toBe(34);
    expect(s.behind).toBe(33);
    for (const [b, c] of planDays("year", "front").slice(0, 34).flat()) markChapter(b, c, "read");
    const t = planStatus(getPlan(), "2026-12-06")!;
    expect(t.behind).toBe(0);
    expect(t.todayDone).toBe(true);
  });
  it("carry on from today moves the first unfinished day to today", () => {
    startPlan("nt90", "mix", "2026-11-01");
    carryOn("2026-11-11");
    const s = planStatus(getPlan(), "2026-11-11")!;
    expect(s.day).toBe(1);
    expect(s.behind).toBe(0);
  });
});
