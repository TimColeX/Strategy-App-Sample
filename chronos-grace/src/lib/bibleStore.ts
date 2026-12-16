import { useSyncExternalStore } from "react";
import type { Translation } from "./bible";

/**
 * On-device Bible state: reading position, reader settings, highlights and
 * bookmarks. Highlights and bookmarks belong to a verse, not a translation, so
 * they show in both KJV and WEB.
 */
export const HIGHLIGHTS = [
  { key: "gold", label: "Gold", css: "rgba(245,176,65,0.30)", dot: "#F5B041" },
  { key: "copper", label: "Copper", css: "rgba(255,143,61,0.28)", dot: "#FF8F3D" },
  { key: "rose", label: "Rose", css: "rgba(255,107,148,0.26)", dot: "#FF6B94" },
  { key: "violet", label: "Violet", css: "rgba(185,140,255,0.28)", dot: "#B98CFF" },
  { key: "blue", label: "Blue", css: "rgba(110,170,255,0.28)", dot: "#6EAAFF" },
] as const;
export type HighlightKey = (typeof HIGHLIGHTS)[number]["key"];

export interface Mark { h?: HighlightKey; bm?: boolean; at: number }
export interface ReaderSettings {
  t: Translation;
  b: number;
  c: number;
  size: number;       // text size step 0–5
  spacious: boolean;  // extra line spacing
  jesusColour: boolean;
  rate: number;       // listening speed
  continuous: boolean; // keep listening into the next chapter
  narrator: "human" | "phone"; // always "human" now (recordings only); "phone" kept for older saved settings
  reader: string;              // which human narrator (BSB: souer, hays, david)
  scroll: boolean;    // Bible → Scroll: one passage per card
  handsFree: boolean; // Scroll: the cards move on with the reading
}

const MARKS_KEY = "chronos-grace:bible-marks";
const SETTINGS_KEY = "chronos-grace:bible-settings";
const DEFAULTS: ReaderSettings = { t: "kjv", b: 43, c: 1, size: 2, spacious: false, jesusColour: true, rate: 1, continuous: true, narrator: "human", reader: "astarinus", scroll: true, handsFree: true };

const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem(k); return v ? { ...fallback, ...JSON.parse(v) } : fallback; } catch { return fallback; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

let marks: Record<string, Mark> = read(MARKS_KEY, {});
let settings: ReaderSettings = read(SETTINGS_KEY, DEFAULTS);
// New visitors start in Scroll. People who were already reading before Scroll existed keep
// the page they know (their saved settings have no "scroll" yet) until they switch.
try {
  const saved = localStorage.getItem(SETTINGS_KEY);
  if (saved && !("scroll" in JSON.parse(saved))) settings = { ...settings, scroll: false };
} catch { /* ignore */ }
if ((settings.narrator as string) !== "human") settings = { ...settings, narrator: "human" }; // older settings ("daystarius", "phone"): recordings only now
// The BSB is now read in the aSTARinUS voices too. The old default narrator (Bob Souer) moves to
// the aSTARinUS voice once; anyone who picks a human narrator afterwards keeps that choice.
try {
  if (!localStorage.getItem("chronos-grace:bible-bsb-voice")) {
    if (settings.reader === "souer") settings = { ...settings, reader: "astarinus" };
    localStorage.setItem("chronos-grace:bible-bsb-voice", "1");
    write(SETTINGS_KEY, settings);
  }
} catch { /* ignore */ }
// Listening speed starts at Natural (1) for everyone. Speeds from the old scale (tuned for
// the phone's voice; 0.95 dragged a human recording) are reset to Natural once.
if (![0.9, 1, 1.15, 1.3].includes(settings.rate)) settings = { ...settings, rate: 1 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const verseKey = (b: number, c: number, v: number) => `${b}:${c}:${v}`;

export function setMarks(keys: string[], change: Partial<Pick<Mark, "h" | "bm">> | "clear-highlight") {
  const next = { ...marks };
  for (const k of keys) {
    const cur = next[k] ?? { at: Date.now() };
    const m: Mark = change === "clear-highlight" ? { ...cur, h: undefined } : { ...cur, ...change, at: Date.now() };
    if (!m.h && !m.bm) delete next[k]; else next[k] = m;
  }
  marks = next;
  write(MARKS_KEY, marks);
  try { localStorage.setItem(MARKS_AT_KEY, String(Date.now())); } catch { /* ignore */ }
  emit();
}

/** When highlights or bookmarks last changed on this device (for the account backup). */
export const MARKS_AT_KEY = "astarinus:marks-at";
export const getMarks = () => marks;
/** The account backup brought newer highlights and bookmarks from another device. */
export function replaceMarks(next: Record<string, Mark>) {
  marks = next;
  write(MARKS_KEY, marks);
  emit();
}

export function updateSettings(change: Partial<ReaderSettings>) {
  settings = { ...settings, ...change };
  write(SETTINGS_KEY, settings);
  emit();
}

export const useMarks = () => useSyncExternalStore(subscribe, () => marks);
export const getSettings = () => settings;
export const useReaderSettings = () => useSyncExternalStore(subscribe, () => settings);
