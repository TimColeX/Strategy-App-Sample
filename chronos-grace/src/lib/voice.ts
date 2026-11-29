import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Narration voice preference (female or male), shared by spoken blessings and
 * Bible listening. Device voices are free; when Fish Audio is connected the
 * same choice picks the female or male Fish voice for blessings.
 */
export type VoiceGender = "female" | "male";
const KEY = "chronos-grace:voice";
let gender: VoiceGender = (() => { try { return localStorage.getItem(KEY) === "male" ? "male" : "female"; } catch { return "female"; } })();
const listeners = new Set<() => void>();

export const getVoiceGender = () => gender;
export function setVoiceGender(g: VoiceGender) {
  gender = g;
  try { localStorage.setItem(KEY, g); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}
export const useVoiceGender = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => gender);

// Phones don't label voices by gender, so recognise them by name.
const FEMALE = /samantha|karen|moira|tessa|fiona|victoria|allison|ava|susan|zoe|serena|kate|catherine|nicky|joelle|female|zira|aria|jenny|sonia|libby|natasha|clara|emma|olivia|salli|joanna|kendra|kimberly|ivy|amy|hazel|heera|veena|siri.*female/i;
const MALE = /daniel|alex|fred|tom|oliver|arthur|aaron|rishi|gordon|lee|male|david|guy|ryan|james|mark|george|thomas|matthew|joey|justin|brian|russell|siri.*male/i;
const QUALITY = [/premium/i, /enhanced/i, /natural/i, /neural/i, /google/i];

/** The best English device voice of the chosen gender (or any English voice if none match). */
export function pickDeviceVoice(want: VoiceGender = gender): SpeechSynthesisVoice | undefined {
  if (typeof speechSynthesis === "undefined") return undefined;
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  const isF = (v: SpeechSynthesisVoice) => FEMALE.test(v.name) && !/\bmale\b/i.test(v.name.replace(/female/i, ""));
  const isM = (v: SpeechSynthesisVoice) => MALE.test(v.name) && !isF(v);
  const matching = voices.filter(want === "female" ? isF : isM);
  const pool = matching.length ? matching : voices;
  for (const q of QUALITY) { const v = pool.find((x) => q.test(x.name)); if (v) return v; }
  return pool.find((v) => /en[-_](us|gb)/i.test(v.lang)) ?? pool[0];
}

/** Which device voice will be used, and whether it matches the chosen gender (voices load late on some phones). */
export function useDeviceVoiceName(): { name: string | null; matches: boolean } {
  const g = useVoiceGender();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const on = () => setTick((t) => t + 1);
    speechSynthesis.addEventListener?.("voiceschanged", on);
    return () => speechSynthesis.removeEventListener?.("voiceschanged", on);
  }, []);
  void tick;
  const v = pickDeviceVoice(g);
  if (!v) return { name: null, matches: false };
  const matches = (g === "female" ? FEMALE : MALE).test(v.name);
  return { name: v.name.replace(/\s*\(.*\)$/, ""), matches };
}
