import { describe, expect, it } from "vitest";
import { ageOn, dateOfDay, daysLived, parseISODate, weekday } from "./dates";
import { allMilestones, nextMilestone, numberToWords } from "./milestones";

const birth = parseISODate("1976-05-15")!;

describe("date math", () => {
  it("counts days across DST boundaries without drift", () => {
    expect(daysLived(parseISODate("2024-03-09")!, parseISODate("2024-03-11")!)).toBe(2);
    expect(daysLived(parseISODate("2024-10-26")!, parseISODate("2024-10-28")!)).toBe(2);
  });
  it("supports inclusive counting", () => {
    expect(daysLived(birth, birth)).toBe(0);
    expect(daysLived(birth, birth, true)).toBe(1);
  });
  it("round-trips day numbers to dates", () => {
    const today = parseISODate("2026-11-28")!;
    const n = daysLived(birth, today);
    expect(dateOfDay(birth, n)).toEqual(today);
    expect(dateOfDay(birth, n + 1, true)).toEqual(today);
  });
  it("matches the spec example (born 1976-05-15)", () => {
    expect(daysLived(birth, parseISODate("2026-11-28")!)).toBe(18459);
    expect(ageOn(birth, parseISODate("2026-11-28")!)).toEqual({ years: 50, days: 197 });
    const d = dateOfDay(birth, 20000);
    expect(d).toEqual({ y: 2031, m: 2, d: 16 });
    expect(weekday(d)).toBe("Sunday");
    expect(ageOn(birth, d)).toEqual({ years: 54, days: 277 });
  });
  it("handles leap-day birthdays", () => {
    const leap = parseISODate("2000-02-29")!;
    expect(ageOn(leap, parseISODate("2001-02-28")!)).toEqual({ years: 1, days: 0 });
  });
  it("rejects impossible dates", () => {
    expect(parseISODate("2023-02-30")).toBeNull();
  });
});

describe("milestones", () => {
  const list = allMilestones(30000);
  it("detects round, pattern and time milestones", () => {
    const days = list.map((m) => m.dayNumber);
    for (const d of [10000, 11111, 12345, 16384, 20000, 20833, 22222]) expect(days).toContain(d);
    expect(days).not.toContain(10001);
  });
  it("finds the next milestone", () => {
    expect(nextMilestone(list, 18459, ["major", "round"])!.dayNumber).toBe(19000);
  });
  it("spells numbers", () => {
    expect(numberToWords(20000)).toBe("Twenty Thousand");
    expect(numberToWords(18500)).toBe("Eighteen Thousand Five Hundred");
  });
});
