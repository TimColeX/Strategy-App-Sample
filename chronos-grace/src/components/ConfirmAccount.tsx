import { useState } from "react";
import { motion } from "framer-motion";
import { loadCloudProfile } from "../lib/account";
import type { UserProfile } from "../lib/storage";
import { EmailCode } from "./EmailCode";

/**
 * The app shows an email but has lost its sign-in to that account. A code brings
 * it back, and anything made in the meantime (invites, shares) moves across with it.
 */
export function ConfirmAccount({ profile, onDone, onLater }: {
  profile: UserProfile;
  onDone: (p: UserProfile) => void | Promise<void>;
  onLater: () => void;
}) {
  const email = profile.email ?? "";
  const [step, setStep] = useState<"ask" | "code">("ask");

  const verified = async () => {
    const cp = await loadCloudProfile().catch(() => null);
    await onDone(cp ? { ...profile, name: cp.name, birthDate: cp.birth_date, email } : profile);
  };

  return (
    <>
      <motion.button aria-label="Later" onClick={onLater} className="fixed inset-0 z-[60] cursor-default bg-[#04060c]/55 backdrop-blur-[6px]"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div role="dialog" aria-modal="true" aria-labelledby="confirm-title"
        className="fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-[61] mx-auto max-h-[85dvh] max-w-md overflow-y-auto rounded-[28px] border border-gold/20 bg-[rgba(14,18,32,0.96)] px-5 pb-4 pt-5 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}>
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold/[0.12] text-xl text-gold" aria-hidden>✉︎</span>
        <h2 id="confirm-title" className="mt-3.5 font-serif text-[26px] leading-tight text-star">{step === "code" ? "Check your email" : "Please confirm it's you"}</h2>
        {step === "ask" ? (
          <>
            <p className="mt-1.5 text-[14px] leading-relaxed text-slate-300">
              This app was signed out of <b className="font-medium text-star">{email}</b>. Confirm with a 6-digit code to keep your Circle, invites and Bible journey together, the same here and in Safari.
            </p>
            <button onClick={() => setStep("code")} className="btn-primary mt-4 w-full">Send my code</button>
          </>
        ) : (
          <div className="mt-3"><EmailCode email={email} prefer="signin" onVerified={verified} onChangeEmail={() => setStep("ask")} /></div>
        )}
        <button onClick={onLater} className="mt-1 w-full py-3 text-[14px] text-slate-400">Later</button>
      </motion.div>
    </>
  );
}
