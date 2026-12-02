// Circle reminders and the morning verse: run every 15 minutes by a schedule (see README).
// - At each device's chosen morning time, today's verse (if it asked for one).
// - The evening before a Circle member's birthday or milestone day (from 7 pm
//   in each device's own time zone), sends one push notification per device.
// - When an invited friend adds their birthday, tells the person who invited them.
// Web push is free: it goes through the browser maker's push service.
//
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto: or https: URL),
// CRON_SECRET (the schedule sends it in the x-cron-secret header).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "https://astarinus.com", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);

interface Sub { endpoint: string; p256dh: string; auth: string }

async function send(sub: Sub, payload: { title: string; body: string; tag: string; url: string }) {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 12 * 3600 });
    return "sent";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) {
      await db.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); // the device unsubscribed
      return "gone";
    }
    console.warn("push failed", code, (e as Error).message);
    return "failed";
  }
}

/**
 * Sends to many devices at once, BATCH at a time, so thousands of morning
 * verses fit easily inside one run. If a run is close to its time limit, the
 * devices not reached yet are handed back (`release`) so the next run, 15
 * minutes later, sends them instead of skipping them.
 */
const BATCH = 50;
const BUDGET_MS = 110_000; // edge functions stop at 150 s on the free plan
async function sendAll<T extends Sub>(rows: T[], started: number, one: (row: T) => Promise<void>, release: (left: T[]) => Promise<void>) {
  for (let i = 0; i < rows.length; i += BATCH) {
    if (Date.now() - started > BUDGET_MS) {
      const left = rows.slice(i);
      for (let j = 0; j < left.length; j += BATCH) await release(left.slice(j, j + BATCH));
      return left.length;
    }
    await Promise.all(rows.slice(i, i + BATCH).map(one));
  }
  return 0;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return new Response("forbidden", { status: 403 });

  const started = Date.now();
  const tally = { morning: 0, reminders: 0, joins: 0, gone: 0, failed: 0, later: 0 };
  const count = (r: string, key: "morning" | "reminders" | "joins") => { if (r === "sent") tally[key]++; else if (r === "gone") tally.gone++; else tally.failed++; };

  const { data: morning, error: e0 } = await db.rpc("push_take_morning");
  if (e0) return new Response(e0.message, { status: 500 });
  tally.later += await sendAll((morning ?? []) as (Sub & { for_date: string; title: string; body: string })[], started,
    async (row) => count(await send(row, { title: row.title, body: row.body, tag: `morning-${row.for_date}`, url: "./" }), "morning"),
    async (left) => { await db.from("push_subscriptions").update({ morning_last: null }).in("endpoint", left.map((r) => r.endpoint)); });

  const { data: due, error } = await db.rpc("push_take_due");
  if (error) return new Response(error.message, { status: 500 });
  const withLines = ((due ?? []) as (Sub & { for_date: string; lines: string[] })[]).filter((r) => r.lines?.length);
  tally.later += await sendAll(withLines, started, async (row) => {
    const body = row.lines.length === 1 ? `${row.lines[0]}. Send a blessing on the day.` : row.lines.slice(0, 4).join(" · ") + (row.lines.length > 4 ? ` · and ${row.lines.length - 4} more` : "");
    // Lines starting with ✦ are the person's own days that matter; the rest are the Circle's.
    const own = row.lines.every((l) => l.startsWith("✦"));
    count(await send(row, { title: own ? "A day that matters" : "Tomorrow in your Circle", body: own ? body.replace(/^✦ /, "").replace(/\. Send a blessing on the day\.$/, ".") : body, tag: `remind-${row.for_date}`, url: own ? "./" : "./#/circle" }), "reminders");
  }, async (left) => {
    // Handed back: mark them as last sent for today, so the next run sends tomorrow's reminder.
    for (const r of left) {
      const today = new Date(new Date(r.for_date + "T12:00:00Z").getTime() - 86400000).toISOString().slice(0, 10);
      await db.from("push_subscriptions").update({ last_sent_for: today }).eq("endpoint", r.endpoint);
    }
  });

  const { data: joins, error: e2 } = await db.rpc("push_take_joins");
  if (e2) return new Response(e2.message, { status: 500 });
  // Join notices are few (one per friend joining): sent in batches, never handed back.
  await sendAll((joins ?? []) as (Sub & { invitee_name: string })[], Infinity, // no time limit
    async (row) => count(await send(row, { title: `${row.invitee_name} joined your Circle`, body: `${row.invitee_name} added their birthday. Say thank you?`, tag: `join-${row.invitee_name}`, url: "./#/circle" }), "joins"),
    async () => {});

  return Response.json(tally);
});
