import { BOOKS } from "../data/books";
import { AUDIO_BASE } from "./clips";

export type Translation = "kjv" | "web" | "bsb";
export const TRANSLATIONS: Record<Translation, { short: string; name: string }> = {
  kjv: { short: "KJV", name: "King James Version" },
  web: { short: "WEB", name: "World English Bible" },
  bsb: { short: "BSB", name: "Berean Standard Bible" },
};

export interface Verse {
  n: number;           // verse number (1-based)
  text: string;        // with inline marks (see below)
  para: boolean;       // starts a paragraph / stanza
  poetry: boolean;     // poetic lines (\n separated)
}

// Inline marks produced by scripts/build-bible.mjs
export const ITALIC_OPEN = "⸢", ITALIC_CLOSE = "⸣";
export const JESUS_OPEN = "⸤", JESUS_CLOSE = "⸥";

export const bookName = (b: number) => BOOKS[b - 1][0];
export const chapterCount = (b: number) => BOOKS[b - 1][2];
export const isNewTestament = (b: number) => b >= 40;

/** Plain text: marks removed, poetry lines joined. For speech, copying and share cards. */
export const plain = (text: string) =>
  text.replace(/[⸢-⸥]/g, "").replace(/\n/g, " ").replace(/\s+/g, " ").trim();

export interface Segment { text: string; italic: boolean; jesus: boolean }
/** Split marked text into styled runs (newlines kept inside text). */
export function segments(text: string): Segment[] {
  const out: Segment[] = [];
  let italic = false, jesus = false, buf = "";
  const flush = () => { if (buf) out.push({ text: buf, italic, jesus }); buf = ""; };
  for (const ch of text) {
    if (ch === ITALIC_OPEN || ch === ITALIC_CLOSE || ch === JESUS_OPEN || ch === JESUS_CLOSE) {
      flush();
      if (ch === ITALIC_OPEN) italic = true;
      else if (ch === ITALIC_CLOSE) italic = false;
      else if (ch === JESUS_OPEN) jesus = true;
      else jesus = false;
    } else buf += ch;
  }
  flush();
  return out;
}

// --- Loading ----------------------------------------------------------------
type RawVerse = string | [string, number];
type RawBook = { c: RawVerse[][]; h?: Record<string, string>; a?: { id: string; readers?: string[]; r?: string[][] } };
const cache = new Map<string, Promise<RawBook>>();

function loadBook(t: Translation, b: number): Promise<RawBook> {
  const key = `${t}/${b}`;
  let p = cache.get(key);
  if (!p) {
    // From the site root, so the /bible/ and /church/ pages find it too.
    p = fetch(`/bible/${t}/${b}.json`).then((r) => {
      if (!r.ok) throw new Error(`Couldn't load ${bookName(b)} (${r.status})`);
      return r.json() as Promise<RawBook>;
    });
    p.catch(() => cache.delete(key)); // allow a retry after going back online
    cache.set(key, p);
  }
  return p;
}

/** Human narrators for a chapter (BSB), with the API's book id. */
export interface ChapterNarrators {
  bookId: string; readers: string[];
  /** A ready-made recording at our own address, instead of AO Lab's. "{voice}" = the chosen narration voice (female/male). */
  src?: string;
  /** Verse start times for `src` ({ starts: [seconds] }), for highlighting as it's read. */
  timings?: string;
}

/** The first KJV chapters recorded (the whole KJV is now recorded; the bucket's list below is the full one). */
export const KJV_RECORDED = new Set(["19:23", "43:1", "1:5"]);
/** Chapters read in the aSTARinUS voices ("book:chapter"), per translation, from the audio bucket's recorded.json. */
const recordedLists = new Map<Translation, Promise<Set<string>>>();
const builtIn = (t: Translation) => (t === "kjv" ? KJV_RECORDED : new Set<string>());
function loadRecorded(t: Translation) {
  let p = recordedLists.get(t);
  if (!p) {
    p = fetch(`${AUDIO_BASE}/bible/${t}/recorded.json`, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: string[]) => new Set([...builtIn(t), ...list]))
      .catch(() => { recordedLists.delete(t); return builtIn(t); });
    recordedLists.set(t, p);
  }
  return p;
}
/** The aSTARinUS voices (female/male, the same two for every translation), with exact verse timings. */
const ours = (t: Translation, b: number, c: number, readers: string[]): ChapterNarrators =>
  ({ bookId: String(b), readers, src: `${AUDIO_BASE}/bible/${t}/{voice}/${b}/${c}.mp3`, timings: `${AUDIO_BASE}/bible/${t}/{voice}/${b}/${c}.json` });

