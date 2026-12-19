import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { bookName, chapterCount, chapterHeading, chapterNarrators, loadChapter, plain, refLabel, segments, TRANSLATIONS, type ChapterNarrators, type Ref, type Translation, type Verse } from "../../lib/bible";
import { chapterVerseCount, formatPercent, isChapterDone, markChapter, summary, useProgress } from "../../lib/bibleProgress";
import { planWants, usePlan } from "../../lib/biblePlan";
import { ChapterPlanCard, usePlanChapter } from "./PlanCards";
import type { CircleMember } from "../../lib/storage";
import { DayBadge } from "../DayBadge";
import { getSettings, HIGHLIGHTS, setMarks, updateSettings, useMarks, useReaderSettings, verseKey, type HighlightKey } from "../../lib/bibleStore";
import { pauseBible, playBible, readChapterHuman, setReadingRate } from "../../lib/bibleHumanAudio";
import { ambient } from "../../lib/ambient";
import { interrupt as interruptSong, onSongStart } from "../../lib/songs";
import {
  IconBookmark, IconChevronDown, IconChevronLeft, IconChevronRight, IconClose, IconCopy, IconHeadphones,
  IconCircle, IconPause, IconPlay, IconSearch, IconShare, IconText,
} from "../icons";
import { BookPicker, SavedSheet, SearchSheet, SendSheet, TextSettingsSheet } from "./BibleSheets";
import { ScrollCards } from "./ScrollCards";
import { BibleSiteLink } from "./BibleSiteLink";

const SIZES = [17, 18.5, 20, 21.5, 23, 25];

type Sheet = "books" | "search" | "saved" | "text" | "send" | null;

