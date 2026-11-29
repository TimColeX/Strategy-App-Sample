import { useEffect } from "react";
import { motion } from "framer-motion";
import { fmt } from "../lib/dates";
import { ANCHOR_VERSE, APP_NAME } from "../lib/brand";
import { COMPANY } from "../lib/monetization";
import { IconClose, Mark } from "./icons";

/** What DayStarius is, unfolding from the gold mark at the top left. */
export function AboutCard({ dayNumber, onClose }: { dayNumber: number; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <>
      <motion.button aria-label="Close" className="pointer-events-auto fixed inset-0 z-30 cursor-default bg-[#04060c]/50"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div role="dialog" aria-label={`About ${APP_NAME}`}
        className="pointer-events-auto absolute inset-x-4 top-[calc(max(0.75rem,var(--sat))+3.25rem)] z-40 mx-auto max-w-md rounded-[26px] border border-gold/20 bg-[rgba(14,18,32,0.9)] px-5 pb-5 pt-5 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl"
        style={{ transformOrigin: "1.4rem -1.6rem" }}
        initial={{ opacity: 0, scale: 0.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.08 }}
        transition={{ type: "spring", damping: 24, stiffness: 260 }}>
        <div className="flex items-start justify-between">
          <Mark width={34} height={34} className="drop-shadow-[0_0_10px_rgba(245,176,65,0.8)]" />
          <button onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:text-slate-200">
            <IconClose width={18} height={18} />
          </button>
        </div>
        <h2 className="mt-2 font-serif text-[30px] leading-tight text-star">Every day is a star</h2>
        <div className="mt-2 space-y-2.5 text-[14px] leading-relaxed text-slate-300">
          <p>{APP_NAME} counts every day you have lived{dayNumber > 0 ? `, ${fmt(dayNumber)} so far,` : ""} and shows each one as a star. Today's is your day star, the brightest in your sky.</p>
          <p>Each morning it gives you a word from Scripture and a short spoken blessing. Milestone days, like your 20,000th, are marked so you can celebrate them.</p>
          <p>Add the people you love to your Circle, and bless them on days nobody else knows about.</p>
        </div>
        <p className="mt-4 border-t border-white/10 pt-3 font-serif text-[17px] italic leading-snug text-star">
          {ANCHOR_VERSE.text}
          <span className="mt-1 block font-sans text-[11px] not-italic tracking-[0.12em] text-gold">{ANCHOR_VERSE.ref.toUpperCase()}</span>
        </p>
        <p className="mt-3 text-[11px] text-slate-500">{APP_NAME} by {COMPANY}</p>
      </motion.div>
    </>
  );
}
