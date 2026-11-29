import { describe, expect, it } from "vitest";
import { parseRef, plain, segments } from "./bible";
import { SCRIPTURES } from "../data/scriptures";

describe("bible references", () => {
  it("parses common forms", () => {
    expect(parseRef("Psalm 90:12")).toEqual({ b: 19, c: 90, v: 12, vEnd: undefined });
    expect(parseRef("Philippians 4:6–7")).toEqual({ b: 50, c: 4, v: 6, vEnd: 7 });
    expect(parseRef("1 Peter 5:7")).toEqual({ b: 60, c: 5, v: 7, vEnd: undefined });
    expect(parseRef("Song of Solomon 2")).toEqual({ b: 22, c: 2, v: undefined, vEnd: undefined });
    expect(parseRef("Hezekiah 1:1")).toBeNull();
    expect(parseRef("Jude 2:1")).toBeNull(); // Jude has one chapter
  });
  it("can open every curated scripture in the Bible tab", () => {
    for (const s of SCRIPTURES) expect(parseRef(s.ref), s.ref).not.toBeNull();
  });
  it("handles inline marks", () => {
    const t = "⸤I am⸥ the ⸢way⸣";
    expect(plain(t)).toBe("I am the way");
    expect(segments(t)).toEqual([
      { text: "I am", italic: false, jesus: true },
      { text: " the ", italic: false, jesus: false },
      { text: "way", italic: true, jesus: false },
    ]);
  });
});
