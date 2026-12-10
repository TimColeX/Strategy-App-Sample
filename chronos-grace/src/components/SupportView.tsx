import { FormEvent, useEffect, useState } from "react";
import { MONTHLY_AMOUNTS, monthlyLink, portalLink, TIP_AMOUNTS, tipLink, tipsReady, TipAmount, type MonthlyAmount } from "../lib/monetization";
import { APP_NAME } from "../lib/brand";
import { track } from "../lib/events";
import { giftReceiptEmail, linkWithGiver, refreshGift, waitForGift } from "../lib/gifts";
import { accountsAvailable, EMAIL_RE, type CodeMode } from "../lib/account";
import type { UserProfile } from "../lib/storage";
import { EmailCode } from "./EmailCode";
import { keepEmail } from "./KeepSafePrompt";
import { GIVER_VIOLET, HeartGlyph } from "./GiverHeart";
import { Panel } from "./Panel";
import { Mark } from "./icons";
import { CompanyLink } from "./CompanyLink";

/** Opens Stripe for a gift. Stripe returns to /#thank-you; the account id lets the gift light the heart. */
function startTip(amount: TipAmount | "custom", source: string) {
  const url = tipLink(amount);
  if (!url) return;
  track("tip_checkout_started", { amount: String(amount), source });
  void linkWithGiver(url).then((u) => { window.location.href = u; });
}

/** Opens Stripe for a monthly gift (a subscription the giver can cancel in the portal). */
function startMonthly(amount: MonthlyAmount, source: string) {
  const url = monthlyLink(amount);
  if (!url) return;
  track("tip_checkout_started", { amount: `${amount}/month`, source });
  void linkWithGiver(url).then((u) => { window.location.href = u; });
}

