/**
 * iPhone and iPad often hand a web app's audio back broken after you leave it
 * (another app, the lock screen, a call): the AudioContext is "interrupted",
 * or says "running" but plays silence, and resume() doesn't help. This is worst
 * in the Home Screen app. The reliable cure is a brand-new AudioContext,
 * created inside the next tap. This counts trips away, so each sound player can
 * tell that its context is from before the last one and rebuild it.
 */
let away = 0;
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (document.hidden) away++; });
  window.addEventListener("pagehide", () => { away++; });
}

/** How many times the app has gone into the background. */
export const awayCount = () => away;

export const isIOS = () =>
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/** Should a context made at `madeAt` (an awayCount) be replaced, rather than resumed? */
export function stale(ac: AudioContext | null, madeAt: number): boolean {
  if (!ac || ac.state === "closed") return true;
  if ((ac.state as string) === "interrupted") return true;
  return isIOS() && madeAt !== away;
}

export function closeQuietly(ac: AudioContext | null) {
  try { void ac?.close().catch(() => {}); } catch { /* already closed */ }
}
