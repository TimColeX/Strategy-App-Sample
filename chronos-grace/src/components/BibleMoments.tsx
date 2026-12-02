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
