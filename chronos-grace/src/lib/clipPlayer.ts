import { clipFingerprint, clipUrl, AUDIO_BASE, type VoiceConfig } from "./clips";
import type { VoiceGender } from "./voice";
import { awayCount, closeQuietly, stale, wakeAudioSession } from "./audioWake";

/**
 * Plays a blessing from the recorded clip library: every piece is fetched
 * (cached by the service worker after the first listen), decoded, and
 * scheduled back to back through one AnalyserNode so the stars pulse with
 * the voice. If any piece isn't recorded yet, returns null and the caller
 * says the blessing can't play. Listening never triggers a recording.
 */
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

/** Decoded audio for every piece, or null if the library doesn't have them all. */
export async function loadClips(texts: string[], gender: VoiceGender, timeoutMs = 8000): Promise<AudioBuffer[] | null> {
  const v = await loadVoices();
  const ac = ctx;
  if (!v || !ac) return null;
  const voice = gender === "male" ? v.male : v.female;
  if (!voice) return null;
  try {
    return await Promise.all(texts.map(async (t) => {
      const res = await fetchWithTimeout(clipUrl(await clipFingerprint(t, v.model, voice)), timeoutMs);
      if (!res.ok) throw new Error(`missing ${res.status}`);
      return ac.decodeAudioData(await res.arrayBuffer());
    }));
  } catch {
    return null;
  }
}

const GAP = 0.45; // seconds of quiet between pieces

/** Plays decoded clips back to back. Returns a stop function. */
export function playClips(buffers: AudioBuffer[], pulse: { current: number }, onEnd: () => void): () => void {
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
