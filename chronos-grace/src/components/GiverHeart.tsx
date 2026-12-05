import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { formatDate, parseISODate } from "../lib/dates";
import { GIFT_CARD_VERSE, giftPhase, type GiftState } from "../lib/gifts";
import { APP_NAME } from "../lib/brand";

/** Violet from the sky's nebula. */
export const GIVER_VIOLET = "#B98BFF";
const HEART = "M12 21s-7.5-4.6-9.6-9.3C.9 8.4 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.7 3.9 4.2 7.2C19.5 16.4 12 21 12 21z";

export function HeartGlyph({ size, pulse }: { size: number; pulse: boolean }) {
  return (
    <span aria-hidden className={`giver-wrap ${pulse ? "giver-halo" : ""}`}>
      <svg width={size} height={size} viewBox="0 0 24 24" className={pulse ? "giver-pulse" : "giver-still"}>
        <path d={HEART} fill={GIVER_VIOLET} />
      </svg>
    </span>
  );
}

/** The heart beside the name: pulses for the first week after a gift, then still for good. */
export function GiverHeart({ gift, onOpen }: { gift: GiftState | null; onOpen: () => void }) {
  const phase = giftPhase(gift);
  if (phase === "none") return null;
  return (
    <button onClick={onOpen} aria-label="Blessed Giver" className="-m-1.5 inline-grid place-items-center p-1.5 align-middle">
      <HeartGlyph size={22} pulse={phase === "new"} />
    </button>
  );
}

/** The small print under the name. */
export function giverLine(gift: GiftState | null): string | null {
  const phase = giftPhase(gift);
  return phase === "new" ? "Thank you for your gift ♥" : phase === "lasting" ? "Blessed Giver" : null;
}

/** The line under the name, tappable like the heart, with a small chevron so it reads as something to open. */
export function GiverLine({ gift, onOpen }: { gift: GiftState | null; onOpen: () => void }) {
  const line = giverLine(gift);
  if (!line) return null;
  return (
    <button onClick={onOpen} className="mt-1.5 inline-flex items-center gap-1 text-[13px] text-[#D9C2FF] active:opacity-70">
      {line}<span aria-hidden className="text-[15px] leading-none text-[#B98BFF]/80">›</span>
    </button>
  );
}

/** Tapping the heart: when it was given, a verse, and thanks. */
export function GiftCard({ gift, onClose }: { gift: GiftState; onClose: () => void }) {
  const d = parseISODate(new Date(gift.lastAt).toLocaleDateString("en-CA"));
  // Above the tab bar: the Profile page sits in its own layer.
  return createPortal(
    <>
      <motion.button aria-label="Close" onClick={onClose} className="fixed inset-0 z-[60] cursor-default bg-[#04060c]/55 backdrop-blur-[6px]"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div role="dialog" aria-modal="true" aria-labelledby="giver-title"
        className="fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-[61] mx-auto max-h-[85dvh] max-w-md overflow-y-auto rounded-[28px] border border-[#B98BFF]/30 bg-[rgba(16,14,32,0.97)] px-5 pb-4 pt-6 text-center shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}>
        <span className="mx-auto block w-fit"><HeartGlyph size={56} pulse={giftPhase(gift) === "new"} /></span>
        <h2 id="giver-title" className="mt-3 font-serif text-[26px] leading-tight text-star">Blessed Giver</h2>
        {d && <p className="mt-1 text-[13.5px] text-[#D9C2FF]">Given with love on {formatDate(d, false)}</p>}
        <p className="mt-4 font-serif text-[17px] italic leading-snug text-[#EDE3FF]">“{GIFT_CARD_VERSE.text}”</p>
        <p className="mt-1.5 text-xs text-slate-400">{GIFT_CARD_VERSE.ref}</p>
        <p className="mt-4 text-[13px] leading-relaxed text-slate-400">Thank you for helping {APP_NAME} carry the Word to many.</p>
        <button onClick={onClose} className="btn-primary mt-4 w-full">Thank you</button>
      </motion.div>
    </>,
    document.body,
  );
}
