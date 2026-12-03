// Copies the public-domain human narration of the World English Bible (read by
// Winfred W. Henson, from ebible.org/eng-web/audio) into the R2 audio bucket,
// one voice-quality MP3 per chapter at bible/web/<book>/<chapter>.mp3
// (book 1–66, chapter from 1). ebible.org: "You may download, copy, and listen
// to this recording of the Holy Bible freely."
//
// Re-encodes each chapter to 48 kbps mono (about a third of the original size).
// Safe to run again: chapters already in the bucket are skipped.
//
//   NODE_USE_ENV_PROXY=1 node scripts/import-web-audio.mjs [--books 1-66] [--jobs 6] [--dry]
// Needs ffmpeg, and network access to ebible.org and api.cloudflare.com.
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const SRC = "https://ebible.org/eng-web/audio/";
const CF_ACCOUNT = process.env.CF_ACCOUNT_ID ?? "d5a71ace51ef5879e9773201be1922d9";
const BUCKET = process.env.R2_BUCKET ?? "daystarius-audio";
const PUBLIC = (process.env.AUDIO_PUBLIC_BASE ?? "https://pub-40b9eff41d914c1d9469bf85148a4062.r2.dev").replace(/\/$/, "");
const TOKEN = process.env.CLOUDFLARE_API_TOKEN ?? "placeholder"; // the session's network proxy supplies the real one
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; };
const [fromBook, toBook] = arg("--books", "1-66").split("-").map(Number);
const JOBS = Number(arg("--jobs", "6"));
const BOOKS = JSON.parse(readFileSync(new URL("../public/bible/books.json", import.meta.url), "utf8")); // [name, chapters][]

// "One Hundred Twenty Three" → 123 (the spelled-out chapter in each file name).
const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
function wordsToNumber(s) {
  let n = 0, seen = false;
  for (const w of s.toLowerCase().split(/[^a-z]+/).filter(Boolean)) {
    if (w in UNITS) { n += UNITS[w]; seen = true; }
    else if (w in TENS) { n += TENS[w]; seen = true; }
    else if (w === "hundred") { n = (n || 1) * 100; seen = true; }
    else if (w === "and") continue;
    else if (seen) break; // words after the number
    else n = 0;
  }
  return seen ? n : null;
}

const text = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.text(); };
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

async function exists(key) {
  const r = await fetch(`${PUBLIC}/${key}`, { method: "HEAD" }).catch(() => null);
  return !!r && r.ok;
}
async function put(key, body) {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/r2/buckets/${BUCKET}/objects/${key}`, {
      method: "PUT", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=31536000, immutable" }, body,
    });
    if (r.ok) return;
    if (attempt < 4 && (r.status === 429 || r.status >= 500)) { await new Promise((res) => setTimeout(res, 3000 * 2 ** attempt)); continue; }
    throw new Error(`r2 ${r.status}: ${(await r.text()).slice(0, 200)}`);
  }
}

const work = mkdtempSync(join(tmpdir(), "webaudio-"));
const dirs = hrefs(await text(SRC)).filter((h) => /^\d\d_/.test(h));
if (dirs.length !== 66) throw new Error(`expected 66 book folders, found ${dirs.length}`);

// Every chapter: [book, chapter, source URL]
const tasks = [];
for (let b = fromBook; b <= toBook; b++) {
  const [name, chapters] = BOOKS[b - 1];
  const files = hrefs(await text(SRC + dirs[b - 1])).filter((h) => /\.mp3$/i.test(h)).map((h) => decodeURIComponent(h))
    // Drop duplicate uploads like "Psalms-Seventy One (1).mp3" next to "Psalms-Seventy One.mp3".
    .filter((f, _, all) => !(/ \(\d+\)\.mp3$/i.test(f) && all.includes(f.replace(/ \(\d+\)(\.mp3)$/i, "$1"))));
  // Chapter from the spelled-out words after the book name; fall back to listing order.
  const byWords = files.map((f) => wordsToNumber(f.replace(/\.mp3$/i, "").replace(/^[\d _]+/, "").replace(/^[A-Za-z]+[-_ ]?(Chapter)?/i, "")));
  const ok = byWords.every((n) => n) && new Set(byWords).size === files.length && Math.max(...byWords) === chapters;
  if (files.length !== chapters) throw new Error(`${name}: ${files.length} files for ${chapters} chapters`);
  if (!ok) console.warn(`${name}: chapter numbers not read from names, using listing order`);
  files.forEach((f, i) => tasks.push([b, ok ? byWords[i] : i + 1, SRC + dirs[b - 1] + encodeURIComponent(f).replace(/%2F/g, "/")]));
}
console.log(`${tasks.length} chapters to check`);
if (process.argv.includes("--dry")) { for (const t of tasks.filter((_, i) => i % 97 === 0)) console.log(t.join("  ")); process.exit(0); }

let done = 0, skipped = 0, failed = 0, bytes = 0;
async function one([b, c, url]) {
  const key = `bible/web/${b}/${c}.mp3`;
  if (await exists(key)) { skipped++; return; }
  const src = join(work, `${b}-${c}.src.mp3`), out = join(work, `${b}-${c}.mp3`);
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`download ${r.status}`);
    writeFileSync(src, Buffer.from(await r.arrayBuffer()));
    await run("ffmpeg", ["-hide_banner", "-v", "error", "-y", "-i", src, "-map_metadata", "-1", "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "48k", out]);
    const body = readFileSync(out);
    await put(key, body);
    bytes += body.length; done++;
  } catch (e) {
    failed++; console.error(`failed ${key}: ${e.message}`);
  } finally {
    rmSync(src, { force: true }); rmSync(out, { force: true });
  }
  const n = done + skipped + failed;
  if (n % 25 === 0) console.log(`${n}/${tasks.length} · new ${done} · already there ${skipped} · failed ${failed} · ${(bytes / 1e9).toFixed(2)} GB uploaded`);
}
let next = 0;
await Promise.all(Array.from({ length: JOBS }, async () => { while (next < tasks.length) await one(tasks[next++]); }));
rmSync(work, { recursive: true, force: true });
console.log(`finished · new ${done} · already there ${skipped} · failed ${failed} · ${(bytes / 1e9).toFixed(2)} GB uploaded`);
if (failed) process.exit(1);
