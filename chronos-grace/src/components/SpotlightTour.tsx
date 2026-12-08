import { useEffect, useLayoutEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { APP_NAME } from "../lib/brand";

/**
 * First-time welcome: the screen dims and a soft light circles one control at
 * a time, with a one-line tip. Tap anywhere for the next; Skip is always there.
 * Each stop names an element by its data-tour attribute; "sky" lights the
 * middle of the screen.
 */
export interface Stop { target: string; title: string; text: string }

export const TOUR: Stop[] = [
  { target: "find", title: "Find any day", text: "Tap the star to search a milestone, a birthday or a date from your past. It flies you to that day's star." },
  { target: "play", title: "Today's blessing", text: "Tap play to hear today's verse and a short spoken blessing. The stars glow with the voice." },
  { target: "sky", title: "Your sky", text: "Every point of light is a day you have lived; the brightest is today. Drag to turn it, pinch to zoom, tap a bright star to see that milestone." },
  { target: "tabs", title: "Bible, Songs and Circle", text: "Read or listen to the whole Bible, play songs for your days, and add the people you love to your Circle, to bless them on days nobody else knows about." },
  { target: "about", title: `What ${APP_NAME} is`, text: "Tap the gold star any time for the story behind the app. You can replay this tour from Profile." },
];

const TOUR_KEY = "daystarius:tour-seen";
export const tourSeen = () => { try { return localStorage.getItem(TOUR_KEY) === "1"; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(TOUR_KEY, "1"); } catch { /* ignore */ } };

type Box = { x: number; y: number; w: number; h: number; r: number };

function measure(target: string): Box | null {
  const pad = 8;
  if (target === "sky") {
    const w = Math.min(innerWidth * 0.78, 340), h = Math.min(innerHeight * 0.36, 340);
    return { x: (innerWidth - w) / 2, y: innerHeight * 0.42 - h / 2, w, h, r: Math.min(w, h) / 2 };
  }
  const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  if (!el) return null;
  const b = el.getBoundingClientRect();
  if (!b.width) return null;
  const round = Math.abs(b.width - b.height) < 6;
  return { x: b.left - pad, y: b.top - pad, w: b.width + pad * 2, h: b.height + pad * 2, r: round ? (b.width + pad * 2) / 2 : 26 };
}

export function SpotlightTour({ onEnd }: { onEnd: () => void }) {
  const stops = TOUR;
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const stop = stops[i];

  useLayoutEffect(() => {
    const place = () => setBox(measure(stop.target));
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [stop.target]);

  const end = () => { markSeen(); onEnd(); };
  const next = () => (i + 1 < stops.length ? setI(i + 1) : end());
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") end(); else if (e.key === "Enter" || e.key === "ArrowRight" || e.key === " ") next(); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  // Tip below the light when it's in the top half, above it otherwise.
  const below = !box || box.y + box.h / 2 < innerHeight / 2;
  const tipStyle = box
    ? below ? { top: Math.min(box.y + box.h + 16, innerHeight - 220) } : { bottom: Math.max(innerHeight - box.y + 16, 16) }
    : { top: innerHeight * 0.4 };

  return (
    <motion.div className="fixed inset-0 z-[60] cursor-pointer" role="dialog" aria-label={`Welcome tour, step ${i + 1} of ${stops.length}`}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={next}>
      <svg className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <mask id="tour-hole">
            <rect width="100%" height="100%" fill="white" />
            {box && <motion.rect fill="black" initial={false} animate={{ x: box.x, y: box.y, width: box.w, height: box.h, rx: box.r }} transition={{ type: "spring", damping: 26, stiffness: 200 }} />}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(4,6,12,0.78)" mask="url(#tour-hole)" />
        {box && <motion.rect fill="none" stroke="rgba(245,176,65,0.75)" strokeWidth="1.5" initial={false}
          animate={{ x: box.x, y: box.y, width: box.w, height: box.h, rx: box.r }} transition={{ type: "spring", damping: 26, stiffness: 200 }} />}
      </svg>
      <AnimatePresence mode="wait">
        <motion.div key={i} className="absolute inset-x-4 mx-auto max-w-sm rounded-3xl border border-gold/25 bg-[rgba(14,18,32,0.95)] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.5)]"
          style={tipStyle} initial={{ opacity: 0, y: below ? -8 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          <p className="text-[10px] font-medium uppercase tracking-[0.3em] text-gold/80">{i + 1} of {stops.length}</p>
          <h2 className="mt-1 font-serif text-[24px] leading-tight text-star">{stop.title}</h2>
          <p className="mt-1.5 text-[14px] leading-relaxed text-slate-300">{stop.text}</p>
          <div className="mt-4 flex items-center justify-between">
            <button onClick={(e) => { e.stopPropagation(); end(); }} className="text-[13px] text-slate-400">Skip</button>
            <div className="flex items-center gap-3">
              <span className="flex gap-1.5" aria-hidden>{stops.map((_, k) => <i key={k} className={`h-1.5 rounded-full transition-all ${k === i ? "w-4 bg-gold" : "w-1.5 bg-white/25"}`} />)}</span>
              <button onClick={(e) => { e.stopPropagation(); next(); }} className="rounded-full bg-gold px-4 py-1.5 text-[13px] font-semibold text-[#111]">{i + 1 < stops.length ? "Next" : "Done"}</button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}
