import { useEffect } from "react";
import { COMPANY, TIP_AMOUNTS, tipLink, tipsReady, TipAmount } from "../lib/monetization";
import { APP_NAME } from "../lib/brand";
import { track } from "../lib/events";
import { linkWithGiver } from "../lib/gifts";
import { Panel } from "./Panel";
import { Mark } from "./icons";

/** Opens Stripe for a gift. Stripe returns to /#thank-you; the account id lets the gift light the heart. */
function startTip(amount: TipAmount | "custom", source: string) {
  const url = tipLink(amount);
  if (!url) return;
  track("tip_checkout_started", { amount: String(amount), source });
  void linkWithGiver(url).then((u) => { window.location.href = u; });
}

/** "Support aSTARinUS": one-time tips through Stripe Payment Links. */
export function SupportView({ onClose, source }: { onClose: () => void; source: string }) {
  const ready = tipsReady();
  useEffect(() => { track("tip_modal_opened", { source, ready }); }, [source, ready]);
  const go = (amount: TipAmount | "custom") => startTip(amount, source);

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

      <div className="mt-6 grid grid-cols-3 gap-2">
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

      {!ready && (
        <p className="mt-4 rounded-xl bg-white/[0.04] px-4 py-3 text-center text-sm text-slate-400">
          Payments aren't connected yet. Thank you for wanting to help.
        </p>
      )}

      <p className="mt-6 text-center text-xs leading-relaxed text-slate-500">
        Amounts are in Canadian dollars. Each gift is a single payment, never a subscription. Pay by card, Apple Pay or Google Pay, processed securely by Stripe. Tips support {COMPANY}, the company behind {APP_NAME}, and aren't tax-deductible.
      </p>
    </Panel>
  );
}

/** Shown when Stripe sends someone back after a tip. */
export function ThankYouView({ onClose }: { onClose: () => void }) {
  useEffect(() => { track("tip_completed"); }, []);
  return (
    <Panel title="Thank you" onClose={onClose}>
      <div className="flex flex-col items-center py-4 text-center">
        <Mark width={56} height={56} />
        <p className="mt-5 max-w-[22rem] font-serif text-[24px] leading-snug text-star">Your gift helps keep {APP_NAME} shining.</p>
        <p className="mt-2 max-w-[22rem] text-sm text-slate-400">A receipt is on its way to your email from Stripe.</p>
        <button onClick={onClose} className="btn-primary mt-7 w-full">Back to my stars</button>
      </div>
    </Panel>
  );
}

/**
 * The gentle ask, shown now and then at a quiet moment (timing in supportAsk.ts).
 * Smaller than the Support page: one warm line, three amounts, and "Maybe later".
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
  const go = (amount: TipAmount | "custom") => { onGive(); startTip(amount, "ask"); };
  return (
    <Panel title={`Support ${APP_NAME}`} onClose={onLater}>
      <div className="flex flex-col items-center pt-1 text-center">
        <Mark width={40} height={40} />
        {line && <p className="mt-4 text-[13px] font-medium tracking-wide text-gold">{line}</p>}
        <p className={`${line ? "mt-2" : "mt-4"} max-w-[22rem] font-serif text-[21px] leading-snug text-star`}>
          {APP_NAME} is free, made by a small team in Saskatchewan.
        </p>
        <p className="mt-2 max-w-[22rem] text-sm leading-relaxed text-slate-400">If it has blessed you, a gift keeps it shining.</p>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2">
        {TIP_AMOUNTS.map((a) => (
          <button key={a} disabled={!tipLink(a)} onClick={() => go(a)}
            className="rounded-2xl border border-gold/25 bg-gold/[0.06] py-3.5 text-center transition enabled:active:scale-[0.98] disabled:opacity-40">
            <span className="block text-[24px] font-light leading-none text-[#E8D5A8] tabular-nums">${a}</span>
          </button>
        ))}
      </div>
      <button disabled={!tipLink("custom")} onClick={() => go("custom")} className="mt-2 w-full py-2 text-sm text-slate-300 disabled:opacity-40">
        Another amount
      </button>

      <p className="mt-2 text-center text-[13px] text-[#D9C2FF]">
        {hasAccount ? "Givers receive the violet heart\u00a0♥" : "Add your email in Profile to receive the heart\u00a0♥"}
      </p>

      <button onClick={onLater} className="btn-ghost mt-5 w-full">Maybe later</button>
      <p className="mt-3 text-center text-[11.5px] leading-relaxed text-slate-500">In Canadian dollars · one payment, never a subscription</p>
    </Panel>
  );
}
