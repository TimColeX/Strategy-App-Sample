import { useEffect, useSyncExternalStore } from "react";
import { ensureSession, supabase } from "./supabase";

/**
 * Likes on verses (Bible → Scroll), shared across everyone on aSTARinUS.
 * - Your own likes live on this device first, so the heart works offline; changes are
 *   sent when there is a connection (migration 20261229000000_verse_likes.sql).
 * - Totals are fetched once per chapter. Only totals are public, never who liked.
 * - A total shows once a verse has SHOW_FROM likes, so a lonely "1" never appears.
 */
export const SHOW_FROM = 10;

const MINE_KEY = "astarinus:verse-likes";
const PENDING_KEY = "astarinus:verse-likes-pending";
const load = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const store = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

let mine: Record<string, true> = load(MINE_KEY, {});
let pending: Record<string, boolean> = load(PENDING_KEY, {});
/** Totals by chapter ("b:c" → verse → total), as last heard from the server, with your own changes applied. */
let totals: Record<string, Record<number, number>> = {};
const listeners = new Set<() => void>();
const emit = () => { snapshot = { mine, totals }; listeners.forEach((l) => l()); };
let snapshot = { mine, totals };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const likeKey = (b: number, c: number, v: number) => `${b}:${c}:${v}`;

/** Everyone's total for a verse (yours included). */
/** Like a passage: a card of several verses is liked on its first verse. */
export function toggleLike(b: number, c: number, v: number) {
  const k = likeKey(b, c, v), on = !mine[k];
  mine = { ...mine };
  if (on) mine[k] = true; else delete mine[k];
  store(MINE_KEY, mine);
  const ch = `${b}:${c}`;
  totals = { ...totals, [ch]: { ...totals[ch], [v]: Math.max(0, (totals[ch]?.[v] ?? 0) + (on ? 1 : -1)) } };
  pending = { ...pending, [k]: on };
  store(PENDING_KEY, pending);
  emit();
  void flush();
  return on;
}

let flushing = false;
/** Sends likes made on this device (also those made offline). */
export async function flush() {
  if (!supabase || flushing || !Object.keys(pending).length) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  flushing = true;
  try {
    await ensureSession();
    for (const [k, on] of Object.entries(pending)) {
      const [b, c, v] = k.split(":").map(Number);
      const { data, error } = await supabase.rpc("like_verse", { p_b: b, p_c: c, p_v: v, p_on: on });
      if (error) {
        // A like the server refuses (too many today, or not set up yet) is kept on this device only.
        if (/too_many_likes|bad_verse|function|schema cache/i.test(error.message)) { drop(k); continue; }
        break; // offline or a hiccup: try again later
      }
      drop(k);
      if (typeof data === "number") { const ch = `${b}:${c}`; totals = { ...totals, [ch]: { ...totals[ch], [v]: data } }; }
    }
  } catch { /* try again later */ } finally { flushing = false; emit(); }
}
function drop(k: string) { const next = { ...pending }; delete next[k]; pending = next; store(PENDING_KEY, pending); }
if (typeof window !== "undefined") window.addEventListener("online", () => void flush());

/** Fetches a chapter's totals (and which are yours, so another device's likes show here too). */
export async function loadChapterLikes(b: number, c: number) {
  if (!supabase) return;
  try {
    await flush();
    await ensureSession();
    const { data, error } = await supabase.rpc("chapter_likes", { p_b: b, p_c: c });
    if (error || !Array.isArray(data)) return;
    const ch: Record<number, number> = {};
    const nextMine = { ...mine };
    for (const prefix of Object.keys(nextMine)) if (prefix.startsWith(`${b}:${c}:`) && !(prefix in pending)) delete nextMine[prefix];
    for (const row of data as { v: number; n: number; mine: boolean }[]) {
      ch[row.v] = row.n;
      const k = likeKey(b, c, row.v);
      if (row.mine && !(k in pending)) nextMine[k] = true;
    }
    // Your own changes still on their way stay as you left them.
    for (const [k, on] of Object.entries(pending)) {
      const [pb, pc, pv] = k.split(":").map(Number);
      if (pb !== b || pc !== c) continue;
      if (on) nextMine[k] = true; else delete nextMine[k];
      ch[pv] = Math.max(0, (ch[pv] ?? 0) + (on ? 1 : -1));
    }
    mine = nextMine;
    store(MINE_KEY, mine);
    totals = { ...totals, [`${b}:${c}`]: ch };
    emit();
  } catch { /* offline: your own likes still show */ }
}

/** Likes for the chapter on screen; fetched when it opens. */
export function useChapterLikes(b: number, c: number, on: boolean) {
  const snap = useSyncExternalStore(subscribe, () => snapshot);
  useEffect(() => { if (on) void loadChapterLikes(b, c); }, [b, c, on]);
  return {
    total: (v: number) => snap.totals[`${b}:${c}`]?.[v] ?? 0,
    liked: (v: number) => !!snap.mine[likeKey(b, c, v)],
  };
}

/** "1,248" style, for a total that is shown. */
export const formatLikes = (n: number) => n.toLocaleString("en-GB");
