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

export async function acceptCircleInvite(id: string, birthISO: string): Promise<string> {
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

export const removalLink = (token: string) => `${location.origin}${location.pathname}#/circle-remove/${token}`;
