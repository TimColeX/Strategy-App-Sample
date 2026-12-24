// Sends aSTARinUS emails through Resend: own milestones (a week before and on
// the day), the Circle's days (the day before), the Sunday letter, and a
// "we miss you" note. Run every 30 minutes by a schedule; the database decides
// what's due (email_due) and the log guarantees nothing is sent twice.
//
// Secrets: RESEND_API_KEY, EMAIL_FROM ("aSTARinUS <hello@your-domain>"),
// SITE_URL (https://astarinus.com), CRON_SECRET; optional EMAIL_DAILY_CAP.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SITE = (Deno.env.get("SITE_URL") ?? "https://astarinus.com").replace(/\/$/, "");
const FROM = Deno.env.get("EMAIL_FROM") ?? "";
const CAP = Number(Deno.env.get("EMAIL_DAILY_CAP") ?? 90); // Resend free plan: 100 a day

// --- Milestone names (same rules as src/lib/milestones.ts) -------------------
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const u1000 = (n: number) => [Math.floor(n / 100) ? `${ONES[Math.floor(n / 100)]} Hundred` : "", n % 100 ? (n % 100 < 20 ? ONES[n % 100] : TENS[Math.floor(n % 100 / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "")) : ""].filter(Boolean).join(" ");
const words = (n: number) => [Math.floor(n / 1000) ? `${u1000(Math.floor(n / 1000))} Thousand` : "", n % 1000 ? u1000(n % 1000) : ""].filter(Boolean).join(" ");
const fmt = (n: number) => n.toLocaleString("en-US");
const TIME: Record<number, string> = { 11574: "One Billion Seconds", 20833: "Half a Million Hours", 23148: "Two Billion Seconds" };
function milestone(n: number): string | null {
  if (n < 1000) return null;
  if (TIME[n]) return TIME[n];
  if (n % 1000 === 0) return `${words(n)} Days of Grace`;
  const s = String(n);
  if (/^(\d)\1+$/.test(s)) return `Day ${fmt(n)}`;
  let up = true, down = true;
  for (let i = 1; i < s.length; i++) { if (+s[i] !== +s[i - 1] + 1) up = false; if (+s[i] !== +s[i - 1] - 1) down = false; }
  if (up || down) return `Day ${fmt(n)}`;
  if (n >= 1024 && (n & (n - 1)) === 0) return `Binary Day ${fmt(n)}`;
  return null;
}
const nextMilestone = (after: number) => { for (let n = after + 1; n < after + 6000; n++) { const t = milestone(n); if (t) return { n, t }; } return null; };

// A verse for each week of the year (KJV), for the Sunday letter.
const VERSES: [string, string][] = [
  ["Psalm 90:12", "So teach us to number our days, that we may apply our hearts unto wisdom."],
  ["Lamentations 3:22–23", "His compassions fail not. They are new every morning: great is thy faithfulness."],
  ["Psalm 118:24", "This is the day which the LORD hath made; we will rejoice and be glad in it."],
  ["Isaiah 40:31", "They that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles."],
  ["Philippians 4:6–7", "In every thing by prayer and supplication with thanksgiving let your requests be made known unto God. And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus."],
  ["Psalm 139:16", "In thy book all my members were written, which in continuance were fashioned, when as yet there was none of them."],
  ["Proverbs 3:5–6", "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths."],
  ["Numbers 6:24–26", "The LORD bless thee, and keep thee: the LORD make his face shine upon thee, and be gracious unto thee: the LORD lift up his countenance upon thee, and give thee peace."],
  ["Psalm 46:10", "Be still, and know that I am God."],
  ["Matthew 11:28", "Come unto me, all ye that labour and are heavy laden, and I will give you rest."],
  ["Romans 8:28", "And we know that all things work together for good to them that love God."],
  ["2 Peter 1:19", "Until the day dawn, and the day star arise in your hearts."],
  ["Psalm 23:6", "Surely goodness and mercy shall follow me all the days of my life: and I will dwell in the house of the LORD for ever."],
];

// --- Email layout -----------------------------------------------------------
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
function layout(o: { pre: string; title: string; body: string; cta: string; href: string; unsub: string; kindName: string; support?: boolean }) {
  return `<!doctype html><html><body style="margin:0;background:#07090F">
<span style="display:none;max-height:0;overflow:hidden">${esc(o.pre)}</span>
<div style="background:#07090F;padding:32px 16px;font-family:Inter,'Segoe UI',Arial,sans-serif;color:#E7E9F2">
<div style="max-width:460px;margin:0 auto;background:#0E1220;border:1px solid rgba(245,176,65,.25);border-radius:20px;padding:28px 24px">
<p style="margin:0 0 6px;font-size:12px;letter-spacing:.3em;color:#F5B041">✦ <span style="color:#E8C98A;font-weight:300">a</span><span style="color:#FFF8E7">STAR</span><span style="color:#E8C98A;font-weight:300">in</span><span style="color:#FFF8E7">US</span></p>
<h1 style="font-family:Georgia,serif;font-weight:normal;font-size:27px;line-height:1.2;color:#FFF3D6;margin:6px 0 14px">${o.title}</h1>
<div style="font-size:15px;line-height:1.65;color:#C9CEDC">${o.body}</div>
<p style="margin:24px 0 0"><a href="${o.href}" style="display:inline-block;background:#F5B041;color:#111;text-decoration:none;font-weight:600;border-radius:999px;padding:12px 22px">${o.cta}</a></p>
<p style="margin:26px 0 0;font-style:italic;font-family:Georgia,serif;color:#FFF3D6;font-size:15px">until the day dawn, and the day star arise in your hearts</p>
<p style="margin:4px 0 0;font-size:11px;color:#F5B041;letter-spacing:.1em">2 PETER 1:19</p>
</div>
${o.support ? `<p style="text-align:center;font-size:12px;line-height:1.6;color:#9AA2B8;margin:18px auto 0;max-width:460px">aSTARinUS is free for everyone. If it blesses you, you can <a href="${SITE}/#support" style="color:#F5B041">support aSTARinUS</a>.</p>` : ""}
<p style="text-align:center;font-size:11px;line-height:1.6;color:#646C84;margin:16px auto 0;max-width:460px">
aSTARinUS by RADARLADE Solutions.<br>
<a href="${o.unsub}" style="color:#9AA2B8">Stop ${o.kindName}</a> · <a href="${o.unsub.replace(/\/[a-z]+$/, "/all")}" style="color:#9AA2B8">Stop all emails</a> · <a href="${SITE}/privacy/" style="color:#9AA2B8">Privacy</a></p>
</div></body></html>`;
}
const verseBlock = (ref: string, text: string) =>
  `<p style="margin:18px 0 0;padding:14px 16px;border-left:2px solid #F5B041;background:rgba(245,176,65,.06);font-family:Georgia,serif;font-style:italic;color:#FFF3D6">“${esc(text)}”<br><span style="font-family:Inter,Arial,sans-serif;font-style:normal;font-size:12px;color:#F5B041">${esc(ref)}</span></p>`;
const longDate = (iso: string) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The verse for a day that matters, chosen from its name (same rules as src/lib/myDays.ts). */
function dayVerse(name: string): [string, string] {
  const n = name.toLowerCase();
  if (/wedding|marri|engag|vows/.test(n)) return ["Ecclesiastes 4:9, 12", "Two are better than one; because they have a good reward for their labour. … and a threefold cord is not quickly broken."];
  if (/baby|born|birth|due\b|pregnan|christening|dedication/.test(n)) return ["Psalm 127:3", "Lo, children are an heritage of the LORD: and the fruit of the womb is his reward."];
  if (/home|house|move|moving|flat|apartment/.test(n)) return ["Proverbs 24:3", "Through wisdom is an house builded; and by understanding it is established."];
  if (/graduat|exam|degree|school|university|college/.test(n)) return ["Proverbs 3:5–6", "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths."];
  if (/ordin|ministry|pastor|mission|baptis|called/.test(n)) return ["Isaiah 6:8", "Also I heard the voice of the Lord, saying, Whom shall I send, and who will go for us? Then said I, Here am I; send me."];
  if (/anniversar|years/.test(n)) return ["Lamentations 3:22–23", "His compassions fail not. They are new every morning: great is thy faithfulness."];
  return ["Isaiah 43:19", "Behold, I will do a new thing; now it shall spring forth; shall ye not know it?"];
}

interface Due { user_id: string; email: string; name: string; kind: "milestone" | "circle" | "weekly" | "missyou"; key: string; data: Record<string, unknown> }

function compose(d: Due): { subject: string; html: string } {
  const name = esc(d.name);
  const unsub = `${SITE}/#/unsubscribe/${d.data.unsubscribe}/${d.kind}`;
  const day = Number(d.data.day ?? d.data.today_n);
  if (d.kind === "milestone" && d.data.myday) {
    // A day that matters, chosen by the person (a wedding, a birth): a week before and on the day.
    const what = String(d.data.myday), nm = esc(what);
    const why = d.data.why ? `<p style="margin:14px 0 0;font-family:Georgia,serif;font-style:italic;font-size:17px;color:#FFE4DA">“${esc(String(d.data.why))}”</p>` : "";
    const week = d.data.when === "week";
    const [ref, text] = dayVerse(what);
    return {
      subject: week ? `${what} is a week away ✦` : `Today: ${what} ✦`,
      html: layout({
        pre: week ? `${what} is on ${longDate(String(d.data.date))}.` : `Today is the day: ${what}.`,
        title: week ? `${nm} is a week away` : `Today: ${nm}`,
        body: (week
          ? `<p style="margin:0">${name}, <b style="color:#FFF3D6">${nm}</b> is on <b style="color:#FFF3D6">${longDate(String(d.data.date))}</b>. You'll be on Day ${fmt(day)}.</p>`
          : `<p style="margin:0">${name}, today is the day you've been waiting for: <b style="color:#FFF3D6">${nm}</b>, Day ${fmt(day)} of your life.</p><p>Your verse and blessing for today are waiting for you.</p>`) + why + (week ? "" : verseBlock(ref, text)),
        cta: week ? "See your day" : "Open your day", href: SITE, unsub, kindName: "milestone emails",
      }),
    };
  }
  if (d.kind === "milestone") {
    const title = milestone(day) ?? `Day ${fmt(day)}`;
    const week = d.data.when === "week";
    return {
      subject: week ? `${d.name}, Day ${fmt(day)} is a week away` : `Today is Day ${fmt(day)}, ${d.name} ✦`,
      html: layout({
        pre: week ? `${title} arrives on ${longDate(String(d.data.date))}.` : `${title}. Every one of your days has been held by grace.`,
        title: week ? `${title} is a week away` : `Today is Day ${fmt(day)}`,
        body: week
          ? `<p style="margin:0">${name}, on <b style="color:#FFF3D6">${longDate(String(d.data.date))}</b> you reach <b style="color:#FFF3D6">Day ${fmt(day)}</b>: ${esc(title)}.</p><p>You could gather a group blessing from your family and friends before then. Open aSTARinUS, find the day, and share the link.</p>`
          : `<p style="margin:0">${name}, today you reach <b style="color:#FFF3D6">${esc(title)}</b>. Every one of those days was numbered, known and loved.</p><p>Your blessing for today is waiting for you.</p>` + verseBlock("Psalm 90:12", "So teach us to number our days, that we may apply our hearts unto wisdom."),
        cta: week ? "See the day" : "Hear today's blessing", href: SITE, unsub, kindName: "milestone emails",
      }),
    };
  }
  if (d.kind === "circle") {
    const lines = (d.data.lines as string[]) ?? [];
    return {
      subject: lines.length === 1 ? `Tomorrow: ${lines[0].replace(/ is tomorrow$| tomorrow$/, "")}` : `Tomorrow in your Circle: ${lines.length} special days`,
      html: layout({
        pre: lines.join(" · "),
        title: "Tomorrow in your Circle",
        body: `<p style="margin:0">${name}, a quick heads-up so you can be ready:</p><ul style="padding-left:18px;margin:12px 0">${lines.map((l) => `<li style="margin:4px 0;color:#FFF3D6">${esc(l)}</li>`).join("")}</ul><p>Tomorrow, open your Circle in aSTARinUS to send a blessing.</p>`,
        cta: "Open my Circle", href: `${SITE}/#/circle`, unsub, kindName: "Circle emails",
      }),
    };
  }
  if (d.kind === "weekly") {
    const week = Math.floor(Date.parse(String(d.data.date)) / (7 * 86400000));
    const [ref, text] = VERSES[week % VERSES.length];
    const next = nextMilestone(day);
    return {
      subject: `Your week ahead: Day ${fmt(day)}`,
      html: layout({
        pre: `A word for the week: ${ref}.`,
        title: `Day ${fmt(day)}`,
        body: `<p style="margin:0">Good morning, ${name}. You have lived <b style="color:#FFF3D6">${fmt(day)} days</b>, each one a star in your sky.</p>`
          + verseBlock(ref, text)
          + (next ? `<p style="margin:18px 0 0">Coming up: <b style="color:#FFF3D6">${esc(next.t)}</b>, in ${fmt(next.n - day)} days.</p>` : ""),
        cta: "Open aSTARinUS", href: SITE, unsub, kindName: "the Sunday letter", support: true,
      }),
    };
  }
  // Away notes: a short series (after 14, 45 and 90 quiet days), then silence.
  // No day number: these can show on a lock screen or in a shared inbox.
  const stage = Number(d.data.stage ?? 1);
  const away = fmt(Number(d.data.away_days ?? 14));
  const gold = (t: string) => `<b style="color:#FFF3D6">${t}</b>`;
  if (stage >= 3) {
    return {
      subject: `${d.name}, we'll stop writing now`,
      html: layout({
        pre: "This is our last note. Your sky stays here for you.",
        title: "Your sky will be here",
        body: `<p style="margin:0">${name}, we won't write again unless you come back. Your stars, your Circle and your Bible journey are kept safe, just as you left them.</p>`
          + `<p>Whenever you'd like a quiet minute with the Word, your sky will be here.</p>`
          + verseBlock("Lamentations 3:22–23", "His compassions fail not. They are new every morning."),
        cta: "Open my sky", href: SITE, unsub, kindName: "these notes",
      }),
    };
  }
  if (stage === 2) {
    const pct = Number(d.data.bible_pct ?? 0);
    const soon = d.data.milestone_in ? Number(d.data.milestone_in) : 0;
    const news = [
      pct > 0 ? `<p style="margin:0">${name}, you're ${gold(`${pct}% of the way through the Bible`)}. The next chapter is ready where you left off.</p>` : "",
      soon ? `<p${pct > 0 ? "" : ' style="margin:0"'}>A ${gold("milestone day")} is ${soon <= 7 ? `${soon} day${soon === 1 ? "" : "s"}` : `${Math.round(soon / 7)} weeks`} away. We'd love you to see it light up.</p>` : "",
    ].join("");
    return {
      subject: `${d.name}, a word is waiting for you`,
      html: layout({
        pre: pct > 0 ? `You're ${pct}% through the Bible.` : "A verse and a blessing, whenever you're ready.",
        title: "Whenever you're ready",
        body: (news || `<p style="margin:0">${name}, there's a new verse and a short blessing each morning, whenever you're ready.</p>`)
          + verseBlock("Matthew 11:28", "Come unto me, all ye that labour and are heavy laden, and I will give you rest."),
        cta: "Pick up where I left off", href: SITE, unsub, kindName: "these notes",
      }),
    };
  }
  return {
    subject: `${d.name}, your sky is still shining`,
    html: layout({
      pre: "A new word is waiting for you.",
      title: "Your sky is still shining",
      body: `<p style="margin:0">${name}, it's been a little while. Since your last visit, ${away} new stars have joined your sky.</p><p>Each morning there's a verse and a short blessing waiting for you.</p>`
        + verseBlock("Isaiah 40:31", "They that wait upon the LORD shall renew their strength."),
      cta: "Come back to today", href: SITE, unsub, kindName: "these notes",
    }),
  };
}

/** Next Sunday, 9:00 UTC: when the Sunday letter goes out. */
function nextSunday(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 9));
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7 || 7));
  return d;
}

