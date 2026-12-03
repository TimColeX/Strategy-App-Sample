// Records KJV chapters with the ASTARiNUS Fish Audio voices, verse by verse, and
// joins them into one MP3 per chapter with exact verse start times, so the app
// can highlight each verse as it is read. Uploads to the R2 audio bucket:
//   bible/kjv/<voice>/<book>/<chapter>.mp3   and   …/<chapter>.json  ({ starts: [seconds per verse] })
//
//   NODE_USE_ENV_PROXY=1 node scripts/record-kjv.mjs --chapters 19:23,43:1,1:5 [--voices female,male] [--model s2.1-pro-free]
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
const PUBLIC = (process.env.AUDIO_PUBLIC_BASE ?? "https://pub-40b9eff41d914c1d9469bf85148a4062.r2.dev").replace(/\/$/, "");
const bearer = (name) => ({ Authorization: `Bearer ${process.env[name] || "proxy-injected"}` });
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const GAP = 0.45; // seconds of quiet between verses

const voicesCfg = await (await fetch(`${PUBLIC}/voices.json`, { cache: "no-store" })).json();
const MODEL = arg("model", voicesCfg.model);
const VOICES = arg("voices", "female,male").split(",");
const CHAPTERS = arg("chapters", "19:23").split(",").map((s) => s.split(":").map(Number));

/** What the narrator says: no italics marks, and LORD/GOD read as words, not letters. */
const speak = (t) => t.replace(/[⸢⸣⸤⸥]/g, "").replace(/\bLORD\b/g, "Lord").replace(/\bGOD\b/g, "God").replace(/\s+/g, " ").trim();

async function fish(text, voice) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch("https://api.fish.audio/v1/tts", {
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
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/r2/buckets/${BUCKET}/objects/${key}`, {
    method: "PUT", headers: { ...bearer("CLOUDFLARE_API_TOKEN"), "Content-Type": type, "Cache-Control": "no-cache" }, body,
  });
  if (!res.ok) throw new Error(`r2 ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
const duration = async (f) => Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f])).stdout.trim());

const work = mkdtempSync(join(tmpdir(), "kjv-"));
for (const [b, c] of CHAPTERS) {
  const book = JSON.parse(readFileSync(new URL(`../public/bible/kjv/${b}.json`, import.meta.url), "utf8"));
  const verses = book.c[c - 1].map((v) => speak(typeof v === "string" ? v : v[0]));
  for (const g of VOICES) {
    const voice = voicesCfg[g];
    // Record each verse (4 at a time), as WAV-ready MP3 pieces.
    const pieces = new Array(verses.length);
    let next = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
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
    await put(`bible/kjv/${g}/${b}/${c}.mp3`, readFileSync(out), "audio/mpeg");
    await put(`bible/kjv/${g}/${b}/${c}.json`, JSON.stringify({ model: MODEL, starts: fitted }), "application/json");
    console.log(`${b}:${c} ${g}: ${verses.length} verses, ${real.toFixed(0)} s`);
  }
}
rmSync(work, { recursive: true, force: true });
