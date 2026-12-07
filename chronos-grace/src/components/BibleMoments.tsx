import { motion } from "framer-motion";
import { useState } from "react";
import { createPortal } from "react-dom";
import { ArcStar, bibleIconPos } from "./ArcStar";
import { Panel } from "./Panel";
import { IconShare } from "./icons";
import { fmt, formatDate, parseISODate } from "../lib/dates";
import { describeReading, type BibleMilestone, type DayReading } from "../lib/bibleMoments";
import { formatPercent } from "../lib/bibleProgress";
import { carryOn, describeDay, endPlan, ORDERS, PACES, pausePlan, planDays, planStatus, resumePlan, startPlan, usePlan, type PlanOrder, type PlanPace } from "../lib/biblePlan";

const twin = "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] transition active:scale-[0.98]";
const goldPrimary = `${twin} bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] font-semibold text-[#111]`;
const ghost = `${twin} border border-white/15 bg-white/[0.03] font-medium text-slate-100`;

/** A Word star, tapped: what was read or heard that day. */
export function WordDaySheet({ iso, dayNumber, readings, onClose, onContinue }: {
  iso: string; dayNumber: number; readings: DayReading[]; onClose: () => void; onContinue: () => void;
}) {
  const lines = describeReading(readings);
  return (
    <Panel title="A day in the Word" onClose={onClose}>
      <div className="space-y-4 pt-1">
        <div>
          <h3 className="font-serif text-[30px] leading-[1.05] text-star">{formatDate(parseISODate(iso)!, true)}</h3>
          <p className="mt-1 text-[13px] text-slate-400">Day {fmt(dayNumber)}{readings.length ? ` · ${readings.length} chapter${readings.length === 1 ? "" : "s"}` : ""}</p>
        </div>
        {lines.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {lines.map((l) => <li key={l} className="rounded-full border border-gold/25 bg-gold/[0.08] px-3 py-1.5 text-[13px] text-[#F3E3BC]">{l}</li>)}
          </ul>
        ) : (
          <p className="text-[13.5px] text-slate-400">You spent time in the Word this day.</p>
        )}
        <p className="font-serif text-[17px] italic text-star/85">“Thy word is a lamp unto my feet, and a light unto my path.” <span className="not-italic text-[11px] uppercase tracking-[0.2em] text-gold/80">Psalm 119:105</span></p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onClose} className={ghost}>Close</button>
          <button onClick={onContinue} className={goldPrimary}>Continue reading</button>
        </div>
      </div>
    </Panel>
  );
}

/**
 * A Bible milestone: a shooting star crosses the sky, then a card with a verse.
 * Under Reduce Motion the card simply fades in.
 */
export function BibleMomentView({ moment, percent, chapters, reducedMotion, onShare, onClose }: {
  moment: BibleMilestone; percent: number; chapters: number; reducedMotion: boolean; onShare: () => void; onClose: () => void;
}) {
  const delay = reducedMotion ? 0 : 2.4;
  const [streaking, setStreaking] = useState(true);
  return createPortal(
    <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="absolute inset-0 bg-obsidian/45" onClick={onClose}
        initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay } }} />
      {!reducedMotion && streaking && (
        <ArcStar from={{ x: -40, y: window.innerHeight * 0.1 }} to={{ x: window.innerWidth + 40, y: window.innerHeight * 0.4 }}
          bow={-0.14} ms={2500} onDone={() => setStreaking(false)} />
      )}
      <motion.section role="dialog" aria-label={moment.title}
        className="glass glass-solid absolute inset-x-3 bottom-[calc(var(--tabbar)+0.5rem)] mx-auto max-w-md rounded-[28px] border border-gold/25 p-5 text-center"
        initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { delay, type: "spring", damping: 24 } }} exit={{ opacity: 0, y: 30 }}>
        <motion.span aria-hidden className="mx-auto block h-3 w-3 rounded-full bg-[#FFF3D6] shadow-[0_0_24px_8px_rgba(245,176,65,0.55)]"
          animate={reducedMotion ? undefined : { scale: [1, 1.35, 1] }} transition={{ duration: 2.4, repeat: Infinity }} />
        <p className="mt-4 text-[11px] uppercase tracking-[0.3em] text-gold/85">Your Bible journey</p>
        <h2 className="mt-1.5 font-serif text-[30px] leading-[1.1] text-star">{moment.title}</h2>
        <p className="mt-1.5 text-[13.5px] text-slate-300">{moment.line}</p>
        <p className="mt-1 text-[12px] text-slate-500">{formatPercent(percent)} · {chapters.toLocaleString("en-US")} chapters</p>
        <figure className="mt-4 rounded-2xl border border-white/5 bg-white/[0.03] px-4 py-3.5">
          <blockquote className="font-serif text-[18px] italic leading-snug text-star/95">“{moment.text}”</blockquote>
          <figcaption className="mt-2 text-[11px] uppercase tracking-[0.2em] text-gold/80">{moment.ref} · KJV</figcaption>
        </figure>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={onClose} className={ghost}>Close</button>
          <button onClick={onShare} className={goldPrimary}><IconShare width={16} height={16} /> Share</button>
        </div>
      </motion.section>
    </motion.div>,
    document.body,
  );
}

