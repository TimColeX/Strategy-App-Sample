import { APP_NAME } from "../lib/brand";
import { isIOS } from "../lib/push";

/**
 * The Church group in the Circle: invite your church to read together, and,
 * while the group is empty, a link to churches nearby on the phone's own maps
 * app. No location ever reaches aSTARinUS: the maps app asks for it itself.
 */
const SITE = "https://astarinus.com";

async function shareWithChurch() {
  const text = `Our church could read the Bible together on ${APP_NAME} ✨ Every day you read, your star turns gold. One chapter a day.\n${SITE}`;
  if ("share" in navigator) {
    try { await navigator.share({ text }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

/** Apple Maps on iPhone and iPad, Google Maps everywhere else. */
function nearbyChurches() {
  return isIOS()
    ? { label: "Apple Maps", href: "https://maps.apple.com/?q=church" }
    : { label: "Google Maps", href: "https://www.google.com/maps/search/?api=1&query=churches%20near%20me" };
}

/** Shown when no one is in the Church group yet. */
export function ChurchEmpty() {
  const maps = nearbyChurches();
  return (
    <div className="space-y-3 pb-2">
      <div className="rounded-[24px] border border-gold/20 bg-gradient-to-b from-gold/[0.08] to-gold/[0.03] p-[18px]">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[#E8C98A]">✦ Read together</p>
        <p className="mt-2 font-serif text-[22px] leading-tight text-star">Invite your church</p>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">Share {APP_NAME} with your pastor or church group, and read the Bible together.</p>
        <button onClick={() => void shareWithChurch()} className="btn-primary mt-3.5 w-full">Share with my church</button>
      </div>
      <a href={maps.href} target="_blank" rel="noopener noreferrer"
        className="flex items-center gap-3 rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-3.5 py-3 text-[14px] text-slate-200 active:opacity-80">
        <span aria-hidden className="grid h-[34px] w-[34px] flex-none place-items-center rounded-xl bg-white/[0.06]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E8C98A" strokeWidth="1.8"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
        </span>
        <span className="leading-snug">Looking for a church near you?<br /><span className="text-[13px] text-[#F5C46A]">Find one on {maps.label} ↗</span></span>
      </a>
    </div>
  );
}

/** Under the Church group's list, once it has people in it. */
export function ChurchInviteLine() {
  return (
    <button onClick={() => void shareWithChurch()}
      className="mt-5 w-full rounded-2xl border border-dashed border-gold/35 py-3 text-[14px] text-[#F5C46A] active:opacity-80">
      ✦ Invite the rest of your church ›
    </button>
  );
}
