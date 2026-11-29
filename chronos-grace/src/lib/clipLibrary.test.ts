import { describe, expect, it } from "vitest";
import { libraryPieces } from "./clipLibrary";
import { dailyBlessing } from "./blessing";
import { SCRIPTURES } from "../data/scriptures";
import { allMilestones, detail } from "./milestones";

describe("clip library", () => {
  it("covers every piece of any day's blessing, milestone days included", () => {
    const lib = new Set(libraryPieces().map((p) => p.text));
    const birth = { y: 1976, m: 5, d: 15 };
    for (let n = 9000; n < 30000; n += 7) {
      const verse = SCRIPTURES[n % SCRIPTURES.length];
      for (const p of dailyBlessing({ dayNumber: n, verse }).pieces) expect(lib.has(p.text)).toBe(true);
    }
    for (const m of allMilestones(30000).filter((x) => x.dayNumber > 9000)) {
      const { pieces } = dailyBlessing({ dayNumber: m.dayNumber, verse: SCRIPTURES[0], milestoneToday: detail(m, birth, birth, false) });
      for (const p of pieces) expect(lib.has(p.text)).toBe(true);
    }
  });
  it("is a modest size to record", () => {
    const lib = libraryPieces();
    const bytes = lib.reduce((n, p) => n + new TextEncoder().encode(p.text).length, 0);
    expect(lib.length).toBeLessThan(400);
    expect(bytes).toBeLessThan(60_000);
  });
});
