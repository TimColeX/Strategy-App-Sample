import { useState } from "react";
import { DateField } from "./DateField";
import { Panel } from "./Panel";
import { IconShare } from "./icons";
import { daysLived, diffDays, fmt, formatDate, parseISODate, toISO, weekday, type YMD } from "../lib/dates";
import {
  MAX_UPCOMING, YEARS_AHEAD, ago, countShort, countdown, daysUntil, memories, newId, upcoming, type MyDay,
} from "../lib/myDays";

/** Rose-gold, the colour of days that matter. */
const ROSE = "#FFC7B5";
const twin = "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] transition active:scale-[0.98]";
export const rosePrimary = `${twin} bg-gradient-to-b from-[#FFD0C0] to-[#F4A893] font-semibold text-[#2A1410]`;
export const roseGhost = `${twin} border border-white/15 bg-white/[0.03] font-medium text-slate-100`;
const roseDanger = `${twin} border border-[#FDA4AF]/35 bg-transparent font-medium text-[#FDA4AF]`;

export function RoseDot({ size = 12, dim = false }: { size?: number; dim?: boolean }) {
  return (
    <span aria-hidden className="block shrink-0 rounded-full"
      style={dim
        ? { width: size - 2, height: size - 2, background: "#FFE4DA", opacity: 0.8 }
        : { width: size, height: size, background: ROSE, boxShadow: "0 0 12px 3px rgba(255,170,150,0.6)" }} />
  );
}

const short = (ymd: YMD) => `${weekday(ymd).slice(0, 3)} ${formatDate(ymd, false)}`;

