import type { ReactNode } from "react";
import { journeyPercent, lastReadLabel, readThisWeek, weekLights, type CircleJourney } from "../lib/readTogether";
import { fmt } from "../lib/dates";
import { APP_NAME, SHARE_SIGNOFF } from "../lib/brand";

/**
 * Read Together, in the Circle: rings around the people you read with, this
 * week's lights, the one-time question, and the notes you can send. Everything
 * is sent from your own phone's share sheet (no server cost).
 */

const twin = "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] transition active:scale-[0.98]";
const primary = `${twin} bg-gold font-semibold text-[#0B0F1C]`;
const ghost = `${twin} border border-white/[0.14] text-slate-200`;
const VERSE = "“Thy word is a lamp unto my feet, and a light unto my path.” Psalm 119:105";

/** A thin gold ring around an avatar: the fuller, the further through the Bible. */
export function JourneyRing({ size, journey, children }: { size: number; journey?: CircleJourney; children: ReactNode }) {
  if (!journey?.joined || journey.percent == null) return <>{children}</>;
  const s = size + 8, r = s / 2 - 1.5, c = 2 * Math.PI * r;
  const glow = readThisWeek(journey.recent);
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: s, height: s }}>
      <svg width={s} height={s} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="2.2" />
        <circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke="#F5B041" strokeWidth="2.2" strokeLinecap="round"
          strokeDasharray={`${(c * Math.max(1.5, journey.percent)) / 100} ${c}`} style={glow ? { filter: "drop-shadow(0 0 3px rgba(245,176,65,0.7))" } : undefined} />
      </svg>
      {children}
    </span>
  );
}

