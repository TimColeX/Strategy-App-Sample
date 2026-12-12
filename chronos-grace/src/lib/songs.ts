/**
 * Songs: the aSTARinUS music library and its player.
 *
 * - The list is public/songs/songs.json, shared with the astarinus.com/songs page,
 *   so both always match. The files are served from the site itself (not cached
 *   for offline use: they're large). The last list seen is kept on the device so
 *   the Songs tab can show titles offline.
 * - One audio element for the whole app, so a song keeps playing while the person
 *   moves between tabs. Lock-screen controls through the Media Session.
 * - While a song plays the ambient soundtrack is silenced. A spoken blessing or
 *   Bible reading pauses the song (see `interrupt`), and starting a song stops them
 *   (see `onSongStart`).
 */
import { useSyncExternalStore } from "react";
import { ambient } from "./ambient";
import { track } from "./events";
import { trackMedia } from "./audioWake";

export interface Song {
  id: string;
  title: string;
  /** Bible references, e.g. "Psalm 90:12". The first one shows in the list. */
  verses: string[];
  /** "m:ss" */
  dur: string;
  /** File name in /songs/, or null for none (a coloured star is drawn instead). */
  cover?: string | null;
  /** Lines; "[Verse 1]", "[Chorus]" and the like are section labels. */
  lyrics: string;
}

const BASE = "/songs/";
const LIST_KEY = "astarinus:songs";
const SEEN_KEY = "astarinus:songs-seen";

