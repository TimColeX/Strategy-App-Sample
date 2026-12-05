import { versePiece } from "./blessing";
import type { Line } from "../data/blessingScript";

/** Spoken once, before the day's blessing, after a gift. Recorded in both voices. */
export const GIFT_THANKS: Line = {
  id: "gift-thanks",
  text: "Beloved, thank you for your gift. Because of you, the Word reaches more hearts each day. May the Lord bless you and keep you, and remember your kindness.",
};
export const GIFT_VERSE: Line = versePiece("Hebrews 6:10", "For God is not unrighteous to forget your work and labour of love, which ye have shewed toward his name, in that ye have ministered to the saints, and do minister.");
export const GIFT_LINES: Line[] = [GIFT_THANKS, GIFT_VERSE];
