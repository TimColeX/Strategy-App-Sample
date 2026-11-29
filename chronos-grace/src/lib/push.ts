import { ensureSession, supabase } from "./supabase";
import { localToday } from "./dates";
import { reminderItems } from "./circleEvents";
import type { CircleMember } from "./storage";

/**
 * Day-before reminders by web push. Free to send. On iPhone, web push works
 * only once DayStarius is added to the Home Screen (iOS 16.4 or later).
 */
const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
const FLAG = "daystarius:reminders";
const SYNCED = "daystarius:reminders-synced";

export type PushStatus = "on" | "off" | "denied" | "install-first" | "unavailable";

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function registration() {
  if (!("serviceWorker" in navigator)) return undefined;
  return navigator.serviceWorker.getRegistration().catch(() => undefined);
}

export async function pushStatus(): Promise<PushStatus> {
  if (!supabase || !VAPID) return "unavailable";
  if (isIOS() && !standalone()) return "install-first";
  if (!("PushManager" in window) || !("Notification" in window)) return "unavailable";
  if (!(await registration())) return "unavailable"; // e.g. the preview, which has no service worker
  if (Notification.permission === "denied") return "denied";
  return localStorage.getItem(FLAG) === "1" && Notification.permission === "granted" ? "on" : "off";
}

function keyBytes(base64url: string) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
const b64 = (buf: ArrayBuffer | null) => (buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "");

export async function enableReminders(members: CircleMember[], inclusive: boolean): Promise<PushStatus> {
  const reg = await registration();
  if (!supabase || !VAPID || !reg) return "unavailable";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  await ensureSession();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) }));
  const { error } = await supabase.rpc("push_subscribe", {
    p_endpoint: sub.endpoint, p_p256dh: b64(sub.getKey("p256dh")), p_auth: b64(sub.getKey("auth")),
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  });
  if (error) throw error;
  localStorage.setItem(FLAG, "1");
  await syncReminders(members, inclusive, true);
  return "on";
}

export async function disableReminders() {
  localStorage.removeItem(FLAG);
  localStorage.removeItem(SYNCED);
  const sub = await (await registration())?.pushManager.getSubscription();
  if (sub && supabase) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe().catch(() => {});
  }
  if (supabase) await supabase.rpc("circle_reminders_replace", { p_items: [] }).then(() => {}, () => {});
}

/**
 * Sends the next 60 days of known birthdays and milestone days (a date and a
 * line of text each, never a birth date). Runs when the Circle changes and
 * once a day; skipped when nothing changed.
 */
export async function syncReminders(members: CircleMember[], inclusive: boolean, force = false) {
  if (!supabase || localStorage.getItem(FLAG) !== "1") return;
  const items = reminderItems(members, localToday(), inclusive);
  const stamp = `${new Date().toDateString()}|${JSON.stringify(items)}`;
  if (!force && localStorage.getItem(SYNCED) === stamp) return;
  await ensureSession();
  const { error } = await supabase.rpc("circle_reminders_replace", { p_items: items });
  if (!error) localStorage.setItem(SYNCED, stamp);
}
