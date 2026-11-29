import { describe, expect, it } from "vitest";
import { nextBirthday, reminderItems, upcomingCircleEvents } from "./circleEvents";
import type { CircleMember } from "./storage";

const today = { y: 2026, m: 11, d: 29 };

describe("circle events", () => {
  it("rolls a passed birthday to next year and moves Feb 29 to Feb 28", () => {
    expect(nextBirthday(3, 1, today)).toEqual({ y: 2027, m: 3, d: 1 });
    expect(nextBirthday(11, 29, today)).toEqual(today);
    expect(nextBirthday(2, 29, today)).toEqual({ y: 2027, m: 2, d: 28 });
  });

  it("lists birthdays and milestone days, soonest first", () => {
    // Born so that today is day 14,999 (exclusive): Day 15,000 is tomorrow.
    const members: CircleMember[] = [
      { id: "a", name: "Ayo", relation: "", birthDate: "1985-11-05" },
      { id: "b", name: "Bisi", relation: "", invite: { id: "x", state: "shared", month: 12, day: 3, milestoneToday: true } },
      { id: "c", name: "Chi", relation: "", invite: { id: "y", state: "pending" } },
    ];
    const ev = upcomingCircleEvents(members, today, false, 10);
    expect(ev.map((e) => `${e.daysAway} ${e.label}`)).toEqual(["0 Bisi has a milestone day", "1 Ayo reaches Day 15,000", "4 Bisi's birthday"]);
  });

  it("only sends known dates to the server for reminders", () => {
    const members: CircleMember[] = [
      { id: "a", name: "Ayo", relation: "", birthDate: "1985-11-05" },
      { id: "b", name: "Bisi", relation: "", invite: { id: "x", state: "shared", month: 11, day: 30 } },
    ];
    const items = reminderItems(members, today, false);
    expect(items[0]).toEqual({ date: "2026-11-30", title: "Ayo reaches Day 15,000 tomorrow" });
    expect(items.some((i) => i.title.includes("Bisi"))).toBe(false);
  });
});
