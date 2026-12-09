import { plain, type Verse } from "./bible";

/** One card in Bible → Scroll: 1–3 verses that belong together. */
export interface ScrollCard { verses: Verse[]; from: number; to: number; chars: number }

/**
 * Splits a chapter into cards. A card holds up to 3 verses and about `max` characters,
 * and a new paragraph or a change between prose and poetry starts a new card once the
 * current one has something in it. A very long verse has a card to itself.
 */
export function makeCards(verses: Verse[], max = 240): ScrollCard[] {
  const out: ScrollCard[] = [];
  for (const v of verses) {
    const len = plain(v.text).length;
    const cur = out[out.length - 1];
    const fresh = !cur
      || cur.verses.length >= 3
      || cur.chars + len > max
      || (v.para && cur.chars >= 90)
      || cur.verses[0].poetry !== v.poetry;
    if (fresh) out.push({ verses: [v], from: v.n, to: v.n, chars: len });
    else { cur.verses.push(v); cur.to = v.n; cur.chars += len; }
  }
  return out;
}

/** Text size for a card, so short passages sit large and long ones still fit. */
export const cardFontSize = (chars: number) =>
  chars <= 110 ? 27 : chars <= 180 ? 24.5 : chars <= 250 ? 22 : chars <= 360 ? 19.5 : 17.5;

/** The card that holds a verse. */
export const cardFor = (cards: ScrollCard[], verse: number) => cards.findIndex((k) => verse >= k.from && verse <= k.to);
