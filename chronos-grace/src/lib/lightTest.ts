/**
 * Light Home test: a white-background version of the Home stars, switched on
 * for one phone only with ?light=on (and off again with ?light=off).
 * Only Home itself is light; the other tabs and sheets keep the dark look.
 */
const FLAG = "astarinus:light";

export function lightOn(): boolean {
  try { return localStorage.getItem(FLAG) === "on"; } catch { return false; }
}

export function readLightSwitch() {
  const params = new URLSearchParams(location.search);
  const v = params.get("light");
  if (v !== "on" && v !== "off") return;
  try { if (v === "on") localStorage.setItem(FLAG, "on"); else localStorage.removeItem(FLAG); } catch { /* ignore */ }
  params.delete("light");
  const q = params.toString();
  history.replaceState(null, "", location.pathname + (q ? `?${q}` : "") + location.hash);
}
