import { supabase } from "./supabase";
import type { CircleMember } from "./storage";
import { getMarks, MARKS_AT_KEY, replaceMarks, type Mark } from "./bibleStore";
import { getProgress, replaceProgress, type ProgressSnapshot } from "./bibleProgress";
import { DAYS_AT_KEY, getDays, saveDays, type MyDay } from "./myDays";

/**
 * A private backup of the Circle and the Bible (journey, highlights and
 * bookmarks) for people signed in with an email, so these follow them to
 * Safari, a new phone or a second device (the name and birth date already do).
 *
 * - Circle and highlights/bookmarks: the newest change wins (each device notes
 *   when it last changed them). On a device's first sync, its list and the
 *   account's are combined, so nothing typed on either is lost.
 * - The Bible journey: chapters read and heard on every device add up; starting
 *   a new journey on one device starts it everywhere.
 */
export const CIRCLE_AT_KEY = "astarinus:circle-at";
const STATE_KEY = "astarinus:backup";

interface SyncState { linked?: string; circleSeen?: number; marksSeen?: number; daysSeen?: number }
interface Row { circle: CircleMember[]; circle_at: number; marks: Record<string, Mark>; marks_at: number; progress: Partial<ProgressSnapshot>; days: MyDay[]; days_at: number }

const num = (k: string) => { try { return Number(localStorage.getItem(k) ?? 0) || 0; } catch { return 0; } };
const loadState = (): SyncState => { try { return JSON.parse(localStorage.getItem(STATE_KEY) ?? "{}"); } catch { return {}; } };
const saveState = (s: SyncState) => { try { localStorage.setItem(STATE_KEY, JSON.stringify(s)); } catch { /* ignore */ } };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Two Circles combined (first sync on a device): by id, and the same person typed twice counts once. */
export function mergeCircle(a: CircleMember[], b: CircleMember[]): CircleMember[] {
  const out: CircleMember[] = [];
  const seen = new Set<string>();
  for (const m of [...a, ...b]) {
    const person = `${m.name.trim().toLowerCase()}|${m.birthDate ?? m.invite?.id ?? ""}`;
    if (seen.has(m.id) || seen.has(person)) continue;
    seen.add(m.id); seen.add(person);
    out.push(m);
  }
  return out;
}

/** Highlights/bookmarks combined (first sync): the newer mark for each verse. */
function mergeMarks(a: Record<string, Mark>, b: Record<string, Mark>) {
  const out = { ...a };
  for (const [k, m] of Object.entries(b)) if (!out[k] || (m.at ?? 0) > (out[k].at ?? 0)) out[k] = m;
  return out;
}

/** Days that matter combined (first sync): by id. */
export function mergeDays(a: MyDay[], b: MyDay[]): MyDay[] {
  const seen = new Set<string>();
  return [...a, ...b].filter((d) => { const k = `${d.name.trim().toLowerCase()}|${d.date}`; if (seen.has(d.id) || seen.has(k)) return false; seen.add(d.id); seen.add(k); return true; })
    .sort((x, y) => x.date.localeCompare(y.date));
}

const isEmpty = (p?: Partial<ProgressSnapshot>) => !p || (!Object.keys(p.done ?? {}).length && !(p.history ?? []).length);

/** Two devices' journeys: chapters add up; a new journey started on either clears what came before it. */
export function mergeProgress(a: Partial<ProgressSnapshot> | undefined, b: ProgressSnapshot): ProgressSnapshot {
  if (isEmpty(a)) return b;
  if (isEmpty(b)) return { done: a!.done ?? {}, startedAt: a!.startedAt ?? b.startedAt, history: a!.history ?? [], days: a!.days ?? [] };
  const history = [...(a!.history ?? []), ...b.history]
    .filter((h, i, all) => all.findIndex((x) => x.startedAt === h.startedAt) === i)
    .sort((x, y) => y.startedAt - x.startedAt)
    .slice(0, 50);
  const cut = history.reduce((m, h) => Math.max(m, h.endedAt), 0); // the latest new-journey moment
  const done: ProgressSnapshot["done"] = {};
  for (const src of [a!.done ?? {}, b.done]) {
    for (const [k, v] of Object.entries(src)) {
      const cur = done[k] ?? {};
      const r = [cur.r, v.r].filter((t): t is number => !!t && t >= cut);
      const l = [cur.l, v.l].filter((t): t is number => !!t && t >= cut);
      const n: { r?: number; l?: number } = {};
      if (r.length) n.r = Math.min(...r);
      if (l.length) n.l = Math.min(...l);
      if (n.r || n.l) done[k] = n;
    }
  }
  const days = [...new Set([...(a!.days ?? []), ...b.days])].sort().slice(-800);
  const startedAt = cut || Math.min(a!.startedAt ?? b.startedAt, b.startedAt);
  return { done, startedAt, history, days };
}

