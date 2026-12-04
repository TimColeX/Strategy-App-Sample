import { describe, expect, it } from "vitest";
import { journeyPercent, lastReadLabel, readThisWeek, weekLights } from "./readTogether";

// Thursday 3 December 2026, midday
const now = new Date(2026, 11, 3, 12);

describe("Read Together", () => {
  it("lights the days read this week, Monday to Sunday", () => {
    expect(weekLights(["2026-11-30", "2026-12-02", "2026-12-03", "2026-11-29"], now)).toEqual([true, false, true, true, false, false, false]);
  });
  it("knows whether someone read this week", () => {
    expect(readThisWeek(["2026-11-29"], now)).toBe(false); // last Sunday
    expect(readThisWeek(["2026-11-30"], now)).toBe(true);
    expect(readThisWeek(null, now)).toBe(false);
  });
  it("says when they last read", () => {
    expect(lastReadLabel(["2026-12-03"], now)).toBe("Today");
    expect(lastReadLabel(["2026-11-20", "2026-12-02"], now)).toBe("Yesterday");
    expect(lastReadLabel(["2026-11-30"], now)).toBe("Monday");
    expect(lastReadLabel(["2026-11-24"], now)).toBe("9 days ago");
    expect(lastReadLabel([], now)).toBeNull();
  });
  it("shows whole percentages, with a decimal early on", () => {
    expect(journeyPercent(62.4)).toBe("62%");
    expect(journeyPercent(0.4)).toBe("0.4%");
    expect(journeyPercent(null)).toBe("");
  });
});
