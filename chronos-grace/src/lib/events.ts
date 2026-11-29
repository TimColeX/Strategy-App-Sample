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
  | "tip_completed"
  | "tip_prompt_shown"
  | "tip_prompt_dismissed"
  | "tip_prompt_accepted";

const LOG_KEY = "chronos-grace:events";
const SESSION = Math.random().toString(36).slice(2, 10);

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
      body: JSON.stringify({ name, props, session: SESSION }),
    }).catch(() => { /* offline: the on-device log still has it */ });
  }
}
