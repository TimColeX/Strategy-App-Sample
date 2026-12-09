/**
 * Ambient sound: a quiet background soundtrack.
 *
 * Built the way the Eventually app's music bed works, which has proved
 * reliable in Safari on iPhone:
 * - The track is an ordinary <audio> element (streamed, looping), routed
 *   through Web Audio (MediaElementSource → GainNode) so its level can fade
 *   and duck on every platform, including iPhone, where <audio>.volume is
 *   read-only.
 * - Inside the first tap, the real track is started UNMUTED at gain 0 (a
 *   muted play doesn't count as permission in Safari), then faded up. It is
 *   never paused just to "hold" the permission: on iPhone, pausing gives it
 *   back and a later play() can be refused.
 * - Because it streams, it can start inside the tap even before the file has
 *   finished downloading.
 * - iPhone plays it with the ring/silent switch on silent ("playback" audio
 *   session, like a music app).
 * - Ducks under a spoken blessing, fades out in the background, and any tap
 *   re-wakes it if iPhone has paused it.
 * - The track is ambient.mp3 in the R2 audio bucket (replaceable without an
 *   app update), or public/audio/ambient.mp3 as a fallback. While neither
 *   exists, the sound button stays hidden.
 * - On by default; the choice is remembered per device.
 * - Added to the iPhone Home Screen, WebKit can play a media element routed
 *   through Web Audio as silence. There the track is downloaded once and
 *   looped from memory (an AudioBuffer), the way the spoken blessings play.
 */
import { AUDIO_BASE } from "./clips";
import { awayCount, closeQuietly, isIOS, stale, wakeAudioSession } from "./audioWake";