export function BibleView({ active, nav, onShareImage, onSendVerse, onPlan, onHome, flash, dayNumber, circle }: {
  /** Scroll → "That's enough for today": back to the home screen. */
  onHome?: () => void;
  active: boolean;
  /** Open the reading plan (true = straight to choosing one). */
  onPlan: (setup: boolean) => void;
  dayNumber: number;
  circle: CircleMember[];
  /** Send a verse card to someone in the Circle of Blessings (null = choose in the share sheet). */
  onSendVerse: (member: CircleMember | null, text: string, reference: string, translation: string) => void;
  /** Open a passage (e.g. from the home card). The nonce makes repeat taps work. */
  nav: { ref: Ref; nonce: number } | null;
  onShareImage: (text: string, reference: string, translation: string) => void;
  flash: (msg: string) => void;
}) {
  const s = useReaderSettings();
  const plan = usePlan();
  const planCh = usePlanChapter(s.b, s.c);
  const marks = useMarks();
  const [verses, setVerses] = useState<Verse[] | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [reading, setReading] = useState<number | null>(null);
  /** Paused part-way (from here, the lock screen, headphones or a call): Play carries on. */
  const [paused, setPaused] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [glow, setGlow] = useState<{ from: number; to: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stopReading = useRef<(() => void) | null>(null);
  const pendingVerse = useRef<number | null>(null);
  const listening = useRef(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [heading, setHeading] = useState<string | null>(null);
  const [narrators, setNarrators] = useState<ChapterNarrators | null>(null);
  const progress = useProgress();
  const journey = useMemo(() => summary(progress), [progress]);
  const chapterDone = !!progress[`${s.b}:${s.c}`];
  /** A gold star lifts off the page when a chapter is completed here (it flies home to today's star). */
  const [rise, setRise] = useState(0);
  const quiet = useReducedMotion();
  const doneRef = useRef({ k: "", done: false });
  useEffect(() => {
    const k = `${s.b}:${s.c}`, prev = doneRef.current;
    doneRef.current = { k, done: chapterDone };
    if (prev.k === k && !prev.done && chapterDone && active && !quiet) setRise((n) => n + 1);
  }, [chapterDone, s.b, s.c, active, quiet]);
  const endRef = useRef<HTMLDivElement>(null);
  const openedAt = useRef(0);
  /** Scroll the text area (never the whole screen) so a verse sits in the middle. */
  const scrollToVerse = (n: number, smooth = false) => {
    const box = scroller.current;
    const el = box?.querySelector<HTMLElement>(`[data-v="${n}"]`);
    if (!box || !el) return false;
    const card = el.closest<HTMLElement>("[data-card]");
    if (card) { box.scrollTo({ top: card.offsetTop, behavior: smooth ? "smooth" : "auto" }); return true; }
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 2 + el.offsetHeight / 2;
    box.scrollTo({ top: Math.max(0, top), behavior: smooth ? "smooth" : "auto" });
    return true;
  };

  // --- Navigation -------------------------------------------------------------
  const go = (b: number, c: number, verse?: number, vEnd?: number) => {
    if (!listening.current) stop();
    setSelected([]);
    pendingVerse.current = verse ?? null;
    if (verse) setGlow({ from: verse, to: vEnd ?? verse });
    updateSettings({ b, c });
  };
  useEffect(() => {
    if (nav) go(nav.ref.b, nav.ref.c, nav.ref.v, nav.ref.vEnd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav?.nonce]);

  const prev = s.c > 1 ? { b: s.b, c: s.c - 1 } : s.b > 1 ? { b: s.b - 1, c: chapterCount(s.b - 1) } : null;
  const next = s.c < chapterCount(s.b) ? { b: s.b, c: s.c + 1 } : s.b < 66 ? { b: s.b + 1, c: 1 } : null;

  // --- Load chapter -------------------------------------------------------------
  useEffect(() => {
    let alive = true;
    setVerses(null);
    setError("");
    setHeading(null);
    chapterHeading(s.t, s.b, s.c).then((h) => alive && setHeading(h)).catch(() => {});
    loadChapter(s.t, s.b, s.c)
      .then((v) => {
        if (!alive) return;
        setVerses(v);
        openedAt.current = performance.now();
        requestAnimationFrame(() => {
          const target = pendingVerse.current;
          pendingVerse.current = null;
          if (!(target && scrollToVerse(target))) scroller.current?.scrollTo({ top: 0 });
        });
      })
      .catch(() => alive && setError("This chapter couldn't load. Check your connection and try again."));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.t, s.b, s.c, reloadKey]);
  // Who reads it (WEB: the aSTARinUS voices or Winfred W. Henson, as chosen).
  useEffect(() => {
    let alive = true;
    chapterNarrators(s.t, s.b, s.c, s.reader).then((n) => alive && setNarrators(n)).catch(() => alive && setNarrators(null));
    return () => { alive = false; };
  }, [s.t, s.b, s.c, s.reader, reloadKey]);

  // A chapter counts as read once its end has been reached and a fair reading time has
  // passed since it opened (about a second per verse, between 8 and 45 seconds). Once the
  // end is reached the count carries on even if the person scrolls back up; while it runs,
  // `counting` lets the page show it.
  const [counting, setCounting] = useState<{ k: string; until: number } | null>(null);
  useEffect(() => {
    setCounting(null);
    const el = endRef.current, box = scroller.current;
    if (!el || !box || !verses || !active || (isChapterDone(s.b, s.c) && !planWants(s.b, s.c))) return;
    const need = Math.min(45, Math.max(8, chapterVerseCount(s.b, s.c))) * 1000;
    const k = `${s.b}:${s.c}`;
    let timer = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || timer) return;
      io.disconnect();
      const wait = Math.max(0, need - (performance.now() - openedAt.current));
      if (wait > 600) setCounting({ k, until: Date.now() + wait });
      timer = window.setTimeout(() => { setCounting(null); markChapter(s.b, s.c, "read"); }, wait);
    }, { root: box, threshold: 0.6 });
    io.observe(el);
    return () => { clearTimeout(timer); io.disconnect(); };
  }, [verses, active, s.b, s.c, plan, s.scroll]);
  const countingHere = counting && counting.k === `${s.b}:${s.c}` ? counting : null;

  useEffect(() => {
    if (!glow) return;
    const id = setTimeout(() => setGlow(null), 2600);
    return () => clearTimeout(id);
  }, [glow]);

  // --- Listening ----------------------------------------------------------------
  // Starting a song from the Songs tab ends the chapter being read aloud.
  useEffect(() => onSongStart(() => {
    if (!stopReading.current) return;
    stopReading.current(); stopReading.current = null; setReading(null); ambient.duck(false);
  }), []);
  function stop() {
    setPaused(false);
    stopReading.current?.();
    stopReading.current = null;
    setReading(null);
    ambient.duck(false);
  }
  /** The next chapter's recording, looked up while this one plays, so it can start the moment this ends. */
  const upNext = useRef<{ k: string; rec: ChapterNarrators | null | undefined }>({ k: "", rec: undefined });
  /** The chapter after this one in the same book (listening stops at the end of a book). */
  const nextInBook = (b: number, c: number) => (c < chapterCount(b) ? { b, c: c + 1 } : null);
  /** Plays the chapter's recording (WEB, BSB, and the recorded KJV chapters); there is no phone voice. */
  function start(from: number, list = verses, rec = narrators) {
    if (!list?.length) return;
    if (!rec) { flash("The recording couldn't be reached. Check your connection and try again."); return; }
    play({ b: s.b, c: s.c }, rec, from);
  }
  /** Reads one chapter aloud, then carries on through the book. Works with the screen locked:
   *  nothing here waits for the page to draw, and the next chapter starts on the same player. */
  function play(at: { b: number; c: number }, rec: ChapterNarrators, from = 1, fresh = false) {
    const set = getSettings();
    stopReading.current?.();
    ambient.duck(true);
    interruptSong(); // a song pauses while the chapter is read aloud
    const fromVerse = rec.timings ? from : 1; // without timings a recording starts at the top
    const after = nextInBook(at.b, at.c);
    const k = after ? `${set.t}:${set.reader}:${after.b}:${after.c}` : "";
    if (after && upNext.current.k !== k) {
      upNext.current = { k, rec: undefined };
      chapterNarrators(set.t, after.b, after.c, set.reader).then((r) => { if (upNext.current.k === k) upNext.current.rec = r; }).catch(() => { if (upNext.current.k === k) upNext.current.rec = null; });
    }
    const jump = (to: { b: number; c: number } | null, r: ChapterNarrators | null | undefined) => {
      if (!to || !r) return false;
      listening.current = true; // keep the player going while the page moves to the chapter
      go(to.b, to.c);
      listening.current = false;
      play(to, r);
      return true;
    };
    const finished = () => {
      stopReading.current = null;
      if (fromVerse === 1) markChapter(at.b, at.c, "listened"); // heard from the start to the end
      const nx = upNext.current;
      if (getSettings().continuous && after && nx.k === k) {
        if (jump(after, nx.rec)) return;
        if (nx.rec === undefined) { // still looking it up: carry on as soon as it's known
          void chapterNarrators(set.t, after.b, after.c, set.reader).then((r) => { if (!jump(after, r)) end(); }).catch(end);
          return;
        }
      }
      end();
    };
    const end = () => { release(); stopReading.current = null; setPaused(false); setReading(null); ambient.duck(false); };
    const reader = rec.readers.includes(set.reader) ? set.reader : rec.readers[0];
    const release = readChapterHuman({
      bookId: rec.bookId, c: at.c, reader, rate: set.rate, src: rec.src, timings: rec.timings, from: fromVerse, fresh,
      verseLengths: loadChapter(set.t, at.b, at.c).then((vs) => vs.map((v) => v.text.length)),
      title: `${bookName(at.b)} ${at.c}`,
      onVerse: (n) => { setReading(n); if (!getSettings().scroll) scrollToVerse(n, true); }, // Scroll mode follows with Hands-free
      onDone: finished,
      onPlayState: (playing, forBlessing) => {
        setPaused(!playing);
        if (playing) { interruptSong(); ambient.duck(true); }
        else if (!forBlessing) ambient.duck(false); // the music comes back while paused (a blessing keeps it low itself)
      },
      onFail: () => { stop(); flash("The recording couldn't play just now. Check your connection and try again."); },
      onNext: after ? () => { const nx = upNext.current; if (nx.k === k) jump(after, nx.rec); } : undefined,
      onPrev: () => play(at, rec, 1, true), // back to the start of this chapter
      upNext: () => (getSettings().continuous && upNext.current.k === k ? upNext.current.rec : null),
    });
    stopReading.current = release;
    setPaused(false);
    setReading(0); // playing, with no verse highlighted until timings say so
    if (from > 1 && fromVerse === 1) flash("Playing from the start of the chapter");
  }
  useEffect(() => () => stopReading.current?.(), []);
  useEffect(() => { setReadingRate(s.rate); }, [s.rate]); // speed changes apply to the chapter already playing

  // --- Selection actions ------------------------------------------------------------
  const keys = selected.map((v) => verseKey(s.b, s.c, v));
  const selectionRef = useMemo(() => {
    if (!selected.length) return "";
    const sorted = [...selected].sort((a, b) => a - b);
    const contiguous = sorted.every((v, i) => i === 0 || v === sorted[i - 1] + 1);
    return contiguous ? refLabel(s.b, s.c, sorted[0], sorted[sorted.length - 1]) : `${bookName(s.b)} ${s.c}:${sorted.join(", ")}`;
  }, [selected, s.b, s.c]);
  const selectionText = () =>
    [...selected].sort((a, b) => a - b).map((n) => plain(verses?.find((v) => v.n === n)?.text ?? "")).join(" ");
  const allBookmarked = keys.length > 0 && keys.every((k) => marks[k]?.bm);

  const toggle = (n: number) => setSelected((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));
  const highlight = (h: HighlightKey | null) => { setMarks(keys, h ? { h } : "clear-highlight"); setSelected([]); };
  const bookmark = () => { setMarks(keys, { bm: !allBookmarked }); flash(allBookmarked ? "Bookmark removed" : "Bookmarked"); setSelected([]); };
  const copy = async () => {
    const text = `“${selectionText()}” ${selectionRef} (${TRANSLATIONS[s.t].short})`;
    try { await navigator.clipboard.writeText(text); flash("Copied"); } catch { flash("Couldn't copy on this device"); }
    setSelected([]);
  };
  const share = () => { onShareImage(selectionText(), selectionRef, TRANSLATIONS[s.t].short); setSelected([]); };
  const listenFrom = () => { const first = Math.min(...selected); setSelected([]); start(first); };
  const send = () => setSheet("send");

  // --- Layout blocks: prose paragraphs and poetry stanzas --------------------------
  const blocks = useMemo(() => {
    const out: { poetry: boolean; verses: Verse[] }[] = [];
    for (const v of verses ?? []) {
      const last = out[out.length - 1];
      if (!last || v.para || last.poetry !== v.poetry) out.push({ poetry: v.poetry, verses: [v] });
      else last.verses.push(v);
    }
    return out;
  }, [verses]);

  const size = SIZES[s.size] ?? 20;

  return (
    <section aria-label="Bible" className="tab-page absolute inset-0 z-20 flex flex-col overflow-hidden" style={{ display: active ? undefined : "none" }}>
      {/* Top bar */}
      <header className="glass-soft z-10 mx-3 mt-[max(0.6rem,var(--sat))] grid grid-cols-[1fr_auto_1fr] items-center gap-1 rounded-[22px] px-2 py-1.5">
        <div className="flex">
          <button className="icon-btn p-2" aria-label="Search the Bible" onClick={() => setSheet("search")}><IconSearch width={20} height={20} /></button>
        </div>
        <button onClick={() => setSheet("books")} className="flex min-w-0 items-center gap-1 rounded-full px-3 py-1.5 text-[16px] font-medium text-slate-100">
          <span className="truncate">{bookName(s.b)} {s.c}</span>
          <IconChevronDown width={16} height={16} className="shrink-0 text-gold" />
        </button>
        <div className="flex justify-end">
          <button className="icon-btn p-2" aria-label="Highlights and bookmarks" onClick={() => setSheet("saved")}><IconBookmark width={20} height={20} /></button>
          <button className="icon-btn p-2" aria-label="Text and listening settings" onClick={() => setSheet("text")}><IconText width={20} height={20} /></button>
        </div>
      </header>

      {/* Translation on the left, Read the chapter as a page or Scroll it a passage at a time on the right */}
      <div className="z-10 mx-3 mt-2 flex items-center justify-between gap-2">
        <div role="group" aria-label="Translation" className="flex rounded-full bg-white/[0.05] p-0.5 text-[12px] font-semibold tracking-[0.08em]">
          {(Object.keys(TRANSLATIONS) as Translation[]).map((t) => (
            <button key={t} onClick={() => { stop(); updateSettings({ t }); }} aria-pressed={s.t === t}
              className={`rounded-full px-3 py-1.5 transition ${s.t === t ? "bg-gold/20 text-gold" : "text-slate-400"}`}>
              {TRANSLATIONS[t].short}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Reading style" className="flex rounded-full bg-white/[0.05] p-0.5 text-[12px] font-semibold tracking-[0.06em]">
          {([[false, "Read"], [true, "Scroll"]] as const).map(([on, label]) => (
            <button key={label} aria-pressed={s.scroll === on} onClick={() => { if (s.scroll !== on) { setSelected([]); updateSettings({ scroll: on }); } }}
              className={`rounded-full px-4 py-1.5 transition ${s.scroll === on ? "bg-gold/20 text-gold" : "text-slate-400"}`}>{label}</button>
          ))}
        </div>
      </div>

      {s.scroll ? (
        <ScrollCards boxRef={scroller} endRef={endRef} active={active} verses={verses} error={error} onRetry={() => setReloadKey((k) => k + 1)}
          b={s.b} c={s.c} t={s.t} jesusColour={s.jesusColour} handsFree={s.handsFree}
          reading={reading} paused={paused} hasAudio={!!narrators || reading !== null}
          onListen={(from) => start(from)} onPause={pauseBible} onResume={playBible}
          onShareImage={onShareImage} onSend={(nums) => { setSelected(nums); setSheet("send"); }} flash={flash}
          chapterDone={chapterDone} counting={!!countingHere}
          planCard={planCh ? <ChapterPlanCard info={planCh} here={[s.b, s.c]} countingUntil={countingHere?.until ?? null} onGo={(b, c) => go(b, c)} onPlan={() => onPlan(false)} /> : null}
          next={next} onNext={() => next && go(next.b, next.c)}
          onEnough={() => { stop(); flash("Well read. See you tomorrow ✦"); onHome?.(); }} />
      ) : (<>
      {/* Chapter text */}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <article className="mx-auto max-w-[38rem] px-6 pb-[calc(var(--tabbar)+7rem)] pt-8"
          style={{ fontSize: size, lineHeight: s.spacious ? 1.95 : 1.72 }}>
          <div className="mb-6 flex justify-center"><DayBadge day={dayNumber} /></div>
          <p className="text-center text-[11px] font-medium uppercase tracking-[0.32em] text-gold/80">{bookName(s.b)}</p>
          <p className={`${heading ? "mb-3" : "mb-6"} text-center font-serif text-[56px] font-medium leading-none text-star/90 [font-variant-numeric:lining-nums]`}>{s.c}</p>
          {heading && (
            <p className="mx-auto mb-6 max-w-[28rem] text-center font-sans text-[12px] uppercase leading-relaxed tracking-[0.14em] text-slate-400">{heading}</p>
          )}

          {error && (
            <div className="rounded-2xl bg-white/[0.04] p-5 text-center text-[15px] text-slate-300">
              {error}
              <button onClick={() => setReloadKey((k) => k + 1)} className="btn-ghost mt-4 w-full">Try again</button>
            </div>
          )}
          {!verses && !error && <div className="mx-auto mt-10 h-1 w-24 animate-pulse rounded-full bg-gold/30" />}

          <div className="font-reading text-slate-100">
            {blocks.map((blk, i) => (
              <p key={i} className={blk.poetry ? "mb-4 pl-6" : "mb-4 indent-0"}>
                {blk.verses.map((v) => {
                  const m = marks[verseKey(s.b, s.c, v.n)];
                  const hl = m?.h ? HIGHLIGHTS.find((h) => h.key === m.h)?.css : undefined;
                  const isSel = selected.includes(v.n);
                  const isRead = reading === v.n;
                  const isGlow = glow && v.n >= glow.from && v.n <= glow.to;
                  return (
                    <Fragment key={v.n}>
                      <span data-v={v.n} onClick={() => toggle(v.n)}
                        className={`verse cursor-pointer rounded-[4px] transition-colors duration-300 ${blk.poetry ? "-indent-6 block whitespace-pre-line" : ""} ${isSel ? "underline decoration-gold/80 decoration-dotted decoration-2 underline-offset-[5px]" : ""} ${isRead || isGlow ? "verse-glow" : ""}`}
                        style={hl ? { backgroundColor: hl } : undefined}>
                        <sup className="mr-1 select-none font-sans text-[0.58em] font-semibold text-gold/85">
                          {v.n}{m?.bm && <span aria-label="bookmarked" className="ml-0.5 text-gold">▾</span>}
                        </sup>
                        {segments(v.text).map((seg, j) => (
                          <span key={j} className={`${seg.italic ? "italic text-slate-300" : ""} ${seg.jesus && s.jesusColour ? "text-[#F2BBA6]" : ""}`}>{seg.text}</span>
                        ))}
                      </span>
                      {!blk.poetry && " "}
                    </Fragment>
                  );
                })}
              </p>
            ))}
          </div>

          <div ref={endRef} aria-hidden className="h-px" />
          {verses && (
            <div className="mt-10 space-y-4 text-center">
              <div className="relative">
                <p className={`font-sans text-[12px] transition-opacity duration-700 ${chapterDone ? "text-gold/90 opacity-100" : countingHere && !planCh ? "text-slate-400 opacity-100" : "opacity-0"}`}>
                  {chapterDone || !countingHere || planCh ? <>✦ Chapter complete · {formatPercent(journey.percent)} of the Bible</> : "Counting this chapter…"}
                </p>
                <AnimatePresence>
                  {rise > 0 && (
                    <motion.span key={rise} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -ml-[8px] -mt-[8px] h-4 w-4 rounded-full bg-[#FFF3D6] shadow-[0_0_20px_8px_rgba(245,176,65,0.6)]"
                      initial={{ y: 0, opacity: 0, scale: 0.4 }} animate={{ y: -220, opacity: [0, 1, 1, 0], scale: [0.4, 1.1, 1, 0.6] }}
                      transition={{ duration: 1.9, ease: [0.4, 0, 0.6, 1], times: [0, 0.15, 0.7, 1] }}
                      onAnimationComplete={() => setRise(0)} />
                  )}
                </AnimatePresence>
              </div>
              {planCh && <ChapterPlanCard info={planCh} here={[s.b, s.c]} countingUntil={countingHere?.until ?? null} onGo={(b, c) => go(b, c)} onPlan={() => onPlan(false)} />}
              {next && !planCh?.next && (
                <button onClick={() => go(next.b, next.c)} className="btn-ghost w-full">
                  Continue to {bookName(next.b)} {next.c}
                </button>
              )}
              <BibleSiteLink b={s.b} c={s.c} t={s.t} className="font-sans" />
              <p className="font-sans text-[11px] text-slate-500">{TRANSLATIONS[s.t].name} · public domain</p>
            </div>
          )}
        </article>
      </div>

      {/* A soft fade so the controls always sit on calm ground. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[calc(var(--tabbar)+6.5rem)] bg-gradient-to-t from-[#07090F] via-[#07090F]/80 to-transparent" />
      {/* Bottom controls: chapter player, or actions for selected verses */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--tabbar)+0.5rem)] z-10 px-4">
        <AnimatePresence mode="wait" initial={false}>
          {selected.length === 0 ? (
            <motion.div key="player" className="pointer-events-auto mx-auto flex max-w-xs items-center justify-between"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>
              <button disabled={!prev} onClick={() => prev && go(prev.b, prev.c)} aria-label="Previous chapter"
                className="glass-soft grid h-12 w-12 place-items-center rounded-full text-slate-200 disabled:opacity-30">
                <IconChevronLeft />
              </button>
              {narrators || reading !== null ? (
                <button onClick={() => (reading === null ? start(1) : paused ? playBible() : pauseBible())}
                  aria-label={reading === null ? "Listen to this chapter" : paused ? "Carry on listening" : "Pause listening"}
                  className="glass-soft grid h-16 w-16 place-items-center rounded-full text-[#E8D5A8]">
                  {reading !== null && !paused ? <IconPause width={22} height={22} /> : <IconPlay width={24} height={24} />}
                </button>
              ) : <span aria-hidden className="h-16 w-16" />}
              <button disabled={!next} onClick={() => next && go(next.b, next.c)} aria-label="Next chapter"
                className="glass-soft grid h-12 w-12 place-items-center rounded-full text-slate-200 disabled:opacity-30">
                <IconChevronRight />
              </button>
            </motion.div>
          ) : (
            <motion.div key="actions" className="glass-soft glass-solid pointer-events-auto mx-auto max-w-md rounded-[24px] p-3"
              initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }}>
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="truncate text-[13px] font-medium text-slate-200">{selectionRef}</p>
                <button onClick={() => setSelected([])} aria-label="Clear selection" className="-mr-1 rounded-full p-1.5 text-slate-400"><IconClose width={18} height={18} /></button>
              </div>
              <div className="mt-2 flex items-center gap-2 px-1">
                {HIGHLIGHTS.map((h) => (
                  <button key={h.key} onClick={() => highlight(h.key)} aria-label={`Highlight ${h.label}`}
                    className="h-8 w-8 rounded-full border border-white/20" style={{ background: h.dot }} />
                ))}
                <button onClick={() => highlight(null)} aria-label="Remove highlight"
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/20 text-slate-400"><IconClose width={14} height={14} /></button>
              </div>
              <div className={`mt-3 grid ${narrators ? "grid-cols-5" : "grid-cols-4"} gap-1 text-[11px] text-slate-300`}>
                <Action label={allBookmarked ? "Unmark" : "Bookmark"} onClick={bookmark}><IconBookmark width={20} height={20} /></Action>
                <Action label="Copy" onClick={copy}><IconCopy width={20} height={20} /></Action>
                <Action label="Share" onClick={share}><IconShare width={20} height={20} /></Action>
                <Action label="Send" onClick={send}><IconCircle width={20} height={20} /></Action>
                {narrators && <Action label="Listen" onClick={listenFrom}><IconHeadphones width={20} height={20} /></Action>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      </>)}

      <AnimatePresence>
        {sheet === "books" && <BookPicker key="b" current={{ b: s.b, c: s.c }} onPick={(b, c) => { setSheet(null); go(b, c); }} onPlan={(setup) => { setSheet(null); onPlan(setup); }} onClose={() => setSheet(null)} />}
        {sheet === "search" && <SearchSheet key="s" translation={s.t} onPick={(r) => { setSheet(null); go(r.b, r.c, r.v); }} onClose={() => setSheet(null)} />}
        {sheet === "saved" && <SavedSheet key="m" translation={s.t} onPick={(r) => { setSheet(null); go(r.b, r.c, r.v); }} onClose={() => setSheet(null)} />}
        {sheet === "text" && <TextSettingsSheet key="t" onClose={() => setSheet(null)} />}
        {sheet === "send" && (
          <SendSheet key="send" members={circle} reference={selectionRef}
            onPick={(member) => { onSendVerse(member, selectionText(), selectionRef, TRANSLATIONS[s.t].short); setSheet(null); setSelected([]); }}
            onClose={() => { setSheet(null); if (s.scroll) setSelected([]); }} />
        )}
      </AnimatePresence>
    </section>
  );
}

function Action({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1 rounded-2xl py-2 hover:bg-white/[0.05]">
      <span className="text-[#E8D5A8]">{children}</span>
      {label}
    </button>
  );
}
