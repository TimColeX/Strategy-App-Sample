import { createClient, SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Null when the app is built without Supabase settings; everything then runs on-device only. */
export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;
export const cloudEnabled = !!supabase;

/**
 * Owner identity: a Supabase anonymous user tied to this device. No login
 * screen. (Can later be upgraded to email/phone with linkIdentity.)
 */
export async function ensureSession(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.access_token;
  const { data: signed, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return signed.session?.access_token ?? null;
}

export const functionsUrl = url ? `${url}/functions/v1` : "";
export const restUrl = url ? `${url}/rest/v1` : "";
export const supabaseAnonKey = anonKey ?? "";
