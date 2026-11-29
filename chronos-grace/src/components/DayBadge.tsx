import { fmt } from "../lib/dates";
import { Mark } from "./icons";

/** A small "✦ Day 18,460" pill, so your day is always in view on every tab. */
export function DayBadge({ day }: { day: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/20 bg-gold/[0.07] py-1 pl-1.5 pr-3 text-[11px] font-medium uppercase tracking-[0.16em] text-[#E8D5A8]">
      <Mark width={16} height={16} aria-hidden />
      Day <span className="tabular-nums">{fmt(day)}</span>
    </span>
  );
}
