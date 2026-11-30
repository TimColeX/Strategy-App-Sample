/**
 * Ambient sound: a very quiet, seamless background loop.
 *
 * - The track is ambient.mp3 in the R2 audio bucket (so it can be replaced
 *   without an app update), or public/audio/ambient.mp3 as a fallback. While
 *   neither exists, the feature stays hidden.
 * - Plays only after the first tap (browsers block sound before that), fading
 *   in slowly.
 * - Loops with no gap (decoded into memory and looped sample-accurately).
 * - On iPhone it plays even with the ring/silent switch on silent (a
 *   "playback" audio session, like a music app). Older iPhones get there by
 *   playing a tiny silent <audio> loop, which switches the page to playback.
 * - The audio is unlocked on the first tap's *end* (iPhone only counts the
 *   touch ending as permission), whether or not the file has finished
 *   downloading; it starts as soon as both have happened.
 * - Ducks to near-silence while a blessing is speaking, and pauses when the
 *   app is in the background.
 * - On by default; the choice is remembered per device.
 */
import { AUDIO_BASE } from "./clips";

export const AMBIENT = {
  /** Tried in order; the first real audio file wins. */
  sources: [`${AUDIO_BASE}/ambient.mp3`, "./audio/ambient.mp3"],
  /** Overall loudness (0–1). Kept very low: it should be felt more than heard. */
  volume: 0.14,
  /** Loudness while a blessing is speaking, as a share of `volume`. */
  duckTo: 0.15,
  fadeInSeconds: 4,
  fadeOutSeconds: 1.5,
};

const PREF_KEY = "chronos-grace:ambient";

/** A tenth of a second of silence (8 kHz mono WAV), for the older-iPhone keep-alive. */
const SILENCE = (() => {
  const n = 800, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer);
  const str = (o: number, t: string) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
  return "data:audio/wav;base64," + btoa(String.fromCharCode(...b));
})();

/** Seconds where sound actually starts and ends (ignores near-silent padding, at most 0.2 s each end). */
export function audibleRange(buffer: AudioBuffer, threshold = 1e-4): { start: number; end: number } {
  const max = Math.min(buffer.length, Math.round(buffer.sampleRate * 0.2));
  const loud = (i: number) => { for (let c = 0; c < buffer.numberOfChannels; c++) if (Math.abs(buffer.getChannelData(c)[i]) > threshold) return true; return false; };
  let a = 0; while (a < max && !loud(a)) a++;
  let b = buffer.length - 1; while (buffer.length - 1 - b < max && b > a && !loud(b)) b--;
  return { start: a / buffer.sampleRate, end: (b + 1) / buffer.sampleRate };
}

type Listener = () => void;

class AmbientSound {
  available = false;
  enabled = true;
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private bytes: ArrayBuffer | null = null;
  private ducked = false;
  private unlocked = false;
  private listeners = new Set<Listener>();

  constructor() {
    try { this.enabled = localStorage.getItem(PREF_KEY) !== "off"; } catch { /* default on */ }
  }

  subscribe(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit() { this.listeners.forEach((fn) => fn()); }

  /** Check whether a sound file has been added; fetch it so it's ready for the first tap. */
  async probe() {
    for (const src of AMBIENT.sources) {
      try {
        const res = await fetch(src, { cache: "no-cache" });
        const type = res.headers.get("content-type") ?? "";
        // A missing file can come back as the app's own HTML page; only accept audio.
        if (!res.ok || type.includes("text/html")) continue;
        const bytes = await res.arrayBuffer();
        if (bytes.byteLength < 1024) continue;
        this.bytes = bytes;
        this.available = true;
        this.emit();
        if (this.unlocked && this.enabled) void this.start();
        return;
      } catch { /* missing, or offline before first cache: try the next */ }
    }
  }

  private keepAlive: HTMLAudioElement | null = null;

  /**
   * Call from a tap (it must run inside the gesture). Creates and resumes the
   * audio context there, so sound can start later once the file arrives.
   * Safe to call on every tap: it re-wakes audio iPhone has suspended.
   */
  unlock() {
    try {
      // iPhone: both routes to "playback" mode (plays on silent). Safari has the
      // audioSession setting, but on its own it proved unreliable; the silent
      // <audio> loop is what made Chrome on iPhone dependable, so use it too.
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== "playback") nav.audioSession.type = "playback";
      this.startKeepAlive();
      this.ctx ??= new AudioContext();
      if (this.ctx.state !== "running") void this.ctx.resume();
      // A sound that was waiting (file arrived while the audio was asleep) starts now.
      if (this.unlocked && this.available && this.enabled && !this.source) void this.start();
    } catch { /* no Web Audio: stays silent */ }
    const first = !this.unlocked;
    this.unlocked = true;
    if (first && this.available && this.enabled) void this.start();
  }

