import { useState } from "react";
import { bookName } from "../lib/bible";
import { updateSettings, useReaderSettings } from "../lib/bibleStore";
import { planStatus, usePlan } from "../lib/biblePlan";
import { formatPercent, startNewJourney, streak, summary, useJourney } from "../lib/bibleProgress";
import { Panel } from "./Panel";

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Your Bible journey: progress, days in the Word, continue reading, start again. */
export function JourneySheet({ onClose, onContinue, onDays }: { onClose: () => void; onContinue: () => void; /** Your days in the Word (the calendar); `options` = open on the plan options. */ onDays: (options?: boolean) => void }) {
  const j = useJourney();
  const s = summary(j.done);
  const st = streak(j.days);
  const pos = useReaderSettings();
  const plan = planStatus(usePlan());
  const planNext = plan && !plan.finished && !plan.paused ? plan.next : null;
  const [confirm, setConfirm] = useState(false);
  const r = 46, C = 2 * Math.PI * r;
  return (
    <Panel title="Your Bible journey" onClose={onClose}>
      <div className="flex flex-col items-center pt-2 text-center">
        <div className="relative h-36 w-36">
          <svg viewBox="0 0 104 104" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="52" cy="52" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
            <circle cx="52" cy="52" r={r} fill="none" stroke="#F5B041" strokeWidth="5" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, s.percent / 100))} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-serif text-[34px] leading-none text-[#E8D5A8] [font-variant-numeric:lining-nums]">{formatPercent(s.percent)}</span>
            <span className="mt-1 text-[10px] uppercase tracking-[0.2em] text-slate-500">of the Bible</span>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-400">Journey begun {fmtDate(j.startedAt)}</p>
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
        <Stat label="Chapters" value={`${s.chapters}`} sub="of 1,189" />
        <Stat label="Read" value={`${s.read}`} sub="chapters" />
        <Stat label="Heard" value={`${s.listened}`} sub="chapters" />
      </dl>

      <button onClick={() => onDays()} className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-gold/20 bg-gold/[0.05] px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
        <p className="text-slate-100">
          {st.current > 0 ? <>✦ {st.current} {st.current === 1 ? "day" : "days"} in the Word</> : "Days in the Word"}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          {st.current > 0
            ? st.today ? `Today is counted. Your best run is ${st.best} ${st.best === 1 ? "day" : "days"}.` : "Read or listen to a chapter today to keep it going."
            : st.best > 0 ? `Your best run is ${st.best} ${st.best === 1 ? "day" : "days"}. Any chapter today begins a new one.` : "Each day you finish a chapter, read or heard, counts."}
        </p>
        </span>
        <span className="shrink-0 text-[13px] font-medium text-gold">See my days ›</span>
      </button>

      {planNext
        ? <button onClick={() => { updateSettings({ b: planNext[0], c: planNext[1] }); onContinue(); }} className="btn-primary mt-4 w-full">Today's reading · Day {plan!.day} · {bookName(planNext[0])} {planNext[1]}</button>
        : <button onClick={onContinue} className="btn-primary mt-4 w-full">Continue reading · {bookName(pos.b)} {pos.c}</button>}
      {plan && !plan.finished && (
        <button onClick={() => onDays(true)} className="mt-3 w-full py-1 text-center text-[12.5px] text-slate-300 underline decoration-slate-500 underline-offset-4">
          Plan options · pause, change pace or end
        </button>
      )}

      {confirm ? (
        <div className="mt-3 rounded-2xl border border-gold/20 bg-gold/[0.04] p-4">
          <p className="text-sm text-slate-300">Start again at 0%? This journey ({formatPercent(s.percent)}) will be kept below, and your highlights and bookmarks stay as they are.</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setConfirm(false)} className="btn-ghost flex-1">Keep going</button>
            <button onClick={() => { startNewJourney(); setConfirm(false); }} className="btn-ghost flex-1 border-gold/40 text-gold">Start a new journey</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setConfirm(true)} className="btn-ghost mt-2 w-full text-slate-300">Start a new journey</button>
      )}

      {j.history.length > 0 && (
        <div className="mt-6">
          <span className="label">Past journeys</span>
          <ul className="divide-y divide-white/5">
            {j.history.map((h) => (
              <li key={h.startedAt} className="flex items-center justify-between py-3 text-sm">
                <span className="text-slate-300">{fmtDate(h.startedAt)} – {fmtDate(h.endedAt)}</span>
                <span className={h.percent >= 100 ? "text-gold" : "text-slate-400"}>
                  {h.percent >= 100 ? "✦ Completed" : `${formatPercent(h.percent)} · ${h.chapters} ch.`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl bg-white/[0.03] px-2 py-2.5">
      <dt className="text-[10px] uppercase tracking-[0.18em] text-slate-500">{label}</dt>
      <dd className="mt-0.5 font-serif text-2xl leading-tight text-slate-100 [font-variant-numeric:lining-nums]">{value}</dd>
      <dd className="text-[11px] text-slate-500">{sub}</dd>
    </div>
  );
}
