import { clipFingerprint, clipUrl, AUDIO_BASE, type VoiceConfig } from "./clips";
import type { VoiceGender } from "./voice";
import { awayCount, closeQuietly, isIOS, silenceUrl, stale, trackMedia, wakeAudioSession } from "./audioWake";
import { ambient, AMBIENT } from "./ambient";

/**
 * Plays a blessing from the recorded clip library: every piece is fetched
 * (cached by the service worker after the first listen), decoded, and
 * scheduled back to back through one AnalyserNode so the stars pulse with
 * the voice. If any piece isn't recorded yet, returns null and the caller
 * says the blessing can't play. Listening never triggers a recording.
 *
 * iPhone and iPad: the pieces are joined into one file and played through a
 * plain <audio> element instead. After another app (Instagram, a call) has had
 * the sound, iPhone can keep Web Audio silent for the page however often it's
 * rebuilt, while media elements (the Bible reading, songs) keep working. The
 * stars still pulse with the voice, from its loudness measured beforehand.
 * iPhone won't let a page turn the music down, so the music pauses under the
 * blessing; to keep it softly underneath (as on other phones), a short copy of
 * the soundtrack (ambient-bed.mp3) is mixed into the joined file at the same
 * low level. If that copy can't load, the blessing plays as before, voice only.
 */
const mediaMode = isIOS();
let voice: HTMLAudioElement | null = null;
function voiceEl() {
  if (!voice) { voice = new Audio(); voice.setAttribute("playsinline", ""); voice.preload = "auto"; trackMedia(voice); }
  return voice;
}
let ctx: AudioContext | null = null;
let madeAt = 0;
let voices: Promise<VoiceConfig | null> | null = null;

/**
 * Call synchronously inside the tap handler, so iPhone allows the sound that follows.
 * After the app has been in the background, iPhone gets a fresh context (the old one
 * often stays silent). Pass `fromTap = false` when not inside a tap: then nothing is
 * rebuilt, since a context made outside a tap can't start.
 */
export function unlockAudio(fromTap = true): AudioContext | null {
  try {
    if (fromTap) wakeAudioSession();
    // iPhone: start the voice's player inside the tap (on silence) so it may play once the clips arrive.
    if (fromTap && mediaMode) { const v = voiceEl(); if (v.paused) { v.src = silenceUrl(); void v.play().catch(() => {}); } }
    if (fromTap && stale(ctx, madeAt)) {
      closeQuietly(ctx);
      ctx = new AudioContext();
      madeAt = awayCount();
    }
    ctx ??= new AudioContext();
    void ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

export function loadVoices(): Promise<VoiceConfig | null> {
  voices ??= fetch(`${AUDIO_BASE}/voices.json`, { cache: "no-cache" })
    .then((r) => (r.ok ? (r.json() as Promise<VoiceConfig>) : null))
    .catch(() => null)
    .then((v) => { if (!v) voices = null; return v; }); // retry next time if it failed
  return voices;
}

async function fetchWithTimeout(url: string, ms: number) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { signal: ac.signal }); } finally { clearTimeout(t); }
}

/** iPhone: the soundtrack bed mixed under a blessing, once loaded (null until then, or if it can't load). */
let bed: AudioBuffer | null = null;
let bedLoading: Promise<AudioBuffer | null> | null = null;
function loadBed(): Promise<AudioBuffer | null> {
  if (bed) return Promise.resolve(bed);
  const ac = decoder();
  if (!ac) return Promise.resolve(null);
  bedLoading ??= fetchWithTimeout(`${AUDIO_BASE}/ambient-bed.mp3`, 10000)
    .then((r) => { if (!r.ok) throw new Error(`bed ${r.status}`); return r.arrayBuffer(); })
    .then((d) => new Promise<AudioBuffer>((ok, fail) => ac.decodeAudioData(d, ok, fail)))
    .then((b) => (bed = b), () => null)
    .finally(() => { bedLoading = null; }); // a failed load is tried again next time
  return bedLoading;
}

/** Decoded audio for every piece, or null if the library doesn't have them all. */
export async function loadClips(texts: string[], gender: VoiceGender, timeoutMs = 8000): Promise<AudioBuffer[] | null> {
  // iPhone with the music on: fetch the soundtrack bed alongside the voice (never holding it up for long).
  const bedReady = mediaMode && ambient.enabled ? loadBed() : null;
  const v = await loadVoices();
  const ac = mediaMode ? decoder() : ctx;
  if (!v || !ac) return null;
  const voice = gender === "male" ? v.male : v.female;
  if (!voice) return null;
  try {
    const clips = await Promise.all(texts.map(async (t) => {
      const url = clipUrl(await clipFingerprint(t, v.model, voice));
      let res = await fetchWithTimeout(url, timeoutMs);
      // "Not found" answers are remembered for hours (by the phone and by Cloudflare), so a clip
      // recorded since then would still look missing: ask once more at an address no cache has seen.
      if (res.status === 404) res = await fetchWithTimeout(`${url}?fresh=${Date.now()}`, timeoutMs);
      if (!res.ok) throw new Error(`missing ${res.status}`);
      const data = await res.arrayBuffer();
      return new Promise<AudioBuffer>((ok, fail) => ac.decodeAudioData(data, ok, fail));
    }));
    if (bedReady) await Promise.race([bedReady, new Promise((r) => setTimeout(r, 1500))]);
    return clips;
  } catch {
    return null;
  }
}

const GAP = 0.45; // seconds of quiet between pieces

