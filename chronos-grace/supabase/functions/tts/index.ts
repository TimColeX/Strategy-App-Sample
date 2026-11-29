// Supabase Edge Function: text → speech via Fish Audio.
//
// Keeps the Fish Audio API key server-side. Requires a signed-in user
// (the app uses anonymous sign-in), enforces a daily per-user quota, and
// caches audio in the private `tts-cache` bucket keyed by a hash of the text
// and voice, so replaying a blessing costs nothing.
//
// Secrets (supabase secrets set ...):
//   FISH_API_KEY      required — your Fish Audio API key
//   FISH_VOICE_FEMALE optional — Fish voice model id for the female narrator
//   FISH_VOICE_MALE   optional — Fish voice model id for the male narrator
//   FISH_VOICE_ID     optional — fallback voice when the above aren't set
//   FISH_MODEL        optional — Fish model header, default "s1"
//   TTS_DAILY_LIMIT   optional — calls per user per day, default 20
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const apiKey = Deno.env.get("FISH_API_KEY");
  if (!apiKey) return json(503, { error: "tts_not_configured" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Identify the caller from their JWT (anonymous users count).
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) return json(401, { error: "unauthorized" });

  let text = "", gender = "female";
  try {
    ({ text, voice: gender = "female" } = await req.json());
  } catch {
    return json(400, { error: "bad_json" });
  }
  text = String(text ?? "").trim();
  if (!text || text.length > 1500) return json(400, { error: "text_length" });

  const voice = (gender === "male" ? Deno.env.get("FISH_VOICE_MALE") : Deno.env.get("FISH_VOICE_FEMALE")) ?? Deno.env.get("FISH_VOICE_ID") ?? "";
  const model = Deno.env.get("FISH_MODEL") ?? "s1";
  const key = `${await sha256(`${model}|${voice}|${text}`)}.mp3`;

  // Cache hit: no quota spent.
  const cached = await admin.storage.from("tts-cache").download(key);
  if (cached.data) {
    return new Response(cached.data, { headers: { ...CORS, "Content-Type": "audio/mpeg", "X-Cache": "hit" } });
  }

  const limit = Number(Deno.env.get("TTS_DAILY_LIMIT") ?? 20);
  const { data: allowed, error: quotaErr } = await admin.rpc("tts_take_quota", { p_user: userData.user.id, p_limit: limit });
  if (quotaErr) return json(500, { error: "quota_check_failed" });
  if (!allowed) return json(429, { error: "daily_limit" });

  const body: Record<string, unknown> = { text, format: "mp3", mp3_bitrate: 128, normalize: true, latency: "normal" };
  if (voice) body.reference_id = voice;

  const fish = await fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", model },
    body: JSON.stringify(body),
  });
  if (!fish.ok) {
    const detail = (await fish.text()).slice(0, 300);
    console.error("fish_audio_error", fish.status, detail);
    return json(502, { error: "upstream", status: fish.status });
  }
  const audio = new Uint8Array(await fish.arrayBuffer());
  await admin.storage.from("tts-cache").upload(key, audio, { contentType: "audio/mpeg", upsert: true });
  return new Response(audio, { headers: { ...CORS, "Content-Type": "audio/mpeg", "X-Cache": "miss" } });
});
