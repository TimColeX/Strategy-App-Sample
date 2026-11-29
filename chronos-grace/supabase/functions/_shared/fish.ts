// Shared Fish Audio call. Fish bills per UTF-8 byte of input text ($15 per
// million bytes for s2.1-pro / s2-pro / s1 at the time of writing; s1 retires
// 31 Dec 2026). The default is the free model, s2.1-pro-free ($0), whose terms
// limit it to non-commercial use: fine while DayStarius is being built and
// tested. Before charging or launching publicly, set the FISH_MODEL secret to
// a paid model (e.g. s2.1-pro) and re-record anything made with the free one.
export const FISH_MODEL = Deno.env.get("FISH_MODEL") ?? "s2.1-pro-free";

export function fishVoice(gender: string): string {
  return (gender === "male" ? Deno.env.get("FISH_VOICE_MALE") : Deno.env.get("FISH_VOICE_FEMALE")) ?? Deno.env.get("FISH_VOICE_ID") ?? "";
}

export async function fishSpeak(text: string, gender: string): Promise<Uint8Array> {
  const apiKey = Deno.env.get("FISH_API_KEY");
  if (!apiKey) throw new Error("tts_not_configured");
  const body: Record<string, unknown> = { text, format: "mp3", mp3_bitrate: 64, normalize: true, latency: "normal" };
  const voice = fishVoice(gender);
  if (voice) body.reference_id = voice;
  const res = await fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", model: FISH_MODEL },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error("fish_audio_error", res.status, (await res.text()).slice(0, 300));
    throw new Error(`upstream_${res.status}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
