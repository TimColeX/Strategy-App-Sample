// Records blessing clips with Fish Audio and stores them in Cloudflare R2,
// paying for each clip at most once. Mirrors src/lib/clips.ts: the fingerprint
// MUST hash exactly the same things, or phones won't find the recordings.
//
// Order for every clip: fingerprint → is it already in R2? (skip) → claim it
// in audio_clips (skip if recorded, being recorded, or today's cap is reached)
// → Fish → upload to R2 → mark ready and log. At most 4 Fish calls at a time.
//
// Secrets: FISH_API_KEY, CLOUDFLARE_API_TOKEN (R2 edit), CF_ACCOUNT_ID,
// R2_BUCKET, AUDIO_PUBLIC_BASE; optional AUDIO_DAILY_CAP_BYTES.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

export const CLIP_SETTINGS = { format: "mp3", mp3_bitrate: 64, normalize: true, latency: "normal" } as const;
export interface VoiceConfig { model: string; female: string; male: string }

export const AUDIO_BASE = (Deno.env.get("AUDIO_PUBLIC_BASE") ?? "").replace(/\/$/, "");
export const speechText = (t: string) => t.replace(/[⸢⸣⸤⸥]/g, "").replace(/\s+/g, " ").trim();

export async function clipFingerprint(text: string, model: string, voice: string): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify([speechText(text), model, voice, CLIP_SETTINGS]));
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const clipKey = (fp: string) => `clips/${fp}.mp3`;

export async function loadVoices(): Promise<VoiceConfig> {
  const r = await fetch(`${AUDIO_BASE}/voices.json`, { cache: "no-store" });
  if (!r.ok) throw new Error("voices_not_published");
  return await r.json();
}

async function fish(text: string, model: string, voice: string): Promise<Uint8Array> {
  const key = Deno.env.get("FISH_API_KEY");
  if (!key) throw new Error("fish_not_configured");
  const res = await fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", model },
    body: JSON.stringify({ text: speechText(text), reference_id: voice, ...CLIP_SETTINGS }),
  });
  if (!res.ok) throw new Error(`fish_${res.status}: ${(await res.text()).slice(0, 200)}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function putR2(key: string, body: Uint8Array) {
  const acct = Deno.env.get("CF_ACCOUNT_ID"), bucket = Deno.env.get("R2_BUCKET"), token = Deno.env.get("CLOUDFLARE_API_TOKEN");
  if (!acct || !bucket || !token) throw new Error("r2_not_configured");
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/r2/buckets/${bucket}/objects/${key}`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=31536000, immutable" },
    body,
  });
  if (!res.ok) throw new Error(`r2_${res.status}: ${(await res.text()).slice(0, 200)}`);
}

export type ClipResult = "recorded" | "ready" | "busy" | "capped" | "failed";

/** Records one clip if it isn't recorded yet. Never records the same clip twice. */
export async function ensureClip(db: SupabaseClient, text: string, gender: "female" | "male", voices: VoiceConfig, source: string): Promise<ClipResult> {
  const voice = gender === "male" ? voices.male : voices.female;
  const fp = await clipFingerprint(text, voices.model, voice);
  const key = clipKey(fp);
  const spoken = speechText(text);
  const head = await fetch(`${AUDIO_BASE}/${key}`, { method: "HEAD" }).catch(() => null);
  if (head?.ok) {
    await db.rpc("audio_mark_ready", { p_fingerprint: fp, p_text: spoken, p_model: voices.model, p_voice: voice, p_gender: gender, p_r2_key: key });
    return "ready";
  }
  const cap = Number(Deno.env.get("AUDIO_DAILY_CAP_BYTES") ?? 200000);
  const { data: claim, error } = await db.rpc("audio_claim", {
    p_fingerprint: fp, p_text: spoken, p_model: voices.model, p_voice: voice, p_gender: gender, p_source: source, p_daily_cap_bytes: cap,
  });
  if (error) throw error;
  if (claim !== "claimed") return claim as ClipResult;
  try {
    const audio = await fish(spoken, voices.model, voice);
    await putR2(key, audio);
    await db.rpc("audio_finish", { p_fingerprint: fp, p_ok: true, p_r2_key: key, p_audio_bytes: audio.byteLength, p_error: null });
    return "recorded";
  } catch (e) {
    await db.rpc("audio_finish", { p_fingerprint: fp, p_ok: false, p_r2_key: null, p_audio_bytes: null, p_error: (e as Error).message });
    return "failed";
  }
}

/** Runs tasks with at most `limit` in flight (Fish allows 5 concurrent requests; we use 4). */
export async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}
