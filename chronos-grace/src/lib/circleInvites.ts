import { ensureSession, supabase } from "./supabase";

/**
 * Circle invites: a one-use link (valid 30 days) where a friend adds their own
 * birth date. The full date stays on the server; this device only ever gets
 * month, day, and whether today is one of their milestone days.
 */
const need = () => {
  if (!supabase) throw new Error("Invites need the aSTARinUS cloud to be connected.");
  return supabase;
};

export const invitesAvailable = () => !!supabase;

export function circleInviteLink(id: string) {
  return `${location.origin}${location.pathname}#/circle-invite/${id}`;
}

/**
 * A one-use link. With `connect`, it's for someone you added yourself: `yearHint` is the
 * year you typed (never shown to them; the server only says whether it matches theirs).
 * `inviterBirth`, when given (any invite), lets them add you to their Circle in the same
 * step, so you're connected both ways (they only ever see its month and day).
 */
export async function createCircleInvite(inviterName: string, inviteeName: string, opts?: { connect?: boolean; yearHint?: number; inviterBirth?: string | null }) {
  const sb = need();
  await ensureSession();
  const { data, error } = await sb
    .from("circle_invites")
    .insert({ inviter_name: inviterName || "A friend", invitee_name: inviteeName,
      ...(opts?.connect ? { connect: true, year_hint: opts.yearHint ?? null } : {}),
      ...(opts?.inviterBirth ? { inviter_birth: opts.inviterBirth } : {}) })
    .select("id, expires_at")
    .single();
  if (error) throw error;
  return data as { id: string; expires_at: string };
}

/** Correct the name (and, for a connect link, the year to check) while the link is still waiting. */
export async function editPendingInvite(id: string, name: string, birthISO?: string) {
  const sb = need();
  await ensureSession();
  const { data, error } = await sb.rpc("circle_invite_edit", { p_id: id, p_name: name, p_year: birthISO ? Number(birthISO.slice(0, 4)) : null });
  if (error) throw error;
  return data === true;
}

export async function deleteCircleInvite(id: string) {
  const sb = need();
  await sb.from("circle_invites").delete().eq("id", id);
}

export interface SharedBirthday {
  invite_id: string; birth_month: number; birth_day: number; milestone_today: boolean;
  /** Connect links only: whether the year you typed matches theirs (null for ordinary invites). */
  year_ok?: boolean | null;
  /** A connect link (yours, or one made when you accepted someone's). */
  connect?: boolean;
  /** The name on your own invite. */
  name?: string;
}

/**
 * Someone you added yourself confirmed their birthday through a connect link. The server
 * says only whether the year you typed is right: if so, keep it with their day and month
 * (your day count stays, now exact); if not, drop it (no wrong numbers). Ordinary invites
 * (year_ok null) leave your entry as it is.
 */
export function confirmedBirthDate(typed: string | undefined, r: Pick<SharedBirthday, "birth_month" | "birth_day" | "year_ok">): string | undefined {
  if (!typed || r.year_ok == null) return typed;
  if (!r.year_ok) return undefined;
  return `${typed.slice(0, 4)}-${String(r.birth_month).padStart(2, "0")}-${String(r.birth_day).padStart(2, "0")}`;
}

/** Month/day and "milestone today" for every friend who accepted, computed for your local date. */
export async function fetchSharedBirthdays(todayISO: string, onlyIfSignedIn = false): Promise<SharedBirthday[]> {
  const sb = need();
  if (onlyIfSignedIn) { const { data: s } = await sb.auth.getSession(); if (!s.session) return []; }
  else await ensureSession();
  const { data, error } = await sb.rpc("circle_shared_for_me", { p_today: todayISO });
  if (error) throw error;
  return (data ?? []) as SharedBirthday[];
}

// --- Guest side (no sign-in) ----------------------------------------------------
export async function getCircleInvite(id: string) {
  const { data, error } = await need().rpc("circle_invite_info", { p_id: id });
  if (error) throw error;
  return ((data ?? []) as { inviter_name: string; invitee_name: string; status: "open" | "used" | "expired"; connect?: boolean; can_add_back?: boolean }[])[0] ?? null;
}

