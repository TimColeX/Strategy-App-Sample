import { beforeEach, describe, expect, it } from "vitest";
import { addActiveTime, askDue, loadAsk, markAccepted, markAsked, markNotNow, nextGapDays, noteBlessingSent, noteDayUsed, personalLine } from "./supportAsk";

const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 12).getTime();

/** A store for the test, since node has no localStorage. */
beforeEach(() => {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k),
  };
});

const ctx = (over: Partial<Parameters<typeof askDue>[0]> = {}) => ({ ready: true, online: true, firstOpenAt: T0, promptedToday: false, ...over });
function useFor(days: number) { for (let i = 0; i < days; i++) noteDayUsed(new Date(T0 + i * DAY)); }

describe("support ask", () => {
  it("waits for 7 days of use, the first week, and 3 minutes in the app", () => {
    const now = T0 + 8 * DAY;
    useFor(6); addActiveTime(200_000);
    expect(askDue(ctx(), loadAsk(), now)).toBe(false); // only 6 days used
    useFor(7);
    expect(askDue(ctx(), loadAsk(), now)).toBe(true);
    expect(askDue(ctx({ firstOpenAt: now - 3 * DAY }), loadAsk(), now)).toBe(false); // first week
    markAsked(now);
    expect(loadAsk().activeMs).toBe(0);
  });

  it("never offline, on a day with another prompt, or within 90 days of a gift", () => {
    const now = T0 + 10 * DAY; useFor(7); addActiveTime(180_000);
    expect(askDue(ctx({ online: false }), loadAsk(), now)).toBe(false);
    expect(askDue(ctx({ promptedToday: true }), loadAsk(), now)).toBe(false);
    expect(askDue(ctx({ lastGiftAt: now - 89 * DAY }), loadAsk(), now)).toBe(false);
    expect(askDue(ctx({ lastGiftAt: now - 91 * DAY }), loadAsk(), now)).toBe(true);
  });

  it("spaces asks out 7, 30, 60, then 90 days, and 90 after two 'Maybe later's", () => {
    let now = T0 + 10 * DAY; useFor(7);
    const gaps: number[] = [];
    for (let i = 0; i < 5; i++) { addActiveTime(180_000); markAsked(now); gaps.push(nextGapDays(loadAsk())); now += 200 * DAY; }
    expect(gaps).toEqual([7, 30, 60, 90, 90]);

    localStorage.removeItem("astarinus:support-ask"); useFor(7); now = T0 + 10 * DAY;
    addActiveTime(180_000); markAsked(now); markNotNow();
    addActiveTime(180_000);
    expect(askDue(ctx(), loadAsk(), now + 6 * DAY)).toBe(false);
    expect(askDue(ctx(), loadAsk(), now + 7 * DAY)).toBe(true);
    markAsked(now + 7 * DAY); markNotNow();
    expect(nextGapDays(loadAsk())).toBe(90);
    markAccepted();
    expect(nextGapDays(loadAsk())).toBe(30);
  });

  it("says something personal when there's something to say", () => {
    const now = new Date(T0 + 6 * DAY);
    expect(personalLine("aSTARinUS", loadAsk(), now)).toBeNull();
    useFor(6);
    expect(personalLine("aSTARinUS", loadAsk(), now)).toBe("You've opened aSTARinUS on 6 days this month.");
    for (let i = 0; i < 3; i++) noteBlessingSent(now.getTime() - DAY);
    expect(personalLine("aSTARinUS", loadAsk(), now)).toBe("You've sent 3 blessings to your Circle this month.");
  });
});
