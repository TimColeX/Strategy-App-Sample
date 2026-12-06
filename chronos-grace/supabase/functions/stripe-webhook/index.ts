// Records gifts made through Stripe Payment Links, so the giver gets the violet
// heart and the spoken thank-you. Stripe calls this when a checkout completes.
//
// Off until Stripe exists: with no STRIPE_WEBHOOK_SECRET it answers 503 and
// records nothing. To switch on:
//   1. Stripe dashboard → Developers → Webhooks → Add endpoint:
//      https://<project-ref>.supabase.co/functions/v1/stripe-webhook
//      event: checkout.session.completed
//   2. supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
// The app adds ?client_reference_id=<the giver's account> to each Payment Link,
// which Stripe hands back here. Deploy with verify_jwt off (Stripe sends no JWT;
// the signature below is the check instead).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
const TOLERANCE_S = 300;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Stripe's signature: HMAC-SHA256 of "<t>.<raw body>" with the endpoint secret. */
async function verified(header: string | null, body: string): Promise<boolean> {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_S) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const want = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`)));
  return sigs.some((s) => same(s, want));
}

function receiptEmail(s: { customer_details?: { email?: unknown }; customer_email?: unknown }): string | null {
  const e = s.customer_details?.email ?? s.customer_email;
  return typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200 ? e.trim().toLowerCase() : null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  if (!SECRET) return new Response("stripe not connected", { status: 503 });
  const body = await req.text();
  if (!(await verified(req.headers.get("stripe-signature"), body))) return new Response("bad signature", { status: 400 });

  const event = JSON.parse(body);
  if (event.type !== "checkout.session.completed") return new Response("ignored");
  const s = event.data?.object ?? {};
  if (s.payment_status !== "paid" && s.payment_status !== "no_payment_required") return new Response("not paid");
  const who = typeof s.client_reference_id === "string" && UUID.test(s.client_reference_id) ? s.client_reference_id : null;
  if (!who) return new Response("no giver"); // a gift from outside the app: thank them by email, nothing to light up

  const { error } = await db.from("gifts").upsert({
    user_id: who, source: "stripe", stripe_session: s.id,
    amount_cents: typeof s.amount_total === "number" ? s.amount_total : null,
    currency: typeof s.currency === "string" ? s.currency : null,
    // Offered back on the thank-you screen to givers with no email in the app yet.
    receipt_email: receiptEmail(s),
  }, { onConflict: "stripe_session", ignoreDuplicates: true });
  // An unknown account (erased since) fails the foreign key: nothing to light up, and no point retrying.
  if (error && !/foreign key/i.test(error.message)) return new Response("retry", { status: 500 });
  return new Response("ok");
});