export const AMBIENT = {
  /** Tried in order; the first that loads wins. */
  sources: [`${AUDIO_BASE}/ambient.mp3`, "./audio/ambient.mp3"],
  /** Overall loudness (0–1). Kept low: it should be felt more than heard. */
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
  private madeAt = 0;
  private gain: GainNode | null = null;
  private wired = false;
  private ducked = false;
  private hushed = false;
  private unlocked = false;
  private listeners = new Set<Listener>();
  // iPhone and iPad: the track as a decoded buffer, looped from memory. Unlike an
  // <audio> element routed through Web Audio, this can be rebuilt in any later tap.
  private bufferMode = isIOS();
  // iPhone can leave the sound "running" but silent after a song from the Songs tab
  // or a trip out of the app. Then the next tap builds a fresh context.
  private dirty = false;
  private buffer: AudioBuffer | null = null;
  private loading = false;
  private node: AudioBufferSourceNode | null = null;

  constructor() {
    try { this.enabled = localStorage.getItem(PREF_KEY) !== "off"; } catch { /* default on */ }
  }

  subscribe(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit() { this.listeners.forEach((fn) => fn()); }

  /** Create the (streaming) track element and find out whether a soundtrack exists. */
  probe() {
    if (this.el || typeof Audio === "undefined") return;
    const el = new Audio();
    el.crossOrigin = "anonymous"; // needed to route a file from R2 through Web Audio
    el.loop = true;
    el.preload = this.bufferMode ? "none" : "auto"; // Home Screen iPhone plays the downloaded copy instead
    el.setAttribute("playsinline", "");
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
      this.madeAt = awayCount();
      if (this.bufferMode) {
        this.gain = this.ctx.createGain();
        this.gain.gain.value = 0;
        this.gain.connect(this.ctx.destination);
        void this.loadBuffer();
        return true;
      }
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

  /** Home Screen iPhone: download and decode the track once, then start it. */
  private async loadBuffer() {
    if (this.buffer) { this.startBuffer(); return; }
    if (this.loading || !this.ctx) return;
    this.loading = true;
    try {
      const res = await fetch(AMBIENT.sources[this.sourceIndex]);
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.arrayBuffer();
      this.buffer = await new Promise<AudioBuffer>((ok, fail) => this.ctx!.decodeAudioData(data, ok, fail));
      this.startBuffer();
    } catch { /* stays quiet; a later tap tries again */ }
    finally { this.loading = false; }
  }

  private startBuffer() {
    if (!this.ctx || !this.gain || !this.buffer || this.node || !this.enabled || !this.unlocked) return;
    const node = this.ctx.createBufferSource();
    node.buffer = this.buffer;
    node.loop = true;
    node.connect(this.gain);
    node.start();
    this.node = node;
    this.ramp(AMBIENT.fadeInSeconds);
  }

  /** Drop the old context (the decoded track is kept and reused). */
  private rebuild() {
    this.stopBuffer();
    this.gain?.disconnect();
    closeQuietly(this.ctx);
    this.ctx = null; this.gain = null; this.wired = false;
  }

  private stopBuffer() {
    try { this.node?.stop(); } catch { /* already stopped */ }
    this.node?.disconnect();
    this.node = null;
  }

  /**
   * Call from a tap's end (touchend/click): this is the permission to play.
   * Safe to call on every tap; it re-wakes audio iPhone has paused.
   */
  unlock(force = false) {
    this.unlocked = true;
    if (!this.el) this.probe();
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    try { if (nav.audioSession && nav.audioSession.type !== "playback") nav.audioSession.type = "playback"; } catch { /* older iOS */ }
    if (!this.enabled || !this.el) return;
    wakeAudioSession(); // back from the background, iPhone may have switched the page's sound off
    // Home Screen iPhone, back from the background: the old context often plays only
    // silence. Build a new one inside this tap and restart the (already downloaded) track.
    if (this.bufferMode && this.wired && !this.hushed && (force || this.dirty || stale(this.ctx, this.madeAt))) this.rebuild();
    this.wire();
    if (!this.hushed) this.dirty = false;
    if (this.ctx && this.ctx.state !== "running") void this.ctx.resume().catch(() => {});
    if (this.bufferMode) {
      if (!this.buffer) void this.loadBuffer();
      else if (!this.node) this.startBuffer();
      else this.ramp(AMBIENT.fadeInSeconds);
      return;
    }
    if (this.el.paused) {
      this.el.muted = false; // an unmuted play is what Safari counts as permission
      void this.el.play().then(() => this.ramp(AMBIENT.fadeInSeconds), () => { /* refused: the next tap tries again */ });
    } else this.ramp(AMBIENT.fadeInSeconds);
  }

  /** Playing for real (so the tap listener can rest). */
  get awake() {
    if (!this.enabled) return this.unlocked;
    if (this.bufferMode && this.dirty && !this.hushed) return false;
    if (this.bufferMode) return !!this.node && !!this.ctx && this.ctx.state === "running" && !stale(this.ctx, this.madeAt);
    return !!this.el && !this.el.paused && (!this.ctx || this.ctx.state === "running");
  }

  private target() {
    return this.enabled && !document.hidden && !this.hushed ? AMBIENT.volume * (this.ducked ? AMBIENT.duckTo : 1) : 0;
  }

  private ramp(seconds: number) {
    if (!this.ctx || !this.gain) return;
    const g = this.gain.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(this.target(), now + seconds);
  }

  private onVisibility = () => {
    if (!this.el || !this.unlocked || !this.enabled) return;
    if (document.hidden) {
      this.ramp(0.4);
      if (this.bufferMode) this.dirty = true;
    } else {
      // Back in front: wake the context and the track. If iPhone refuses, the next tap does it.
      if (this.bufferMode) return; // the next tap builds a fresh context and restarts the track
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
    else {
      this.ramp(AMBIENT.fadeOutSeconds);
      const el = this.el;
      setTimeout(() => { if (!this.enabled) { el?.pause(); this.stopBuffer(); } }, AMBIENT.fadeOutSeconds * 1000 + 100);
    }
    this.emit();
  }

  /** Lower the sound while a blessing speaks; restore it slowly afterwards. */
  duck(on: boolean) {
    if (this.ducked === on) return;
    this.ducked = on;
    this.ramp(on ? 0.6 : 2.5);
  }

  /** Silent while a song from the Songs tab plays; fades back when it stops. */
  hush(on: boolean) {
    if (on && this.bufferMode) this.dirty = true; // the song takes over iPhone's audio
    if (this.hushed === on) return;
    this.hushed = on;
    this.ramp(on ? 0.8 : 3);
  }

  /** A song was paused or closed by a tap: bring the soundtrack back inside that tap. */
  afterSong() {
    this.hush(false);
    if (this.unlocked && this.enabled) this.unlock();
  }

  /** The running audio context, if the soundtrack has been unlocked (other sounds can share it). */
  get context(): AudioContext | null { return this.ctx && this.ctx.state === "running" ? this.ctx : null; }

  /** Current gain, for tests. */
  get level() { return this.gain?.gain.value ?? 0; }
}

export const ambient = new AmbientSound();