/** The You page card: the days ahead, a way to add one, and the memories. */
export function MyDaysCard({ days, birth, today, inclusive, onOpen, onAdd }: {
  days: MyDay[]; birth: YMD; today: YMD; inclusive: boolean;
  onOpen: (d: MyDay) => void; onAdd: () => void;
}) {
  const ahead = upcoming(days, today), past = memories(days, today);
  const full = ahead.length >= MAX_UPCOMING;
  return (
    <section aria-label="Days I'm looking forward to" className="rounded-3xl border border-[#FFBEAA]/[0.28] bg-[#FFAA96]/[0.05] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[16px] font-semibold text-[#FFF3EE]">Days I'm looking forward to</h2>
        <span className="text-xs text-slate-400">{ahead.length} of {MAX_UPCOMING} · private</span>
      </div>
      <p className="mt-1 text-[13px] leading-snug text-slate-400">
        The few days ahead you'll remember for the rest of your life: a wedding, a birth, a new beginning. Each one is a rose-gold star in your sky.
      </p>
      {ahead.length > 0 && (
        <ul className="mt-3">
          {ahead.map((d) => {
            const ymd = parseISODate(d.date)!, n = daysUntil(d, today);
            return (
              <li key={d.id} className="border-t border-white/[0.06]">
                <button onClick={() => onOpen(d)} className="flex min-h-[60px] w-full items-center gap-3 text-left">
                  <span className="mx-2"><RoseDot /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-slate-100">{d.name}</span>
                    <span className="mt-0.5 block text-[12.5px] text-slate-400">{short(ymd)} · Day {fmt(daysLived(birth, ymd, inclusive))}</span>
                  </span>
                  <span className="shrink-0 text-[12.5px] text-[#FFD3C4]">{countShort(n)}</span>
                  <span aria-hidden className="shrink-0 text-slate-500">›</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button onClick={onAdd} disabled={full}
        className="mt-2 h-11 w-full rounded-full border border-dashed border-[#FFBEAA]/45 text-[14px] font-medium text-[#FFD3C4] transition active:scale-[0.98] disabled:opacity-40">
        + Add a day that matters
      </button>
      <p className="mt-2 text-center text-xs text-slate-500">
        {full ? "You have three days ahead. When one has passed, you can add another." : "Choose up to three. Keep them for the days that truly matter."}
      </p>
      {past.length > 0 && (
        <div className="mt-4 border-t border-white/[0.06] pt-3.5">
          <p className="text-[11px] uppercase tracking-[0.24em] text-slate-400">Memories</p>
          <ul className="mt-1">
            {past.map((d) => {
              const ymd = parseISODate(d.date)!;
              return (
                <li key={d.id}>
                  <button onClick={() => onOpen(d)} className="flex min-h-[52px] w-full items-center gap-3 text-left">
                    <span className="mx-[9px]"><RoseDot size={12} dim /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] text-slate-200">{d.name}</span>
                      <span className="mt-0.5 block text-[12.5px] text-slate-500">{formatDate(ymd, false)} · Day {fmt(daysLived(birth, ymd, inclusive))} · {ago(diffDays(ymd, today))}</span>
                    </span>
                    <span aria-hidden className="shrink-0 text-slate-600">›</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Add or edit a day that matters. A memory keeps its date; only its name and why can change. */
export function MyDayEditor({ day, initialDate, birth, today, inclusive, onClose, onSave, onDelete }: {
  day?: MyDay; initialDate?: string; birth: YMD; today: YMD; inclusive: boolean;
  onClose: () => void; onSave: (d: MyDay, isNew: boolean) => void; onDelete?: (d: MyDay) => void;
}) {
  const [name, setName] = useState(day?.name ?? "");
  const [date, setDate] = useState(day?.date ?? initialDate ?? toISO(today));
  const [why, setWhy] = useState(day?.why ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const past = !!day && day.date < toISO(today);
  const ymd = parseISODate(date)!;
  const n = diffDays(today, ymd);
  const save = () => {
    if (!name.trim()) { setError("Give your day a name."); return; }
    onSave({ id: day?.id ?? newId(), name: name.trim().slice(0, 60), date, ...(why.trim() ? { why: why.trim().slice(0, 140) } : {}) }, !day);
  };
  return (
    <Panel title="A day I’m looking forward to" onClose={onClose} rose>
      <div className="space-y-5 pt-1">
        <label className="block">
          <span className="label">Name</span>
          <input className="field" value={name} maxLength={60} autoFocus={!day} placeholder="Our wedding"
            onChange={(e) => { setName(e.target.value); setError(""); }} />
          <span className="mt-1.5 block text-[12.5px] text-slate-500">e.g. Our wedding · Baby is due · Graduation · Ordination</span>
          {error && <span className="mt-1 block text-sm text-amber">{error}</span>}
        </label>
        {past ? (
          <div>
            <span className="label">Date</span>
            <p className="text-[15px] text-slate-200">{formatDate(ymd)} · Day {fmt(daysLived(birth, ymd, inclusive))}</p>
            <p className="mt-1 text-[12.5px] text-[#FFD3C4]">A memory now: {ago(-n)}</p>
          </div>
        ) : (
          <div>
            <DateField label="Date" value={date} onChange={setDate} future={YEARS_AHEAD} />
            <p className="mt-2 text-[12.5px] text-[#FFD3C4]">
              {weekday(ymd)} · {countdown(n)} · {n === 0 ? "you're on" : "you'll be on"} Day {fmt(daysLived(birth, ymd, inclusive))}
            </p>
          </div>
        )}
        <label className="block">
          <span className="label">Why it matters <span className="normal-case tracking-normal text-slate-500">(optional)</span></span>
          <textarea className="field h-[76px] resize-none leading-snug" value={why} maxLength={140} placeholder="The day we become one."
            onChange={(e) => setWhy(e.target.value)} />
        </label>
        <div className="flex items-center gap-2.5 rounded-2xl bg-white/[0.03] px-3.5 py-3 text-[13px] text-slate-400">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden className="shrink-0">
            <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          {past ? "Private to you. A reminder each year on the day." : "Private to you. A reminder a week before and on the day."}
        </div>
        {confirmDelete && day ? (
          <div className="rounded-2xl border border-[#FDA4AF]/25 p-3.5">
            <p className="text-[13.5px] text-slate-300">Remove “{day.name}” and its star?</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => setConfirmDelete(false)} className={roseGhost}>Keep</button>
              <button onClick={() => onDelete?.(day)} className={roseDanger}>Remove</button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {day ? <button onClick={() => setConfirmDelete(true)} className={roseDanger}>Delete</button>
              : <button onClick={onClose} className={roseGhost}>Cancel</button>}
            <button onClick={save} className={rosePrimary}>Save</button>
          </div>
        )}
      </div>
    </Panel>
  );
}

/** A day that matters, tapped in the sky or chosen from the list. */
export function MyDaySheet({ day, birth, today, inclusive, onClose, onEdit, onDelete, onShare }: {
  day: MyDay; birth: YMD; today: YMD; inclusive: boolean;
  onClose: () => void; onEdit: () => void; onDelete: () => void; onShare: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ymd = parseISODate(day.date)!;
  const n = diffDays(today, ymd);
  const dn = daysLived(birth, ymd, inclusive);
  const cells: [string, string, boolean][] = [
    ["Date", formatDate(ymd, false), false],
    n > 0 ? ["Countdown", countShort(n), true] : n === 0 ? ["Today", "It's the day", true] : ["Since", ago(-n).replace(" ago", ""), true],
    [n > 0 ? "You'll be on" : n === 0 ? "You're on" : "You were on", `Day ${fmt(dn)}`, false],
  ];
  return (
    <Panel title={n < 0 ? "A day that mattered · private" : "A day that matters · private"} onClose={onClose} rose>
      <div className="space-y-4 pt-1">
        <h3 className="font-serif text-[32px] leading-[1.05] text-[#FFF3EE]">{day.name}</h3>
        <div className="grid grid-cols-3 gap-2 text-center">
          {cells.map(([k, v, rose]) => (
            <div key={k} className="rounded-2xl bg-white/[0.04] px-1 py-2.5">
              <p className="text-[11px] text-slate-400">{k}</p>
              <p className={`mt-1 text-[14px] ${rose ? "text-[#FFD3C4]" : "text-slate-100"}`}>{v}</p>
            </div>
          ))}
        </div>
        {day.why && <p className="font-serif text-[18px] italic text-[#FFE4DA]">“{day.why}”</p>}
        <p className="text-[12.5px] text-slate-500">Only you can see this</p>
        {n === 0 && <button onClick={onShare} className={rosePrimary}><IconShare width={16} height={16} /> Share card</button>}
        {confirmDelete ? (
          <div className="rounded-2xl border border-[#FDA4AF]/25 p-3.5">
            <p className="text-[13.5px] text-slate-300">Remove “{day.name}” and its star?</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => setConfirmDelete(false)} className={roseGhost}>Keep</button>
              <button onClick={onDelete} className={roseDanger}>Remove</button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={onEdit} className={roseGhost}>Edit</button>
            <button onClick={() => setConfirmDelete(true)} className={roseDanger}>Delete</button>
          </div>
        )}
      </div>
    </Panel>
  );
}

/** From the Home pill: all the days ahead (today's first, if one is today), soonest first. */
export function MyDaysList({ days, birth, today, inclusive, onOpen, onClose }: {
  days: MyDay[]; birth: YMD; today: YMD; inclusive: boolean; onOpen: (d: MyDay) => void; onClose: () => void;
}) {
  return (
    <Panel title="Days I'm looking forward to" rose onClose={onClose}>
      <ul className="pt-1">
        {days.map((d, i) => {
          const ymd = parseISODate(d.date)!, n = daysUntil(d, today);
          return (
            <li key={d.id} className={i ? "border-t border-white/[0.06]" : ""}>
              <button onClick={() => onOpen(d)} className="flex min-h-[64px] w-full items-center gap-3 text-left">
                <span className="mx-2"><RoseDot /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] text-slate-100">{d.name}</span>
                  <span className="mt-0.5 block text-[12.5px] text-slate-400">{short(ymd)} · Day {fmt(daysLived(birth, ymd, inclusive))}</span>
                </span>
                <span className="shrink-0 text-[12.5px] text-[#FFD3C4]">{n === 0 ? "Today" : countShort(n)}</span>
                <span aria-hidden className="shrink-0 text-slate-500">›</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-center text-xs text-slate-500">Tap a day to fly to its star.</p>
    </Panel>
  );
}
