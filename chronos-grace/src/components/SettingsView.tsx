import { useEffect, useRef, useState, type ReactNode } from "react";
import { accountsAvailable, loadCloudProfile, saveEmailPrefs, signedOutOfEmail, type EmailPrefs } from "../lib/account";
import { AccountGate } from "./AccountGate";
import { DateField } from "./DateField";
import { DayBadge } from "./DayBadge";
import { VoicePicker } from "./VoicePicker";
import { formatPercent, streak, summary, useJourney } from "../lib/bibleProgress";
import { JourneySheet } from "./JourneySheet";
import { AnimatePresence } from "framer-motion";
import { APP_NAME } from "../lib/brand";
import { CompanyLink } from "./CompanyLink";
import type { UserProfile } from "../lib/storage";
import { disableMorning, enableMorning, morningStatus, type MorningLine, type PushStatus } from "../lib/push";
import { finish as finishPrompt } from "../lib/prompts";
import { deleteAccount } from "../lib/erase";
import { Page } from "./Page";
import { GiftCard, GiverHeart, GiverLine } from "./GiverHeart";
import { useGift } from "../lib/gifts";
import { IconList, IconShare } from "./icons";
import { shareApp } from "./GroupInvite";
import { device } from "../lib/install";
import { setReadTogether, useReadTogether } from "../lib/readTogether";
import { cloudEnabled } from "../lib/supabase";