  /** Whether audio is fully woken (so the tap listener can stop listening). */
  get awake() { return !!this.ctx && this.ctx.state === "running" && (!this.keepAlive || !this.keepAlive.paused); }

  /** Older iPhones: a silent looping <audio> puts the page in "playback" mode, so Web Audio ignores the silent switch. */
  private startKeepAlive() {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!ios) return;
    if (!this.keepAlive) {
      const el = new Audio(SILENCE);
      el.loop = true;
      el.setAttribute("playsinline", "");
      this.keepAlive = el;
    }
    // Retried on every tap until it's actually playing (a refused play() leaves it paused).
    if (this.keepAlive.paused && this.enabled) void this.keepAlive.play().catch(() => {});
  }

  private target() {
    return this.enabled && !document.hidden ? AMBIENT.volume * (this.ducked ? AMBIENT.duckTo : 1) : 0;
  }

  private ramp(seconds: number) {
    if (!this.ctx || !this.gain) return;
    const g = this.gain.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(this.target(), now + seconds);
  }

  private async start() {
    if (this.source || !this.bytes) { this.ramp(AMBIENT.fadeInSeconds); return; }
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state !== "running") await this.ctx.resume().catch(() => {});
      const buffer = await this.ctx.decodeAudioData(this.bytes.slice(0));
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0;
      this.gain.connect(this.ctx.destination);
      this.source = this.ctx.createBufferSource();
      this.source.buffer = buffer;
      this.source.loop = true;
      // Skip the few milliseconds of silent padding an MP3 encoder adds at each end,
      // so the loop has no blip where it repeats.
      const { start, end } = audibleRange(buffer);
      this.source.loopStart = start;
      this.source.loopEnd = end;
      this.source.connect(this.gain);
      this.source.start(0, start);
      this.ramp(AMBIENT.fadeInSeconds);
      document.addEventListener("visibilitychange", this.onVisibility);
    } catch (e) {
      console.warn("Ambient sound could not start", e);
      this.available = false;
      this.emit();
    }
  }

  private onVisibility = () => {
    if (!this.ctx) return;
    if (document.hidden) {
      this.ramp(0.4);
      setTimeout(() => { if (document.hidden) { void this.ctx?.suspend(); this.keepAlive?.pause(); } }, 450);
    } else {
      void this.keepAlive?.play().catch(() => {});
      void this.ctx.resume().then(() => this.ramp(AMBIENT.fadeInSeconds));
    }
  };

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) this.keepAlive?.pause(); else if (this.unlocked) this.startKeepAlive();
    try { localStorage.setItem(PREF_KEY, on ? "on" : "off"); } catch { /* ignore */ }
    if (on && this.unlocked) void this.start();
    this.ramp(on ? AMBIENT.fadeInSeconds : AMBIENT.fadeOutSeconds);
    this.emit();
  }

  /** Lower the sound while a blessing speaks; restore it slowly afterwards. */
  duck(on: boolean) {
    if (this.ducked === on) return;
    this.ducked = on;
    this.ramp(on ? 0.6 : 2.5);
  }

  /** Current gain, for tests. */
  get level() { return this.gain?.gain.value ?? 0; }
}

export const ambient = new AmbientSound();
