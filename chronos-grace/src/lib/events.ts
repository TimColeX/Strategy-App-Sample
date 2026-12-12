import { restUrl, supabaseAnonKey } from "./supabase";

/**
 * Minimal, privacy-friendly event tracking so we can see what resonates.
 * Events carry a name and a few non-personal properties: never names, birth
 * dates or messages. They are kept in a small on-device log and, when Supabase
 * is configured, written to the insert-only `app_events` table.
 */
export type EventName =
  | "tip_modal_opened"
  | "tip_checkout_started"
  | "tip_portal_opened"
  | "tip_completed"
  | "tip_prompt_shown"
  | "tip_prompt_dismissed"
  | "tip_prompt_accepted"
  | "app_open"          // once a day per device
  | "blessing_played"   // { recorded: true when the recorded voices played }
  | "share"             // { kind: "day_card" | "verse_card" | "sent_to_someone" }
  | "install_invite_shown"   // the Home invitation appeared
  | "install_tapped"         // { where: "home" | "profile", route }
  | "install_prompt_result"  // { outcome: "accepted" | "dismissed" } from the browser's install box
  | "install_done"           // the browser confirmed the install (Android, desktop)
  | "install_first_open"     // first open from the Home Screen icon on this device { platform }
  | "song_listened";         // a song played for 30 seconds { song: id, title, where: "app" } (the Songs page sends where: "page")

const LOG_KEY = "chronos-grace:events";
const SESSION = Math.random().toString(36).slice(2, 10);

/**
 * A random id for this device, so the admin dashboard can count people
 * (devices) without knowing who anyone is. Created once, kept on the phone.
 */
const DEVICE = (() => {
  try {
    let id = localStorage.getItem("astarinus:device");
    if (!id || !/^[a-z0-9-]{8,40}$/.test(id)) {
      id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`).toLowerCase();
      localStorage.setItem("astarinus:device", id);
    }
    return id;
  } catch { return null; }
})();

/** Records "app_open" at most once per local day. */
export function trackDailyOpen() {
  const today = new Date().toDateString();
  try { if (localStorage.getItem("astarinus:last-open") === today) return; localStorage.setItem("astarinus:last-open", today); } catch { /* count it anyway */ }
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  // The country (two letters, from Cloudflare by connection) for the admin's "people by country".
  // If it can't be found quickly, the open is counted without one.
  void whereFrom().then((country) => track("app_open", country ? { installed: standalone, country } : { installed: standalone }));
}

async function whereFrom(): Promise<string | null> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2500);
    const res = await fetch("/api/where", { signal: ctl.signal, cache: "no-store" });
    clearTimeout(t);
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) return null;
    const c = (await res.json() as { country?: unknown }).country;
    return typeof c === "string" && /^[A-Z]{2}$/.test(c) ? c : null;
  } catch { return null; }
}

export function track(name: EventName, props: Record<string, string | number | boolean> = {}) {
  const entry = { name, props, at: new Date().toISOString() };
  try {
    const log = JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]") as unknown[];
    log.push(entry);
    localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-100)));
  } catch { /* storage unavailable */ }
  if (restUrl) {
    // keepalive lets the request finish even when the page is leaving (e.g. on the way to Stripe checkout).
    void fetch(`${restUrl}/app_events`, {
      method: "POST",
      keepalive: true,
      headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ name, props, session: SESSION, device: DEVICE }),
    }).catch(() => { /* offline: the on-device log still has it */ });
  }
}
