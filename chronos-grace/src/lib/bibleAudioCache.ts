/**
 * Keeps recent Bible chapter recordings on the phone, so the next chapter is ready the
 * moment this one ends, and replays or a resumed chapter work with a weak signal or none.
 *
 * Only our own recordings (KJV and WEB, from the audio bucket) are kept. They're saved whole
 * with a normal download; the service worker then answers the audio player's byte-range
 * requests from the saved copy (see vite.config.ts, "bible-audio").
 */
const CACHE = "bible-audio";
/** About 30 chapters is roughly 75 MB. */
const KEEP = 30;
const OURS = /^https:\/\/(pub-[0-9a-f]+\.r2\.dev|audio\.astarinus\.com)\/bible\/(kjv|web)\//;

const busy = new Set<string>();
const canKeep = (url: string) => {
  if (!OURS.test(url) || typeof caches === "undefined") return false;
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !c?.saveData; // respect the phone's data saver
};

/** Save a chapter's recording (or mark it as just used), then trim to the most recent few. */
export async function keepChapterAudio(url: string) {
  if (!canKeep(url) || busy.has(url)) return;
  busy.add(url);
  try {
    const cache = await caches.open(CACHE);
    const have = await cache.match(url);
    if (have) { await cache.delete(url); await cache.put(url, have); } // newest last
    else {
      const res = await fetch(url, { mode: "cors" });
      if (res.status !== 200) return;
      await cache.put(url, res);
    }
    const keys = await cache.keys();
    for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) await cache.delete(k);
  } catch { /* storage full or offline: the chapter simply streams */ } finally { busy.delete(url); }
}

/** Get a chapter ready before it's needed: its recording and its verse timings. */
export function prepareChapterAudio(url: string, timings?: string) {
  void keepChapterAudio(url);
  if (timings && OURS.test(timings)) void fetch(timings).catch(() => {});
}
