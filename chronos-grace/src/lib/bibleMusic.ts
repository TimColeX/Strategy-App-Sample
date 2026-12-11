import { AUDIO_BASE } from "./clips";
import { ambient } from "./ambient";
import { isIOS, silenceUrl, trackMedia } from "./audioWake";

/**
 * TEST (iPhone only, off for everyone): the soundtrack softly under a chapter read aloud.
 *
 * Other phones and computers already keep the music low under the reading. iPhone pauses
 * it, because there the music is a plain <audio> element whose volume a page can't change.
 * This test plays a second, quieter copy (ambient-under.mp3) on its own element while the
 * chapter plays, to find out how iPhone handles two players at once (lock-screen controls,
 * listening with the screen locked, chapter to chapter).
 *
 * Switched on per phone (per browser) with astarinus.com/#test-bible-music, and off again
 * with #test-bible-music-off. Without that, nothing here does anything.
 */
const KEY = "astarinus:test-bible-music";

function readFlag() { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } }
let on = readFlag();

if (typeof location !== "undefined" && /^#test-bible-music(-off)?$/.test(location.hash)) {
  const off = location.hash.endsWith("-off");
  try { if (off) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "1"); } catch { /* private mode */ }
  on = readFlag();
  history.replaceState(null, "", location.pathname + location.search);
  setTimeout(() => alert(on ? "Bible music test is ON for this phone." : "Bible music test is OFF for this phone."), 1200);
}

const active = () => on && isIOS();

let el: HTMLAudioElement | null = null;
let primed = false;
let reading = false;
let stopTimer = 0;
const URL_UNDER = `${AUDIO_BASE}/ambient-under.mp3`;

function player() {
  if (!el) {
    el = new Audio(); el.setAttribute("playsinline", ""); el.loop = true; el.preload = "auto"; trackMedia(el);
  }
  return el;
}

/** Inside a tap (any tap): start the player on silence, once, so it may play later. */
export function primeBibleMusic() {
  if (!active() || primed) return;
  try {
    const a = player();
    a.src = silenceUrl();
    void a.play().then(() => { primed = true; }, () => { /* the next tap tries again */ });
  } catch { /* stay quiet */ }
}

function sync() {
  if (!el || !primed) return;
  const want = reading && ambient.enabled;
  if (want) {
    if (!el.src.endsWith("ambient-under.mp3")) { el.src = URL_UNDER; el.loop = true; }
    if (el.paused) void el.play().catch(() => { /* not allowed now */ });
  } else if (!el.paused) el.pause();
}

/** The chapter player started or stopped (a short gap between chapters doesn't stop the music). */
export function bibleReading(playing: boolean) {
  if (!active()) return;
  clearTimeout(stopTimer);
  if (playing) { reading = true; sync(); }
  else stopTimer = window.setTimeout(() => { reading = false; sync(); }, 1500);
}

if (active()) ambient.subscribe(() => sync()); // the sound button turns it off too
