import { useEffect, useMemo, useRef, useState } from "react";
import { BOOKS } from "../../data/books";
import { allVerses, BSB_HUMANS, loadChapter, plain, refLabel, TRANSLATIONS, type Ref, type Translation } from "../../lib/bible";
import { HIGHLIGHTS, updateSettings, useMarks, useReaderSettings } from "../../lib/bibleStore";
import { Panel } from "../Panel";
import { IconBookmark } from "../icons";
import { VoicePicker } from "../VoicePicker";
import { NARRATOR_NAMES } from "../../lib/bibleHumanAudio";
import { bookProgress, formatPercent, isChapterDone, summary, useProgress } from "../../lib/bibleProgress";
import type { CircleMember } from "../../lib/storage";
import { BooksPlanCard } from "./PlanCards";
import { planStatus, usePlan } from "../../lib/biblePlan";

// --- Book & chapter picker ------------------------------------------------------
export function BookPicker({ current, onPick, onPlan, onClose }: { current: { b: number; c: number }; onPick: (b: number, c: number) => void; onPlan: (setup: boolean) => void; onClose: () => void }) {
  const [open, setOpen] = useState<number | null>(current.b);
  const [testament, setTestament] = useState<"old" | "new">(current.b >= 40 ? "new" : "old");
  const list = BOOKS.map((bk, i) => ({ n: i + 1, name: bk[0], chapters: bk[2] })).filter((bk) => (testament === "old" ? bk.n < 40 : bk.n >= 40));
  const openRef = useRef<HTMLLIElement>(null);
  const progress = useProgress();
  const journey = summary(progress);
  const ps = planStatus(usePlan());
  const planRunning = !!ps && !ps.finished;
  // With a plan running, open at the top so today's reading is the first thing seen.
  useEffect(() => { if (!planRunning) openRef.current?.scrollIntoView({ block: "center" }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Panel title="Books" onClose={onClose}>
      <BooksPlanCard onRead={onPick} onPlan={onPlan} />
      <div className="mb-4 rounded-2xl border border-gold/15 bg-gold/[0.04] px-4 py-3">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-slate-300">Your Bible journey</span>
          <span className="font-serif text-2xl text-[#E8D5A8] [font-variant-numeric:lining-nums]">{formatPercent(journey.percent)}</span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gold/80" style={{ width: `${Math.min(100, journey.percent)}%` }} /></div>
        <p className="mt-1.5 text-xs text-slate-500">{journey.chapters} of 1,189 chapters read or heard</p>
      </div>
      <div className="mb-4 flex gap-2">
        {(["old", "new"] as const).map((t) => (
          <button key={t} onClick={() => setTestament(t)} className={`chip ${testament === t ? "chip-on" : ""}`}>
            {t === "old" ? "Old Testament" : "New Testament"}
          </button>
        ))}
      </div>
      <ul className="divide-y divide-white/5">
        {list.map((bk) => (
          <li key={bk.n} ref={bk.n === open ? openRef : undefined}>
            <button onClick={() => setOpen(open === bk.n ? null : bk.n)} aria-expanded={open === bk.n}
              className={`flex w-full items-center justify-between py-3 text-left ${bk.n === current.b ? "text-gold" : "text-slate-100"}`}>
              <span>{bk.name}</span>
              {(() => { const p = bookProgress(bk.n, progress); return (
                <span className={`text-xs tabular-nums ${p.done === p.total ? "text-gold" : "text-slate-500"}`}>
                  {p.done > 0 ? `${p.done}/${p.total}${p.done === p.total ? " ✦" : ""}` : p.total}
                </span>
              ); })()}
            </button>
            {open === bk.n && (
              <div className="grid grid-cols-6 gap-2 pb-4">
                {Array.from({ length: bk.chapters }, (_, i) => i + 1).map((c) => (
                  <button key={c} onClick={() => onPick(bk.n, c)} aria-label={`Chapter ${c}${isChapterDone(bk.n, c) ? ", completed" : ""}`}
                    className={`relative rounded-xl py-2.5 text-sm tabular-nums ${bk.n === current.b && c === current.c ? "bg-gold/20 text-gold" : isChapterDone(bk.n, c) ? "bg-gold/[0.08] text-[#E8D5A8]" : "bg-white/[0.04] text-slate-200"}`}>
                    {c}
                    {isChapterDone(bk.n, c) && <span aria-hidden className="absolute right-1.5 top-1 h-1 w-1 rounded-full bg-gold" />}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// --- Search ---------------------------------------------------------------------
type Hit = { b: number; c: number; v: number; text: string };
const index = new Map<Translation, Promise<Hit[]>>();

function buildIndex(t: Translation, onProgress: (p: number) => void) {
  let p = index.get(t);
  if (!p) {
    p = (async () => {
      const out: Hit[] = [];
      for await (const v of allVerses(t, onProgress)) out.push({ ...v, text: plain(v.text) });
      return out;
    })();
    p.catch(() => index.delete(t));
    index.set(t, p);
  } else onProgress(1);
  return p;
}

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'");

export function SearchSheet({ translation, onPick, onClose }: { translation: Translation; onPick: (r: Ref) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [progress, setProgress] = useState(0);
  const [verses, setVerses] = useState<Hit[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    buildIndex(translation, setProgress).then(setVerses).catch(() => setFailed(true));
  }, [translation]);

  const results = useMemo(() => {
    const query = fold(q.trim());
    if (!verses || query.replace(/"/g, "").length < 3) return null;
    const phrase = /^".+"$/.test(query) ? query.slice(1, -1) : null;
    const words = phrase ? [] : query.split(/\s+/).filter(Boolean);
    // Verses containing the exact words in order come first, then verses with all the words.
    const exact = phrase ?? query;
    const first: Hit[] = [], rest: Hit[] = [];
    for (const v of verses) {
      const t = fold(v.text);
      if (t.includes(exact)) first.push(v);
      else if (!phrase && words.every((w) => t.includes(w))) rest.push(v);
    }
    const all = first.concat(rest);
    return { hits: all.slice(0, 150), total: all.length, terms: phrase ? [phrase] : words };
  }, [q, verses]);

  return (
    <Panel title={`Search ${TRANSLATIONS[translation].short}`} onClose={onClose}>
      <input autoFocus className="field" type="search" placeholder='Words, or "an exact phrase"' value={q}
        onChange={(e) => setQ(e.target.value)} aria-label="Search the Bible" />
      {!verses && !failed && (
        <div className="mt-4">
          <div className="h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-gold/70 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          <p className="mt-2 text-xs text-slate-500">Preparing the whole Bible for search… (only the first time)</p>
        </div>
      )}
      {failed && <p className="mt-4 text-sm text-amber">Search needs a connection the first time. Please try again online.</p>}
      {results && (
        <>
          <p className="mb-2 mt-4 text-xs text-slate-500">
            {results.total === 0 ? "No verses found." : `${results.total.toLocaleString()} verse${results.total === 1 ? "" : "s"}${results.total > results.hits.length ? `, showing the first ${results.hits.length}` : ""}`}
          </p>
          <ul className="divide-y divide-white/5">
            {results.hits.map((h) => (
              <li key={`${h.b}:${h.c}:${h.v}`}>
                <button onClick={() => onPick({ b: h.b, c: h.c, v: h.v })} className="w-full py-3 text-left">
                  <span className="block text-xs font-medium tracking-wide text-gold">{refLabel(h.b, h.c, h.v)}</span>
                  <span className="font-reading mt-0.5 block text-[15px] leading-snug text-slate-200"><Marked text={h.text} terms={results.terms} /></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

function Marked({ text, terms }: { text: string; terms: string[] }) {
  const f = fold(text);
  const ranges: [number, number][] = [];
  for (const t of terms) {
    let i = f.indexOf(t);
    while (t && i !== -1) { ranges.push([i, i + t.length]); i = f.indexOf(t, i + t.length); }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = [];
  let pos = 0;
  ranges.forEach(([a, b], k) => {
    if (a < pos) return;
    out.push(text.slice(pos, a), <mark key={k} className="rounded bg-gold/25 px-0.5 text-star">{text.slice(a, b)}</mark>);
    pos = b;
  });
  out.push(text.slice(pos));
  return <>{out}</>;
}

// --- Highlights & bookmarks ---------------------------------------------------------
export function SavedSheet({ translation, onPick, onClose }: { translation: Translation; onPick: (r: Ref) => void; onClose: () => void }) {
  const marks = useMarks();
  const [filter, setFilter] = useState<"all" | "highlights" | "bookmarks">("all");
  const [texts, setTexts] = useState<Record<string, string>>({});
  const entries = Object.entries(marks)
    .filter(([, m]) => (filter === "all" ? true : filter === "highlights" ? !!m.h : !!m.bm))
    .sort((a, b) => b[1].at - a[1].at);

  useEffect(() => {
    let alive = true;
    (async () => {
      const found: Record<string, string> = {};
      for (const [key] of entries.slice(0, 60)) {
        const [b, c, v] = key.split(":").map(Number);
        const ch = await loadChapter(translation, b, c).catch(() => null);
        found[key] = ch ? plain(ch[v - 1]?.text ?? "") : "";
      }
      if (alive) setTexts(found);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [translation, Object.keys(marks).join("|")]);

  return (
    <Panel title="Saved" onClose={onClose}>
      <div className="mb-4 flex gap-2">
        {(["all", "highlights", "bookmarks"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`chip capitalize ${filter === f ? "chip-on" : ""}`}>{f}</button>
        ))}
      </div>
      {entries.length === 0 && (
        <p className="py-8 text-center text-sm leading-relaxed text-slate-400">
          Tap any verse while reading to highlight it or bookmark it. Your saved verses will appear here.
        </p>
      )}
      <ul className="divide-y divide-white/5">
        {entries.map(([key, m]) => {
          const [b, c, v] = key.split(":").map(Number);
          const dot = m.h ? HIGHLIGHTS.find((h) => h.key === m.h)?.dot : undefined;
          return (
            <li key={key}>
              <button onClick={() => onPick({ b, c, v })} className="flex w-full items-start gap-3 py-3 text-left">
                <span className="mt-1 flex w-4 shrink-0 justify-center">
                  {dot ? <span className="h-3 w-3 rounded-full" style={{ background: dot }} /> : <IconBookmark width={14} height={14} className="text-gold" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-medium tracking-wide text-gold">{refLabel(b, c, v)}{m.h && m.bm ? " · bookmarked" : ""}</span>
                  <span className="font-reading mt-0.5 line-clamp-2 block text-[15px] leading-snug text-slate-200">{texts[key] ?? "…"}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// --- Text & listening settings -------------------------------------------------------
export function TextSettingsSheet({ onClose }: { onClose: () => void }) {
  const s = useReaderSettings();
  return (
    <Panel title="Reading & listening" onClose={onClose}>
      <div className="space-y-6">
        <div>
          <span className="label">Text size</span>
          <div className="flex items-center gap-3">
            <button onClick={() => updateSettings({ size: Math.max(0, s.size - 1) })} aria-label="Smaller text" className="btn-ghost px-4 py-2 text-sm">A−</button>
            <div className="flex flex-1 justify-between px-1">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className={`h-2 w-2 rounded-full ${i <= s.size ? "bg-gold" : "bg-white/15"}`} />
              ))}
            </div>
            <button onClick={() => updateSettings({ size: Math.min(5, s.size + 1) })} aria-label="Larger text" className="btn-ghost px-4 py-2 text-lg">A+</button>
          </div>
          <p className="font-reading mt-3 rounded-xl bg-white/[0.03] px-4 py-3 text-slate-200" style={{ fontSize: [17, 18.5, 20, 21.5, 23, 25][s.size], lineHeight: s.spacious ? 1.95 : 1.72 }}>
            The LORD is my shepherd; I shall not want.
          </p>
        </div>
        <Row label="Spacious lines" hint="More room between lines." on={s.spacious} onClick={() => updateSettings({ spacious: !s.spacious })} />
        <Row label="Words of Jesus in colour" hint="A soft rose tint, like a red-letter Bible (KJV)." on={s.jesusColour} onClick={() => updateSettings({ jesusColour: !s.jesusColour })} />
        <div>
          <span className="label">Listening speed</span>
          <div className="grid grid-cols-4 gap-2">
            {[0.9, 1, 1.15, 1.3].map((r, i) => (
              <button key={r} onClick={() => updateSettings({ rate: r })} className={`chip justify-center py-2 ${Math.abs(s.rate - r) < 0.01 ? "chip-on" : ""}`}>
                {["Slower", "Natural", "Brisk", "Fast"][i]}
              </button>
            ))}
          </div>
        </div>
        <Row label="Keep listening" hint="Carry on to the next chapter, to the end of the book, even with the screen locked." on={s.continuous} onClick={() => updateSettings({ continuous: !s.continuous })} />
        <div>
          <span className="label">Narrator</span>
          {s.t === "bsb" ? (
            <div className="grid grid-cols-2 gap-2">
              {["astarinus", "souer", "hays", "david"].map((r) => {
                const on = r === "astarinus" ? !BSB_HUMANS.includes(s.reader) : s.reader === r;
                return <button key={r} onClick={() => updateSettings({ narrator: "human", reader: r })} aria-pressed={on}
                  className={`chip justify-center py-2 ${on ? "chip-on" : ""}`}>{NARRATOR_NAMES[r]}</button>;
              })}
            </div>
          ) : s.t === "web" ? (
            <div className="grid grid-cols-2 gap-2">
              {["astarinus", "henson"].map((r) => {
                const on = r === "henson" ? s.reader === "henson" : s.reader !== "henson";
                return <button key={r} onClick={() => updateSettings({ narrator: "human", reader: r })} aria-pressed={on}
                  className={`chip justify-center py-2 ${on ? "chip-on" : ""}`}>{r === "henson" ? "Winfred W. Henson" : "aSTARinUS voice"}</button>;
              })}
            </div>
          ) : (
            <p className="text-[14px] text-slate-200">The aSTARinUS voice</p>
          )}
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            {s.t === "kjv"
              ? "The whole King James Bible, read in the aSTARinUS voice, with each verse lit as it's read. Choose a female or male voice below."
              : s.t === "web"
                ? (s.reader === "henson"
                  ? "A human reading of the World English Bible, from a public-domain recording (ebible.org)."
                  : "The World English Bible in the aSTARinUS voice (female or male below), with each verse lit as it's read. Chapters still being recorded play Winfred W. Henson's reading.")
                : (BSB_HUMANS.includes(s.reader)
                  ? "A human narrator reads the Berean Standard Bible, streamed free from openbible.com."
                  : "The Berean Standard Bible in the aSTARinUS voice (female or male below), with each verse lit as it's read. Chapters still being recorded play a human narrator.")}
          </p>
        </div>
        <VoicePicker />
        <p className="text-xs leading-relaxed text-slate-500">
          King James Version (1769), World English Bible and Berean Standard Bible, all in the public domain.
        </p>
      </div>
    </Panel>
  );
}

function Row({ label, hint, on, onClick }: { label: string; hint: string; on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} role="switch" aria-checked={on} className="flex w-full items-center justify-between gap-4 text-left">
      <span>
        <span className="block text-slate-100">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-gold/80" : "bg-white/10"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-star transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

// --- Send a verse to someone in the Circle of Blessings ---------------------------------
export function SendSheet({ members, reference, onPick, onClose }: {
  members: CircleMember[]; reference: string; onPick: (m: CircleMember | null) => void; onClose: () => void;
}) {
  return (
    <Panel title="Send this verse" onClose={onClose}>
      <p className="mb-4 text-sm text-slate-400">Send {reference} as a card with your stars behind it.</p>
      <ul className="space-y-2">
        {members.map((m) => (
          <li key={m.id}>
            <button onClick={() => onPick(m)} className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left">
              <span className="min-w-0">
                <span className="block truncate text-slate-100">{m.name}</span>
                {m.relation && <span className="block text-xs text-slate-500">{m.relation}</span>}
              </span>
              <span aria-hidden className="text-gold">›</span>
            </button>
          </li>
        ))}
      </ul>
      {members.length === 0 && (
        <p className="rounded-2xl bg-white/[0.03] px-4 py-3 text-sm text-slate-400">Add family and friends in the Circle tab to send them verses by name.</p>
      )}
      <button onClick={() => onPick(null)} className="btn-ghost mt-3 w-full">Someone else</button>
    </Panel>
  );
}
