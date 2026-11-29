// Converts the public-domain KJV (1769) and World English Bible into small
// per-book JSON files in public/bible/{kjv,web}/{1..66}.json, loaded by the
// app on demand. Only data files are read from the npm packages; no package
// code is executed. Runs automatically before `npm run dev` / `npm run build`.
//
// Book file:   { "c": [ chapter, … ], "h"?: { "<chapter>": "title" }, "a"?: narrators }   chapter: [ verse, … ]
//              "h" holds Psalm titles (WEB), shown above the psalm.
// Verse:       "text"  or  ["text", flags]   flags: 1 = starts a paragraph, 2 = poetry
// Inline marks in text:  ⸢…⸣ KJV translators' italics   ⸤…⸥ words of Jesus   \n poetry line break
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));
const OUT = join(dirname(new URL(import.meta.url).pathname), "..", "public", "bible");
const ITAL = ["⸢", "⸣"], JESUS = ["⸤", "⸥"];
const PARA = 1, POETRY = 2;

const kjvDir = join(pkgDir("bible-kjv"), "dist");
const books = JSON.parse(readFileSync(join(kjvDir, "content", "books.json"), "utf8"));
if (books.length !== 66) throw new Error("expected 66 books");

const pack = (text, flags) => (flags ? [text, flags] : text);
const tidy = (s) => s.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
const assertClean = (s, where) => {
  for (const ch of [...ITAL, ...JESUS]) if (s.includes(ch)) throw new Error(`marker clash in ${where}`);
};

// --- KJV -------------------------------------------------------------------
function kjvBook(n) {
  const dir = join(kjvDir, "resources", String(n));
  const count = readdirSync(dir).filter((f) => f.endsWith(".json")).length;
  const chapters = [];
  for (let c = 1; c <= count; c++) {
    const raw = JSON.parse(readFileSync(join(dir, `${c}.json`), "utf8"));
    let nextStartsPara = true;
    chapters.push(raw.map((v, i) => {
      assertClean(v, `KJV ${n}:${c}:${i + 1}`);
      const endsPara = v.includes("<CM>");
      let t = v
        .replace(/<RF>[\s\S]*?<Rf>/g, "")            // footnotes: left out
        .replace(/<FI>([\s\S]*?)<Fi>/g, `${ITAL[0]}$1${ITAL[1]}`)
        .replace(/<FR>([\s\S]*?)<Fr>/g, `${JESUS[0]}$1${JESUS[1]}`)
        .replace(/<\/?F[Oo]>|<Fo>|<FO>/g, "")
        .replace(/<CM>/g, "");
      if (/<[A-Za-z]{2}>/.test(t)) throw new Error(`unknown KJV tag in ${n}:${c}:${i + 1}: ${t}`);
      const flags = nextStartsPara ? PARA : 0;
      nextStartsPara = endsPara;
      return pack(tidy(t), flags);
    }));
  }
  return chapters;
}

// --- WEB -------------------------------------------------------------------
const webDir = join(pkgDir("world-english-bible"), "json");
const webFile = (name) => join(webDir, `${name.toLowerCase().replace(/[^a-z0-9]/g, "")}.json`);

function webBook(name) {
  const file = webFile(name);
  if (!existsSync(file)) throw new Error(`WEB file missing for ${name}`);
  const entries = JSON.parse(readFileSync(file, "utf8"));
  const verses = new Map(); // "c:v" -> { parts: [{text, line}], flags }
  const headings = {};
  let pendingPara = true, pendingHeading = null;
  for (const e of entries) {
    if (e.type === "header") { pendingHeading = tidy(e.value); continue; }
    if (e.type === "paragraph start" || e.type === "stanza start") { pendingPara = true; continue; }
    if (e.type !== "paragraph text" && e.type !== "line text") continue;
    const key = `${e.chapterNumber}:${e.verseNumber}`;
    assertClean(e.value, `WEB ${name} ${key}`);
    if (pendingHeading) {
      if (e.verseNumber === 1) headings[e.chapterNumber] = pendingHeading;
      pendingHeading = null;
    }
    let v = verses.get(key);
    if (!v) {
      v = { c: e.chapterNumber, v: e.verseNumber, parts: [], flags: pendingPara ? PARA : 0 };
      verses.set(key, v);
    }
    pendingPara = false;
    if (e.type === "line text") v.flags |= POETRY;
    v.parts.push({ text: e.value, line: e.type === "line text" });
  }
  const chapters = [];
  for (const v of verses.values()) {
    const text = v.parts.map((p, i) => (i > 0 ? (p.line ? "\n" : " ") : "") + p.text).join("");
    (chapters[v.c - 1] ??= [])[v.v - 1] = pack(tidy(text), v.flags);
  }
  // Fill any gaps (verses absent in this edition) so indexes stay aligned.
  const out = chapters.map((ch) => Array.from(ch ?? [], (x) => x ?? ""));
  return Object.keys(headings).length ? Object.assign(out, { headings }) : out;
}

