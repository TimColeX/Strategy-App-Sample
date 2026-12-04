import { useEffect, useId, useRef, useState } from "react";
import { localToday, parseISODate, toISO } from "../lib/dates";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A sensible starting date so the field never appears empty. */
export const DEFAULT_BIRTH_DATE = "1990-01-01";

const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * Birth-date picker built from three native selects (day, month, year) in one
 * field. Unlike <input type="date">, it renders the same everywhere, always
 * shows a date, never overflows its container, and on iPhone still opens the
 * system scroll-wheel picker. Dates after today can't be chosen.
 */
export function DateField({ value, onChange, label = "Birth date", schedule: scheduleProp = false, future = 0, blank = false }: {
  value: string; onChange: (iso: string) => void; label?: string;
  /** Start empty (Day / Month / Year) so the date must be chosen; `value` stays "" until all three are. */
  blank?: boolean;
  /** Scheduling mode: today and the next two years instead of past dates. */
  schedule?: boolean;
  /** Future mode: today and the next `future` years only (no past dates). */
  future?: number;
}) {
  const schedule = scheduleProp || !!future;
  const id = useId();
  const today = localToday();
  // Full month names where they fit; "Jan", "Feb"… on narrow phones, never a cut-off "J…".
  const box = useRef<HTMLDivElement>(null);
  const [short, setShort] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setShort(el.clientWidth < 300));
    ro.observe(el);
    return () => ro.disconnect();
  }, [blank && !parseISODate(value)]);
  // Blank mode: the parts chosen so far, until all three are.
  const [parts, setParts] = useState<{ y?: number; m?: number; d?: number }>({});
  const chosen = parseISODate(value);
  if (blank && !chosen) {
    const pick = (p: { y?: number; m?: number; d?: number }) => {
      const n = { ...parts, ...p };
      setParts(n);
      if (n.y && n.m && n.d) set(n.y, n.m, n.d);
    };
    const maxM = parts.y === today.y ? today.m : 12;
    const maxD = parts.y && parts.m ? (parts.y === today.y && parts.m === today.m ? today.d : daysIn(parts.y, parts.m)) : 31;
    const years: number[] = [];
    for (let y = today.y; y >= 1900; y--) years.push(y);
    return (
      <fieldset className="min-w-0">
        <legend className="label">{label}</legend>
        <div ref={box} className="date-field">
          <Segment id={`${id}-d`} label="Day" placeholder="Day" className="w-[4.75rem] shrink-0" value={parts.d} onChange={(d) => pick({ d })}
            options={Array.from({ length: maxD }, (_, i) => [i + 1, String(i + 1)])} />
          <Segment id={`${id}-m`} label="Month" placeholder="Month" className="min-w-0 flex-1" value={parts.m} onChange={(m) => pick({ m })}
            options={MONTHS.slice(0, maxM).map((name, i) => [i + 1, short ? name.slice(0, 3) : name])} />
          <Segment id={`${id}-y`} label="Year" placeholder="Year" className="w-[5rem] shrink-0" value={parts.y} onChange={(y) => pick({ y })}
            options={years.map((y) => [y, String(y)])} />
        </div>
      </fieldset>
    );
  }
  const v = chosen ?? (schedule ? today : parseISODate(DEFAULT_BIRTH_DATE)!);

  function set(y: number, m: number, d: number) {
    // Keep the day valid for the month, and the whole date on or before today.
    let date = { y, m, d: Math.min(d, daysIn(y, m)) };
    if (!schedule && toISO(date) > toISO(today)) date = today;
    if (future && toISO(date) < toISO(today)) date = today;
    onChange(toISO(date));
  }

  const years: number[] = [];
  if (schedule) for (let y = today.y; y <= today.y + (future || 2); y++) years.push(y);
  else for (let y = today.y; y >= 1900; y--) years.push(y);
  const minMonth = future && v.y === today.y ? today.m : 1;
  const minDay = future && v.y === today.y && v.m === today.m ? today.d : 1;
  const maxMonth = !schedule && v.y === today.y ? today.m : 12;
  const maxDay = !schedule && v.y === today.y && v.m === today.m ? today.d : daysIn(v.y, v.m);

  return (
    <fieldset className="min-w-0">
      <legend className="label">{label}</legend>
      <div ref={box} className="date-field">
        <Segment id={`${id}-d`} label="Day" className="w-[3.75rem] shrink-0" value={v.d} onChange={(d) => set(v.y, v.m, d)}
          options={Array.from({ length: maxDay - minDay + 1 }, (_, i) => [i + minDay, String(i + minDay)])} />
        <Segment id={`${id}-m`} label="Month" className="min-w-0 flex-1" value={v.m} onChange={(m) => set(v.y, m, v.d)}
          options={MONTHS.slice(minMonth - 1, maxMonth).map((name, i) => [i + minMonth, short ? name.slice(0, 3) : name])} />
        <Segment id={`${id}-y`} label="Year" className="w-[5rem] shrink-0" value={v.y} onChange={(y) => set(y, v.m, v.d)}
          options={years.map((y) => [y, String(y)])} />
      </div>
    </fieldset>
  );
}

function Segment({ id, label, value, options, onChange, className, placeholder }: {
  id: string; label: string; value: number | undefined; options: [number, string][]; onChange: (n: number) => void; className: string; placeholder?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <select id={id} value={value ?? ""} onChange={(e) => onChange(Number(e.target.value))} className={`date-seg ${value == null ? "text-slate-500" : ""}`}>
        {placeholder && value == null && <option value="" disabled>{placeholder}</option>}
        {options.map(([n, text]) => <option key={n} value={n}>{text}</option>)}
      </select>
      <svg aria-hidden viewBox="0 0 12 12" className="pointer-events-none absolute right-2 top-1/2 h-2.5 w-2.5 -translate-y-1/2 text-gold/70">
        <path d="M2 4.5 6 8.5l4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
