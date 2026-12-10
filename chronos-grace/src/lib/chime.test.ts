import { describe, expect, it } from "vitest";
import { chimeWav } from "./chime";

describe("the landing bell as a file (iPhone)", () => {
  it("is a short, soft bell that rings out to silence", async () => {
    const sr = 22050;
    const w = chimeWav(sr);
    const v = new DataView(await w.arrayBuffer());
    const n = (v.byteLength - 44) / 2;
    expect(n).toBe(Math.round(1.7 * sr));
    const peakIn = (a: number, b: number) => { let m = 0; for (let i = Math.round(a * sr); i < Math.round(b * sr); i++) m = Math.max(m, Math.abs(v.getInt16(44 + i * 2, true))); return m / 0x7fff; };
    expect(peakIn(0, 0.2)).toBeGreaterThan(0.08); // rings straight away
    expect(peakIn(0, 0.2)).toBeLessThan(0.15);    // but softly (never near full volume)
    expect(peakIn(1.0, 1.2)).toBeLessThan(peakIn(0, 0.2) / 10); // fading
    expect(peakIn(1.61, 1.7)).toBe(0);            // and silent at the end
  });
});
