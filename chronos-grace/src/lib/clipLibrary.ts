import { CLOSINGS, DAY_LINES, GREETINGS, MILESTONE_PRAYERS, PASTOR_CLOSINGS, PASTOR_GREETINGS, PASTOR_PRAYERS, PRAYERS, VERSE_INTRO, type Line } from "../data/blessingScript";
import { SCRIPTURES } from "../data/scriptures";
import { allMilestones } from "./milestones";
import { milestonePiece, versePiece } from "./blessing";
import { NEW_YEAR_LINES } from "./newYear";
import { GIFT_LINES } from "./giftLines";
import { CHRISTMAS_VERSE } from "./christmas";

/** Milestones are recorded up to this day (about 109 years). */
export const MILESTONE_HORIZON = 40_000;

/**
 * Every piece a daily blessing can contain, so the whole library can be
 * recorded ahead of time. Admin-approved lines and verse picks are recorded
 * when approved (record-content function), or passed in here as `extra`.
 */
export function libraryPieces(extra: Line[] = []): Line[] {
  const all: Line[] = [
    ...GREETINGS, ...PASTOR_GREETINGS, ...DAY_LINES, VERSE_INTRO,
    ...PRAYERS, ...PASTOR_PRAYERS, ...MILESTONE_PRAYERS, ...CLOSINGS, ...PASTOR_CLOSINGS,
    ...SCRIPTURES.map((s) => versePiece(s.ref, s.text)),
    ...allMilestones(MILESTONE_HORIZON).map(milestonePiece),
    ...NEW_YEAR_LINES,
    versePiece(CHRISTMAS_VERSE.ref, CHRISTMAS_VERSE.text), // Christmas Day's verse
    ...GIFT_LINES,
    ...extra,
  ];
  const seen = new Set<string>();
  return all.filter((p) => (seen.has(p.text) ? false : (seen.add(p.text), true)));
}
