import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Verse } from "./bible";
import { cardFor, makeCards } from "./scrollCards";

/** A chapter straight from the KJV files the app ships. */
function chapter(b: number, c: number): Verse[] {
  const book = JSON.parse(readFileSync(`public/bible/kjv/${b}.json`, "utf8")) as { c: (string | [string, number])[][] };
  return book.c[c - 1].map((raw, i) => {
    const [text, flags] = typeof raw === "string" ? [raw, 0] : raw;
    return { n: i + 1, text, para: (flags & 1) === 1, poetry: (flags & 2) === 2 };
  });
}

describe("Bible Scroll cards", () => {
  it("covers every verse once, in order, with 1–3 per card", () => {
    for (const [b, c] of [[1, 1], [19, 23], [19, 119], [43, 3], [17, 8]]) {
      const v = chapter(b, c), cards = makeCards(v);
      expect(cards.flatMap((k) => k.verses.map((x) => x.n))).toEqual(v.map((x) => x.n));
      for (const k of cards) expect(k.verses.length).toBeGreaterThanOrEqual(1);
      for (const k of cards) expect(k.verses.length).toBeLessThanOrEqual(3);
    }
  });
  it("keeps short verses together and long ones alone", () => {
    const ps23 = makeCards(chapter(19, 23));
    expect(ps23.length).toBeLessThanOrEqual(4);
    const esther = makeCards(chapter(17, 8));
    expect(esther[cardFor(esther, 9)].verses).toHaveLength(1); // the longest verse in the Bible
  });
  it("finds the card for a verse", () => {
    const cards = makeCards(chapter(1, 1));
    expect(cardFor(cards, 1)).toBe(0);
    expect(cardFor(cards, 31)).toBe(cards.length - 1);
    expect(cardFor(cards, 99)).toBe(-1);
  });
});