export function SettingsView({ church, profile, onConfirmAccount, onSave, onReset, onSupport, onSecretTaps, onMilestones, dayNumber, onOpenBible, onWordDays, onTour, morningLines, flash, myDays, newYear, onInstall }: {
  /** The app shows an email but isn't signed in to it: confirm with a code. */
  onConfirmAccount: () => void;
  /** Your churches (when following is switched on); otherwise the greyed "Coming soon" card. */
  church?: ReactNode;
  /** The "Days that matter" card. */
  myDays?: ReactNode;
  /** In the first week of January: play the New Year moment again. */
  newYear?: () => void;
  onTour: () => void;
  /** Add to Home Screen (absent once the app runs from the Home Screen). */
  onInstall?: () => void;
  /** The coming days' morning notifications, for the morning verse. */
  morningLines: () => MorningLine[];
  flash: (m: string) => void;
  profile: UserProfile;
  onSave: (p: UserProfile) => void;
  onReset: () => void;
  onMilestones: () => void;
  dayNumber: number;
  onOpenBible: () => void;
  /** Your days in the Word: the calendar of gold stars. */
  onWordDays: () => void;
  onSupport: () => void;
  /** Five quick taps on the Day badge (an admin-only test, checked by the caller). */
  onSecretTaps?: () => void;
}) {
  const computer = device() === "computer";
  const [name, setName] = useState(profile.name);
  const [date, setDate] = useState(profile.birthDate);
  const [confirmReset, setConfirmReset] = useState(false);
  const gift = useGift();
  const [giftOpen, setGiftOpen] = useState(false);
  const [eraseText, setEraseText] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const removeAccount = async () => {
    setDeleting(true);
    try { await deleteAccount(); }
    catch { setDeleting(false); flash("Your account couldn't be deleted just now. Check your connection and try again."); }
  };
  // Without an email nothing can be brought back: typing ERASE makes sure it's meant.
  const canErase = !!profile.email || eraseText.trim().toUpperCase() === "ERASE";
  const [nameError, setNameError] = useState("");
  const [changingEmail, setChangingEmail] = useState(false);
  // Is this app really signed in to the email shown? (null: still checking, or no cloud)
  const taps = useRef<number[]>([]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    if (!profile.email || !accountsAvailable()) return;
    let alive = true;
    const check = () => void signedOutOfEmail(profile.email).then((out) => { if (alive && out != null) setSignedIn(!out); }, () => {});
    check();
    const onVis = () => { if (!document.hidden) check(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { alive = false; document.removeEventListener("visibilitychange", onVis); };
  }, [profile.email]);

  return (
    <Page eyebrow="My Profile" badge={<span onClick={() => {
        const now = Date.now(); taps.current = taps.current.filter((t) => now - t < 2500).concat(now);
        if (taps.current.length >= 5) { taps.current = []; onSecretTaps?.(); }
      }}><DayBadge day={dayNumber} /></span>}
      title={<>{profile.name ? profile.name : "You"}<GiverHeart gift={gift} onOpen={() => setGiftOpen(true)} /></>}
      subtitle={gift && <GiverLine gift={gift} onOpen={() => setGiftOpen(true)} />}>
      <div className="space-y-5">
        <label className="block">
          <span className="label">First name</span>
          <input className="field" value={name} maxLength={40} required onChange={(e) => { setName(e.target.value); setNameError(""); }}
            onBlur={() => { if (!name.trim()) { setNameError("Your first name is needed."); setName(profile.name); return; } onSave({ ...profile, name: name.trim() }); }} />
          {nameError && <span className="mt-1 block text-sm text-amber">{nameError}</span>}
        </label>
        {accountsAvailable() && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <span className="min-w-0">
              <span className="label !mb-0.5">Email</span>
              <span className={`block truncate ${profile.email ? "text-slate-100" : "text-sm text-slate-400"}`}>{profile.email ?? "Add one to keep your days safe on a new phone"}</span>
              {profile.email && signedIn === true && (
                <span className="mt-1 flex items-center gap-1.5 text-[12px] text-[#9FD9B4]"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#6FCF97]" />Signed in · Circle and Bible backed up</span>
              )}
              {profile.email && signedIn === false && (
                <button onClick={onConfirmAccount} className="mt-1 flex items-center gap-1.5 text-left text-[12px] text-amber"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber" />Not signed in · <span className="underline underline-offset-2">Confirm now</span></button>
              )}
            </span>
            <button onClick={() => setChangingEmail(true)} className="shrink-0 text-sm text-gold">{profile.email ? "Change" : "Add"}</button>
          </div>
        )}
        <DateField value={date} onChange={(d) => { setDate(d); onSave({ ...profile, birthDate: d }); }} />
        {newYear && (
          <button onClick={newYear} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-gold/25 bg-gold/[0.06] px-4 py-3.5 text-left">
            <span>
              <span className="block text-slate-100">Your New Year moment</span>
              <span className="block text-xs text-slate-500">Watch last year's stars light up again</span>
            </span>
            <span aria-hidden className="text-gold">↻</span>
          </button>
        )}
        {myDays}
        <BibleJourney onOpen={onOpenBible} onDays={onWordDays} />
        {/* Following a church: "Your churches" when switched on; until then, greyed out. */}
        {church ?? (
        <div aria-disabled="true" className="flex w-full cursor-default select-none items-center justify-between gap-4 rounded-2xl border border-white/[0.06] bg-white/[0.015] px-4 py-3.5 text-left opacity-50 grayscale">
          <span className="flex items-center gap-3">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400" aria-hidden>
              <path d="M12 2v4M10 4h4M6 21V11l6-5 6 5v10M3 21h18M10 21v-4a2 2 0 0 1 4 0v4" />
            </svg>
            <span>
              <span className="block text-slate-300">Follow your church</span>
              <span className="block text-xs text-slate-500">See your church's news on Home</span>
            </span>
          </span>
          <span className="shrink-0 rounded-full border border-white/10 px-2 py-0.5 text-[10.5px] text-slate-400">Coming soon</span>
        </div>
        )}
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
        {onInstall && (
          <button onClick={onInstall} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-gold/20 bg-gold/[0.05] px-4 py-3.5 text-left">
            <span className="flex items-center gap-3">
              <img src="./icon-192.png" alt="" className="h-[30px] w-[30px] rounded-lg" />
              <span>
                <span className="block text-slate-100">{computer ? `Install ${APP_NAME}` : "Add to Home Screen"}</span>
                <span className="block text-xs text-slate-500">{computer ? "Opens in its own window, one click away" : "Opens like an app, one tap away"}</span>
              </span>
            </span>
            <span aria-hidden className="text-gold">›</span>
          </button>
        )}
        <button onClick={() => void shareApp().then((r) => { if (r === "copied") flash("Message copied. Paste it anywhere."); })} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-left">
          <span className="flex items-center gap-3">
            <IconShare width={20} height={20} className="text-gold" />
            <span>
              <span className="block text-slate-100">Share {APP_NAME}</span>
              <span className="block text-xs text-slate-500">Send a friend the app with a short message</span>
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
            <span className="block text-xs text-slate-500">Give a gift, whenever you're moved to</span>
          </span>
          <span aria-hidden className="text-gold">›</span>
        </button>
        {accountsAvailable() && profile.email && <EmailChoices />}
        <VoicePicker />
        <MorningVerse lines={morningLines} flash={flash} />
        {cloudEnabled && <ReadTogetherSetting flash={flash} />}
        <Toggle label="Show my day count in morning reminders" hint="Off: reminders on your lock screen leave out the day number. When you share a card, you choose each time." on={profile.showDayCount !== false} onClick={() => onSave({ ...profile, showDayCount: profile.showDayCount === false })} />
        <div className="rounded-2xl bg-white/[0.03] p-4 text-sm text-slate-400">
          Scripture quotations are from the King James Version, World English Bible and Berean Standard Bible (all public domain). Without an email, everything stays on this device. With one, your name, birth date, Circle, days you're looking forward to and Bible journey are kept privately with your account, so they're the same on every device and we can send the emails you choose.
        </div>
        {confirmReset ? (
          <div ref={(el) => el?.scrollIntoView({ behavior: "smooth", block: "center" })} role="alertdialog" aria-labelledby="reset-title" className="rounded-3xl border border-red-300/25 bg-red-500/[0.06] p-4">
            <p id="reset-title" className="font-serif text-[22px] text-star">Start over?</p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">{profile.email
              ? "This erases everything on this phone and signs you out. Your account keeps your days, Circle and Bible journey; sign in again with your email to bring them back."
              : "This erases your days, your Circle, the days you're looking forward to and your Bible journey from this phone. Without an email, they can't be brought back."}</p>
            {!profile.email && (
              <label className="mt-3 block">
                <span className="text-[12.5px] text-slate-400">To confirm, type <b className="font-semibold tracking-wider text-red-200">ERASE</b></span>
                <input value={eraseText} onChange={(e) => setEraseText(e.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
                  aria-label="Type ERASE to confirm" placeholder="ERASE" className="field mt-1.5 text-center tracking-[0.3em]" />
              </label>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button onClick={() => { setConfirmReset(false); setEraseText(""); }} className="btn-primary w-full">Keep everything</button>
              <button onClick={onReset} disabled={!canErase} className="w-full rounded-full border border-red-300/40 px-4 py-3 text-sm font-medium text-red-200 transition disabled:opacity-35">Erase all</button>
            </div>
          </div>
        ) : confirmDelete ? (
          <div ref={(el) => el?.scrollIntoView({ behavior: "smooth", block: "center" })} role="alertdialog" aria-labelledby="delete-title" className="rounded-3xl border border-red-300/25 bg-red-500/[0.06] p-4">
            <p id="delete-title" className="font-serif text-[22px] text-star">Delete your account?</p>
            {profile.email && signedIn === false ? (
              <>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">This app isn't signed in to {profile.email} right now. Confirm it's you first, then come back here to delete the account.</p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button onClick={() => setConfirmDelete(false)} className="w-full rounded-full border border-white/15 px-4 py-3 text-sm font-medium text-slate-200">Cancel</button>
                  <button onClick={() => { setConfirmDelete(false); onConfirmAccount(); }} className="btn-primary w-full">Confirm it's me</button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">This permanently deletes your account{profile.email ? ` (${profile.email})` : ""} and everything kept with it: your profile, Circle, invites, the birthdays you shared, reminders, cards, Bible journey and gifts. Friends will no longer see your birthday. This can't be undone.</p>
                <label className="mt-3 block">
                  <span className="text-[12.5px] text-slate-400">To confirm, type <b className="font-semibold tracking-wider text-red-200">DELETE</b></span>
                  <input value={deleteText} onChange={(e) => setDeleteText(e.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
                    aria-label="Type DELETE to confirm" placeholder="DELETE" className="field mt-1.5 text-center tracking-[0.3em]" />
                </label>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button onClick={() => { setConfirmDelete(false); setDeleteText(""); }} className="btn-primary w-full">Keep it</button>
                  <button onClick={removeAccount} disabled={deleting || deleteText.trim().toUpperCase() !== "DELETE"} className="w-full rounded-full border border-red-300/40 px-4 py-3 text-sm font-medium text-red-200 transition disabled:opacity-35">{deleting ? "Deleting…" : "Delete for good"}</button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 pt-3 text-center">
            <button onClick={() => setConfirmReset(true)} className="text-[12.5px] text-slate-500 underline underline-offset-4">Erase this phone and start over</button>
            {cloudEnabled && <button onClick={() => setConfirmDelete(true)} className="text-[12.5px] text-slate-500 underline underline-offset-4">Delete my account</button>}
          </div>
        )}
        <p className="pt-2 text-center text-[11px] text-slate-500">
          <a href="/privacy/" target="_blank" rel="noopener" className="underline underline-offset-2">Privacy</a> · <a href="/terms/" target="_blank" rel="noopener" className="underline underline-offset-2">Terms</a>
        </p>
        <p className="text-center text-[11px] text-slate-500">{APP_NAME} · © {new Date().getFullYear()} <CompanyLink /></p>
      </div>
      <AnimatePresence>
        {giftOpen && gift && <GiftCard key="gift" gift={gift} onClose={() => setGiftOpen(false)} />}
        {changingEmail && (
          <AccountGate key="change" profile={profile} title={profile.email ? "Change your email" : "Add your email"} onClose={() => setChangingEmail(false)}
            onDone={(p) => { onSave(p); setName(p.name); setChangingEmail(false); }} />
        )}
      </AnimatePresence>
    </Page>
  );
}

/** Read Together: share Bible progress with people in your Circle who have you in theirs. Off is off both ways. */
function ReadTogetherSetting({ flash }: { flash: (m: string) => void }) {
  const { on } = useReadTogether();
  const [busy, setBusy] = useState(false);
  return (
    <Toggle label="Read Together"
      hint={on ? "Your Circle (people who have you in theirs too) sees how far you've read and your reading days this week. Never which chapters." : "Share how far you've read with people in your Circle who have you in theirs, and see theirs."}
      on={on} onClick={async () => {
        if (busy) return;
        setBusy(true);
        try { await setReadTogether(!on); flash(on ? "Read Together is off. Your journey is no longer shown." : "Read Together is on."); }
        catch { flash("Couldn't change that. Please try again online."); }
        finally { setBusy(false); }
      }} />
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

const MORNING_TIMES = ["06:00", "06:30", "07:00", "07:30", "08:00", "08:30", "09:00"];
const label12 = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };

/** Morning verse: on or off, and when. */
function MorningVerse({ lines, flash }: { lines: () => MorningLine[]; flash: (m: string) => void }) {
  const [state, setState] = useState<{ status: PushStatus; time: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { morningStatus().then(setState).catch(() => setState({ status: "unavailable", time: null })); }, []);
  if (!state || state.status === "unavailable") return null;
  const on = state.status === "on";
  const turnOn = async (time: string) => {
    setBusy(true);
    try {
      const s = await enableMorning(time, lines());
      setState({ status: s, time: s === "on" ? time : null });
      if (s === "on") finishPrompt("morning");
      flash(s === "on" ? `Your verse will arrive each morning at ${label12(time)}.` : s === "denied" ? "Notifications are blocked in your phone's settings." : "The morning verse wasn't turned on.");
    } catch { flash("Couldn't change that. Please try again online."); }
    finally { setBusy(false); }
  };
  const turnOff = async () => {
    setBusy(true);
    try { await disableMorning(); setState({ status: "off", time: null }); flash("Morning verse is off."); }
    catch { flash("Couldn't change that. Please try again online."); }
    finally { setBusy(false); }
  };
  if (state.status === "install-first" || state.status === "denied") return (
    <div>
      <span className="block text-slate-100">Morning verse</span>
      <span className="block text-xs text-slate-500">{state.status === "denied"
        ? "Notifications are blocked for aSTARinUS. Allow them in your phone's settings."
        : "On iPhone, add aSTARinUS to your Home Screen first (Share, then Add to Home Screen), then open it from there."}</span>
    </div>
  );
  return (
    <div>
      <Toggle label="Morning verse" hint={on ? "Today's verse, sent to you each morning." : "Get today's verse as a notification each morning."} on={on}
        onClick={() => { if (!busy) void (on ? turnOff() : turnOn(state.time ?? "07:00")); }} />
      {on && (
        <label className="mt-2 flex items-center justify-between gap-3 text-sm text-slate-400">
          <span>Arrives at</span>
          <select value={state.time ?? "07:00"} disabled={busy} onChange={(e) => void turnOn(e.target.value)}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[16px] text-slate-100 [color-scheme:dark]">
            {[...new Set([...MORNING_TIMES, state.time ?? "07:00"])].sort().map((t) => <option key={t} value={t}>{label12(t)}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

/** "Your Bible journey": how much of the Bible has been read or heard, verse-weighted. */
function BibleJourney({ onOpen, onDays }: { onOpen: () => void; onDays: () => void }) {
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
      {open && <JourneySheet key="j" onClose={() => setOpen(false)} onContinue={() => { setOpen(false); onOpen(); }} onDays={() => { setOpen(false); onDays(); }} />}
    </AnimatePresence>
    </>
  );
}

const CHOICES: { key: keyof EmailPrefs; label: string; hint: string }[] = [
  { key: "email_milestones", label: "My milestone days", hint: "A week before, and on the morning of the day." },
  { key: "email_circle", label: "My Circle's days", hint: "The day before a birthday or milestone in your Circle." },
  { key: "email_weekly", label: "Sunday letter", hint: "This week's verse and what's coming up." },
  { key: "email_missyou", label: "A note if I've been away", hint: "After two quiet weeks. Three notes at most, then we stop." },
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
