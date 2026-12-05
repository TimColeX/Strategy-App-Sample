import { motion } from "framer-motion";
import { FormEvent, useState } from "react";
import { localToday, parseISODate, toUTCDay } from "../lib/dates";
import { DateField } from "./DateField";
import { APP_NAME } from "../lib/brand";
import { Wordmark } from "./Wordmark";
import { accountsAvailable, EMAIL_RE, loadCloudProfile, type CodeMode } from "../lib/account";
import type { UserProfile } from "../lib/storage";
import { EmailCode } from "./EmailCode";

/**
 * First run: birth date and first name, and an optional email (confirmed with
 * a 6-digit code). Without an email, "Keep your stars safe" offers it later. "Already use aSTARinUS?" signs in with an email
 * code and brings the profile back from the cloud.
 * Without the cloud (a local preview), only the birth date and name are asked.
 */
export function Onboarding({ onDone }: { onDone: (p: UserProfile) => void }) {
  const cloud = accountsAvailable();
  const [step, setStep] = useState<"details" | "code" | "signin" | "signin-code">("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = parseISODate(date);
    if (!b) return setError("Please choose your birth date.");
    if (toUTCDay(b) > toUTCDay(localToday())) return setError("That date is still in the future.");
    if (b.y < 1900) return setError("Please choose a date after 1900.");
    if (!name.trim()) return setError("Please add your first name.");
    if (!cloud || !email.trim()) return onDone({ name: name.trim(), birthDate: date, inclusiveCount: false });
    if (!EMAIL_RE.test(email.trim())) return setError("Please check your email address, or leave it empty.");
    setError("");
    setStep("code");
  };

  /** After the code: a new account keeps what was typed; an existing one comes back from the cloud. */
  const finish = async (mode: CodeMode) => {
    const address = email.trim().toLowerCase();
    if (mode === "signin") {
      const cp = await loadCloudProfile();
      if (cp) return onDone({ name: cp.name, birthDate: cp.birth_date, inclusiveCount: false, email: address });
      if (step === "signin-code") { setStep("details"); setError("Signed in. Please add your birth date and name to finish."); return; }
    }
    onDone({ name: name.trim(), birthDate: date, inclusiveCount: false, email: address });
  };

  return (
    <motion.div
      className="absolute inset-x-0 bottom-0 z-20 mx-auto max-h-full w-full max-w-md overflow-y-auto px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-6"
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0, transition: { delay: 1.2, duration: 1.2 } }}
      exit={{ opacity: 0, y: 40, transition: { duration: 0.6 } }}
    >
      <p className="mb-3 text-center text-[12px] font-medium tracking-[0.35em]"><Wordmark /></p>
      <h1 className="mb-8 text-center font-serif text-[40px] leading-tight text-star">
        {step === "details" ? "When did your story begin?" : step === "signin" || step === "signin-code" ? "Welcome back" : "Check your email"}
      </h1>
      <div className="glass rounded-3xl p-5">
        {step === "details" && (
          <form onSubmit={submit} className="space-y-4">
            <DateField blank value={date} onChange={(d) => { setDate(d); setError(""); }} />
            <label className="block">
              <span className="label">First name</span>
              <input value={name} onChange={(e) => { setName(e.target.value); setError(""); }} autoComplete="given-name" placeholder="Your name" className="field" maxLength={40} required />
            </label>
            {cloud && (
              <label className="block">
                <span className="label">Email <span className="normal-case tracking-normal text-slate-500">(optional)</span></span>
                <input value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" className="field" maxLength={120} />
                <span className="mt-1.5 block text-[12px] leading-snug text-slate-500">Keeps your days safe if you change phones, and tells you before milestone days. You can add it later.</span>
              </label>
            )}
            {error && <p className="text-sm text-amber">{error}</p>}
            <button type="submit" className="btn-primary w-full">{cloud && email.trim() ? "Continue" : "Reveal my days"}</button>
            {cloud && <button type="button" onClick={() => { setError(""); setStep("signin"); }} className="w-full text-center text-[13px] text-slate-400 underline-offset-4 hover:underline">Already use {APP_NAME}? Sign in</button>}
            <p className="text-center text-[11.5px] leading-snug text-slate-500">
              By continuing you agree to our <a href="/terms/" target="_blank" rel="noopener" className="underline underline-offset-2">Terms</a> and <a href="/privacy/" target="_blank" rel="noopener" className="underline underline-offset-2">Privacy Policy</a>. For ages 13 and over.
            </p>
          </form>
        )}
        {step === "code" && <EmailCode email={email.trim()} onVerified={finish} onChangeEmail={() => setStep("details")} />}
        {step === "signin" && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!EMAIL_RE.test(email.trim())) return setError("Please add a valid email address."); setError(""); setStep("signin-code"); }}>
            <label className="block">
              <span className="label">Your email</span>
              <input value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" className="field" maxLength={120} required />
            </label>
            {error && <p className="text-sm text-amber">{error}</p>}
            <button className="btn-primary w-full">Send me a code</button>
            <button type="button" onClick={() => setStep("details")} className="w-full text-center text-[13px] text-slate-400">I'm new here</button>
          </form>
        )}
        {step === "signin-code" && <EmailCode email={email.trim()} prefer="signin" onVerified={finish} onChangeEmail={() => setStep("signin")} />}
      </div>
      <p className="mt-4 text-center text-xs text-slate-500">
        {cloud ? "Your email is only used for aSTARinUS. You choose which emails you get, and can stop any of them in one tap." : "Everything stays on this device."}
      </p>
    </motion.div>
  );
}
