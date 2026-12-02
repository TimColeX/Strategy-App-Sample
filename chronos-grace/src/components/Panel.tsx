import { motion } from "framer-motion";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { IconClose } from "./icons";
import { APP_NAME } from "../lib/brand";

/** Uppercase headings, except the app name keeps its small "i". */
function Heading({ text }: { text: ReactNode }) {
  if (typeof text !== "string" || !text.includes(APP_NAME)) return <>{text}</>;
  return <>{text.split(APP_NAME).flatMap((part, i) => (i ? [<span key={i} className="normal-case">{APP_NAME}</span>, part] : [part]))}</>;
}

/** Full-height frosted panel that slides up over the sanctuary. */
export function Panel({ title, onClose, children, rose = false }: { title: string; onClose: () => void; children: ReactNode; /** Rose-gold heading, for days that matter. */ rose?: boolean }) {
  // Rendered at the top level so a sheet always covers the tab bar, whichever screen opened it.
  return createPortal(
    <motion.div
      className="fixed inset-0 z-40 flex flex-col justify-end"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="absolute inset-0 bg-obsidian/40" onClick={onClose} />
      <motion.section
        role="dialog"
        aria-label={title}
        className="glass glass-solid relative mx-auto flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-[28px] pb-[env(safe-area-inset-bottom)]"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 30, stiffness: 260 }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => { if (info.offset.y > 120) onClose(); }}
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-white/20" />
        <header className="flex items-center justify-between px-6 pb-2 pt-3">
          <h2 className={`text-xs font-medium uppercase tracking-[0.25em] ${rose ? "text-[#FFC7B5]" : "text-gold/90"}`}><Heading text={title} /></h2>
          <button onClick={onClose} aria-label="Close" className="-mr-2 rounded-full p-2 text-slate-300 hover:bg-white/5">
            <IconClose width={20} height={20} />
          </button>
        </header>
        <div className="overflow-y-auto overscroll-contain px-6 pb-8">{children}</div>
      </motion.section>
    </motion.div>,
    document.body,
  );
}

export function VerseBlock({ text, refText, compact = false, translation = "KJV", credit }: { text: string; refText: string; compact?: boolean; translation?: string; credit?: string | null }) {
  return (
    <figure className={`rounded-2xl border border-white/5 bg-white/[0.03] ${compact ? "px-4 py-3" : "px-5 py-4"}`}>
      <blockquote className={`font-serif italic leading-snug text-star/95 ${compact ? "line-clamp-3 text-[17px]" : "text-[21px]"}`}>
        “{text}”
      </blockquote>
      <figcaption className="mt-2 text-[11px] font-medium uppercase tracking-[0.2em] text-gold/80">
        {refText} <span className="text-slate-500">· {translation}</span>
      </figcaption>
      {credit && <p className="mt-1.5 text-[11px] text-slate-500">Chosen by {credit}</p>}
    </figure>
  );
}
