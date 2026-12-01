import { useMemo, useState } from "react";
import { fmt, formatAge, formatDate, weekday } from "../lib/dates";
import type { MilestoneDetail, MilestoneKind } from "../lib/milestones";
import { scriptureForMilestone } from "../lib/scripture";
import { Panel, VerseBlock } from "./Panel";
import { IconShare } from "./icons";
import { CARD_WINDOW_DAYS, SignedCardPanel } from "./SignedCardPanel";

export function countdownLabel(d: number) {
  if (d === 0) return "Today";
  if (d > 0) return `in ${fmt(d)} day${d === 1 ? "" : "s"}`;
  return `${fmt(-d)} day${d === -1 ? "" : "s"} ago`;
}

export function MilestoneCard({ m, onClose, onShare, isToday, ownerName }: { m: MilestoneDetail; onClose: () => void; onShare: () => void; isToday: boolean; ownerName: string }) {
  const verse = scriptureForMilestone(m);
  return (
    <Panel title={isToday ? "Today" : m.daysRemaining > 0 ? "Upcoming milestone" : "Milestone"} onClose={onClose}>
      <p className="text-[30px] font-semibold uppercase tracking-[0.12em] text-star">Day {fmt(m.dayNumber)}</p>
      <p className="font-serif text-2xl italic text-gold">{m.title}</p>
      {m.subtitle && <p className="text-sm text-slate-400">{m.subtitle}</p>}
      <dl className="my-4 grid grid-cols-3 gap-2 text-[13px] leading-snug">
        <Stat label="Date" value={`${weekday(m.date)}, ${formatDate(m.date, false)}`} />
        <Stat label={m.daysRemaining >= 0 ? "Countdown" : "Passed"} value={countdownLabel(m.daysRemaining)} accent={m.daysRemaining > 0} />
        <Stat label="Age then" value={formatAge(m.age)} />
      </dl>
      <VerseBlock text={verse.text} refText={verse.ref} />
      {m.daysRemaining === 0 ? (
        <button onClick={onShare} className="btn-primary mt-5 flex w-full items-center justify-center gap-2">
          <IconShare width={18} height={18} /> Share this milestone
        </button>
      ) : m.daysRemaining > 0 ? (
        // Milestones are shared on the day they arrive, never ahead of time.
        <p className="mt-5 rounded-2xl border border-white/5 bg-white/[0.03] px-4 py-3 text-center text-sm text-slate-400">
          ✦ You can share this on {formatDate(m.date)}, the day it arrives.
        </p>
      ) : null}
      {m.title !== "Today" && m.daysRemaining >= -7 && m.daysRemaining <= CARD_WINDOW_DAYS && (
        <SignedCardPanel self honoree={ownerName || "You"} organizer={ownerName} occasion={{ date: m.date, daysAway: m.daysRemaining, dayNumber: m.dayNumber, title: m.title }} flash={() => {}} />
      )}
    </Panel>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-xl bg-white/[0.03] px-3 py-2.5">
      <dt className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{label}</dt>
      <dd className={`mt-0.5 ${accent ? "text-beacon" : "text-slate-100"}`}>{value}</dd>
    </div>
  );
}

const FILTERS: { key: string; label: string; kinds: MilestoneKind[] }[] = [
  { key: "all", label: "All", kinds: ["major", "round", "pattern", "time"] },
  { key: "round", label: "Thousands", kinds: ["major", "round"] },
  { key: "fun", label: "Patterns & time", kinds: ["pattern", "time"] },
];

export function MilestoneList({ items, onPick, onClose }: { items: MilestoneDetail[]; onPick: (m: MilestoneDetail) => void; onClose: () => void }) {
  const [filter, setFilter] = useState("all");
  const [showPast, setShowPast] = useState(false);
  const list = useMemo(() => {
    const kinds = FILTERS.find((f) => f.key === filter)!.kinds;
    return items.filter((m) => kinds.includes(m.kind) && (showPast ? m.daysRemaining < 0 : m.daysRemaining >= 0));
  }, [items, filter, showPast]);
  return (
    <Panel title="Milestones" onClose={onClose}>
      {/* Two equal rows: when (upcoming or past), then which kind. */}
      <div className="mb-4 space-y-2">
        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Upcoming or past">
          {[false, true].map((past) => (
            <button key={String(past)} role="tab" aria-selected={showPast === past} onClick={() => setShowPast(past)}
              className={`chip whitespace-nowrap text-center ${showPast === past ? "chip-on" : ""}`}>{past ? "Past" : "Upcoming"}</button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {FILTERS.map((f) => (
            <button key={f.key} onClick={() => setFilter(f.key)} className={`chip whitespace-nowrap px-1 text-center ${filter === f.key ? "chip-on" : ""}`}>{f.label}</button>
          ))}
        </div>
      </div>
      <ul className="divide-y divide-white/5">
        {(showPast ? [...list].reverse() : list).map((m) => (
          <li key={m.dayNumber}>
            <button onClick={() => onPick(m)} className="flex w-full items-center gap-4 py-3 text-left">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${m.daysRemaining < 0 ? "bg-gold" : m.kind === "major" ? "bg-amber shadow-[0_0_10px_#FF9F1C]" : "bg-beacon shadow-[0_0_10px_#38BDF8]"}`} />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-slate-100">Day {fmt(m.dayNumber)} <span className="font-normal text-slate-400">· {m.title.startsWith("Day") || m.title.startsWith("Binary") ? m.subtitle : m.title}</span></span>
                <span className="block text-xs text-slate-500">{formatDate(m.date)} · age {m.age.years}</span>
              </span>
              <span className={`shrink-0 text-xs ${m.daysRemaining >= 0 ? "text-beacon" : "text-slate-500"}`}>{countdownLabel(m.daysRemaining)}</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="py-6 text-center text-sm text-slate-500">Nothing here yet.</li>}
      </ul>
    </Panel>
  );
}
