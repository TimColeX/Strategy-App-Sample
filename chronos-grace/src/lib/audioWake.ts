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

/**
 * A new AudioContext isn't always enough: back from the background, iPhone can leave the
 * page's whole audio session switched off, so every Web Audio sound (the soundtrack, the
 * blessing) plays as silence. Playing a real media element inside the tap switches the
 * session back on, and setting the session type again re-arms "playback" (sound with the
 * silent switch on). Done once per trip away, never over a song or a chapter that's playing.
 */
const media = new Set<HTMLMediaElement>();
/** Songs and the Bible reader register their players, so the wake never interrupts them. */
export const trackMedia = (el: HTMLMediaElement) => { media.add(el); };
let kick: HTMLAudioElement | null = null;
let wokenAt = -1;

let silent: string | null = null;
/** 0.2 s of silence as a WAV file (8 kHz, 8-bit mono), as a blob URL. */
export const silenceUrl = () => (silent ??= silence());
function silence(): string {
  const n = 1600, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + n, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

/** Call inside a tap, before building a new AudioContext. Safe to call on every tap. */
export function wakeAudioSession() {
  if (!isIOS() || wokenAt === away) return;
  if ([...media].some((m) => !m.paused)) { wokenAt = away; return; } // something is already playing: the session is on
  wokenAt = away;
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  try { if (nav.audioSession) { nav.audioSession.type = "auto"; nav.audioSession.type = "playback"; } } catch { /* older iOS */ }
  try {
    if (!kick) { kick = new Audio(silenceUrl()); kick.setAttribute("playsinline", ""); }
    kick.currentTime = 0;
    void kick.play().catch(() => { wokenAt = -1; }); // refused: try again on the next tap
  } catch { wokenAt = -1; }
}
