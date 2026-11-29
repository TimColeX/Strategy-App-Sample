import { useState } from "react";
import { DateField } from "./DateField";
import { DayBadge } from "./DayBadge";
import { VoicePicker } from "./VoicePicker";
import { formatPercent, streak, summary, useJourney } from "../lib/bibleProgress";
import { JourneySheet } from "./JourneySheet";
import { AnimatePresence } from "framer-motion";
import { APP_NAME } from "../lib/brand";
import { COMPANY } from "../lib/monetization";
import type { UserProfile } from "../lib/storage";
import { Page } from "./Page";
import { IconList } from "./icons";

export function SettingsView({ profile, onSave, onReset, onSupport, onMilestones, ambient, dayNumber, onOpenBible }: {
  profile: UserProfile;
  onSave: (p: UserProfile) => void;
  onReset: () => void;
  onMilestones: () => void;
  dayNumber: number;
  onOpenBible: () => void;
  onSupport: () => void;
  ambient: { available: boolean; enabled: boolean; setEnabled: (on: boolean) => void };
}) {
  const [name, setName] = useState(profile.name);
  const [date, setDate] = useState(profile.birthDate);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <Page eyebrow={APP_NAME} title={profile.name ? profile.name : "You"} badge={<DayBadge day={dayNumber} />}>
      <div className="space-y-5">
        <label className="block">
          <span className="label">First name</span>
          <input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={() => onSave({ ...profile, name: name.trim() })} />
        </label>
        <DateField value={date} onChange={(d) => { setDate(d); onSave({ ...profile, birthDate: d }); }} />
        <BibleJourney onOpen={onOpenBible} />
        <button onClick={onMilestones} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-left">
          <span className="flex items-center gap-3">
            <IconList width={20} height={20} className="text-gold" />
            <span>
              <span className="block text-slate-100">My milestones</span>
              <span className="block text-xs text-slate-500">Every milestone in your life, past and upcoming</span>
            </span>
          </span>
          <span aria-hidden className="text-gold">›</span>
        </button>
        <button onClick={onSupport} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-gold/20 bg-gold/[0.05] px-4 py-3.5 text-left">
          <span>
            <span className="block text-slate-100">Support {APP_NAME}</span>
            <span className="block text-xs text-slate-500">A one-time gift to help keep the lights on</span>
          </span>
          <span aria-hidden className="text-gold">›</span>
        </button>
        <VoicePicker />
        {ambient.available && (
          <Toggle label="Ambient sound" hint="A quiet background sound. It follows your phone's silent switch." on={ambient.enabled} onClick={() => ambient.setEnabled(!ambient.enabled)} />
        )}
        <Toggle label="Count my birth day as Day 1" hint="Inclusive counting adds one to every day number." on={profile.inclusiveCount} onClick={() => onSave({ ...profile, inclusiveCount: !profile.inclusiveCount })} />
        <div className="rounded-2xl bg-white/[0.03] p-4 text-sm text-slate-400">
          Scripture quotations are from the King James Version (public domain). Your days and your Circle are stored on this device.
        </div>
        {confirmReset ? (
          <div className="flex gap-2">
            <button onClick={() => setConfirmReset(false)} className="btn-ghost flex-1">Keep</button>
            <button onClick={onReset} className="flex-1 rounded-full bg-red-500/20 px-5 py-3 text-sm font-medium text-red-200">Erase everything</button>
          </div>
        ) : (
          <button onClick={() => setConfirmReset(true)} className="btn-ghost w-full text-slate-400">Start over</button>
        )}
        <p className="pt-2 text-center text-[11px] text-slate-500">{APP_NAME} · © {new Date().getFullYear()} {COMPANY}</p>
      </div>
    </Page>
  );
}

function Toggle({ label, hint, on, onClick }: { label: string; hint: string; on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} role="switch" aria-checked={on} className="flex w-full items-center justify-between gap-4 text-left">
      <span>
        <span className="block text-slate-100">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-gold/80" : "bg-white/10"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-star transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

/** "Your Bible journey": how much of the Bible has been read or heard, verse-weighted. */
function BibleJourney({ onOpen }: { onOpen: () => void }) {
  const state = useJourney();
  const j = summary(state.done);
  const st = streak(state.days);
  const [open, setOpen] = useState(false);
  const r = 26, C = 2 * Math.PI * r;
  return (
    <>
    <button onClick={() => setOpen(true)} className="flex w-full items-center gap-4 rounded-2xl border border-gold/20 bg-gold/[0.05] px-4 py-3.5 text-left">
      <svg viewBox="0 0 64 64" className="h-14 w-14 shrink-0 -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
        <circle cx="32" cy="32" r={r} fill="none" stroke="#F5B041" strokeWidth="4" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, j.percent / 100))} />
      </svg>
      <span className="min-w-0 flex-1">
        <span className="block text-slate-100">Your Bible journey</span>
        <span className="block font-serif text-2xl leading-tight text-[#E8D5A8] [font-variant-numeric:lining-nums]">{formatPercent(j.percent)}</span>
        <span className="block text-xs text-slate-500">{j.chapters} of 1,189 chapters{st.current > 1 ? ` · ✦ ${st.current} days in the Word` : ""}</span>
      </span>
      <span aria-hidden className="text-gold">›</span>
    </button>
    <AnimatePresence>
      {open && <JourneySheet key="j" onClose={() => setOpen(false)} onContinue={() => { setOpen(false); onOpen(); }} />}
    </AnimatePresence>
    </>
  );
}
