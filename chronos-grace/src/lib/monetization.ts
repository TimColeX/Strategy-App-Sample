/**
 * Monetization settings, kept apart from the day and milestone logic so tips,
 * prompts and (later) paid features can be switched on or off in one place.
 *
 * Tips use Stripe Payment Links (no backend): create one link per amount plus
 * one "customer chooses what to pay" link in the Stripe dashboard, set each
 * link's after-payment redirect to https://<your-domain>/#thank-you, and put
 * the URLs in the environment variables below (Cloudflare Pages → Settings →
 * Variables). Until they are set, the Support page explains that payments
 * aren't connected yet and the gentle prompt never appears.
 */
const env = import.meta.env;

export const COMPANY = "RADARLADE Solutions";
export const COMPANY_URL = "https://radarlade.com";

export const TIP_AMOUNTS = [5, 10, 25] as const;
export type TipAmount = (typeof TIP_AMOUNTS)[number];

/** Monthly gifts (Stripe subscriptions), each cancellable any time in the portal. */
export const MONTHLY_AMOUNTS = [3, 5, 10] as const;
export type MonthlyAmount = (typeof MONTHLY_AMOUNTS)[number];

export const MONETIZATION = {
  tips: {
    enabled: true,
    currency: "CAD",
    // The live RADARLADE Solutions Payment Links (public addresses, safe to ship).
    // A Cloudflare Pages variable of the same name overrides each one.
    links: {
      5: (env.VITE_STRIPE_TIP_5 as string | undefined) || "https://buy.stripe.com/28E00bcw75ix3Az4RH2sM04",
      10: (env.VITE_STRIPE_TIP_10 as string | undefined) || "https://buy.stripe.com/14A6oz7bNcKZdb9dod2sM08",
      25: (env.VITE_STRIPE_TIP_25 as string | undefined) || "https://buy.stripe.com/3cIfZ9anZ7qFb31gAp2sM09",
      custom: (env.VITE_STRIPE_TIP_CUSTOM as string | undefined) || "https://buy.stripe.com/dRm7sD53F12h1sr1Fv2sM07",
    },
  },
  monthly: {
    links: {
      3: (env.VITE_STRIPE_MONTHLY_3 as string | undefined) || "https://buy.stripe.com/dRm14f53FdP30on4RH2sM0a",
      5: (env.VITE_STRIPE_MONTHLY_5 as string | undefined) || "https://buy.stripe.com/bJe00b8fRaCR3Azfwl2sM0b",
      10: (env.VITE_STRIPE_MONTHLY_10 as string | undefined) || "https://buy.stripe.com/9B600b9jVcKZgnl6ZP2sM0c",
    } as Record<MonthlyAmount, string>,
    /** Stripe's customer portal: supporters sign in with their email to change or cancel. */
    portal: (env.VITE_STRIPE_PORTAL as string | undefined) || "https://billing.stripe.com/p/login/8x214ffIj5ix8UT5VL2sM00",
  },
  /** The gentle "Support aSTARinUS" card; its timing rules are in supportAsk.ts. */
  tipPrompt: { enabled: true },
};

export const tipsReady = () =>
  MONETIZATION.tips.enabled && Object.values(MONETIZATION.tips.links).some((u) => !!u && /^https:\/\//.test(u));

export const tipLink = (amount: TipAmount | "custom") => {
  const u = MONETIZATION.tips.links[amount];
  return u && /^https:\/\//.test(u) ? u : null;
};

const https = (u: string | undefined) => (u && /^https:\/\//.test(u) ? u : null);
export const monthlyLink = (amount: MonthlyAmount) => https(MONETIZATION.monthly.links[amount]);
export const portalLink = () => https(MONETIZATION.monthly.portal);

// --- Gentle prompt pacing (per device) ---------------------------------------

const FIRST_OPEN_KEY = "chronos-grace:first-open";

const read = (k: string) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const write = (k: string, v: number) => { try { localStorage.setItem(k, String(v)); } catch { /* ignore */ } };

export function noteFirstOpen() {
  if (!read(FIRST_OPEN_KEY)) write(FIRST_OPEN_KEY, Date.now());
}

/** When this device first opened the app (ms), 0 if unknown. */
export const firstOpenAt = () => read(FIRST_OPEN_KEY);
