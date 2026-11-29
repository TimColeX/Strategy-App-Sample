import { getVoiceGender, pickDeviceVoice } from "./voice";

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
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

let audioCtx: AudioContext | null = null;

/** Plays recorded audio with the stars pulsing to it (for the recorded clip library). */
export function playWithAnalyser(blob: Blob, pulse: Pulse, onEnd: () => void): Stop {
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

/** The device voice for the chosen narration gender. */
export const pickVoice = () => pickDeviceVoice(getVoiceGender());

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
  // Device voice for now. Recorded clips (Fish, recorded once and shared by all)
  // will replace this once the clip library is in place; no listen ever triggers a paid call.
  if (!("speechSynthesis" in window)) { handlers.onEnd(); return () => {}; }
  handlers.onStart();
  return speakWithBrowser(text, pulse, handlers.onEnd);
}
