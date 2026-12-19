import { getVoiceGender } from "./voice";
import { keepChapterAudio, prepareChapterAudio } from "./bibleAudioCache";
import { trackMedia } from "./audioWake";
import { bibleReading } from "./bibleMusic";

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

/**
 * One audio element for every chapter. Phones only let a page start sound after a tap;
 * reusing the element the first tap started lets the next chapter begin on its own,
 * even with the screen locked or the app in the background.
 */
let player: HTMLAudioElement | null = null;
let current = 0; // which reading owns the player (so a stale stop can't end the next chapter)
const el = () => {
  if (!player) {
    player = new Audio(); trackMedia(player);
    // iPhone: soft music under the reading (lib/bibleMusic.ts).
    player.addEventListener("playing", () => bibleReading(true));
    player.addEventListener("pause", () => bibleReading(false));
    player.addEventListener("ended", () => bibleReading(false));
  }
  return player;
};
/** How far the chapter being read has got, in seconds (for a progress ring). */
export function chapterTime(): { at: number; total: number } {
  const a = player;
  return a && a.src && Number.isFinite(a.duration) && a.duration > 0 ? { at: a.currentTime, total: a.duration } : { at: 0, total: 0 };
}
/** Where listening was paused, so pressing play again carries on from there (not the top). */
let resumePoint: { url: string; time: number } | null = null;

const startListeners = new Set<() => void>();
/** Called whenever a chapter starts being read aloud, so a blessing can stop. */
export function onBibleStart(fn: () => void) { startListeners.add(fn); return () => { startListeners.delete(fn); }; }

let interrupted = false;
/** Pause the chapter being read aloud while a blessing speaks. Returns true if one was playing. */
export function interruptBible(): boolean {
  if (!player || player.paused || !player.src) return false;
  player.pause();
  interrupted = true;
  return true;
}
/** After the blessing: carry on reading where it paused. */
/** Pause the chapter being read (it stays ready to carry on). */
export function pauseBible() { if (player && !player.paused) player.pause(); }
/** Carry on after a pause, a couple of seconds back if it has been a while. */
export function playBible() {
  if (!player?.src) return;
  interrupted = false;
  if (pausedAt && Date.now() - pausedAt > 3000) player.currentTime = Math.max(0, player.currentTime - 2);
  void player.play().catch(() => {});
}
let pausedAt = 0;
export function resumeBible(): boolean {
  const back = interrupted && !!player?.src;
  if (back) void player!.play().catch(() => {});
  interrupted = false;
  return back;
}

