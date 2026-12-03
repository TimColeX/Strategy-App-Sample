import { getVoiceGender, pickDeviceVoice } from "./voice";
import { loadClips, playClips, unlockAudio } from "./clipPlayer";

/**
 * Spoken blessings, from the recorded voice library only (Fish Audio, recorded
 * once, stored in R2 and shared by everyone): see clipPlayer.ts. Its live
 * loudness drives the star-glow pulse. (The phone's own voice is no longer used,
 * except for the admin's quick preview: pickVoice.)
 */
export type Stop = () => void;
type Pulse = { current: number };

export function speechSupported() {
  return typeof window !== "undefined" && ("AudioContext" in window || "webkitAudioContext" in window);
}

/** The device voice for the chosen narration gender (admin preview only). */
export const pickVoice = () => pickDeviceVoice(getVoiceGender());

/**
 * Speak a blessing from the recorded voice library (free to play; the stars
 * pulse with it). There is no phone-voice fallback: if the recordings can't be
 * loaded (offline), `onUnavailable` is called instead. `onStart` fires when
 * sound begins. Returns a stop function that works at any stage. Call it
 * straight from the tap, so iPhone allows the audio.
 */
export function speak(_text: string, pulse: Pulse, handlers: { onStart: (recorded: boolean) => void; onEnd: () => void; onUnavailable?: () => void }, pieces?: string[]): Stop {
  let stopped = false;
  let stopInner: Stop | null = null;
  const unavailable = () => { handlers.onUnavailable?.(); handlers.onEnd(); };
  if (pieces?.length && unlockAudio()) {
    void loadClips(pieces, getVoiceGender()).then((buffers) => {
      if (stopped) return;
      if (!buffers) return unavailable();
      handlers.onStart(true);
      stopInner = playClips(buffers, pulse, handlers.onEnd);
    });
  } else {
    queueMicrotask(unavailable);
  }
  return () => {
    if (stopInner) { stopInner(); return; }
    if (!stopped) { stopped = true; handlers.onEnd(); }
  };
}
