import { motion } from "framer-motion";
import { createPortal } from "react-dom";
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
  const delay = reducedMotion ? 0 : 1.5;
  return createPortal(
    <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="absolute inset-0 bg-obsidian/45" onClick={onClose}
        initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay } }} />
      {!reducedMotion && (
        <motion.div aria-hidden className="pointer-events-none absolute left-0 top-0 h-[3px] w-[240px] origin-right rounded-full"
          style={{ background: "linear-gradient(90deg, rgba(245,176,65,0), rgba(255,226,160,0.9) 70%, #FFFAEB)", boxShadow: "0 0 12px 2px rgba(255,214,140,0.6)", rotate: 28 }}
          initial={{ x: -220, y: 60, opacity: 0 }}
          animate={{ x: [-220, window.innerWidth * 0.55, window.innerWidth + 40], y: [60, 60 + window.innerWidth * 0.42, 80 + window.innerWidth * 0.62], opacity: [0, 1, 0] }}
          transition={{ duration: 1.4, ease: "easeIn", times: [0, 0.6, 1] }} />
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
  return (
    <Panel title="Your days in the Word" onClose={onClose}>
      <div className="space-y-4 pt-1">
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

/** A gold star streaks from the bottom of the screen into today's star, then calls onLand. */
export function StarFlight({ to, onLand }: { to: { x: number; y: number }; onLand: () => void }) {
  const from = { x: Math.max(24, to.x - window.innerWidth * 0.55), y: window.innerHeight - 200 };
  const dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy), angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return createPortal(
    <div aria-hidden className="pointer-events-none fixed inset-0 z-30">
      {/* The trail draws in behind the star, then fades. */}
      <motion.div className="absolute h-[2.5px] origin-left rounded-full"
        style={{ left: from.x, top: from.y, width: len, rotate: angle, background: "linear-gradient(90deg, rgba(245,176,65,0), rgba(245,176,65,0.3) 45%, rgba(255,226,160,0.95))" }}
        initial={{ scaleX: 0, opacity: 1 }} animate={{ scaleX: [0, 1, 1], opacity: [1, 1, 0] }} transition={{ duration: 1.7, times: [0, 0.6, 1], ease: "easeIn" }} />
      <motion.div className="absolute -ml-[9px] -mt-[9px] h-[18px] w-[18px] rounded-full bg-[#FFF3D6] shadow-[0_0_22px_9px_rgba(245,176,65,0.65)]"
        initial={{ left: from.x, top: from.y, scale: 0.6, opacity: 0 }}
        animate={{ left: to.x, top: to.y, scale: [0.6, 1, 0.4], opacity: [0, 1, 0] }}
        transition={{ duration: 1.05, ease: "easeIn", opacity: { duration: 1.05, times: [0, 0.15, 1] }, scale: { duration: 1.05, times: [0, 0.5, 1] } }}
        onAnimationComplete={onLand} />
    </div>,
    document.body,
  );
}