export const coverUrl = (s: Song) => (s.cover === null ? null : `${BASE}${s.cover || `${s.id}.jpg`}`);
export const songSeconds = (d: string) => { const [m, s] = d.split(":").map(Number); return (m || 0) * 60 + (s || 0); };
export const clock = (t: number) => (Number.isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}` : "0:00");

// --- State -------------------------------------------------------------------------
export interface SongState {
  songs: Song[] | null;
  loadError: boolean;
  /** Indexes into `songs`, in play order. */
  order: number[];
  pos: number;
  /** The loaded song (stays after pausing until the player is closed). */
  current: Song | null;
  playing: boolean;
  shuffled: boolean;
  time: number;
  duration: number;
}

let state: SongState = { songs: readCachedList(), loadError: false, order: [], pos: 0, current: null, playing: false, shuffled: false, time: 0, duration: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<SongState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useSongs = () => useSyncExternalStore(subscribe, () => state);
export const getSongState = () => state;

function readCachedList(): Song[] | null {
  try { const raw = localStorage.getItem(LIST_KEY); return raw ? (JSON.parse(raw) as Song[]) : null; } catch { return null; }
}

let loading: Promise<void> | null = null;
/** Fetches the song list (once per app run; the cached copy shows meanwhile). */
export function loadSongs(): Promise<void> {
  loading ??= fetch(`${BASE}songs.json`, { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j: { songs: Song[] }) => {
      try { localStorage.setItem(LIST_KEY, JSON.stringify(j.songs)); } catch { /* full */ }
      set({ songs: j.songs, loadError: false, order: state.order.length === j.songs.length ? state.order : j.songs.map((_, i) => i) });
    })
    .catch(() => { loading = null; set({ loadError: !state.songs }); });
  return loading;
}

// --- "New" marker: songs the person hasn't seen in the Songs tab yet ----------------
export function unseenCount(songs: Song[] | null): number {
  if (!songs) return 0;
  let seen: string[] = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]"); } catch { /* none */ }
  return songs.filter((s) => !seen.includes(s.id)).length;
}
export function markSongsSeen() {
  if (!state.songs) return;
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(state.songs.map((s) => s.id))); } catch { /* full */ }
  set({});
}

// --- Player --------------------------------------------------------------------------
let audio: HTMLAudioElement | null = null;
const startListeners = new Set<() => void>();
/** Called whenever a song starts, so other sound (a blessing, Bible reading) can stop. */
export function onSongStart(fn: () => void) { startListeners.add(fn); return () => { startListeners.delete(fn); }; }

function el(): HTMLAudioElement {
  if (audio) return audio;
  const a = new Audio();
  trackMedia(a);
  a.preload = "metadata";
  a.addEventListener("timeupdate", () => { heard(a.currentTime); set({ time: a.currentTime }); });
  a.addEventListener("loadedmetadata", () => set({ duration: a.duration }));
  a.addEventListener("play", () => { claimMediaSession(a); set({ playing: true }); ambient.hush(true); startListeners.forEach((f) => f()); });
  a.addEventListener("pause", () => { set({ playing: false }); ambient.hush(false); });
  a.addEventListener("ended", () => { if (state.pos < state.order.length - 1) playPos(state.pos + 1); else { set({ playing: false, time: 0 }); ambient.hush(false); } });
  audio = a;
  return a;
}

/** Lock-screen controls drive the songs (Bible listening takes them while it reads). */
function claimMediaSession(a: HTMLAudioElement) {
  if (!("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  try {
    ms.setActionHandler("play", () => void a.play());
    ms.setActionHandler("pause", () => a.pause());
    ms.setActionHandler("previoustrack", () => prev());
    ms.setActionHandler("nexttrack", () => next());
    try { ms.setActionHandler("seekto", (d) => { if (d.seekTime != null) a.currentTime = d.seekTime; }); } catch { /* older browsers */ }
    const song = state.current;
    if (song) ms.metadata = new MediaMetadata({ title: song.title, artist: "aSTARinUS", album: "Songs for your days", artwork: [{ src: coverUrl(song) ?? "/apple-touch-icon.png" }] });
  } catch { /* not supported */ }
}

/**
 * "Listened" for the admin dashboard: 30 seconds of a song actually playing (time
 * skipped by seeking doesn't count), once each time a song is started.
 */
const LISTENED_AFTER = 30;
let listen = { id: "", secs: 0, last: 0, sent: false };
function heard(t: number) {
  const song = state.current;
  if (!song) return;
  if (listen.id !== song.id) listen = { id: song.id, secs: 0, last: t, sent: false };
  const d = t - listen.last;
  listen.last = t;
  if (d > 0 && d < 2) listen.secs += d;
  if (!listen.sent && listen.secs >= LISTENED_AFTER) { listen.sent = true; track("song_listened", { song: song.id, title: song.title, where: "app" }); }
}

function playPos(pos: number) {
  const songs = state.songs;
  if (!songs?.length) return;
  const n = state.order.length;
  const p = ((pos % n) + n) % n;
  const song = songs[state.order[p]];
  const a = el();
  interrupted = false;
  a.src = `${BASE}${song.id}.mp3`;
  listen = { id: song.id, secs: 0, last: 0, sent: false };
  set({ pos: p, current: song, time: 0, duration: songSeconds(song.dur) });
  if ("mediaSession" in navigator) {
    const art = coverUrl(song) ?? "/apple-touch-icon.png";
    navigator.mediaSession.metadata = new MediaMetadata({ title: song.title, artist: "aSTARinUS", album: "Songs for your days", artwork: [{ src: art }] });
  }
  void a.play().catch(() => set({ playing: false }));
}

function makeOrder(shuffle: boolean, first?: number): number[] {
  const order = (state.songs ?? []).map((_, i) => i);
  if (shuffle) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  if (first != null) { order.splice(order.indexOf(first), 1); order.unshift(first); }
  return order;
}

/** Tap on a song in the list: play it (or pause/resume if it's the one loaded). */
export function playSong(index: number) {
  if (state.current && state.songs?.[index]?.id === state.current.id) return toggle();
  if (state.shuffled) { set({ order: makeOrder(true, index) }); playPos(0); return; }
  set({ order: makeOrder(false) });
  playPos(index);
}
export function playAll() { set({ shuffled: false, order: makeOrder(false) }); playPos(0); }
export function shuffleAll() {
  if (state.shuffled) {
    // Turn shuffle off and carry on in list order from the current song.
    const i = state.order[state.pos] ?? 0;
    set({ shuffled: false, order: makeOrder(false), pos: i });
    return;
  }
  set({ shuffled: true, order: makeOrder(true) });
  playPos(0);
}
export function toggle() {
  if (!state.current) return playAll();
  const a = el();
  interrupted = false;
  if (a.paused) void a.play().catch(() => {});
  else { a.pause(); ambient.afterSong(); }
}
export function next() { if (state.current) playPos(state.pos + 1); }
export function prev() {
  const a = el();
  if (a.currentTime > 4) { a.currentTime = 0; return; }
  playPos(state.pos - 1);
}
export function seek(fraction: number) {
  const a = el();
  const d = Number.isFinite(a.duration) ? a.duration : state.duration;
  if (d) { a.currentTime = fraction * d; set({ time: a.currentTime }); }
}
/** Stop and hide the player. */
export function closePlayer() {
  audio?.pause();
  ambient.afterSong();
  if (audio) audio.removeAttribute("src");
  interrupted = false;
  set({ current: null, playing: false, time: 0 });
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
}

// --- Other sound taking over ----------------------------------------------------------
let interrupted = false;
/** Pause for a spoken blessing or Bible reading. Returns true if a song was playing. */
export function interrupt(): boolean {
  if (!audio || audio.paused) return false;
  audio.pause();
  interrupted = true;
  return true;
}
/** After a short spoken blessing: carry on if the song was paused for it. */
export function resumeAfterInterrupt() {
  if (interrupted && audio && state.current) { interrupted = false; void audio.play().catch(() => {}); }
}
