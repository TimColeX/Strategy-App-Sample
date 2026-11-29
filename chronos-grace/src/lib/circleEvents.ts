import { addDays, daysLived, diffDays, fmt, isLeap, parseISODate, toISO, toUTCDay, type YMD } from "./dates";
import { allMilestones, detail } from "./milestones";
import type { CircleMember } from "./storage";

/** One upcoming day worth celebrating for someone in the Circle. */
export interface CircleEvent {
  memberId: string;
  name: string;
  kind: "birthday" | "milestone";
  date: string; // YYYY-MM-DD, local
  daysAway: number;
  /** "Ayo's birthday", "Ayo reaches Day 15,000", "Ayo has a milestone day". */
  label: string;
}

/** The next time a birthday (month/day) falls on or after `from`. Feb 29 falls on Feb 28 in other years. */
export function nextBirthday(month: number, day: number, from: YMD): YMD {
  const on = (y: number): YMD => ({ y, m: month, d: month === 2 && day === 29 && !isLeap(y) ? 28 : day });
  const next = on(from.y);
  return toUTCDay(next) < toUTCDay(from) ? on(from.y + 1) : next;
}

/**
 * Birthdays and milestone days for everyone in the Circle within `horizon`
 * days of today (today included), soonest first. Friends who shared through an
 * invite only expose month and day, plus "milestone today" from the server.
 */
export function upcomingCircleEvents(members: CircleMember[], today: YMD, inclusive: boolean, horizon = 60): CircleEvent[] {
  const out: CircleEvent[] = [];
  const push = (m: CircleMember, kind: CircleEvent["kind"], date: YMD, label: string) => {
    const daysAway = diffDays(today, date);
    if (daysAway >= 0 && daysAway <= horizon) out.push({ memberId: m.id, name: m.name, kind, date: toISO(date), daysAway, label });
  };
  for (const m of members) {
    if (m.birthDate) {
      const birth = parseISODate(m.birthDate);
      if (!birth) continue;
      push(m, "birthday", nextBirthday(birth.m, birth.d, today), `${m.name}'s birthday`);
      const dn = daysLived(birth, today, inclusive);
      for (const ms of allMilestones(dn + horizon + 1)) {
        if (ms.dayNumber < dn) continue;
        push(m, "milestone", detail(ms, birth, today, inclusive).date, `${m.name} reaches Day ${fmt(ms.dayNumber)}`);
      }
    } else if (m.invite?.state === "shared" && m.invite.month && m.invite.day) {
      push(m, "birthday", nextBirthday(m.invite.month, m.invite.day, today), `${m.name}'s birthday`);
      if (m.invite.milestoneToday) push(m, "milestone", today, `${m.name} has a milestone day`);
    }
  }
  return out.sort((a, b) => a.daysAway - b.daysAway || a.name.localeCompare(b.name));
}

/** The reminder text sent the evening before. */
export const reminderTitle = (e: CircleEvent) =>
  e.kind === "birthday" ? `${e.label} is tomorrow` : `${e.label} tomorrow`;

/** What the server needs to send day-before reminders for people whose full date only this device knows. */
export function reminderItems(members: CircleMember[], today: YMD, inclusive: boolean) {
  // Invite friends are handled by the server itself (it holds their date), so only known dates are sent.
  const known = members.filter((m) => m.birthDate);
  return upcomingCircleEvents(known, addDays(today, 1), inclusive, 60).map((e) => ({ date: e.date, title: reminderTitle(e) }));
}
