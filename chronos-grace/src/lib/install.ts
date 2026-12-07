/**
 * Add to Home Screen: what this phone and browser can do, and the bookkeeping
 * around inviting people. Nothing here is specific to aSTARinUS (the storage
 * prefix and the analytics hook are set by the app), so other RADARLADE apps
 * can reuse it as is.
 *
 * - Android and desktop browsers that support it fire `beforeinstallprompt`;
 *   we keep that event so our own button can open the browser's install box.
 * - iPhone has no install box: people follow Share → Add to Home Screen.
 * - Browsers built into other apps (social and messaging apps) can't install
 *   at all: people first open the page in the phone's own browser.
 */

type InstallChoice = { outcome: "accepted" | "dismissed" };
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<InstallChoice> };

export type Platform = "ios" | "android" | "desktop";
export type InstallRoute =
  | "installed"   // already opened from the Home Screen
  | "native"      // the browser's own install box is ready
  | "inapp"       // inside another app's browser: open in the phone's browser first
  | "ios"         // iPhone / iPad steps
  | "manual"      // Android or computer browser without the box: menu steps
  | "dock"        // the Mac's built-in browser: File → Add to Dock
  | "none";       // a computer browser that can't install apps at all

let deferred: InstallEvent | null = null;
let prefix = "app:install";
let report: (name: string, props?: Record<string, string | number | boolean>) => void = () => {};
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

const read = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(`${prefix}:${k}`); return v == null ? fallback : (JSON.parse(v) as T); } catch { return fallback; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(`${prefix}:${k}`, JSON.stringify(v)); } catch { /* private mode */ } };

/**
 * Call once, as early as possible (the browser may fire its event before the
 * app has drawn anything). `track` receives install_* events for analytics.
 */
export function initInstall(opts: { storagePrefix: string; track?: typeof report }) {
  prefix = opts.storagePrefix;
  if (opts.track) report = opts.track;
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep the browser's own mini-bar away; our button opens the box
    deferred = e as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    write("installed", true);
    report("install_done", { platform: platform() });
    notify();
  });
  // Remember the days this browser was used, for "on the third visit".
  if (!isStandalone()) {
    const today = new Date().toDateString();
    const days = read<string[]>("visits", []);
    if (!days.includes(today)) write("visits", [...days, today].slice(-10));
  }
}

const ua = () => (typeof navigator === "undefined" ? "" : navigator.userAgent);

export function platform(): Platform {
  const u = ua();
  if (/iPad|iPhone|iPod/.test(u) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(u)) return "android";
  return "desktop";
}

export type Device = "phone" | "tablet" | "computer";
const isIPad = () => /iPad/.test(ua()) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Phone, tablet or computer, for the wording ("on your iPad", "one click away"). */
export function device(): Device {
  const p = platform();
  if (p === "desktop") return "computer";
  if (p === "ios") return isIPad() ? "tablet" : "phone";
  return /Mobile/i.test(ua()) ? "phone" : "tablet";
}

/** "iPhone" or "iPad" on Apple devices; "phone" or "tablet" elsewhere; "computer". */
export function deviceName(): string {
  const d = device();
  if (platform() === "ios") return d === "tablet" ? "iPad" : "iPhone";
  return d;
}

/** Where the new icon lives, for "On iPhone, the new icon starts fresh": "iPhone", "iPad" or "this computer". */
export function freshWhere(): string { return device() === "computer" ? "this computer" : deviceName(); }

/** Browsers built into social and messaging apps (and Android web views), which can't install. */
export function inAppBrowser(): boolean {
  return /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Line\/|TikTok|musical_ly|Bytedance|Snapchat|Twitter|LinkedInApp|Pinterest|KAKAOTALK|MicroMessenger|GSA\/|; wv\)/i.test(ua());
}

/** Opened from the Home Screen icon (any platform). */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Installed: running from the icon, or the browser told us it was installed. */
export function isInstalled(): boolean { return isStandalone() || read("installed", false); }

export function installRoute(): InstallRoute {
  if (isInstalled()) return "installed";
  if (deferred) return "native";
  if (inAppBrowser()) return "inapp";
  const p = platform();
  if (p === "ios") return "ios";
  if (p === "desktop") {
    const u = ua();
    const chromium = /Chrome|Chromium|CriOS|Edg\/|OPR\//.test(u);
    if (/Macintosh/.test(u) && /Safari/.test(u) && !chromium && !/Firefox/.test(u)) return "dock";
    if (/Firefox/.test(u)) return "none";
  }
  return "manual";
}

/** Opens the browser's own install box. Resolves with what the person chose. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const e = deferred;
  if (!e) return "unavailable";
  deferred = null; // each event can be used once
  notify();
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    report("install_prompt_result", { outcome });
    if (outcome === "accepted") write("installed", true);
    notify();
    return outcome;
  } catch { return "unavailable"; }
}

/** Re-renders when the install state changes (the box becomes ready, or the app was installed). */
export function onInstallChange(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }

// --- Inviting, gently -----------------------------------------------------------

/** How many different days this browser has been used (up to 10). */
export function visitDays(): number { return read<string[]>("visits", []).length; }

/** A good moment just happened (a finished chapter, a shooting star): invite at the next calm moment. */
export function noteInstallMoment() { write("moment", Date.now()); }

const SNOOZE_DAYS = 14, MAX_NOT_NOW = 2;

/** Whether the Home invitation may show now: on a phone, not installed, the third visit or a good moment, and not dismissed too often. */
export function inviteDue(now = Date.now()): boolean {
  if (isInstalled() || platform() === "desktop") return false;
  const notNow = read<number>("not-now", 0);
  if (notNow >= MAX_NOT_NOW) return false;
  if (now < read<number>("snooze-until", 0)) return false;
  const moment = read<number>("moment", 0);
  return visitDays() >= 3 || now - moment < 6 * 3_600_000;
}

/** "Not now": wait two weeks; after the second time, the invitation lives on Profile only. */
export function inviteNotNow(now = Date.now()) {
  write("not-now", read<number>("not-now", 0) + 1);
  write("snooze-until", now + SNOOZE_DAYS * 86_400_000);
  write("moment", 0);
}

/** The invitation was acted on: don't show it again on its own. */
export function inviteDone() { write("not-now", MAX_NOT_NOW); }

/** The first time the app opens from the Home Screen icon on this device (for a one-time thank-you). */
export function firstStandaloneOpen(): boolean {
  if (!isStandalone() || read("welcomed", false)) return false;
  write("welcomed", true);
  write("installed", true);
  return true;
}
