import { ensureSession, supabase } from "./supabase";

/**
 * Circle invites: a one-use link (valid 30 days) where a friend adds their own
 * birth date. The full date stays on the server; this device only ever gets
 * month, day, and whether today is one of their milestone days.
 */
const need = () => {
  if (!supabase) throw new Error("Invites need the ASTARiNUS cloud to be connected.");
  return supabase;
};

export const invitesAvailable = () => !!supabase;

export function circleInviteLink(id: string) {
  return `${location.origin}${location.pathname}#/circle-invite/${id}`;
}

export async function createCircleInvite(inviterName: string, inviteeName: string) {
  const sb = need();
  await ensureSession();
  const { data, error } = await sb
    .from("circle_invites")
    .insert({ inviter_name: inviterName || "A friend", invitee_name: inviteeName })
    .select("id, expires_at")
    .single();
  if (error) throw error;
  return data as { id: string; expires_at: string };
}

export async function deleteCircleInvite(id: string) {
  const sb = need();
  await sb.from("circle_invites").delete().eq("id", id);
}

export interface SharedBirthday { invite_id: string; birth_month: number; birth_day: number; milestone_today: boolean }

/** Month/day and "milestone today" for every friend who accepted, computed for your local date. */
export async function fetchSharedBirthdays(todayISO: string): Promise<SharedBirthday[]> {
  const sb = need();
  await ensureSession();
  const { data, error } = await sb.rpc("circle_shared_for_me", { p_today: todayISO });
  if (error) throw error;
  return (data ?? []) as SharedBirthday[];
}

// --- Guest side (no sign-in) ----------------------------------------------------
export async function getCircleInvite(id: string) {
  const { data, error } = await need().rpc("circle_invite_info", { p_id: id });
  if (error) throw error;
  return ((data ?? []) as { inviter_name: string; invitee_name: string; status: "open" | "used" | "expired" }[])[0] ?? null;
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
export interface MyShare { inviter_name: string; shared_at: string; remove_token: string }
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

/** You corrected your birth date: the people you share with follow. */
export async function updateMySharedBirth(birthISO: string) {
  const sb = need();
  const { data: s } = await sb.auth.getSession();
  if (!s.session) return;
  await sb.rpc("circle_my_shares_set_birth", { p_birth: birthISO });
}

export const removalLink = (token: string) => `${location.origin}${location.pathname}#/circle-remove/${token}`;
