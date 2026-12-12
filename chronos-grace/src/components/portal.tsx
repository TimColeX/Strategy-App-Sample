import type { ReactNode } from "react";
import qrcode from "qrcode-generator";

/** Shared pieces of the admin and church portals. */

export type BarItem<K extends string> = { key: K; label: string; icon: ReactNode; badge?: number };

/** Bottom tab bar on phones; a centred bar on wider screens. */
export function BottomBar<K extends string>({ items, value, onChange }: { items: BarItem<K>[]; value: K; onChange: (k: K) => void }) {
  return (
    <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-md items-stretch justify-around rounded-[22px] border border-white/[0.08] bg-[#151a28]/95 p-1.5 shadow-[0_10px_40px_rgba(0,0,0,.5)] backdrop-blur">
        {items.map((it) => (
          <button key={it.key} onClick={() => onChange(it.key)} aria-current={value === it.key ? "page" : undefined}
            className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 text-[10.5px] ${value === it.key ? "bg-white/[0.06] text-gold" : "text-slate-500"}`}>
            <span aria-hidden className="grid h-5 place-items-center">{it.icon}</span>
            <span className="truncate">{it.label}</span>
            {it.badge ? <span className="absolute right-[22%] top-0.5 rounded-full bg-gold px-1 text-[9.5px] font-semibold leading-[14px] text-[#14110a]">{it.badge}</span> : null}
          </button>
        ))}
      </div>
    </nav>
  );
}

const ic = (d: ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
export const I = {
  chart: ic(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  church: ic(<path d="M12 2v4M10 4h4M6 21V11l6-5 6 5v10M3 21h18M10 21v-4a2 2 0 0 1 4 0v4" />),
  pen: ic(<path d="M4 20h4L19 9l-4-4L4 16z" />),
  heart: ic(<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />),
  more: ic(<><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>),
  home: ic(<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />),
  qr: ic(<><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></>),
  gear: ic(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>),
};

/** A QR code as crisp SVG squares (made on this device; nothing is sent anywhere). */
export function Qr({ text, size = 168, label }: { text: string; size?: number; label: string }) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const cells: string[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) cells.push(`M${c} ${r}h1v1h-1z`);
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`-2 -2 ${n + 4} ${n + 4}`} shapeRendering="crispEdges" className="rounded-xl bg-[#FFF8E7]">
      <path d={cells.join("")} fill="#0a0e19" />
    </svg>
  );
}

/** Small coloured status label. */
export function Pill({ tone, children }: { tone: "green" | "blue" | "amber" | "grey" | "red"; children: ReactNode }) {
  const c = { green: "bg-emerald-500/15 text-emerald-300", blue: "bg-sky-400/15 text-sky-300", amber: "bg-amber/20 text-amber", grey: "bg-white/[0.07] text-slate-400", red: "bg-red-500/15 text-red-300" }[tone];
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${c}`}>{children}</span>;
}

/** Copy text, falling back to the share sheet. Returns how it went. */
export async function copyOrShare(text: string, title?: string): Promise<"copied" | "shared" | "failed"> {
  try { await navigator.clipboard.writeText(text); return "copied"; } catch { /* fall through */ }
  try { if (navigator.share) { await navigator.share({ title, text }); return "shared"; } } catch { /* cancelled */ }
  return "failed";
}
