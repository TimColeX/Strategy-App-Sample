import { APP_NAME } from "../lib/brand";
import { GROUPS, type CircleGroup } from "../lib/circleGroups";
import { isIOS } from "../lib/push";

/**
 * Inviting from each Circle group. Family and Friends use the personal Circle
 * invite (each person gets their own link and joins your Circle); Church and
 * Work share the app with a short message. While Church is empty there's also
 * a link to churches nearby on the phone's own maps app: no location ever
 * reaches aSTARinUS, the maps app asks for it itself.
 */
const SITE = "https://astarinus.com";

const MESSAGES = {
  church: `Our church could read the Bible together on ${APP_NAME} ✨ Every day you read, your star turns gold. One chapter a day.\n${SITE}`,
  work: `I've been using ${APP_NAME}: every day of your life as a star, and a chapter of the Bible a day if you like. Thought you might enjoy it ✨\n${SITE}`,
  everyone: `I'm reading the Bible a chapter a day on ${APP_NAME} ✨ Every day you read, your star turns gold. Join me!\n${SITE}`,
};

/** Festive days: from 20 to 31 December the app is shared with the Christmas greeting page; in New Year week with a New Year line. */
function festiveMessage(now = new Date()): string | null {
  const m = now.getMonth() + 1, d = now.getDate();
  if (m === 12 && d >= 20) return `Merry Christmas! 🌟 Here's a Christmas greeting for you, and ${APP_NAME}, where every day of your life is a star:\n${SITE}/christmas/`;
  if (m === 1 && d <= 7) return `Happy New Year! ✨ I'm starting the year on ${APP_NAME}: every day of your life as a star, and a chapter of the Bible a day if you like. Join me!\n${SITE}`;
  return null;
}

/** Send someone the app itself (no Circle invite): Profile's "Share aSTARinUS", and Church and Work groups. */
export function shareApp(kind: "church" | "work" | "everyone" = "everyone") { return share((kind === "everyone" && festiveMessage()) || MESSAGES[kind]); }

/** Christmas: the phone's share options with a greeting link signed with the person's first name. */
export function sendChristmasGreeting(name: string) {
  const first = name.trim().split(/\s+/)[0]?.slice(0, 30) ?? "";
  const link = `${SITE}/christmas/${first ? `?from=${encodeURIComponent(first)}` : ""}`;
  return share(`${first ? `${first} sent you a Christmas greeting 🌟` : "A Christmas greeting for you 🌟"}\n${link}`);
}

/** The phone's own share options (the person picks the app); with none, the message is copied. */
async function share(text: string): Promise<"shared" | "cancelled" | "copied" | "failed"> {
  if ("share" in navigator) {
    try { await navigator.share({ text }); return "shared"; } catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  try { await navigator.clipboard.writeText(text); return "copied"; } catch { return "failed"; }
}

/** Apple Maps on iPhone and iPad, Google Maps everywhere else. */
function nearbyChurches() {
  return isIOS()
    ? { label: "Apple Maps", href: "https://maps.apple.com/?q=church" }
    : { label: "Google Maps", href: "https://www.google.com/maps/search/?api=1&query=churches%20near%20me" };
}

const CARDS: Partial<Record<CircleGroup, { kicker: string; title: string; body: string; button: string }>> = {
  family: { kicker: "✦ Read together", title: "Invite your family", body: "Each one gets a private link to add their birthday. See each other's stars and read the Bible together.", button: "Invite my family" },
  friends: { kicker: "✦ Read together", title: "Invite your friends", body: "Each one gets a private link to add their birthday. Celebrate each other's days and read the Bible together.", button: "Invite my friends" },
  church: { kicker: "✦ Read together", title: "Invite your church", body: `Share ${APP_NAME} with your pastor or church group, and read the Bible together.`, button: "Share with my church" },
  work: { kicker: "✦ Share", title: "Share with a colleague", body: `Know someone at work who'd enjoy a chapter a day? Share ${APP_NAME} with them.`, button: "Share with a colleague" },
};

/** Family and Friends open the personal invite; Church and Work share the app. */
function act(group: CircleGroup | "everyone", invite?: () => void) {
  if ((group === "family" || group === "friends" || group === "everyone") && invite) return invite();
  void share(group === "church" ? MESSAGES.church : group === "work" ? MESSAGES.work : MESSAGES.everyone);
}

/** Below "No one in … yet." while a group is empty. */
export function GroupEmpty({ group, onInvite }: { group: CircleGroup; onInvite?: () => void }) {
  const c = CARDS[group];
  if (!c) return null;
  const maps = group === "church" ? nearbyChurches() : null;
  return (
    <div className="space-y-3 pb-2">
      <div className="rounded-[24px] border border-gold/20 bg-gradient-to-b from-gold/[0.08] to-gold/[0.03] p-[18px]">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[#E8C98A]">{c.kicker}</p>
        <p className="mt-2 font-serif text-[22px] leading-tight text-star">{c.title}</p>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">{c.body}</p>
        <button onClick={() => act(group, onInvite)} className="btn-primary mt-3.5 w-full">{c.button}</button>
      </div>
      {maps && (
        <a href={maps.href} target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-3.5 py-3 text-[14px] text-slate-200 active:opacity-80">
          <span aria-hidden className="grid h-[34px] w-[34px] flex-none place-items-center rounded-xl bg-white/[0.06]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E8C98A" strokeWidth="1.8"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
          </span>
          <span className="leading-snug">Looking for a church near you?<br /><span className="text-[13px] text-[#F5C46A]">Find one on {maps.label} ↗</span></span>
        </a>
      )}
    </div>
  );
}

/** Under a group's list once it has people (or under Everyone). */
/**
 * Below a group's list: "+ Invite to Family", opening the invite with that group
 * already chosen. (Everyone has none: the + button covers it.)
 */
export function GroupInviteLine({ group, onInvite }: { group: CircleGroup; onInvite?: () => void }) {
  const label = group === "other" ? null : GROUPS.find((g) => g.key === group)?.label;
  if (!label) return null;
  // Church and Work: a whole group chat may want the app itself, not one person's invite.
  const also = group === "church" ? "Share with your church group" : group === "work" ? "Share with a colleague" : null;
  return (
    <>
      <button onClick={() => (onInvite ? onInvite() : act(group))}
        className="mt-5 w-full rounded-2xl border border-dashed border-gold/35 py-3 text-[14px] text-[#F5C46A] active:opacity-80">
        + Invite to {label}
      </button>
      {also && onInvite && (
        <button onClick={() => void shareApp(group as "church" | "work")} className="mt-2 w-full py-2 text-center text-[13px] text-slate-400 active:opacity-80">
          or {also.toLowerCase()} ›
        </button>
      )}
    </>
  );
}
