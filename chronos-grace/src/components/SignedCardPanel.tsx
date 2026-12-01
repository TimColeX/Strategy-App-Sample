import { useEffect, useState } from "react";
import { cardLink, cardsAvailable, createCard, findCard, listSignatures, longDay, removeSignature, signLink, verseChoices, type Card, type Signature } from "../lib/cards";
import { fmt, toISO, type YMD } from "../lib/dates";
import { IconShare } from "./icons";

/** The day a signed card is for. `dayNumber` is null for a birthday. */
export interface CardOccasion { date: YMD; daysAway: number; dayNumber: number | null; title: string }
/** Cards can be started up to 30 days before the day. */
export const CARD_WINDOW_DAYS = 30;

async function shareText(text: string, flash: (m: string) => void) {
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(text); flash("Copied. Paste it into your group chat."); }
  catch { window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener"); }
}

/**
 * A signed card for someone in the Circle (memberKey) or for yourself (self).
 * Start it (pick a verse; you sign first), invite family and friends, see and
 * remove names, and send the person their card when you're ready.
 */
export function SignedCardPanel({ honoree, organizer, memberKey, self, occasion, flash }: {
  honoree: string; organizer: string; memberKey?: string; self?: boolean; occasion: CardOccasion; flash: (m: string) => void;
}) {
  const [card, setCard] = useState<Card | null | "loading" | "error">("loading");
  const [names, setNames] = useState<Signature[]>([]);
  const [open, setOpen] = useState(false);
  const kind = occasion.dayNumber ? "milestone" : "birthday";
  const choices = verseChoices(kind);
  const [pick, setPick] = useState(0);
  const [busy, setBusy] = useState(false);
  const dateISO = toISO(occasion.date);

  useEffect(() => {
    if (!cardsAvailable()) return;
    let alive = true;
    findCard(self ? { date: dateISO } : { memberKey }).then(async (c) => {
      if (!alive) return;
      setCard(c);
      if (c) setNames(await listSignatures(c.id).catch(() => []));
    }).catch(() => alive && setCard("error"));
    return () => { alive = false; };
  }, [memberKey, self, dateISO]);

  if (!cardsAvailable() || card === "error") return null;
  if (card === "loading") return <div className="mt-3 h-10 animate-pulse rounded-xl bg-white/[0.03]" />;

  const what = occasion.dayNumber ? `Day ${fmt(occasion.dayNumber)}` : self ? "your birthday" : "their birthday";
  const day = longDay(dateISO);
  const invite = (c: Card) => shareText(
    `${self ? `My ${occasion.dayNumber ? `Day ${fmt(occasion.dayNumber)}` : "birthday"}` : `${honoree}'s ${occasion.dayNumber ? `Day ${fmt(occasion.dayNumber)}` : "birthday"}`} is on ${day}. `
    + `I'm gathering names for a card from all of us. Tap to add yours 🙏\n${signLink(c.id)}`, flash);

  if (!card) {
    if (!open) return (
      <button onClick={() => setOpen(true)} className="btn-ghost mt-3 w-full text-sm">✦ Start a signed card for {what}</button>
    );
    const create = async () => {
      setBusy(true);
      try {
        const v = choices[pick];
        const c = await createCard({
          member_key: self ? null : memberKey ?? null, honoree_name: honoree, organizer_name: organizer || "A friend", occasion: kind,
          title: occasion.dayNumber ? `Day ${fmt(occasion.dayNumber)}` : `Happy birthday, ${honoree}`,
          subtitle: occasion.dayNumber ? occasion.title : null, occasion_date: dateISO, verse_ref: v.ref, verse_text: v.text,
        });
        setCard(c); setOpen(false);
        setNames(await listSignatures(c.id).catch(() => []));
        await invite(c);
      } catch { flash("Couldn't start the card. Please try again online."); }
      finally { setBusy(false); }
    };
    return (
      <div className="mt-3 rounded-2xl border border-gold/20 bg-gold/[0.04] p-4">
        <p className="font-medium text-star">A signed card for {self ? "you" : honoree}</p>
        <p className="mt-1 text-sm text-slate-400">Family and friends add their names. {self ? "You open it" : `${honoree} gets the card`} on {day}{self ? "" : ", when you send it"}.</p>
        <p className="label mt-4">Choose the verse</p>
        <div className="space-y-2" role="radiogroup" aria-label="Verse for the card">
          {choices.map((v, i) => (
            <label key={v.ref} className={`grid cursor-pointer grid-cols-[18px_1fr] gap-2.5 rounded-xl border px-3 py-2.5 ${i === pick ? "border-gold/50 bg-gold/[0.07]" : "border-white/10 bg-white/[0.03]"}`}>
              <input type="radio" name={`verse-${memberKey ?? "me"}`} checked={i === pick} onChange={() => setPick(i)} className="mt-1 accent-[#F5B041]" />
              <span><span className="block text-[10.5px] tracking-[0.1em] text-gold">{v.ref.toUpperCase()}</span><span className="font-serif text-[15px] leading-snug text-slate-200">{v.text.length > 90 ? v.text.slice(0, 88).replace(/\s\S*$/, "") + "…" : v.text}</span></span>
            </label>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">You sign first, as {organizer || "A friend"}. Signing stays open until a week after the day.</p>
        <div className="mt-3 flex gap-2">
          <button onClick={() => setOpen(false)} className="btn-ghost flex-1 whitespace-nowrap">Not now</button>
          <button onClick={() => void create()} disabled={busy} className="btn-primary flex-1 whitespace-nowrap">{busy ? "Starting…" : "Create & share"}</button>
        </div>
      </div>
    );
  }

  const onDay = occasion.daysAway <= 0;
  const remove = async (s: Signature) => {
    try { await removeSignature(s.id); setNames((n) => n.filter((x) => x.id !== s.id)); flash(`Removed ${s.name}`); }
    catch { flash("Couldn't remove that name. Please try again online."); }
  };
  const sendCard = () => shareText(`${honoree}, ${names.length} ${names.length === 1 ? "person" : "people"} signed a card for your ${occasion.dayNumber ? `Day ${fmt(occasion.dayNumber)}` : "birthday"} ✦\n${cardLink(card.gift_token)}`, flash);

  return (
    <div className="mt-3 rounded-2xl border border-gold/20 bg-gold/[0.04] p-4">
      <p className="font-medium text-star">✦ {names.length} {names.length === 1 ? "name" : "names"} on {self ? "your" : `${honoree}'s`} card</p>
      <p className="mt-1 text-sm text-slate-400">{card.verse_ref} · {day}</p>
      {names.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {names.map((s) => (
            <li key={s.id} className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-3 pr-1.5 text-[13px] text-slate-200">
              {s.name}
              <button onClick={() => void remove(s)} aria-label={`Remove ${s.name}`} className="grid h-5 w-5 place-items-center rounded-full text-slate-500 hover:bg-white/10 hover:text-slate-200">×</button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex gap-2">
        <button onClick={() => void invite(card)} className="btn-ghost flex-1 whitespace-nowrap text-sm">Invite more</button>
        {self
          ? <a href={cardLink(card.gift_token)} className={`btn-primary flex flex-1 items-center justify-center gap-2 whitespace-nowrap text-sm ${onDay ? "" : "pointer-events-none opacity-50"}`} aria-disabled={!onDay}>{onDay ? "Open my card" : `Opens ${new Date(dateISO + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}</a>
          : <button onClick={() => void sendCard()} aria-label={`Send ${honoree} the card`} className="btn-primary flex flex-1 items-center justify-center gap-2 whitespace-nowrap text-sm"><IconShare width={15} height={15} /> Send the card</button>}
      </div>
    </div>
  );
}
