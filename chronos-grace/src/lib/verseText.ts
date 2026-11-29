import { loadChapter, parseRef, plain, type Translation } from "./bible";

/** The plain text of a reference such as "Psalm 23:1-3", or null if it can't be found. */
export async function loadVerseText(ref: string, translation: Translation): Promise<string | null> {
  const r = parseRef(ref);
  if (!r?.v) return null;
  const vs = await loadChapter(translation, r.b, r.c);
  const end = r.vEnd ?? r.v;
  const text = vs.filter((v) => v.n >= r.v! && v.n <= end).map((v) => plain(v.text)).join(" ");
  return text || null;
}
