import { ANCHOR_VERSE } from "../lib/brand";

/** The quiet Genesis 1:14 anchor beneath the main card: low-contrast, never competing with the stars. */
export function AnchorVerse({ className = "" }: { className?: string }) {
  return (
    <p className={`mx-auto max-w-[22rem] [@media(max-height:540px)]:hidden text-balance text-center text-[11.5px] leading-snug text-slate-300/60 ${className}`}>
      <span className="font-serif text-[13px] italic">“{ANCHOR_VERSE.text}”</span>
      <span className="ml-1.5 whitespace-nowrap text-[10px] uppercase tracking-[0.18em] text-slate-400/70">{ANCHOR_VERSE.ref}</span>
    </p>
  );
}
