// Supabase Edge Function: Bible narration, one verse at a time, generated once.
//
// POST { t: "kjv"|"web", b, c, v, voice: "female"|"male" }  →  { url }
// The audio lives in the public `bible-audio` bucket at t/voice/b/c/v.mp3, so
// after the first listen every user streams it straight from storage, free.
// The verse text is read from the app's own Bible files (never from the
// request), so the function can't be used to narrate arbitrary text.
//
// Secrets: FISH_API_KEY, FISH_VOICE_FEMALE, FISH_VOICE_MALE (or FISH_VOICE_ID), FISH_MODEL (optional)
//          BIBLE_DATA_URL   e.g. https://daystarius.app/bible  (the deployed app's /bible folder)
//          BIBLE_BUDGET_BYTES  total text bytes ever sent to Fish for the Bible (default 17,000,000 ≈ $255)
//          BIBLE_DAILY_VERSES  new verses one user may generate per day (default 600)
import { createClient } from "jsr:@supabase/supabase-js@2";
import { CORS, fishSpeak, json } from "../_shared/fish.ts";

const BUCKET = "bible-audio";
const books = new Map<string, Promise<{ c: (string | [string, number])[][] }>>();

async function verseText(t: string, b: number, c: number, v: number): Promise<string | null> {
  const base = Deno.env.get("BIBLE_DATA_URL");
  if (!base) throw new Error("bible_data_not_configured");
  const key = `${t}/${b}`;
  let p = books.get(key);
  if (!p) {
    p = fetch(`${base.replace(/\/$/, "")}/${t}/${b}.json`).then((r) => { if (!r.ok) throw new Error("bible_data_fetch"); return r.json(); });
    p.catch(() => books.delete(key));
    books.set(key, p);
  }
  const raw = (await p).c[c - 1]?.[v - 1];
  if (raw == null) return null;
  const text = typeof raw === "string" ? raw : raw[0];
  return text.replace(/[⸢-⸥]/g, "").replace(/\s+/g, " ").trim() || null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  let input: { t?: string; b?: number; c?: number; v?: number; voice?: string };
  try { input = await req.json(); } catch { return json(400, { error: "bad_json" }); }
  const { t, b, c, v } = input;
  const voice = input.voice === "male" ? "male" : "female";
  const int = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= max;
  if ((t !== "kjv" && t !== "web") || !int(b, 66) || !int(c, 150) || !int(v, 176)) return json(400, { error: "bad_reference" });

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const path = `${t}/${voice}/${b}/${c}/${v}.mp3`;
  const publicUrl = admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

  // Already generated? Free for everyone from now on.
  const { data: existing } = await admin.storage.from(BUCKET).list(`${t}/${voice}/${b}/${c}`, { search: `${v}.mp3` });
  if (existing?.some((f) => f.name === `${v}.mp3`)) return json(200, { url: publicUrl, cached: true });

  // New verse: a signed-in user, within their daily allowance and the overall budget.
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await admin.auth.getUser(token);
  if (!who?.user) return json(401, { error: "unauthorized" });
  const daily = Number(Deno.env.get("BIBLE_DAILY_VERSES") ?? 600);
  const { data: allowed } = await admin.rpc("bible_audio_take_quota", { p_user: who.user.id, p_limit: daily });
  if (!allowed) return json(429, { error: "daily_limit" });

  let text: string | null;
  try { text = await verseText(t, b as number, c as number, v as number); } catch (e) { return json(503, { error: (e as Error).message }); }
  if (!text) return json(404, { error: "no_such_verse" });

  const bytes = new TextEncoder().encode(text).length;
  const cap = Number(Deno.env.get("BIBLE_BUDGET_BYTES") ?? 17_000_000);
  const { data: inBudget } = await admin.rpc("tts_take_budget", { p_key: "bible", p_bytes: bytes, p_cap: cap });
  if (!inBudget) return json(402, { error: "budget_reached" });

  let audio: Uint8Array;
  try { audio = await fishSpeak(text, voice); } catch (e) { return json(502, { error: (e as Error).message }); }
  const { error } = await admin.storage.from(BUCKET).upload(path, audio, { contentType: "audio/mpeg", cacheControl: "31536000", upsert: false });
  if (error && !/exists|duplicate/i.test(error.message)) return json(500, { error: "store_failed" });
  return json(200, { url: publicUrl, cached: false });
});
