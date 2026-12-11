import { AUDIO_BASE } from "./clips";
import { ambient } from "./ambient";
import { isIOS, silenceUrl, trackMedia } from "./audioWake";

/**
 * iPhone and iPad: the soundtrack softly under a chapter read aloud.
 *
 * Other phones and computers already keep the music low under the reading. iPhone pauses
 * it, because there the music is a plain <audio> element whose volume a page can't change.
 * So a second, quieter copy (ambient-under.mp3, the track at 0.03) plays on its own element
 * while the chapter plays. Tested on a real iPhone (Safari and Chrome) on 11 December 2026:
 * screen locked, chapter to chapter, lock-screen pause and play, and another app (Instagram)
 * playing meanwhile all kept working. It follows the sound button.
 *
 * On for every iPhone. To turn it off on one phone (to rule it out if listening misbehaves):
 * astarinus.com/#test-bible-music-off; #test-bible-music turns it back on. To turn it off
 * for everyone, make `active` return false.
 */
const KEY = "astarinus:test-bible-music";

function readFlag() { try { return localStorage.getItem(KEY) !== "0"; } catch { return true; } }
let on = readFlag();

if (typeof location !== "undefined" && /^#test-bible-music(-off)?$/.test(location.hash)) {
  const off = location.hash.endsWith("-off");
  try { localStorage.setItem(KEY, off ? "0" : "1"); } catch { /* private mode */ }
  on = readFlag();
  history.replaceState(null, "", location.pathname + location.search);
  setTimeout(() => alert(on ? "Music under the Bible reading is ON for this phone." : "Music under the Bible reading is OFF for this phone."), 1200);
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
