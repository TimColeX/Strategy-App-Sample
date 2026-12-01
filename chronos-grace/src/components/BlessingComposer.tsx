import { useEffect, useRef, useState } from "react";
import { renderVerseCard } from "../lib/shareCard";
import type { Snapshot } from "../three/Scene";
import { SHARE_SIGNOFF } from "../lib/brand";
import { Panel } from "./Panel";
import { IconShare } from "./icons";

/**
 * Preview a blessing before sending: the card picture (with an editable line
 * on it) and the message, both the sender's to change. Everything happens on
 * the phone; Send hands the card and words to WhatsApp or the share sheet.
 */
export function BlessingComposer({ title, initialLine, initialMessage, verse, snapshot, onClose, onSent }: {
  title: string;
  initialLine: string;
  initialMessage: string;
  verse: { text: string; ref: string; translation: string };
  snapshot: Snapshot | null;
  onClose: () => void;
  onSent: () => void;
}) {
  const [line, setLine] = useState(initialLine);
  const [message, setMessage] = useState(initialMessage);
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blob = useRef<Blob | null>(null);

  // Redraw the card a moment after the line changes.
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const b = await renderVerseCard({ text: verse.text, reference: verse.ref, translation: verse.translation, sceneSnapshot: snapshot, dedication: line.trim() || undefined });
      if (!alive) return;
      blob.current = b;
      setImg((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(b); });
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [line, verse.text, verse.ref, verse.translation, snapshot]);
  useEffect(() => () => { if (img) URL.revokeObjectURL(img); }, [img]);

  const send = async () => {
    setBusy(true);
    try {
      const b = blob.current ?? await renderVerseCard({ text: verse.text, reference: verse.ref, translation: verse.translation, sceneSnapshot: snapshot, dedication: line.trim() || undefined });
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
      <div className="mx-auto w-[min(78%,300px)] overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f1c]" style={{ aspectRatio: line.trim() ? "4 / 5" : "9 / 16" }}>
        {img ? <img src={img} alt="Your blessing card" className="h-full w-full object-cover" /> : <div className="h-full w-full animate-pulse bg-white/[0.04]" />}
      </div>
      <label className="mt-5 block">
        <span className="label">Line on the card</span>
        <input className="field" value={line} onChange={(e) => setLine(e.target.value)} maxLength={48} placeholder="e.g. Happy birthday, Liz" />
      </label>
      <label className="mt-4 block">
        <span className="label">Your message</span>
        <textarea className="field min-h-[150px] resize-none text-[15px] leading-relaxed" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1200} />
        <span className="mt-1.5 block text-xs text-slate-500">The ASTARiNUS link is added at the end.</span>
      </label>
      <button onClick={() => void send()} disabled={busy || !message.trim()} className="btn-primary mt-5 flex w-full items-center justify-center gap-2">
        <IconShare width={17} height={17} /> {busy ? "Preparing…" : "Send"}
      </button>
    </Panel>
  );
}
