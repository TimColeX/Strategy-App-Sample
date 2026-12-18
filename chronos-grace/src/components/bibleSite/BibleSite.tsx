import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BOOKS } from "../../data/books";
import { bookName, chapterCount, chapterNarrators, loadChapter, parseRef, plain, refLabel, segments, TRANSLATIONS, type ChapterNarrators, type Translation, type Verse } from "../../lib/bible";
import { chapterTime, pauseBible, playBible, readChapterHuman } from "../../lib/bibleHumanAudio";
import { cardFontSize, cardFor, makeCards } from "../../lib/scrollCards";
import { bookProgress, formatPercent, markChapter, summary, useProgress } from "../../lib/bibleProgress";
import { ChapterDone, ReadingStar, StarSheet } from "./ReadingStar";
import { ambient } from "../../lib/ambient";
import { useAmbient } from "../../lib/useAmbient";
import { setVoiceGender, useVoiceGender } from "../../lib/voice";
import { COMPANY, MONTHLY_AMOUNTS, monthlyLink, portalLink, TIP_AMOUNTS, tipLink } from "../../lib/monetization";

/**
 * astarinus.com/bible/: only the Bible. Three screens (Scroll, Listen, Set up) in white,
 * grey and black, with the aSTARinUS soundtrack softly underneath. No sign-in: the place
 * you're reading and your choices are remembered on this phone.
 */
type Tab = "scroll" | "listen" | "setup";
type Size = 0 | 1 | 2;
interface Saved { t: Translation; b: number; c: number; card: number; size: Size; night?: boolean; /** WEB/BSB read by a human narrator (Winfred W. Henson / Bob Souer) instead of the aSTARinUS voices. */ human?: boolean }

const KEY = "astarinus-bible:place";
const START: Saved = { t: "kjv", b: 43, c: 1, card: 0, size: 1 };
const SIZES = [0.86, 1, 1.18];

/** A shared link (?ref=John 3:16) opens at that verse; the address is then tidied. */
function sharedRef(): { b: number; c: number; v?: number; t?: Translation } | null {
  const qs = new URLSearchParams(location.search), q = qs.get("ref");
  if (!q) return null;
  history.replaceState(null, "", location.pathname + location.hash);
  // ?t= comes with links from the app's Bible tab, so the same translation opens.
  const t = qs.get("t") as Translation | null;
  const r = parseRef(q);
  return r && { ...r, t: t && t in TRANSLATIONS ? t : undefined };
}
const shared = sharedRef();

const HL_KEY = "astarinus-bible:highlights";
function loadHighlights(): Set<string> {
  try { const v = JSON.parse(localStorage.getItem(HL_KEY) ?? "[]"); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); }
}

function load(): Saved {
  if (shared) { const was = loadSaved(); return { ...was, b: shared.b, c: shared.c, t: shared.t ?? was.t, card: 0 }; }
  return loadSaved();
}
function loadSaved(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && TRANSLATIONS[v.t as Translation] && v.b >= 1 && v.b <= 66 && v.c >= 1 && v.c <= chapterCount(v.b)) return { ...START, ...v };
  } catch { /* fresh start */ }
  return START;
}
const save = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const nextInBook = (b: number, c: number) => (c < chapterCount(b) ? { b, c: c + 1 } : null);

