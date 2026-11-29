import { describe, expect, it } from "vitest";
import { formatPercent, summary, TOTAL_CHAPTERS, TOTAL_VERSES } from "./bibleProgress";

describe("bible progress", () => {
  it("knows the size of the Bible", () => {
    expect(TOTAL_VERSES).toBe(31102);
    expect(TOTAL_CHAPTERS).toBe(1189);
  });
  it("weights by verses, not chapters", () => {
    const short = summary({ "19:117": { r: 1 } });   // Psalm 117: 2 verses
    const long = summary({ "19:119": { l: 1 } });    // Psalm 119: 176 verses
    expect(short.chapters).toBe(1);
    expect(long.percent).toBeGreaterThan(short.percent * 80);
    expect(long.listened).toBe(1);
  });
  it("formats small and complete progress", () => {
    expect(formatPercent(0)).toBe("0.0%");
    expect(formatPercent(0.006)).toBe("<0.1%");
    expect(formatPercent(12.345)).toBe("12.3%");
    expect(formatPercent(100)).toBe("100%");
  });
});

describe("days in the Word", () => {
  it("counts a streak ending today or yesterday, and the best run", async () => {
    const { streak } = await import("./bibleProgress");
    const now = new Date("2026-11-29T10:00:00");
    expect(streak(["2026-11-27", "2026-11-28", "2026-11-29"], now)).toEqual({ current: 3, best: 3, today: true });
    expect(streak(["2026-11-27", "2026-11-28"], now)).toEqual({ current: 2, best: 2, today: false }); // still alive
    expect(streak(["2026-11-20", "2026-11-21", "2026-11-22", "2026-11-26"], now)).toEqual({ current: 0, best: 3, today: false });
  });
});
