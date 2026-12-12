import { FormEvent, useRef, useState } from "react";

/**
 * Sign in with a 6-digit email code (the admin and the church site). A Home
 * Screen app keeps its own sign-in, and an email link always opens the browser,
 * so the code is what signs in the app.
 */
export function CodeSignIn({ title, intro, footer, send, verify }: {
  title: string; intro: string; footer?: string;
  send: (email: string) => Promise<void>;
  verify: (email: string, code: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const codeBox = useRef<HTMLInputElement>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try { await send(email); setSent(true); setTimeout(() => codeBox.current?.focus(), 50); }
    catch { setErr("Couldn't send the code. Check the address and try again."); }
    finally { setBusy(false); }
  };
  const check = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!/^\d{6}$/.test(code)) return setErr("Enter the 6-digit code from the email.");
    setBusy(true); setErr("");
    // On success the page's sign-in listener takes over.
    try { await verify(email, code); }
    catch { setErr("That code didn't work. Check the newest email; each code works for 15 minutes."); setBusy(false); }
  };
  return (
    <form onSubmit={sent ? check : submit} className="mx-auto mt-12 max-w-sm rounded-3xl border border-white/10 bg-white/[0.03] p-6">
      <h1 className="font-serif text-3xl text-star">{sent ? "Check your email" : title}</h1>
      {sent ? (
        <>
          <p className="mt-1 text-sm text-slate-400">We sent a 6-digit code to <b className="font-medium text-slate-200">{email}</b>. Type or paste it here.</p>
          <input ref={codeBox} value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="6-digit code" placeholder="••••••"
            onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); setErr(""); if (v.length === 6) setTimeout(() => codeBox.current?.form?.requestSubmit(), 0); }}
            className="field mt-5 text-center text-[26px] tracking-[0.5em] tabular-nums" />
          {err && <p className="mt-2 text-sm text-amber">{err}</p>}
          <button className="btn-primary mt-4 w-full" disabled={busy}>{busy ? "Checking…" : "Sign in"}</button>
          <p className="mt-3 text-[12px] leading-relaxed text-slate-500">The link in the email signs in the browser it opens. On a phone, use the code to sign in to the app on your Home Screen.</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-400">{intro}</p>
          <label className="mt-5 block"><span className="label">Email</span>
            <input className="field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
          {err && <p className="mt-2 text-sm text-amber">{err}</p>}
          <button className="btn-primary mt-4 w-full" disabled={busy}>Email me a code</button>
          {footer && <p className="mt-3 text-[12px] leading-relaxed text-slate-500">{footer}</p>}
        </>
      )}
    </form>
  );
}