export function BibleSite() {
  const [s, setS] = useState<Saved>(load);
  const [tab, setTab] = useState<Tab>("scroll");
  const [verses, setVerses] = useState<Verse[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picker, setPicker] = useState(false);
  const sound = useAmbient();
  // Day (white) or Night (black): the colour tokens swap in bibleSite.css; the phone's bar colour follows.
  useEffect(() => {
    const theme = s.night ? "night" : "day";
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", s.night ? "#000000" : "#FFFFFF");
    try { localStorage.setItem("astarinus-bible:theme", theme); } catch { /* private mode */ }
  }, [s.night]);

  // Listening: which chapter is playing, the verse being read, paused or not, and how far through.
  const [rec, setRec] = useState<ChapterNarrators | null | undefined>(undefined);
  const [reading, setReading] = useState<{ b: number; c: number; verse: number; paused: boolean } | null>(null);
  const [time, setTime] = useState({ at: 0, total: 0 });
  const stopRef = useRef<(() => void) | null>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<number | null>(shared?.v ?? null);
  const [hl, setHl] = useState<Set<string>>(loadHighlights);
  const [gift, setGift] = useState(false);

  const update = useCallback((patch: Partial<Saved>) => setS((cur) => { const n = { ...cur, ...patch }; save(n); return n; }), []);


  useEffect(() => {
    let alive = true;
    setVerses(null); setFailed(false); setRec(undefined);
    loadChapter(s.t, s.b, s.c).then((v) => alive && setVerses(v)).catch(() => alive && setFailed(true));
    chapterNarrators(s.t, s.b, s.c, s.human ? (s.t === "web" ? "henson" : "souer") : undefined).then((r) => alive && setRec(r)).catch(() => alive && setRec(null));
    return () => { alive = false; };
  }, [s.t, s.b, s.c, s.human]);

  const cards = useMemo(() => (verses ? makeCards(verses) : []), [verses]);

  // Reading counts like the app's: a chapter is read once its last card has been on screen a few seconds,
  // or heard once its recording finishes. Kept in the same on-phone record the app uses (lib/bibleProgress).
  const done = useProgress();
  const total = cards.length;
  useEffect(() => {
    if (!total || s.card < total - 1 || done[`${s.b}:${s.c}`]?.r) return;
    const t = setTimeout(() => markChapter(s.b, s.c, "read"), 4000);
    return () => clearTimeout(t);
  }, [s.card, total, s.b, s.c, done]);
  // The reading star: jumps in the corner whenever a chapter counts, and on the last card while reading
  // (not while listening, which carries straight on) it shows the end-of-chapter moment.
  const chapters = Object.keys(done).length;
  const [starSheet, setStarSheet] = useState(false);
  const [jump, setJump] = useState(0);
  const [celebrate, setCelebrate] = useState<{ title: string; before: number; book: string | null } | null>(null);
  const seen = useRef({ key: "", done: false });
  useEffect(() => {
    const key = `${s.b}:${s.c}`, now = !!done[key];
    if (seen.current.key !== key) { seen.current = { key, done: now }; setCelebrate(null); return; }
    if (now && !seen.current.done) {
      seen.current.done = true;
      setJump((n) => n + 1);
      if (tab === "scroll" && !reading) {
        const bp = bookProgress(s.b, done);
        setCelebrate({ title: `${bookName(s.b)} ${s.c}`, before: chapters - 1, book: bp.done === bp.total ? bookName(s.b) : null });
      }
    }
  }, [done, s.b, s.c, tab, reading, chapters]);
  const pendingCard = pending && cards.length ? Math.max(0, cardFor(cards, pending)) : null;
  useEffect(() => { if (pendingCard !== null) { update({ card: pendingCard }); setPending(null); } }, [pendingCard, update]);

  function toggleHighlight(vs: number[]) {
    setHl((cur) => {
      const keys = vs.map((v) => `${s.b}:${s.c}:${v}`);
      const all = keys.every((k) => cur.has(k));
      const n = new Set(cur);
      keys.forEach((k) => (all ? n.delete(k) : n.add(k)));
      try { localStorage.setItem(HL_KEY, JSON.stringify([...n])); } catch { /* private mode */ }
      return n;
    });
  }
  async function share(k: ReturnType<typeof makeCards>[number]) {
    const ref = refLabel(s.b, s.c, k.from, k.to);
    const text = `“${k.verses.map((v) => plain(v.text)).join(" ")}” ${ref} (${TRANSLATIONS[s.t].short})`;
    const url = `https://astarinus.com/bible/?ref=${encodeURIComponent(ref)}`;
    try {
      if (navigator.share) { await navigator.share({ title: ref, text, url }); return; }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setNote("Copied. Paste it anywhere to share.");
    } catch { /* closed the share menu */ }
  }

  // How far through the chapter, four times a second while it's being read.
  useEffect(() => {
    if (!reading) { setTime({ at: 0, total: 0 }); return; }
    const id = setInterval(() => setTime(chapterTime()), 250);
    return () => clearInterval(id);
  }, [reading]);

  useEffect(() => { if (!note) return; const id = setTimeout(() => setNote(""), 3200); return () => clearTimeout(id); }, [note]);

  function stop() {
    stopRef.current?.(); stopRef.current = null;
    setReading(null); ambient.duck(false);
  }
  useEffect(() => () => stopRef.current?.(), []);

  /** Read a chapter aloud, then carry on through the book (the page follows along). */
  function play(at: { b: number; c: number }, r: ChapterNarrators, fresh = false) {
    stopRef.current?.();
    ambient.duck(true);
    const after = nextInBook(at.b, at.c);
    let upNext: ChapterNarrators | null | undefined;
    if (after) chapterNarrators(s.t, after.b, after.c, s.human ? (s.t === "web" ? "henson" : "souer") : undefined).then((x) => { upNext = x; }).catch(() => { upNext = null; });
    const end = () => { stopRef.current = null; setReading(null); ambient.duck(false); };
    const release = readChapterHuman({
      bookId: r.bookId, c: at.c, reader: r.readers[0], rate: 1, src: r.src, timings: r.timings, fresh,
      title: `${bookName(at.b)} ${at.c}`,
      onVerse: (n) => setReading((cur) => (cur ? { ...cur, verse: n } : cur)),
      onDone: () => {
        markChapter(at.b, at.c, "listened");
        if (after && upNext) { update({ b: after.b, c: after.c, card: 0 }); play(after, upNext, true); }
        else end();
      },
      onPlayState: (playing) => {
        setReading((cur) => (cur ? { ...cur, paused: !playing } : cur));
        ambient.duck(playing);
      },
      onFail: () => { stop(); setNote("The reading couldn't play just now. Check your connection and try again."); },
      upNext: () => upNext,
    });
    stopRef.current = release;
    setReading({ b: at.b, c: at.c, verse: 0, paused: false });
  }

  /** The Listen ring: start, pause or carry on. */
  function tapListen() {
    if (reading && reading.b === s.b && reading.c === s.c) { if (reading.paused) playBible(); else pauseBible(); return; }
    if (rec === undefined) return; // still finding the recording
    if (!rec) { setNote("The recording couldn't be reached. Check your connection and try again."); return; }
    play({ b: s.b, c: s.c }, rec);
  }

  function goTo(b: number, c: number) {
    if (reading && (reading.b !== b || reading.c !== c)) stop();
    update({ b, c, card: 0 });
    setPicker(false);
  }

  // While it's read aloud, the Scroll cards follow the verse being read.
  const follow = reading && reading.b === s.b && reading.c === s.c && reading.verse > 0 ? cardFor(cards, reading.verse) : -1;

  const here = reading && reading.b === s.b && reading.c === s.c ? reading : null;
  const after = nextInBook(s.b, s.c);
  // After the end-of-chapter moment, "Next" carries on into the next book when a book is finished.
  const onward = after ?? (s.b < 66 ? { b: s.b + 1, c: 1 } : null);

  return (
    <div className="bs">
      <header className="bs-top">
        <span className="bs-mark">a<b>STAR</b>inUS <i>Bible</i></span>
        <button className="bs-chap" onClick={() => setPicker(true)} aria-label={`${bookName(s.b)} ${s.c}. Choose a chapter`}>
          {bookName(s.b)} {s.c}
          <svg viewBox="0 0 12 12" aria-hidden><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {tab === "setup"
          ? <button className="bs-lab bs-g" onClick={() => setTab("scroll")}>Done</button>
          : <button className="bs-corner" onClick={() => setStarSheet(true)} aria-label="Your reading star"><ReadingStar chapters={chapters} size={34} jump={jump} /></button>}
      </header>

      <main className="bs-main">
        {tab === "scroll" && (
          <Scroll key={`${s.t}:${s.b}:${s.c}`} cards={cards} failed={failed} size={SIZES[s.size]} start={pendingCard ?? s.card} follow={follow}
            isLit={(v) => hl.has(`${s.b}:${s.c}:${v}`)} onHighlight={toggleHighlight} onShare={share} onSupport={() => setGift(true)}
            onCard={(card) => update({ card })} chapterDone={!!done[`${s.b}:${s.c}`]}
            next={after ? `${bookName(after.b)} ${after.c}` : null} onNext={() => after && goTo(after.b, after.c)}
          />
        )}
        {tab === "listen" && (
          <Listen title={`${bookName(s.b)} ${s.c}`} verses={verses} here={here} time={time} rec={rec} onTap={tapListen} />
        )}
        {tab === "setup" && <Setup s={s} update={(p) => { if ((p.t && p.t !== s.t) || (p.human !== undefined && !!p.human !== !!s.human)) stop(); update(p); }} sound={sound} />}
      </main>

      <nav className="bs-tabs" aria-label="Screens">
        {(["scroll", "listen", "setup"] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? "on" : ""} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>
            {t === "setup" ? "Set up" : t === "scroll" ? "Scroll" : "Listen"}
          </button>
        ))}
      </nav>

      {note && <div className="bs-note" role="status">{note}</div>}
      {gift && <GiftSheet onClose={() => setGift(false)} />}
      {starSheet && <StarSheet chapters={chapters} onClose={() => setStarSheet(false)} />}
      {celebrate && tab === "scroll" && (
        <ChapterDone title={celebrate.title} chapters={chapters} before={celebrate.before} book={celebrate.book} next={onward ? `${bookName(onward.b)} ${onward.c}` : null}
          onNext={() => { setCelebrate(null); if (onward) goTo(onward.b, onward.c); }} onClose={() => setCelebrate(null)} />
      )}
      {picker && <Picker b={s.b} c={s.c} onPick={goTo} onClose={() => setPicker(false)} />}
    </div>
  );
}

