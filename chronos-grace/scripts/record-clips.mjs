#!/usr/bin/env node
// Records the blessing clip library (src/lib/clipLibrary.ts) with Fish Audio
// into the R2 bucket, in both voices. Safe to run again at any time: every clip
// already in R2 is skipped, every new clip is claimed in Supabase first (so it
// is never paid for twice, even if two runs overlap), and every attempt is logged.
//
//   node scripts/record-clips.mjs --dry-run                 # count what's missing, no calls to Fish
//   node scripts/record-clips.mjs --limit 50                # record up to 50 missing clips
//   node scripts/record-clips.mjs --day 18460 --age 50      # only the pieces of that day's blessing (a quick preview)
//   node scripts/record-clips.mjs --set-voices --model s2.1-pro-free --female <id> --male <id>
//                                                           # publish voices.json (changing voices = new recordings)
//
// Needs network access to api.fish.audio, api.cloudflare.com and api.supabase.com.
// Keys are read from FISH_API_KEY, CLOUDFLARE_API_TOKEN and SUPABASE_ACCESS_TOKEN
// (in Claude's cloud session the network proxy adds them; any placeholder works).
import { build } from "esbuild";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CF_ACCOUNT = process.env.CF_ACCOUNT_ID ?? "d5a71ace51ef5879e9773201be1922d9";
const BUCKET = process.env.R2_BUCKET ?? "daystarius-audio";
const SUPABASE_REF = process.env.SUPABASE_REF ?? "hgliodusqcwocmsoilrz";
const CONCURRENCY = 4; // Fish allows 5 at once on pay-as-you-go
const CAP_BYTES = Number(process.env.AUDIO_DAILY_CAP_BYTES ?? 200000);

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const bearer = (name) => ({ Authorization: `Bearer ${process.env[name] || "proxy-injected"}` });

// Bundle the app's own library code so the script records exactly what the app plays.
const dir = mkdtempSync(join(tmpdir(), "clips-"));
const out = join(dir, "lib.mjs");
await build({
  stdin: { contents: `export * from "./src/lib/clipLibrary.ts"; export * from "./src/lib/clips.ts"; export { dailyBlessing } from "./src/lib/blessing.ts"; export { scriptureForDay } from "./src/lib/scripture.ts";`, resolveDir: ROOT, loader: "ts" },
  bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "error", define: { "import.meta.env": "{}" },
});
const lib = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });

async function sql(query) {
  // The management API rate-limits; wait and retry (2s, 4s, … up to about a minute).
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://api.supabase.com/v1/projects/${SUPABASE_REF}/database/query`, {
      method: "POST", headers: { ...bearer("SUPABASE_ACCESS_TOKEN"), "Content-Type": "application/json" }, body: JSON.stringify({ query }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 429 && attempt < 6) { await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt)); continue; }
    if (!res.ok) throw new Error(`supabase ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
    return body;
  }
}
const lit = (s) => (s === null || s === undefined ? "null" : `'${String(s).replace(/'/g, "''")}'`);

async function r2Put(key, body, contentType, cache) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/r2/buckets/${BUCKET}/objects/${key}`, {
    method: "PUT", headers: { ...bearer("CLOUDFLARE_API_TOKEN"), "Content-Type": contentType, "Cache-Control": cache }, body,
  });
  if (!res.ok) throw new Error(`r2 ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

async function fish(text, model, voice) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: { ...bearer("FISH_API_KEY"), "Content-Type": "application/json", model },
      body: JSON.stringify({ text, reference_id: voice, ...lib.CLIP_SETTINGS }),
    });
    // 429 comes without Retry-After: back off 5s, 10s, 20s, 40s.
    if (res.status === 429 && attempt < 4) { await new Promise((r) => setTimeout(r, 5000 * 2 ** attempt)); continue; }
    if (!res.ok) throw new Error(`fish ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return new Uint8Array(await res.arrayBuffer());
  }
}

// --- voices.json -----------------------------------------------------------
if (flag("set-voices")) {
  const v = { model: opt("model", "s2.1-pro-free"), female: opt("female"), male: opt("male") };
  if (!v.female || !v.male) throw new Error("--female and --male voice ids are required");
  await r2Put("voices.json", JSON.stringify(v, null, 2), "application/json", "no-cache");
  console.log("Published voices.json:", v);
  process.exit(0);
}
const vr = await fetch(`${lib.AUDIO_BASE}/voices.json`, { cache: "no-store" });
if (!vr.ok) throw new Error("No voices.json yet. Run with --set-voices first.");
const voices = await vr.json();

// --- what's missing ----------------------------------------------------------
let pieces = lib.libraryPieces();
if (opt("day")) {
  const day = Number(opt("day"));
  pieces = lib.dailyBlessing({ dayNumber: day, verse: lib.scriptureForDay(day, Number(opt("age", "40"))) }).pieces;
}
const jobs = [];
for (const p of pieces) for (const gender of ["female", "male"]) {
  const voice = voices[gender];
  const text = lib.speechText(p.text);
  const fp = await lib.clipFingerprint(text, voices.model, voice);
  jobs.push({ id: p.id, text, gender, voice, fp, key: lib.clipKey(fp) });
}
const present = await Promise.all(jobs.map(async (j) => (await fetch(`${lib.AUDIO_BASE}/${j.key}`, { method: "HEAD" })).ok));
const missing = jobs.filter((_, i) => !present[i]);
const bytes = missing.reduce((n, j) => n + Buffer.byteLength(j.text), 0);
console.log(`Library: ${pieces.length} pieces × 2 voices = ${jobs.length} clips · already recorded: ${jobs.length - missing.length} · missing: ${missing.length} (${bytes.toLocaleString()} bytes of text)`);
console.log(`Model ${voices.model}${voices.model.endsWith("-free") ? " (free)" : ` (≈ $${(bytes * 15 / 1e6).toFixed(2)} at $15 per million bytes)`}`);
if (flag("dry-run")) process.exit(0);

// --- record ------------------------------------------------------------------
const limit = Number(opt("limit", "600"));
const todo = missing.slice(0, limit);
const tally = { recorded: 0, skipped: 0, failed: 0, capped: 0 };
let stop = false;
let next = 0;
await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
  while (!stop && next < todo.length) {
    const j = todo[next++];
    const [{ c }] = await sql(`select audio_claim(${lit(j.fp)}, ${lit(j.text)}, ${lit(voices.model)}, ${lit(j.voice)}, ${lit(j.gender)}, 'batch', ${CAP_BYTES}) c`);
    if (c === "capped") { tally.capped++; stop = true; console.log("Daily cap reached; run again tomorrow."); break; }
    if (c !== "claimed") { tally.skipped++; continue; }
    try {
      const audio = await fish(j.text, voices.model, j.voice);
      await r2Put(j.key, audio, "audio/mpeg", "public, max-age=31536000, immutable");
      await sql(`select audio_finish(${lit(j.fp)}, true, ${lit(j.key)}, ${audio.byteLength}, null)`);
      tally.recorded++;
      console.log(`✓ ${j.gender.padEnd(6)} ${j.id.padEnd(14)} ${(audio.byteLength / 1024).toFixed(0).padStart(4)} KB  ${j.text.slice(0, 60)}`);
    } catch (e) {
      tally.failed++;
      await sql(`select audio_finish(${lit(j.fp)}, false, null, null, ${lit(e.message)})`).catch(() => {});
      console.log(`✗ ${j.gender} ${j.id}: ${e.message}`);
      if (/fish 40[123]/.test(e.message)) { stop = true; console.log("Fish refused the key or plan; stopping."); }
    }
  }
}));
console.log("Done:", tally);
