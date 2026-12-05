import { useEffect } from "react";
import { COMPANY, TIP_AMOUNTS, tipLink, tipsReady, TipAmount } from "../lib/monetization";
import { APP_NAME } from "../lib/brand";
import { track } from "../lib/events";
import { linkWithGiver } from "../lib/gifts";
import { Panel } from "./Panel";
import { Mark } from "./icons";

/** "Support aSTARinUS": one-time tips through Stripe Payment Links. */
export function SupportView({ onClose, source }: { onClose: () => void; source: string }) {
  const ready = tipsReady();
  useEffect(() => { track("tip_modal_opened", { source, ready }); }, [source, ready]);

  const go = (amount: TipAmount | "custom") => {
    const url = tipLink(amount);
    if (!url) return;
    track("tip_checkout_started", { amount: String(amount), source });
    // Stripe returns to /#thank-you after payment; the account id lets the gift light the heart.
    void linkWithGiver(url).then((u) => { window.location.href = u; });
  };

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
