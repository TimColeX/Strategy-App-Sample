import { motion } from "framer-motion";
import { useState } from "react";
import { createPortal } from "react-dom";
import { ArcStar, bibleIconPos } from "./ArcStar";
import { Panel } from "./Panel";
import { IconShare } from "./icons";
import { fmt, formatDate, parseISODate } from "../lib/dates";
import { describeReading, type BibleMilestone, type DayReading } from "../lib/bibleMoments";
import { formatPercent } from "../lib/bibleProgress";

const twin = "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] transition active:scale-[0.98]";
const goldPrimary = `${twin} bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] font-semibold text-[#111]`;
const ghost = `${twin} border border-white/15 bg-white/[0.03] font-medium text-slate-100`;

/** A Word star, tapped: what was read or heard that day. */
export function WordDaySheet({ iso, dayNumber, readings, onClose, onContinue }: {
  iso: string; dayNumber: number; readings: DayReading[]; onClose: () => void; onContinue: () => void;
}) {
  const lines = describeReading(readings);
  return (
    <Panel title="A day in the Word" onClose={onClose}>
      <div className="space-y-4 pt-1">
        <div>
          <h3 className="font-serif text-[30px] leading-[1.05] text-star">{formatDate(parseISODate(iso)!, true)}</h3>
          <p className="mt-1 text-[13px] text-slate-400">Day {fmt(dayNumber)}{readings.length ? ` · ${readings.length} chapter${readings.length === 1 ? "" : "s"}` : ""}</p>
        </div>
        {lines.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {lines.map((l) => <li key={l} className="rounded-full border border-gold/25 bg-gold/[0.08] px-3 py-1.5 text-[13px] text-[#F3E3BC]">{l}</li>)}
          </ul>
        ) : (
          <p className="text-[13.5px] text-slate-400">You spent time in the Word this day.</p>
        )}
        <p className="font-serif text-[17px] italic text-star/85">“Thy word is a lamp unto my feet, and a light unto my path.” <span className="not-italic text-[11px] uppercase tracking-[0.2em] text-gold/80">Psalm 119:105</span></p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onClose} className={ghost}>Close</button>
          <button onClick={onContinue} className={goldPrimary}>Continue reading</button>
        </div>
      </div>
    </Panel>
  );
}

/**
 * A Bible milestone: a shooting star crosses the sky, then a card with a verse.
 * Under Reduce Motion the card simply fades in.
 */
export function BibleMomentView({ moment, percent, chapters, reducedMotion, onShare, onClose }: {
  moment: BibleMilestone; percent: number; chapters: number; reducedMotion: boolean; onShare: () => void; onClose: () => void;
}) {
  const delay = reducedMotion ? 0 : 2.4;
  const [streaking, setStreaking] = useState(true);
  return createPortal(
    <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="absolute inset-0 bg-obsidian/45" onClick={onClose}
        initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay } }} />
      {!reducedMotion && streaking && (
        <ArcStar from={{ x: -40, y: window.innerHeight * 0.1 }} to={{ x: window.innerWidth + 40, y: window.innerHeight * 0.4 }}
          bow={-0.14} ms={2500} onDone={() => setStreaking(false)} />
      )}
      <motion.section role="dialog" aria-label={moment.title}
        className="glass glass-solid absolute inset-x-3 bottom-[calc(var(--tabbar)+0.5rem)] mx-auto max-w-md rounded-[28px] border border-gold/25 p-5 text-center"
        initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { delay, type: "spring", damping: 24 } }} exit={{ opacity: 0, y: 30 }}>
        <motion.span aria-hidden className="mx-auto block h-3 w-3 rounded-full bg-[#FFF3D6] shadow-[0_0_24px_8px_rgba(245,176,65,0.55)]"
          animate={reducedMotion ? undefined : { scale: [1, 1.35, 1] }} transition={{ duration: 2.4, repeat: Infinity }} />
        <p className="mt-4 text-[11px] uppercase tracking-[0.3em] text-gold/85">Your Bible journey</p>
        <h2 className="mt-1.5 font-serif text-[30px] leading-[1.1] text-star">{moment.title}</h2>
        <p className="mt-1.5 text-[13.5px] text-slate-300">{moment.line}</p>
        <p className="mt-1 text-[12px] text-slate-500">{formatPercent(percent)} · {chapters.toLocaleString("en-US")} chapters</p>
        <figure className="mt-4 rounded-2xl border border-white/5 bg-white/[0.03] px-4 py-3.5">
          <blockquote className="font-serif text-[18px] italic leading-snug text-star/95">“{moment.text}”</blockquote>
          <figcaption className="mt-2 text-[11px] uppercase tracking-[0.2em] text-gold/80">{moment.ref} · KJV</figcaption>
        </figure>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={onClose} className={ghost}>Close</button>
          <button onClick={onShare} className={goldPrimary}><IconShare width={16} height={16} /> Share</button>
        </div>
      </motion.section>
    </motion.div>,
    document.body,
  );
}

