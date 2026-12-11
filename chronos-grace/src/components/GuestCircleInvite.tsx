import { FormEvent, useEffect, useState } from "react";
import { acceptCircleInvite, acceptConnect, getCircleInvite, getShareInfo, removalLink, removeSharedBirthday, type ShareInfo } from "../lib/circleInvites";
import { cloudEnabled } from "../lib/supabase";
import { accountsAvailable, EMAIL_RE, loadCloudProfile } from "../lib/account";
import { loadCircle, loadProfile, saveCircle, saveProfile, type CircleMember, type UserProfile } from "../lib/storage";
import { CIRCLE_AT_KEY } from "../lib/backup";
import { EmailCode } from "./EmailCode";
import { daysLived, fmt, localToday, parseISODate, toUTCDay } from "../lib/dates";
import { APP_NAME } from "../lib/brand";
import { Wordmark } from "./Wordmark";
import { DateField } from "./DateField";
import { Mark } from "./icons";
import { AboutText } from "./AboutCard";

function Shell({ children, compact }: { children: React.ReactNode; compact?: boolean }) {
  return (
    <main className="relative min-h-[100dvh] overflow-y-auto bg-obsidian px-5 pb-12 pt-[max(1.5rem,var(--sat))] text-slate-100">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(60%_55%_at_50%_30%,rgba(60,32,96,0.55),transparent_75%)]" />
      <div className={`pointer-events-none absolute left-1/2 top-24 h-36 w-36 ${compact ? "hidden" : ""} -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,243,214,0.9)_0%,rgba(245,176,65,0.35)_30%,transparent_70%)] blur-sm`} />
      <div className="relative mx-auto max-w-md">
        <div className="flex items-center justify-center gap-2"><Mark /><Wordmark className="text-[12px] font-medium tracking-[0.3em]" /></div>
        <div className={compact ? "mt-10" : "mt-40"}>{children}</div>
      </div>
    </main>
  );
}

/** Remembered on this device so the new user's Circle offers to invite this person back. */
export const INVITE_BACK_KEY = "daystarius:invite-back";
function rememberInviteBack(name: string) {
  try { localStorage.setItem(INVITE_BACK_KEY, name); } catch { /* private mode: they can invite by hand */ }
}

type BackResult = { token: string; back_invite: string | null; back_month: number | null; back_day: number | null; already?: boolean };

/**
 * After a both-ways join: put the person who invited you in this phone's Circle (or link the
 * entry already there by name), never adding anyone twice. Returns the name they're listed as,
 * if they were already in your Circle.
 */
