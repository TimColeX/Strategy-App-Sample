import { ensureSession, functionsUrl, supabase, supabaseAnonKey } from "./supabase";

/**
 * Spoken blessings.
 *  1. Fish Audio via the `tts` Supabase Edge Function (when configured). The
 *     audio runs through a Web Audio AnalyserNode and its live loudness drives
 *     the star-glow pulse.
 *  2. Fallback: the browser's built-in speech synthesis, pulsing on word
 *     boundaries.
 */
export type Stop = () => void;
type Pulse = { current: number };

export function speechSupported() {
  return !!supabase || (typeof window !== "undefined" && "speechSynthesis" in window);
}

const AUDIO_CACHE = "chronos-grace-blessings-v1";

async function hashKey(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Fetch blessing audio, reusing a copy cached on the device (works offline on replay). */
async function fetchBlessingAudio(text: string, signal: AbortSignal): Promise<Blob> {
  const cacheUrl = `/__blessing/${await hashKey(text)}.mp3`;
  const cache = "caches" in window ? await caches.open(AUDIO_CACHE).catch(() => null) : null;
  const hit = await cache?.match(cacheUrl);
  if (hit) return hit.blob();

  const token = await ensureSession();
  const res = await fetch(`${functionsUrl}/tts`, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, apikey: supabaseAnonKey },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`tts ${res.status}`);
  const blob = await res.blob();
  await cache?.put(cacheUrl, new Response(blob, { headers: { "Content-Type": "audio/mpeg" } })).catch(() => {});
  return blob;
}

let audioCtx: AudioContext | null = null;

function playWithAnalyser(blob: Blob, pulse: Pulse, onEnd: () => void): Stop {
  audioCtx ??= new AudioContext();
  void audioCtx.resume();
  const el = new Audio(URL.createObjectURL(blob));
  const src = audioCtx.createMediaElementSource(el);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 512;
  src.connect(analyser);
  analyser.connect(audioCtx.destination);
  const buf = new Uint8Array(analyser.fftSize);
  let raf = 0;
  const tick = () => {
    analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / buf.length);
    pulse.current = Math.min(1, rms * 4); // speech RMS ≈ 0.05–0.25 → 0.2–1.0
    raf = requestAnimationFrame(tick);
  };
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    pulse.current = 0;
    el.pause();
    src.disconnect();
    analyser.disconnect();
    URL.revokeObjectURL(el.src);
    onEnd();
  };
  el.onended = finish;
  el.onerror = finish;
  void el.play().then(() => { raf = requestAnimationFrame(tick); }).catch(finish);
  return finish;
}

/** The most natural-sounding English voice the device offers. */
export function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  return [/natural/i, /neural/i, /premium/i, /enhanced/i, /samantha/i, /daniel/i, /google/i].map((p) => voices.find((v) => p.test(v.name))).find(Boolean) ?? voices[0];
}

function speakWithBrowser(text: string, pulse: Pulse, onEnd: () => void): Stop {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.88;
  u.pitch = 0.95;
  u.voice = pickVoice() ?? null;
  let raf = 0;
  const decay = () => { pulse.current *= 0.9; raf = requestAnimationFrame(decay); };
  raf = requestAnimationFrame(decay);
  u.onboundary = (e) => { pulse.current = Math.min(1, 0.45 + (e.charLength ?? 5) / 18); };
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    pulse.current = 0;
    onEnd();
  };
  u.onend = finish;
  u.onerror = finish;
  speechSynthesis.speak(u);
  return () => { speechSynthesis.cancel(); finish(); };
}

/**
 * Speak a blessing. `onStart` fires when sound begins (after any network wait).
 * Returns a stop function that works at any stage.
 */
export function speak(text: string, pulse: Pulse, handlers: { onStart: () => void; onEnd: () => void }): Stop {
  const ctrl = new AbortController();
  let stopInner: Stop | null = null;
  let stopped = false;
  const fallback = () => {
    if (stopped) return;
    if (!("speechSynthesis" in window)) return handlers.onEnd();
    handlers.onStart();
    stopInner = speakWithBrowser(text, pulse, handlers.onEnd);
  };
  if (supabase) {
    fetchBlessingAudio(text, ctrl.signal)
      .then((blob) => {
        if (stopped) return;
        handlers.onStart();
        stopInner = playWithAnalyser(blob, pulse, handlers.onEnd);
      })
      .catch((e) => { if ((e as Error).name !== "AbortError") { console.warn("Fish TTS unavailable, using device voice", e); fallback(); } });
  } else {
    fallback();
  }
  return () => {
    stopped = true;
    ctrl.abort();
    if (stopInner) stopInner();
    else handlers.onEnd();
  };
}
