/**
 * When to ask about notifications. Prompts appear only right after something
 * that makes the reason obvious, never more than one a day, and "Not now"
 * waits at least two weeks before asking again. Kept on this device.
 */
export type PromptKind = "reminders" | "morning" | "install" | "email";

const KEY = "astarinus:prompts";
const MORNINGS = "astarinus:morning-opens";
const SNOOZE_DAYS = 14;

interface State {
  /** The day (toDateString) a prompt was last shown. */
  last?: string;
  snooze: Partial<Record<PromptKind, string>>;
  done: Partial<Record<PromptKind, boolean>>;
  /** What the person wanted when we showed the iPhone install guide, offered again once installed. */
  after?: "reminders" | "morning";
}

function load(): State {
  try { return { snooze: {}, done: {}, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return { snooze: {}, done: {} }; }
}
function save(s: State) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: we may ask again */ } }

export function canPrompt(kind: PromptKind, now = new Date()): boolean {
  const s = load();
  if (s.done[kind]) return false;
  if (s.last === now.toDateString()) return false;
  const until = s.snooze[kind];
  return !until || now.getTime() >= new Date(until).getTime();
}

/** Another prompt was already shown today (the app shows at most one a day). */
export function promptedToday(now = new Date()): boolean { return load().last === now.toDateString(); }

export function markShown(now = new Date()) { const s = load(); s.last = now.toDateString(); save(s); }

/** "Not now": wait two weeks. */
export function snooze(kind: PromptKind, now = new Date()) {
  const s = load();
  s.snooze[kind] = new Date(now.getTime() + SNOOZE_DAYS * 86_400_000).toISOString();
  save(s);
}

/** Turned on (or permanently declined): never ask about it again. */
export function finish(kind: PromptKind) { const s = load(); s.done[kind] = true; delete s.snooze[kind]; save(s); }

export function setAfterInstall(want: State["after"]) { const s = load(); s.after = want; save(s); }
export function afterInstall() { return load().after; }

/** Remembers that the app was opened this morning (before 11 am). */
export function recordOpen(now = new Date()) {
  if (now.getHours() >= 11) return;
  try {
    const list: string[] = JSON.parse(localStorage.getItem(MORNINGS) ?? "[]");
    const today = now.toDateString();
    if (!list.includes(today)) localStorage.setItem(MORNINGS, JSON.stringify([...list, today].slice(-14)));
  } catch { /* ignore */ }
}

/** How many different mornings this week the app was opened. */
export function morningsThisWeek(now = new Date()): number {
  try {
    const list: string[] = JSON.parse(localStorage.getItem(MORNINGS) ?? "[]");
    const weekAgo = now.getTime() - 7 * 86_400_000;
    return list.filter((d) => new Date(d).getTime() > weekAgo).length;
  } catch { return 0; }
}

/** Why we asked for an email: each reason is asked once, ever ("Not now" still waits two weeks before any other). */
export type EmailReason = "circle" | "bible" | "stars";
const REASONS = "astarinus:email-reasons";
export function emailReasonAsked(r: EmailReason): boolean {
  try { return (JSON.parse(localStorage.getItem(REASONS) ?? "[]") as string[]).includes(r); } catch { return false; }
}
export function markEmailReason(r: EmailReason) {
  try { const a = JSON.parse(localStorage.getItem(REASONS) ?? "[]") as string[]; if (!a.includes(r)) localStorage.setItem(REASONS, JSON.stringify([...a, r])); } catch { /* private mode */ }
}
