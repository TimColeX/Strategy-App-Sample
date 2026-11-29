// Records an approved admin item (a blessing line or a scheduled verse) in both
// voices, once. Called by the admin app right after approval. Admins only.
// Body: { id: content id, texts: the exact spoken words (the admin app builds
// them with the same code the app uses, so the recordings match) }.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { CORS, json } from "../_shared/fish.ts";
import { ensureClip, loadVoices, pool, speechText } from "../_shared/clips.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data: u } = await service.auth.getUser(jwt);
  const email = u.user?.email?.toLowerCase();
  if (!email) return json(401, { error: "sign_in" });
  const { data: staff } = await service.from("staff").select("role, active").eq("email", email).maybeSingle();
  if (!staff?.active || staff.role !== "admin") return json(403, { error: "admins_only" });

  const { id, texts } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !Array.isArray(texts) || texts.length < 1 || texts.length > 3) return json(400, { error: "bad_request" });
  const clean = texts.map((t: unknown) => (typeof t === "string" ? speechText(t) : "")).filter((t: string) => t.length > 0 && t.length <= 1500);
  if (clean.length !== texts.length) return json(400, { error: "bad_text" });

  const { data: item } = await service.from("content").select("id, kind, status").eq("id", id).maybeSingle();
  if (!item || item.status !== "approved" || !["blessing_line", "verse_pick"].includes(item.kind)) return json(409, { error: "not_approved" });

  let voices;
  try { voices = await loadVoices(); } catch { return json(503, { error: "voices_not_published" }); }
  const jobs = clean.flatMap((t: string) => (["female", "male"] as const).map((g) => ({ t, g })));
  const results = await pool(jobs, 4, ({ t, g }) => ensureClip(service, t, g, voices, `admin:${id}`));
  const ok = results.every((r) => r === "recorded" || r === "ready");
  if (ok) await service.rpc("content_mark_recorded", { p_id: id });
  return json(ok ? 200 : 207, { results });
});
