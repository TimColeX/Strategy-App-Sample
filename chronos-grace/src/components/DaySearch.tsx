import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { formatDate } from "../lib/dates";
import { searchDays, type DayHit, type SearchCtx } from "../lib/daySearch";
import { IconSearch } from "./icons";

/** One row of equal pills. Today and All stars move the sky; the other two fill the list. */
const CHIPS: { label: string; heading?: string; q?: string; action?: "today" | "whole" }[] = [
  { label: "Today", action: "today" },
  { label: "Milestones", heading: "Next milestones", q: "" },
  { label: "Birthdays", heading: "Next birthdays", q: "birthday" },
  { label: "All stars", action: "whole" },
];

/**
 * Drop-down search from the star button: a day number, a date or a milestone
 * name. Picking a result hands back its row's position so the app can shrink
 * it into a point of light that flies to the star.
 */
export function DaySearch({ ctx, onPick, onToday, onWholeLife, onClose }: {
  ctx: SearchCtx;
  onPick: (hit: DayHit, from: DOMRect) => void;
  onToday: () => void;
  onWholeLife: () => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [chip, setChip] = useState("Milestones");
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchDays(q, ctx), [q, ctx]);
  useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 250);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => { clearTimeout(t); removeEventListener("keydown", esc); };
  }, [onClose]);
  const typed = q.trim().length > 0 && !CHIPS.some((c) => c.q === q);

  return (
    <>
      <motion.button aria-label="Close search" className="pointer-events-auto fixed inset-0 z-30 cursor-default bg-[#04060c]/55"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div role="dialog" aria-label="Find a day"
        className="pointer-events-auto absolute inset-x-4 top-[calc(max(0.75rem,var(--sat))+5.25rem)] max-h-[calc(100dvh-var(--tabbar)-max(0.75rem,var(--sat))-6rem)] overflow-y-auto z-40 mx-auto max-w-md rounded-[22px] border border-white/10 bg-[rgba(16,20,34,0.82)] p-3 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-xl"
        style={{ transformOrigin: "top right" }}
        initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.3 }}
        transition={{ type: "spring", damping: 26, stiffness: 320 }}>
        <label className="flex h-11 items-center gap-2.5 rounded-[14px] bg-white/[0.06] px-3.5 focus-within:ring-1 focus-within:ring-gold/50">
          <IconSearch width={17} height={17} className="shrink-0 text-slate-400" />
          <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setChip(""); }} inputMode="search" enterKeyHint="search"
            placeholder="Day, date or milestone" aria-label="Day number, date or milestone"
            onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) onPick(hits[0], (e.currentTarget.closest("[role=dialog]") as HTMLElement).getBoundingClientRect()); }}
            className="min-w-0 flex-1 bg-transparent text-[16px] text-slate-100 placeholder:text-slate-500 focus:outline-none" />
          {q && <button onClick={() => { setQ(""); setChip("Milestones"); input.current?.focus(); }} aria-label="Clear" className="text-[13px] text-slate-500">Clear</button>}
        </label>
        <div className="mt-2.5 grid grid-cols-4 gap-1.5">
          {CHIPS.map((c) => (
            <button key={c.label} onClick={() => {
              if (c.action === "today") return onToday();
              if (c.action === "whole") return onWholeLife();
              setQ(c.q ?? ""); setChip(c.label);
            }} className={`h-9 min-w-0 whitespace-nowrap rounded-full border px-0.5 text-[clamp(11px,3.2vw,13px)] tracking-[-0.01em] transition ${chip === c.label ? "border-gold/40 bg-gold/15 text-gold" : "border-white/10 bg-white/[0.05] text-slate-300"}`}>
              {c.label}
            </button>
          ))}
        </div>
        <p className="px-2 pb-1 pt-3 text-[10px] font-medium uppercase tracking-[0.22em] text-slate-500">{typed ? "Matches" : CHIPS.find((c) => c.label === chip)?.heading ?? "Results"}</p>
        {hits.length === 0 ? (
          <p className="px-2 pb-2 text-[13px] text-slate-400">{typed ? "No day found. Try a number like 20000, a date like 14 Feb 2009, or a word like binary." : "Nothing to show yet."}</p>
        ) : (
          <ul className="grid gap-0.5">
            {hits.map((h, i) => (
              <li key={`${h.dayNumber}-${h.title}`}>
                <button onClick={(e) => onPick(h, e.currentTarget.getBoundingClientRect())}
                  className={`grid w-full grid-cols-[1.25rem_1fr] items-center gap-3 rounded-[14px] px-2 py-2.5 text-left transition hover:bg-white/[0.05] ${i === 0 && typed ? "bg-gold/[0.09]" : ""}`}>
                  <span className={`h-2 w-2 justify-self-center rounded-full ${h.daysAway > 0 ? "bg-[#FFF3D6] shadow-[0_0_8px_#F5B041]" : h.daysAway === 0 ? "bg-beacon shadow-[0_0_8px_#6FC3FF]" : "bg-slate-500"}`} />
                  <span className="min-w-0">
                    <span className="block text-[14px] leading-snug text-slate-100">{h.title}</span>
                    <span className="block text-[11.5px] text-slate-400">
                      {h.title.startsWith("Day ") ? "" : `Day ${h.dayNumber.toLocaleString("en-US")} · `}{formatDate(h.date, false)} · <span className={h.daysAway > 0 ? "text-beacon" : ""}>{h.when}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </motion.div>
    </>
  );
}
