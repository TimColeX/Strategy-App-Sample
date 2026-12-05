import { useEffect, useRef, useState } from "react";
import { renderVerseCard } from "../lib/shareCard";
import type { Snapshot } from "../three/Scene";
import { SHARE_SIGNOFF } from "../lib/brand";
import { Panel } from "./Panel";
import { IconShare } from "./icons";

export interface ComposerVerse { text: string; ref: string; translation: string }

const NOTE_MAX = 120;

/**
 * Preview a blessing before sending. The picture (greeting, verse, a short
 * handwritten note and the sender's name) redraws as the sender changes it;
 * the message underneath is sent as text. Everything happens on the phone;
 * Send hands the picture and words to WhatsApp or the share sheet.
 */
export function BlessingComposer({ title, initialLine, initialMessage, verses, signer, snapshot, onClose, onSent }: {
  title: string;
  initialLine: string;
  initialMessage: string;
  /** Verses to choose from; the first is selected. */
  verses: ComposerVerse[];
  /** The sender's name, signed on the picture. */
  signer: string;
  snapshot: Snapshot | null;
  onClose: () => void;
  onSent: () => void;
}) {
  const [line, setLine] = useState(initialLine);
  const [pick, setPick] = useState(0);
  const [note, setNote] = useState("");
  const [signature, setSignature] = useState(signer.trim() ? `with love, ${signer.trim()}` : "");
  const [message, setMessage] = useState(initialMessage);
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blob = useRef<Blob | null>(null);
  const verse = verses[pick] ?? verses[0];

  const draw = () => renderVerseCard({
    text: verse.text, reference: verse.ref, translation: verse.translation, sceneSnapshot: snapshot,
    dedication: line.trim() || undefined, note: note.trim() || undefined, signature: signature.trim() || undefined,
  });

  // Redraw the picture a moment after anything on it changes.
  useEffect(() => {
    let alive = true;
    blob.current = null;
    const t = setTimeout(async () => {
      const b = await draw();
      if (!alive) return;
      blob.current = b;
      setImg((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(b); });
    }, 400);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, pick, note, signature, snapshot]);
  useEffect(() => () => { if (img) URL.revokeObjectURL(img); }, [img]);

  const send = async () => {
    setBusy(true);
    try {
      const b = blob.current ?? await draw();
      const text = `${message.trim()}\n\n${SHARE_SIGNOFF}`;
      const file = new File([b], `${(line.trim() || "blessing").replace(/[^A-Za-z0-9]+/g, "-")}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        try { await nav.share({ files: [file], text }); onSent(); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
      onSent();
    } finally { setBusy(false); }
  };

  return (
    <Panel title={title} onClose={onClose}>
      <div className="mx-auto overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f1c]" style={{ width: line.trim() ? "min(78%, 300px)" : "min(62%, 240px)", aspectRatio: line.trim() ? "4 / 5" : "9 / 16" }}>
        {img ? <img src={img} alt="Your blessing picture" className="h-full w-full object-cover" /> : <div className="h-full w-full animate-pulse bg-white/[0.04]" />}
      </div>

      <p className="mt-6 text-[11px] font-medium uppercase tracking-[0.2em] text-gold">On the picture</p>
      <label className="mt-3 block">
        <span className="label">Greeting</span>
        <input className="field" value={line} onChange={(e) => setLine(e.target.value)} maxLength={48} placeholder="e.g. Happy birthday, Liz" />
      </label>

      {verses.length > 1 && (
        <div className="mt-4">
          <span className="label">Verse</span>
          <div className="space-y-2" role="radiogroup" aria-label="Verse on the picture">
            {verses.map((v, i) => (
              <label key={v.ref} className={`grid cursor-pointer grid-cols-[18px_1fr] gap-2.5 rounded-xl border px-3 py-2.5 ${i === pick ? "border-gold/50 bg-gold/[0.07]" : "border-white/10 bg-white/[0.03]"}`}>
                <input type="radio" name="blessing-verse" checked={i === pick} onChange={() => setPick(i)} className="mt-1 accent-[#F5B041]" />
                <span><span className="block text-[10.5px] tracking-[0.1em] text-gold">{v.ref.toUpperCase()}</span><span className="font-serif text-[15px] leading-snug text-slate-200">{v.text.length > 90 ? v.text.slice(0, 88).replace(/\s\S*$/, "") + "…" : v.text}</span></span>
              </label>
            ))}
          </div>
        </div>
      )}

      <label className="mt-4 block">
        <span className="label">Your note <span className="normal-case tracking-normal text-slate-500">(optional, handwritten under the verse)</span></span>
        <textarea className="field min-h-[72px] resize-none text-[15px] leading-relaxed" value={note} onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))} maxLength={NOTE_MAX} placeholder="e.g. So thankful for you, sis. Have the best day!" />
        <span className="mt-1 block text-right text-[11px] text-slate-500">{note.length}/{NOTE_MAX}</span>
      </label>
      <label className="mt-1 block">
        <span className="label">Signed</span>
        <input className="field" value={signature} onChange={(e) => setSignature(e.target.value)} maxLength={40} placeholder="Leave empty for no signature" />
      </label>

      <p className="mt-7 text-[11px] font-medium uppercase tracking-[0.2em] text-gold">With the picture</p>
      <label className="mt-3 block">
        <span className="label">Your message</span>
        <textarea className="field min-h-[110px] resize-none text-[15px] leading-relaxed" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1200} />
        <span className="mt-1.5 block text-xs text-slate-500">Sent as text under the picture. Changing it doesn't change the picture. The aSTARinUS link is added at the end.</span>
      </label>
      <button onClick={() => void send()} disabled={busy || !message.trim()} className="btn-primary mt-5 flex w-full items-center justify-center gap-2">
        <IconShare width={17} height={17} /> {busy ? "Preparing…" : "Send"}
      </button>
    </Panel>
  );
}
