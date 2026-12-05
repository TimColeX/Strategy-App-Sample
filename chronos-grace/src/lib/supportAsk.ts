/**
 * The gentle "Support aSTARinUS" card: when it may appear, kept on this device.
 *
 * - Only after real use: 7 different days with the app, and never in the first week.
 * - Only after 3 minutes in the app (added up across visits) since the last ask.
 * - Then spaced out: 7 days after the first ask, 30 after the second, 60 after the
 *   third, then every 90. "Maybe later" twice in a row also means every 90 days.
 * - Never within 90 days of a gift, and never on a day another prompt was shown.
 * The caller decides the moment: only at a natural pause, never over something else.
 */

const KEY = "astarinus:support-ask";
const DAY = 86_400_000;

export const ASK_RULES = {
  minDaysUsed: 7,
  minDaysSinceFirstOpen: 7,
  activeMsBetweenAsks: 3 * 60_000,
  /** Days to wait after the 1st, 2nd, 3rd … ask (the last repeats). */
  gapsAfterAsk: [7, 30, 60, 90],
  notNowLimit: 2,
  quietAfterNotNows: 90,
  quietAfterGift: 90,
};

export interface AskState {
  /** Local days the app was used (toDateString), most recent last, up to 60. */
  days: string[];
  /** Time in the app since the last ask. */
  activeMs: number;
  asks: number;
  lastAskAt?: number;
  /** "Maybe later" in a row. */
  notNows: number;
  /** When each Circle blessing was sent, up to 50. */
  blessings: number[];
}

const empty = (): AskState => ({ days: [], activeMs: 0, asks: 0, notNows: 0, blessings: [] });

export function loadAsk(): AskState {
  try { return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return empty(); }
}
function save(s: AskState) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }

/** Counts today as a day the app was used. */
export function noteDayUsed(now = new Date()) {
  const s = loadAsk(), today = now.toDateString();
  if (s.days[s.days.length - 1] === today || s.days.includes(today)) return;
  s.days = [...s.days, today].slice(-60);
  save(s);
}

/** Adds time spent in the app (only while it's on screen). */
export function addActiveTime(ms: number) {
  const s = loadAsk();
  if (s.activeMs >= ASK_RULES.activeMsBetweenAsks) return; // enough already; spare the writes
  s.activeMs += ms;
  save(s);
}

export function noteBlessingSent(now = Date.now()) {
  const s = loadAsk();
  s.blessings = [...s.blessings, now].slice(-50);
  save(s);
}

/** The wait, in days, before the next ask. */
export function nextGapDays(s: AskState): number {
  if (s.notNows >= ASK_RULES.notNowLimit) return ASK_RULES.quietAfterNotNows;
  const g = ASK_RULES.gapsAfterAsk;
  return g[Math.min(Math.max(s.asks - 1, 0), g.length - 1)];
}

export interface AskContext {
  /** Payments are connected. */
  ready: boolean;
  online: boolean;
  /** When this device first opened the app (ms), 0 if unknown. */
  firstOpenAt: number;
  /** The last gift from this account (ms), if any. */
  lastGiftAt?: number;
  /** Another prompt was already shown today. */
  promptedToday: boolean;
}

export function askDue(ctx: AskContext, s = loadAsk(), now = Date.now()): boolean {
  if (!ctx.ready || !ctx.online || ctx.promptedToday) return false;
  if (!ctx.firstOpenAt || now - ctx.firstOpenAt < ASK_RULES.minDaysSinceFirstOpen * DAY) return false;
  if (s.days.length < ASK_RULES.minDaysUsed) return false;
  if (s.activeMs < ASK_RULES.activeMsBetweenAsks) return false;
  if (ctx.lastGiftAt && now - ctx.lastGiftAt < ASK_RULES.quietAfterGift * DAY) return false;
  if (s.asks > 0 && s.lastAskAt && now - s.lastAskAt < nextGapDays(s) * DAY) return false;
  return true;
}

export function markAsked(now = Date.now()) {
  const s = loadAsk();
  s.asks += 1; s.lastAskAt = now; s.activeMs = 0;
  save(s);
}

export function markNotNow() { const s = loadAsk(); s.notNows += 1; save(s); }
export function markAccepted() { const s = loadAsk(); s.notNows = 0; save(s); }

/** The personal line on the card, or null when there's nothing warm to say yet. */
export function personalLine(appName: string, s = loadAsk(), now = new Date()): string | null {
  const monthAgo = now.getTime() - 30 * DAY;
  const sent = s.blessings.filter((t) => t > monthAgo).length;
  if (sent >= 3) return `You've sent ${sent} blessings to your Circle this month.`;
  const days = s.days.filter((d) => new Date(d).getTime() > monthAgo).length;
  if (days >= 5) return `You've opened ${appName} on ${days} days this month.`;
  if (sent >= 1) return `You've sent ${sent === 1 ? "a blessing" : `${sent} blessings`} to your Circle this month.`;
  return null;
}
