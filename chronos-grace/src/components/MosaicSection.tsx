import { useEffect, useRef, useState } from "react";
import { cloudEnabled } from "../lib/supabase";
import { createMosaic, entryCount, findMosaic, inviteLink, Mosaic, MosaicEntry, unlockMoment, unlockedEntries } from "../lib/mosaic";
import { fmt } from "../lib/dates";
import type { MilestoneDetail } from "../lib/milestones";
import { IconPlay, IconShare, IconStop } from "./icons";

const OPEN_WINDOW_DAYS = 30;

function formatUnlock(iso: string) {
  return new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Group Audio Mosaic: create a blessing link, see the sealed count, play the unlocked playlist. */
export function MosaicSection({ m, ownerName }: { m: MilestoneDetail; ownerName: string }) {
  const [state, setState] = useState<"loading" | "none" | "ready" | "error">("loading");
  const [mosaic, setMosaic] = useState<Mosaic | null>(null);
  const [count, setCount] = useState(0);
  const [entries, setEntries] = useState<MosaicEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const inWindow = m.daysRemaining >= 0 && m.daysRemaining <= OPEN_WINDOW_DAYS;

  useEffect(() => {
    if (!cloudEnabled) return;
    let alive = true;
    (async () => {
      try {
        const found = await findMosaic(m.dayNumber);
        if (!alive) return;
        setMosaic(found);
        if (found) {
          setCount(await entryCount(found.id));
          if (new Date(found.unlock_at) <= new Date()) setEntries(await unlockedEntries(found.id));
        }
        if (alive) setState(found ? "ready" : "none");
      } catch (e) {
        console.warn(e);
        if (alive) setState("error");
      }
    })();
    return () => { alive = false; };
  }, [m.dayNumber]);

  if (!cloudEnabled) return null;
  if (state === "loading") return <div className="mt-5 h-16 animate-pulse rounded-2xl bg-white/[0.03]" />;
  if (state === "error") return <p className="mt-5 text-sm text-slate-500">Blessing links are unavailable right now.</p>;

  const create = async () => {
    setBusy(true);
    try {
      const created = await createMosaic({ honoreeName: ownerName, dayNumber: m.dayNumber, title: m.title, unlockAt: unlockMoment(m.date) });
      setMosaic(created);
      setState("ready");
    } catch (e) {
      console.warn(e);
      setState("error");
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!mosaic) return;
    const link = inviteLink(mosaic.id);
    const text = `I reach Day ${fmt(m.dayNumber)} soon. Would you record a 10-second blessing or share a favourite verse? It stays sealed until the morning of the day. 🙏`;
    if (navigator.share) {
      try { await navigator.share({ text: `${text}\n${link}` }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    await navigator.clipboard?.writeText(`${text}\n${link}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!mosaic) {
    if (!inWindow) {
      return m.daysRemaining > OPEN_WINDOW_DAYS ? (
        <p className="mt-5 text-center text-xs text-slate-500">A blessing link for this day opens {OPEN_WINDOW_DAYS} days before it.</p>
      ) : null;
    }
    return (
      <div className="mt-5 rounded-2xl border border-gold/20 bg-gold/[0.04] p-4">
        <p className="font-medium text-star">Gather a blessing time capsule</p>
        <p className="mt-1 text-sm text-slate-400">Friends open a link, record a 10-second voice note or share a verse. Nothing is heard until the morning of Day {fmt(m.dayNumber)}.</p>
        <button disabled={busy} onClick={create} className="btn-ghost mt-3 w-full">{busy ? "Creating…" : "Create blessing link"}</button>
      </div>
    );
  }

  if (!entries) {
    return (
      <div className="mt-5 rounded-2xl border border-gold/20 bg-gold/[0.04] p-4">
        <p className="font-medium text-star">🔒 {count} blessing{count === 1 ? "" : "s"} sealed</p>
        <p className="mt-1 text-sm text-slate-400">Opens {formatUnlock(mosaic.unlock_at)}.</p>
        <button onClick={share} className="btn-ghost mt-3 flex w-full items-center justify-center gap-2">
          <IconShare width={16} height={16} /> {copied ? "Link copied" : "Invite more friends"}
        </button>
      </div>
    );
  }

  return <Playlist entries={entries} />;
}

export function Playlist({ entries }: { entries: MosaicEntry[] }) {
  const [playing, setPlaying] = useState(-1);
  const audio = useRef<HTMLAudioElement | null>(null);

  const playFrom = (i: number) => {
    audio.current?.pause();
    const next = entries.findIndex((e, k) => k >= i && e.audioUrl);
    if (next === -1) { setPlaying(-1); return; }
    const el = new Audio(entries[next].audioUrl);
    audio.current = el;
    setPlaying(next);
    el.onended = () => playFrom(next + 1);
    el.onerror = () => playFrom(next + 1);
    void el.play().catch(() => setPlaying(-1));
  };
  useEffect(() => () => audio.current?.pause(), []);

  if (!entries.length) return <p className="mt-5 text-center text-sm text-slate-500">The capsule opened, but no blessings were left this time.</p>;

  return (
    <div className="mt-5">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-medium text-star">✦ {entries.length} blessing{entries.length === 1 ? "" : "s"} unsealed</p>
        {entries.some((e) => e.audioUrl) && (
          <button onClick={() => (playing === -1 ? playFrom(0) : (audio.current?.pause(), setPlaying(-1)))} className="chip chip-on flex items-center gap-1.5">
            {playing === -1 ? <IconPlay width={14} height={14} /> : <IconStop width={14} height={14} />} {playing === -1 ? "Play all" : "Stop"}
          </button>
        )}
      </div>
      <ul className="space-y-2">
        {entries.map((e, i) => (
          <li key={e.id} className={`rounded-2xl border p-3 ${playing === i ? "border-gold/40 bg-gold/[0.06]" : "border-white/5 bg-white/[0.03]"}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-100">{e.author_name}</p>
              {e.audioUrl && <button onClick={() => playFrom(i)} aria-label={`Play ${e.author_name}'s voice note`} className="text-gold"><IconPlay width={16} height={16} /></button>}
            </div>
            {e.message && <p className="mt-1 text-sm text-slate-300">{e.message}</p>}
            {e.verse_text && <p className="mt-1 font-serif text-[17px] italic text-star/90">“{e.verse_text}” <span className="not-italic text-xs text-gold/80">{e.verse_ref}</span></p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
