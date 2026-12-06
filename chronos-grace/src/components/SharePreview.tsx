import { useEffect, useRef, useState } from "react";
import { Panel } from "./Panel";

const PREF = "astarinus:share-day-number";
/** Everyday cards: the day number is left out unless the person chose to show it. */
export function everydayShowsNumber(): boolean {
  try { return localStorage.getItem(PREF) === "1"; } catch { return false; }
}
function rememberEveryday(on: boolean) {
  try { if (on) localStorage.setItem(PREF, "1"); else localStorage.removeItem(PREF); } catch { /* private mode */ }
}

/**
 * "Share today": a preview of exactly what will be sent, before it's sent.
 * The day number reveals age, so it's off for everyday cards (remembered once
 * changed) and on for milestone days, where the number is the celebration.
 */
export function SharePreview({ everyday, build, onShare, onClose }: {
  /** An ordinary day (no milestone): the switch follows the remembered choice. */
  everyday: boolean;
  build: (showNumber: boolean) => Promise<{ blob: Blob; text: string }>;
  onShare: (made: { blob: Blob; text: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [on, setOn] = useState(() => (everyday ? everydayShowsNumber() : true));
  const [made, setMade] = useState<{ blob: Blob; text: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const urls = useRef<string[]>([]);
  useEffect(() => {
    let live = true;
    void build(on).then((r) => {
      if (!live) return;
      const url = URL.createObjectURL(r.blob); urls.current.push(url);
      setMade({ ...r, url });
    }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const toggle = () => { const next = !on; setOn(next); if (everyday) rememberEveryday(next); };
  return (
    <Panel title="Share today" onClose={onClose}>
      <div className="space-y-3 pt-1">
        <div className="mx-auto grid aspect-[9/16] h-[min(38dvh,400px)] place-items-center overflow-hidden rounded-2xl bg-white/[0.03] shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
          {made ? <img src={made.url} alt="Your card" className="h-full w-full object-cover" /> : <span className="text-[13px] text-slate-500">Preparing your card…</span>}
        </div>
        <button onClick={toggle} role="switch" aria-checked={on}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3 text-left">
          <span>
            <span className="block text-[14.5px] text-star">Show my day number</span>
            <span className="mt-0.5 block text-[12px] text-slate-400">{everyday ? "Shows how many days you've lived. Off keeps it private." : "On for milestone days. Shows how many days you've lived."}</span>
          </span>
          <span aria-hidden className={`relative h-7 w-[46px] flex-none rounded-full transition ${on ? "bg-[#F0A93A]" : "bg-white/20"}`}>
            <span className={`absolute top-[3px] h-[22px] w-[22px] rounded-full bg-white transition-all ${on ? "left-[21px]" : "left-[3px]"}`} />
          </span>
        </button>
        {made && <div className="rounded-2xl bg-white/[0.03] px-3 py-2.5"><p className="line-clamp-3 text-[12px] leading-relaxed text-slate-400">{made.text}</p></div>}
        <button disabled={!made || busy} onClick={async () => { if (!made) return; setBusy(true); try { await onShare(made); } finally { setBusy(false); } }}
          className="btn-primary w-full">{busy ? "One moment…" : "Share"}</button>
      </div>
    </Panel>
  );
}
