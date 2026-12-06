import { useEffect, useState } from "react";
import { ensureSession, supabase } from "./supabase";
export { GIFT_LINES } from "./giftLines";

/**
 * Blessed Giver. A gift to aSTARinUS (through Stripe, or recorded by the admin)
 * puts a violet heart beside the giver's name: it pulses for a week, then stays,
 * still, for good. The next blessing opens with a spoken thank-you, once per gift.
 * Only the giver sees any of this, and no amount is ever shown.
 */
export interface GiftState { firstAt: string; lastAt: string; count: number }

const KEY = "astarinus:gift";
const THANKED_KEY = "astarinus:gift-thanked";
const WEEK = 7 * 86_400_000;
const EVENT = "astarinus:gift";

/** The card's verse: different from the spoken one. */
export const GIFT_CARD_VERSE = {
  ref: "2 Corinthians 9:7",
  text: "Every man according as he purposeth in his heart, so let him give; not grudgingly, or of necessity: for God loveth a cheerful giver.",
};

function read(): GiftState | null {
  try { const v = localStorage.getItem(KEY); return v ? JSON.parse(v) as GiftState : null; } catch { return null; }
}
function write(g: GiftState | null) {
  try { if (g) localStorage.setItem(KEY, JSON.stringify(g)); else localStorage.removeItem(KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVENT));
}

export const giftState = read;

/** "new": the first 7 days after the latest gift (heart pulses). "lasting": after that, for good. */
export function giftPhase(g: GiftState | null, now = Date.now()): "none" | "new" | "lasting" {
  if (!g) return "none";
  return now - Date.parse(g.lastAt) < WEEK ? "new" : "lasting";
}

/** Asks the server for this account's gifts and keeps the answer on the phone (works offline after). */
export async function refreshGift(): Promise<GiftState | null> {
  if (!supabase) return read();
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return read();
  const { data, error } = await supabase.rpc("gift_mine");
  if (error) return read();
  const row = (data as { first_at: string; last_at: string; count: number }[] | null)?.[0];
  const g = row ? { firstAt: row.first_at, lastAt: row.last_at, count: row.count } : null;
  // Signed in to a different account (or a fresh guest): only keep what this account has.
  const before = read();
  if (JSON.stringify(before) !== JSON.stringify(g)) write(g);
  return g;
}

/** Right after returning from Stripe: the webhook may take a few seconds, so ask a few times. */
export async function waitForGift(tries = 6): Promise<GiftState | null> {
  const before = read()?.lastAt;
  for (let i = 0; i < tries; i++) {
    const g = await refreshGift();
    if (g && g.lastAt !== before) return g;
    await new Promise((r) => setTimeout(r, 2500));
  }
  return read();
}

export function useGift(): GiftState | null {
  const [g, setG] = useState<GiftState | null>(read);
  useEffect(() => {
    const on = () => setG(read());
    window.addEventListener(EVENT, on);
    void refreshGift().catch(() => {});
    const vis = () => { if (document.visibilityState === "visible") void refreshGift().catch(() => {}); };
    document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener(EVENT, on); document.removeEventListener("visibilitychange", vis); };
  }, []);
  return g;
}

/** Someone who gave in the last 30 days is never asked to give again. */
/** When this account last gave (ms), if ever. */
export function lastGiftAt(): number | undefined {
  const g = read();
  return g ? Date.parse(g.lastAt) : undefined;
}

export function gaveRecently(days = 30, now = Date.now()): boolean {
  const g = read();
  return !!g && now - Date.parse(g.lastAt) < days * 86_400_000;
}

/** The spoken thank-you is due: a gift this phone hasn't thanked yet. */
export function thanksDue(g = read()): boolean {
  if (!g) return false;
  try { return localStorage.getItem(THANKED_KEY) !== g.lastAt; } catch { return false; }
}
export function markThanked(g = read()) {
  if (g) try { localStorage.setItem(THANKED_KEY, g.lastAt); } catch { /* ignore */ }
}

/** The email given for the Stripe receipt of a gift in the last day, if any (to offer it back). */
export async function giftReceiptEmail(): Promise<string | null> {
  if (!supabase) return null;
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return null;
  const { data, error } = await supabase.rpc("gift_receipt_email");
  return !error && typeof data === "string" && data ? data : null;
}

/** The Payment Link with this account attached, so Stripe can tell us who gave. */
export async function linkWithGiver(url: string): Promise<string> {
  try {
    if (!supabase) return url;
    await ensureSession();
    const { data } = await supabase.auth.getSession();
    const id = data.session?.user.id;
    if (!id) return url;
    const u = new URL(url);
    u.searchParams.set("client_reference_id", id);
    return u.toString();
  } catch { return url; }
}
