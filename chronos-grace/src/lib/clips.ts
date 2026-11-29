/**
 * Recorded clips: shared by the app (player), the batch recorder
 * (scripts/record-clips.mjs) and the server (supabase/functions/_shared/clips.ts,
 * which mirrors this file and must stay identical in what it hashes).
 *
 * A clip's name is a fingerprint of exactly what produced it, so the same words
 * in the same voice are recorded once and shared by every user, and changing a
 * line (or the voice, model or settings) simply means a new recording.
 */

/** Fish Audio request settings that affect the sound. Part of the fingerprint. */
export const CLIP_SETTINGS = { format: "mp3", mp3_bitrate: 64, normalize: true, latency: "normal" } as const;

/** Published in R2 as voices.json: which model and voices the library is recorded with. */
export interface VoiceConfig { model: string; female: string; male: string }

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
/** Public address of the R2 bucket (no trailing slash). */
export const AUDIO_BASE = (env.VITE_AUDIO_BASE || "https://pub-40b9eff41d914c1d9469bf85148a4062.r2.dev").replace(/\/$/, "");

/** The words exactly as spoken: KJV italics / red-letter marks removed, spaces tidied. */
export const speechText = (t: string) => t.replace(/[⸢⸣⸤⸥]/g, "").replace(/\s+/g, " ").trim();

export async function clipFingerprint(text: string, model: string, voice: string): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify([speechText(text), model, voice, CLIP_SETTINGS]));
  const hash = await globalThis.crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const clipKey = (fingerprint: string) => `clips/${fingerprint}.mp3`;
export const clipUrl = (fingerprint: string) => `${AUDIO_BASE}/${clipKey(fingerprint)}`;
