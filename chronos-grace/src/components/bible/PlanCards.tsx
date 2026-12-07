import { bookName } from "../../lib/bible";
import { describeDay, PACES, planDays, planStatus, usePlan } from "../../lib/biblePlan";

type Ch = [number, number];
const key = ([b, c]: Ch) => `${b}:${c}`;
const paceName = (k: string) => PACES.find((p) => p.key === k)!.title.replace(/^The /, "");

/** One small bar per chapter of the day; gold once read. */
function Ticks({ chs, read }: { chs: Ch[]; read: Set<string> }) {
  return (
    <div aria-hidden className="mt-2.5 flex gap-1.5">
      {chs.map((ch) => <span key={key(ch)} className={`h-1.5 flex-1 rounded-full ${read.has(key(ch)) ? "bg-gold/90" : "bg-white/10"}`} />)}
    </div>
  );
}

/**
 * Bible tab → Books: today's plan reading above "Your Bible journey".
 * No plan: one quiet line to start one.
 */
export function BooksPlanCard({ onRead, onPlan }: { onRead: (b: number, c: number) => void; onPlan: (setup: boolean) => void }) {
  const s = planStatus(usePlan());
  if (!s) {
    return (
      <button onClick={() => onPlan(true)} className="mb-3 flex w-full items-center justify-between rounded-2xl border border-white/[0.07] px-4 py-3 text-left">
        <span className="text-sm text-slate-200"><span className="text-gold">✦</span> Start the Bible in a Year</span>
        <span className="text-gold">›</span>
      </button>
    );
  }
  if (s.finished) return null;
  const read = new Set(s.plan.read);
  const n = s.today.filter((ch) => read.has(key(ch))).length;
  const status = s.paused ? "paused" : s.behind > 0 ? `${s.behind} day${s.behind === 1 ? "" : "s"} to catch up` : "on track";
  return (
    <div className="mb-3 rounded-2xl border border-gold/30 bg-gold/[0.06] px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10.5px] uppercase tracking-[0.2em] text-gold/90">{paceName(s.plan.pace)} · Day {s.day} of {s.total}</p>
        <button onClick={() => onPlan(false)} className="-mr-1 shrink-0 px-1 text-[12px] text-slate-400">My plan ›</button>
      </div>
      <p className="mt-1 text-[15px] leading-snug text-star">{s.todayDone ? "Today's reading done ✦" : `Today: ${describeDay(s.today)}`}</p>
      <Ticks chs={s.today} read={read} />
      <p className="mt-1.5 text-xs text-slate-500">{n} of {s.today.length} chapter{s.today.length === 1 ? "" : "s"} read · {status}</p>
      {s.paused
        ? <button onClick={() => onPlan(false)} className="btn-primary mt-3 w-full !py-2.5">Resume my plan</button>
        : s.next && (
          <button onClick={() => onRead(s.next![0], s.next![1])} className="btn-primary mt-3 w-full !py-2.5">
            {s.behind > 0 ? "Catch up" : s.todayDone ? "Read ahead" : "Read today's passages"}
          </button>
        )}
    </div>
  );
}

/**
 * The end of a chapter that belongs to a plan day (one already due, or tomorrow's):
 * how far through that day's reading, and the next chapter one tap away.
 * Returns null when the chapter isn't part of the plan's current stretch.
 */
export function usePlanChapter(b: number, c: number) {
  const s = planStatus(usePlan());
  if (!s || s.finished || s.paused) return null;
  const days = planDays(s.plan.pace, s.plan.order);
  const d = days.findIndex((chs) => chs.some(([x, y]) => x === b && y === c));
  if (d < 0 || d > s.day) return null; // not in the plan, or further ahead than tomorrow
  const chs = days[d];
  const read = new Set(s.plan.read);
  const at = chs.findIndex(([x, y]) => x === b && y === c);
  const others = [...chs.slice(at + 1), ...chs.slice(0, at)].filter((ch) => !read.has(key(ch)));
  return { day: d + 1, today: s.day, chs, read, next: others[0] ?? null, allDone: chs.every((ch) => read.has(key(ch))) };
}

export function ChapterPlanCard({ info, onGo, onPlan }: { info: NonNullable<ReturnType<typeof usePlanChapter>>; onGo: (b: number, c: number) => void; onPlan: () => void }) {
  const { day, today, chs, read, next, allDone } = info;
  const label = day === today ? `Today's reading · Day ${day}` : day < today ? `Catching up · Day ${day}` : `Reading ahead · Day ${day}`;
  const n = chs.filter((ch) => read.has(key(ch))).length;
  return (
    <div className="mx-auto max-w-sm rounded-[20px] border border-gold/30 bg-gold/[0.06] px-4 py-3.5 text-left font-sans">
      <p className="text-[10.5px] uppercase tracking-[0.2em] text-gold/90">{label}</p>
      <Ticks chs={chs} read={read} />
      <p className="mt-1.5 text-xs text-slate-400">
        {allDone ? <>Day {day} done ✦</> : next ? `${n} of ${chs.length} read` : `Finish this chapter to complete day ${day}`}
        {allDone && <button onClick={onPlan} className="ml-2 text-gold">See my plan ›</button>}
      </p>
      {next && (
        <button onClick={() => onGo(next[0], next[1])} className="btn-primary mt-3 w-full !py-2.5">
          Next: {bookName(next[0])} {next[1]} ›
        </button>
      )}
    </div>
  );
}