/**
 * Share your birthday. With `asMe`, the share is linked to this phone's account
 * (signed in first if needed), so your own app lists it and keeps it in step.
 */
export async function acceptCircleInvite(id: string, birthISO: string, asMe = false): Promise<string> {
  if (asMe) await ensureSession();
  const { data, error } = await need().rpc("circle_invite_accept", { p_id: id, p_birth: birthISO });
  if (error) throw error;
  return data as string;
}

/**
 * Accept a connect link: share your birthday (linked to this phone's account) and, with
 * `back`, add the sender to your Circle too. Returns your removal token and, if added
 * back, the sender's entry (their month and day only).
 */
export async function acceptConnect(id: string, birthISO: string, back: boolean, myName: string) {
  await ensureSession();
  const { data, error } = await need().rpc("circle_connect_accept", { p_id: id, p_birth: birthISO, p_back: back, p_name: myName });
  if (error) throw error;
  return data as { token: string; back_invite: string | null; back_month: number | null; back_day: number | null; already?: boolean };
}

/** "X can see my birthday" off (paused) or back on. */
export async function pauseSharedBirthday(token: string, pause: boolean): Promise<boolean> {
  const { data, error } = await need().rpc("circle_share_pause", { p_token: token, p_pause: pause });
  if (error) throw error;
  return data === true;
}

export async function removeSharedBirthday(token: string): Promise<boolean> {
  const { data, error } = await need().rpc("circle_share_remove", { p_token: token });
  if (error) throw error;
  return !!data;
}

export interface ShareInfo { inviter_name: string; invitee_name: string; birth_date: string; shared_at: string }
/** For the removal page: who it was shared with, when, and the friend's own birth date. Null once removed. */
export async function getShareInfo(token: string): Promise<ShareInfo | null> {
  const { data, error } = await need().rpc("circle_share_info", { p_token: token });
  if (error) throw error;
  return ((data ?? []) as ShareInfo[])[0] ?? null;
}

/** Who can see your birthday (shares linked to your account). */
export interface MyShare { inviter_name: string; shared_at: string; remove_token: string; paused?: boolean }
export async function myShares(): Promise<MyShare[]> {
  const sb = need();
  const { data: s } = await sb.auth.getSession();
  if (!s.session) return []; // never shared from this phone's account
  const { data, error } = await sb.rpc("circle_my_shares");
  if (error) throw error;
  return (data ?? []) as MyShare[];
}

/**
 * For your invites that someone accepted while signed in: your own share with that same
 * person, if any (matched by account on the server, so different spellings of a name still match).
 */
export interface Mutual { invite_id: string; remove_token: string; shared_at: string }
export async function circleMutual(): Promise<Mutual[]> {
  const sb = need();
  const { data: s } = await sb.auth.getSession();
  if (!s.session) return [];
  const { data, error } = await sb.rpc("circle_mutual");
  if (error) throw error;
  return (data ?? []) as Mutual[];
}

/**
 * For people connected both ways (matched by account): the name they use for
 * themselves in their own app, keyed by your invite id. Only offered, never applied.
 */
export async function circleTheirNames(): Promise<Map<string, string>> {
  const sb = need();
  const { data: s } = await sb.auth.getSession();
  if (!s.session) return new Map();
  const { data, error } = await sb.rpc("circle_their_names");
  if (error) throw error;
  return new Map(((data ?? []) as { invite_id: string; their_name: string }[]).map((r) => [r.invite_id, r.their_name]));
}

/** You corrected your birth date: the people you share with follow. */
export async function updateMySharedBirth(birthISO: string) {
  const sb = need();
  const { data: s } = await sb.auth.getSession();
  if (!s.session) return;
  await sb.rpc("circle_my_shares_set_birth", { p_birth: birthISO });
}

export const removalLink = (token: string) => `${location.origin}${location.pathname}#/circle-remove/${token}`;