const WEEKS = 10;
type CalView = "weeks" | "year";
const VIEW_KEY = "astarinus:word-cal-view";
const readView = (): CalView => { try { return localStorage.getItem(VIEW_KEY) === "year" ? "year" : "weeks"; } catch { return "weeks"; } };
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * "Your days in the Word": the last ten weeks as a calendar of stars, gold on
 * each day with a chapter read or heard. Tapping a gold star opens that day.
 */
export function WordCalendar({ days, todayIso, chapters, percent, streak, next, reached, startSetup = false, onPick, onContinue, onReadPlan, onSeeStar, onReplay, onClose }: {
  days: string[]; todayIso: string; chapters: number; percent: number; streak: number;
  next: { title: string; progress: number; later: string[] } | null;
  /** The last milestone reached, if any: its shooting star can be watched again. */
  reached: string | null;
  /** Open straight on "Start your plan" (from the New Year moment). */
  startSetup?: boolean;
  onPick: (iso: string) => void; onContinue: () => void;
  /** Open the reader at a plan chapter. */
  onReadPlan: (b: number, c: number) => void;
  onSeeStar: () => void; onReplay: () => void; onClose: () => void;
}) {
  const planNow = usePlan();
  const plan = planStatus(planNow, todayIso);
  const [setup, setSetup] = useState(startSetup && !planNow);
  const [options, setOptions] = useState(false);
  const [view, setView] = useState<CalView>(readView);
  if (setup) return <PlanSetup onClose={onClose} onBack={() => setSetup(false)} restart={!!planNow} />;
  const set = new Set(days);
  const t = new Date(`${todayIso}T12:00:00`);
  const start = new Date(t); start.setDate(t.getDate() - ((t.getDay() + 6) % 7) - (WEEKS - 1) * 7); // a Monday, ten weeks back
  const cells = Array.from({ length: WEEKS * 7 }, (_, k) => { const d = new Date(start); d.setDate(start.getDate() + k); return d; });
  const inWindow = cells.filter((d) => d <= t && set.has(isoOf(d))).length;
  const pickView = (v: CalView) => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ } };
  // The year: the twelve months up to and including this one.
  const planStart = plan ? new Date(`${plan.plan.start}T12:00:00`) : null;
  const planEndIso = plan ? isoOf(new Date(plan.ends.y, plan.ends.m - 1, plan.ends.d)) : "";
  // With a plan, the year is the plan's own: twelve months from the month it began
  // (for two years, the twelve months that hold today).
  const yearFrom = planStart
    ? new Date(planStart.getFullYear(), planStart.getMonth() + 12 * Math.floor(((t.getFullYear() - planStart.getFullYear()) * 12 + t.getMonth() - planStart.getMonth()) / 12), 1)
    : new Date(t.getFullYear(), t.getMonth() - 11, 1);
  const months = Array.from({ length: plan && plan.total <= 120 ? Math.min(12, Math.max(3, (plan.ends.y - yearFrom.getFullYear()) * 12 + plan.ends.m - yearFrom.getMonth())) : 12 }, (_, k) => new Date(yearFrom.getFullYear(), yearFrom.getMonth() + k, 1));
  const ahead = (iso: string) => !!plan && iso > todayIso && iso >= plan.plan.start && iso <= planEndIso;
  const inYear = days.filter((iso) => iso >= isoOf(months[0]) && iso <= todayIso).length;
  return (
    <Panel title="Your days in the Word" onClose={onClose}>
      <div className="space-y-4 pt-1">
        <div role="tablist" aria-label="Calendar view" className="flex rounded-full bg-white/[0.05] p-[3px] text-[13px]">
          {([["weeks", `${WEEKS} weeks`], ["year", "Year"]] as const).map(([v, l]) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => pickView(v)}
              className={`flex-1 rounded-full py-1.5 transition ${view === v ? "bg-white/[0.1] font-medium text-star" : "text-slate-400"}`}>{l}</button>
          ))}
        </div>
        {plan && <PlanHeader s={plan} todayIso={todayIso} onRead={onReadPlan} />}
        {view === "weeks" ? (<>
        {!plan && <h3 className="font-serif text-[24px] leading-[1.1] text-star">
            {inWindow ? `${inWindow} day${inWindow === 1 ? "" : "s"} in the last ${WEEKS} weeks` : "Your first gold star is one chapter away"}
          </h3>}
          <div role="grid" aria-label={`The last ${WEEKS} weeks`} className="grid grid-cols-7">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} aria-hidden className="text-center text-[10.5px] text-slate-500">{d}</span>)}
            {cells.map((d) => {
              const iso = isoOf(d);
              if (d > t) return <span key={iso} aria-hidden />;
              const on = set.has(iso), isToday = iso === todayIso;
              const label = `${formatDate(parseISODate(iso)!, false)}${on ? ", in the Word" : ""}`;
              return (
                <button key={iso} disabled={!on} onClick={() => onPick(iso)} aria-label={label}
                  className={`mx-auto grid h-7 w-7 place-items-center rounded-full ${isToday ? "ring-1 ring-gold/60" : ""} ${on ? "active:scale-90" : "cursor-default"}`}>
                  <span className={on ? "h-[9px] w-[9px] rounded-full bg-[#FFE2A6] shadow-[0_0_8px_3px_rgba(245,176,65,0.55)]" : "h-[5px] w-[5px] rounded-full bg-white/15"} />
                </button>
              );
            })}
          </div>
        </>) : (<>
          {!plan && <h3 className="font-serif text-[24px] leading-[1.1] text-star">
            {inYear ? `${inYear} day${inYear === 1 ? "" : "s"} in the last 12 months` : "Your first gold star is one chapter away"}
          </h3>}
          <div className="grid grid-cols-3 gap-x-4 gap-y-3.5">
            {months.map((m) => {
              const y = m.getFullYear(), mo = m.getMonth(), dim = new Date(y, mo + 1, 0).getDate(), lead = (m.getDay() + 6) % 7;
              const isos = Array.from({ length: dim }, (_, i) => isoOf(new Date(y, mo, i + 1)));
              const count = isos.filter((iso) => iso <= todayIso && set.has(iso)).length;
              const name = m.toLocaleDateString("en-US", { month: "short" });
              return (
                <div key={name + y}>
                  <p className="mb-1 flex justify-between text-[11px]"><span className="text-slate-300">{name}</span><span className="tabular-nums text-gold">{count || ""}</span></p>
                  <div role="grid" aria-label={m.toLocaleDateString("en-US", { month: "long", year: "numeric" })} className="grid grid-cols-7">
                    {Array.from({ length: lead }, (_, i) => <span key={"l" + i} aria-hidden />)}
                    {isos.map((iso) => {
                      if (iso > todayIso) return ahead(iso)
                        ? <span key={iso} aria-hidden className="mx-auto grid h-[15px] w-[15px] place-items-center"><span className="h-[5px] w-[5px] rounded-full border border-gold/45" /></span>
                        : <span key={iso} aria-hidden className="h-[15px]" />;
                      const on = set.has(iso), isToday = iso === todayIso;
                      return (
                        <button key={iso} disabled={!on} onClick={() => onPick(iso)} aria-label={`${formatDate(parseISODate(iso)!, false)}${on ? ", in the Word" : ""}`}
                          className={`mx-auto grid h-[15px] w-[15px] place-items-center rounded-full ${isToday ? "ring-1 ring-gold/70" : ""} ${on ? "active:scale-90" : "cursor-default"}`}>
                          <span className={on ? "h-[6px] w-[6px] rounded-full bg-[#FFE2A6] shadow-[0_0_5px_1.5px_rgba(245,176,65,0.6)]" : "h-[3.5px] w-[3.5px] rounded-full bg-white/15"} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </>)}
        <div className="grid grid-cols-3 gap-2">
          {[plan ? [formatPercent(plan.percent), "of my plan"] : [chapters.toLocaleString("en-US"), chapters === 1 ? "chapter" : "chapters"], [String(streak), streak === 1 ? "day in a row" : "days in a row"], [formatPercent(percent), "of the Bible"]].map(([v, l]) => (
            <div key={l} className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-1 py-2.5 text-center">
              <p className="font-serif text-[22px] leading-none text-star tabular-nums">{v}</p>
              <p className="mt-1.5 text-[11px] text-slate-400">{l}</p>
            </div>
          ))}
        </div>
        {next && (
          <div className="rounded-2xl border border-gold/20 bg-gold/[0.06] px-4 py-3">
            <p className="text-[13px] text-[#F3E3BC]">Next shooting star: <span className="font-semibold">{next.title}</span></p>
            <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-[#F0A93A] to-[#F7C46C]" style={{ width: `${Math.max(2, next.progress * 100)}%` }} />
            </div>
            {next.later.length > 0 && <p className="mt-1.5 text-[11.5px] text-[#a99c80]">Then {next.later.length > 1 ? `${next.later.slice(0, -1).join(", ")} and ${next.later[next.later.length - 1]}` : next.later[0]}</p>}
            {reached && <button onClick={onReplay} className="mt-2 text-[12.5px] font-medium text-gold">Watch your {reached} shooting star again ›</button>}
          </div>
        )}
        {!next && reached && (
          <button onClick={onReplay} className="w-full rounded-2xl border border-gold/20 bg-gold/[0.06] px-4 py-3 text-left text-[13px] font-medium text-gold">Watch your {reached} shooting star again ›</button>
        )}
        {!plan && (
          <div className="rounded-[20px] border border-gold/30 bg-gold/[0.06] p-4">
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold/90">✦ Bible in a Year</p>
            <h4 className="mt-1.5 font-serif text-[20px] leading-tight text-star">Read the whole Bible in a year</h4>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-300">About 15 minutes a day. Your year starts today, so you're never behind. Gentler and shorter paces too.</p>
            <button onClick={() => setSetup(true)} className={`${goldPrimary} mt-3`}>Start my year</button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button onClick={onSeeStar} className={`${ghost} !text-gold`}><span aria-hidden className="text-[13px]">✦</span> See shooting star</button>
          {plan?.next
            ? <button onClick={() => onReadPlan(plan.next![0], plan.next![1])} className={goldPrimary}>{plan.behind > 0 ? "Catch up" : "Today's reading"}</button>
            : <button onClick={onContinue} className={goldPrimary}>Continue reading</button>}
        </div>
        {plan && <div>{options
          ? <PlanOptions paused={plan.paused} onChange={() => { setOptions(false); setSetup(true); }} onClose={() => setOptions(false)} todayIso={todayIso} />
          : <button onClick={() => setOptions(true)} className="w-full py-1 text-center text-[12.5px] text-slate-300 underline decoration-slate-500 underline-offset-4">Plan options · pause, change pace or end</button>}</div>}
      </div>
    </Panel>
  );
}

/** Shown once, the first time a star from the Word lands in today's star. */
export function WordIntro({ onClose, onSee }: { onClose: () => void; onSee: () => void }) {
  return createPortal(
    <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-obsidian/30" onClick={onClose} />
      <motion.section role="dialog" aria-label="Your sky and the Word"
        className="glass glass-solid absolute inset-x-4 bottom-[calc(var(--tabbar)+0.75rem)] mx-auto max-w-md rounded-[26px] border border-gold/25 p-5"
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: "spring", damping: 24 }}>
        <p className="text-[11px] uppercase tracking-[0.22em] text-gold/90">✦ Your sky and the Word</p>
        <h2 className="mt-2 font-serif text-[23px] leading-[1.2] text-star">Today’s star just turned gold.</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-slate-300">Every day you read or listen, that day’s star turns gold, and stays gold. Over time your sky shows your walk with the Word.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={onClose} className={ghost}>Got it</button>
          <button onClick={onSee} className={goldPrimary}>See my days</button>
        </div>
      </motion.section>
    </motion.div>,
    document.body,
  );
}

/**
 * A gold star rises from the Bible tab on a gentle curve into today's star.
 * onLand fires as it arrives (the star brightens to gold); onDone once the
 * ripple of light has faded.
 */
export function StarFlight({ to, onLand, onDone }: { to: { x: number; y: number }; onLand: () => void; onDone: () => void }) {
  const [from] = useState(() => bibleIconPos() ?? { x: Math.max(24, to.x - window.innerWidth * 0.45), y: window.innerHeight - 80 });
  return <ArcStar from={from} to={to} bow={to.x >= from.x ? -0.3 : 0.3} ms={2500} ring onArrive={onLand} onDone={onDone} />;
}

const paceOf = (k: PlanPace) => PACES.find((p) => p.key === k)!;

/** With a plan running: the day, how it's going, and today's reading. */
function PlanHeader({ s, todayIso, onRead }: { s: NonNullable<ReturnType<typeof planStatus>>; todayIso: string; onRead: (b: number, c: number) => void }) {
  const pace = paceOf(s.plan.pace).title.replace(/^The /, "");
  const endsLabel = new Date(s.ends.y, s.ends.m - 1, s.ends.d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const tomorrow = s.day < s.total ? planDays(s.plan.pace, s.plan.order)[s.day] : null;
  return (
    <div className="space-y-3">
      <div>
        <h3 className="font-serif text-[26px] leading-[1.1] text-star">{s.finished ? "You finished your plan ✦" : `Day ${s.day} of ${s.total}`}</h3>
        <p className="mt-1 text-[12.5px] text-slate-400">
          {s.finished ? `${pace}, every chapter read.` : s.paused ? <><span className="text-gold">Paused</span> · {pace}</>
            : s.behind === 0 ? <><span className="text-[#8fd19e]">On track</span> · {pace} · ends {endsLabel}</>
            : <>{s.behind} day{s.behind === 1 ? "" : "s"} to catch up, or <button onClick={() => carryOn(todayIso)} className="font-medium text-gold underline-offset-2 hover:underline">carry on from today</button></>}
        </p>
      </div>
      {!s.finished && (
        <div className="rounded-[18px] border border-gold/30 bg-gold/[0.06] px-4 py-3">
          {s.behind > 0 && !s.paused ? <>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold/90">Catch up · Day {s.catchUpDay}</p>
            <p className="mt-1 text-[15px] leading-snug text-star">{describeDay(s.catchUp)}</p>
            <p className="mt-0.5 text-[11.5px] text-slate-400">{s.todayDone ? "Today's reading is done ✦" : <>Then today's: {describeDay(s.today)}</>}</p>
          </> : <>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold/90">{s.todayDone ? "Today's reading · done ✦" : "Today's reading"}</p>
            <p className="mt-1 text-[15px] leading-snug text-star">{describeDay(s.todayDone && tomorrow ? tomorrow : s.today)}</p>
            {s.todayDone && tomorrow && <p className="mt-0.5 text-[11.5px] text-slate-400">That's tomorrow's, if you'd like to read ahead.</p>}
          </>}
          {s.next && !s.paused && (
            <button onClick={() => onRead(s.next![0], s.next![1])} className={`${goldPrimary} mt-2.5 !h-10`}>
              {s.behind > 0 ? "Catch up" : s.todayDone ? "Read ahead" : "Read today's passages"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Pause, change pace or order, or end the plan. */
function PlanOptions({ paused, todayIso, onChange, onClose }: { paused: boolean; todayIso: string; onChange: () => void; onClose: () => void }) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  return (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.02] p-3">
      {confirmEnd ? (<>
        <p className="px-1 text-[13px] text-slate-300">End your plan? Everything you've read stays in your Bible journey.</p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setConfirmEnd(false)} className={ghost}>Keep it</button>
          <button onClick={() => { endPlan(); onClose(); }} className={`${ghost} !text-[#FFC7B5]`}>End plan</button>
        </div>
      </>) : (<>
        <button onClick={() => { if (paused) resumePlan(todayIso); else pausePlan(todayIso); onClose(); }} className={ghost}>{paused ? "Resume my plan" : "Pause my plan"}</button>
        <button onClick={onChange} className={ghost}>Change pace or order</button>
        <button onClick={() => setConfirmEnd(true)} className={`${ghost} !text-slate-400`}>End plan</button>
        <button onClick={onClose} className="w-full py-1 text-center text-[12.5px] text-slate-500">Close</button>
      </>)}
    </div>
  );
}

/** Start (or restart) a plan: pace, then order, with the first day's reading. */
function PlanSetup({ restart, onBack, onClose }: { restart: boolean; onBack: () => void; onClose: () => void }) {
  const [pace, setPace] = useState<PlanPace>("year");
  const [order, setOrder] = useState<PlanOrder>("front");
  const first = describeDay(planDays(pace, order)[0]);
  const choice = (on: boolean, title: string, line: string, pick: () => void) => (
    <button key={title} onClick={pick} role="radio" aria-checked={on}
      className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${on ? "border-gold/60 bg-gold/[0.07]" : "border-white/10 bg-white/[0.02]"}`}>
      <span aria-hidden className={`h-5 w-5 flex-none rounded-full border-2 ${on ? "border-[#F0A93A] bg-[#F0A93A] shadow-[inset_0_0_0_3px_#0b101e]" : "border-white/30"}`} />
      <span><span className="block text-[15px] text-star">{title}</span><span className="block text-[12px] text-slate-400">{line}</span></span>
    </button>
  );
  return (
    <Panel title={restart ? "Change your plan" : "Start your plan"} onClose={onClose}>
      <div className="space-y-4 pt-1">
        <div>
          <h3 className="font-serif text-[24px] leading-[1.15] text-star">How fast would you like to go?</h3>
          <p className="mt-1 text-[12.5px] text-slate-400">You can change pace or pause any time.</p>
        </div>
        <div role="radiogroup" aria-label="Pace" className="space-y-2">{PACES.map((p) => choice(pace === p.key, p.title, p.line, () => setPace(p.key)))}</div>
        <p className="pt-1 text-[11px] uppercase tracking-[0.2em] text-slate-400">In what order?</p>
        <div role="radiogroup" aria-label="Order" className="space-y-2">{ORDERS.map((o) => choice(order === o.key, o.title, pace === "nt90" && o.key === "mix" ? "The Gospels and Acts beside the letters each day" : o.line, () => setOrder(o.key)))}</div>
        {order === "chrono" && (
          <p className="px-1 text-[12.5px] leading-relaxed text-slate-400">
            {pace === "nt90"
              ? "The Gospels first, then Paul's letters read beside the journeys in Acts, and Revelation last."
              : "Same start as front to back, then it moves: Job comes after Genesis 11, the Psalms sit beside David's life, the prophets beside the kings they spoke to, and the letters beside Acts."}
          </p>
        )}
        <div className="rounded-2xl border border-gold/25 bg-gold/[0.05] px-4 py-3">
          <p className="text-[11px] uppercase tracking-[0.2em] text-gold/90">Your first day · today</p>
          <p className="mt-1 text-[15px] text-star">{first}</p>
        </div>
        <button onClick={() => { startPlan(pace, order); onBack(); }} className={goldPrimary}>{restart ? "Start again today" : "Start today"}</button>
        <p className="text-center text-[12px] leading-relaxed text-slate-500">Your plan starts fresh today. Everything you've read still counts toward your Bible journey.</p>
        <button onClick={onBack} className="w-full text-center text-[13px] text-slate-400">Back</button>
      </div>
    </Panel>
  );
}
