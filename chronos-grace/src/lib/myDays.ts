import { useSyncExternalStore } from "react";
import { addDays, diffDays, parseISODate, toISO, type YMD } from "./dates";

/**
 * Days that matter: a few future days the person will remember for the rest of
 * their life (a wedding, a birth, an ordination). Each is a rose-gold star in
 * their sky. Up to three are upcoming at a time; once a day has passed it stays
 * for ever as a memory star, with a yearly anniversary reminder, and no longer
 * counts toward the three. Private: kept on this device and, with an email, in
 * the account backup.
 */
export interface MyDay {
  id: string;
  name: string;
  /** ISO date, yyyy-mm-dd. */
  date: string;
  /** Why it matters (optional, short). */
  why?: string;
}

export const MAX_UPCOMING = 3;
export const DAYS_KEY = "astarinus:days";
export const DAYS_AT_KEY = "astarinus:days-at";
/** How far ahead a day can be chosen, in years. */
export const YEARS_AHEAD = 10;

const listeners = new Set<() => void>();
let cache: MyDay[] | null = null;

function read(): MyDay[] {
  try {
    const v = JSON.parse(localStorage.getItem(DAYS_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((d) => d && typeof d.name === "string" && parseISODate(String(d.date))) : [];
  } catch { return []; }
}

export function getDays(): MyDay[] {
  cache ??= read();
  return cache;
}

/** Replace the list. `local` = a change made on this device (sent to the backup), not one brought from it. */
export function saveDays(days: MyDay[], local = true) {
  cache = [...days].sort((a, b) => a.date.localeCompare(b.date));
  try {
    localStorage.setItem(DAYS_KEY, JSON.stringify(cache));
    if (local) localStorage.setItem(DAYS_AT_KEY, String(Date.now()));
  } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

export function useMyDays(): MyDay[] {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getDays, getDays);
}

export const newId = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** Days still to come, today included (soonest first). */
/** Days ahead (today included), soonest first, whatever order they were saved or synced in. */
export const upcoming = (days: MyDay[], today: YMD) => days.filter((d) => d.date >= toISO(today)).sort((a, b) => a.date.localeCompare(b.date));
/** Days that have passed (most recent first). */
export const memories = (days: MyDay[], today: YMD) => days.filter((d) => d.date < toISO(today)).sort((a, b) => b.date.localeCompare(a.date));

export const daysUntil = (d: MyDay, today: YMD) => diffDays(today, parseISODate(d.date)!);

/** "today", "tomorrow", "in 12 days", "in 3 months", "in 2 years". */
export function countdown(n: number): string {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n < 70) return `in ${n} days`;
  if (n < 730) return `in ${Math.round(n / 30.44)} months`;
  return `in ${Math.floor(n / 365.25)} years`;
}

/** Short count for lists: "12 days", "1 day", "Today". */
export const countShort = (n: number) => (n === 0 ? "Today" : n === 1 ? "1 day" : `${n.toLocaleString("en-US")} days`);

/** "2 years ago", "5 months ago", "3 weeks ago". */
export function ago(n: number): string {
  if (n < 1) return "today";
  if (n === 1) return "yesterday";
  if (n < 14) return `${n} days ago`;
  if (n < 60) return `${Math.round(n / 7)} weeks ago`;
  if (n < 365) return `${Math.round(n / 30.44)} months ago`;
  const y = Math.floor(n / 365.25);
  return `${y} year${y === 1 ? "" : "s"} ago`;
}

/** The verse for a day that matters, chosen from words in its name (the same rules as the emails). */
export function verseForDay(name: string): { ref: string; text: string } {
  const n = name.toLowerCase();
  if (/wedding|marri|engag|vows/.test(n)) return { ref: "Ecclesiastes 4:9, 12", text: "Two are better than one; because they have a good reward for their labour. … and a threefold cord is not quickly broken." };
  if (/baby|born|birth|due\b|pregnan|christening|dedication/.test(n)) return { ref: "Psalm 127:3", text: "Lo, children are an heritage of the LORD: and the fruit of the womb is his reward." };
  if (/home|house|move|moving|flat|apartment/.test(n)) return { ref: "Proverbs 24:3", text: "Through wisdom is an house builded; and by understanding it is established." };
  if (/graduat|exam|degree|school|university|college/.test(n)) return { ref: "Proverbs 3:5–6", text: "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths." };
  if (/ordin|ministry|pastor|mission|baptis|called/.test(n)) return { ref: "Isaiah 6:8", text: "Also I heard the voice of the Lord, saying, Whom shall I send, and who will go for us? Then said I, Here am I; send me." };
  if (/anniversar|years/.test(n)) return { ref: "Lamentations 3:22–23", text: "His compassions fail not. They are new every morning: great is thy faithfulness." };
  return { ref: "Isaiah 43:19", text: "Behold, I will do a new thing; now it shall spring forth; shall ye not know it?" };
}

/** Today's day that matters, if there is one. */
export const todaysDay = (days: MyDay[], today: YMD) => days.find((d) => d.date === toISO(today));

/**
 * Notification lines for the evening-before reminders (sent at 7pm the day
 * before each date): a week before, the day before, and each anniversary.
 * Starts with ✦ so the server titles them "A day that matters".
 */
export function dayReminderItems(days: MyDay[], today: YMD): { date: string; title: string }[] {
  const out: { date: string; title: string }[] = [];
  const t = toISO(today);
  const ahead = toISO(addDays(today, 400));
  for (const d of days) {
    const ymd = parseISODate(d.date)!;
    if (d.date > t) {
      const weekBefore = toISO(addDays(ymd, -6)); // sent the evening of D-7
      if (weekBefore > t) out.push({ date: weekBefore, title: `✦ ${d.name} is a week away` });
      out.push({ date: d.date, title: `✦ ${d.name} is tomorrow` });
    } else {
      // Anniversaries over the next year or so.
      for (let y = today.y; y <= today.y + 1; y++) {
        const ann = { y, m: ymd.m, d: ymd.m === 2 && ymd.d === 29 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 28 : ymd.d };
        const iso = toISO(ann), years = y - ymd.y;
        if (years >= 1 && iso > t && iso <= ahead) out.push({ date: iso, title: `✦ Tomorrow: ${years} year${years === 1 ? "" : "s"} since ${d.name}` });
      }
    }
  }
  return out.filter((x) => x.date <= ahead).map((x) => ({ ...x, title: x.title.slice(0, 120) }));
}