/** Lock-screen and headphone controls for the chapter being read. */
function claimMediaSession(a: HTMLAudioElement, title: string, opts: { onNext?: () => void; onPrev?: () => void }) {
  if (!("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  try {
    ms.metadata = new MediaMetadata({ title, artist: "aSTARinUS", album: "The Bible", artwork: [{ src: "/apple-touch-icon.png" }] });
    ms.setActionHandler("play", () => playBible());
    ms.setActionHandler("pause", () => a.pause());
    ms.setActionHandler("nexttrack", opts.onNext ?? null);
    ms.setActionHandler("previoustrack", opts.onPrev ?? null);
    try { ms.setActionHandler("seekto", (d) => { if (d.seekTime != null) a.currentTime = d.seekTime; }); } catch { /* older browsers */ }
  } catch { /* not supported */ }
}
function releaseMediaSession() {
  if (!("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  ms.metadata = null;
  for (const k of ["play", "pause", "nexttrack", "previoustrack", "seekto"] as MediaSessionAction[]) { try { ms.setActionHandler(k, null); } catch { /* fine */ } }
}

export function readChapterHuman(opts: {
  bookId: string; c: number; reader: string; rate: number;
  /** Shown on the lock screen, e.g. "John 3". */
  title: string;
  /** A recording at our own address (WEB, KJV); "{voice}" = the chosen narration voice. */
  src?: string;
  /** Its verse start times, if it has them ({ starts: [seconds] }). */
  timings?: string;
  /** Start at this verse (needs timings; without them the chapter plays from the start). */
  from?: number;
  /** Start from the top even if this chapter was paused part-way. */
  fresh?: boolean;
  onVerse: (n: number) => void; onDone: () => void; onFail: () => void;
  /** Lock-screen next / previous chapter. */
  onNext?: () => void; onPrev?: () => void;
  /** Playing or paused, from the app, the lock screen, headphones or a phone call.
   *  `forBlessing` = paused only while a blessing speaks (it carries on after). */
  onPlayState?: (playing: boolean, forBlessing: boolean) => void;
  /** The chapter that will follow, to get ready once this one is properly under way. */
  upNext?: () => { src?: string; timings?: string } | null | undefined;
  /** Each verse's length in letters. A recording without verse timings (a human reader) then follows
   *  along by estimate: each verse gets its share of the recording, by length. */
  verseLengths?: Promise<number[]>;
}): () => void {
  const me = ++current;
  interrupted = false;
  startListeners.forEach((f) => f());
  let stopped = false;
  const voice = getVoiceGender();
  const audio = el();
  audio.preload = "auto";
  audio.muted = false;
  const url = opts.src?.replace("{voice}", voice) ?? `${AUDIO_BASE}/${opts.bookId}/${opts.c}/audio/${opts.reader}.mp3`;
  // Paused part-way through this same chapter: carry on a couple of seconds before that point.
  const resumeAt = !opts.fresh && (opts.from ?? 1) <= 1 && resumePoint?.url === url ? Math.max(0, resumePoint.time - 2) : 0;
  resumePoint = null;
  if (audio.src === url && audio.readyState >= 1) audio.currentTime = resumeAt; // still loaded: no need to fetch again
  else {
    audio.src = url;
    if (resumeAt) audio.addEventListener("loadedmetadata", () => { if (me === current) audio.currentTime = resumeAt; }, { once: true });
  }
  // Loading resets playbackRate to defaultPlaybackRate (Safari does), so set both,
  // and again once it's playing.
  let rate = opts.rate;
  const applyRate = (r: number) => { audio.defaultPlaybackRate = r; audio.playbackRate = r; };
  applyRate(opts.rate);
  audio.onloadedmetadata = () => applyRate(rate);
  audio.onplaying = () => { if (audio.playbackRate !== rate) applyRate(rate); };
  setLiveRate = (r) => { rate = r; applyRate(r); };
  claimMediaSession(audio, opts.title, opts);
  let starts: number[] = [];
  // Per-verse timings, where AO Lab has them for this reader.
  // Starting mid-chapter: play silently from the tap (so the phone allows it), then jump to the verse.
  const seek = (opts.from ?? 1) > 1 && !!opts.timings;
  if (seek) audio.muted = true;
  if (opts.timings) fetch(opts.timings.replace("{voice}", voice))
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (stopped) return;
      if (Array.isArray(j?.starts)) starts = j.starts;
      if (seek) { const at = starts[(opts.from ?? 1) - 1]; if (typeof at === "number") audio.currentTime = at; audio.muted = false; }
    })
    .catch(() => { if (!stopped) audio.muted = false; });
  else if (!opts.src) fetch(`${API_BASE}/${opts.bookId}/${opts.c}.${opts.reader}.audioTimings.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const list = (j?.timings ?? j?.audioTimings ?? j) as { verse?: number; start?: number }[] | null;
      if (Array.isArray(list)) starts = list.filter((t) => t.verse && typeof t.start === "number").map((t) => t.start as number);
    })
    .catch(() => {});
  // No exact timings (a human reading): estimate where each verse starts from its length and the
  // recording's length, allowing for the reader's opening words and a short pause per verse.
  let lengths: number[] = [];
  opts.verseLengths?.then((l) => { lengths = l; }).catch(() => {});
  let guess: number[] = [];
  const estimate = () => {
    const dur = audio.duration;
    if (!lengths.length || !isFinite(dur) || dur <= 0) return;
    const lead = Math.min(5, dur * 0.04), tail = Math.min(2, dur * 0.02);
    const w = lengths.map((n) => n + 30), total = w.reduce((a, b) => a + b, 0);
    let at = lead;
    guess = w.map((x) => { const st = at; at += ((dur - lead - tail) * x) / total; return st; });
  };
  let last = 0, settled = false;
  audio.ontimeupdate = () => {
    if (stopped) return;
    // 20 seconds in (not a quick tap through): keep this chapter, and fetch the next one ahead.
    if (!settled && audio.currentTime > 20) {
      settled = true;
      void keepChapterAudio(url);
      const n = opts.upNext?.();
      if (n?.src) prepareChapterAudio(n.src.replace("{voice}", voice), n.timings?.replace("{voice}", voice));
    }
    if (!starts.length && !guess.length) estimate();
    const list = starts.length ? starts : guess;
    if (!list.length) return;
    let n = 0;
    while (n < list.length && list[n] <= audio.currentTime) n++;
    if (n && n !== last) { last = n; opts.onVerse(n); }
  };
  // Called straight from "ended", so the next chapter starts in the same moment (the
  // phone keeps letting a page play sound only while it is still playing).
  audio.onplay = () => { if (stopped || me !== current) return; pausedAt = 0; startListeners.forEach((f) => f()); opts.onPlayState?.(true, false); };
  audio.onpause = () => { if (stopped || me !== current || audio.ended) return; pausedAt = Date.now(); opts.onPlayState?.(false, interrupted); };
  audio.onended = () => { if (!stopped) { stopped = true; resumePoint = null; opts.onDone(); } };
  audio.onerror = () => { if (!stopped) { stopped = true; opts.onFail(); } };
  audio.play().catch(() => { if (!stopped && me === current) { stopped = true; opts.onFail(); } });
  return () => {
    stopped = true;
    if (me !== current) return; // a newer chapter already owns the player
    setLiveRate = null;
    if (!audio.ended && audio.currentTime > 1) resumePoint = { url, time: audio.currentTime };
    audio.pause(); // the recording stays loaded, so carrying on is instant
    releaseMediaSession();
  };
}
