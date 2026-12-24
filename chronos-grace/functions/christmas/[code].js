// GET /christmas/<code>: a saved Christmas card. Serves the card page with the card's
// name and message filled in, and the sender's name in the link preview
// ("Rotimi sent you a Christmas card ✨"). Anything else under /christmas/ (og.jpg)
// is served as the plain file.

export const onRequestGet = async ({ request, params, env, next }) => {
  const code = String(params.code || "");
  if (!/^[A-Za-z0-9]{7}$/.test(code)) return next();
  const page = await env.ASSETS.fetch(new URL("/christmas/", request.url));
  let card = null;
  const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_ANON_KEY;
  if (url && key) {
    try {
      const r = await fetch(`${url}/rest/v1/rpc/christmas_card`, {
        method: "POST",
        headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({ p_code: code }),
        cf: { cacheTtl: 3600, cacheEverything: true },
      });
      const rows = r.ok ? await r.json() : [];
      if (Array.isArray(rows) && rows[0]) card = { from: String(rows[0].sender || "").slice(0, 30), msg: String(rows[0].message || "").slice(0, 120) };
    } catch (e) { /* the plain card still opens */ }
  }
  const first = card && card.from ? card.from : "";
  const title = first ? `${first} sent you a Christmas card ✨` : "A Christmas card for you ✨";
  const data = JSON.stringify(card || {}).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");
  const out = new HTMLRewriter()
    .on('meta[property="og:title"]', { element: (el) => el.setAttribute("content", title) })
    .on('meta[name="twitter:title"]', { element: (el) => el.setAttribute("content", title) })
    .on('meta[property="og:url"]', { element: (el) => el.setAttribute("content", `https://astarinus.com/christmas/${code}`) })
    .on("head", { element: (el) => el.append(`<script>window.__card=${data};</script>`, { html: true }) })
    .transform(page);
  const h = new Headers(out.headers);
  h.set("cache-control", "public, max-age=300");
  h.set("content-type", "text/html; charset=utf-8");
  return new Response(out.body, { status: 200, headers: h });
};