/**
 * A test send, off unless EMAIL_TEST_SECRET is set (set it, send, then unset it).
 * Sends one email of `kind` to `to`, using that person's real details for next Sunday when they have an account,
 * else sample details. Nothing is logged, so the real send still goes out.
 */
async function testSend(req: Request, key: string): Promise<Response> {
  const { to, kind = "weekly" } = await req.json().catch(() => ({}));
  if (typeof to !== "string" || !to.includes("@")) return new Response("to required", { status: 400 });
  const { data: due } = await db.rpc("email_due", { p_now: nextSunday().toISOString() });
  const mine = ((due ?? []) as Due[]).find((d) => d.kind === kind && d.email.toLowerCase() === to.toLowerCase());
  const d: Due = mine ?? { user_id: "", email: to, name: "Friend", kind, key: "test", data: { today_n: 18483, date: nextSunday().toISOString().slice(0, 10), unsubscribe: "test" } };
  const { subject, html } = compose(d);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject: `[Test] ${subject}`, html }),
  });
  return Response.json({ ok: res.ok, status: res.status, real_details: !!mine, error: res.ok ? undefined : (await res.text()).slice(0, 300) });
}

Deno.serve(async (req) => {
  const test = Deno.env.get("EMAIL_TEST_SECRET");
  if (test && test.length >= 24 && req.headers.get("x-test-secret") === test) {
    const key = Deno.env.get("RESEND_API_KEY");
    if (!key || !FROM) return Response.json({ skipped: "email not configured" });
    return testSend(req, key);
  }
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return new Response("forbidden", { status: 403 });
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !FROM) return Response.json({ skipped: "email not configured" });

  const since = new Date(Date.now() - 86400000).toISOString();
  const { count: sentToday } = await db.from("email_log").select("id", { count: "exact", head: true }).gte("sent_at", since).eq("ok", true);
  let room = Math.max(0, CAP - (sentToday ?? 0));
  const { data: due, error } = await db.rpc("email_due");
  if (error) return new Response(error.message, { status: 500 });

  // Most time-sensitive first, if the day's allowance runs short.
  const order = { milestone: 0, circle: 1, missyou: 2, weekly: 3 };
  const list = ((due ?? []) as Due[]).sort((a, b) => order[a.kind] - order[b.kind]);
  const tally = { sent: 0, failed: 0, waiting: 0 };
  for (const d of list) {
    if (room <= 0) { tally.waiting++; continue; }
    // Claim it first, so two runs can never both send it.
    const { error: dup } = await db.from("email_log").insert({ user_id: d.user_id, kind: d.kind, key: d.key });
    if (dup) continue;
    const { subject, html } = compose(d);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [d.email], subject, html, headers: { "List-Unsubscribe": `<${SITE}/#/unsubscribe/${d.data.unsubscribe}/${d.kind}>` } }),
    });
    if (res.ok) { tally.sent++; room--; }
    else {
      tally.failed++;
      const msg = (await res.text()).slice(0, 300);
      // A temporary failure: free the claim so the next run retries.
      if (res.status === 429 || res.status >= 500) await db.from("email_log").delete().eq("user_id", d.user_id).eq("key", d.key);
      else await db.from("email_log").update({ ok: false, error: msg }).eq("user_id", d.user_id).eq("key", d.key);
    }
  }
  return Response.json(tally);
});
