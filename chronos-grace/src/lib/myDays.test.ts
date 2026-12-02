import { describe, expect, it } from "vitest";
import { countdown, dayReminderItems, memories, upcoming, verseForDay, type MyDay } from "./myDays";
import { mergeDays } from "./backup";

const today = { y: 2026, m: 12, d: 2 };
const wedding: MyDay = { id: "a", name: "Our wedding", date: "2027-06-12", why: "The day we become one." };
const grad: MyDay = { id: "b", name: "Graduation", date: "2024-07-04" };
const soon: MyDay = { id: "c", name: "Baby is due", date: "2026-12-05" };

describe("days that matter", () => {
  it("splits upcoming and memories", () => {
    expect(upcoming([grad, soon, wedding], today).map((d) => d.id)).toEqual(["c", "a"]);
    expect(memories([grad, soon, wedding], today).map((d) => d.id)).toEqual(["b"]);
    expect(upcoming([{ ...soon, date: "2026-12-02" }], today)).toHaveLength(1); // today still counts
  });
  it("picks a verse from the name", () => {
    expect(verseForDay("Our wedding").ref).toMatch(/Ecclesiastes/);
    expect(verseForDay("Baby is due").ref).toBe("Psalm 127:3");
    expect(verseForDay("My ordination").ref).toBe("Isaiah 6:8");
    expect(verseForDay("Something new").ref).toBe("Isaiah 43:19");
  });
  it("writes countdowns", () => {
    expect(countdown(0)).toBe("today");
    expect(countdown(1)).toBe("tomorrow");
    expect(countdown(12)).toBe("in 12 days");
    expect(countdown(192)).toBe("in 6 months");
  });
  it("makes evening-before reminders: a week before, the day, anniversaries", () => {
    const items = dayReminderItems([wedding, grad, soon], today);
    expect(items).toContainEqual({ date: "2027-06-06", title: "✦ Our wedding is a week away" });
    expect(items).toContainEqual({ date: "2027-06-12", title: "✦ Our wedding is tomorrow" });
    expect(items).toContainEqual({ date: "2026-12-05", title: "✦ Baby is due is tomorrow" });
    expect(items.some((i) => i.title.includes("Baby is due is a week away"))).toBe(false); // already inside the week
    expect(items).toContainEqual({ date: "2027-07-04", title: "✦ Tomorrow: 3 years since Graduation" });
  });
  it("merges two devices' days without duplicates", () => {
    expect(mergeDays([wedding], [{ ...wedding, id: "z" }, grad]).map((d) => d.id)).toEqual(["b", "a"]);
  });
});
