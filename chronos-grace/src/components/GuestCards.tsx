import { FormEvent, useEffect, useState, type ReactNode } from "react";
import { getGift, getInvite, longDay, signCard, type Gift, type Invite } from "../lib/cards";
import { cloudEnabled } from "../lib/supabase";
import { renderSignedCard, shareOrDownload } from "../lib/shareCard";
import { APP_NAME } from "../lib/brand";

function Shell({ children, plain }: { children: ReactNode; plain?: boolean }) {
  return (
    <main className={`relative flex min-h-[100dvh] flex-col overflow-y-auto px-5 pt-[max(1.5rem,var(--sat))] text-slate-100 ${plain ? "bg-[#0d0f14]" : "bg-obsidian"}`}>
      {!plain && <div className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(60%_55%_at_50%_30%,rgba(60,32,96,0.55),transparent_75%)]" />}
      <div className="relative mx-auto w-full max-w-md flex-1">{children}</div>
      {/* The app name, small, at the foot of every guest page. */}
      <p className="relative pb-[max(1rem,env(safe-area-inset-bottom))] pt-10 text-center text-[8.5px] tracking-[0.3em] text-slate-100/55">{APP_NAME}</p>
    </main>
  );
}

/** A small calendar page, so the date can only read as a day (never an age). */
function CalendarTile({ iso }: { iso: string }) {
  const d = new Date(iso + "T12:00:00");
  return (
    <div className="mx-auto w-[92px] overflow-hidden rounded-[14px] bg-[#f6f2ea] text-center text-[#14161c] shadow-[0_12px_28px_rgba(0,0,0,0.45)]" aria-label={longDay(iso)}>
      <div className="bg-gold py-[5px] text-[11px] font-bold tracking-[0.22em] text-[#1b1408]">{d.toLocaleDateString("en-GB", { month: "short" }).slice(0, 3).toUpperCase()}</div>
      <div className="pt-2 text-[44px] font-semibold leading-none tracking-[-0.03em]">{d.getDate()}</div>
      <div className="pb-[9px] pt-1 text-[9px] tracking-[0.2em] text-[#6b6f7a]">{d.toLocaleDateString("en-GB", { weekday: "long" }).toUpperCase()}</div>
    </div>
  );
}

