import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { IconPlay, IconShare, IconStop } from "./icons";
import { fmt } from "../lib/dates";
import { MONTHS, NEW_YEAR_VERSE } from "../lib/newYear";
import { playFireworks } from "../lib/fireworks";
import { ambient } from "../lib/ambient";
import { unlockAudio } from "../lib/clipPlayer";

/** An audio context that can play now: the soundtrack's if it's running, else our own (allowed after any tap). */
function audio(): AudioContext | null {
  const a = ambient.context;
  if (a) return a;
  const c = unlockAudio(false); // not always inside a tap: don't rebuild here
  return c && c.state === "running" ? c : null;
}

type Phase = "midnight" | "dawn" | "year" | "word";
/** When each part starts (seconds after midnight). */
const AT = { dawn: 1.0, year: 5.5, word: 12.5 };
const SWEEP_MS = 5200;

const twin = "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] transition active:scale-[0.98]";

/**
 * The New Year moment, over the live sky: "Welcome to 2027" with a ring of
 * light, the dawn rising, last year's stars lighting up in order (the sky does
 * that part, via onSweep), then a word for the year with the blessing.
 */
export function NewYearMoment({ year, dayNumber, lastYearCount, reducedMotion, speaking, onSweep, onBlessing, onShare, onStartPlan, onClose }: {
  year: number; dayNumber: number; lastYearCount: number; reducedMotion: boolean;
  speaking: "idle" | "loading" | "playing";
  onSweep: (ms: number) => void; onBlessing: () => void; onShare: () => void;
  /** Only for someone without a reading plan: "Start the Bible in a Year today?" */
  onStartPlan?: () => void;
  onClose: () => void;
}) {
  const [t0, setT0] = useState(() => performance.now());
  const [t, setT] = useState(reducedMotion ? AT.word + 2 : 0);
  useEffect(() => {
    if (reducedMotion) return;
    let raf = 0;
    const tick = () => { const s = (performance.now() - t0) / 1000; setT(s); if (s < AT.word + 2) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [t0, reducedMotion]);
  const phase: Phase = t < AT.dawn ? "midnight" : t < AT.year ? "dawn" : t < AT.word ? "year" : "word";
  const hasYear = lastYearCount > 0;
  // The sky lights last year's stars when that part begins.
  // …with soft fireworks as they light (if the phone lets us play sound yet).
  useEffect(() => {
    if (phase !== "year" || !hasYear) return;
    onSweep(SWEEP_MS);
    const ac = audio();
    const stop = ac ? playFireworks(ac, SWEEP_MS) : null;
    return () => stop?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase === "year", t0]);
  const skip = () => setT0(performance.now() - (AT.word + 0.1) * 1000);
  const replay = () => { unlockAudio(); setT0(performance.now()); };
  const monthK = Math.min(1, Math.max(0, (t - AT.year) / (SWEEP_MS / 1000)));
  const dawnK = Math.min(1, Math.max(0, (t - AT.dawn) / 3.5)) * (phase === "word" ? 0.6 : 1);

  return createPortal(
    <motion.div className="fixed inset-0 z-40" onPointerDown={() => unlockAudio()} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.6 } }}>
      {/* Hides the usual day count and gives the words a calm sky to sit on. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-obsidian/90 via-obsidian/60 to-transparent" />
      {/* Dawn: warm light rising from the horizon. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{ opacity: dawnK, background: "linear-gradient(to top, rgba(255,186,98,0.5), rgba(240,130,80,0.24) 30%, rgba(140,90,150,0.12) 60%, transparent 85%), radial-gradient(90% 40% at 50% 104%, rgba(255,236,190,0.45), transparent 70%)" }} />
      {/* Midnight: a ring of light spreading from today's star. */}
      {!reducedMotion && t < 2 && (
        <motion.span key={t0} aria-hidden className="pointer-events-none absolute left-1/2 top-[42%] h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-gold/80 shadow-[0_0_30px_rgba(245,176,65,0.5)]"
          initial={{ scale: 0.3, opacity: 0.9 }} animate={{ scale: 14, opacity: 0 }} transition={{ duration: 1.6, ease: [0.2, 0.8, 0.2, 1] }} />
      )}

      <header className="absolute inset-x-0 top-[max(1rem,var(--sat))] text-center">
        <p className="text-[10px] font-medium uppercase tracking-[0.5em] text-[#E8D5A8]/80">Welcome to</p>
        <motion.p initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }}
          className="text-[44px] font-light leading-[1.05] tracking-[0.04em] text-[#FFE3A3] [text-shadow:0_0_26px_rgba(245,176,65,0.7)]">{year}</motion.p>
        <p className="mt-0.5 text-[11.5px] text-slate-400">Jan 1, {year} · Day {fmt(dayNumber)}</p>
        <AnimatePresence>
          {phase === "year" && hasYear && (
            <motion.p key="month" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-3 text-[11px] font-medium uppercase tracking-[0.25em] text-gold">
              {year - 1} · {MONTHS[Math.min(11, Math.floor(monthK * 12))]}
            </motion.p>
          )}
        </AnimatePresence>
      </header>
      {phase !== "word" && (
        <button onClick={skip} className="absolute right-4 top-[max(1rem,var(--sat))] rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[12px] text-slate-300">Skip</button>
      )}

      {/* Words over the sky */}
      <div className="pointer-events-none absolute inset-x-6 bottom-[calc(var(--tabbar)+4.5rem)] text-center">
        <AnimatePresence mode="wait">
          {phase === "dawn" && (
            <motion.div key="dawn" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.3, duration: 0.9 } }} exit={{ opacity: 0, transition: { duration: 0.5 } }}>
              <p className="font-serif text-[30px] italic text-star">A new year dawns</p>
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 1.6, duration: 0.9 } }} className="mt-2 font-serif text-[16px] italic leading-snug text-star/85">
                “until the day dawn, and the day star arise in your hearts”
              </motion.p>
            </motion.div>
          )}
          {phase === "year" && (
            <motion.div key="year" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.6, duration: 0.9 } }} exit={{ opacity: 0, transition: { duration: 0.5 } }}>
              <p className="font-serif text-[28px] italic text-star">{hasYear ? `${fmt(lastYearCount)} new stars in ${year - 1}` : `Your first stars, in ${year - 1}`}</p>
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 3.6, duration: 0.9 } }} className="mt-2 text-[13px] text-slate-200/85">
                Every one of them held by grace.
              </motion.p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* A word for the year */}
      <AnimatePresence>
        {phase === "word" && (
          <motion.section key="word" role="dialog" aria-label={`A word for ${year}`}
            className="glass glass-solid absolute inset-x-3 bottom-[calc(var(--tabbar)+0.5rem)] mx-auto max-w-md rounded-[28px] border border-gold/30 p-5 text-center"
            initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0, transition: { type: "spring", damping: 24 } }} exit={{ opacity: 0, y: 30 }}>
            <p className="text-[11px] uppercase tracking-[0.3em] text-gold/90">A word for {year}</p>
            <blockquote className="mt-3 font-serif text-[20px] italic leading-snug text-star">“{NEW_YEAR_VERSE.text}”</blockquote>
            <p className="mt-2 text-[11px] uppercase tracking-[0.2em] text-gold/80">{NEW_YEAR_VERSE.ref} · KJV</p>
            <button onClick={onBlessing} className={`${twin} mt-4 bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] font-semibold text-[#111]`}>
              {speaking === "idle" ? <IconPlay width={16} height={16} /> : speaking === "loading" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-obsidian/30 border-t-obsidian" /> : <IconStop width={16} height={16} />}
              {speaking === "idle" ? "Hear your New Year blessing" : speaking === "loading" ? "Preparing…" : "Stop"}
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={onShare} className={`${twin} border border-white/15 bg-white/[0.03] font-medium text-slate-100`}><IconShare width={16} height={16} /> Share</button>
              <button onClick={replay} className={`${twin} border border-white/15 bg-white/[0.03] font-medium text-slate-100`}>↻ Play again</button>
            </div>
            {onStartPlan && (
              <button onClick={onStartPlan} className="mt-3 w-full rounded-2xl border border-gold/25 bg-gold/[0.06] px-4 py-2.5 text-[13.5px] font-medium text-gold">✦ Start the Bible in a Year today?</button>
            )}
            <button onClick={onClose} className="mt-3 text-[13px] text-slate-400">Close</button>
          </motion.section>
        )}
      </AnimatePresence>
    </motion.div>,
    document.body,
  );
}

/** The last ten seconds of 31 December, counted down over the sky. */
export function NewYearCountdown({ seconds, year }: { seconds: number; year: number }) {
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-obsidian/40">
      <div className="text-center">
        <p className="text-[11px] uppercase tracking-[0.5em] text-[#E8D5A8]/80">Until {year}</p>
        <AnimatePresence mode="popLayout">
          <motion.p key={seconds} initial={{ opacity: 0, scale: 1.3 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ duration: 0.35 }}
            className="text-[96px] font-light leading-none text-[#FFE3A3] [text-shadow:0_0_30px_rgba(245,176,65,0.6)] tabular-nums">{seconds}</motion.p>
        </AnimatePresence>
      </div>
    </div>,
    document.body,
  );
}
