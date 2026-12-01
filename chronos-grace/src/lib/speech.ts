import { getVoiceGender, pickDeviceVoice } from "./voice";
import { loadClips, playClips, unlockAudio } from "./clipPlayer";

/**
 * Spoken blessings.
 *  1. The recorded voice library (Fish Audio, recorded once, stored in R2 and
 *     shared by everyone): see clipPlayer.ts. Its live loudness drives the
 *     star-glow pulse.
 *  2. Fallback: the phone's built-in speech synthesis, pulsing on word
 *     boundaries.
 */
export type Stop = () => void;
type Pulse = { current: number };

export function speechSupported() {
  return typeof window !== "undefined" && ("speechSynthesis" in window || "AudioContext" in window);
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
 * Speak a blessing. Plays the recorded voice library when every piece is
 * recorded (free to play, the stars pulse with it), otherwise the phone's own
 * voice. `onStart` fires when sound begins. Returns a stop function that works
 * at any stage. Call it straight from the tap, so iPhone allows the audio.
 */
export function speak(text: string, pulse: Pulse, handlers: { onStart: (recorded: boolean) => void; onEnd: () => void }, pieces?: string[]): Stop {
  let stopped = false;
  let stopInner: Stop | null = null;
  const device = () => {
    if (!("speechSynthesis" in window)) { handlers.onEnd(); return; }
    handlers.onStart(false);
    stopInner = speakWithBrowser(text, pulse, handlers.onEnd);
  };
  if (pieces?.length && unlockAudio()) {
    // Prime the phone voice inside the tap too, in case the recordings turn out to be unavailable.
    try { if ("speechSynthesis" in window) speechSynthesis.speak(new SpeechSynthesisUtterance("")); } catch { /* ignore */ }
    void loadClips(pieces, getVoiceGender()).then((buffers) => {
      if (stopped) return;
      if (!buffers) return device();
      handlers.onStart(true);
      stopInner = playClips(buffers, pulse, handlers.onEnd);
    });
  } else {
    device();
  }
  return () => {
    if (stopInner) { stopInner(); return; }
    if (!stopped) { stopped = true; handlers.onEnd(); }
  };
}
