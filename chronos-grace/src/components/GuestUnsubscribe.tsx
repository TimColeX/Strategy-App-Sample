import { useEffect, useState } from "react";
import { unsubscribe } from "../lib/account";
import { APP_NAME } from "../lib/brand";
import { Wordmark } from "./Wordmark";
import { Mark } from "./icons";

const NAMES: Record<string, string> = {
  milestone: "milestone emails", circle: "Circle emails", weekly: "the Sunday letter", missyou: "“we miss you” notes", all: "all emails",
};

/** The one-tap unsubscribe link at the foot of every email. No sign-in needed. */
export function GuestUnsubscribe({ token, kind }: { token: string; kind: string }) {
  const [state, setState] = useState<"working" | "done" | "error">("working");
  const k = NAMES[kind] ? kind : "all";
  const run = (which: string) => unsubscribe(token, which).then((who) => setState(who ? "done" : "error")).catch(() => setState("error"));
  const [what, setWhat] = useState(k);
  useEffect(() => { void run(k); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return (
    <main className="grid min-h-[100dvh] place-items-center bg-obsidian px-6 text-center text-slate-100">
      <div className="max-w-sm">
        <div className="flex items-center justify-center gap-2"><Mark /><Wordmark className="text-[12px] tracking-[0.3em]" /></div>
        {state === "working" && <p className="mt-10 text-slate-400">One moment…</p>}
        {state === "done" && (
          <>
            <h1 className="mt-10 font-serif text-[32px] leading-tight text-star">You won't get {NAMES[what]} any more.</h1>
            <p className="mt-3 text-slate-400">You can turn emails back on any time in {APP_NAME}, under You.</p>
            {what !== "all" && <button onClick={() => { setWhat("all"); void run("all"); }} className="btn-ghost mt-6 w-full">Stop all {APP_NAME} emails</button>}
            <a href={location.pathname} className="btn-primary mt-3 block">Open {APP_NAME}</a>
          </>
        )}
        {state === "error" && <h1 className="mt-10 font-serif text-[28px] leading-tight text-star">This link isn't valid any more.</h1>}
      </div>
    </main>
  );
}
