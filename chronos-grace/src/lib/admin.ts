import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadVerseText } from "./verseText";
import { versePiece } from "./blessing";

/**
 * Admin data access. A separate Supabase client with its own saved session, so
 * signing in to the admin never touches the anonymous session the app uses on
 * the same phone.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const adminDb: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { auth: { storageKey: "daystarius-admin", persistSession: true, detectSessionInUrl: true } }) : null;

export type Role = "admin" | "pastor";
export type Kind = "verse_pick" | "announcement" | "blessing_line";
export type Status = "draft" | "submitted" | "approved" | "rejected" | "retired";
export type BlessingSlot = "greeting" | "day" | "prayer" | "milestone_prayer" | "closing";

export interface Staff { email: string; role: Role; display_name: string; credit_name: string | null; active: boolean }
export interface ContentItem {
  id: string;
  kind: Kind;
  status: Status;
  author_email: string;
  payload: { ref?: string; translation?: "kjv" | "web" | "bsb"; title?: string; body?: string; slot?: BlessingSlot; text?: string };
  starts_on: string | null;
  ends_on: string | null;
  show_credit: boolean;
  review_note: string | null;
  approved_by: string | null;
  approved_at: string | null;
  recorded_at: string | null;
  updated_at: string;
}
export interface LogEntry { id: number; content_id: string | null; actor: string; action: string; detail: { kind?: string; payload?: ContentItem["payload"] }; at: string }

const db = () => {
  if (!adminDb) throw new Error("The admin needs the aSTARinUS cloud (Supabase) to be connected.");
  return adminDb;
};

export async function sendSignInLink(email: string) {
  const redirect = `${location.origin}/admin/`;
  const { error } = await db().auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { emailRedirectTo: redirect, shouldCreateUser: true } });
  if (error) throw error;
}

/** Sign in with the 6-digit code from the same email. A Home Screen app needs this: on iPhone the email's link opens the browser, which keeps a separate sign-in. */
export async function verifySignInCode(email: string, code: string) {
  const { error } = await db().auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
  if (error) throw error;
}

export async function currentStaff(): Promise<Staff | null> {
  const { data: s } = await db().auth.getSession();
  const email = s.session?.user.email?.toLowerCase();
  if (!email) return null;
  const { data } = await db().from("staff").select("*").eq("email", email).maybeSingle();
  return (data as Staff | null) && (data as Staff).active ? (data as Staff) : null;
}

export async function signedInEmail() {
  const { data } = await db().auth.getSession();
  return data.session?.user.email?.toLowerCase() ?? null;
}

export const signOut = () => db().auth.signOut();

export async function listContent(): Promise<ContentItem[]> {
  const { data, error } = await db().from("content").select("*").neq("status", "retired").order("updated_at", { ascending: false }).limit(400);
  if (error) throw error;
  return data as ContentItem[];
}

export async function saveContent(item: Partial<ContentItem> & { kind: Kind }): Promise<ContentItem> {
  const { id, kind, status, payload, starts_on, ends_on, show_credit, review_note } = item;
  const row = { kind, status, payload, starts_on: starts_on ?? null, ends_on: ends_on ?? null, show_credit: !!show_credit, ...(review_note !== undefined ? { review_note } : {}) };
  const q = id ? db().from("content").update(row).eq("id", id) : db().from("content").insert(row);
  const { data, error } = await q.select().single();
  if (error) throw error;
  return data as ContentItem;
}

export async function deleteContent(id: string) {
  const { error } = await db().from("content").delete().eq("id", id);
  if (error) throw error;
}

export async function listStaff(): Promise<Staff[]> {
  const { data, error } = await db().from("staff").select("*").order("role").order("display_name");
  if (error) throw error;
  return data as Staff[];
}

export async function upsertStaff(s: Partial<Staff> & { email: string }) {
  const { error } = await db().from("staff").upsert({ ...s, email: s.email.trim().toLowerCase() });
  if (error) throw error;
}

export async function listLog(): Promise<LogEntry[]> {
  const { data, error } = await db().from("content_log").select("*").order("at", { ascending: false }).limit(80);
  if (error) throw error;
  return data as LogEntry[];
}

/**
 * Record an approved blessing line or verse pick in both voices (once, ever).
 * The spoken words are built here with the same code the app uses, so the
 * recordings match what phones look for.
 */
export async function requestRecording(item: ContentItem) {
  let text: string | null = null;
  if (item.kind === "blessing_line") text = item.payload.text?.trim() || null;
  else if (item.kind === "verse_pick" && item.payload.ref) {
    const verse = await loadVerseText(item.payload.ref, item.payload.translation ?? "kjv");
    if (verse) text = versePiece(item.payload.ref, verse).text;
  }
  if (!text) return;
  const { error } = await db().functions.invoke("record-content", { body: { id: item.id, texts: [text] } });
  if (error) throw error;
}

/** Everything the admin dashboard shows (admin only; refused for anyone else). */
export interface Dashboard {
  today: string;
  counting_since: string | null;
  total_people: number;
  new_this_week: number; new_prev_week: number; new_30: number; new_prev_30: number;
  active_today: number; active_week_ago: number; active_7: number; active_30: number;
  active_by_day: [string, number][];
  new_by_week: [string, number][];
  back_by_week: [string, number, number][]; // week, new, came back within 7 days
  blessings_by_day: [string, number][];
  blessings_7: number; blessings_prev_7: number; blessings_30: number; blessings_prev_30: number;
  shares_7: Record<string, number>; shares_30: Record<string, number>; shares_prev_7: number; shares_prev_30: number;
  invites_by_week: [string, number, number][]; // week, sent, accepted
  health: { clips_ready: number; clips_failed_7: number; voice_model: string | null; emails_24h: number; db_bytes: number };
}

