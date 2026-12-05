import { useEffect } from "react";
import { motion } from "framer-motion";
import { fmt } from "../lib/dates";
import { ANCHOR_VERSE, APP_NAME } from "../lib/brand";
import { CompanyLink } from "./CompanyLink";
import { IconClose, Mark } from "./icons";

/** The About words: shared by the About card and the pages friends open from links. */
export function AboutText({ dayNumber = 0, livedLabel = "you have lived" }: { dayNumber?: number; livedLabel?: string }) {
  return (
    <>
      <h2 className="mt-2 font-serif text-[30px] leading-tight text-star">Your days, lit by the Word</h2>
      <div className="mt-2 space-y-2.5 text-[14px] leading-relaxed text-slate-300">
        <p>
          <span className="font-serif text-[16px] italic text-star">“Thy word is a lamp unto my feet, and a light unto my path.”</span>{" "}
          <span className="text-[11px] tracking-[0.08em] text-gold">PSALM 119:105</span>
        </p>
        <p>Everything here is made to help that light shine into every day of your life.</p>
        <p>Open the Bible each morning: read it, listen to it, and journey through it chapter by chapter, at your own pace. Each day you spend in the Word, its star turns gold.</p>
        <p>Every day {livedLabel}{dayNumber > 0 ? `, ${fmt(dayNumber)} so far,` : ""} is a star in your sky. Each new day comes with a verse and a spoken blessing, and your milestone days become moments to give thanks.</p>
        <p>Mark the days ahead that matter most to you, like a wedding or a birth, and watch them wait in your sky as rose-gold stars.</p>
        <p>Gather the people you love in your Circle, and bless them with Scripture on days nobody else remembers.</p>
      </div>
    </>
  );
}

/** What aSTARinUS is, unfolding from the gold mark at the top left. */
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
        className="pointer-events-auto absolute inset-x-4 top-[calc(max(0.75rem,var(--sat))+3.25rem)] z-40 mx-auto max-h-[calc(100dvh-max(0.75rem,var(--sat))-3.25rem-var(--tabbar)-0.5rem)] max-w-md overflow-y-auto overscroll-contain rounded-[26px] border border-gold/20 bg-[rgba(14,18,32,0.9)] px-5 pb-5 pt-5 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-xl"
        style={{ transformOrigin: "1.4rem -1.6rem" }}
        initial={{ opacity: 0, scale: 0.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.08 }}
        transition={{ type: "spring", damping: 24, stiffness: 260 }}>
        <div className="flex items-start justify-between">
          <Mark width={34} height={34} className="drop-shadow-[0_0_10px_rgba(245,176,65,0.8)]" />
          <button onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:text-slate-200">
            <IconClose width={18} height={18} />
          </button>
        </div>
        <AboutText dayNumber={dayNumber} />
        <p className="mt-4 border-t border-white/10 pt-3 font-serif text-[17px] italic leading-snug text-star">
          {ANCHOR_VERSE.text}
          <span className="mt-1 block font-sans text-[11px] not-italic tracking-[0.12em] text-gold">{ANCHOR_VERSE.ref.toUpperCase()}</span>
        </p>
        <p className="mt-3 text-[11px] text-slate-500">{APP_NAME} by <CompanyLink /></p>
      </motion.div>
    </>
  );
}
