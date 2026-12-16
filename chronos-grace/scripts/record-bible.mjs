// Records a translation (KJV, WEB or BSB) with the aSTARinUS Fish Audio voices, verse by verse,
// the same two voices for every translation, and joins them into one MP3 per chapter with exact
// verse start times, so the app can highlight each verse as it is read. Uploads to the R2 audio bucket:
//   bible/<translation>/<voice>/<book>/<chapter>.mp3   and   …/<chapter>.json  ({ starts: [seconds per verse] })
//
//   NODE_USE_ENV_PROXY=1 node scripts/record-bible.mjs --translation web --chapters 19:23,43:1,1:5 [--voices female,male] [--model s2.1-pro-free]
//   NODE_USE_ENV_PROXY=1 node scripts/record-bible.mjs --translation web --all [--lane 1/3]   # the whole KJV: New Testament, Psalms, Proverbs, then the rest;
//                                                                         # run lanes 1/3, 2/3, 3/3 side by side to share the work
// Chapters already recorded in every voice are skipped, so a stopped run can simply be started again.
// bible/<translation>/recorded.json lists the finished chapters ("book:chapter"); the app reads it to know what can play.
// Needs ffmpeg, and network access to api.fish.audio and api.cloudflare.com.
// The model defaults to the one in voices.json (the free one is for testing only).
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const CF_ACCOUNT = process.env.CF_ACCOUNT_ID ?? "d5a71ace51ef5879e9773201be1922d9";
const BUCKET = process.env.R2_BUCKET ?? "daystarius-audio";
const PUBLIC = (process.env.AUDIO_PUBLIC_BASE ?? "https://audio.astarinus.com").replace(/\/$/, "");
const bearer = (name) => ({ Authorization: `Bearer ${process.env[name] || "proxy-injected"}` });
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const T = arg("translation", "kjv"); // kjv | web | bsb
if (!["kjv", "web", "bsb"].includes(T)) throw new Error(`unknown translation ${T}`);
const GAP = 0.45; // seconds of quiet between verses

const voicesCfg = await (await fetch(`${PUBLIC}/voices.json`, { cache: "no-store" })).json();
const MODEL = arg("model", voicesCfg.model);
const VOICES = arg("voices", "female,male").split(",");
const BOOKS = JSON.parse(readFileSync(new URL("../public/bible/books.json", import.meta.url), "utf8")); // [name, chapters][]
const ORDER = [...Array.from({ length: 27 }, (_, i) => 40 + i), 19, 20, ...Array.from({ length: 39 }, (_, i) => i + 1).filter((b) => b !== 19 && b !== 20)];
const ALL = ORDER.flatMap((b) => Array.from({ length: BOOKS[b - 1][1] }, (_, i) => [b, i + 1]));
// --lane 2/4: this run takes every 4th chapter starting with the 2nd, so several runs can share the work.
const [lane, lanes] = arg("lane", "1/1").split("/").map(Number);
const CHAPTERS = (process.argv.includes("--all") ? ALL : arg("chapters", "19:23").split(",").map((s) => s.split(":").map(Number)))
  .filter((_, i) => i % lanes === lane - 1);
const recorded = new Set(await fetch(`${PUBLIC}/bible/${T}/recorded.json`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])).catch(() => []));
const has = async (key) => { const r = await steady(`${PUBLIC}/${key}`, { method: "HEAD" }).catch(() => null); return !!r && r.ok; };
let unsaved = 0;
const saveRecorded = async () => {
  // Other lanes write it too: merge with the latest copy first.
  const latest = await fetch(`${PUBLIC}/bible/${T}/recorded.json?t=${Date.now()}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  for (const k of latest) recorded.add(k);
  await put(`bible/${T}/recorded.json`, JSON.stringify([...recorded]), "application/json"); unsaved = 0;
};

/** What the narrator says: no italics marks, and LORD/GOD read as words, not letters. */
const speak = (t) => t.replace(/[⸢⸣⸤⸥[\]]/g, "").replace(/\bLORD\b/g, "Lord").replace(/\bGOD\b/g, "God").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

/** fetch, retried through network drops (up to ~10 minutes) instead of failing the chapter. */
async function steady(url, init) {
  for (let attempt = 0; ; attempt++) {
    try { return await fetch(url, init); }
    catch (e) { if (attempt >= 8) throw e; await new Promise((r) => setTimeout(r, Math.min(120000, 5000 * 2 ** attempt))); }
  }
}

async function fish(text, voice) {
  for (let attempt = 0; ; attempt++) {
    const res = await steady("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: { ...bearer("FISH_API_KEY"), "Content-Type": "application/json", model: MODEL },
      body: JSON.stringify({ text, reference_id: voice, format: "mp3", mp3_bitrate: 64, normalize: true, latency: "normal" }),
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 5) { await new Promise((r) => setTimeout(r, 4000 * 2 ** attempt)); continue; }
    if (!res.ok) throw new Error(`fish ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return Buffer.from(await res.arrayBuffer());
  }
}
async function put(key, body, type) {
  const res = await steady(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/r2/buckets/${BUCKET}/objects/${key}`, {
    method: "PUT", headers: { ...bearer("CLOUDFLARE_API_TOKEN"), "Content-Type": type, "Cache-Control": key.endsWith("recorded.json") ? "no-cache" : "public, max-age=604800" }, body,
  });
  if (!res.ok) throw new Error(`r2 ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
const duration = async (f) => Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f])).stdout.trim());

