// Emails a church leader their invite to post on the church site (astarinus.com/church).
// Called by the admin (adding a church, "Invite again", adding a leader) and by a church's
// own leaders when they add another leader. The person must already be a leader of that
// church, so this can't email anyone else. At most one invite per address every 10 minutes.
//
// Body: { church_id, email }. Secrets (shared with email-notify): RESEND_API_KEY, EMAIL_FROM, SITE_URL.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SITE = (Deno.env.get("SITE_URL") ?? "https://astarinus.com").replace(/\/$/, "");
const FROM = Deno.env.get("EMAIL_FROM") ?? "";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function email(o: { name: string; church: string; city: string; from: string; to: string }) {
  const hi = o.name ? `Hello ${esc(o.name)},` : "Hello,";
  const item = (t: string, d: string) => `<li style="margin:0 0 8px"><b style="color:#FFF3D6;font-weight:600">${t}</b> – ${d}</li>`;
  return `<!doctype html><html><body style="margin:0;background:#07090F">
<span style="display:none;max-height:0;overflow:hidden">Post announcements and a weekly word for the people who follow ${esc(o.church)}.</span>
<div style="background:#07090F;padding:32px 16px;font-family:Inter,'Segoe UI',Arial,sans-serif;color:#E7E9F2">
<div style="max-width:460px;margin:0 auto;background:#0E1220;border:1px solid rgba(245,176,65,.25);border-radius:20px;padding:28px 24px">
<p style="margin:0 0 6px;font-size:12px;letter-spacing:.3em;color:#F5B041">✦ <span style="color:#E8C98A;font-weight:300">a</span><span style="color:#FFF8E7">STAR</span><span style="color:#E8C98A;font-weight:300">in</span><span style="color:#FFF8E7">US</span> <span style="color:#E8C98A">· CHURCH</span></p>
<h1 style="font-family:Georgia,serif;font-weight:normal;font-size:26px;line-height:1.25;color:#FFF3D6;margin:6px 0 14px">You're invited to post for ${esc(o.church)}</h1>
<div style="font-size:15px;line-height:1.65;color:#C9CEDC">
<p style="margin:0 0 12px">${hi}</p>
<p style="margin:0 0 12px">${esc(o.from)} has set up <b style="color:#FFF3D6">${esc(o.church)}</b>${o.city ? ` (${esc(o.city)})` : ""} on aSTARinUS, a free app with a daily blessing and the Bible. From the church site you can:</p>
<ul style="margin:0 0 12px;padding-left:18px">
${item("Announcements", "news like a prayer night or a special service, with up to 3 Bible passages to read")}
${item("A word from the pastor", "a short weekly encouragement under each follower's daily blessing")}
${item("Your church page", "address, service times and a link and QR code for members to follow")}
</ul>
<p style="margin:0 0 4px">Sign in with this email address:</p>
<p style="margin:0 0 12px;font-size:16px;color:#FFF3D6;font-weight:600">${esc(o.to)}</p>
<p style="margin:0">We'll email you a 6-digit code: no password to remember. You can add the church site to your Home Screen too.</p>
</div>
<p style="margin:24px 0 0"><a href="${SITE}/church/" style="display:inline-block;background:#F5B041;color:#111;text-decoration:none;font-weight:600;border-radius:999px;padding:12px 22px">Open the church site</a></p>
<p style="margin:12px 0 0;font-size:12px;color:#9AA2B8">Or go to ${SITE.replace(/^https?:\/\//, "")}/church</p>
<p style="margin:26px 0 0;font-style:italic;font-family:Georgia,serif;color:#FFF3D6;font-size:15px">Feed the flock of God which is among you</p>
<p style="margin:4px 0 0;font-size:11px;color:#F5B041;letter-spacing:.1em">1 PETER 5:2</p>
</div>
<p style="text-align:center;font-size:11px;line-height:1.6;color:#646C84;margin:16px auto 0;max-width:460px">aSTARinUS by RADARLADE Solutions. If you weren't expecting this, you can ignore it.<br><a href="${SITE}/privacy/" style="color:#9AA2B8">Privacy</a></p>
</div></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data: u } = await db.auth.getUser(jwt);
  const me = u.user?.email?.toLowerCase();
  if (!me || u.user?.is_anonymous) return json(401, { error: "sign_in" });

  const body = await req.json().catch(() => ({}));
  const churchId = typeof body.church_id === "string" ? body.church_id : "";
  const to = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!churchId || !to) return json(400, { error: "bad_request" });

  const { data: church } = await db.from("churches").select("id, name, city").eq("id", churchId).maybeSingle();
  if (!church) return json(404, { error: "no_church" });
  const { data: staff } = await db.from("staff").select("role, active").eq("email", me).maybeSingle();
  const isAdmin = !!staff?.active && staff.role === "admin";
  const { data: myLead } = await db.from("church_leaders").select("name").eq("church_id", churchId).eq("email", me).maybeSingle();
  if (!isAdmin && !myLead) return json(403, { error: "not_allowed" });
  const { data: lead } = await db.from("church_leaders").select("name").eq("church_id", churchId).eq("email", to).maybeSingle();
  if (!lead) return json(404, { error: "not_a_leader" });

  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("content_log").select("id", { count: "exact", head: true })
    .eq("action", "church:invite_sent").eq("content_id", churchId).gte("at", since).contains("detail", { to });
  if ((count ?? 0) > 0) return json(429, { error: "sent_recently" });

  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !FROM) return json(503, { error: "email_not_configured" });
  const from = isAdmin ? "The aSTARinUS team" : myLead?.name?.trim() || "A leader at your church";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM, to: [to], reply_to: undefined,
      subject: `You're invited to post for ${church.name} on aSTARinUS`,
      html: email({ name: lead.name ?? "", church: church.name, city: church.city ?? "", from, to }),
    }),
  });
  if (!res.ok) return json(502, { error: "send_failed", status: res.status });
  await db.from("content_log").insert({ content_id: churchId, actor: me, action: "church:invite_sent", detail: { kind: "church", church: church.name, to, name: lead.name ?? "" } });
  return json(200, { sent: true });
});
