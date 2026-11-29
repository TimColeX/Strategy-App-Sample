import { FormEvent, useEffect, useRef, useState } from "react";
import { fmt } from "../lib/dates";
import { getInvite, MosaicInvite, submitEntry } from "../lib/mosaic";
import { cloudEnabled } from "../lib/supabase";
import { Mark } from "./icons";
import { APP_NAME } from "../lib/brand";
import { AnchorVerse } from "./AnchorVerse";

const MAX_SECONDS = 10;

function pickMime() {
  const options = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return options.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(t)) ?? "";
}

/** Public page a friend opens from a /bless link. No install, no sign-in. */
export function GuestBless({ id }: { id: string }) {
  const [invite, setInvite] = useState<MosaicInvite | null | "loading" | "error">("loading");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [verseRef, setVerseRef] = useState("");
  const [verseText, setVerseText] = useState("");
  const [clip, setClip] = useState<Blob | null>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!cloudEnabled) { setInvite("error"); return; }
    getInvite(id).then(setInvite).catch(() => setInvite("error"));
  }, [id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr("Please add your name so they know who blessed them.");
    if (!clip && !message.trim() && !verseText.trim()) return setErr("Record a voice note, or share a verse or message.");
    setErr("");
    setStatus("sending");
    try {
      await submitEntry(id, { authorName: name.trim(), message: message.trim(), verseRef: verseRef.trim(), verseText: verseText.trim(), audio: clip ?? undefined });
      setStatus("sent");
    } catch (e2) {
      console.warn(e2);
      setErr("That didn't go through. The capsule may have already opened. Please try again.");
      setStatus("idle");
    }
  };

  const shell = (children: React.ReactNode) => (
    <main className="relative min-h-[100dvh] overflow-y-auto bg-obsidian px-5 pb-12 pt-[max(1.5rem,var(--sat))] text-slate-100">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(60%_55%_at_50%_30%,rgba(22,33,63,0.95),transparent_75%)]" />
      <div className="pointer-events-none absolute left-1/2 top-28 h-40 w-40 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,248,231,0.9)_0%,rgba(245,176,65,0.35)_30%,transparent_70%)] blur-sm" />
      <div className="relative mx-auto max-w-md">
        <div className="flex items-center justify-center gap-2"><Mark /><span className="text-[11px] font-medium uppercase tracking-[0.3em] text-gold/80">{APP_NAME}</span></div>
        <div className="mt-48">{children}</div>
        <AnchorVerse className="mt-12" />
      </div>
    </main>
  );

  if (invite === "loading") return shell(<p className="text-center text-slate-400">Opening invitation…</p>);
  if (invite === "error" || invite === null) return shell(<p className="text-center text-slate-400">This blessing link isn't valid.</p>);

  const opens = new Date(invite.unlock_at).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const who = invite.honoree_name || "your friend";
  // "Day 20,000" for a milestone; "their birthday" for a birthday capsule.
  const occasion = invite.day_number ? `Day ${fmt(invite.day_number)}` : invite.milestone_title.toLowerCase() === "birthday" ? "their birthday" : invite.milestone_title;

  if (status === "sent") {
    return shell(
      <div className="text-center">
        <h1 className="font-serif text-[34px] leading-tight text-star">Your blessing is sealed.</h1>
        <p className="mt-3 text-slate-400">{who} will hear it on the morning of {occasion}, {opens}.</p>
        <a href={location.pathname} className="btn-primary mt-8 inline-block">Count your own days</a>
      </div>,
    );
  }

  if (!invite.is_open) {
    return shell(
      <div className="text-center">
        <h1 className="font-serif text-[32px] leading-tight text-star">This time capsule has opened.</h1>
        <p className="mt-3 text-slate-400">{who}'s blessings for {occasion} have already been unsealed.</p>
        <a href={location.pathname} className="btn-primary mt-8 inline-block">Count your own days</a>
      </div>,
    );
  }

  return shell(
    <form onSubmit={submit}>
      <p className="text-center text-[11px] uppercase tracking-[0.3em] text-slate-400">You're invited to bless</p>
      <h1 className="mt-2 text-center font-serif text-[40px] leading-tight text-star">{who}</h1>
      <p className="mt-1 text-center text-sm text-gold">{invite.day_number ? `Day ${fmt(invite.day_number)} · ${invite.milestone_title}` : `🎂 ${invite.milestone_title}`}</p>
      {invite.organizer_name && <p className="mt-1 text-center text-xs text-slate-400">{invite.organizer_name} is gathering blessings from family and friends</p>}
      <p className="mt-1 text-center text-xs text-slate-500">Sealed until {opens}</p>

      <div className="glass mt-8 space-y-4 rounded-3xl p-5">
        <label className="block"><span className="label">Your name</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="given-name" />
        </label>
        <Recorder clip={clip} onClip={setClip} />
        <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-slate-500"><span className="h-px flex-1 bg-white/10" />and / or<span className="h-px flex-1 bg-white/10" /></div>
        <label className="block"><span className="label">A favourite verse</span>
          <input className="field mb-2" placeholder="Reference, e.g. Psalm 23:6" value={verseRef} onChange={(e) => setVerseRef(e.target.value)} maxLength={60} />
          <textarea className="field min-h-[84px]" placeholder="The verse text" value={verseText} onChange={(e) => setVerseText(e.target.value)} maxLength={600} />
        </label>
        <label className="block"><span className="label">A short message</span>
          <textarea className="field min-h-[72px]" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} />
        </label>
        {err && <p className="text-sm text-amber">{err}</p>}
        <button className="btn-primary w-full" disabled={status === "sending"}>{status === "sending" ? "Sealing…" : "Seal my blessing"}</button>
      </div>
    </form>,
  );
}