// --- Scroll -------------------------------------------------------------------------

function Scroll({ cards, failed, size, start, follow, onCard, next, onNext, chapterDone, isLit, onHighlight, onShare, onSupport }: {
  chapterDone: boolean;
  cards: ReturnType<typeof makeCards>; failed: boolean; size: number; start: number; follow: number;
  onCard: (i: number) => void; next: string | null; onNext: () => void;
  isLit: (v: number) => boolean; onHighlight: (vs: number[]) => void;
  onShare: (k: ReturnType<typeof makeCards>[number]) => void; onSupport: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState(0);
  const placed = useRef(false);
  const cardRef = useRef(0);
  cardRef.current = card;

  // The cards move by our own swipe, not the page's scroll: the cards follow the finger exactly, and on
  // letting go they glide to the next card in one eased motion (about 0.42 s), so nothing jitters.
  // `pos` is where we are (0 = first card in the middle, 1.5 = halfway between the second and third).
  const pos = useRef(0);
  const heights = useRef<number[]>([]);
  const anim = useRef(0);
  const n = cards.length;

  // Depth: the card in the middle is sharp; the ones above and below peek out, smaller, washed out and blurred.
  const depth = useCallback(() => {
    const el = box.current;
    if (!el || !el.clientHeight) return;
    const at = pos.current;
    const secs = el.querySelectorAll<HTMLElement>(".bs-card");
    const hs = heights.current;
    const hOf = (i: number) => hs[Math.max(0, Math.min(hs.length - 1, i))] ?? 0;
    const lo = Math.floor(at), f = at - lo;
    const hc = hOf(lo) * (1 - f) + hOf(lo + 1) * f; // the card in the middle (blended mid-swipe)
    const PEEK = 40; // how much of the cards above and below shows past the middle card's edge
    secs.forEach((sec, i) => {
      const body = sec.querySelector<HTMLElement>(".bs-body");
      if (!body) return;
      const d = i - at, a = Math.abs(d);
      if (a > 2.2) { body.style.cssText = "visibility:hidden"; return; }
      const h = hOf(i);
      const D = Math.max(hc * 0.25, hc / 2 + PEEK - 0.42 * h); // a neighbour's centre, from the middle card's centre
      const shown = Math.sign(d) * (a <= 1 ? D * a : D + (a - 1) * 24); // further cards tuck in behind
      const scale = 1 - 0.16 * Math.min(a, 1.5);
      const sm = Math.min(1, Math.max(0, (a - 0.3) / 0.7));
      const blur = sm * sm * (3 - 2 * sm) * 4 + Math.max(0, a - 1) * 3;
      body.style.cssText = `transform:translate3d(0,${shown.toFixed(2)}px,0) scale(${scale.toFixed(4)});`
        + `filter:${blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : "none"};opacity:${a <= 1 ? 1 : Math.max(0, 1 - (a - 1) / 0.5).toFixed(3)};`
        + `--fade:${Math.min(0.55, 0.42 * a).toFixed(3)};`
        + `z-index:${10 - Math.round(a * 3)};pointer-events:${a < 0.5 ? "auto" : "none"}`;
    });
  }, []);
  // Card heights, measured once (not on every frame).
  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return;
    heights.current = [...el.querySelectorAll<HTMLElement>(".bs-card")].map((sec) => sec.querySelector<HTMLElement>(".bs-body")?.offsetHeight ?? 0);
    depth();
  }, [depth]);

  const settle = useCallback((i: number) => {
    if (i !== cardRef.current) { setCard(i); onCard(i); }
  }, [onCard]);
  /** Glide to card `i` (or jump there with `instant`). */
  const glide = useCallback((i: number, instant = false) => {
    cancelAnimationFrame(anim.current);
    const to = Math.max(0, Math.min(Math.max(0, n - 1), i));
    settle(to);
    const from = pos.current;
    if (instant || Math.abs(to - from) < 0.001 || matchMedia("(prefers-reduced-motion: reduce)").matches) { pos.current = to; depth(); return; }
    const t0 = performance.now(), dur = 420 + Math.min(260, Math.abs(to - from - 1) * 120);
    const ease = (t: number) => 1 - Math.pow(1 - t, 4); // fast start, long soft landing
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      pos.current = from + (to - from) * ease(t);
      depth();
      if (t < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, [n, depth, settle]);
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  // Back where you were reading, once the cards are ready.
  useEffect(() => {
    if (placed.current || !cards.length || !box.current) return;
    placed.current = true;
    const i = Math.min(start, cards.length - 1);
    pos.current = i;
    setCard(i);
    measure();
  }, [cards, start, measure]);

  // A long passage in large text: shrink that card's text until the card fits the screen.
  useLayoutEffect(() => {
    const fit = () => {
      box.current?.querySelectorAll<HTMLElement>(".bs-card").forEach((card) => {
        const v = card.querySelector<HTMLElement>(".bs-verse");
        if (!v) return;
        v.style.fontSize = v.dataset.size + "px";
        for (let px = Number(v.dataset.size), n = 0; card.scrollHeight > card.clientHeight + 1 && px > 14 && n < 30; n++) v.style.fontSize = `${(px -= 0.5)}px`;
      });
      measure();
    };
    fit();
    window.addEventListener("resize", fit);
    void document.fonts?.ready.then(fit);
    return () => window.removeEventListener("resize", fit);
  }, [cards, size, measure]);

  // Hands-free: the cards follow the reading aloud.
  useEffect(() => {
    if (follow < 0) return;
    glide(follow);
  }, [follow, glide]);

  // The swipe: follow the finger, then on letting go glide one card on (or back), by distance or speed.
  const drag = useRef<{ id: number; y: number; from: number; live: boolean; last: number; t: number; v: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { id: e.pointerId, y: e.clientY, from: pos.current, live: false, last: e.clientY, t: performance.now(), v: 0 };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const g = drag.current, el = box.current;
    if (!g || g.id !== e.pointerId || !el) return;
    const dy = e.clientY - g.y;
    if (!g.live) {
      if (Math.abs(dy) < 8) return;
      g.live = true;
      cancelAnimationFrame(anim.current);
      g.from = pos.current; g.y = e.clientY;
      el.setPointerCapture(e.pointerId);
      el.classList.add("dragging");
      return;
    }
    const now = performance.now(), dt = Math.max(1, now - g.t);
    g.v = 0.75 * ((e.clientY - g.last) / dt) + 0.25 * g.v; // px per ms, smoothed
    g.last = e.clientY; g.t = now;
    let p = g.from - dy / (el.clientHeight * 0.55);
    if (p < 0) p = -Math.min(0.25, -p * 0.35); // a little give at either end
    if (p > n - 1) p = n - 1 + Math.min(0.25, (p - (n - 1)) * 0.35);
    pos.current = p;
    depth();
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const g = drag.current;
    drag.current = null;
    box.current?.classList.remove("dragging");
    if (!g || !g.live) return;
    const base = Math.round(g.from), moved = pos.current - g.from;
    const fast = Math.abs(g.v) > 0.35 && Math.abs(moved) > 0.06; // a flick (not just a twitch)
    let to = base;
    if (moved > 0.15 || (fast && g.v < 0)) to = base + 1;
    else if (moved < -0.15 || (fast && g.v > 0)) to = base - 1;
    glide(to);
    void e;
  };
  // Mouse wheel and trackpad: one card per gesture.
  const wheel = useRef({ acc: 0, until: 0 });
  const onWheel = (e: React.WheelEvent) => {
    const w = wheel.current, now = performance.now();
    if (now < w.until) return;
    w.acc += e.deltaY;
    if (Math.abs(w.acc) > 40) { glide(cardRef.current + Math.sign(w.acc)); w.acc = 0; w.until = now + 450; }
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (["ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); glide(cardRef.current + 1); }
    if (["ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); glide(cardRef.current - 1); }
  };

  const total = cards.length;
  return (
    <>
      <div className="bs-prog"><i style={{ width: total ? `${((card + 1) / total) * 100}%` : 0 }} /></div>
      <div className="bs-meta">
        <span className="bs-lab bs-g">{total ? `Card ${card + 1} of ${total}` : " "}</span>
        <span className="bs-lab bs-g">{card < total - 1 ? "Swipe up" : chapterDone ? "Read ✓" : " "}</span>
      </div>
      <div className="bs-cards" ref={box} tabIndex={0} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onWheel={onWheel} onKeyDown={onKey}>
        {failed && <div className="bs-card"><p className="bs-empty">This chapter couldn't load. Check your connection and try again.</p></div>}
        {!failed && !total && <div className="bs-card"><p className="bs-empty">Opening…</p></div>}
        {cards.map((k, i) => (
          <section key={k.from} className="bs-card" aria-label={`Verses ${k.from} to ${k.to}`}>
            <div className="bs-body">
              <div className={`bs-verse ${k.verses[0].poetry ? "poetry" : ""}`} data-size={cardFontSize(k.chars) * 1.06 * size} style={{ fontSize: `${cardFontSize(k.chars) * 1.06 * size}px` }}>
                {k.verses.map((v) => (
                  <Fragment key={v.n}>
                    <sup>{v.n}</sup>
                    <span className={isLit(v.n) ? "bs-hl" : undefined}>{segments(v.text).map((g, j) => (g.italic ? <em key={j}>{g.text}</em> : <Fragment key={j}>{g.text}</Fragment>))}</span>{" "}
                  </Fragment>
                ))}
              </div>
              <span className="bs-lab bs-ref">{k.from === k.to ? `Verse ${k.from}` : `Verses ${k.from}–${k.to}`}</span>
              {i === total - 1 && next && <button className="bs-next" onClick={onNext}>Next · {next} ›</button>}
            </div>
          </section>
        ))}
      </div>
        {cards[card] && (() => {
          const k = cards[card];
          const lit = k.verses.every((v) => isLit(v.n));
          return (
            <div className="bs-acts">
              <button className={lit ? "on" : ""} aria-pressed={lit} onClick={() => onHighlight(k.verses.map((v) => v.n))}>
                <svg viewBox="0 0 24 24" aria-hidden><path d="M12 3l1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8z" fill={lit ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
                {lit ? "Highlighted" : "Highlight"}
              </button>
              <button onClick={() => onShare(k)}>
                <svg viewBox="0 0 24 24" aria-hidden><path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 001 1h12a1 1 0 001-1v-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Share
              </button>
              <button onClick={onSupport}>
                <svg viewBox="0 0 24 24" aria-hidden><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>
                Support
              </button>
            </div>
          );
        })()}
    </>
  );
}

// --- Listen -------------------------------------------------------------------------

const R = 146, C = 2 * Math.PI * R;

function Listen({ title, verses, here, time, rec, onTap }: {
  title: string; verses: Verse[] | null; here: { verse: number; paused: boolean } | null;
  time: { at: number; total: number }; rec: ChapterNarrators | null | undefined; onTap: () => void;
}) {
  const progress = here && time.total ? Math.min(1, time.at / time.total) : 0;
  const n = verses?.length ?? 0;
  const now = here && here.verse > 0 ? verses?.find((v) => v.n === here.verse) : undefined;
  const sub = here
    ? [here.verse > 0 && n ? `Verse ${here.verse} of ${n}` : null, time.total ? clock(time.at) : null].filter(Boolean).join(" · ") || "Starting…"
    : n ? `${title} · ${n} verses` : title;
  const hint = rec === null ? "Check your connection" : !here ? "Tap to listen" : here.paused ? "Tap to carry on" : "Tap to pause";
  return (
    <div className="bs-listen">
      <button className="bs-ringbtn" onClick={onTap} aria-label={hint}>
        <svg className="bs-ring" viewBox="0 0 300 300" aria-hidden>
          <circle cx="150" cy="150" r={R} fill="none" stroke="var(--g3)" strokeWidth="1.5" />
          <g className={`bs-spin ${here && !here.paused ? "go" : ""}`}>
            {here && <circle cx="150" cy="150" r={R} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round"
              strokeDasharray={`${Math.max(progress * C, here ? 2 : 0)} ${C}`} transform="rotate(-90 150 150)" style={{ transition: "stroke-dasharray .25s linear" }} />}
          </g>
        </svg>
        <span className="bs-lab bs-g bs-hint">{hint}</span>
        <span className="bs-big">Listen</span>
        <span className="bs-subl">{sub}</span>
      </button>
      <div className="bs-now">
        <span className="bs-lab bs-g">{now ? "Now reading" : here ? title : " "}</span>
        {now && <p>“{plain(now.text)}”</p>}
      </div>
    </div>
  );
}

// --- Set up -------------------------------------------------------------------------

function Journey() {
  const done = useProgress();
  const j = summary(done);
  return (
    <>
      <span className="bs-lab bs-g">Your reading</span>
      <p className="bs-journey"><b>{formatPercent(j.percent)}</b> of the Bible · {j.chapters} {j.chapters === 1 ? "chapter" : "chapters"}</p>
    </>
  );
}

function Setup({ s, update, sound }: { s: Saved; update: (p: Partial<Saved>) => void; sound: ReturnType<typeof useAmbient> }) {
  const voice = useVoiceGender();
  return (
    <div className="bs-setup">
      <h1 className="bs-h1">Set up</h1>
      <span className="bs-lab bs-g">Translation</span>
      <div className="bs-seg">
        {(Object.keys(TRANSLATIONS) as Translation[]).map((t) => (
          <button key={t} className={s.t === t ? "on" : ""} aria-pressed={s.t === t} onClick={() => update({ t, card: 0 })}>{TRANSLATIONS[t].short}</button>
        ))}
      </div>
      <span className="bs-lab bs-g">Text size</span>
      <div className="bs-seg">
        {([0, 1, 2] as Size[]).map((z) => (
          <button key={z} className={s.size === z ? "on" : ""} aria-pressed={s.size === z} aria-label={["Smaller", "Normal", "Larger"][z]} style={{ fontSize: [13, 16, 20][z] }} onClick={() => update({ size: z })}>A</button>
        ))}
      </div>
      <span className="bs-lab bs-g">Colours</span>
      <div className="bs-seg">
        {([false, true] as const).map((n) => (
          <button key={String(n)} className={!!s.night === n ? "on" : ""} aria-pressed={!!s.night === n} onClick={() => update({ night: n })}>{n ? "Night" : "Day"}</button>
        ))}
      </div>
      {(
        <>
          <span className="bs-lab bs-g">Reading voice</span>
          <div className="bs-seg">
            {(["female", "male"] as const).map((g) => {
              const on = voice === g && !(s.t !== "kjv" && s.human);
              return <button key={g} className={on ? "on" : ""} aria-pressed={on} onClick={() => { setVoiceGender(g); update({ human: false }); }}>{g === "female" ? "Female" : "Male"}</button>;
            })}
            {s.t !== "kjv" && <button className={s.human ? "on" : ""} aria-pressed={!!s.human} onClick={() => update({ human: true })}>Human</button>}
          </div>
        </>
      )}
      <span className="bs-lab bs-g">Soundtrack</span>
      <div className="bs-list">
        {[{ on: true, name: "aSTARinUS soundtrack", sub: "Soft music underneath, lower while the voice reads" }, { on: false, name: "Silence", sub: "No soundtrack" }].map((o) => (
          <button key={o.name} className="bs-row" role="radio" aria-checked={sound.enabled === o.on} onClick={() => sound.setEnabled(o.on)} disabled={o.on && !sound.available}>
            <span><span className="bs-row-n">{o.name}</span><small>{o.sub}</small></span>
            <span className={`bs-dot ${sound.enabled === o.on ? "on" : ""}`} />
          </button>
        ))}
      </div>
      <Journey />
      <p className="bs-foot">Your place and choices are kept on this phone. <a href="/">Open the full aSTARinUS app ›</a></p>
    </div>
  );
}

// --- Choose a chapter ---------------------------------------------------------------

function Picker({ b, c, onPick, onClose }: { b: number; c: number; onPick: (b: number, c: number) => void; onClose: () => void }) {
  const [book, setBook] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const done = useProgress();
  useEffect(() => { list.current?.querySelector<HTMLElement>(".cur")?.scrollIntoView({ block: "center" }); }, []);
  return (
    <div className="bs-sheet" role="dialog" aria-label="Choose a chapter">
      <div className="bs-sheet-top">
        {book ? <button className="bs-lab" onClick={() => setBook(null)}>‹ Books</button> : <span className="bs-lab bs-g">Choose a book</span>}
        <button className="bs-x" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 16 16"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      </div>
      {book ? (
        <div key="chapters" className="bs-chapters">
          <div className="bs-bookhead"><h2 className="bs-h1">{bookName(book)}</h2><span className="bs-count">{bookProgress(book, done).done}/{chapterCount(book)}</span></div>
          <div className="bs-grid">
            {Array.from({ length: chapterCount(book) }, (_, i) => i + 1).map((n) => (
              <button key={n} className={`${book === b && n === c ? "on" : ""} ${done[`${book}:${n}`] ? "read" : ""}`} aria-label={done[`${book}:${n}`] ? `${n}, read` : String(n)} onClick={() => onPick(book, n)}>{n}</button>
            ))}
          </div>
        </div>
      ) : (
        <div key="books" className="bs-books" ref={list}>
          {BOOKS.map(([name], i) => (
            <Fragment key={name}>
              {(i === 0 || i === 39) && <span className="bs-lab bs-g bs-testament">{i === 0 ? "Old Testament" : "New Testament"}</span>}
              <button className={i + 1 === b ? "cur" : ""} onClick={() => (chapterCount(i + 1) === 1 ? onPick(i + 1, 1) : setBook(i + 1))}>
                {name}{(() => { const p = bookProgress(i + 1, done); return p.done ? <span className="bs-count">{p.done === p.total ? "✓" : `${p.done}/${p.total}`}</span> : null; })()}
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Support aSTARinUS --------------------------------------------------------------

function GiftSheet({ onClose }: { onClose: () => void }) {
  const [monthly, setMonthly] = useState(true); // as in the app: Monthly first and chosen
  const [amt, setAmt] = useState<number | "other">(10);
  const amounts: number[] = monthly ? [...MONTHLY_AMOUNTS] : [...TIP_AMOUNTS];
  const pick = amounts.includes(amt as number) || (!monthly && amt === "other") ? amt : monthly ? 5 : 10;
  const href = monthly ? monthlyLink(pick as 3 | 5 | 10) : pick === "other" ? tipLink("custom") : tipLink(pick as 5 | 10 | 25);
  const portal = portalLink();
  return (
    <div className="bs-dim" onClick={onClose}>
      <div className="bs-gift" role="dialog" aria-label="Support aSTARinUS" onClick={(e) => e.stopPropagation()}>
        <div className="bs-grab" />
        <div className="bs-gift-top">
          <span className="bs-heart">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>
          </span>
          <button className="bs-x" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 16 16"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          </button>
        </div>
        <h2 className="bs-gift-h">Support aSTARinUS</h2>
        <p className="bs-gift-p">Free for everyone, no account needed. Gifts keep the Bible, the voices and the soundtrack going.</p>
        <div className="bs-seg">
          <button className={monthly ? "on" : ""} aria-pressed={monthly} onClick={() => setMonthly(true)}>Monthly</button>
          <button className={!monthly ? "on" : ""} aria-pressed={!monthly} onClick={() => setMonthly(false)}>Once</button>
        </div>
        <div className="bs-amts">
          {amounts.map((a) => <button key={a} className={pick === a ? "on" : ""} aria-pressed={pick === a} onClick={() => setAmt(a)}>${a}</button>)}
          {!monthly && <button className={pick === "other" ? "on" : ""} aria-pressed={pick === "other"} onClick={() => setAmt("other")}>Other</button>}
        </div>
        {href
          ? <a className="bs-give" href={href} target="_blank" rel="noopener noreferrer">{pick === "other" ? "Choose your amount" : `Give $${pick}${monthly ? " a month" : ""}`}</a>
          : <p className="bs-gift-p">Gifts aren't connected just now. Thank you for wanting to help.</p>}
        <p className="bs-small">Secure payment by Stripe · {COMPANY}{monthly && portal ? <> · <a href={portal} target="_blank" rel="noopener noreferrer">Manage a monthly gift</a></> : null}</p>
      </div>
    </div>
  );
}
