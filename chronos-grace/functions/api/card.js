// POST /api/card {from, msg} → {"code":"K7Q2xab"}: saves a Christmas card so its link can be
// short (astarinus.com/christmas/K7Q2xab). Only a first name and a short message are kept.
// Uses the site's public Supabase address and key (the same ones the app is built with).
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const onRequestPost = async ({ request, env }) => {
  const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return json({ code: null, error: "not set up" }, 503);
  let body = {};
  try { body = await request.json(); } catch (e) { return json({ code: null }, 400); }
  const text = (v, n) => (typeof v === "string" ? v : "").slice(0, n * 2);
  const r = await fetch(`${url}/rest/v1/rpc/create_christmas_card`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ p_from: text(body.from, 30), p_msg: text(body.msg, 120) }),
  });
  if (!r.ok) return json({ code: null }, 502);
  const code = await r.json();
  return json({ code: typeof code === "string" && /^[A-Za-z0-9]{7}$/.test(code) ? code : null });
};
