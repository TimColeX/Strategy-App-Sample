import { ensureSession, functionsUrl, supabaseAnonKey } from "./supabase";
import type { Translation, Verse } from "./bible";
import type { VoiceGender } from "./voice";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publicUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/bible-audio/${path}`;

/**
 * Bible narration with the DayStarius (Fish Audio) voice, one verse at a time.
 * A verse that has been heard by anyone before streams straight from storage;
 * a new one is generated once by the `bible-audio` function and saved for all.
 * The next two verses are fetched ahead so playback flows without gaps.
 */
export function readChapterFish(opts: {
  t: Translation; b: number; c: number; verses: Verse[]; from: number; rate: number; voice: VoiceGender;
  onVerse: (n: number) => void; onDone: () => void; onFail: (atVerse: number) => void;
}): () => void {
  const { t, b, c, verses, rate, voice } = opts;
  let stopped = false;
  let i = Math.max(0, verses.findIndex((v) => v.n === opts.from));
  const audio = new Audio();
  audio.preload = "auto";
  const ready = new Map<number, Promise<string>>();
  let failed = false; // once a verse fails, stop asking (and paying) for more in this chapter

  const urlFor = (n: number): Promise<string> => {
    let p = ready.get(n);
    if (!p && failed) return Promise.reject(new Error("narration unavailable"));
    if (!p) {
      p = (async () => {
        const direct = publicUrl(`${t}/${voice}/${b}/${c}/${n}.mp3`);
        const head = await fetch(direct, { method: "HEAD" }).catch(() => null);
        if (head?.ok) return direct;
        const token = await ensureSession();
        const res = await fetch(`${functionsUrl}/bible-audio`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, apikey: supabaseAnonKey },
          body: JSON.stringify({ t, b, c, v: n, voice }),
        });
        if (!res.ok) throw new Error(`bible-audio ${res.status}`);
        const url = ((await res.json()) as { url: string }).url;
        void fetch(url).catch(() => {}); // warm the cache
        return url;
      })();
      p.catch(() => { failed = true; }); // remembered: the player sees the same failure, no retry
      ready.set(n, p);
    }
    return p;
  };

  const play = async () => {
    if (stopped) return;
    if (i >= verses.length) { opts.onDone(); return; }
    const v = verses[i];
    // Look ahead.
    if (!failed) for (const ahead of verses.slice(i + 1, i + 3)) void urlFor(ahead.n).catch(() => {});
    try {
      const url = await urlFor(v.n);
      if (stopped) return;
      audio.src = url;
      audio.playbackRate = rate;
      await audio.play();
      opts.onVerse(v.n);
    } catch {
      if (!stopped) { stopped = true; opts.onFail(v.n); }
    }
  };
  audio.onended = () => { i += 1; void play(); };
  audio.onerror = () => { if (!stopped && audio.src) { stopped = true; opts.onFail(verses[i]?.n ?? 1); } };
  void play();
  return () => { stopped = true; audio.pause(); audio.removeAttribute("src"); };
}
