import { describe, expect, it } from "vitest";
import { parseDate, relative, searchDays } from "./daySearch";

const ctx = { birth: { y: 1976, m: 5, d: 15 }, today: { y: 2026, m: 11, d: 29 }, inclusive: false, maxIndex: 30000 };

describe("day search", () => {
  it("reads dates typed in common ways", () => {
    expect(parseDate("2009-02-14")).toEqual({ y: 2009, m: 2, d: 14 });
    expect(parseDate("14 Feb 2009")).toEqual({ y: 2009, m: 2, d: 14 });
    expect(parseDate("February 14th, 2009")).toEqual({ y: 2009, m: 2, d: 14 });
    expect(parseDate("14/02/2009", false)).toEqual({ y: 2009, m: 2, d: 14 });
    expect(parseDate("02/14/2009", false)).toEqual({ y: 2009, m: 2, d: 14 }); // 14 can't be a month
    expect(parseDate("03/04/2009", true)).toEqual({ y: 2009, m: 3, d: 4 });
    expect(parseDate("30 Feb 2009")).toBeNull();
    expect(parseDate("20000")).toBeNull();
  });

  it("finds a day number, a date and milestones by name", () => {
    const n = searchDays("20000", ctx);
    expect(n[0]).toMatchObject({ dayNumber: 20000, title: "Twenty Thousand Days of Grace", date: { y: 2031, m: 2, d: 16 }, daysAway: 1540, when: "in 1,540 days" });
    expect(n.slice(1).every((h) => String(h.dayNumber).startsWith("20000"))).toBe(true);
    const d = searchDays("14 Feb 2009", ctx);
    expect(d[0]).toMatchObject({ dayNumber: 11963, title: "Day 11,963", when: "17 years ago" });
    expect(searchDays("binary", ctx)[0].title).toMatch(/^Binary Day/);
    expect(searchDays("billion", ctx).map((h) => h.title)).toContain("Two Billion Seconds");
    expect(searchDays("birthday", ctx)[0]).toMatchObject({ title: "51st birthday", date: { y: 2027, m: 5, d: 15 } });
    expect(searchDays("", ctx)[0].dayNumber).toBeGreaterThan(18460);
    expect(searchDays("1 Jan 1970", ctx)).toEqual([]);
  });

  it("says when, plainly", () => {
    expect(relative(0)).toBe("Today");
    expect(relative(1540)).toBe("in 1,540 days");
    expect(relative(-6200)).toBe("16 years ago");
  });
});
