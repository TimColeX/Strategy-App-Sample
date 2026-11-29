import { fmt, formatAge } from "./dates";
import type { MilestoneDetail } from "./milestones";
import type { Scripture } from "../data/scriptures";
import { ANCHOR_VERSE, APP_NAME } from "./brand";

const SPOKEN_NUMBER = (n: number) => fmt(n);

/** The ~30-second spoken blessing for today. */
export function dailyBlessing(opts: {
  name: string;
  dayNumber: number;
  age: { years: number; days: number };
  verse: Scripture;
  next?: MilestoneDetail;
  milestoneToday?: MilestoneDetail;
}): string {
  const who = opts.name.trim() || "friend";
  const lines: string[] = [];
  if (opts.milestoneToday) {
    lines.push(`Happy ${SPOKEN_NUMBER(opts.dayNumber)}th day, ${who}.`);
    lines.push(`Today marks ${formatAge(opts.age)} of life, resilience, and purpose. ${opts.milestoneToday.title}.`);
  } else {
    lines.push(`Good day, ${who}. This is day ${SPOKEN_NUMBER(opts.dayNumber)} of your story.`);
    lines.push(`It has never been lived before, and it will never come again.`);
  }
  lines.push(`Every one of those days was held, numbered, and known. None of them was wasted, and none of them was lost.`);
  lines.push(`Hear this word for today, from ${opts.verse.ref.replace("–", " to ")}. ${opts.verse.text}`);
  lines.push(`May you walk gently through this day, with a grateful heart and open hands. May you notice the light, and may you become light for someone else.`);
  if (opts.next && !opts.milestoneToday) {
    lines.push(`In ${SPOKEN_NUMBER(opts.next.daysRemaining)} days you will reach day ${SPOKEN_NUMBER(opts.next.dayNumber)}. Until then, make this one count.`);
  }
  // Close on the app's anchor verse (2 Peter 1:19).
  lines.push(`Grace and peace be with you, ${ANCHOR_VERSE.text}. Amen.`);
  return lines.join(" ");
}

export function shareMessage(name: string, m: MilestoneDetail, verse: Scripture, self: boolean): string {
  const who = self ? "I" : name;
  const verb = m.daysRemaining > 0 ? (self ? "will reach" : "reaches") : m.daysRemaining === 0 ? (self ? "reach" : "reaches") : (self ? "reached" : "reached");
  const when = m.daysRemaining > 0 ? ` in ${fmt(m.daysRemaining)} days` : m.daysRemaining === 0 ? " today" : "";
  return `✨ ${who} ${verb} Day ${fmt(m.dayNumber)}${when}: ${m.title}.\n\n"${verse.text}" — ${verse.ref} (KJV)\n\n${APP_NAME}`;
}