const WEEKS = 10;
type CalView = "weeks" | "year";
const VIEW_KEY = "astarinus:word-cal-view";
const readView = (): CalView => { try { return localStorage.getItem(VIEW_KEY) === "year" ? "year" : "weeks"; } catch { return "weeks"; } };
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * "Your days in the Word": the last ten weeks as a calendar of stars, gold on
 * each day with a chapter read or heard. Tapping a gold star opens that day.
 */
export function WordCalendar({ days, todayIso, chapters, percent, streak, next, reached, onPick, onContinue, onSeeStar, onReplay, onClose }: {
  days: string[]; todayIso: string; chapters: number; percent: number; streak: number;
  next: { title: string; progress: number; later: string[] } | null;
  /** The last milestone reached, if any: its shooting star can be watched again. */
  reached: string | null;
  onPick: (iso: string) => void; onContinue: () => void; onSeeStar: () => void; onReplay: () => void; onClose: () => void;
}) {
  const set = new Set(days);
  const t = new Date(`${todayIso}T12:00:00`);
  const start = new Date(t); start.setDate(t.getDate() - ((t.getDay() + 6) % 7) - (WEEKS - 1) * 7); // a Monday, ten weeks back
  const cells = Array.from({ length: WEEKS * 7 }, (_, k) => { const d = new Date(start); d.setDate(start.getDate() + k); return d; });
  const inWindow = cells.filter((d) => d <= t && set.has(isoOf(d))).length;
  const [view, setView] = useState<CalView>(readView);
  const pickView = (v: CalView) => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ } };
  // The year: the twelve months up to and including this one.
  const months = Array.from({ length: 12 }, (_, k) => new Date(t.getFullYear(), t.getMonth() - 11 + k, 1));
  const inYear = days.filter((iso) => iso >= isoOf(months[0]) && iso <= todayIso).length;
  return (
    <Panel title="Your days in the Word" onClose={onClose}>
      <div className="space-y-4 pt-1">
        <div role="tablist" aria-label="Calendar view" className="flex rounded-full bg-white/[0.05] p-[3px] text-[13px]">
          {([["weeks", `${WEEKS} weeks`], ["year", "Year"]] as const).map(([v, l]) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => pickView(v)}
              className={`flex-1 rounded-full py-1.5 transition ${view === v ? "bg-white/[0.1] font-medium text-star" : "text-slate-400"}`}>{l}</button>
          ))}
        </div>
        {view === "weeks" ? (<>
        <h3 className="font-serif text-[24px] leading-[1.1] text-star">
            {inWindow ? `${inWindow} day${inWindow === 1 ? "" : "s"} in the last ${WEEKS} weeks` : "Your first gold star is one chapter away"}
          </h3>
          <div role="grid" aria-label={`The last ${WEEKS} weeks`} className="grid grid-cols-7">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} aria-hidden className="text-center text-[10.5px] text-slate-500">{d}</span>)}
            {cells.map((d) => {
              const iso = isoOf(d);
              if (d > t) return <span key={iso} aria-hidden />;
              const on = set.has(iso), isToday = iso === todayIso;
              const label = `${formatDate(parseISODate(iso)!, false)}${on ? ", in the Word" : ""}`;
              return (
                <button key={iso} disabled={!on} onClick={() => onPick(iso)} aria-label={label}
                  className={`mx-auto grid h-7 w-7 place-items-center rounded-full ${isToday ? "ring-1 ring-gold/60" : ""} ${on ? "active:scale-90" : "cursor-default"}`}>
                  <span className={on ? "h-[9px] w-[9px] rounded-full bg-[#FFE2A6] shadow-[0_0_8px_3px_rgba(245,176,65,0.55)]" : "h-[5px] w-[5px] rounded-full bg-white/15"} />
                </button>
              );
            })}
          </div>
        </>) : (<>
          <h3 className="font-serif text-[24px] leading-[1.1] text-star">
            {inYear ? `${inYear} day${inYear === 1 ? "" : "s"} in the last 12 months` : "Your first gold star is one chapter away"}
          </h3>
          <div className="grid grid-cols-3 gap-x-4 gap-y-3.5">
            {months.map((m) => {
              const y = m.getFullYear(), mo = m.getMonth(), dim = new Date(y, mo + 1, 0).getDate(), lead = (m.getDay() + 6) % 7;
              const isos = Array.from({ length: dim }, (_, i) => isoOf(new Date(y, mo, i + 1)));
              const count = isos.filter((iso) => iso <= todayIso && set.has(iso)).length;
              const name = m.toLocaleDateString("en-US", { month: "short" });
              return (
                <div key={name + y}>
                  <p className="mb-1 flex justify-between text-[11px]"><span className="text-slate-300">{name}</span><span className="tabular-nums text-gold">{count || ""}</span></p>
                  <div role="grid" aria-label={m.toLocaleDateString("en-US", { month: "long", year: "numeric" })} className="grid grid-cols-7">
                    {Array.from({ length: lead }, (_, i) => <span key={"l" + i} aria-hidden />)}
                    {isos.map((iso) => {
                      if (iso > todayIso) return <span key={iso} aria-hidden className="h-[15px]" />;
                      const on = set.has(iso), isToday = iso === todayIso;
                      return (
                        <button key={iso} disabled={!on} onClick={() => onPick(iso)} aria-label={`${formatDate(parseISODate(iso)!, false)}${on ? ", in the Word" : ""}`}
                          className={`mx-auto grid h-[15px] w-[15px] place-items-center rounded-full ${isToday ? "ring-1 ring-gold/70" : ""} ${on ? "active:scale-90" : "cursor-default"}`}>
                          <span className={on ? "h-[6px] w-[6px] rounded-full bg-[#FFE2A6] shadow-[0_0_5px_1.5px_rgba(245,176,65,0.6)]" : "h-[3.5px] w-[3.5px] rounded-full bg-white/15"} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </>)}
        <div className="grid grid-cols-3 gap-2">
          {[[chapters.toLocaleString("en-US"), chapters === 1 ? "chapter" : "chapters"], [String(streak), streak === 1 ? "day in a row" : "days in a row"], [formatPercent(percent), "of the Bible"]].map(([v, l]) => (
            <div key={l} className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-1 py-2.5 text-center">
              <p className="font-serif text-[22px] leading-none text-star tabular-nums">{v}</p>
              <p className="mt-1.5 text-[11px] text-slate-400">{l}</p>
            </div>
          ))}
        </div>
        {next && (
          <div className="rounded-2xl border border-gold/20 bg-gold/[0.06] px-4 py-3">
            <p className="text-[13px] text-[#F3E3BC]">Next shooting star: <span className="font-semibold">{next.title}</span></p>
            <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-[#F0A93A] to-[#F7C46C]" style={{ width: `${Math.max(2, next.progress * 100)}%` }} />
            </div>
            {next.later.length > 0 && <p className="mt-1.5 text-[11.5px] text-[#a99c80]">Then {next.later.length > 1 ? `${next.later.slice(0, -1).join(", ")} and ${next.later[next.later.length - 1]}` : next.later[0]}</p>}
            {reached && <button onClick={onReplay} className="mt-2 text-[12.5px] font-medium text-gold">Watch your {reached} shooting star again ›</button>}
          </div>
        )}
        {!next && reached && (
          <button onClick={onReplay} className="w-full rounded-2xl border border-gold/20 bg-gold/[0.06] px-4 py-3 text-left text-[13px] font-medium text-gold">Watch your {reached} shooting star again ›</button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onSeeStar} className={`${ghost} !text-gold`}><span aria-hidden className="text-[13px]">✦</span> See shooting star</button>
          <button onClick={onContinue} className={goldPrimary}>Continue reading</button>
        </div>
      </div>
    </Panel>
  );
}

/** Shown once, the first time a star from the Word lands in today's star. */
export function WordIntro({ onClose, onSee }: { onClose: () => void; onSee: () => void }) {
  return createPortal(
    <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-obsidian/30" onClick={onClose} />
      <motion.section role="dialog" aria-label="Your sky and the Word"
        className="glass glass-solid absolute inset-x-4 bottom-[calc(var(--tabbar)+0.75rem)] mx-auto max-w-md rounded-[26px] border border-gold/25 p-5"
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: "spring", damping: 24 }}>
        <p className="text-[11px] uppercase tracking-[0.22em] text-gold/90">✦ Your sky and the Word</p>
        <h2 className="mt-2 font-serif text-[23px] leading-[1.2] text-star">Today’s star just turned gold.</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-slate-300">Every day you read or listen, that day’s star turns gold, and stays gold. Over time your sky shows your walk with the Word.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={onClose} className={ghost}>Got it</button>
          <button onClick={onSee} className={goldPrimary}>See my days</button>
        </div>
      </motion.section>
    </motion.div>,
    document.body,
  );
}

/**
 * A gold star rises from the Bible tab on a gentle curve into today's star.
 * onLand fires as it arrives (the star brightens to gold); onDone once the
 * ripple of light has faded.
 */
export function StarFlight({ to, onLand, onDone }: { to: { x: number; y: number }; onLand: () => void; onDone: () => void }) {
  const [from] = useState(() => bibleIconPos() ?? { x: Math.max(24, to.x - window.innerWidth * 0.45), y: window.innerHeight - 80 });
  return <ArcStar from={from} to={to} bow={to.x >= from.x ? -0.3 : 0.3} ms={2500} ring onArrive={onLand} onDone={onDone} />;
}
