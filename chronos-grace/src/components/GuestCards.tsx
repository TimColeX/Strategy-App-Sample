import { FormEvent, useEffect, useState, type ReactNode } from "react";
import { getGift, getInvite, longDay, signCard, type Gift, type Invite } from "../lib/cards";
import { cloudEnabled } from "../lib/supabase";
import { renderSignedCard, shareOrDownload } from "../lib/shareCard";
import { APP_NAME } from "../lib/brand";
import { AnchorVerse } from "./AnchorVerse";
import { Mark } from "./icons";

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="relative min-h-[100dvh] overflow-y-auto bg-obsidian px-5 pb-12 pt-[max(1.5rem,var(--sat))] text-slate-100">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(60%_55%_at_50%_30%,rgba(60,32,96,0.55),transparent_75%)]" />
      <div className="relative mx-auto max-w-md">
        <div className="flex items-center justify-center gap-2"><Mark /><span className="text-[11px] font-medium tracking-[0.3em] text-gold/80">{APP_NAME}</span></div>
        <div className="mt-8">{children}</div>
        <AnchorVerse className="mt-12" />
      </div>
    </main>
  );
}

/** The card itself: greeting, date, verse and the names. */
function CardFace({ title, subtitle, date, verse, reference, names, highlight }: { title: string; subtitle?: string | null; date: string; verse: string; reference: string; names: string[]; highlight?: string }) {
  return (
    <div>
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(60%_34%_at_50%_28%,rgba(255,226,170,0.25),transparent_60%),radial-gradient(70%_40%_at_30%_25%,rgba(88,52,140,0.6),transparent_70%),linear-gradient(#0b0f1c_55%,#070a12)] px-5 pb-6 pt-28 text-center">
        <div aria-hidden className="absolute left-1/2 top-12 h-16 w-16 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,250,235,1)_0%,rgba(255,230,170,0.55)_30%,transparent_70%)]" />
        <h1 className="font-serif text-[34px] leading-tight text-star">{title}</h1>
        <p className="mt-1 text-[11px] tracking-[0.14em] text-gold">{[subtitle, date].filter(Boolean).join(" · ").toUpperCase()}</p>
        <p className="mt-4 font-serif text-[19px] leading-snug text-star/90">“{verse}”</p>
        <p className="mt-2 text-[10.5px] tracking-[0.16em] text-gold/90">{reference.toUpperCase()} · KJV</p>
      </div>
      <div className="mt-5 text-center">
        <p className="text-[10px] uppercase tracking-[0.24em] text-slate-400">Signed with love by {names.length} {names.length === 1 ? "person" : "people"}</p>
        <ul className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 font-serif text-[19px] text-star">
          {names.map((n, i) => <li key={`${n}-${i}`} className={highlight && n === highlight && i === names.lastIndexOf(highlight) ? "text-gold" : ""}>{n}</li>)}
        </ul>
      </div>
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
    <Shell>
      <p className="mb-4 text-center text-[13px] text-gold">✦ You've signed {inv.honoree_name}'s card</p>
      <div className="rounded-3xl border border-white/10 bg-white/[0.02] p-5 text-center">
        <p className="font-serif text-[28px] leading-tight text-star">{inv.title}</p>
        <p className="mt-1 text-[11px] tracking-[0.14em] text-gold">{longDay(inv.occasion_date).toUpperCase()}</p>
        <p className="mt-5 text-[10px] uppercase tracking-[0.24em] text-slate-400">Signed with love by {names.length} {names.length === 1 ? "person" : "people"}</p>
        <ul className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 font-serif text-[19px] text-star">
          {names.map((n, i) => <li key={`${n}-${i}`} className={i === names.length - 1 ? "text-gold" : ""}>{n}</li>)}
        </ul>
      </div>
      <p className="mt-4 text-center text-[13px] text-slate-400">{inv.organizer_name} will send {inv.honoree_name} the card with everyone's names.</p>
      <a href={location.pathname} className="btn-ghost mt-6 block text-center">Count your own days</a>
    </Shell>
  );

  const others = inv.signed;
  return (
    <Shell>
      <form onSubmit={submit}>
        <p className="mt-16 text-center text-[11px] uppercase tracking-[0.3em] text-slate-400">You're invited to sign</p>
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
      const blob = await renderSignedCard({ title: gift.title, subtitle: gift.subtitle, dateLabel: longDay(gift.occasion_date), verse: gift.verse_text, reference: gift.verse_ref, names: gift.names });
      const r = await shareOrDownload(blob, `${gift.title} ✦`, `${gift.honoree_name}-card.png`);
      if (r === "downloaded") setNote("Saved to your downloads.");
    } finally { setSaving(false); }
  };
  const closes = new Date(gift.closes_at); closes.setDate(closes.getDate() - 1);

  return (
    <Shell>
      <CardFace title={gift.title} subtitle={gift.subtitle} date={longDay(gift.occasion_date)} verse={gift.verse_text} reference={gift.verse_ref} names={gift.names} />
      <button onClick={() => void save()} disabled={saving} className="btn-primary mt-6 w-full">{saving ? "Preparing…" : "Save card"}</button>
      {note && <p className="mt-2 text-center text-xs text-slate-400">{note}</p>}
      <p className="mt-3 text-center text-xs text-slate-500">This page is open until {closes.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}. Your saved card is yours to keep.</p>
      <a href={location.pathname} className="btn-ghost mt-6 block text-center">Count your own days on {APP_NAME}</a>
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