function Recorder({ clip, onClip }: { clip: Blob | null; onClip: (b: Blob | null) => void }) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<number>(0);
  const url = useRef<string>("");

  useEffect(() => () => { clearInterval(timer.current); if (url.current) URL.revokeObjectURL(url.current); }, []);

  const start = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = pickMime();
      const r = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(timer.current);
        setRecording(false);
        const blob = new Blob(chunks, { type: r.mimeType || mime || "audio/webm" });
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = URL.createObjectURL(blob);
        onClip(blob);
      };
      rec.current = r;
      r.start();
      setRecording(true);
      setElapsed(0);
      const t0 = Date.now();
      timer.current = window.setInterval(() => {
        const s = (Date.now() - t0) / 1000;
        setElapsed(s);
        if (s >= MAX_SECONDS) r.state === "recording" && r.stop();
      }, 100);
    } catch {
      setError("Microphone access was blocked. You can still share a verse or message.");
    }
  };

  const stop = () => rec.current?.state === "recording" && rec.current.stop();
  const pct = Math.min(1, elapsed / MAX_SECONDS);

  return (
    <div>
      <span className="label">A 10-second voice blessing</span>
      <div className="flex items-center gap-4">
        <button type="button" onClick={recording ? stop : start} aria-label={recording ? "Stop recording" : "Start recording"}
          className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full bg-white/[0.04]">
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
            <circle cx="32" cy="32" r="29" fill="none" stroke="#F5B041" strokeWidth="3" strokeDasharray={182.2} strokeDashoffset={182.2 * (1 - pct)} strokeLinecap="round" /></svg>
          <span className={recording ? "h-5 w-5 rounded-[5px] bg-amber" : "h-6 w-6 rounded-full bg-gradient-to-b from-[#ff7a6b] to-[#e0453a]"} />
        </button>
        <div className="min-w-0 flex-1 text-sm">
          {recording ? <p className="text-slate-200">Recording… {Math.ceil(MAX_SECONDS - elapsed)}s</p>
            : clip ? (
              <div className="space-y-1">
                <audio src={url.current} controls className="h-9 w-full" />
                <button type="button" onClick={() => { setElapsed(0); onClip(null); }} className="text-xs text-slate-400 underline">Remove and re-record</button>
              </div>
            ) : <p className="text-slate-400">Tap to record. It stops by itself at 10 seconds.</p>}
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-amber">{error}</p>}
    </div>
  );
}