/** The small line under a name in the list: "Bible 62% · Read this week". */
export function JourneyLine({ journey }: { journey?: CircleJourney }) {
  if (!journey?.joined || journey.percent == null) return null;
  const week = readThisWeek(journey.recent);
  return (
    <span className="mt-1 flex items-center gap-1.5 text-[12px] text-[#FFE7B8]">
      {week && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold shadow-[0_0_8px_#F5B041]" />}
      Bible {journeyPercent(journey.percent)}{week && " · Read this week"}
    </span>
  );
}

/** "3 of your Circle were in the Word this week". */
export function WeekInWord({ names }: { names: string[] }) {
  if (!names.length) return null;
  const list = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return (
    <div className="mb-4 rounded-3xl border border-gold/25 bg-gold/[0.06] p-4">
      <p className="text-[14.5px] text-star"><b className="font-semibold text-gold">{names.length === 1 ? names[0] : `${names.length} of your Circle`}</b> {names.length === 1 ? "was" : "were"} in the Word this week</p>
      {names.length > 1 && <p className="mt-0.5 text-[12.5px] text-slate-400">{list}. Keep going together.</p>}
    </div>
  );
}

/** Asked once, on the Circle tab, when someone is in your Circle and you in theirs. */
export function ReadTogetherAsk({ names, busy, onYes, onLater }: { names: string[]; busy: boolean; onYes: () => void; onLater: () => void }) {
  const who = names.length <= 3 ? names.join(names.length === 2 ? " and " : ", ").replace(/, ([^,]*)$/, " and $1") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} others`;
  return (
    <div className="mb-4 rounded-3xl border border-gold/30 bg-[#111829] p-4">
      <p className="font-serif text-[19px] text-star">Read together?</p>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">{who} {names.length === 1 ? "is" : "are"} in your Circle, and you're in theirs. Share how far you've read, and see theirs when they share too.</p>
      <ul className="mt-3 space-y-1 text-[13px] text-slate-300">
        <li><span className="text-gold">✓</span>&nbsp; How far through the Bible you are</li>
        <li><span className="text-gold">✓</span>&nbsp; Which days you read this week</li>
        <li className="text-slate-400"><span className="text-slate-500">✕</span>&nbsp; Which chapters, highlights or notes</li>
      </ul>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={onYes} disabled={busy} className={primary}>{busy ? "One moment…" : "Share my journey"}</button>
        <button onClick={onLater} className={ghost}>Not now</button>
      </div>
    </div>
  );
}

/** Just turned on: who you're reading with now. */
export function TogetherJoined({ people, waiting, avatar, onDone }: {
  people: { name: string; journey: CircleJourney }[]; waiting: string[]; avatar: (name: string, size: number) => ReactNode; onDone: () => void;
}) {
  return (
    <div className="pb-2 text-center">
      <p className="font-serif text-[26px] text-star">You're reading together</p>
      <p className="mx-auto mt-2 max-w-[22rem] text-[14px] leading-relaxed text-slate-400">Your Circle will see your journey grow as you read or listen. When they read, you'll see theirs here.</p>
      {people.length > 0 && (
        <div className="mt-6 flex flex-wrap justify-center gap-4">
          {people.map((p) => (
            <div key={p.name} className="text-center text-[12px] text-slate-300">
              <div className="mx-auto mb-1.5 w-fit"><JourneyRing size={48} journey={p.journey}>{avatar(p.name, 48)}</JourneyRing></div>
              {p.name}<br /><span className="text-[#FFE7B8]">{journeyPercent(p.journey.percent)}</span>
            </div>
          ))}
        </div>
      )}
      {waiting.length > 0 && <p className="mt-5 text-[13px] text-slate-400">{waiting.join(", ")} {waiting.length === 1 ? "hasn't" : "haven't"} turned it on yet. You can invite them from their card.</p>}
      <button onClick={onDone} className={`${primary} mt-6`}>See my Circle</button>
      <p className="mt-3 text-[12px] text-slate-500">Nothing is posted or announced. Turn it off any time in Profile → Settings.</p>
    </div>
  );
}

/** On a person's card: their journey, or a way to read together. */
export function PersonJourney({ name, journey, on, busy, onTurnOn }: {
  name: string; journey?: CircleJourney; on: boolean; busy: boolean; onTurnOn: () => void;
}) {
  if (!journey) return null; // not mutual: Read Together doesn't apply
  if (!on) {
    return (
      <div className="rounded-3xl border border-dashed border-gold/30 p-4">
        <p className="text-[13.5px] leading-relaxed text-slate-300"><b className="font-semibold text-star">Read together with {name}?</b> Turn on Read Together to see how far you've each read.</p>
        <button onClick={onTurnOn} disabled={busy} className={`${primary} mt-3`}>{busy ? "One moment…" : "Turn on Read Together"}</button>
      </div>
    );
  }
  if (!journey.joined || journey.percent == null) {
    return (
      <div className="space-y-3">
        <div className="rounded-3xl border border-dashed border-gold/30 p-4">
          <p className="text-[13.5px] leading-relaxed text-slate-300"><b className="font-semibold text-star">{name} hasn't joined Read Together yet.</b> Send a note and a verse; {name} can turn it on in the app.</p>
        </div>
        <button onClick={() => void shareText(`${name}, I'm reading the Bible on ${APP_NAME}. Read with me? Turn on Read Together in the Circle tab, and we'll see each other's journey.\n\n${VERSE}\n\n${SHARE_SIGNOFF}`)} className={primary}>Invite {name} to read with you</button>
      </div>
    );
  }
  const s = 96, r = 43, c = 2 * Math.PI * r;
  const lights = weekLights(journey.recent);
  const last = lastReadLabel(journey.recent);
  return (
    <div className="space-y-3">
      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-4">
        <p className="text-[11px] uppercase tracking-[0.24em] text-slate-400">Bible journey</p>
        <div className="mt-3 flex items-center gap-5">
          <span className="relative grid shrink-0 place-items-center" style={{ width: s, height: s }}>
            <svg width={s} height={s} className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
              <circle cx={s / 2} cy={s / 2} r={r} fill="none" stroke="#F5B041" strokeWidth="6" strokeLinecap="round"
                strokeDasharray={`${(c * Math.max(1, journey.percent)) / 100} ${c}`} style={{ filter: "drop-shadow(0 0 6px rgba(245,176,65,0.5))" }} />
            </svg>
            <span className="text-center"><b className="block font-serif text-[26px] font-medium leading-none text-star">{journeyPercent(journey.percent)}</b><span className="text-[10.5px] text-slate-400">of the Bible</span></span>
          </span>
          <div className="space-y-1 text-[13.5px] text-slate-300">
            <p><span className="text-slate-400">Chapters</span> {fmt(journey.chapters ?? 0)} of 1,189</p>
            <p><span className="text-slate-400">Days in the Word</span> {fmt(journey.days_total ?? 0)}</p>
            {last && <p><span className="text-slate-400">Last read</span> {last.toLowerCase() === "today" || last.toLowerCase() === "yesterday" ? last.toLowerCase() : last}</p>}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5" aria-label="Days read this week">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
            <div key={i} className="text-center text-[10.5px] text-slate-500">
              <span className={`mx-auto mb-1 block h-6 w-6 rounded-full ${lights[i] ? "bg-[radial-gradient(circle,#FFE7B8_0%,#F5B041_70%)] shadow-[0_0_10px_rgba(245,176,65,0.5)]" : "border border-white/[0.12]"}`} />{d}
            </div>
          ))}
        </div>
      </div>
      <button onClick={() => void shareText(`${name}, I see you're ${journeyPercent(journey.percent)} of the way through the Bible. Keep going! 🙏\n\n${VERSE}\n\n${SHARE_SIGNOFF}`)} className={primary}>Encourage {name}</button>
    </div>
  );
}

async function shareText(text: string) {
  if ("share" in navigator) {
    try { await navigator.share({ text }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}
