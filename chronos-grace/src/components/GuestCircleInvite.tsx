import { FormEvent, useEffect, useState } from "react";
import { acceptCircleInvite, getCircleInvite, removalLink, removeSharedBirthday } from "../lib/circleInvites";
import { cloudEnabled } from "../lib/supabase";
import { localToday, parseISODate, toUTCDay } from "../lib/dates";
import { APP_NAME } from "../lib/brand";
import { DateField, DEFAULT_BIRTH_DATE } from "./DateField";
import { Mark } from "./icons";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative min-h-[100dvh] overflow-y-auto bg-obsidian px-5 pb-12 pt-[max(1.5rem,var(--sat))] text-slate-100">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(60%_55%_at_50%_30%,rgba(60,32,96,0.55),transparent_75%)]" />
      <div className="pointer-events-none absolute left-1/2 top-24 h-36 w-36 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,243,214,0.9)_0%,rgba(245,176,65,0.35)_30%,transparent_70%)] blur-sm" />
      <div className="relative mx-auto max-w-md">
        <div className="flex items-center justify-center gap-2"><Mark /><span className="text-[11px] font-medium uppercase tracking-[0.3em] text-gold/80">{APP_NAME}</span></div>
        <div className="mt-40">{children}</div>
      </div>
    </main>
  );
}

/** Remembered on this device so the new user's Circle offers to invite this person back. */
export const INVITE_BACK_KEY = "daystarius:invite-back";
function rememberInviteBack(name: string) {
  try { localStorage.setItem(INVITE_BACK_KEY, name); } catch { /* private mode: they can invite by hand */ }
}

/** Page a friend opens from a Circle invite: add their birthday privately. No app or sign-in needed. */
export function GuestCircleInvite({ id }: { id: string }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof getCircleInvite>> | "loading" | "error">("loading");
  const [date, setDate] = useState(DEFAULT_BIRTH_DATE);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!cloudEnabled) { setInfo("error"); return; }
    getCircleInvite(id).then(setInfo).catch(() => setInfo("error"));
  }, [id]);

  if (info === "loading") return <Shell><p className="text-center text-slate-400">Opening invitation…</p></Shell>;
  if (info === "error" || info === null) return <Shell><p className="text-center text-slate-400">This invitation link isn't valid.</p></Shell>;

  if (token) {
    const link = removalLink(token);
    return (
      <Shell>
        <div className="text-center">
          <h1 className="font-serif text-[34px] leading-tight text-star">Thank you, {info.invitee_name}.</h1>
          <p className="mt-3 text-slate-400">{info.inviter_name} can now celebrate your birthday and your milestone days with you.</p>
        </div>
        <div className="glass mt-8 rounded-3xl p-5 text-sm">
          <p className="text-slate-300">Keep this private link if you ever want to remove your birthday:</p>
          <p className="mt-2 break-all rounded-xl bg-white/[0.04] px-3 py-2 font-mono text-xs text-slate-400 select-all">{link}</p>
          <button onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* select manually */ } }}
            className="btn-ghost mt-3 w-full">{copied ? "Copied" : "Copy link"}</button>
        </div>
        <div className="mt-6 rounded-3xl border border-gold/20 bg-gold/[0.04] p-5 text-center">
          <p className="font-medium text-star">Celebrate {info.inviter_name} too</p>
          <p className="mt-1 text-sm text-slate-400">Count your own days, then invite {info.inviter_name} to your Circle so you never miss their special days either.</p>
          <button onClick={() => { rememberInviteBack(info.inviter_name); location.href = location.pathname; }} className="btn-primary mt-4 w-full">
            Start and invite {info.inviter_name} back
          </button>
        </div>
      </Shell>
    );
  }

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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const b = parseISODate(date);
    if (!b || toUTCDay(b) > toUTCDay(localToday())) return setErr("Please choose a valid birth date.");
    if (!agree) return setErr("Please tick the box to agree to share.");
    setErr(""); setBusy(true);
    try { setToken(await acceptCircleInvite(id, date)); }
    catch { setErr("That didn't go through. The link may have expired or already been used."); }
    finally { setBusy(false); }
  };

  return (
    <Shell>
      <form onSubmit={submit}>
        <p className="text-center text-[11px] uppercase tracking-[0.3em] text-slate-400">{info.invitee_name}, you're invited</p>
        <h1 className="mt-2 text-center font-serif text-[36px] leading-tight text-star">{info.inviter_name} would love to celebrate you</h1>
        <div className="glass mt-8 space-y-4 rounded-3xl p-5">
          <ul className="space-y-2 text-sm leading-relaxed text-slate-300">
            <li>✦ {info.inviter_name} will see only your birthday's <b className="font-medium text-star">month and day</b>, never the year.</li>
            <li>✦ They'll be told when you reach a <b className="font-medium text-star">milestone day</b> in your life, so they can send you wishes. Your age and day count stay private.</li>
            <li>✦ You can remove it at any time.</li>
          </ul>
          <DateField value={date} onChange={setDate} label="Your birth date" />
          <label className="flex items-start gap-3 text-sm text-slate-300">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4 accent-[#F5B041]" />
            I agree to share this with {info.inviter_name} as described.
          </label>
          {err && <p className="text-sm text-amber">{err}</p>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Share my birthday"}</button>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">{APP_NAME} by RADARLADE Solutions. Your full birth date is stored securely and never shown to {info.inviter_name}.</p>
      </form>
    </Shell>
  );
}

/** The friend's private link to take their birthday back. */
export function GuestCircleRemove({ token }: { token: string }) {
  const [state, setState] = useState<"ask" | "busy" | "done" | "gone">("ask");
  const go = async () => {
    setState("busy");
    try { setState((await removeSharedBirthday(token)) ? "done" : "gone"); } catch { setState("ask"); }
  };
  return (
    <Shell>
      <div className="text-center">
        {state === "done" || state === "gone" ? (
          <>
            <h1 className="font-serif text-[32px] leading-tight text-star">{state === "done" ? "Your birthday has been removed." : "Nothing to remove."}</h1>
            <p className="mt-3 text-slate-400">{state === "done" ? "It's no longer stored or shared." : "It was already removed."}</p>
          </>
        ) : (
          <>
            <h1 className="font-serif text-[32px] leading-tight text-star">Remove your birthday?</h1>
            <p className="mt-3 text-slate-400">It will be deleted and no longer shared.</p>
            <button onClick={go} disabled={state === "busy"} className="btn-primary mt-8 w-full">{state === "busy" ? "Removing…" : "Remove my birthday"}</button>
          </>
        )}
      </div>
    </Shell>
  );
}