// --- BSB (Berean Standard Bible, public domain) -----------------------------
// Text and the links to its free human narration come from AO Lab's Free Use
// Bible API. Downloaded once and kept in node_modules/.cache.
const BSB_URL = "https://bible.helloao.org/api/BSB/complete.json";
const cacheDir = join(dirname(new URL(import.meta.url).pathname), "..", "node_modules", ".cache", "daystarius");
async function loadBsb() {
  const file = join(cacheDir, "bsb-complete.json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const res = await fetch(BSB_URL);
  if (!res.ok) throw new Error(`BSB download failed: ${res.status}`);
  const text = await res.text();
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(file, text);
  return JSON.parse(text);
}
const bsb = await loadBsb().catch((e) => { console.warn(`! BSB skipped (${e.message})`); return null; });

/** BSB book: verses with poetry lines, Psalm titles, and per-chapter narrators. */
function bsbBook(n) {
  const book = bsb.books[n - 1];
  const chapters = [], headings = {}, audio = { id: book.id, r: [] };
  for (const ch of book.chapters) {
    const c = ch.chapter.number;
    let pendingPara = true;
    const verses = [];
    for (const item of ch.chapter.content) {
      if (item.type === "line_break" || item.type === "heading") { pendingPara = true; continue; }
      if (item.type !== "verse") continue;
      let text = "", poetry = false, title = "";
      for (const part of item.content) {
        if (typeof part === "string") { text += (text ? " " : "") + part; continue; }
        if (!part.text) continue;                       // footnote markers
        if (part.descriptive) { title += (title ? " " : "") + part.text; continue; }
        if (part.poem) { poetry = true; text += (text ? "\n" : "") + part.text; }
        else text += (text ? " " : "") + part.text;
      }
      assertClean(text, `BSB ${n}:${c}:${item.number}`);
      if (title && item.number === 1) headings[c] = tidy(title);
      verses[item.number - 1] = pack(tidy(text), (pendingPara ? PARA : 0) | (poetry ? POETRY : 0));
      pendingPara = false;
    }
    chapters[c - 1] = Array.from(verses, (x) => x ?? "");        // verses absent from the BSB stay empty
    audio.r[c - 1] = Object.keys(ch.thisChapterAudioLinks ?? {});
  }
  // Store the narrator list once when every chapter has the same readers.
  const same = audio.r.every((r) => r.join() === audio.r[0].join());
  return Object.assign(chapters, { headings, audio: same ? { id: audio.id, readers: audio.r[0] } : audio });
}

// --- Write -----------------------------------------------------------------
let total = { kjv: 0, web: 0, bsb: 0 };
const builders = [["kjv", kjvBook], ["web", (n) => webBook(books[n - 1].name)]];
if (bsb) builders.push(["bsb", bsbBook]);
for (const [code, build] of builders) {
  mkdirSync(join(OUT, code), { recursive: true });
  for (let n = 1; n <= 66; n++) {
    const chapters = build(n);
    total[code] += chapters.reduce((s, ch) => s + ch.length, 0);
    const file = { c: [...chapters] };
    if (chapters.headings && Object.keys(chapters.headings).length) file.h = chapters.headings;
    if (chapters.audio) file.a = chapters.audio;
    writeFileSync(join(OUT, code, `${n}.json`), JSON.stringify(file));
  }
}
writeFileSync(join(OUT, "books.json"), JSON.stringify(books.map((b) => [b.name, b.chapters])));
// Verses per chapter (KJV numbering), for the reading-progress percentage. Committed; stable.
const counts = [];
for (let n = 1; n <= 66; n++) counts.push(kjvBook(n).map((ch) => ch.length));
writeFileSync(join(dirname(new URL(import.meta.url).pathname), "..", "src", "data", "verseCounts.json"), JSON.stringify(counts));
console.log(`Bible data written: KJV ${total.kjv} verses, WEB ${total.web} verses${bsb ? `, BSB ${total.bsb} verses` : ""}`);
