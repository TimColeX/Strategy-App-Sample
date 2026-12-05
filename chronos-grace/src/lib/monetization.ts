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

export const TIP_AMOUNTS = [5, 10, 25] as const;
export type TipAmount = (typeof TIP_AMOUNTS)[number];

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
  /** The gentle "Support aSTARinUS" card shown after a blessing or on a milestone day. */
  tipPrompt: {
    enabled: true,
    minDaysSinceFirstOpen: 7,
    minDaysBetweenPrompts: 30,
  },
};

export const tipsReady = () =>
  MONETIZATION.tips.enabled && Object.values(MONETIZATION.tips.links).some((u) => !!u && /^https:\/\//.test(u));

export const tipLink = (amount: TipAmount | "custom") => {
  const u = MONETIZATION.tips.links[amount];
  return u && /^https:\/\//.test(u) ? u : null;
};

// --- Gentle prompt pacing (per device) ---------------------------------------

const FIRST_OPEN_KEY = "chronos-grace:first-open";
const LAST_PROMPT_KEY = "chronos-grace:last-tip-prompt";
const DAY = 86_400_000;

const read = (k: string) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const write = (k: string, v: number) => { try { localStorage.setItem(k, String(v)); } catch { /* ignore */ } };

export function noteFirstOpen() {
  if (!read(FIRST_OPEN_KEY)) write(FIRST_OPEN_KEY, Date.now());
}

/** Whether the gentle support card may appear now: never in the first week, at most once a month. */
export function mayPromptForTip(now = Date.now()): boolean {
  const p = MONETIZATION.tipPrompt;
  if (!p.enabled || !tipsReady()) return false;
  const first = read(FIRST_OPEN_KEY);
  if (!first || now - first < p.minDaysSinceFirstOpen * DAY) return false;
  return now - read(LAST_PROMPT_KEY) >= p.minDaysBetweenPrompts * DAY;
}

export function notePromptShown(now = Date.now()) {
  write(LAST_PROMPT_KEY, now);
}
