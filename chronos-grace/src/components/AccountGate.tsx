import { FormEvent, useState } from "react";
import { motion } from "framer-motion";
import { APP_NAME } from "../lib/brand";
import { EMAIL_RE, loadCloudProfile, type CodeMode } from "../lib/account";
import type { UserProfile } from "../lib/storage";
import { EmailCode } from "./EmailCode";
import { IconClose, Mark } from "./icons";

/**
 * Asks for a first name and a confirmed email. Required once for people who
 * started before emails existed (no close button); also used from You to
 * change the email (closable).
 */
export function AccountGate({ profile, onDone, onClose, title }: {
  profile: UserProfile;
  onDone: (p: UserProfile) => void;
  onClose?: () => void;
  title?: string;
}) {
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(onClose ? "" : profile.email ?? "");
  const [step, setStep] = useState<"details" | "code">("details");
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Please add your first name.");
    if (!EMAIL_RE.test(email.trim())) return setError("Please add a valid email address.");
    setError(""); setStep("code");
  };
  const finish = async (mode: CodeMode) => {
    const address = email.trim().toLowerCase();
    // Signing in to an existing account brings its name and days with it.
    if (mode === "signin") {
      const cp = await loadCloudProfile();
      if (cp) return onDone({ ...profile, name: cp.name, birthDate: cp.birth_date, inclusiveCount: cp.inclusive, email: address });
    }
    onDone({ ...profile, name: name.trim(), email: address });
  };

  return (
    <motion.div className="fixed inset-0 z-50 overflow-y-auto bg-[#05070d]/90 px-5 pb-10 pt-[max(2rem,var(--sat))] backdrop-blur-md"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="mx-auto max-w-md">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2"><Mark width={22} height={22} /><span className="text-[11px] uppercase tracking-[0.3em] text-gold/80">{APP_NAME}</span></span>
          {onClose && <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full text-slate-400"><IconClose width={20} height={20} /></button>}
        </div>
        <h1 className="mt-10 font-serif text-[36px] leading-tight text-star">{step === "code" ? "Check your email" : title ?? "One last thing"}</h1>
        {step === "details" && !onClose && (
          <p className="mt-3 text-[15px] leading-relaxed text-slate-300">
            Add your name and email so we can tell you before your milestone days and your Circle's, and so you can restore your days on a new phone. Everything you have so far stays as it is.
          </p>
        )}
        <div className="glass mt-6 rounded-3xl p-5">
          {step === "details" ? (
            <form onSubmit={submit} className="space-y-4">
              <label className="block">
                <span className="label">First name</span>
                <input className="field" value={name} onChange={(e) => { setName(e.target.value); setError(""); }} autoComplete="given-name" maxLength={40} required />
              </label>
              <label className="block">
                <span className="label">{onClose ? "New email" : "Email"}</span>
                <input className="field" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} maxLength={120} required />
              </label>
              {error && <p className="text-sm text-amber">{error}</p>}
              <button className="btn-primary w-full">Send me a code</button>
            </form>
          ) : (
            <EmailCode email={email.trim()} onVerified={finish} onChangeEmail={() => setStep("details")} />
          )}
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">You choose which emails you get, and can stop any of them in one tap.</p>
      </div>
    </motion.div>
  );
}
