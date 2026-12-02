import type { Line } from "../data/blessingScript";
import { versePiece } from "./blessing";
import { diffDays, type YMD } from "./dates";

/**
 * The New Year moment: a countdown in the last seconds of 31 December, a ring
 * of light at midnight, the dawn, last year's stars lighting up one by one,
 * and a word for the year with a spoken blessing. Shown at midnight if the app
 * is open, otherwise the first time it's opened between 1 and 7 January.
 */
export const NEW_YEAR_VERSE = {
  ref: "Isaiah 43:19",
  text: "Behold, I will do a new thing; now it shall spring forth; shall ye not know it?",
};

/** The New Year blessing, in pieces recorded once in both voices (no year in the words, so they last). */
export const NEW_YEAR_LINES: Line[] = [
  { id: "ny-open", text: "Happy New Year, beloved. A new year has dawned, and every day of it is a gift from God." },
  { id: "ny-word", text: "Here is a word for the year ahead." },
  versePiece("Isaiah 43:19", "Behold, I will do a new thing; now it shall spring forth; shall ye not know it? I will even make a way in the wilderness, and rivers in the desert."),
  { id: "ny-pray", text: "May the Lord bless you and keep you through every day of this new year. May each new star in your sky be held by His grace, and may His word be a lamp unto your feet and a light unto your path." },
  { id: "ny-close", text: "Walk into this year with hope. Happy New Year, and God bless you." },
];
export const newYearBlessingText = () => NEW_YEAR_LINES.map((l) => l.text).join(" ");

const SEEN_KEY = "astarinus:new-year";
export const newYearSeen = (year: number) => { try { return localStorage.getItem(SEEN_KEY) === String(year); } catch { return true; } };
export const markNewYearSeen = (year: number) => { try { localStorage.setItem(SEEN_KEY, String(year)); } catch { /* ignore */ } };

/** The first week of January: the moment plays once, and can be played again from Home and You. */
export const inNewYearWeek = (today: YMD) => today.m === 1 && today.d <= 7;
export const isNewYearsEve = (today: YMD) => today.m === 12 && today.d === 31;

/** Last year's days as star indices (from 1 January, or from birth if later), and how many. */
export function lastYearRange(birth: YMD, newYear: number): { from: number; to: number; count: number } {
  const jan1 = { y: newYear - 1, m: 1, d: 1 }, dec31 = { y: newYear - 1, m: 12, d: 31 };
  const from = Math.max(0, diffDays(birth, jan1)), to = diffDays(birth, dec31);
  return { from, to, count: Math.max(0, to - from + 1) };
}

/** Milliseconds until local midnight (for the countdown on 31 December). */
export function msToMidnight(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