function addInviterToCircle(who: string, r: BackResult): { added: boolean; already?: string } {
  if (!r.back_invite || !r.back_month || !r.back_day) return { added: false };
  const circle = loadCircle();
  const invite = { id: r.back_invite, state: "shared" as const, month: r.back_month, day: r.back_day, connect: true };
  const norm = (x: string) => x.trim().toLowerCase();
  const linked = circle.find((m) => m.invite?.id === r.back_invite);
  const same = linked ?? circle.find((m) => !m.invite && norm(m.name) === norm(who));
  if (!linked) {
    const next: CircleMember[] = same ? circle.map((m) => (m === same ? { ...m, invite } : m))
      : [...circle, { id: crypto.randomUUID?.() ?? `c-${Date.now()}`, name: who, relation: "", group: "other", invite }];
    saveCircle(next);
    try { localStorage.setItem(CIRCLE_AT_KEY, String(Date.now())); } catch { /* ignore */ }
  }
  return { added: true, already: r.already ? (linked?.name ?? same?.name ?? who) : undefined };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Why a join didn't go through, in plain words. */
function joinError(e: unknown) {
  const m = String((e as { message?: string })?.message ?? e);
  if (/own_invite/.test(m)) return "This is your own invitation link. Send it to the person you invited.";
  return "That didn't go through. The link may have expired or already been used.";
}

/**
 * For people who already use aSTARinUS. iPhone opens links in the browser, which can't see
 * the Home Screen app, so signing in is how the invite reaches the app they actually use.
 */
function SignInBox({ who, onSignIn }: { who: string; onSignIn: () => void }) {
  const [help, setHelp] = useState(false);
  return (
    <div className="rounded-2xl border border-gold/30 bg-gold/[0.06] px-4 py-3">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-[13.5px] leading-snug text-slate-200"><b className="font-semibold text-star">Use {APP_NAME} from your Home Screen?</b><span className="block text-[12px] text-slate-400">Sign in with your email so {who} appears there.</span></p>
        <button type="button" onClick={onSignIn} className="h-10 shrink-0 rounded-full bg-gold px-4 text-[13.5px] font-semibold text-[#0B0F1C]">Sign in</button>
      </div>
      <button type="button" onClick={() => setHelp((h) => !h)} className="mt-2 text-[12px] text-slate-400 underline underline-offset-2" aria-expanded={help}>No email on your account?</button>
      {help && (
        <p className="mt-1.5 text-[12px] leading-relaxed text-slate-400">
          Open {APP_NAME} from your Home Screen, go to <b className="font-medium text-slate-200">Profile</b> and add your email, then come back to this link and sign in. Or simply join below: {who} will see your birthday, and you can add {who} in your app later.
        </p>
      )}
    </div>
  );
}

/** "You'll see Tim's birthday too": shown when the invite connects both ways. */
function BothWaysLine({ who }: { who: string }) {
  return (
    <p className="flex gap-2.5 rounded-2xl border border-gold/30 bg-gold/[0.07] px-3.5 py-3 text-[13.5px] leading-relaxed text-slate-200">
      <span aria-hidden className="text-gold">✦</span>
      <span><b className="font-semibold text-star">You'll see {who}'s birthday too</b> (day and month), so you'll be in each other's Circle. You can remove {who} any time.</span>
    </p>
  );
}

/** Page a friend opens from a Circle invite: add their birthday privately. No app or sign-in needed. */
export function GuestCircleInvite({ id }: { id: string }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof getCircleInvite>> | "loading" | "error">("loading");
  const [date, setDate] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [token, setToken] = useState<string | null>(null);
  // Someone who already uses aSTARinUS: recognised on this phone, or after signing in with their email.
  const [me, setMe] = useState<UserProfile | null>(() => { try { return loadProfile(); } catch { return null; } });
  const [mode, setMode] = useState<"me" | "form" | "email" | "code">(() => (me ? "me" : "form"));
  const [email, setEmail] = useState("");
  const [copied, setCopied] = useState(false);
  const [sharedAsMe, setSharedAsMe] = useState(false);
  /** Joined both ways: what to show next. */
  const [both, setBoth] = useState<{ token: string; month: number | null; day: number | null; already?: string; newApp: boolean } | null>(null);

  useEffect(() => {
    if (!cloudEnabled) { setInfo("error"); return; }
    getCircleInvite(id).then(setInfo).catch(() => setInfo("error"));
  }, [id]);

  if (info === "loading") return <Shell><p className="text-center text-slate-400">Opening invitation…</p></Shell>;
  if (info === "error" || info === null) return <Shell><p className="text-center text-slate-400">This invitation link isn't valid.</p></Shell>;

  if (both) {
    const who = info.inviter_name;
    const link = removalLink(both.token);
    const me2 = (() => { try { return loadProfile(); } catch { return null; } })();
    const born = me2 ? parseISODate(me2.birthDate) : null;
    return (
      <Shell>
        <div className="text-center">
          <p className="text-[13px] text-gold">✦ Connected</p>
          <h1 className="mt-2 font-serif text-[32px] leading-tight text-star">You and {who} are connected</h1>
          <p className="mt-3 text-slate-400">{both.already ? `${both.already} was already in your Circle, so nobody was added twice. Now you're in ${who}'s too.` : "You're in each other's Circle: you'll both see each other's birthdays and milestone days, and can read the Bible together."}</p>
        </div>
        {both.month && both.day && (
          <div className="mt-7 flex items-center gap-3 rounded-3xl border border-gold/25 bg-gold/[0.06] p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#6EA8FF]/[0.18] font-semibold text-[#BFD5FF]">{who.trim().charAt(0).toUpperCase()}</span>
            <div className="min-w-0"><p className="truncate text-[15px] font-semibold text-slate-100">{both.already ?? who}</p><p className="text-[12.5px] text-slate-400">Birthday · {both.day} {MONTHS[both.month - 1]} · in your Circle</p></div>
          </div>
        )}
        {both.newApp && me2 && born && (
          <div className="mt-4 rounded-3xl border border-white/10 bg-white/[0.03] p-4 text-center">
            <p className="text-[11px] tracking-[0.24em] text-gold">YOUR {APP_NAME} IS READY</p>
            <p className="mt-1 font-serif text-[22px] text-star">{me2.name} · born {born.d} {MONTHS[born.m - 1]} {born.y}</p>
            <p className="mt-1 text-[12.5px] text-slate-400">Every day you've lived is a star. You can change your details any time in Profile.</p>
          </div>
        )}
        <a href={both.newApp ? location.pathname : `${location.pathname}#/circle`} className="btn-primary mt-6 flex w-full items-center justify-center">{both.newApp ? `Open my ${APP_NAME}` : "Open my Circle"}</a>
        <p className="mt-5 text-center text-[12px] leading-relaxed text-slate-500">
          Changed your mind later? Keep{" "}
          <button onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* ignore */ } }} className="text-slate-300 underline underline-offset-2">{copied ? "the link (copied)" : "your private link"}</button>{" "}
          to remove your birthday.
        </p>
      </Shell>
    );
  }

  if (token) {
    const link = removalLink(token);
    // Someone who uses the app: it's all in their Circle now, nothing to keep.
    if (sharedAsMe) {
      return (
        <Shell>
          <div className="text-center">
            <p className="text-[13px] tracking-[0.2em] text-gold">✦ DONE</p>
            <h1 className="mt-2 font-serif text-[34px] leading-tight text-star">{info.inviter_name} can now see your birthday</h1>
            <p className="mt-3 text-slate-400">Day and month only, never the year. {info.inviter_name} is in your Circle, where you can turn this off any time.</p>
            <a href={`${location.pathname}#/circle`} className="btn-primary mt-8 inline-flex w-full items-center justify-center">Open my Circle</a>
          </div>
        </Shell>
      );
    }
    return (
      <Shell>
        <div className="text-center">
          <h1 className="font-serif text-[34px] leading-tight text-star">Thank you, {info.invitee_name}.</h1>
          <p className="mt-3 text-slate-400">{info.inviter_name} can now celebrate your birthday and your milestone days with you.</p>
        </div>
        <div className="mt-8 rounded-3xl border border-gold/20 bg-gold/[0.04] p-5 text-center">
          <p className="font-medium text-star">Celebrate {info.inviter_name} too</p>
          <p className="mt-1 text-sm text-slate-400">Count your own days, then invite {info.inviter_name} to your Circle so you never miss their special days either.</p>
          <button onClick={() => { rememberInviteBack(info.inviter_name); location.href = location.pathname + "#/circle"; }} className="btn-primary mt-4 w-full">
            Start and invite {info.inviter_name} back
          </button>
        </div>
        <p className="mt-6 text-center text-[12.5px] leading-relaxed text-slate-500">
          Changed your mind later? Keep this link to remove your birthday:{" "}
          <button onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* ignore */ } }} className="text-slate-300 underline underline-offset-2">{copied ? "Copied" : "Copy link"}</button>
        </p>
      </Shell>
    );
  }

  if (info.connect && info.status === "open") return <ConnectInvite id={id} info={info} me={me} />;

  if (info.status !== "open") {
    return (
      <Shell>
        <div className="text-center">
          <h1 className="font-serif text-[32px] leading-tight text-star">{info.status === "used" ? "This invitation has been used." : "This invitation has expired."}</h1>
          <p className="mt-3 text-slate-400">Ask {info.inviter_name} to send you a new link.</p>
          <a href={location.pathname} className="btn-primary mt-8 inline-block">Count your own days</a>
        </div>
      </Shell>
    );
  }

  // The person who invited shared their birthday too: joining connects both ways in one step.
  const bothWays = !!info.can_add_back;
  const joinBoth = async (birth: string, myName: string, newApp: boolean) => {
    const r = await acceptConnect(id, birth, true, myName);
    if (newApp) saveProfile({ name: myName, birthDate: birth, inclusiveCount: false }); // their aSTARinUS, ready to open
    const { already } = addInviterToCircle(info.inviter_name, r);
    setBoth({ token: r.token, month: r.back_month, day: r.back_day, already, newApp });
  };
  const share = async (birth: string, asMe: boolean) => {
    if (!agree) return setErr("Please tick the box to agree to share.");
    setErr(""); setBusy(true);
    if (bothWays && asMe && me) {
      try { await joinBoth(birth, me.name || info.invitee_name, false); }
      catch (e) { setErr(joinError(e)); }
      finally { setBusy(false); }
      return;
    }
    try {
      const t = await acceptCircleInvite(id, birth, asMe);
      // Already uses the app: put the inviter in their Circle (it syncs to the Home Screen app).
      if (asMe) {
        const circle = loadCircle();
        if (!circle.some((m) => m.name.trim().toLowerCase() === info.inviter_name.trim().toLowerCase())) {
          saveCircle([...circle, { id: crypto.randomUUID?.() ?? String(Date.now()), name: info.inviter_name, relation: "", group: "other" }]);
          try { localStorage.setItem(CIRCLE_AT_KEY, String(Date.now())); } catch { /* ignore */ }
        }
        setSharedAsMe(true);
      }
      setToken(t);
    }
    catch (e) { setErr(joinError(e)); }
    finally { setBusy(false); }
  };
  const signedIn = async () => {
    const cp = await loadCloudProfile().catch(() => null);
    if (!cp) { setMode("form"); setErr("Signed in, but there's no birth date on that account yet. Please add it below."); return; }
    const p: UserProfile = { ...(me ?? {}), name: cp.name, birthDate: cp.birth_date, inclusiveCount: false, email: email.trim().toLowerCase() };
    saveProfile(p); setMe(p); setMode("me"); setErr("");
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const b = parseISODate(date);
    if (!b || toUTCDay(b) > toUTCDay(localToday())) return setErr("Please choose a valid birth date.");
    if (!agree) return setErr("Please tick the box to agree to share.");
    setErr(""); setBusy(true);
    // Someone new to aSTARinUS (nobody on this phone yet): both ways, and their app set up with this birthday.
    try { if (bothWays && !me) await joinBoth(date, info.invitee_name, true); else setToken(await acceptCircleInvite(id, date)); }
    catch (e) { setErr(joinError(e)); }
    finally { setBusy(false); }
  };

  const promise = (
    <ul className="space-y-2 text-sm leading-relaxed text-slate-300">
      <li>✦ {info.inviter_name} will see only your birthday's <b className="font-medium text-star">month and day</b>, never the year.</li>
      <li>✦ They'll be told when you reach a <b className="font-medium text-star">milestone day</b> in your life, so they can send you wishes. Your age and day count stay private.</li>
      <li>✦ You can stop sharing at any time{me ? ", from your Circle in the app" : ""}.</li>
    </ul>
  );
  const agreeBox = (
    <label className="flex items-start gap-3 text-sm text-slate-300">
      <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setErr(""); }} className="mt-1 h-4 w-4 accent-[#F5B041]" />
      <span>I agree to share this with {info.inviter_name} as described (<a href="/privacy/" target="_blank" rel="noopener" className="underline underline-offset-2">Privacy Policy</a>).</span>
    </label>
  );

  if (mode === "me" && me) {
    const b = parseISODate(me.birthDate);
    const pretty = b ? new Date(Date.UTC(b.y, b.m - 1, b.d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) : "";
    return (
      <Shell>
        <p className="text-center text-[11px] uppercase tracking-[0.3em] text-slate-400">Hi {me.name || info.invitee_name}</p>
        <h1 className="mt-2 text-center font-serif text-[36px] leading-tight text-star">Join {info.inviter_name}'s Circle</h1>
        <p className="mt-3 text-center text-sm leading-relaxed text-slate-400">Just between you two. No one else sees you.</p>
        <div className="glass mt-8 space-y-4 rounded-3xl p-5">
          <div className="rounded-2xl border border-gold/25 bg-gold/[0.06] px-4 py-3 text-center">
            <p className="text-[11px] tracking-[0.22em] text-gold">FROM YOUR aSTARinUS</p>
            <p className="mt-1 font-serif text-[26px] text-star">Birthday · {pretty}</p>
          </div>
          {promise}
          {bothWays && <BothWaysLine who={info.inviter_name} />}
          {agreeBox}
          {err && <p className="text-sm text-amber">{err}</p>}
          <button onClick={() => void share(me.birthDate, true)} className="btn-primary w-full" disabled={busy}>{busy ? "Joining…" : `Join ${info.inviter_name}'s Circle`}</button>
          <button onClick={() => { setMode("form"); setErr(""); }} className="w-full text-center text-[13px] text-slate-400 underline-offset-4 hover:underline">Not {me.name || "you"}? Enter a birth date instead</button>
        </div>
      </Shell>
    );
  }

  if (mode === "email" || mode === "code") return (
    <Shell>
      <h1 className="text-center font-serif text-[34px] leading-tight text-star">{mode === "code" ? "Check your email" : "Welcome back"}</h1>
      <p className="mt-2 text-center text-sm text-slate-400">Sign in with the email on your aSTARinUS account. Your birthday comes from there, so there's nothing to type.</p>
      <div className="glass mt-8 space-y-4 rounded-3xl p-5">
        {mode === "email" ? (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!EMAIL_RE.test(email.trim())) return setErr("Please add a valid email address."); setErr(""); setMode("code"); }}>
            <label className="block">
              <span className="label">Your email</span>
              <input className="field" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setErr(""); }} maxLength={120} required />
            </label>
            {err && <p className="text-sm text-amber">{err}</p>}
            <button className="btn-primary w-full">Send me a code</button>
          </form>
        ) : (
          <EmailCode email={email.trim()} prefer="signin" onVerified={signedIn} onChangeEmail={() => setMode("email")} />
        )}
        <button onClick={() => { setMode("form"); setErr(""); }} className="w-full text-center text-[13px] text-slate-400">Back</button>
      </div>
    </Shell>
  );

  return (
    <Shell>
      <form onSubmit={submit}>
        <p className="text-center text-[11px] uppercase tracking-[0.3em] text-slate-400">{info.invitee_name}, you're invited</p>
        <h1 className="mt-2 text-center font-serif text-[36px] leading-tight text-star">Join {info.inviter_name}'s Circle</h1>
        <p className="mt-3 text-center text-sm leading-relaxed text-slate-400">Just between you two. No one else sees you.</p>
        <div className="glass mt-8 space-y-4 rounded-3xl p-5">
          {accountsAvailable() && !me && <SignInBox who={info.inviter_name} onSignIn={() => { setMode("email"); setErr(""); }} />}
          {bothWays && !me ? (
            <ul className="space-y-2 text-sm leading-relaxed text-slate-300">
              <li>✦ Day and month only, <b className="font-medium text-star">never the year</b>. Your age and day count stay private.</li>
              <li>✦ You'll each be told on the other's <b className="font-medium text-star">milestone days</b>, so you can send wishes.</li>
              <li>✦ You can stop sharing at any time.</li>
            </ul>
          ) : (
            <ul className="space-y-2 text-sm leading-relaxed text-slate-300">
              <li>✦ {info.inviter_name} will see only your birthday's <b className="font-medium text-star">month and day</b>, never the year.</li>
              <li>✦ They'll be told when you reach a <b className="font-medium text-star">milestone day</b> in your life, so they can send you wishes. Your age and day count stay private.</li>
              <li>✦ You can remove it at any time.</li>
            </ul>
          )}
          <DateField blank value={date} onChange={(v) => { setDate(v); setErr(""); }} label="Your birth date" />
          {bothWays && !me && <BothWaysLine who={info.inviter_name} />}
          <label className="flex items-start gap-3 text-sm text-slate-300">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4 accent-[#F5B041]" />
            <span>I agree to share this with {info.inviter_name} as described (<a href="/privacy/" target="_blank" rel="noopener" className="underline underline-offset-2">Privacy Policy</a>).</span>
          </label>
          {err && <p className="text-sm text-amber">{err}</p>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Joining…" : `Join ${info.inviter_name}'s Circle`}</button>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">{APP_NAME} by RADARLADE Solutions. Your full birth date is stored securely and never shown to {info.inviter_name}.</p>
      </form>
    </Shell>
  );
}

/** Three small pictures of the app: the star sky, the morning verse, a blessing. */
function AppPreview() {
  const tile = "relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/10";
  return (
    <div className="grid grid-cols-3 gap-2.5">
      <figure>
        <div className={`${tile} bg-[radial-gradient(70%_50%_at_50%_45%,rgba(88,52,140,0.7),transparent_75%),#07090F]`}>
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(1px_1px_at_20%_30%,#fff_50%,transparent_51%),radial-gradient(1px_1px_at_70%_20%,#fff_50%,transparent_51%),radial-gradient(1px_1px_at_40%_70%,#ffe2a6_50%,transparent_51%),radial-gradient(1px_1px_at_80%_60%,#fff_50%,transparent_51%),radial-gradient(1px_1px_at_30%_50%,#fff_50%,transparent_51%),radial-gradient(1px_1px_at_60%_85%,#fff_50%,transparent_51%),radial-gradient(1px_1px_at_15%_80%,#ffe2a6_50%,transparent_51%),radial-gradient(1px_1px_at_85%_35%,#fff_50%,transparent_51%),radial-gradient(1px_1px_at_55%_40%,#fff_50%,transparent_51%)] opacity-90" />
          <div aria-hidden className="absolute left-1/2 top-[45%] h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,#fffaeb_0%,rgba(255,226,160,0.7)_22%,transparent_70%)]" />
        </div>
        <figcaption className="mt-1.5 text-center text-[11px] leading-tight text-slate-400">Your days as stars</figcaption>
      </figure>
      <figure>
        <div className={`${tile} flex flex-col justify-center bg-[rgba(14,18,32,0.9)] px-2.5`}>
          <p className="text-[8px] tracking-[0.2em] text-gold">TODAY</p>
          <p className="mt-1 font-serif text-[12.5px] leading-snug text-star">“This is the day which the LORD hath made.”</p>
          <p className="mt-1 text-[7.5px] tracking-[0.14em] text-gold/80">PSALM 118:24</p>
        </div>
        <figcaption className="mt-1.5 text-center text-[11px] leading-tight text-slate-400">A verse each morning</figcaption>
      </figure>
      <figure>
        <div className={`${tile} bg-[radial-gradient(60%_40%_at_50%_25%,rgba(88,52,140,0.7),transparent_75%),#07090F]`}>
          <p className="absolute left-2.5 top-3 text-[7px] tracking-[0.2em] text-gold">HAPPY BIRTHDAY</p>
          <p className="absolute left-2.5 top-[1.35rem] font-serif text-[20px] text-star">Ada</p>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[52%] bg-[#e3b25c] [clip-path:polygon(0_10%,9%_4%,17%_11%,27%_2%,38%_9%,47%_3%,58%_10%,68%_1%,79%_8%,89%_3%,100%_9%,100%_100%,0_100%)]" />
          <div className="absolute inset-x-0 bottom-0 flex h-[47%] items-center justify-center bg-[#fbf6ec] px-2 text-center shadow-[0_-4px_10px_rgba(0,0,0,0.5)] [clip-path:polygon(0_8%,7%_2%,15%_9%,24%_1%,33%_7%,44%_0,53%_8%,63%_2%,74%_9%,85%_1%,93%_7%,100%_2%,100%_100%,0_100%)]">
            <p className="font-serif text-[10px] italic leading-tight text-[#2e2218]">“The LORD bless thee, and keep thee”</p>
          </div>
        </div>
        <figcaption className="mt-1.5 text-center text-[11px] leading-tight text-slate-400">Bless your Circle</figcaption>
      </figure>
    </div>
  );
}

/**
 * The friend's private link to take their birthday back. It also shows what
 * aSTARinUS is, so someone new can see the app before deciding; removing is a
 * quiet step at the bottom, with a confirmation.
 */
export function GuestCircleRemove({ token }: { token: string }) {
  const [info, setInfo] = useState<ShareInfo | null | "loading">("loading");
  const [state, setState] = useState<"idle" | "confirm" | "busy" | "done" | "error">("idle");
  useEffect(() => {
    if (!cloudEnabled) { setInfo(null); return; }
    getShareInfo(token).then(setInfo).catch(() => setInfo(null));
  }, [token]);
  const go = async () => {
    setState("busy");
    try { await removeSharedBirthday(token); setState("done"); } catch { setState("error"); }
  };
  if (info === "loading") return <Shell><p className="text-center text-slate-400">Opening…</p></Shell>;

  const shared = info && state !== "done" ? info : null;
  const birth = shared ? parseISODate(shared.birth_date) : null;
  const days = birth ? daysLived(birth, localToday()) : 0;
  const when = shared ? new Date(shared.shared_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : "";

  return (
    <Shell compact>
      {state === "done" ? (
        <div className="text-center">
          <p className="text-[13px] text-gold">✦ Done</p>
          <h1 className="mt-2 font-serif text-[30px] leading-tight text-star">Your birthday has been removed.</h1>
          <p className="mt-2 text-slate-400">It's no longer stored or shared.</p>
        </div>
      ) : shared ? (
        <div className="text-center">
          <p className="text-[11px] uppercase tracking-[0.26em] text-slate-400">Hello {shared.invitee_name}</p>
          <h1 className="mt-2 font-serif text-[30px] leading-tight text-star">{shared.inviter_name} can see your birthday</h1>
          <p className="mt-2 text-sm text-slate-400">You shared it on {when}, so {shared.inviter_name} can bless you on your special days. They see the month and day only, never the year.</p>
          {days > 0 && (
            <div className="mt-7 rounded-3xl border border-gold/20 bg-gold/[0.05] px-5 py-5">
              <p className="text-[11px] tracking-[0.24em] text-gold">YOU HAVE LIVED</p>
              <p className="mt-1 font-serif text-[46px] leading-none text-star">{fmt(days)} days</p>
              <p className="mt-2 text-sm text-slate-300">In aSTARinUS, every one of them is a star.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center">
          <h1 className="font-serif text-[30px] leading-tight text-star">Nothing to remove.</h1>
          <p className="mt-2 text-slate-400">This birthday has already been removed.</p>
        </div>
      )}

      <section className="glass mt-8 rounded-3xl p-5">
        <AboutText livedLabel="you have lived" dayNumber={shared ? days : 0} />
      </section>
      <div className="mt-6"><AppPreview /></div>
      <a href={location.pathname} className="btn-primary mt-7 block text-center">Count your own days</a>
      <p className="mt-2 text-center text-xs text-slate-500">Free. No sign-up needed to start.</p>

      {shared && (
        <section className="mt-14 border-t border-white/10 pt-6 text-center">
          {state === "confirm" || state === "busy" ? (
            <>
              <p className="font-medium text-star">Remove your birthday?</p>
              <p className="mt-1 text-sm text-slate-400">It will be deleted, and {shared.inviter_name} won't see it or be reminded of it any more.</p>
              <div className="mt-4 flex gap-2">
                <button onClick={() => setState("idle")} disabled={state === "busy"} className="btn-ghost flex-1">Keep it</button>
                <button onClick={() => void go()} disabled={state === "busy"} className="flex-1 rounded-full border border-rose-300/40 px-4 py-3 text-sm font-medium text-rose-200 hover:bg-rose-300/10">{state === "busy" ? "Removing…" : "Yes, remove"}</button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-400">Changed your mind about sharing?</p>
              <button onClick={() => setState("confirm")} className="mt-3 w-full rounded-full border border-white/15 px-4 py-3 text-sm text-slate-300 hover:bg-white/[0.04]">Remove my birthday</button>
              {state === "error" && <p className="mt-2 text-sm text-amber">That didn't go through. Please try again.</p>}
            </>
          )}
        </section>
      )}
      <p className="mt-10 text-center text-[11px] text-slate-500">{APP_NAME} by RADARLADE Solutions</p>
    </Shell>
  );
}

type InviteInfo = NonNullable<Awaited<ReturnType<typeof getCircleInvite>>>;

/**
 * A connect link: someone added this person to their Circle and now asks them to
 * confirm. They type their own birthday (never shown the one the sender typed),
 * and can add the sender to their own Circle in the same tap.
 */
function ConnectInvite({ id, info, me: meAtStart }: { id: string; info: InviteInfo; me: UserProfile | null }) {
  const [me, setMe] = useState(meAtStart);
  const [useMine, setUseMine] = useState(!!me);
  const [signIn, setSignIn] = useState<"no" | "email" | "code">("no");
  const [email, setEmail] = useState("");
  const [date, setDate] = useState("");
  const [back, setBack] = useState(!!info.can_add_back);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ token: string; added: boolean; already?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const who = info.inviter_name;

  const accept = async () => {
    const birth = useMine && me ? me.birthDate : date;
    const b = parseISODate(birth);
    if (!b || toUTCDay(b) > toUTCDay(localToday())) return setErr("Please choose your birth date.");
    setErr(""); setBusy(true);
    try {
      const r = await acceptConnect(id, birth, back, me?.name || info.invitee_name);
      if (r.back_invite && r.back_month && r.back_day) {
        // Add them to this phone's Circle (or link the entry if they're already there by name).
        const circle = loadCircle();
        const invite = { id: r.back_invite, state: "shared" as const, month: r.back_month, day: r.back_day, connect: true };
        const norm = (x: string) => x.trim().toLowerCase();
        // Already in this Circle by account (you invited them before): keep that entry, add nobody twice.
        const linked = circle.find((m) => m.invite?.id === r.back_invite);
        const same = linked ?? circle.find((m) => !m.invite && norm(m.name) === norm(who));
        if (!linked) {
          const next: CircleMember[] = same ? circle.map((m) => (m === same ? { ...m, invite } : m))
            : [...circle, { id: crypto.randomUUID?.() ?? `c-${Date.now()}`, name: who, relation: "", group: "other", invite }];
          saveCircle(next);
          try { localStorage.setItem(CIRCLE_AT_KEY, String(Date.now())); } catch { /* ignore */ }
        }
        setDone({ token: r.token, added: true, already: r.already ? (linked?.name ?? who) : undefined });
      } else { rememberInviteBack(who); setDone({ token: r.token, added: false }); }
    } catch {
      setErr("That didn't go through. The link may have expired or already been used.");
    } finally { setBusy(false); }
  };

  // Already uses aSTARinUS (e.g. in the Home Screen app): sign in so the connection is on their account.
  if (signIn !== "no") return (
    <Shell>
      <h1 className="text-center font-serif text-[32px] leading-tight text-star">{signIn === "code" ? "Check your email" : "Welcome back"}</h1>
      <p className="mt-2 text-center text-sm text-slate-400">Sign in with the email on your {APP_NAME} account, so {who} is connected to it.</p>
      <div className="glass mt-8 space-y-4 rounded-3xl p-5">
        {signIn === "email" ? (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!EMAIL_RE.test(email.trim())) return setErr("Please add a valid email address."); setErr(""); setSignIn("code"); }}>
            <label className="block"><span className="label">Your email</span>
              <input className="field" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setErr(""); }} maxLength={120} required /></label>
            {err && <p className="text-sm text-amber">{err}</p>}
            <button className="btn-primary w-full">Send me a code</button>
          </form>
        ) : (
          <EmailCode email={email.trim()} prefer="signin" onVerified={async () => {
            const cp = await loadCloudProfile().catch(() => null);
            if (cp) { const p: UserProfile = { ...(me ?? {}), name: cp.name, birthDate: cp.birth_date, inclusiveCount: false, email: email.trim().toLowerCase() }; saveProfile(p); setMe(p); setUseMine(true); }
            setSignIn("no");
          }} onChangeEmail={() => setSignIn("email")} />
        )}
        <button onClick={() => { setSignIn("no"); setErr(""); }} className="w-full text-center text-[13px] text-slate-400">Back</button>
      </div>
    </Shell>
  );

  if (done) {
    const link = removalLink(done.token);
    return (
      <Shell>
        <div className="text-center">
          <p className="text-[13px] text-gold">✦ Connected</p>
          <h1 className="mt-2 font-serif text-[32px] leading-tight text-star">You and {who} are connected</h1>
          <p className="mt-3 text-slate-400">{done.already ? `${done.already} was already in your Circle, so nobody was added twice. Now you're in theirs too.` : done.added ? `${who} is in your Circle and you're in theirs. Celebrate each other's days and read the Bible together.` : `${who} can now celebrate your birthday and milestone days with you.`}</p>
        </div>
        <a href={`${location.pathname}#/circle`} className="btn-primary mt-8 block text-center">{me ? "Open my Circle" : "Start counting my days"}</a>
        <div className="glass mt-8 rounded-3xl p-5 text-sm">
          <p className="text-slate-300">Keep this private link if you ever want to remove your birthday:</p>
          <p className="mt-2 break-all rounded-xl bg-white/[0.04] px-3 py-2 font-mono text-xs text-slate-400 select-all">{link}</p>
          <button onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* select manually */ } }} className="btn-ghost mt-3 w-full">{copied ? "Copied" : "Copy link"}</button>
        </div>
      </Shell>
    );
  }

  const myPretty = me ? (() => { const b = parseISODate(me.birthDate); return b ? new Date(Date.UTC(b.y, b.m - 1, b.d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : ""; })() : "";
  return (
    <Shell>
      <p className="text-center text-[11px] uppercase tracking-[0.3em] text-slate-400">{me?.name || info.invitee_name}</p>
      <h1 className="mt-2 text-center font-serif text-[34px] leading-tight text-star">Connect with {who}</h1>
      <p className="mt-3 text-center text-sm leading-relaxed text-slate-400">Just the two of you: celebrate each other's special days and read the Bible together.</p>
      <div className="glass mt-7 space-y-4 rounded-3xl p-5">
        {!me && accountsAvailable() && <SignInBox who={who} onSignIn={() => { setSignIn("email"); setErr(""); }} />}
        {useMine && me ? (
          <div>
            <p className="label">Your birthday <span className="normal-case tracking-normal text-slate-500">(to join)</span></p>
            <div className="rounded-2xl border border-gold/25 bg-gold/[0.06] px-4 py-3">
              <p className="text-[11px] tracking-[0.22em] text-gold">FROM YOUR {APP_NAME}</p>
              <p className="mt-1 text-[17px] text-star">{myPretty}</p>
            </div>
            <button onClick={() => setUseMine(false)} className="mt-2 text-[13px] text-slate-400 underline-offset-4 hover:underline">Not you? Enter a birth date instead</button>
          </div>
        ) : (
          <DateField blank value={date} onChange={(v) => { setDate(v); setErr(""); }} label="Your birthday" />
        )}
        <p className="flex gap-2 rounded-2xl bg-gold/[0.07] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#FFE7B8]">
          <span aria-hidden>🔒</span><span>{who} will see only the day and month, <b className="font-semibold">never the year</b>. The year stays private and simply lets the app count your days.</span>
        </p>
        {info.can_add_back && (
          <label className="flex items-start gap-3 rounded-2xl border border-white/10 px-3.5 py-3 text-[13.5px] text-slate-200">
            <input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#F5B041]" />
            <span>Add {who} to my Circle too<span className="block text-[12px] text-slate-400">You'll see {who}'s birthday (day and month) and can read together</span></span>
          </label>
        )}
        {err && <p className="text-sm text-amber">{err}</p>}
        <button onClick={() => void accept()} disabled={busy} className="btn-primary w-full">{busy ? "Connecting…" : "Connect"}</button>
        <p className="text-center text-[12px] text-slate-500">You can remove this any time. Nothing else from your phone is shared.</p>
      </div>
    </Shell>
  );
}
