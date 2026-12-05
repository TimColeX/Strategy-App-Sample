import type { Verse } from "./bible";
import { getVoiceGender } from "./voice";

/**
 * Human narration of a whole chapter (BSB, from openbible.com via AO Lab's
 * Free Use Bible API), streamed straight from their server: no cost, no key.
 * Verse highlighting needs per-verse timings, which AO Lab publishes for some
 * readers; when a chapter has none, the chapter simply plays through.
 */
const AUDIO_BASE = "https://audio.bible.helloao.org/api/BSB";
const API_BASE = "https://bible.helloao.org/api/BSB";

export const NARRATOR_NAMES: Record<string, string> = { souer: "Bob Souer", hays: "Barry Hays", david: "David", gilbert: "Gilbert", henson: "Winfred Henson", astarinus: "aSTARinUS voice" };

let setLiveRate: ((r: number) => void) | null = null;
/** Change the speed of the chapter that's playing now (the speed chips). */
export const setReadingRate = (r: number) => setLiveRate?.(r);

export function readChapterHuman(opts: {
  bookId: string; c: number; reader: string; verses: Verse[]; rate: number;
  /** A recording at our own address (WEB, KJV); "{voice}" = the chosen narration voice. */
  src?: string;
  /** Its verse start times, if it has them ({ starts: [seconds] }). */
  timings?: string;
  /** Start at this verse (needs timings; without them the chapter plays from the start). */
  from?: number;
  onVerse: (n: number) => void; onDone: () => void; onFail: () => void;
}): () => void {
  let stopped = false;
  const voice = getVoiceGender();
  const audio = new Audio(opts.src?.replace("{voice}", voice) ?? `${AUDIO_BASE}/${opts.bookId}/${opts.c}/audio/${opts.reader}.mp3`);
  audio.preload = "auto";
  // Loading resets playbackRate to defaultPlaybackRate (Safari does), so set both,
  // and again once it's playing.
  let rate = opts.rate;
  const applyRate = (r: number) => { audio.defaultPlaybackRate = r; audio.playbackRate = r; };
  applyRate(opts.rate);
  audio.addEventListener("loadedmetadata", () => applyRate(rate));
  audio.addEventListener("playing", () => { if (audio.playbackRate !== rate) applyRate(rate); });
  setLiveRate = (r) => { rate = r; applyRate(r); };
  let starts: number[] = [];
  // Per-verse timings, where AO Lab has them for this reader.
  // Starting mid-chapter: play silently from the tap (so the phone allows it), then jump to the verse.
  const seek = (opts.from ?? 1) > 1 && !!opts.timings;
  if (seek) audio.muted = true;
  if (opts.timings) fetch(opts.timings.replace("{voice}", voice))
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (Array.isArray(j?.starts)) starts = j.starts;
      if (seek && !stopped) { const at = starts[(opts.from ?? 1) - 1]; if (typeof at === "number") audio.currentTime = at; audio.muted = false; }
    })
    .catch(() => { audio.muted = false; });
  else if (!opts.src) fetch(`${API_BASE}/${opts.bookId}/${opts.c}.${opts.reader}.audioTimings.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const list = (j?.timings ?? j?.audioTimings ?? j) as { verse?: number; start?: number }[] | null;
      if (Array.isArray(list)) starts = list.filter((t) => t.verse && typeof t.start === "number").map((t) => t.start as number);
    })
    .catch(() => {});
  let last = 0;
  audio.ontimeupdate = () => {
    if (!starts.length) return;
    let n = 0;
    while (n < starts.length && starts[n] <= audio.currentTime) n++;
    if (n && n !== last) { last = n; opts.onVerse(n); }
  };
  audio.onended = () => { if (!stopped) opts.onDone(); };
  audio.onerror = () => { if (!stopped) { stopped = true; opts.onFail(); } };
  audio.play().catch(() => { if (!stopped) { stopped = true; opts.onFail(); } });
  return () => { stopped = true; setLiveRate = null; audio.pause(); audio.removeAttribute("src"); };
}