/** People per country (two-letter code; null = not known yet), most first. */
export async function loadCountries(days: number): Promise<{ country: string | null; people: number }[]> {
  const { data, error } = await db().rpc("admin_countries", { p_days: days });
  if (error) throw error;
  return ((data ?? []) as { country: string | null; people: number }[]).map((r) => ({ country: r.country, people: Number(r.people) }));
}

export type InstallStats = { invited: number; tapped: number; accepted: number; dismissed: number; installed: number; first_open: number; active: number; active_home: number };
/** Add to Home Screen: devices at each step, and how many active devices opened from the icon. */
export async function loadInstall(days: number): Promise<InstallStats> {
  const { data, error } = await db().rpc("admin_install", { p_days: days });
  if (error) throw error;
  const d = (data ?? {}) as Record<string, unknown>;
  const n = (k: string) => Number(d[k] ?? 0);
  return { invited: n("invited"), tapped: n("tapped"), accepted: n("accepted"), dismissed: n("dismissed"), installed: n("installed"), first_open: n("first_open"), active: n("active"), active_home: n("active_home") };
}

export type SongStats = { by_day: [string, number, number][]; people: number; plays: number; songs: { song: string; title: string; plays: number; people: number }[] };
/** Songs played for 30 seconds or more (Songs tab and the Songs page): people per day for 14 days, and totals by song for the period. */
export async function loadSongStats(days: number): Promise<SongStats> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const { data, error } = await db().rpc("admin_songs", { p_days: days, p_tz: tz });
  if (error) throw error;
  const d = (data ?? {}) as Partial<SongStats>;
  return {
    by_day: (d.by_day ?? []).map(([x, p, n]) => [String(x), Number(p), Number(n)] as [string, number, number]),
    people: Number(d.people ?? 0), plays: Number(d.plays ?? 0),
    songs: (d.songs ?? []).map((r) => ({ song: String(r.song), title: String(r.title || r.song), plays: Number(r.plays), people: Number(r.people) })),
  };
}

export async function loadDashboard(): Promise<Dashboard> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const { data, error } = await db().rpc("admin_dashboard", { p_tz: tz });
  if (error) throw error;
  return data as Dashboard;
}

/** Admin only: mark the account with this email as a Blessed Giver (a gift made outside Stripe). */
export async function recordGift(email: string, note: string): Promise<"ok" | "not_found"> {
  const { data, error } = await db().rpc("gift_record", { p_email: email.trim(), p_note: note.trim() || null });
  if (error) throw error;
  return data === "ok" ? "ok" : "not_found";
}

// --- Churches (admin side of the church site) ------------------------------------
export interface AdminChurch {
  id: string; slug: string; name: string; city: string; status: "active" | "paused"; created_at: string; sign_as: string;
  address?: string; website?: string; service_times?: string;
  followers: number; posts_7: number; leaders: { email: string; name: string; last_seen_at: string | null }[];
}
export async function loadChurches(): Promise<AdminChurch[]> {
  const { data, error } = await db().rpc("admin_churches");
  if (error) throw error;
  return ((data ?? []) as AdminChurch[]).map((c) => ({ ...c, followers: Number(c.followers), posts_7: Number(c.posts_7), leaders: c.leaders ?? [] }));
}
/** Add a church and its first leader; returns the church's address name. */
export async function addChurch(name: string, city: string, leaderName: string, leaderEmail: string): Promise<{ id: string; slug: string }> {
  const { data, error } = await db().rpc("admin_add_church", { p_name: name.trim(), p_city: city.trim(), p_leader_name: leaderName.trim(), p_leader_email: leaderEmail.trim() });
  if (error) throw error;
  return data as { id: string; slug: string };
}
export async function setChurchStatus(id: string, status: "active" | "paused") {
  const { error } = await db().from("churches").update({ status }).eq("id", id);
  if (error) throw error;
}
export async function addChurchLeader(churchId: string, email: string, name: string) {
  const { error } = await db().from("church_leaders").insert({ church_id: churchId, email: email.trim().toLowerCase(), name: name.trim() });
  if (error) throw error;
}
export async function removeChurchLeader(churchId: string, email: string) {
  const { error } = await db().from("church_leaders").delete().eq("church_id", churchId).eq("email", email);
  if (error) throw error;
}
export interface AdminChurchPost {
  id: string; church_id: string; title: string; body: string; ref: string | null; refs?: string[]; starts_on: string; ends_on: string;
  status: "live" | "ended" | "taken_down"; author_email: string; taken_down_at: string | null; created_at: string;
  churches: { name: string; city: string } | null;
}
export async function listChurchPosts(): Promise<AdminChurchPost[]> {
  const { data, error } = await db().from("church_posts").select("*, churches(name, city)").order("created_at", { ascending: false }).limit(150);
  if (error) throw error;
  return data as unknown as AdminChurchPost[];
}
/** Take a church post down (or put it back). */
export async function setPostTakenDown(id: string, down: boolean) {
  const { error } = await db().from("church_posts").update({ status: down ? "taken_down" : "live" }).eq("id", id);
  if (error) throw error;
}

/** Email a leader their invite to the church site (the church-invite function). */
export async function emailChurchInvite(churchId: string, email: string): Promise<"sent" | "recent" | "failed"> {
  try {
    const { error } = await db().functions.invoke("church-invite", { body: { church_id: churchId, email: email.trim().toLowerCase() } });
    if (!error) return "sent";
    const status = (error as { context?: Response }).context?.status;
    return status === 429 ? "recent" : "failed";
  } catch { return "failed"; }
}
