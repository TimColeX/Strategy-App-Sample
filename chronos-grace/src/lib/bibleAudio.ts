import { pickVoice } from "./speech";
import { plain, type Verse } from "./bible";

/**
 * Reads a chapter aloud verse by verse with the phone's own voice, so the
 * current verse can be highlighted and followed. (Fish Audio can replace this
 * later, chapter by chapter, cached.)
 */
export function readChapter(verses: Verse[], from: number, rate: number, handlers: {
  onVerse: (n: number) => void;
  onDone: () => void;
  /** The device voice failed repeatedly: stop rather than skipping through the Bible. */
  onFail: () => void;
}): () => void {
  let stopped = false;
  let failures = 0;
  let i = Math.max(0, verses.findIndex((v) => v.n === from));
  const next = () => {
    if (stopped) return;
    if (i >= verses.length) { handlers.onDone(); return; }
    const v = verses[i];
    const u = new SpeechSynthesisUtterance(plain(v.text));
    u.rate = rate;
    u.pitch = 0.97;
    const voice = pickVoice();
    if (voice) u.voice = voice;
    let started = false;
    u.onstart = () => { started = true; failures = 0; handlers.onVerse(v.n); };
    u.onend = () => {
      if (stopped) return;
      if (!started && ++failures >= 2) { stopped = true; handlers.onFail(); return; } // ended without ever speaking
      i += 1;
      next();
    };
    u.onerror = (e) => {
      if (stopped || e.error === "interrupted" || e.error === "canceled") return;
      if (++failures >= 2) { stopped = true; handlers.onFail(); return; }
      i += 1;
      next();
    };
    speechSynthesis.speak(u);
  };
  speechSynthesis.cancel();
  next();
  return () => { stopped = true; speechSynthesis.cancel(); };
}
