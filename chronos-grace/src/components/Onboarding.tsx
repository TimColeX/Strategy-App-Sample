import { motion } from "framer-motion";
import { FormEvent, useState } from "react";
import { localToday, parseISODate, toUTCDay } from "../lib/dates";
import { DateField, DEFAULT_BIRTH_DATE } from "./DateField";
import { APP_NAME } from "../lib/brand";

export function Onboarding({ onDone }: { onDone: (name: string, birthDate: string) => void }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(DEFAULT_BIRTH_DATE);
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = parseISODate(date);
    if (!b) return setError("Please choose your birth date.");
    if (toUTCDay(b) > toUTCDay(localToday())) return setError("That date is still in the future.");
    if (b.y < 1900) return setError("Please choose a date after 1900.");
    onDone(name.trim(), date);
  };

  return (
    <motion.form
      onSubmit={submit}
      className="absolute inset-x-0 bottom-0 z-20 mx-auto w-full max-w-md px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))]"
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0, transition: { delay: 1.2, duration: 1.2 } }}
      exit={{ opacity: 0, y: 40, transition: { duration: 0.6 } }}
    >
      <p className="mb-3 text-center text-[11px] font-medium uppercase tracking-[0.35em] text-gold/80">{APP_NAME}</p>
      <h1 className="mb-8 text-center font-serif text-[40px] leading-tight text-star">When did your story begin?</h1>
      <div className="glass space-y-4 rounded-3xl p-5">
        <DateField value={date} onChange={(d) => { setDate(d); setError(""); }} />
        <label className="block">
          <span className="label">First name <span className="normal-case tracking-normal text-slate-500">(optional, for your blessings)</span></span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" placeholder="Your name" className="field" maxLength={40} />
        </label>
        {error && <p className="text-sm text-amber">{error}</p>}
        <button type="submit" className="btn-primary w-full">Reveal my days</button>
      </div>
      <p className="mt-4 text-center text-xs text-slate-500">Everything stays on this device.</p>
    </motion.form>
  );
}
