import { FormEvent, useState } from "react";
import { motion } from "framer-motion";
import { EMAIL_RE, loadCloudProfile, saveCloudProfile, saveEmailPrefs, type CodeMode } from "../lib/account";
import type { UserProfile } from "../lib/storage";
import { EmailCode } from "./EmailCode";
import { freshWhere } from "../lib/install";

/** What the email would keep safe, so the card can say so in plain words. */
export type KeepReason =
  | { kind: "circle"; name: string; others: number; joined: boolean }
  | { kind: "bible"; days: number }
  | { kind: "stars" }
  /** Before adding the app to an iPhone's Home Screen, where the new icon starts empty. */
  | { kind: "home" };

type Letters = "circle" | "weekly" | "all" | "none";

/**
 * After a code is confirmed: keep the email on the profile (or bring back the
 * account the email already had). Emails are a choice, all off unless ticked.
 */
export async function keepEmail(profile: UserProfile, address: string, mode: CodeMode, letters: Letters): Promise<UserProfile> {
  if (mode === "signin") {
    const cp = await loadCloudProfile().catch(() => null);
    if (cp) return { ...profile, name: cp.name, birthDate: cp.birth_date, inclusiveCount: false, email: address };
  }
  const next = { ...profile, email: address };
  await saveCloudProfile(next).catch(() => {});
  await saveEmailPrefs({
    email_milestones: letters === "all" || letters === "circle",
    email_circle: letters === "all" || letters === "circle",
    email_weekly: letters === "all" || letters === "weekly",
    email_missyou: letters === "all",
  }).catch(() => {});
  return next;
}

/**
 * "Keep your stars safe": offered (once the reason is clear) to people who
 * skipped the email at sign-up: when their Circle grows, after a week or a
 * first shooting star in the Word, or on a milestone day. The email restores
 * everything on a new phone; the reminder emails are a choice they tick.
 */
export function KeepSafePrompt({ profile, reason = { kind: "stars" }, laterLabel = "Not now", onDone, onLater }: {
  profile: UserProfile;
  reason?: KeepReason;
  laterLabel?: string;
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
  const kinds: Record<KeepReason["kind"], Letters> = { circle: "circle", bible: "weekly", stars: "all", home: "all" };
  const verified = async (mode: CodeMode) =>
    onDone(await keepEmail(profile, email.trim().toLowerCase(), mode, letters ? kinds[reason.kind] : "none"));

  const title = reason.kind === "circle" ? "Keep your Circle safe"
    : reason.kind === "bible" ? `Keep your ${reason.days.toLocaleString("en-US")} day${reason.days === 1 ? "" : "s"} in the Word safe`
    : reason.kind === "home" ? "Bring your stars to the new icon"
    : "Keep your stars safe";
  const body = reason.kind === "circle"
    ? `${reason.others > 0 ? `${reason.name} and the ${reason.others} other${reason.others === 1 ? "" : "s"} in your Circle live` : `${reason.name} lives`} on this phone. Add your email so they come with you to a new phone. A 6-digit code, no password.`
    : reason.kind === "home"
      ? `On ${freshWhere()}, the new icon starts fresh. Add your email, then sign in on the new icon, and your sky, Circle and Bible journey come with you. A 6-digit code, no password.`
    : reason.kind === "bible"
      ? "Your gold stars and Bible journey live on this phone. Add your email so they come with you to a new phone. A 6-digit code, no password."
      : "Add your email to keep your days, your Circle and your Bible journey safe, the same on every device and back on a new phone with a 6-digit code. No password.";
  const tick = reason.kind === "circle" ? "Email me before their birthdays and milestone days. Unsubscribe in one tap."
    : reason.kind === "bible" ? "Also send me a short Sunday letter with the week's verse. Unsubscribe in one tap."
    : "Also send me milestone reminders and a short Sunday letter with the week's verse. Unsubscribe in one tap.";

  return (
    <>
      <motion.button aria-label="Not now" onClick={onLater} className="fixed inset-0 z-[60] cursor-default bg-[#04060c]/55 backdrop-blur-[6px]"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div role="dialog" aria-modal="true" aria-labelledby="keep-title"
        className="fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-[61] mx-auto max-h-[85dvh] max-w-md overflow-y-auto rounded-[28px] border border-gold/20 bg-[rgba(14,18,32,0.96)] px-5 pb-4 pt-5 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}>
        {reason.kind === "circle" && reason.joined ? (
          <p className="flex items-center gap-2.5 rounded-[18px] border border-gold/20 bg-gold/[0.07] px-3 py-2.5 text-[13.5px] text-[#F3E3BC]">
            <span aria-hidden className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full bg-gradient-to-b from-[#FBD38D] to-[#F0A93A] font-serif text-[16px] text-[#111]">{reason.name.trim().charAt(0).toUpperCase() || "✦"}</span>
            <span><span className="font-semibold">{reason.name}</span> just joined your Circle ✨</span>
          </p>
        ) : (
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold/[0.12] text-xl text-gold" aria-hidden>{reason.kind === "bible" ? "✦" : "✉︎"}</span>
        )}
        <h2 id="keep-title" className="mt-3.5 font-serif text-[26px] leading-tight text-star">{step === "code" ? "Check your email" : title}</h2>
        {step === "email" ? (
          <form onSubmit={submit}>
            <p className="mt-1.5 text-[14px] leading-relaxed text-slate-300">{body}</p>
            <input className="field mt-3" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} maxLength={120}
              onChange={(e) => { setEmail(e.target.value); setErr(""); }} aria-label="Your email" />
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[12.5px] leading-snug text-slate-400">
              <input type="checkbox" checked={letters} onChange={(e) => setLetters(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#F5B041]" />
              <span>{tick}</span>
            </label>
            {err && <p className="mt-2 text-sm text-amber">{err}</p>}
            <button className="btn-primary mt-4 w-full">Send my code</button>
          </form>
        ) : (
          <div className="mt-3"><EmailCode email={email.trim()} onVerified={verified} onChangeEmail={() => setStep("email")} /></div>
        )}
        <button onClick={onLater} className="mt-1 w-full py-3 text-[14px] text-slate-400">{laterLabel}</button>
      </motion.div>
    </>
  );
}
