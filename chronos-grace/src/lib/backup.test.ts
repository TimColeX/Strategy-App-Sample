import { describe, expect, it } from "vitest";
import { mergeCircle, mergeProgress } from "./backup";

const p = (done: Record<string, { r?: number; l?: number }>, extra: Partial<{ startedAt: number; history: { startedAt: number; endedAt: number; percent: number; chapters: number }[]; days: string[] }> = {}) =>
  ({ done, startedAt: extra.startedAt ?? 100, history: extra.history ?? [], days: extra.days ?? [] });

describe("mergeCircle (a device's first sync)", () => {
  it("keeps everyone from both lists once", () => {
    const a = [{ id: "1", name: "Ada", relation: "", birthDate: "1990-01-01" }];
    const b = [{ id: "2", name: "Ben", relation: "", birthDate: "1985-02-02" }, { id: "9", name: "ada ", relation: "Sister", birthDate: "1990-01-01" }];
    expect(mergeCircle(a, b).map((m) => m.name)).toEqual(["Ada", "Ben"]);
  });
});

describe("mergeProgress", () => {
  it("adds up chapters read on each device, keeping the first time", () => {
    const m = mergeProgress(p({ "1:1": { r: 200 } }), p({ "1:1": { r: 150, l: 300 }, "1:2": { r: 400 } }, { startedAt: 120 }));
    expect(m.done).toEqual({ "1:1": { r: 150, l: 300 }, "1:2": { r: 400 } });
    expect(m.startedAt).toBe(100);
  });
  it("a brand-new device takes the account's journey", () => {
    const account = p({ "1:1": { r: 200 } }, { startedAt: 50 });
    expect(mergeProgress(account, p({}, { startedAt: 9_999 }))).toEqual(account);
  });
  it("a new journey started on one device clears older chapters everywhere", () => {
    const restarted = p({ "2:1": { r: 600 } }, { startedAt: 500, history: [{ startedAt: 100, endedAt: 500, percent: 1, chapters: 3 }] });
    const other = p({ "1:1": { r: 200 }, "1:2": { r: 450 }, "3:1": { r: 700 } });
    const m = mergeProgress(restarted, other);
    expect(Object.keys(m.done).sort()).toEqual(["2:1", "3:1"]);
    expect(m.startedAt).toBe(500);
    expect(m.history).toHaveLength(1);
  });
});