/** Decodes without touching the speaker (iPhone): an offline context. */
let offline: BaseAudioContext | null = null;
function decoder(): BaseAudioContext | null {
  if (offline) return offline;
  const W = window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext };
  const Off = W.OfflineAudioContext ?? W.webkitOfflineAudioContext;
  try { offline = Off ? new Off(1, 44100, 44100) : ctx; } catch { offline = ctx; }
  return offline;
}

/**
 * One mono 16-bit WAV of all the pieces with the same gaps, plus the voice's loudness every
 * `hop` samples. With `music`, that track is mixed in underneath at `level`, fading in over
 * the first second and out over the last 1.5 (the stars still follow the voice alone).
 */
export function joinClips(buffers: AudioBuffer[], gap = GAP, lead = 0.1, music?: { buf: AudioBuffer; level: number } | null) {
  const sr = buffers[0].sampleRate;
  const lens = buffers.map((b) => b.length);
  const total = Math.round(lead * sr) + lens.reduce((a, b) => a + b, 0) + Math.round(gap * sr) * (buffers.length - 1);
  const pcm = new Float32Array(total);
  let at = Math.round(lead * sr);
  buffers.forEach((b, i) => {
    const chans = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
    for (let j = 0; j < b.length; j++) { let x = 0; for (const ch of chans) x += ch[j]; pcm[at + j] = x / chans.length; }
    at += b.length + (i < buffers.length - 1 ? Math.round(gap * sr) : 0);
  });
  const hop = Math.round(sr * 0.023);
  const env = new Float32Array(Math.ceil(total / hop));
  for (let k = 0; k < env.length; k++) {
    let sum = 0, n = 0;
    for (let j = k * hop; j < Math.min(total, (k + 1) * hop); j++) { sum += pcm[j] * pcm[j]; n++; }
    env[k] = Math.min(1, Math.sqrt(sum / Math.max(1, n)) * 4);
  }
  if (music && music.buf.sampleRate === sr && music.buf.length >= sr) {
    const m = music.buf.getChannelData(0), fadeIn = sr, fadeOut = Math.round(sr * 1.5);
    for (let j = 0; j < total; j++) {
      let g = music.level;
      if (j < fadeIn) g *= j / fadeIn;
      if (total - j < fadeOut) g *= (total - j) / fadeOut;
      pcm[j] += m[j % m.length] * g;
    }
  }
  const buf = new ArrayBuffer(44 + total * 2), v = new DataView(buf);
  const str = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + total * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, total * 2, true);
  for (let j = 0; j < total; j++) v.setInt16(44 + j * 2, Math.max(-1, Math.min(1, pcm[j])) * 0x7fff, true);
  return { wav: new Blob([buf], { type: "audio/wav" }), env, hop, sr };
}

/** iPhone: play the joined blessing through the voice's <audio> element. */
function playThroughElement(buffers: AudioBuffer[], pulse: { current: number }, onEnd: () => void): () => void {
  const music = bed && ambient.enabled ? { buf: bed, level: AMBIENT.volume * AMBIENT.duckTo } : null; // the same level as other phones
  const { wav, env, hop, sr } = joinClips(buffers, GAP, 0.1, music);
  const url = URL.createObjectURL(wav);
  const v = voiceEl();
  let raf = 0, done = false;
  const tick = () => { pulse.current = env[Math.floor((v.currentTime * sr) / hop)] ?? 0; raf = requestAnimationFrame(tick); };
  const onHide = () => { if (document.hidden) finish(); };
  const finish = () => {
    if (done) return;
    done = true;
    document.removeEventListener("visibilitychange", onHide);
    cancelAnimationFrame(raf);
    pulse.current = 0;
    v.onended = null;
    v.pause();
    URL.revokeObjectURL(url);
    onEnd();
  };
  document.addEventListener("visibilitychange", onHide);
  v.onended = finish;
  v.src = url;
  v.currentTime = 0;
  void v.play().then(() => { raf = requestAnimationFrame(tick); }, finish);
  return finish;
}

/** Plays decoded clips back to back. Returns a stop function. */
export function playClips(buffers: AudioBuffer[], pulse: { current: number }, onEnd: () => void): () => void {
  if (mediaMode) return playThroughElement(buffers, pulse, onEnd);
  const ac = ctx!;
  const analyser = ac.createAnalyser();
  analyser.fftSize = 512;
  analyser.connect(ac.destination);
  const sources: AudioBufferSourceNode[] = [];
  let at = ac.currentTime + 0.1;
  for (const b of buffers) {
    const s = ac.createBufferSource();
    s.buffer = b;
    s.connect(analyser);
    s.start(at);
    at += b.duration + GAP;
    sources.push(s);
  }
  const buf = new Uint8Array(analyser.fftSize);
  let raf = 0;
  const tick = () => {
    analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; sum += x * x; }
    pulse.current = Math.min(1, Math.sqrt(sum / buf.length) * 4);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  let done = false;
  // Leaving the app ends the blessing, so the button isn't left stuck on "playing"
  // (iPhone freezes the sound in the background and it may never finish).
  const onHide = () => { if (document.hidden) finish(); };
  document.addEventListener("visibilitychange", onHide);
  const finish = () => {
    if (done) return;
    done = true;
    document.removeEventListener("visibilitychange", onHide);
    cancelAnimationFrame(raf);
    pulse.current = 0;
    for (const s of sources) { try { s.stop(); } catch { /* already stopped */ } s.disconnect(); }
    analyser.disconnect();
    onEnd();
  };
  sources[sources.length - 1].onended = finish;
  return finish;
}
