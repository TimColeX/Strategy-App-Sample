import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The church site (astarinus.com/church): church leaders sign in with an email
 * code and post announcements to the people who follow their church. Its own
 * Supabase client and saved sign-in, separate from the app and the admin.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const churchDb: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { auth: { storageKey: "astarinus-church", persistSession: true, detectSessionInUrl: true } }) : null;

const db = () => {
  if (!churchDb) throw new Error("The church site needs the aSTARinUS cloud (Supabase) to be connected.");
  return churchDb;
};

export interface Church { id: string; slug: string; name: string; city: string; sign_as: string; word: string; word_updated_at: string | null; status: "active" | "paused"; address: string; website: string; service_times: string }
export interface ChurchPost { id: string; church_id: string; title: string; body: string; ref: string | null; refs: string[]; starts_on: string; ends_on: string; status: "live" | "ended" | "taken_down"; author_email: string; taken_down_at: string | null; created_at: string; updated_at: string }
export interface Leader { church_id: string; email: string; name: string; added_at: string; last_seen_at: string | null }

/** The address people will use to follow a church (works once following opens in the app). */
export const followLink = (slug: string) => `${location.origin}/c/${slug}`;

export async function sendChurchCode(email: string) {
  const { error } = await db().auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { emailRedirectTo: `${location.origin}/church/`, shouldCreateUser: true } });
  if (error) throw error;
}
export async function verifyChurchCode(email: string, code: string) {
  const { error } = await db().auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
  if (error) throw error;
}
export async function churchEmail() {
  const { data } = await db().auth.getSession();
  return data.session?.user.email?.toLowerCase() ?? null;
}
export const churchSignOut = () => db().auth.signOut();

/** Records this visit (the admin sees "Active"); true the very first time this email signs in as a leader. */
export async function touchChurch(): Promise<boolean> {
  try { const { data } = await db().rpc("church_touch"); return !!(data as { first?: boolean } | null)?.first; } catch { return false; }
}

/** The churches this signed-in email leads. */
export async function myChurches(): Promise<Church[]> {
  const { data, error } = await db().from("churches").select("id,slug,name,city,sign_as,word,word_updated_at,status,address,website,service_times").order("name");
  if (error) throw error;
  return data as Church[];
}

export async function updateChurch(id: string, patch: Partial<Pick<Church, "name" | "city" | "sign_as" | "word" | "address" | "website" | "service_times">>) {
  const { error } = await db().from("churches").update(patch).eq("id", id);
  if (error) throw error;
}

export async function churchStats(id: string): Promise<{ followers: number; new_7: number }> {
  const { data, error } = await db().rpc("church_stats", { p_church: id });
  if (error) throw error;
  const d = (data ?? {}) as Record<string, unknown>;
  return { followers: Number(d.followers ?? 0), new_7: Number(d.new_7 ?? 0) };
}

export async function listPosts(churchId: string): Promise<ChurchPost[]> {
  const { data, error } = await db().from("church_posts").select("*").eq("church_id", churchId).order("starts_on", { ascending: false }).order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return data as ChurchPost[];
}

export async function savePost(p: Partial<ChurchPost> & { church_id: string }) {
  const row = { title: p.title?.trim(), body: (p.body ?? "").trim(), refs: (p.refs ?? []).map((x) => x.trim()).filter(Boolean).slice(0, MAX_REFS), ref: null, starts_on: p.starts_on, ends_on: p.ends_on, ...(p.status ? { status: p.status } : {}) };
  const q = p.id ? db().from("church_posts").update(row).eq("id", p.id) : db().from("church_posts").insert({ ...row, church_id: p.church_id });
  const { error } = await q;
  if (error) throw error;
}

export async function listLeaders(churchId: string): Promise<Leader[]> {
  const { data, error } = await db().from("church_leaders").select("*").eq("church_id", churchId).order("added_at");
  if (error) throw error;
  return data as Leader[];
}
export async function addLeader(churchId: string, email: string, name: string) {
  const { error } = await db().from("church_leaders").insert({ church_id: churchId, email: email.trim().toLowerCase(), name: name.trim() });
  if (error) throw error;
}
export async function removeLeader(churchId: string, email: string) {
  const { error } = await db().from("church_leaders").delete().eq("church_id", churchId).eq("email", email);
  if (error) throw error;
}

export const MAX_REFS = 3;
/** A post's passages (older posts kept a single one in `ref`). */
export const postRefs = (p: { ref?: string | null; refs?: string[] | null }) => (p.refs?.length ? p.refs : p.ref ? [p.ref] : []);

/** Split typed or pasted text into references: "John 1:1, James 5:1-2; Ps 23". */
export function splitRefs(text: string) {
  return text.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
}

/** A website as typed ("grace.org") made into a link. */
export const siteUrl = (w: string) => (!w.trim() ? "" : /^https?:\/\//i.test(w.trim()) ? w.trim() : `https://${w.trim()}`);

/** Where a post is in its life, for its label. */
export function postState(p: Pick<ChurchPost, "status" | "starts_on" | "ends_on">, today: string): "taken_down" | "ended" | "scheduled" | "showing" {
  if (p.status === "taken_down") return "taken_down";
  if (p.status === "ended" || p.ends_on < today) return "ended";
  if (p.starts_on > today) return "scheduled";
  return "showing";
}

/** A ready-to-send message inviting someone to lead a church on the church site. */
export function inviteMessage(church: string, name: string, email: string) {
  const who = name.trim() ? `${name.trim()}, you` : "You";
  return `${who} can now post for ${church} on aSTARinUS. Open ${location.origin}/church and sign in with ${email.trim().toLowerCase()}: we'll email you a 6-digit code. You can add it to your Home Screen too.`;
}

/** "Sat 12 Dec" (with the year when it isn't this year). */
export function shortDay(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}
/** "Sat 12 – Fri 18 Dec" style range, or one day. */
export function dayRange(a: string, b: string) { return a === b ? shortDay(a) : `${shortDay(a)} – ${shortDay(b)}`; }

/** Email a leader their invite to the church site (the church-invite function). */
export async function emailChurchInvite(churchId: string, email: string): Promise<"sent" | "recent" | "failed"> {
  try {
    const { error } = await db().functions.invoke("church-invite", { body: { church_id: churchId, email: email.trim().toLowerCase() } });
    if (!error) return "sent";
    const status = (error as { context?: Response }).context?.status;
    return status === 429 ? "recent" : "failed";
  } catch { return "failed"; }
}
