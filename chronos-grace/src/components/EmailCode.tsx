import { FormEvent, useEffect, useRef, useState } from "react";
import { sendEmailCode, verifyEmailCode, type CodeMode } from "../lib/account";

/**
 * Sends a 6-digit code to `email` and asks for it. Calls `onVerified` with how
 * it was confirmed: "link" (this phone's account now has the email) or
 * "signin" (the email already had an account; we're now signed in to it).
 */
export function EmailCode({ email, prefer = "link", onVerified, onChangeEmail }: {
  email: string;
  prefer?: CodeMode;
  onVerified: (mode: CodeMode) => void | Promise<void>;
  onChangeEmail: () => void;
}) {
  const [mode, setMode] = useState<CodeMode | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const sent = useRef(false);

  const send = async () => {
    setErr("");
    try {
      setMode(await sendEmailCode(email, prefer));
      setWait(30);
      setTimeout(() => input.current?.focus(), 50);
    } catch (e) { setErr((e as Error).message); }
  };
  useEffect(() => { if (!sent.current) { sent.current = true; void send(); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!mode) return;
    if (!/^\d{6}$/.test(code)) return setErr("Enter the 6-digit code from the email.");
    setBusy(true); setErr("");
    try { await verifyEmailCode(email, code, mode); await onVerified(mode); }
    catch (e2) { setErr((e2 as Error).message); setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm leading-relaxed text-slate-300">
        {mode === "signin"
          ? <>This email already has a {"DayStarius"} account. Enter the code we sent to <b className="font-medium text-star">{email}</b> to sign in and bring back your days.</>
          : <>We sent a 6-digit code to <b className="font-medium text-star">{email}</b>. Enter it to confirm it's yours.</>}
      </p>
      <input ref={input} value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="6-digit code" placeholder="••••••"
        onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); setErr(""); if (v.length === 6) setTimeout(() => (input.current?.form as HTMLFormElement | null)?.requestSubmit(), 0); }}
        className="field text-center text-[26px] tracking-[0.5em] tabular-nums" />
      {err && <p className="text-sm text-amber">{err}</p>}
      <button className="btn-primary w-full" disabled={busy || !mode}>{busy ? "Checking…" : "Confirm"}</button>
      <div className="flex justify-between text-[13px] text-slate-400">
        <button type="button" onClick={onChangeEmail} className="underline-offset-4 hover:underline">Change email</button>
        <button type="button" disabled={wait > 0} onClick={() => void send()} className="underline-offset-4 hover:underline disabled:text-slate-600">
          {wait > 0 ? `Send again in ${wait}s` : "Send a new code"}
        </button>
      </div>
      <p className="text-[12px] text-slate-500">Can't find it? Check your spam folder. The code works for 15 minutes.</p>
    </form>
  );
}
