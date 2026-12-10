/**
 * Ambient sound: a quiet background soundtrack.
 *
 * Two ways of playing it:
 * - Most phones and computers: an ordinary <audio> element (streamed,
 *   looping), routed through Web Audio (MediaElementSource → GainNode) so its
 *   level can fade and duck.
 * - iPhone and iPad: a plain <audio> element, nothing routed through Web
 *   Audio. After another app (Instagram, a call) has had the sound, iPhone can
 *   leave Web Audio silent for the page however it's rebuilt, while plain media
 *   elements (the Bible reading, songs) carry on working. iPhone ignores a
 *   web page's volume setting, so it plays a quieter copy of the track
 *   (ambient-quiet.mp3, the same music at 0.14) and, instead of fading, pauses
 *   under a blessing, a song or a chapter read aloud, and in the background.
 *
 * - Inside the first tap the track is started unmuted (a muted play doesn't
 *   count as permission in Safari). Any later tap re-wakes it if it stopped.
 * - iPhone plays it with the ring/silent switch on silent ("playback" session).
 * - The track is in the R2 audio bucket (replaceable without an app update),
 *   or public/audio/ambient.mp3 as a fallback. While none exists, the sound
 *   button stays hidden.
 * - On by default; the choice is remembered per device.
 */
import { AUDIO_BASE } from "./clips";
import { isIOS, trackMedia, wakeAudioSession } from "./audioWake";

const plainMode = isIOS();

