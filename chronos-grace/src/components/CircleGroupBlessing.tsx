import { useEffect, useState } from "react";
import { cloudEnabled } from "../lib/supabase";
import { createMemberMosaic, entryCount, findMemberMosaic, giftLink, inviteLink, unlockMoment, unlockedEntries, type Mosaic, type MosaicEntry } from "../lib/mosaic";
import { fmt, formatDate, type YMD } from "../lib/dates";
import type { CircleMember } from "../lib/storage";
import { IconShare } from "./icons";
import { Playlist } from "./MosaicSection";

/** The day a group blessing is gathered for. `dayNumber` is null for a birthday. */
export interface GroupOccasion { date: YMD; daysAway: number; dayNumber: number | null; title: string }

export const GROUP_WINDOW_DAYS = 30;

async function shareText(text: string, url: string, flash: (m: string) => void) {
  if (navigator.share) {
    try { await navigator.share({ text: `${text}\n${url}` }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); flash("Link copied. Paste it into your family group."); }
  catch { window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener"); }
}

/**
 * Group Audio Mosaic for someone in your Circle: family and friends record a
 * 10-second blessing; the person being celebrated opens it all with a private
 * gift link on the morning of the day.
 */
export function CircleGroupBlessing({ member, occasion, organizerName, flash }: {
  member: CircleMember; occasion: GroupOccasion; organizerName: string; flash: (m: string) => void;
}) {
  const [state, setState] = useState<"idle" | "loading" | "error">("loading");
  const [mosaic, setMosaic] = useState<Mosaic | null>(null);
  const [count, setCount] = useState(0);
  const [entries, setEntries] = useState<MosaicEntry[] | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!cloudEnabled) return;
    let alive = true;
    findMemberMosaic(member.id).then(async (m) => {
      if (!alive) return;
      setMosaic(m);
      if (m) {
        setCount(await entryCount(m.id).catch(() => 0));
        if (new Date(m.unlock_at) <= new Date()) setEntries(await unlockedEntries(m.id).catch(() => []));
      }
      if (alive) setState("idle");
    }).catch(() => alive && setState("error"));
    return () => { alive = false; };
  }, [member.id]);

  if (!cloudEnabled || state === "error") return null;
  if (state === "loading") return <div className="mt-3 h-10 animate-pulse rounded-xl bg-white/[0.03]" />;

  const what = occasion.dayNumber ? `Day ${fmt(occasion.dayNumber)}` : "their birthday";
  const when = formatDate(occasion.date, false);

  if (!mosaic) {
    if (!open) {
      return (
        <button onClick={() => setOpen(true)} className="btn-ghost mt-3 w-full text-sm">
          ✦ Gather a group blessing for {what}
        </button>
      );
    }
    const create = async () => {
      setState("loading");
      try {
        const m = await createMemberMosaic({
          memberKey: member.id, honoreeName: member.name, organizerName, dayNumber: occasion.dayNumber,
          title: occasion.dayNumber ? occasion.title : "Birthday", unlockAt: unlockMoment(occasion.date),
        });
        setMosaic(m); setState("idle");
        await shareText(`We're gathering blessings for ${member.name}'s ${occasion.dayNumber ? `Day ${fmt(occasion.dayNumber)}` : "birthday"} on ${when}. Would you record a 10-second voice blessing or share a verse? It stays sealed until the morning. 🙏`, inviteLink(m.id), flash);
      } catch { setState("idle"); flash("Couldn't create the group blessing. Please try again online."); }
    };
    return (
      <div className="mt-3 rounded-2xl border border-gold/20 bg-gold/[0.04] p-4">
        <p className="font-medium text-star">A group blessing for {member.name}</p>
        <p className="mt-1 text-sm text-slate-400">
          Share one link in your family or friends group. Each person records a 10-second blessing or a verse. It stays sealed, and on the morning of {when} you send {member.name} a private gift link to hear them all.
        </p>
        <div className="mt-3 flex gap-2">
          <button onClick={() => setOpen(false)} className="btn-ghost flex-1 whitespace-nowrap">Not now</button>
          <button onClick={create} className="btn-primary flex-1 whitespace-nowrap">Create link</button>
        </div>
      </div>
    );
  }

  const unlocked = new Date(mosaic.unlock_at) <= new Date();
  const gift = mosaic.gift_token ? giftLink(mosaic.gift_token) : "";
  const sendGift = () => shareText(
    unlocked ? `${member.name}, your family and friends recorded blessings for you today. Open your gift: ✦` : `${member.name}, your family and friends have recorded blessings for you. They're sealed until the morning of ${when}. Keep this link: ✦`,
    gift, flash,
  );

  return (
    <div className="mt-3 rounded-2xl border border-gold/20 bg-gold/[0.04] p-4">
      <p className="font-medium text-star">{unlocked ? `✦ ${member.name}'s group blessing has opened` : count ? `🔒 ${count} blessing${count === 1 ? "" : "s"} sealed for ${member.name}` : `🔒 Gathering blessings for ${member.name}`}</p>
      <p className="mt-1 text-sm text-slate-400">
        {unlocked ? `Send ${member.name} the gift link so they can hear every blessing.` : `Opens on the morning of ${when}. Send ${member.name} the gift link now or on the day.`}
      </p>
      <div className="mt-3 flex gap-2">
        {!unlocked && (
          <button onClick={() => shareText(`Please add your blessing for ${member.name} before ${when} 🙏`, inviteLink(mosaic.id), flash)} className="btn-ghost flex-1 whitespace-nowrap text-sm">
            Invite more
          </button>
        )}
        {gift && (
          <button onClick={sendGift} className="btn-primary flex flex-1 items-center justify-center gap-2 whitespace-nowrap text-sm">
            <IconShare width={15} height={15} /> Send the gift
          </button>
        )}
      </div>
      {unlocked && entries && <Playlist entries={entries} />}
    </div>
  );
}
