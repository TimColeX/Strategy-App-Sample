/**
 * Ambient sound: a very quiet, seamless background loop.
 *
 * - The track is ambient.mp3 in the R2 audio bucket (so it can be replaced
 *   without an app update), or public/audio/ambient.mp3 as a fallback. While
 *   neither exists, the feature stays hidden.
 * - Plays only after the first tap (browsers block sound before that), fading
 *   in slowly.
 * - Loops with no gap (decoded into memory and looped sample-accurately).
 * - On iPhone it uses the "ambient" audio session: it respects the silent
 *   switch and mixes with the user's own music instead of stopping it.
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

  /** Call on the first user gesture. */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this.available && this.enabled) void this.start();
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
      // iPhone: behave like ambient app sound (silent switch respected, mixes with music).
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "ambient";
      this.ctx ??= new AudioContext();
      await this.ctx.resume();
      const buffer = await this.ctx.decodeAudioData(this.bytes.slice(0));
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0;
      this.gain.connect(this.ctx.destination);
      this.source = this.ctx.createBufferSource();
      this.source.buffer = buffer;
      this.source.loop = true;
      this.source.connect(this.gain);
      this.source.start();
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
      setTimeout(() => { if (document.hidden) void this.ctx?.suspend(); }, 450);
    } else {
      void this.ctx.resume().then(() => this.ramp(AMBIENT.fadeInSeconds));
    }
  };

  setEnabled(on: boolean) {
    this.enabled = on;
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
