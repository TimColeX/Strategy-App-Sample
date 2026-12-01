import { fmt, formatDate } from "./dates";
import type { Milestone, MilestoneDetail } from "./milestones";
import type { Scripture } from "../data/scriptures";
import { SHARE_SIGNOFF } from "./brand";
import { numberToWords } from "./milestones";
import {
  CLOSINGS, DAY_LINES, GREETINGS, MILESTONE_LINES, MILESTONE_PRAYERS, PASTOR_CLOSINGS, PASTOR_GREETINGS, PASTOR_PRAYERS, PRAYERS, VERSE_INTRO, type Line,
} from "../data/blessingScript";

/** The spoken milestone line, e.g. "Today is a special day. You have reached twenty thousand days of life." */
export function milestonePiece(m: Pick<Milestone, "dayNumber" | "kind" | "title">): Line {
  const words = numberToWords(m.dayNumber).toLowerCase();
  const tpl = m.kind === "time" ? MILESTONE_LINES.time : m.kind === "pattern" ? MILESTONE_LINES.pattern : MILESTONE_LINES.round;
  return { id: `${tpl.id}-${m.dayNumber}`, text: tpl.text.replace("{words}", words).replace("{title}", m.title.toLowerCase()) };
}

/** The spoken verse: "Psalm 90:12. So teach us to number our days…" */
export function versePiece(ref: string, text: string): Line {
  return { id: `verse-${ref}`, text: `${ref.replace("–", " to ")}. ${text}` };
}

/** Small integer hash so neighbouring days pick different pieces. */
function pick<T>(list: T[], seed: number): T {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return list[((x ^ (x >>> 16)) >>> 0) % list.length];
}

/**
 * Today's spoken blessing, assembled from the recording library
 * (src/data/blessingScript.ts plus approved admin lines). No names are spoken,
 * so every piece is shared by all users. The day count is spoken only on
 * milestone days.
 */
export function dailyBlessing(opts: {
  dayNumber: number;
  verse: Scripture;
  milestoneToday?: MilestoneDetail;
  extra?: { slot: string; text: string; id: string }[];
}): { text: string; pieces: Line[] } {
  const add = (slot: string, base: Line[]) => base.concat((opts.extra ?? []).filter((l) => l.slot === slot).map((l) => ({ id: `a-${l.id}`, text: l.text })));
  const n = opts.dayNumber;
  const pieces: Line[] = [];
  pieces.push(pick(add("greeting", [...GREETINGS, ...PASTOR_GREETINGS]), n * 7 + 1));
  const m = opts.milestoneToday;
  if (m) {
    pieces.push(milestonePiece(m));
  } else {
    pieces.push(pick(add("day", DAY_LINES), n * 13 + 3));
  }
  pieces.push(VERSE_INTRO);
  pieces.push(versePiece(opts.verse.ref, opts.verse.text));
  pieces.push(pick(add("prayer", [...PRAYERS, ...PASTOR_PRAYERS]), n * 31 + 5));
  if (m) pieces.push(pick(add("milestone_prayer", MILESTONE_PRAYERS), n));
  pieces.push(pick(add("closing", [...CLOSINGS, ...PASTOR_CLOSINGS]), n * 3 + 2));
  return { text: pieces.map((p) => p.text).join(" "), pieces };
}

export function shareMessage(name: string, m: MilestoneDetail, verse: Scripture, self: boolean, translation = "KJV", showCount = true): string {
  const tail = `"${verse.text}" — ${verse.ref} (${translation})\n\n${SHARE_SIGNOFF}`;
  // Your own day: "Today is a gift", with the day number only when you've chosen to show it.
  if (self && m.daysRemaining === 0) {
    return showCount
      ? `✨ Today is a gift: Day ${fmt(m.dayNumber)}, ${m.title}. Grateful for every day He's given me.\n\n${tail}`
      : `✨ Today is a gift, and I'm grateful for every day He's given me.\n\n${tail}`;
  }
  if (self && !showCount) {
    return m.daysRemaining > 0
      ? `✨ A milestone day of grace is coming on ${formatDate(m.date)}.\n\n${tail}`
      : `✨ Looking back with thanks on a milestone day of grace.\n\n${tail}`;
  }
  const who = self ? "I" : name;
  const verb = m.daysRemaining > 0 ? (self ? "will reach" : "reaches") : m.daysRemaining === 0 ? (self ? "reach" : "reaches") : (self ? "reached" : "reached");
  const when = m.daysRemaining > 0 ? ` in ${fmt(m.daysRemaining)} days` : m.daysRemaining === 0 ? " today" : "";
  return `✨ ${who} ${verb} Day ${fmt(m.dayNumber)}${when}: ${m.title}.\n\n"${verse.text}" — ${verse.ref} (${translation})\n\n${SHARE_SIGNOFF}`;
}