export const AMBIENT = {
  /** Tried in order; the first that loads wins. */
  sources: plainMode
    ? [`${AUDIO_BASE}/ambient-quiet.mp3`, `${AUDIO_BASE}/ambient.mp3`, "./audio/ambient.mp3"]
    : [`${AUDIO_BASE}/ambient.mp3`, "./audio/ambient.mp3"],
  /** Overall loudness (0–1). Kept low: it should be felt more than heard. (ambient-quiet.mp3 is made at this level.) */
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
  private el: HTMLAudioElement | null = null;
  private sourceIndex = 0;
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private wired = false;
  private ducked = false;
  private hushed = false;
  private unlocked = false;
  private listeners = new Set<Listener>();

  constructor() {
    try { this.enabled = localStorage.getItem(PREF_KEY) !== "off"; } catch { /* default on */ }
  }

  subscribe(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit() { this.listeners.forEach((fn) => fn()); }

  /** Create the (streaming) track element and find out whether a soundtrack exists. */
  probe() {
    if (this.el || typeof Audio === "undefined") return;
    const el = new Audio();
    if (!plainMode) el.crossOrigin = "anonymous"; // needed to route a file from R2 through Web Audio
    el.loop = true;
    el.preload = "auto";
    el.setAttribute("playsinline", "");
    if (plainMode) trackMedia(el);
    el.addEventListener("canplay", () => { if (!this.available) { this.available = true; this.emit(); } });
    el.addEventListener("error", () => {
      // Missing or blocked: try the next source; with none left, the sound button stays hidden.
      if (++this.sourceIndex < AMBIENT.sources.length) { el.src = AMBIENT.sources[this.sourceIndex]; el.load(); }
      else if (this.available) { this.available = false; this.emit(); }
    });
    el.src = AMBIENT.sources[0];
    this.el = el;
    document.addEventListener("visibilitychange", this.onVisibility);
    // iPhone Safari loads nothing of an <audio> until the first tap, so "canplay" can't be
    // what shows the sound button. Ask whether the file exists instead (headers only).
    void this.findSource();
  }

  private async findSource() {
    for (let i = 0; i < AMBIENT.sources.length; i++) {
      try {
        const res = await fetch(AMBIENT.sources[i], { method: "HEAD", cache: "no-cache" });
        const type = res.headers.get("content-type") ?? "";
        if (!res.ok || !type.startsWith("audio")) continue; // a missing file can come back as the app's HTML page
        if (i !== this.sourceIndex && this.el) { this.sourceIndex = i; this.el.src = AMBIENT.sources[i]; }
        if (!this.available) { this.available = true; this.emit(); }
        return;
      } catch { /* offline or blocked: the element's own events decide */ }
    }
  }

  /** Route the element through a gain node (once). Must run inside a tap the first time. */
  private wire(): boolean {
    if (this.wired) return !!this.gain;
    this.wired = true;
    try {
      this.ctx = new AudioContext();
      const src = this.ctx.createMediaElementSource(this.el!);
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0;
      src.connect(this.gain).connect(this.ctx.destination);
      return true;
    } catch {
      this.ctx = null; this.gain = null; // no Web Audio: plain playback, no fades
      return false;
    }
  }

  /** Should the track be playing right now? */
  private wanted() { return this.enabled && this.unlocked && !document.hidden && !this.hushed && !this.ducked; }

  /** iPhone: play or pause to match what's wanted. In a tap, play() is always allowed;
   *  outside one iPhone usually allows it too, since this element has played before. */
  private sync() {
    const el = this.el;
    if (!el) return;
    if (this.wanted()) { if (el.paused) { el.muted = false; void el.play().catch(() => { /* the next tap tries again */ }); } }
    else if (!el.paused) el.pause();
  }

  /**
   * Call from a tap's end (touchend/click): this is the permission to play.
   * Safe to call on every tap; it re-wakes audio iPhone has paused.
   */
  unlock(_force = false) {
    this.unlocked = true;
    if (!this.el) this.probe();
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    try { if (nav.audioSession && nav.audioSession.type !== "playback") nav.audioSession.type = "playback"; } catch { /* older iOS */ }
    if (!this.enabled || !this.el) return;
    wakeAudioSession();
    if (plainMode) { this.sync(); return; }
    this.wire();
    if (this.ctx && this.ctx.state !== "running") void this.ctx.resume().catch(() => {});
    if (this.el.paused) {
      this.el.muted = false; // an unmuted play is what Safari counts as permission
      void this.el.play().then(() => this.ramp(AMBIENT.fadeInSeconds), () => { /* refused: the next tap tries again */ });
    } else this.ramp(AMBIENT.fadeInSeconds);
  }

  /** Playing for real (so the tap listener can rest). */
  get awake() {
    if (!this.enabled) return this.unlocked;
    if (plainMode) return this.unlocked && (!this.wanted() || (!!this.el && !this.el.paused));
    return !!this.el && !this.el.paused && (!this.ctx || this.ctx.state === "running");
  }

  /** The soundtrack is audible now (for the chime that follows it). */
  get playing() { return this.enabled && !!this.el && !this.el.paused && !document.hidden; }

  private target() {
    return this.enabled && !document.hidden && !this.hushed ? AMBIENT.volume * (this.ducked ? AMBIENT.duckTo : 1) : 0;
  }

  private ramp(seconds: number) {
    if (plainMode) { this.sync(); return; }
    if (!this.ctx || !this.gain) return;
    const g = this.gain.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(this.target(), now + seconds);
  }

  private onVisibility = () => {
    if (!this.el || !this.unlocked || !this.enabled) return;
    if (plainMode) { this.sync(); return; } // paused in the background, back on return (or on the next tap)
    if (document.hidden) this.ramp(0.4);
    else {
      // Back in front: wake the context and the track. If refused, the next tap does it.
      void this.ctx?.resume().catch(() => {});
      if (this.el.paused) void this.el.play().then(() => this.ramp(AMBIENT.fadeInSeconds), () => {});
      else this.ramp(AMBIENT.fadeInSeconds);
    }
  };

  /** The sound button (always a tap, so play() is allowed here). */
  setEnabled(on: boolean) {
    this.enabled = on;
    try { localStorage.setItem(PREF_KEY, on ? "on" : "off"); } catch { /* ignore */ }
    if (on) this.unlock(true);
    else if (plainMode) this.el?.pause();
    else {
      this.ramp(AMBIENT.fadeOutSeconds);
      const el = this.el;
      setTimeout(() => { if (!this.enabled) el?.pause(); }, AMBIENT.fadeOutSeconds * 1000 + 100);
    }
    this.emit();
  }

  /** Lower the sound while a blessing or a chapter is read aloud (iPhone: pause); restore it afterwards. */
  duck(on: boolean) {
    if (this.ducked === on) return;
    this.ducked = on;
    this.ramp(on ? 0.6 : 2.5);
  }

  /** Silent while a song from the Songs tab plays; back when it stops. */
  hush(on: boolean) {
    if (this.hushed === on) return;
    this.hushed = on;
    this.ramp(on ? 0.8 : 3);
  }

  /** A song was paused or closed by a tap: bring the soundtrack back inside that tap. */
  afterSong() {
    this.hush(false);
    if (this.unlocked && this.enabled) this.unlock();
  }

  /** The running audio context, if the soundtrack has one (other sounds can share it). */
  get context(): AudioContext | null { return this.ctx && this.ctx.state === "running" ? this.ctx : null; }

  /** Current gain, for tests. */
  get level() { return this.gain?.gain.value ?? 0; }
}

export const ambient = new AmbientSound();
