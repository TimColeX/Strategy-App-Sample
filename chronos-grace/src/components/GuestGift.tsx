import { useEffect, useState } from "react";
import { fmt } from "../lib/dates";
import { getGift, type Gift } from "../lib/mosaic";
import { cloudEnabled } from "../lib/supabase";
import { APP_NAME } from "../lib/brand";
import { AnchorVerse } from "./AnchorVerse";
import { Mark } from "./icons";
import { Playlist } from "./MosaicSection";

/** The page someone opens from a group-blessing gift link: sealed until the morning, then every blessing. */
export function GuestGift({ token }: { token: string }) {
  const [gift, setGift] = useState<Gift | null | "loading">("loading");
  useEffect(() => {
    if (!cloudEnabled) { setGift(null); return; }
    getGift(token).then(setGift).catch(() => setGift(null));
  }, [token]);

  const shell = (children: React.ReactNode) => (
    <main className="relative min-h-[100dvh] overflow-y-auto bg-obsidian px-5 pb-12 pt-[max(1.5rem,var(--sat))] text-slate-100">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(60%_55%_at_50%_30%,rgba(60,32,96,0.55),transparent_75%)]" />
      <div className="pointer-events-none absolute left-1/2 top-24 h-40 w-40 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,243,214,0.9)_0%,rgba(245,176,65,0.35)_30%,transparent_70%)] blur-sm" />
      <div className="relative mx-auto max-w-md">
        <div className="flex items-center justify-center gap-2"><Mark /><span className="text-[11px] font-medium uppercase tracking-[0.3em] text-gold/80">{APP_NAME}</span></div>
        <div className="mt-44">{children}</div>
        <AnchorVerse className="mt-12" />
      </div>
    </main>
  );

  if (gift === "loading") return shell(<p className="text-center text-slate-400">Opening your gift…</p>);
  if (!gift) return shell(<p className="text-center text-slate-400">This gift link isn't valid.</p>);

  const m = gift.mosaic;
  const occasion = m.day_number ? `Day ${fmt(m.day_number)} · ${m.milestone_title}` : m.milestone_title === "Birthday" ? "Happy birthday" : m.milestone_title;
  const from = m.organizer_name ? `${m.organizer_name} and your family and friends` : "Your family and friends";

  if (!gift.open) {
    const opens = new Date(m.unlock_at).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
    return shell(
      <div className="text-center">
        <p className="text-[11px] uppercase tracking-[0.3em] text-slate-400">A gift for {m.honoree_name}</p>
        <h1 className="mt-2 font-serif text-[36px] leading-tight text-star">🔒 Sealed until {opens}</h1>
        <p className="mt-3 text-slate-400">{from} have recorded blessings for you. Keep this link and come back then.</p>
      </div>,
    );
  }

  return shell(
    <>
      <div className="text-center">
        <p className="text-[11px] uppercase tracking-[0.3em] text-gold/80">{occasion}</p>
        <h1 className="mt-2 font-serif text-[40px] leading-tight text-star">{m.honoree_name}, you are loved</h1>
        <p className="mt-2 text-slate-400">{from} blessed you today.</p>
      </div>
      <Playlist entries={gift.entries ?? []} />
      <a href={location.pathname} className="btn-ghost mt-8 block text-center">Count your own days on {APP_NAME}</a>
    </>,
  );
}
