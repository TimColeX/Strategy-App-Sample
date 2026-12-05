/**
 * Moving from the old address (daystarius.pages.dev) to astarinus.com.
 *
 * Phones keep each website's data separately, so "Move" carries this
 * device's aSTARinUS data across in the link itself: the part after "#",
 * which browsers never send to any server. The new address saves it and
 * removes it from the address bar straight away.
 */
export const NEW_HOME = "https://astarinus.com";
export const OLD_HOST = "daystarius.pages.dev";
const MOVED = "astarinus:moved";
const JUST_MOVED = "astarinus:just-moved";
const OURS = /^(chronos-grace|daystarius|astarinus):|^sb-[a-z0-9]+-auth-token$/;
// Tied to this address (notifications) or not worth carrying.
const SKIP = new Set([
  "daystarius:reminders", "daystarius:reminders-synced", "astarinus:morning", "astarinus:morning-synced",
  "chronos-grace:events", "chronos-grace:published", "chronos-grace:debug", MOVED, JUST_MOVED,
]);

export const onOldAddress = () => location.hostname === OLD_HOST;

const toB64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64 = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/** Everything of ours on this device, packed into a link to the new address. */
export function moveLink(): string {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && OURS.test(k) && !SKIP.has(k)) data[k] = localStorage.getItem(k) ?? "";
  }
  return `${NEW_HOME}/#/import/${toB64(JSON.stringify({ v: 1, data }))}`;
}

/** On the old address: go to the new one, carrying everything. Later visits go straight there. */
export function moveNow() {
  try { localStorage.setItem(MOVED, "1"); } catch { /* ignore */ }
  location.replace(moveLink());
}

/** Old address, nothing to carry (or already moved): send visitors to the new address. */
export function redirectFromOldAddress(): boolean {
  if (!onOldAddress()) return false;
  const guest = /^#\/(sign|card|circle-invite|circle-remove|unsubscribe|bless|gift|admin)\b/.test(location.hash) || location.search.includes("admin");
  if (guest) return false; // links already shared keep working here
  let hasProfile = false, moved = false;
  try { hasProfile = !!localStorage.getItem("chronos-grace:profile"); moved = localStorage.getItem(MOVED) === "1"; } catch { /* ignore */ }
  if (hasProfile && !moved) return false; // they'll see the "Move" card
  location.replace(`${NEW_HOME}/${location.hash}`);
  return true;
}

/**
 * On the new address: save the carried data (asking first if this device
 * already has days here), then clear it from the address bar. Returns true
 * when it handled an import link.
 */
export function importFromLink(): boolean {
  const m = /^#\/import\/([A-Za-z0-9_-]+)$/.exec(location.hash);
  if (!m) return false;
  try {
    const parsed = JSON.parse(fromB64(m[1])) as { v: number; data: Record<string, string> };
    const here = localStorage.getItem("chronos-grace:profile");
    const ok = !here || window.confirm("This phone already has aSTARinUS days at astarinus.com. Replace them with the ones you're moving?");
    if (ok) {
      for (const [k, v] of Object.entries(parsed.data ?? {})) if (OURS.test(k) && !SKIP.has(k)) localStorage.setItem(k, v);
      localStorage.setItem(JUST_MOVED, "1");
    }
  } catch { /* a damaged link: start normally */ }
  location.replace("/");
  return true;
}

/** Shown once after moving. */
export function takeJustMoved(): boolean {
  try { const v = localStorage.getItem(JUST_MOVED) === "1"; if (v) localStorage.removeItem(JUST_MOVED); return v; } catch { return false; }
}