/** The Berean Standard Bible's human narrators (openbible.com). */
export const BSB_HUMANS = ["souer", "hays", "david"];

/** Who reads a chapter. `prefer` "henson" keeps WEB with Winfred W. Henson's human reading; a BSB narrator (souer, hays, david) keeps BSB with that human reading. */
export async function chapterNarrators(t: Translation, b: number, c: number, prefer?: string): Promise<ChapterNarrators | null> {
  // WEB: the aSTARinUS voices where recorded (being recorded now); otherwise, or if chosen,
  // Winfred W. Henson's public-domain reading (ebible.org), copied to our audio bucket.
  if (t === "web") {
    const voiced = (await loadRecorded("web")).has(`${b}:${c}`);
    if (voiced && prefer !== "henson") return ours("web", b, c, ["astarinus", "henson"]);
    return { bookId: String(b), readers: voiced ? ["henson", "astarinus"] : ["henson"], src: `${AUDIO_BASE}/bible/web/${b}/${c}.mp3` };
  }
  // KJV: read verse by verse by the aSTARinUS voices (Fish Audio), with exact verse timings.
  if (t === "kjv") return (await loadRecorded("kjv")).has(`${b}:${c}`) ? ours("kjv", b, c, ["astarinus"]) : null;
  // BSB: the aSTARinUS voices where recorded, unless a human narrator (Bob Souer, Barry Hays,
  // David) is chosen; otherwise the human narrators streamed from openbible.com.
  const a = (await loadBook(t, b)).a;
  const readers = a ? (a.readers ?? a.r?.[c - 1] ?? []) : [];
  const voiced = (await loadRecorded("bsb")).has(`${b}:${c}`);
  if (voiced && !(prefer && BSB_HUMANS.includes(prefer) && readers.includes(prefer))) return ours("bsb", b, c, ["astarinus", ...readers]);
  return a && readers.length ? { bookId: a.id, readers } : null;
}

/** A psalm's title (WEB), e.g. "A Psalm by David." */
export async function chapterHeading(t: Translation, b: number, c: number): Promise<string | null> {
  return (await loadBook(t, b)).h?.[String(c)] ?? null;
}

export async function loadChapter(t: Translation, b: number, c: number): Promise<Verse[]> {
  const chapters = (await loadBook(t, b)).c;
  return (chapters[c - 1] ?? []).map((raw, i) => {
    const [text, flags] = typeof raw === "string" ? [raw, 0] : raw;
    return { n: i + 1, text, para: (flags & 1) === 1, poetry: (flags & 2) === 2 };
  });
}

/** Every verse of a translation, book by book, for search. Reports progress 0–1. */
export async function* allVerses(t: Translation, onProgress?: (p: number) => void) {
  for (let b = 1; b <= 66; b++) {
    const chapters = (await loadBook(t, b)).c;
    onProgress?.(b / 66);
    for (let c = 0; c < chapters.length; c++) {
      for (let v = 0; v < chapters[c].length; v++) {
        const raw = chapters[c][v];
        yield { b, c: c + 1, v: v + 1, text: typeof raw === "string" ? raw : raw[0] };
      }
    }
  }
}

// --- References -------------------------------------------------------------
export interface Ref { b: number; c: number; v?: number; vEnd?: number }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIASES: Record<string, number> = {};
BOOKS.forEach(([name, short], i) => {
  ALIASES[norm(name)] = i + 1;
  ALIASES[norm(short)] = i + 1;
});
Object.assign(ALIASES, { psalm: 19, ps: 19, songofsongs: 22, song: 22, canticles: 22, revelations: 66, philemon: 57 });

/** Parse references like "Psalm 90:12", "Philippians 4:6–7", "1 Peter 5:7", "Genesis 1". */
export function parseRef(ref: string): Ref | null {
  const m = /^\s*(\d?\s*[A-Za-z][A-Za-z .]*?)\s+(\d+)(?::(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/.exec(ref);
  if (!m) return null;
  const b = ALIASES[norm(m[1])];
  if (!b) return null;
  const c = Number(m[2]);
  if (c < 1 || c > chapterCount(b)) return null;
  return { b, c, v: m[3] ? Number(m[3]) : undefined, vEnd: m[4] ? Number(m[4]) : undefined };
}

export const refLabel = (b: number, c: number, v?: number, vEnd?: number) =>
  `${bookName(b)} ${c}${v ? `:${v}${vEnd && vEnd !== v ? `–${vEnd}` : ""}` : ""}`;
