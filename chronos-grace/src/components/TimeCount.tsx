import { useEffect, useRef, useState } from "react";
import { fmt, type YMD } from "../lib/dates";

/**
 * The Home count. Tap the number to switch it: days → hours → minutes → seconds.
 * Hours, minutes and seconds are counted from midnight on the birth date (we don't ask for a birth time).
 * Each digit rolls up with a quick blur when it changes.
 */
export type CountMode = "day" | "hours" | "minutes" | "seconds";
const MODES: CountMode[] = ["day", "hours", "minutes", "seconds"];
const LABEL: Record<CountMode, string> = { day: "Day", hours: "Hours", minutes: "Minutes", seconds: "Seconds" };
const KEY = "chronos-grace:count-mode";
const STEP: Record<CountMode, number> = { day: 0, hours: 3_600_000, minutes: 60_000, seconds: 1000 };

export function useCountMode() {
  const [mode, setMode] = useState<CountMode>(() => {
    try { const m = localStorage.getItem(KEY) as CountMode | null; return m && MODES.includes(m) ? m : "day"; } catch { return "day"; }
  });
  const next = () => setMode((m) => {
    const n = MODES[(MODES.indexOf(m) + 1) % MODES.length];
    try { localStorage.setItem(KEY, n); } catch { /* ignore */ }
    return n;
  });
  return { mode, next, label: LABEL[mode], modes: MODES };
}

/** Milliseconds since local midnight on the birth date. */
function lived(birth: YMD, now: number) {
  return Math.max(0, now - new Date(birth.y, birth.m - 1, birth.d).getTime());
}

/** Re-render on each change of the shown unit, lined up to the clock. */
function useNow(step: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!step) return;
    setNow(Date.now());
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const n = Date.now();
      setNow(n);
      t = setTimeout(tick, step - (n % step) + 5);
    };
    t = setTimeout(tick, step - (Date.now() % step) + 5);
    const wake = () => { if (document.visibilityState === "visible") setNow(Date.now()); };
    document.addEventListener("visibilitychange", wake);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", wake); };
  }, [step]);
  return now;
}

export function countText(mode: CountMode, birth: YMD, day: number, now: number) {
  if (mode === "day") return fmt(day);
  const ms = lived(birth, now);
  return fmt(Math.floor(ms / STEP[mode]));
}

export function useCountText(mode: CountMode, birth: YMD | null, day: number) {
  const now = useNow(STEP[mode]);
  return birth ? countText(mode, birth, day, now) : fmt(day);
}

/** One digit that rolls up with a blur when it changes. */
function Digit({ c, enter }: { c: string; enter: boolean }) {
  const [s, setS] = useState({ cur: c, prev: "", n: enter ? 1 : 0 });
  if (s.cur !== c) setS({ cur: c, prev: s.cur, n: s.n + 1 });
  if (!/[0-9]/.test(c)) return <span className="tc-sep">{c}</span>;
  return (
    <span className="tc-slot">
      <span key={s.n} className={s.n ? "tc-in" : undefined}>{c}</span>
      {s.prev && /[0-9]/.test(s.prev) && <span key={`p${s.n}`} aria-hidden className="tc-out">{s.prev}</span>}
    </span>
  );
}

/** A number whose digits roll. Slots are keyed from the right so units stay in place. */
export function RollingNumber({ text }: { text: string }) {
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);
  const chars = [...text];
  return (
    <span className="tc-roll" aria-label={text}>
      <span aria-hidden className="contents">
        {chars.map((c, i) => <Digit key={chars.length - i} c={c} enter={mounted.current} />)}
      </span>
    </span>
  );
}
