import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { bookName, plain, refLabel, segments, TRANSLATIONS, type Translation, type Verse } from "../../lib/bible";
import { formatPercent, summary, useJourney } from "../../lib/bibleProgress";
import { HIGHLIGHTS, setMarks, updateSettings, useMarks, verseKey, type HighlightKey } from "../../lib/bibleStore";
import { cardFontSize, cardFor, makeCards, type ScrollCard } from "../../lib/scrollCards";
import { formatLikes, SHOW_FROM, toggleLike, useChapterLikes } from "../../lib/verseLikes";
import { Panel } from "../Panel";
import { BibleSiteLink } from "./BibleSiteLink";
import { IconCircle, IconCopy, IconHeart, IconPause, IconPlay, IconShare } from "../icons";

const ROSE = "#F07A8E";
const localDay = (t: number | Date) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

/**
 * Bible → Scroll: the chapter as a column of full-screen cards, 1–3 verses each.
 * Swipe up for the next. Double-tap highlights (gold, private); the heart is a like
 * that joins everyone's total; Share makes the image card or sends it to the Circle.
 * Each chapter ends on a calm card that counts it and makes stopping easy.
 */
export function ScrollCards(p: {
  boxRef: RefObject<HTMLDivElement>;
  endRef: RefObject<HTMLDivElement>;
  active: boolean;
  verses: Verse[] | null;
  error: string;
  onRetry: () => void;
  b: number; c: number; t: Translation;
  jesusColour: boolean;
  handsFree: boolean;
  /** The verse being read aloud (0 = playing, before the first verse lights), or null. */
  reading: number | null;
  paused: boolean;
  hasAudio: boolean;
  onListen: (from: number) => void;
  onPause: () => void;
  onResume: () => void;
  onShareImage: (text: string, reference: string, translation: string) => void;
  onSend: (verses: number[]) => void;
  flash: (msg: string) => void;
  chapterDone: boolean;
  counting: boolean;
  planCard: ReactNode;
  next: { b: number; c: number } | null;
  onNext: () => void;
  onEnough: () => void;
}) {
  const { verses, b, c, t, reading } = p;
  const cards = useMemo(() => makeCards(verses ?? []), [verses]);
  const marks = useMarks();
  const likes = useChapterLikes(b, c, p.active);
  const journey = useJourney();
  const quiet = useReducedMotion();
  const [idx, setIdx] = useState(0);
  const [sharing, setSharing] = useState<ScrollCard | null>(null);
  const [burst, setBurst] = useState<{ x: number; y: number; k: number } | null>(null);
  const lastTap = useRef({ at: 0, x: 0, y: 0 });
  const touchedAt = useRef(0);

  const ref = (k: ScrollCard) => refLabel(b, c, k.from, k.to > k.from ? k.to : undefined);
  const words = (k: ScrollCard) => k.verses.map((v) => plain(v.text)).join(" ");
  const keys = (k: ScrollCard) => k.verses.map((v) => verseKey(b, c, v.n));
  const lit = (k: ScrollCard) => keys(k).every((x) => marks[x]?.h);
  const liked = (k: ScrollCard) => k.verses.some((v) => likes.liked(v.n));
  const total = (k: ScrollCard) => Math.max(...k.verses.map((v) => likes.total(v.n)));

  const highlight = (k: ScrollCard, h: HighlightKey | null) => setMarks(keys(k), h ? { h } : "clear-highlight");
  const like = (k: ScrollCard) => {
    if (liked(k)) { for (const v of k.verses) if (likes.liked(v.n)) toggleLike(b, c, v.n); }
    else toggleLike(b, c, k.from);
  };

  // Hands-free: the cards follow the reading (unless you've just swiped yourself).
  useEffect(() => {
    if (!p.handsFree || !reading || Date.now() - touchedAt.current < 4000) return;
    const i = cardFor(cards, reading), box = p.boxRef.current;
    if (i < 0 || !box || i === Math.round(box.scrollTop / box.clientHeight)) return;
    box.scrollTo({ top: i * box.clientHeight, behavior: quiet ? "auto" : "smooth" });
  }, [reading, cards, p.handsFree, p.boxRef, quiet]);

  // Double-tap (or double-click) a card to highlight it gold.
  const tap = (e: React.PointerEvent, k: ScrollCard) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const now = Date.now(), prev = lastTap.current;
    lastTap.current = { at: now, x: e.clientX, y: e.clientY };
    if (now - prev.at > 320 || Math.hypot(e.clientX - prev.x, e.clientY - prev.y) > 40) return;
    lastTap.current.at = 0;
    if (!lit(k)) highlight(k, "gold");
    const box = p.boxRef.current!.getBoundingClientRect();
    setBurst({ x: e.clientX - box.left, y: e.clientY - box.top, k: now });
  };

  const today = localDay(Date.now());
  const todayCount = Object.values(journey.done).filter((d) => (d.r && localDay(d.r) === today) || (d.l && localDay(d.l) === today)).length;
  const chapterHighlights = (verses ?? []).filter((v) => marks[verseKey(b, c, v.n)]?.h).length;
  const percent = useMemo(() => summary(journey.done).percent, [journey.done]);
  const playing = reading !== null && !p.paused;
  const current = cards[Math.min(idx, cards.length - 1)];

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={p.boxRef} data-scroll-cards
        onScroll={(e) => { const el = e.currentTarget; setIdx(Math.round(el.scrollTop / Math.max(1, el.clientHeight))); }}
        onTouchStart={() => { touchedAt.current = Date.now(); }} onWheel={() => { touchedAt.current = Date.now(); }}
        className="absolute inset-0 snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {p.error && (
          <div className="grid h-full place-items-center px-8">
            <div className="rounded-2xl bg-white/[0.04] p-5 text-center text-[15px] text-slate-300">
              {p.error}
              <button onClick={p.onRetry} className="btn-ghost mt-4 w-full">Try again</button>
            </div>
          </div>
        )}
        {!verses && !p.error && <div className="grid h-full place-items-center"><div className="h-1 w-24 animate-pulse rounded-full bg-gold/30" /></div>}

        {verses && cards.map((k, i) => {
          const n = total(k), on = liked(k), hl = lit(k);
          const nextLabel = i < cards.length - 1 ? (cards[i + 1].from === cards[i + 1].to ? `verse ${cards[i + 1].from}` : `verses ${cards[i + 1].from}–${cards[i + 1].to}`) : "the end of the chapter";
          return (
            <section key={`${k.from}`} data-card={i} onPointerUp={(e) => tap(e, k)}
              className="relative flex h-full snap-start snap-always select-none flex-col px-6 pb-[calc(var(--tabbar)+6.6rem)] pt-10 [-webkit-touch-callout:none] [touch-action:pan-y]">
              <div className="flex min-h-0 flex-1 flex-col justify-center pr-12">
                <p className="font-reading text-star/95" style={{ fontSize: cardFontSize(k.chars), lineHeight: 1.5 }}>
                  {k.verses.map((v) => {
                    const m = marks[verseKey(b, c, v.n)];
                    const css = m?.h ? HIGHLIGHTS.find((h) => h.key === m.h)?.css : undefined;
                    return (
                      <Fragment key={v.n}>
                        <span data-v={v.n} className={`rounded-[4px] transition-colors duration-300 ${v.poetry ? "block whitespace-pre-line" : ""} ${reading === v.n ? "verse-glow" : ""}`}
                          style={css ? { backgroundColor: css, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" } : undefined}>
                          <sup className="mr-1 select-none font-sans text-[0.5em] font-semibold text-gold/85">{v.n}</sup>
                          {segments(v.text).map((seg, j) => (
                            <span key={j} className={`${seg.italic ? "italic text-slate-300" : ""} ${seg.jesus && p.jesusColour ? "text-[#F2BBA6]" : ""}`}>{seg.text}</span>
                          ))}
                        </span>
                        {!v.poetry && " "}
                      </Fragment>
                    );
                  })}
                </p>
                <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.22em] text-gold">{ref(k)}</p>
                {n >= SHOW_FROM && (
                  <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full border border-[#F07A8E]/30 bg-[#F07A8E]/10 px-3 py-1 text-[12px] text-[#F3C2CB]">
                    <span style={{ color: ROSE }}>♥</span> Loved by {formatLikes(n)}
                  </p>
                )}
              </div>

              {/* The rail: Highlight · Like · Share */}
              <div className="absolute right-3 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1 pb-16">
                <RailButton label={hl ? "Saved" : "Highlight"} on={hl} colour="#F5B041" onClick={() => highlight(k, hl ? null : "gold")}>
                  <span className="text-[18px] leading-none">✦</span>
                </RailButton>
                <RailButton label={n >= SHOW_FROM ? formatLikes(n) : on ? "Liked" : "Like"} on={on} colour={ROSE}
                  onClick={() => like(k)} aria={on ? "Unlike" : "Like"}>
                  <IconHeart width={21} height={21} fill={on ? ROSE : "none"} />
                </RailButton>
                <RailButton label="Share" onClick={() => setSharing(k)}><IconShare width={20} height={20} /></RailButton>
              </div>

              <p className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--tabbar)+0.4rem)] text-center text-[11.5px] text-slate-500">
                Swipe up for {nextLabel}
              </p>
            </section>
          );
        })}

        {verses && (
          <section data-card={cards.length} className="relative flex h-full snap-start snap-always flex-col items-center justify-center px-7 pb-[calc(var(--tabbar)+1.5rem)] pt-6 text-center">
            <div ref={p.endRef} aria-hidden className="h-px w-px" />
            <motion.div aria-hidden className="text-[64px] leading-none text-gold drop-shadow-[0_0_24px_rgba(245,176,65,0.7)]"
              animate={p.chapterDone && !quiet ? { y: [0, -14, 0], scale: [1, 1.12, 1] } : {}} transition={{ duration: 1.6 }}>✦</motion.div>
            <div aria-hidden className={`mt-1 h-12 w-px bg-gradient-to-b from-gold/80 to-transparent transition-opacity duration-700 ${p.chapterDone ? "opacity-100" : "opacity-30"}`} />
            <p className="mt-4 text-[11px] font-medium uppercase tracking-[0.3em] text-gold">
              {p.chapterDone ? "Chapter complete" : p.counting ? "Counting this chapter…" : "End of the chapter"}
            </p>
            <h2 className="mt-2 font-serif text-[40px] leading-tight text-star">{bookName(b)} {c}</h2>
            <p className="mt-2 max-w-[18rem] text-[14px] leading-relaxed text-slate-300">
              {p.chapterDone ? `${verses.length} verses. Your star flies home to today's sky.` : `${verses.length} verses. Stay a moment and it counts towards your journey.`}
            </p>
            <div className="mt-5 grid w-full max-w-sm grid-cols-3 gap-2">
              <Stat big={formatPercent(percent)} small="of the Bible" />
              <Stat big={String(todayCount)} small={todayCount === 1 ? "chapter today" : "chapters today"} />
              <Stat big={String(chapterHighlights)} small={chapterHighlights === 1 ? "highlight" : "highlights"} />
            </div>
            {p.planCard && <div className="mt-4 w-full max-w-sm text-left">{p.planCard}</div>}
            <div className="mt-5 w-full max-w-sm space-y-2.5">
              {p.next && <button onClick={p.onNext} className="btn-primary w-full">Next: {bookName(p.next.b)} {p.next.c}</button>}
              <button onClick={p.onEnough} className="btn-ghost w-full">That's enough for today</button>
            </div>
            <BibleSiteLink b={b} c={c} t={t} className="mt-5" />
          </section>
        )}
      </div>

      {/* Where you are in the chapter */}
      {verses && cards.length > 0 && (
        <div aria-hidden className="pointer-events-none absolute inset-x-6 top-2">
          <div className="h-[3px] overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gold transition-[width] duration-300" style={{ width: `${(Math.min(idx + 1, cards.length) / cards.length) * 100}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] tracking-[0.04em] text-slate-400">
            <span>{idx < cards.length ? `CARD ${idx + 1} OF ${cards.length}` : "COMPLETE"}</span><span>{TRANSLATIONS[t].short}</span>
          </div>
        </div>
      )}

      {/* The listening bar */}
      {verses && p.hasAudio && idx < cards.length && (
        <div className="pointer-events-auto absolute inset-x-4 bottom-[calc(var(--tabbar)+1.9rem)] mx-auto flex h-14 max-w-md items-center gap-3 rounded-full border border-white/[0.08] bg-[#12162680] px-2 backdrop-blur-xl">
          <button onClick={() => (reading === null ? p.onListen(current?.from ?? 1) : p.paused ? p.onResume() : p.onPause())}
            aria-label={reading === null ? "Listen from this card" : p.paused ? "Carry on listening" : "Pause listening"}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold text-[#111]">
            {playing ? <IconPause width={18} height={18} /> : <IconPlay width={18} height={18} />}
          </button>
          <Wave playing={playing} />
          <button role="switch" aria-checked={p.handsFree} onClick={() => updateSettings({ handsFree: !p.handsFree })}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] transition ${p.handsFree ? "border-gold/50 text-gold" : "border-white/15 text-slate-400"}`}>
            Hands-free{p.handsFree ? " ✓" : ""}
          </button>
        </div>
      )}

      <AnimatePresence>
        {burst && (
          <motion.span key={burst.k} aria-hidden className="pointer-events-none absolute text-[44px] leading-none text-gold drop-shadow-[0_0_18px_rgba(245,176,65,0.9)]"
            style={{ left: burst.x - 22, top: burst.y - 26 }}
            initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: [0.2, 1.3, 1], opacity: [0, 1, 0], y: -30 }}
            transition={{ duration: 0.9 }} onAnimationComplete={() => setBurst(null)}>✦</motion.span>
        )}
        {sharing && (
          <ShareCardSheet key="share" card={sharing} reference={ref(sharing)} words={words(sharing)} translation={TRANSLATIONS[t].short}
            current={marks[verseKey(b, c, sharing.from)]?.h ?? null}
            onImage={() => { p.onShareImage(words(sharing), ref(sharing), TRANSLATIONS[t].short); setSharing(null); }}
            onSend={() => { const nums = sharing.verses.map((v) => v.n); setSharing(null); p.onSend(nums); }}
            onCopy={async () => {
              try { await navigator.clipboard.writeText(`“${words(sharing)}” ${ref(sharing)} (${TRANSLATIONS[t].short})`); p.flash("Copied"); } catch { p.flash("Couldn't copy on this device"); }
              setSharing(null);
            }}
            onColour={(h) => highlight(sharing, h)}
            onClose={() => setSharing(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}

function RailButton({ label, on = false, colour, onClick, aria, children }: { label: string; on?: boolean; colour?: string; onClick: () => void; aria?: string; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-label={aria ?? label} aria-pressed={on}
      className="flex w-14 flex-col items-center gap-1 py-1.5 text-[10.5px]" style={{ color: on ? colour : "#9aa1b4" }}>
      <span className="grid h-11 w-11 place-items-center rounded-full transition"
        style={on ? { background: `${colour}30`, color: colour, boxShadow: `0 0 18px ${colour}66` } : { background: "rgba(255,255,255,0.08)", color: "#E8DFCA" }}>
        {children}
      </span>
      {label}
    </button>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.05] px-2 py-3">
      <p className="text-[20px] font-semibold text-star">{big}</p>
      <p className="mt-0.5 text-[11px] text-slate-400">{small}</p>
    </div>
  );
}

const BARS = [8, 14, 20, 12, 18, 9, 16, 22, 11, 15, 8, 18, 12, 7, 14, 10];
function Wave({ playing }: { playing: boolean }) {
  return (
    <div aria-hidden className="flex h-6 min-w-0 flex-1 items-center gap-[3px] overflow-hidden">
      {BARS.map((h, i) => (
        <span key={i} className={`w-[3px] shrink-0 rounded-full bg-gold ${playing ? "animate-pulse" : ""}`}
          style={{ height: h, opacity: playing ? 0.85 : 0.35, animationDelay: `${(i % 5) * 140}ms` }} />
      ))}
    </div>
  );
}

function ShareCardSheet({ reference, words, translation, current, onImage, onSend, onCopy, onColour, onClose }: {
  card: ScrollCard; reference: string; words: string; translation: string; current: HighlightKey | null;
  onImage: () => void; onSend: () => void; onCopy: () => void; onColour: (h: HighlightKey | null) => void; onClose: () => void;
}) {
  return (
    <Panel title={`Share ${reference}`} onClose={onClose}>
      <div className="flex gap-3">
        <div aria-hidden className="flex aspect-[9/16] w-[34%] shrink-0 flex-col justify-between rounded-2xl bg-gradient-to-b from-[#2a1f4d] via-[#43305e] to-[#7a4a4a] p-3">
          <span />
          <p className="line-clamp-6 text-center font-serif text-[12.5px] leading-snug text-star">“{words}”</p>
          <p className="text-center text-[8px] font-semibold uppercase tracking-[0.18em] text-gold">{reference} · {translation}</p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <SheetAction onClick={onImage} icon={<IconShare width={18} height={18} />}>Share as image</SheetAction>
          <SheetAction onClick={onSend} icon={<IconCircle width={18} height={18} />}>Send to my Circle</SheetAction>
          <SheetAction onClick={onCopy} icon={<IconCopy width={18} height={18} />}>Copy words</SheetAction>
        </div>
      </div>
      <div className="mt-5 flex items-center gap-2.5">
        <span className="mr-1 text-[13px] text-slate-400">Highlight</span>
        {HIGHLIGHTS.map((h) => (
          <button key={h.key} onClick={() => onColour(h.key)} aria-label={`Highlight ${h.label}`} aria-pressed={current === h.key}
            className={`h-8 w-8 rounded-full border-2 ${current === h.key ? "border-star" : "border-white/15"}`} style={{ background: h.dot }} />
        ))}
        {current && <button onClick={() => onColour(null)} className="ml-1 text-[12px] text-slate-400 underline underline-offset-4">Clear</button>}
      </div>
    </Panel>
  );
}

function SheetAction({ onClick, icon, children }: { onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3 rounded-2xl bg-white/[0.05] px-4 py-3 text-left text-[14.5px] text-slate-100">
      <span className="text-gold">{icon}</span>{children}
    </button>
  );
}