/** "Support aSTARinUS": one-time or monthly gifts through Stripe Payment Links. */
export function SupportView({ onClose, source }: { onClose: () => void; source: string }) {
  const ready = tipsReady();
  const [monthly, setMonthly] = useState(true);
  useEffect(() => { track("tip_modal_opened", { source, ready }); }, [source, ready]);
  const go = (amount: TipAmount | "custom") => startTip(amount, source);
  const portal = portalLink();

  return (
    <Panel title={`Support ${APP_NAME}`} onClose={onClose}>
      <div className="flex flex-col items-center pb-1 pt-2 text-center">
        <Mark width={44} height={44} />
        <p className="mt-4 max-w-[22rem] font-serif text-[21px] leading-snug text-star">
          {APP_NAME} is free, and its heart always will be.
        </p>
        <p className="mt-2 max-w-[22rem] text-sm leading-relaxed text-slate-400">
          If it has blessed you, a gift helps keep the lights on: new features, the spoken blessings, and the servers that send your reminders and keep your Circle safe.
        </p>
      </div>

      <div role="group" aria-label="How often" className="mx-auto mt-6 flex w-fit rounded-full border border-white/10 bg-white/[0.04] p-1 text-[13.5px]">
        {([true, false] as const).map((m) => (
          <button key={String(m)} aria-pressed={monthly === m} onClick={() => setMonthly(m)}
            className={`rounded-full px-5 py-1.5 transition ${monthly === m ? "bg-gold/[0.16] text-[#E8D5A8]" : "text-slate-400"}`}>
            {m ? "Monthly" : "Once"}
          </button>
        ))}
      </div>

      {monthly ? (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {MONTHLY_AMOUNTS.map((a) => (
              <button key={a} disabled={!monthlyLink(a)} onClick={() => startMonthly(a, source)}
                className="rounded-2xl border border-gold/25 bg-gold/[0.06] py-4 text-center transition enabled:active:scale-[0.98] disabled:opacity-40">
                <span className="block text-[26px] font-light leading-none text-[#E8D5A8] tabular-nums">${a}</span>
                <span className="mt-1.5 block text-[11px] tracking-wide text-slate-400">a month</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-center text-[13px] text-slate-400">Cancel any time with “Manage my monthly gift” below.</p>
        </>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {TIP_AMOUNTS.map((a) => (
              <button key={a} disabled={!tipLink(a)} onClick={() => go(a)}
                className="rounded-2xl border border-gold/25 bg-gold/[0.06] py-4 text-center transition enabled:active:scale-[0.98] disabled:opacity-40">
                <span className="block text-[26px] font-light leading-none text-[#E8D5A8] tabular-nums">${a}</span>
              </button>
            ))}
          </div>
          <button disabled={!tipLink("custom")} onClick={() => go("custom")} className="btn-ghost mt-2 w-full disabled:opacity-40">
            Choose your own amount
          </button>
        </>
      )}

      {!ready && (
        <p className="mt-4 rounded-xl bg-white/[0.04] px-4 py-3 text-center text-sm text-slate-400">
          Payments aren't connected yet. Thank you for wanting to help.
        </p>
      )}

      <p className="mt-6 text-center text-xs leading-relaxed text-slate-500">
        Amounts are in Canadian dollars. {monthly ? "A monthly gift renews each month until you cancel; Stripe emails a receipt each time." : "A one-time gift is a single payment, nothing more."} Pay by card, Apple Pay or Google Pay, processed securely by Stripe. Gifts support <CompanyLink />, the company behind {APP_NAME}, and aren't tax-deductible.
      </p>
      {portal && (
        <a href={portal} target="_blank" rel="noopener noreferrer" onClick={() => track("tip_portal_opened", { source })}
          className="mt-3 block text-center text-[13px] text-slate-300 underline decoration-white/20 underline-offset-4">
          Manage my monthly gift
        </a>
      )}
    </Panel>
  );
}

/** Shown when Stripe sends someone back after a tip. */
export function ThankYouView({ profile, onEmail, onClose }: {
  profile: UserProfile | null;
  /** Someone with no email yet confirmed one here, so the heart stays with them. */
  onEmail: (p: UserProfile) => void;
  onClose: () => void;
}) {
  useEffect(() => { track("tip_completed"); }, []);
  const offer = !!profile && accountsAvailable() && !profile.email;
  const [email, setEmail] = useState("");
  const [fromReceipt, setFromReceipt] = useState(false);
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [err, setErr] = useState("");
  // The webhook may take a few seconds: once the gift is in, offer the receipt's email back.
  useEffect(() => {
    if (!offer) return;
    let live = true;
    void waitForGift().then(() => giftReceiptEmail()).then((e) => {
      if (live && e) { setEmail((cur) => (cur ? cur : e)); setFromReceipt(true); }
    }).catch(() => {});
    return () => { live = false; };
  }, [offer]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) return setErr("Please add a valid email address.");
    setErr(""); setStep("code");
  };
  const verified = async (mode: CodeMode) => {
    if (!profile) return;
    const next = await keepEmail(profile, email.trim().toLowerCase(), mode, "none");
    await refreshGift().catch(() => null);
    onEmail(next); setStep("done");
  };
  return (
    <Panel title="Thank you" onClose={onClose}>
      <div className="flex flex-col items-center py-4 text-center">
        <HeartGlyph size={48} pulse />
        <p className="mt-5 max-w-[22rem] font-serif text-[24px] leading-snug text-star">Your gift helps keep {APP_NAME} shining.</p>
        <p className="mt-2 max-w-[22rem] text-sm text-slate-400">A receipt is on its way from Stripe.</p>
        {offer && step !== "done" && (
          <div className="mt-6 w-full rounded-[22px] border border-[#B98BFF]/30 bg-[#B98BFF]/[0.07] p-4 text-left">
            <p className="font-serif text-[20px] text-star">{step === "code" ? "Check your email" : <>Keep your violet heart <span style={{ color: GIVER_VIOLET }}>♥</span></>}</p>
            {step === "email" ? (
              <form onSubmit={submit}>
                <p className="mt-1 text-[13.5px] leading-relaxed text-slate-300">Confirm your email and the heart stays with you, on this phone and any new one.</p>
                <div className="relative mt-3">
                  <input className={`field ${fromReceipt ? "pr-32" : ""}`} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} maxLength={120}
                    onChange={(e) => { setEmail(e.target.value); setFromReceipt(false); setErr(""); }} aria-label="Your email" />
                  {fromReceipt && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] tracking-wide text-[#E8C98A]">from your receipt</span>}
                </div>
                {err && <p className="mt-2 text-sm text-amber">{err}</p>}
                <button className="btn-primary mt-3 w-full">Send my code</button>
              </form>
            ) : (
              <div className="mt-3"><EmailCode email={email.trim()} onVerified={verified} onChangeEmail={() => setStep("email")} /></div>
            )}
          </div>
        )}
        {step === "done" && <p className="mt-5 text-[14px] text-[#D9C2FF]">Your violet heart is safe ♥ Use this email on a new phone.</p>}
        {offer && step !== "done"
          ? <button onClick={onClose} className="mt-2 w-full py-3 text-[14px] text-slate-400">Back to my stars</button>
          : <button onClick={onClose} className="btn-primary mt-7 w-full">Back to my stars</button>}
      </div>
    </Panel>
  );
}

/**
 * The gentle ask, shown now and then at a quiet moment (timing in supportAsk.ts).
 * Smaller than the Support page: two short lines, three amounts, and "Maybe later".
 */
export function SupportAsk({ line, hasAccount, onLater, onGive }: {
  /** Something personal ("You've opened … on 12 days this month"), if there is one. */
  line: string | null;
  /** Without an email account the gift can't light the heart. */
  hasAccount: boolean;
  onLater: () => void;
  /** Called just before Stripe opens. */
  onGive: () => void;
}) {
  const [monthly, setMonthly] = useState(true);
  const go = (amount: TipAmount | "custom") => { onGive(); startTip(amount, "ask"); };
  const goMonthly = (amount: MonthlyAmount) => { onGive(); startMonthly(amount, "ask"); };
  return (
    <Panel title={`Support ${APP_NAME}`} onClose={onLater}>
      <div className="pt-1 text-center">
        {line && <p className="text-[13px] font-medium tracking-wide text-gold">{line}</p>}
        <p className={`${line ? "mt-2" : ""} font-serif text-[19px] leading-snug text-star [text-wrap:balance]`}>If it has blessed you, a gift keeps it shining.</p>
      </div>

      <div role="group" aria-label="How often" className="mx-auto mt-4 flex w-fit rounded-full border border-white/10 bg-white/[0.04] p-1 text-[13px]">
        {([true, false] as const).map((m) => (
          <button key={String(m)} aria-pressed={monthly === m} onClick={() => setMonthly(m)}
            className={`rounded-full px-4 py-1 transition ${monthly === m ? "bg-gold/[0.16] text-[#E8D5A8]" : "text-slate-400"}`}>
            {m ? "Monthly" : "Once"}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {monthly
          ? MONTHLY_AMOUNTS.map((a) => (
            <button key={a} disabled={!monthlyLink(a)} onClick={() => goMonthly(a)}
              className="rounded-2xl border border-gold/25 bg-gold/[0.06] py-3.5 text-center transition enabled:active:scale-[0.98] disabled:opacity-40">
              <span className="block text-[24px] font-light leading-none text-[#E8D5A8] tabular-nums">${a}</span>
              <span className="mt-1 block text-[10.5px] tracking-wide text-slate-400">a month</span>
            </button>
          ))
          : TIP_AMOUNTS.map((a) => (
            <button key={a} disabled={!tipLink(a)} onClick={() => go(a)}
              className="rounded-2xl border border-gold/25 bg-gold/[0.06] py-3.5 text-center transition enabled:active:scale-[0.98] disabled:opacity-40">
              <span className="block text-[24px] font-light leading-none text-[#E8D5A8] tabular-nums">${a}</span>
              <span className="mt-1 block text-[10.5px] tracking-wide text-slate-400">once</span>
            </button>
          ))}
      </div>
      {monthly
        ? <p className="mt-2 w-full py-2 text-center text-sm text-slate-400">Cancel any time</p>
        : <button disabled={!tipLink("custom")} onClick={() => go("custom")} className="mt-2 w-full py-2 text-sm text-slate-300 disabled:opacity-40">Another amount</button>}

      <p className="mt-2 text-center text-[13px] text-[#D9C2FF]">
        {hasAccount ? "Givers receive the violet heart\u00a0♥" : "Add your email in Profile to receive the heart\u00a0♥"}
      </p>

      <button onClick={onLater} className="btn-ghost mt-5 w-full">Maybe later</button>
      <p className="mt-3 text-center text-[11.5px] leading-relaxed text-slate-500">{monthly ? "In Canadian dollars · renews monthly until you cancel" : "In Canadian dollars · a single payment"}</p>
    </Panel>
  );
}
