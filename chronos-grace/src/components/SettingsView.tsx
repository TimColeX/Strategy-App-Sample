import { useEffect, useState } from "react";
import { accountsAvailable, loadCloudProfile, saveEmailPrefs, type EmailPrefs } from "../lib/account";
import { AccountGate } from "./AccountGate";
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

export function SettingsView({ profile, onSave, onReset, onSupport, onMilestones, ambient, dayNumber, onOpenBible, onTour }: {
  onTour: () => void;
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
  const [nameError, setNameError] = useState("");
  const [changingEmail, setChangingEmail] = useState(false);

  return (
    <Page eyebrow={APP_NAME} title={profile.name ? profile.name : "You"} badge={<DayBadge day={dayNumber} />}>
      <div className="space-y-5">
        <label className="block">
          <span className="label">First name</span>
          <input className="field" value={name} maxLength={40} required onChange={(e) => { setName(e.target.value); setNameError(""); }}
            onBlur={() => { if (!name.trim()) { setNameError("Your first name is needed."); setName(profile.name); return; } onSave({ ...profile, name: name.trim() }); }} />
          {nameError && <span className="mt-1 block text-sm text-amber">{nameError}</span>}
        </label>
        {accountsAvailable() && profile.email && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <span className="min-w-0">
              <span className="label !mb-0.5">Email</span>
              <span className="block truncate text-slate-100">{profile.email}</span>
            </span>
            <button onClick={() => setChangingEmail(true)} className="shrink-0 text-sm text-gold">Change</button>
          </div>
        )}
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
        <button onClick={onTour} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-left">
          <span>
            <span className="block text-slate-100">Show me around</span>
            <span className="block text-xs text-slate-500">A 30-second tour of the Home screen</span>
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
        {accountsAvailable() && profile.email && <EmailChoices />}
        <VoicePicker />
        {ambient.available && (
          <Toggle label="Ambient sound" hint="A quiet background soundtrack. Plays even when your phone is on silent." on={ambient.enabled} onClick={() => ambient.setEnabled(!ambient.enabled)} />
        )}
        <Toggle label="Count my birth day as Day 1" hint="Inclusive counting adds one to every day number." on={profile.inclusiveCount} onClick={() => onSave({ ...profile, inclusiveCount: !profile.inclusiveCount })} />
        <div className="rounded-2xl bg-white/[0.03] p-4 text-sm text-slate-400">
          Scripture quotations are from the King James Version, World English Bible and Berean Standard Bible (all public domain). Your Circle is stored on this device; your name, birth date and email are kept with your account so we can send the emails you choose.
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
      <AnimatePresence>
        {changingEmail && (
          <AccountGate key="change" profile={profile} title="Change your email" onClose={() => setChangingEmail(false)}
            onDone={(p) => { onSave(p); setName(p.name); setChangingEmail(false); }} />
        )}
      </AnimatePresence>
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

const CHOICES: { key: keyof EmailPrefs; label: string; hint: string }[] = [
  { key: "email_milestones", label: "My milestone days", hint: "A week before, and on the morning of the day." },
  { key: "email_circle", label: "My Circle's days", hint: "The day before a birthday or milestone in your Circle." },
  { key: "email_weekly", label: "Sunday letter", hint: "This week's verse and what's coming up." },
  { key: "email_missyou", label: "A note if I've been away", hint: "After two quiet weeks, at most once a month." },
];

/** Which emails to receive. Stored with the account (the server sends them). */
function EmailChoices() {
  const [prefs, setPrefs] = useState<EmailPrefs | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { loadCloudProfile().then((p) => p && setPrefs(p)).catch(() => setErr("Email choices are unavailable offline.")); }, []);
  if (!prefs) return err ? <p className="text-sm text-slate-500">{err}</p> : null;
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <p className="label !mb-1">Emails</p>
      {CHOICES.map((c) => (
        <Toggle key={c.key} label={c.label} hint={c.hint} on={prefs[c.key]} onClick={() => {
          const next = { ...prefs, [c.key]: !prefs[c.key] };
          setPrefs(next);
          saveEmailPrefs({ [c.key]: next[c.key] }).catch(() => { setPrefs(prefs); setErr("That didn't save. Please try again online."); });
        }} />
      ))}
      {err && <p className="text-sm text-amber">{err}</p>}
    </div>
  );
}
