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