const work = mkdtempSync(join(tmpdir(), `${T}-`));
let n = 0, failed = 0;
const t0 = Date.now();
for (const [b, c] of CHAPTERS) {
  n++;
  const done = await Promise.all(VOICES.map((g) => has(`bible/${T}/${g}/${b}/${c}.json`)));
  if (done.every(Boolean)) { if (!recorded.has(`${b}:${c}`)) { recorded.add(`${b}:${c}`); unsaved++; } continue; }
  try {
  const book = JSON.parse(readFileSync(new URL(`../public/bible/${T}/${b}.json`, import.meta.url), "utf8"));
  const verses = book.c[c - 1].map((v) => speak(typeof v === "string" ? v : v[0]));
  for (const [vi, g] of VOICES.entries()) {
    if (done[vi]) continue;
    const voice = voicesCfg[g];
    // Record each verse (5 at a time: Fish allows 5 requests at once).
    const pieces = new Array(verses.length);
    let next = 0;
    await Promise.all(Array.from({ length: 5 }, async () => {
      while (next < verses.length) {
        const i = next++;
        const f = join(work, `${b}-${c}-${g}-${i}.mp3`);
        writeFileSync(f, await fish(verses[i], voice));
        pieces[i] = f;
      }
    }));
    // Join with a short pause, noting where each verse starts.
    const silence = join(work, "gap.wav");
    await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", String(GAP), silence]);
    const starts = []; let t = 0; const list = [];
    for (const f of pieces) {
      starts.push(Math.round(t * 100) / 100);
      list.push(`file '${f}'`, `file '${silence}'`);
      t += (await duration(f)) + GAP;
    }
    const listFile = join(work, "list.txt"), out = join(work, `${b}-${c}-${g}.mp3`);
    writeFileSync(listFile, list.join("\n"));
    await run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", listFile, "-ac", "1", "-ar", "44100", "-codec:a", "libmp3lame", "-b:a", "64k", out]);
    // The joined file's real length can drift a little from the sum: scale the starts to fit.
    const real = await duration(out), k = real / t;
    const fitted = starts.map((s) => Math.round(s * k * 100) / 100);
    await put(`bible/${T}/${g}/${b}/${c}.mp3`, readFileSync(out), "audio/mpeg");
    await put(`bible/${T}/${g}/${b}/${c}.json`, JSON.stringify({ model: MODEL, starts: fitted }), "application/json");
    console.log(`${T} ${n}/${CHAPTERS.length} ${BOOKS[b - 1][0]} ${c} ${g}: ${verses.length} verses, ${real.toFixed(0)} s · ${((Date.now() - t0) / 60000).toFixed(0)} min`);
  }
  recorded.add(`${b}:${c}`); unsaved++;
  if (unsaved >= 3) await saveRecorded();
  } catch (e) {
    failed++; console.error(`failed ${b}:${c}: ${e.message}`);
    if (/fish 4(01|02|03)/.test(e.message)) { console.error("Fish refused the request (key, credit or the free model ended): stopping."); break; }
  }
}
await saveRecorded();
console.log(`finished · ${recorded.size} chapters recorded · ${failed} failed`);
rmSync(work, { recursive: true, force: true });
