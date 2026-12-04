import { useSyncExternalStore } from "react";
import { ensureSession, supabase } from "./supabase";
import { getProgress, subscribeProgress, summary } from "./bibleProgress";

/**
 * Read Together: people who are in each other's Circle (mutual, through invites)
 * see how far through the Bible the other is and which days they read this week.
 * Only between people who have both turned it on. Never which chapters.
 *
 * Kept cheap: this phone sends four small numbers only when they change (after a
 * chapter is finished), and asks for the Circle's numbers at most every 12 hours
 * (or when Read Together is switched).
 */
const ON_KEY = "astarinus:read-together";
const ASKED_KEY = "astarinus:read-together-asked";
const SENT_KEY = "astarinus:read-together-sent";
const CACHE_KEY = "astarinus:read-together-circle";
const CACHE_MS = 12 * 60 * 60 * 1000;

export interface CircleJourney {
  invite_id: string;
  /** Both of you share: the numbers below are filled in. */
  joined: boolean;
  percent: number | null;
  chapters: number | null;
  days_total: number | null;
  /** Their reading days in the last two weeks (YYYY-MM-DD). */
  recent: string[] | null;
}
interface State { on: boolean; asked: boolean; rows: CircleJourney[] }

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* ignore */ } };
const cached = (): { at: number; rows: CircleJourney[] } | null => { try { return JSON.parse(get(CACHE_KEY) ?? "null"); } catch { return null; } };

let state: State = { on: get(ON_KEY) === "on", asked: !!get(ASKED_KEY), rows: cached()?.rows ?? [] };
const listeners = new Set<() => void>();
const update = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
export const useReadTogether = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);

const ymd = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() - n); return d; };

/** What this phone shares: how far, how many chapters, days in the Word, and the last two weeks' reading days. */
function mine() {
  const p = getProgress();
  const s = summary(p.done);
  const since = ymd(daysAgo(13));
  return { p_percent: Math.round(s.percent * 10) / 10, p_chapters: s.chapters, p_days: p.days.length, p_recent: p.days.filter((d) => d >= since).slice(-14) };
}

async function push(force = false) {
  if (!state.on || !supabase) return;
  const body = mine();
  const key = JSON.stringify(body);
  if (!force && key === get(SENT_KEY)) return; // nothing new: no request
  await ensureSession();
  const { error } = await supabase.rpc("reading_share_set", body);
  if (error) throw error;
  set(SENT_KEY, key);
}

// A chapter was finished: send the new numbers a few seconds later (several at once become one).
let timer: ReturnType<typeof setTimeout> | undefined;
subscribeProgress(() => { clearTimeout(timer); timer = setTimeout(() => void push().catch(() => {}), 4000); });

/** The Circle's journeys. Uses the copy on this phone unless it's over 12 hours old (or `force`). */
export async function loadCircleJourneys(force = false) {
  if (!supabase) return;
  const c = cached();
  if (!force && c && Date.now() - c.at < CACHE_MS) { if (c.rows !== state.rows) update({ rows: c.rows }); return; }
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return; // never linked with anyone from this phone
  void push().catch(() => {}); // catch up on anything that didn't reach the server
  const { data, error } = await supabase.rpc("reading_circle");
  if (error) return;
  const rows = (data ?? []) as CircleJourney[];
  set(CACHE_KEY, JSON.stringify({ at: Date.now(), rows }));
  update({ rows });
}

/** Turn Read Together on or off (both directions: off also hides theirs). */
export async function setReadTogether(on: boolean) {
  if (!supabase) throw new Error("Needs the ASTARiNUS cloud");
  await ensureSession();
  set(ASKED_KEY, "1");
  if (on) {
    set(ON_KEY, "on"); update({ on: true, asked: true });
    await push(true);
  } else {
    const { error } = await supabase.rpc("reading_share_off");
    if (error) throw error;
    set(ON_KEY, null); set(SENT_KEY, null); update({ on: false, asked: true });
  }
  await loadCircleJourneys(true);
}

/** "Not now": don't ask again (it stays available in Settings). */
export function dismissReadTogether() { set(ASKED_KEY, "1"); update({ asked: true }); }

/** Start over: take this phone's journey out of everyone's Circle. */
export async function stopSharingReading() {
  if (!supabase || !state.on) return;
  await supabase.rpc("reading_share_off");
}

// --- Showing it ---------------------------------------------------------------

/** This week, Monday to Sunday: which days they read. */
export function weekLights(recent: string[] | null, now = new Date()): boolean[] {
  const set = new Set(recent ?? []);
  const monday = daysAgo((now.getDay() + 6) % 7, now);
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return set.has(ymd(d)); });
}
export const readThisWeek = (recent: string[] | null, now = new Date()) => weekLights(recent, now).some(Boolean);

/** "Today", "Yesterday", "Tuesday", "9 days ago"; null if not in the last two weeks. */
export function lastReadLabel(recent: string[] | null, now = new Date()): string | null {
  const last = [...(recent ?? [])].sort().pop();
  if (!last) return null;
  const n = Math.round((new Date(`${ymd(now)}T12:00:00`).getTime() - new Date(`${last}T12:00:00`).getTime()) / 86400000);
  if (n <= 0) return "Today";
  if (n === 1) return "Yesterday";
  if (n < 7) return new Date(`${last}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" });
  return `${n} days ago`;
}

/** "62%", or "0.4%" early on. */
export const journeyPercent = (p: number | null) => (p == null ? "" : p > 0 && p < 1 ? `${p.toFixed(1)}%` : `${Math.floor(p)}%`);
