/**
 * Spoken blessings. Phase 1 uses the browser's built-in speech synthesis (free,
 * offline-capable). Word-boundary events drive the audio-reactive pulse. A
 * hosted TTS (Phase 2) can replace `speak` by playing an <audio> element routed
 * through an AnalyserNode and writing the amplitude into the same pulse ref.
 */
export function speechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  const prefs = [/natural/i, /neural/i, /samantha/i, /daniel/i, /google uk english female/i, /google/i, /female/i];
  for (const p of prefs) {
    const v = voices.find((x) => p.test(x.name));
    if (v) return v;
  }
  return voices[0];
}

export function speak(text: string, pulse: { current: number }, onEnd: () => void): () => void {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.88;
  u.pitch = 0.95;
  const v = pickVoice();
  if (v) u.voice = v;
  let decay = 0;
  const tick = () => {
    pulse.current *= 0.9;
    decay = requestAnimationFrame(tick);
  };
  decay = requestAnimationFrame(tick);
  u.onboundary = (e) => {
    // Longer words swell a little more.
    pulse.current = Math.min(1, 0.45 + (e.charLength ?? 5) / 18);
  };
  const end = () => {
    cancelAnimationFrame(decay);
    pulse.current = 0;
    onEnd();
  };
  u.onend = end;
  u.onerror = end;
  speechSynthesis.speak(u);
  return () => {
    speechSynthesis.cancel();
    end();
  };
}
