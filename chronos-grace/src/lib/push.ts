import { ensureSession, supabase } from "./supabase";
import { localToday } from "./dates";
import { reminderItems } from "./circleEvents";
import type { CircleMember } from "./storage";

/**
 * Notifications by web push (free to send): the evening-before Circle
 * reminders and the morning verse. One subscription per device carries both;
 * each can be turned on or off. On iPhone, web push works only once aSTARinUS
 * is added to the Home Screen (iOS 16.4 or later).
 */
const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
const FLAG = "daystarius:reminders";
const SYNCED = "daystarius:reminders-synced";
const MORNING = "astarinus:morning";          // "07:00" when the morning verse is on
const MORNING_SYNCED = "astarinus:morning-synced";

export type PushStatus = "on" | "off" | "denied" | "install-first" | "unavailable";
/** A morning notification for one day, written on the phone (only it knows the birth date). */
export interface MorningLine { date: string; title: string; body: string }

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };

async function registration() {
  if (!("serviceWorker" in navigator)) return undefined;
  return navigator.serviceWorker.getRegistration().catch(() => undefined);
}

/** Whether this device can get notifications at all, and whether it already allowed them. */
async function deviceStatus(): Promise<Exclude<PushStatus, "on"> | "granted"> {
  if (!supabase || !VAPID) return "unavailable";
  if (isIOS() && !isStandalone()) return "install-first";
  if (!("PushManager" in window) || !("Notification" in window)) return "unavailable";
  if (!(await registration())) return "unavailable"; // e.g. the preview, which has no service worker
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" ? "granted" : "off";
}

/** Evening-before Circle reminders. */
export async function pushStatus(): Promise<PushStatus> {
  const d = await deviceStatus();
  if (d === "granted") return get(FLAG) === "1" ? "on" : "off";
  return d;
}

/** The morning verse: its time ("07:00") when on, or the device's status otherwise. */
export async function morningStatus(): Promise<{ status: PushStatus; time: string | null }> {
  const d = await deviceStatus();
  const time = get(MORNING);
  if (d === "granted") return { status: time ? "on" : "off", time };
  return { status: d, time: null };
}
export const morningTime = () => get(MORNING);

function keyBytes(base64url: string) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
const b64 = (buf: ArrayBuffer | null) => (buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "");

/** Asks the phone for permission (only ever after the person tapped "Turn on") and registers this device. */
async function subscribe(): Promise<PushStatus | PushSubscription> {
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
  return sub;
}

/** Saves this device's choices (reminders on/off, morning time and its coming lines). */
async function saveSettings(endpoint: string, lines: MorningLine[] = []) {
  if (!supabase) return;
  const time = get(MORNING);
  const { error } = await supabase.rpc("push_settings", {
    p_endpoint: endpoint, p_reminders: get(FLAG) === "1", p_morning_at: time, p_lines: time ? lines : [],
  });
  if (error) throw error;
}

async function currentEndpoint() {
  return (await (await registration())?.pushManager.getSubscription())?.endpoint ?? null;
}

/** Nothing left on: remove the device entirely. */
async function dropIfUnused() {
  if (get(FLAG) === "1" || get(MORNING)) return false;
  const sub = await (await registration())?.pushManager.getSubscription();
  if (sub && supabase) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe().catch(() => {});
  }
  return true;
}

export async function enableReminders(members: CircleMember[], inclusive: boolean, extra: ReminderItem[] = []): Promise<PushStatus> {
  const sub = await subscribe();
  if (typeof sub === "string") return sub;
  set(FLAG, "1");
  await saveSettings(sub.endpoint);
  await syncReminders(members, inclusive, true, extra);
  return "on";
}

export async function disableReminders() {
  set(FLAG, null);
  set(SYNCED, null);
  if (supabase) await supabase.rpc("circle_reminders_replace", { p_items: [] }).then(() => {}, () => {});
  if (!(await dropIfUnused())) {
    const ep = await currentEndpoint();
    if (ep) await saveSettings(ep, []).catch(() => {});
    set(MORNING_SYNCED, null); // re-send the morning lines on the next sync
  }
}

/** Turns on the morning verse at `time` ("07:00"), with the coming days' lines. */
export async function enableMorning(time: string, lines: MorningLine[]): Promise<PushStatus> {
  const sub = await subscribe();
  if (typeof sub === "string") return sub;
  set(MORNING, time);
  await saveSettings(sub.endpoint, lines);
  set(MORNING_SYNCED, `${new Date().toDateString()}|${time}`);
  return "on";
}

export async function disableMorning() {
  set(MORNING, null);
  set(MORNING_SYNCED, null);
  if (!(await dropIfUnused())) {
    const ep = await currentEndpoint();
    if (ep) await saveSettings(ep, []).catch(() => {});
  }
}

/** Once a day, sends the next two weeks of morning lines (so a few days away from the app still get the verse). */
export async function syncMorning(lines: MorningLine[]) {
  const time = get(MORNING);
  if (!supabase || !time) return;
  const stamp = `${new Date().toDateString()}|${time}`;
  if (get(MORNING_SYNCED) === stamp) return;
  const ep = await currentEndpoint();
  if (!ep) return;
  await ensureSession();
  await saveSettings(ep, lines);
  set(MORNING_SYNCED, stamp);
}

/**
 * Sends the next 60 days of known birthdays and milestone days (a date and a
 * line of text each, never a birth date). Runs when the Circle changes and
 * once a day; skipped when nothing changed.
 */
export interface ReminderItem { date: string; title: string }

/** `extra`: the person's own reminders (days that matter), sent alongside the Circle's. */
export async function syncReminders(members: CircleMember[], inclusive: boolean, force = false, extra: ReminderItem[] = []) {
  if (!supabase || get(FLAG) !== "1") return;
  const items = [...reminderItems(members, localToday(), inclusive), ...extra];
  const stamp = `${new Date().toDateString()}|${JSON.stringify(items)}`;
  if (!force && get(SYNCED) === stamp) return;
  await ensureSession();
  const { error } = await supabase.rpc("circle_reminders_replace", { p_items: items });
  if (!error) set(SYNCED, stamp);
}
