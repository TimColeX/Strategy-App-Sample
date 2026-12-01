import { useState } from "react";
import { motion } from "framer-motion";
import { APP_NAME } from "../lib/brand";
import { Mark } from "./icons";

export type NotifyPromptKind =
  | { kind: "reminders"; name: string }
  | { kind: "install"; after: "reminders" | "morning" }
  | { kind: "morning"; mornings: number; sample: { title: string; body: string } };

const TIMES = ["06:30", "07:00", "07:30", "08:00"];
const label12 = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`; };

function Sample({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-3 grid grid-cols-[30px_1fr] items-start gap-2.5 rounded-2xl bg-white/[0.06] px-3 py-2.5">
      <span className="grid h-[30px] w-[30px] place-items-center rounded-lg border border-gold/30 bg-[#0b0f1c]"><Mark width={14} height={14} /></span>
      <span className="min-w-0"><span className="block text-[12px] font-semibold text-white">{title}</span><span className="block text-[12px] leading-snug text-slate-300">{body}</span></span>
    </div>
  );
}

/**
 * A notification prompt, shown as a sheet over the app: our own card first,
 * so the phone's "Allow notifications?" box only appears once someone has
 * chosen to turn reminders on.
 */
export function NotifyPrompt({ prompt, onYes, onLater }: {
  prompt: NotifyPromptKind;
  /** Turn on (with the chosen morning time for the morning verse). */
  onYes: (time?: string) => Promise<void> | void;
  onLater: () => void;
}) {
  const [time, setTime] = useState("07:00");
  const [other, setOther] = useState(false);
  const [busy, setBusy] = useState(false);
  const yes = async () => { setBusy(true); try { await onYes(time); } finally { setBusy(false); } };

  return (
    <>
      <motion.button aria-label="Not now" onClick={onLater} className="fixed inset-0 z-[60] cursor-default bg-[#04060c]/55 backdrop-blur-[6px]"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div role="dialog" aria-modal="true" aria-labelledby="notify-title"
        className="fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-[61] mx-auto max-w-md rounded-[28px] border border-gold/20 bg-[rgba(14,18,32,0.96)] px-5 pb-4 pt-5 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}>
        {prompt.kind === "reminders" && (
          <>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold/[0.12] text-xl text-gold" aria-hidden>🔔</span>
            <h2 id="notify-title" className="mt-3.5 font-serif text-[26px] leading-tight text-star">Never miss {prompt.name}'s day</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-slate-300">We'll remind you the evening before {prompt.name}'s birthday and milestone days, so you can send a blessing on time.</p>
            <Sample title={APP_NAME} body={`${prompt.name}'s birthday is tomorrow. Send a blessing on the day.`} />
            <button onClick={() => void yes()} disabled={busy} className="btn-primary mt-4 w-full">{busy ? "Turning on…" : "Turn on reminders"}</button>
          </>
        )}

        {prompt.kind === "install" && (
          <>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold/[0.12]" aria-hidden><Mark width={20} height={20} /></span>
            <h2 id="notify-title" className="mt-3.5 font-serif text-[26px] leading-tight text-star">Put {APP_NAME} on your Home Screen</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-slate-300">
              It opens like an app, full screen, and lets us send your {prompt.after === "morning" ? "morning verse" : "reminders"}. It takes ten seconds.
            </p>
            <ol className="mt-3 space-y-2.5 text-[14px] text-slate-200">
              {[<>Tap <Key>⬆︎ Share</Key> in Safari's toolbar</>, <>Choose <Key>＋ Add to Home Screen</Key></>, <>Open {APP_NAME} from the new icon</>].map((t, i) => (
                <li key={i} className="grid grid-cols-[26px_1fr] items-center gap-2.5">
                  <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-gold/[0.14] text-[12px] font-semibold text-gold">{i + 1}</span><span>{t}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-[12px] text-slate-500">We'll ask about {prompt.after === "morning" ? "the morning verse" : "reminders"} once you open it from the icon.</p>
          </>
        )}

        {prompt.kind === "morning" && (
          <>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold/[0.12] text-xl text-gold" aria-hidden>☀︎</span>
            <h2 id="notify-title" className="mt-3.5 font-serif text-[26px] leading-tight text-star">Start each day with a verse?</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-slate-300">
              You've opened {APP_NAME} {prompt.mornings === 1 ? "one morning" : `${["", "", "two", "three", "four", "five", "six", "seven"][prompt.mornings] ?? prompt.mornings} mornings`} this week. Want today's verse sent to you each morning?
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Morning time">
              {TIMES.map((t) => (
                <button key={t} role="radio" aria-checked={!other && time === t} onClick={() => { setOther(false); setTime(t); }}
                  className={`rounded-full border px-3 py-1.5 text-[13px] ${!other && time === t ? "border-gold/60 bg-gold/[0.12] text-star" : "border-white/15 text-slate-300"}`}>{label12(t)}</button>
              ))}
              {other
                ? <input type="time" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} aria-label="Choose a time"
                    className="rounded-full border border-gold/60 bg-gold/[0.12] px-3 py-1 text-[16px] text-star [color-scheme:dark]" />
                : <button onClick={() => setOther(true)} className="rounded-full border border-white/15 px-3 py-1.5 text-[13px] text-slate-300">Other…</button>}
            </div>
            <Sample title={prompt.sample.title} body={prompt.sample.body} />
            <button onClick={() => void yes()} disabled={busy} className="btn-primary mt-4 w-full">{busy ? "Turning on…" : `Yes, at ${label12(time)}`}</button>
          </>
        )}

        <button onClick={onLater} className="mt-1 w-full py-3 text-[14px] text-slate-400">{prompt.kind === "install" ? "Maybe later" : prompt.kind === "morning" ? "No thanks" : "Not now"}</button>
      </motion.div>
    </>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return <span className="mx-0.5 inline-flex items-center rounded-lg border border-white/20 px-1.5 py-px text-[12.5px]">{children}</span>;
}
