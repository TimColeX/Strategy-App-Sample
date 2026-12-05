import { ensureSession, supabase } from "./supabase";
import type { UserProfile } from "./storage";

/**
 * Accounts by email, confirmed with a 6-digit code.
 *
 * Every phone starts with an anonymous account. Adding an email (and typing
 * the code we send) turns that same account into a real one, so nothing is
 * lost. If the email already has an account (a new phone, a reinstall), the
 * code signs in to that account instead and the profile comes back from the cloud.
 */
/**
 * Email sign-up switches on once the code emails can be sent (Resend connected
 * to Supabase). Until then the app works as before, with no email step.
 * Turn on here, or with VITE_EMAIL_ACCOUNTS=on for a test build.
 */
export const EMAIL_ACCOUNTS_LIVE = true;
export const accountsAvailable = () =>
  !!supabase && (EMAIL_ACCOUNTS_LIVE || (import.meta.env.VITE_EMAIL_ACCOUNTS as string | undefined) === "on");

const need = () => {
  if (!supabase) throw new Error("Accounts need the aSTARinUS cloud.");
  return supabase;
};

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type CodeMode = "link" | "signin";

/** Sends a 6-digit code. Returns how it must be confirmed. */
export async function sendEmailCode(email: string, prefer: CodeMode = "link"): Promise<CodeMode> {
  const sb = need();
  const address = email.trim().toLowerCase();
  if (prefer === "signin") {
    await startMove();
    const { error } = await sb.auth.signInWithOtp({ email: address, options: { shouldCreateUser: false } });
    if (error) throw friendly(error);
    return "signin";
  }
  await ensureSession();
  const { data } = await sb.auth.getUser();
  if (data.user?.email?.toLowerCase() === address && data.user.email_confirmed_at) return "link"; // already theirs
  const { error } = await sb.auth.updateUser({ email: address });
  if (!error) return "link";
  // The email already belongs to an account: sign in to it instead.
  if (/already|exists|registered/i.test(error.message) || (error as { code?: string }).code === "email_exists") {
    return sendEmailCode(address, "signin");
  }
  throw friendly(error);
}

export async function verifyEmailCode(email: string, code: string, mode: CodeMode) {
  const sb = need();
  const { error } = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: mode === "link" ? "email_change" : "email" });
  if (error) throw friendly(error);
  if (mode === "signin") await finishMove();
}

// --- From a guest account to the email account ---------------------------------
// If this phone was quietly using a guest account (it lost its sign-in), the invites
// and shares it made belong to that guest. Before signing in, the guest asks for a
// one-time code; once signed in, the code moves them to the email account.
const MOVE_KEY = "astarinus:move-code";

async function startMove() {
  const sb = need();
  const { data } = await sb.auth.getSession();
  if (!data.session?.user.is_anonymous) return;
  const { data: code } = await sb.rpc("account_move_start");
  if (code) try { localStorage.setItem(MOVE_KEY, String(code)); } catch { /* ignore */ }
}

/** After signing in: bring across what the guest account had. Returns how many links moved. */
export async function finishMove(): Promise<number> {
  let code: string | null = null;
  try { code = localStorage.getItem(MOVE_KEY); } catch { /* ignore */ }
  if (!code || !supabase) return 0;
  // Only once signed in with the email: a guest asking now would lose the code.
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session || auth.session.user.is_anonymous) return 0;
  const { data, error } = await supabase.rpc("account_move_finish", { p_code: code });
  if (error) return 0; // offline: keep the code and try again next time
  try { localStorage.removeItem(MOVE_KEY); } catch { /* ignore */ }
  return Number(data) || 0;
}

/**
 * The app shows an email, but isn't signed in to that account (signed out, or on a
 * guest account). null = can't tell (no cloud).
 */
export async function signedOutOfEmail(email: string | undefined): Promise<boolean | null> {
  if (!supabase || !email) return null;
  const { data } = await supabase.auth.getSession();
  const u = data.session?.user;
  return !u || !!u.is_anonymous || (u.email ?? "").toLowerCase() !== email.trim().toLowerCase();
}

function friendly(e: { message: string; status?: number }) {
  const m = e.message || "";
  if (/expired|invalid/i.test(m)) return new Error("That code didn't work. Check it, or send a new one.");
  if (/rate|too many|seconds/i.test(m)) return new Error("Too many emails just now. Please wait a minute and try again.");
  if (/signups not allowed|not found|user not found/i.test(m)) return new Error("No aSTARinUS account uses that email yet.");
  if (/invalid.*email|email.*invalid/i.test(m)) return new Error("Please check the email address.");
  return new Error(m || "Something went wrong. Please try again.");
}

/** The confirmed email of the signed-in account, if any. */
export async function confirmedEmail(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.email && data.user.email_confirmed_at ? data.user.email.toLowerCase() : null;
}

export interface CloudProfile {
  name: string; birth_date: string; inclusive: boolean;
  email_milestones: boolean; email_circle: boolean; email_weekly: boolean; email_missyou: boolean;
}
export type EmailPrefs = Pick<CloudProfile, "email_milestones" | "email_circle" | "email_weekly" | "email_missyou">;

export async function loadCloudProfile(): Promise<CloudProfile | null> {
  if (!supabase) return null;
  const { data } = await supabase.from("profiles").select("name, birth_date, inclusive, email_milestones, email_circle, email_weekly, email_missyou").maybeSingle();
  return (data as CloudProfile | null) ?? null;
}

/** Keeps the cloud copy of the profile (what emails are based on) in step with the phone. */
export async function saveCloudProfile(p: UserProfile) {
  if (!supabase || !p.email || !p.name) return;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  await ensureSession();
  const { error } = await supabase.from("profiles").upsert({ name: p.name, birth_date: p.birthDate, inclusive: p.inclusiveCount, tz }, { onConflict: "user_id" });
  if (error) throw error;
}

export async function saveEmailPrefs(prefs: Partial<EmailPrefs>) {
  const { error } = await need().from("profiles").update(prefs).not("user_id", "is", null);
  if (error) throw error;
}

/** Opening the app tells the server you're around (keeps the "we miss you" email away). */
export async function markSeen() {
  if (!supabase) return;
  await supabase.rpc("profile_seen");
}

export async function unsubscribe(token: string, kind: string) {
  const { data, error } = await need().rpc("email_unsubscribe", { p_token: token, p_kind: kind });
  if (error) throw error;
  return data as string | null;
}

/** Whether this account is an active admin (staff can read the staff list; everyone else sees nothing). */
export async function isAdminAccount(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data: s } = await supabase.auth.getSession();
    const email = s.session?.user.email?.toLowerCase();
    if (!email) return false;
    const { data } = await supabase.from("staff").select("role, active").eq("email", email).maybeSingle();
    const row = data as { role?: string; active?: boolean } | null;
    return row?.role === "admin" && row.active === true;
  } catch { return false; }
}