/** The card itself: calendar page, greeting, verse and the names. */
function CardFace({ title, subtitle, iso, verse, reference, names, highlight }: { title: string; subtitle?: string | null; iso: string; verse?: string; reference?: string; names: string[]; highlight?: number }) {
  return (
    <div className="pt-6">
      <CalendarTile iso={iso} />
      <h1 className="mt-6 whitespace-pre-line text-balance text-center text-[27px] font-semibold leading-[1.15] tracking-[-0.01em] text-[#f1f1f1]">{title.replace(/, /, ",\n")}</h1>
      {subtitle && <p className="mt-2 text-center text-[11px] tracking-[0.2em] text-slate-400">{subtitle.toUpperCase()}</p>}
      {verse && <>
        <p className="mt-6 border-l-2 border-gold pl-3 font-serif text-[17px] leading-[1.45] text-[#cfd2da]">“{verse}”</p>
        <p className="ml-[14px] mt-1.5 text-[9.5px] tracking-[0.18em] text-gold">{reference?.toUpperCase()} · KJV</p>
      </>}
      <p className="mt-7 text-[9.5px] tracking-[0.26em] text-slate-400">SIGNED BY {names.length}</p>
      <ul className="mt-1.5 columns-2 gap-4 text-[14.5px] text-[#f1f1f1]">
        {names.map((n, i) => (
          <li key={`${n}-${i}`} className={`break-inside-avoid truncate border-b border-white/[0.07] py-1.5 ${i === highlight ? "text-gold" : ""}`}>
            <span className="mr-2 align-[1px] text-[9px] text-gold">✦</span>{n}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** #/sign/<id>: family and friends add their name to the card. No app or sign-in. */
export function GuestSign({ id }: { id: string }) {
  const [inv, setInv] = useState<Invite | null | "loading" | "error">("loading");
  const [name, setName] = useState("");
  const [names, setNames] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!cloudEnabled) { setInv("error"); return; }
    getInvite(id).then(setInv).catch(() => setInv("error"));
  }, [id]);

  if (inv === "loading") return <Shell><p className="text-center text-slate-400">Opening the card…</p></Shell>;
  if (inv === "error" || !inv) return <Shell><p className="text-center text-slate-400">This card link isn't valid.</p></Shell>;
  if (!inv.is_open) return (
    <Shell><div className="text-center">
      <h1 className="font-serif text-[32px] leading-tight text-star">This card has closed.</h1>
      <p className="mt-3 text-slate-400">{inv.honoree_name}'s day was {longDay(inv.occasion_date)}.</p>
      <a href={location.pathname} className="btn-primary mt-8 inline-block">Count your own days</a>
    </div></Shell>
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr("Please add your name.");
    setBusy(true); setErr("");
    try { setNames(await signCard(id, name.trim())); }
    catch { setErr("That didn't go through. Please try again."); }
    finally { setBusy(false); }
  };

  if (names) return (
    <Shell plain>
      <p className="mt-2 text-center text-[13px] text-gold">✦ You've signed {inv.honoree_name}'s card</p>
      <CardFace title={inv.title} iso={inv.occasion_date} names={names} highlight={names.length - 1} />
      <p className="mt-6 text-center text-[13px] text-slate-400">{inv.organizer_name} will send {inv.honoree_name} the card with everyone's names.</p>
      <a href={location.pathname} className="btn-ghost mt-6 block text-center">Count your own days</a>
    </Shell>
  );

  const others = inv.signed;
  return (
    <Shell>
      <form onSubmit={submit}>
        <div className="mt-8"><CalendarTile iso={inv.occasion_date} /></div>
        <p className="mt-8 text-center text-[11px] uppercase tracking-[0.3em] text-slate-400">You're invited to sign</p>
        <h1 className="mt-2 text-center font-serif text-[38px] leading-tight text-star">{inv.honoree_name}'s {inv.occasion === "birthday" ? "birthday card" : "card"}</h1>
        <p className="mt-2 text-center text-sm text-gold">{others ? `Join ${others} ${others === 1 ? "other" : "others"} in blessing ${inv.honoree_name}` : `Be the first to bless ${inv.honoree_name}`}</p>
        <p className="mt-3 text-center text-sm text-slate-400">{inv.organizer_name} is gathering names for {inv.title.replace(/^Happy birthday, .+$/, `${inv.honoree_name}'s birthday`)} on {longDay(inv.occasion_date)}.</p>
        <div className="glass mt-8 space-y-4 rounded-3xl p-5">
          <label className="block">
            <span className="label">Your name</span>
            <input className="field" value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} placeholder="e.g. Ruth" maxLength={40} autoComplete="given-name" required />
          </label>
          {err && <p className="text-sm text-amber">{err}</p>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Signing…" : "Sign the card"}</button>
          <p className="text-center text-xs text-slate-500">Only your name is shown to {inv.honoree_name}.</p>
        </div>
      </form>
    </Shell>
  );
}

/** #/card/<token>: the person's own card, with every name. Save card keeps a picture. */
export function GuestCard({ token }: { token: string }) {
  const [gift, setGift] = useState<Gift | null | "loading" | "error">("loading");
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!cloudEnabled) { setGift("error"); return; }
    getGift(token).then(setGift).catch(() => setGift("error"));
  }, [token]);

  if (gift === "loading") return <Shell><p className="text-center text-slate-400">Opening your card…</p></Shell>;
  if (gift === "error" || !gift) return <Shell><p className="text-center text-slate-400">This card link isn't valid.</p></Shell>;
  if (!gift.is_open) return (
    <Shell><div className="text-center">
      <h1 className="font-serif text-[32px] leading-tight text-star">This card has closed.</h1>
      <p className="mt-3 text-slate-400">Cards stay open for a week after the day. If you saved yours, it's in your photos.</p>
      <a href={location.pathname} className="btn-primary mt-8 inline-block">Count your own days</a>
    </div></Shell>
  );

  const save = async () => {
    setSaving(true); setNote("");
    try {
      const blob = await renderSignedCard({ title: gift.title, subtitle: gift.subtitle, dateISO: gift.occasion_date, verse: gift.verse_text, reference: gift.verse_ref, names: gift.names });
      const r = await shareOrDownload(blob, `${gift.title} ✦`, `${gift.honoree_name}-card.png`);
      if (r === "downloaded") setNote("Saved to your downloads.");
    } finally { setSaving(false); }
  };
  const closes = new Date(gift.closes_at); closes.setDate(closes.getDate() - 1);

  return (
    <Shell plain>
      <CardFace title={gift.title} subtitle={gift.subtitle} iso={gift.occasion_date} verse={gift.verse_text} reference={gift.verse_ref} names={gift.names} />
      <button onClick={() => void save()} disabled={saving} className="btn-primary mt-6 w-full">{saving ? "Preparing…" : "Save card"}</button>
      {note && <p className="mt-2 text-center text-xs text-slate-400">{note}</p>}
      <p className="mt-3 text-center text-xs text-slate-500">This page is open until {closes.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}. Your saved card is yours to keep.</p>
      <a href={location.pathname} className="btn-ghost mt-6 block text-center">Count your own days</a>
    </Shell>
  );
}

/** Old voice time-capsule links. */
export function RetiredLink() {
  return (
    <Shell><div className="mt-16 text-center">
      <h1 className="font-serif text-[30px] leading-tight text-star">This blessing link is no longer active.</h1>
      <p className="mt-3 text-slate-400">Group blessings are now signed cards. Ask the person who sent it for a new link.</p>
      <a href={location.pathname} className="btn-primary mt-8 inline-block">Open {APP_NAME}</a>
    </div></Shell>
  );
}
