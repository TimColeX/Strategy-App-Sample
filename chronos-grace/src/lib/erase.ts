import { supabase } from "./supabase";
import { disableMorning, disableReminders } from "./push";
import { stopSharingReading } from "./readTogether";

/** Device settings that are about the phone, not the person: kept when starting over. */
const KEEP = new Set(["chronos-grace:voice", "chronos-grace:ambient", "chronos-grace:bible-settings", "chronos-grace:debug", "astarinus:device", "daystarius-admin"]);
const OURS = /^(chronos-grace|astarinus|daystarius)[:-]/;

/**
 * "Start over": everything this app keeps on the phone is erased (days, Circle,
 * days that matter, Bible journey, highlights, prompts…), notifications are
 * turned off, and the page reloads fresh. Without an email, the private backup
 * on the server is deleted too; with one, it stays with the account (signing
 * in again brings it back) and this phone is simply signed out.
 */
export async function eraseThisDevice() {
  await Promise.race([
    (async () => {
      await disableReminders().catch(() => {});
      await disableMorning().catch(() => {});
      await stopSharingReading().catch(() => {}); // Read Together: out of everyone's Circle
      if (supabase) {
        const { data } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
        if (data.user?.is_anonymous) await supabase.from("user_backup").delete().eq("user_id", data.user.id).then(() => {}, () => {});
        await supabase.auth.signOut().catch(() => {});
      }
    })(),
    new Promise((r) => setTimeout(r, 4000)), // offline: don't wait for ever
  ]);
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && OURS.test(k) && !KEEP.has(k)) keys.push(k); }
    keys.forEach((k) => localStorage.removeItem(k));
    // Supabase's own session key, in case sign-out couldn't reach the server.
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && /^sb-.*-auth-token$/.test(k)) localStorage.removeItem(k); }
  } catch { /* storage unavailable */ }
  try { sessionStorage.clear(); } catch { /* ignore */ }
  location.replace(location.pathname); // a fresh start, without any #link
}

/**
 * "Delete my account": the server deletes the account and everything it holds
 * (profile, backup, Circle invites and shares, reminders, cards, gifts), then
 * the phone is erased as in Start over. Throws if the server can't be reached,
 * so nothing on the phone is erased until the account is really gone.
 */
export async function deleteAccount() {
  if (!supabase) throw new Error("offline");
  const { data: s } = await supabase.auth.getSession();
  if (s.session) {
    await stopSharingReading().catch(() => {});
    const { data, error } = await supabase.rpc("account_delete");
    if (error || data !== true) throw error ?? new Error("not deleted");
  }
  await eraseThisDevice();
}
