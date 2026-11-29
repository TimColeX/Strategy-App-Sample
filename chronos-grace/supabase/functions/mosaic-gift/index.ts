// Gift link for a group blessing: the person being celebrated opens
// #/gift/<token>. Before the unlock moment it says when it opens; afterwards it
// returns the entries with short-lived links to the voice notes.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const { token } = await req.json().catch(() => ({}));
  if (typeof token !== "string" || !UUID.test(token)) return Response.json({ error: "not_found" }, { status: 404, headers: cors });

  const { data: m } = await db.from("mosaics").select("id, honoree_name, day_number, milestone_title, unlock_at, organizer_name").eq("gift_token", token).maybeSingle();
  if (!m) return Response.json({ error: "not_found" }, { status: 404, headers: cors });
  const open = new Date(m.unlock_at) <= new Date();
  if (!open) return Response.json({ mosaic: m, open: false }, { headers: cors });

  const { data: entries } = await db.from("mosaic_entries").select("id, author_name, message, verse_ref, verse_text, audio_path").eq("mosaic_id", m.id).order("created_at");
  const out = await Promise.all((entries ?? []).map(async (e) => {
    if (!e.audio_path) return { ...e, audioUrl: null };
    const { data } = await db.storage.from("mosaic-audio").createSignedUrl(e.audio_path, 3600);
    return { ...e, audioUrl: data?.signedUrl ?? null };
  }));
  return Response.json({ mosaic: m, open: true, entries: out }, { headers: cors });
});