let running: Promise<void> | null = null;

/**
 * Bring this device and the account backup into step. `setCircle` replaces the
 * Circle on this device without counting as a local change.
 */
export function syncBackup(io: { circle: CircleMember[]; setCircle: (c: CircleMember[]) => void }): Promise<void> {
  running ??= run(io).finally(() => { running = null; });
  return running;
}

async function run(io: { circle: CircleMember[]; setCircle: (c: CircleMember[]) => void }) {
  if (!supabase) return;
  const { data: s } = await supabase.auth.getSession();
  const user = s.session?.user;
  if (!user?.email) return; // only accounts with an email have something to follow them
  const { data, error } = await supabase.from("user_backup").select("circle, circle_at, marks, marks_at, progress, days, days_at").maybeSingle();
  if (error) throw error;
  const row = data as Row | null;
  const st = loadState();
  const firstTime = st.linked !== user.id;
  const patch: Partial<Row> = {};
  const now = Date.now();

  // Circle
  const circleAt = num(CIRCLE_AT_KEY);
  if (firstTime) {
    const merged = row ? mergeCircle(row.circle ?? [], io.circle) : io.circle;
    if (!same(merged, io.circle)) io.setCircle(merged);
    if (!row || !same(merged, row.circle)) { patch.circle = merged; patch.circle_at = now; }
    st.circleSeen = patch.circle_at ?? row?.circle_at ?? 0;
  } else if (row && row.circle_at > (st.circleSeen ?? 0) && circleAt <= (st.circleSeen ?? 0)) {
    if (!same(row.circle, io.circle)) io.setCircle(row.circle ?? []);
    st.circleSeen = row.circle_at;
  } else if (circleAt > (st.circleSeen ?? 0)) {
    patch.circle = io.circle; patch.circle_at = circleAt;
    st.circleSeen = circleAt;
  }

  // Highlights and bookmarks
  const marks = getMarks(), marksAt = num(MARKS_AT_KEY);
  if (firstTime) {
    const merged = row ? mergeMarks(row.marks ?? {}, marks) : marks;
    if (!same(merged, marks)) replaceMarks(merged);
    if (!row || !same(merged, row.marks)) { patch.marks = merged; patch.marks_at = now; }
    st.marksSeen = patch.marks_at ?? row?.marks_at ?? 0;
  } else if (row && row.marks_at > (st.marksSeen ?? 0) && marksAt <= (st.marksSeen ?? 0)) {
    if (!same(row.marks, marks)) replaceMarks(row.marks ?? {});
    st.marksSeen = row.marks_at;
  } else if (marksAt > (st.marksSeen ?? 0)) {
    patch.marks = marks; patch.marks_at = marksAt;
    st.marksSeen = marksAt;
  }

  // Days that matter
  const days = getDays(), daysAt = num(DAYS_AT_KEY);
  if (firstTime) {
    const merged = row ? mergeDays(row.days ?? [], days) : days;
    if (!same(merged, days)) saveDays(merged, false);
    if (!row || !same(merged, row.days ?? [])) { patch.days = merged; patch.days_at = now; }
    st.daysSeen = patch.days_at ?? row?.days_at ?? 0;
  } else if (row && (row.days_at ?? 0) > (st.daysSeen ?? 0) && daysAt <= (st.daysSeen ?? 0)) {
    if (!same(row.days ?? [], days)) saveDays(row.days ?? [], false);
    st.daysSeen = row.days_at;
  } else if (daysAt > (st.daysSeen ?? 0)) {
    patch.days = days; patch.days_at = daysAt;
    st.daysSeen = daysAt;
  }

  // Bible journey
  const local = getProgress();
  const progress = mergeProgress(row?.progress, local);
  if (!same(progress, local)) replaceProgress(progress);
  if (!row || !same(progress, row.progress)) patch.progress = progress;

  if (Object.keys(patch).length) {
    const { error: e2 } = await supabase.from("user_backup").upsert({ user_id: user.id, ...patch }, { onConflict: "user_id" });
    if (e2) throw e2;
  }
  st.linked = user.id;
  saveState(st);
}
