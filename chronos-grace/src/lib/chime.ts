import { ambient } from "./ambient";
import { isIOS, silenceUrl, trackMedia } from "./audioWake";
import { unlockAudio } from "./clipPlayer";

/**
 * A soft bell as a star lands: three quiet sine partials that ring out over
 * about a second and a half. Only while the soundtrack is switched on, so it
 * follows the person's sound setting.
 *
 * iPhone and iPad: played as a small WAV through a plain <audio> element,
 * like the music and the blessing there. After another app (Instagram, a call)
 * has had the sound, iPhone keeps Web Audio silent for the page, while media
 * elements keep working. The element is started on silence inside a tap
 * (`primeChime`), so it may ring later, when the star lands.
 */
const PARTIALS = [[1318.5, 1], [1975.5, 0.35], [2637, 0.15]] as const;
const PEAK = 0.09, ATTACK = 0.02, RING = 1.6, LENGTH = 1.7;

const mediaMode = isIOS();
let bell: HTMLAudioElement | null = null;
let primed = false;
let bellUrl: string | null = null;

/** The bell as a mono 16-bit WAV, the same sound the Web Audio version makes. */
export function chimeWav(sr = 22050): Blob {
  const n = Math.round(LENGTH * sr), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const str = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, n * 2, true);
  const lo = 0.0001;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    // Exponential rise to the peak, then an exponential ring-out, silent after RING.
    const g = t < ATTACK ? lo * Math.pow(PEAK / lo, t / ATTACK)
      : t < RING ? PEAK * Math.pow(lo / PEAK, (t - ATTACK) / (RING - ATTACK)) : 0;
    let x = 0;
    for (const [f, a] of PARTIALS) x += Math.sin(2 * Math.PI * f * t) * a;
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x * g)) * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

/** iPhone: call inside a tap (any tap). Starts the bell's player on silence, once, so it may ring later. */
export function primeChime() {
  if (!mediaMode || primed) return;
  try {
    bell ??= (() => { const a = new Audio(); a.setAttribute("playsinline", ""); a.preload = "auto"; trackMedia(a); return a; })();
    bell.src = silenceUrl();
    void bell.play().then(() => { primed = true; }, () => { /* refused: the next tap tries again */ });
  } catch { /* no audio: the bell stays quiet */ }
}

export function playChime() {
  if (mediaMode) {
    if (!ambient.enabled || document.hidden || !bell || !primed) return;
    try {
      bellUrl ??= URL.createObjectURL(chimeWav());
      bell.pause();
      bell.src = bellUrl;
      bell.currentTime = 0;
      void bell.play().catch(() => { /* not allowed now: stay quiet */ });
    } catch { /* stay quiet */ }
    return;
  }
  if (!ambient.playing) return;
  const own = ambient.context ?? unlockAudio(false);
  const ac = own && own.state === "running" ? own : null;
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const out = ac.createGain();
  out.gain.value = 0.0001;
  out.connect(ac.destination);
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(PEAK, t + ATTACK);
  out.gain.exponentialRampToValueAtTime(0.0001, t + RING);
  for (const [f, g] of PARTIALS) {
    const o = ac.createOscillator(), v = ac.createGain();
    o.type = "sine"; o.frequency.value = f; v.gain.value = g;
    o.connect(v).connect(out);
    o.start(t); o.stop(t + LENGTH);
  }
}
