import { FormEvent, useState } from "react";
import { motion } from "framer-motion";
import { EMAIL_RE, loadCloudProfile, saveCloudProfile, saveEmailPrefs, type CodeMode } from "../lib/account";
import type { UserProfile } from "../lib/storage";
import { EmailCode } from "./EmailCode";

/**
 * "Keep your stars safe": offered (once the reason is clear) to people who
 * skipped the email at sign-up. The email restores their days and Circle on a
 * new phone; the reminder emails are a choice they tick if they want them.
 */
export function KeepSafePrompt({ profile, onDone, onLater }: {
  profile: UserProfile;
  onDone: (p: UserProfile) => void;
  onLater: () => void;
}) {
  const [email, setEmail] = useState("");
  const [letters, setLetters] = useState(false);
  const [step, setStep] = useState<"email" | "code">("email");
  const [err, setErr] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) return setErr("Please add a valid email address.");
    setErr(""); setStep("code");
  };
  const verified = async (mode: CodeMode) => {
    const address = email.trim().toLowerCase();
    // The email already had an account (e.g. from another phone): bring that one back.
    if (mode === "signin") {
      const cp = await loadCloudProfile().catch(() => null);
      if (cp) return onDone({ ...profile, name: cp.name, birthDate: cp.birth_date, inclusiveCount: false, email: address });
    }
    const next = { ...profile, email: address };
    // Emails are a choice (push reminders are free and come first): all off unless ticked.
    await saveCloudProfile(next).catch(() => {});
    await saveEmailPrefs(letters
      ? { email_milestones: true, email_circle: true, email_weekly: true, email_missyou: true }
      : { email_milestones: false, email_circle: false, email_weekly: false, email_missyou: false }).catch(() => {});
    onDone(next);
  };

  return (
    <>
      <motion.button aria-label="Not now" onClick={onLater} className="fixed inset-0 z-[60] cursor-default bg-[#04060c]/55 backdrop-blur-[6px]"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div role="dialog" aria-modal="true" aria-labelledby="keep-title"
        className="fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-[61] mx-auto max-h-[85dvh] max-w-md overflow-y-auto rounded-[28px] border border-gold/20 bg-[rgba(14,18,32,0.96)] px-5 pb-4 pt-5 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}>
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold/[0.12] text-xl text-gold" aria-hidden>✉︎</span>
        <h2 id="keep-title" className="mt-3.5 font-serif text-[26px] leading-tight text-star">{step === "code" ? "Check your email" : "Keep your stars safe"}</h2>
        {step === "email" ? (
          <form onSubmit={submit}>
            <p className="mt-1.5 text-[14px] leading-relaxed text-slate-300">Add your email to keep your days, your Circle and your Bible journey safe, the same on every device and back on a new phone with a 6-digit code. No password.</p>
            <input className="field mt-3" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} maxLength={120}
              onChange={(e) => { setEmail(e.target.value); setErr(""); }} aria-label="Your email" />
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[12.5px] leading-snug text-slate-400">
              <input type="checkbox" checked={letters} onChange={(e) => setLetters(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#F5B041]" />
              <span>Also send me milestone reminders and a short Sunday letter with the week's verse. Unsubscribe in one tap.</span>
            </label>
            {err && <p className="mt-2 text-sm text-amber">{err}</p>}
            <button className="btn-primary mt-4 w-full">Send my code</button>
          </form>
        ) : (
          <div className="mt-3"><EmailCode email={email.trim()} onVerified={verified} onChangeEmail={() => setStep("email")} /></div>
        )}
        <button onClick={onLater} className="mt-1 w-full py-3 text-[14px] text-slate-400">Not now</button>
      </motion.div>
    </>
  );
}
