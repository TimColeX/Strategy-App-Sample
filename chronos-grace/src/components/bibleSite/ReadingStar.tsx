import { useEffect, useId, useState } from "react";
import { formatPercent, getProgress, streak, summary } from "../../lib/bibleProgress";

/**
 * The reading star: a small glossy star that grows with your reading.
 * Asleep before the first chapter; then warmer colour, a wider smile and a livelier bounce
 * at 10, 100 and 500 chapters. After a few days away it droops and looks a little sad
 * (it never goes back to sleep). It blinks every few seconds. Design: docs/mockups/bible-star-*.
 */

export const STAGES = [
  { name: "Asleep", from: 0 },
  { name: "Waking", from: 1 },
  { name: "Glad", from: 100 },
  { name: "Shining", from: 500 },
] as const;

/** 0 = asleep … 3 = shining, smoothly in between, from the number of chapters read. */
export function starLevel(chapters: number) {
  if (chapters <= 0) return 0;
  if (chapters <= 10) return 0.5 + 0.5 * (chapters / 10);
  if (chapters <= 100) return 1 + (chapters - 10) / 90;
  if (chapters <= 500) return 2 + (chapters - 100) / 400;
  return 3;
}
export const stageOf = (chapters: number) => [...STAGES].reverse().find((s) => chapters >= s.from)!;

const DAY = 86_400_000;
/** Three or more days since a chapter was last finished. */
export function missedYou(chapters: number, now = Date.now()) {
  const days = getProgress().days;
  if (!chapters || !days.length) return false;
  const last = new Date(`${[...days].sort().pop()}T12:00:00`).getTime();
  return now - last >= 3 * DAY;
}

const COLS: [string, string][] = [["#EFEFED", "#B9B9B4"], ["#FCF2D2", "#E2C585"], ["#FCE29C", "#DFA43A"], ["#FFE18A", "#E68F22"]];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`; };
const colour = (level: number, k: 0 | 1) => { const i = Math.min(2, Math.floor(level)); return mix(COLS[i][k], COLS[i + 1][k], level - i); };

const POINTS = (() => {
  const p: string[] = [];
  for (let i = 0; i < 10; i++) { const a = ((-90 + i * 36) * Math.PI) / 180, r = i % 2 ? 17.5 : 30; p.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(56 + r * Math.sin(a)).toFixed(2)}`); }
  return p.join(" ");
})();

export function ReadingStar({ chapters, size, jump = 0, still = false }: {
  chapters: number; size: number; /** Change this number to make it jump for joy. */ jump?: number; still?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const level = starLevel(chapters);
  const asleep = chapters <= 0;
  const sad = !asleep && missedYou(chapters);
  const [blink, setBlink] = useState(false);
  const [jumping, setJumping] = useState(false);

  // A blink every 4–7 seconds.
  useEffect(() => {
    if (asleep) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => { t = setTimeout(() => { setBlink(true); t = setTimeout(() => { setBlink(false); next(); }, 140); }, 4000 + Math.random() * 3000); };
    next();
    return () => clearTimeout(t);
  }, [asleep]);

  useEffect(() => {
    if (!jump) return;
    setJumping(true);
    const t = setTimeout(() => setJumping(false), 1100);
    return () => clearTimeout(t);
  }, [jump]);

  const show = sad ? Math.min(level, 1.6) : level;
  const light = colour(show, 0), dark = colour(show, 1);
  const hop = asleep || sad || still ? 0 : [0, 2.5, 5, 8][Math.round(level)] ?? 8;
  const period = level >= 2.5 ? 0.8 : level >= 1.5 ? 0.95 : 1.2;
  const mood = sad ? -0.7 : asleep ? 0 : 0.35 + 0.65 * Math.min(1, (level - 0.5) / 2.5); // mouth curve
  const open = !sad && level >= 2.6; // the big open smile
  const cheeks = sad ? 0.15 : Math.max(0, Math.min(1, (level - 1.3) / 1.2));
  const mw = 5 + Math.abs(mood) * 5, md = mood * 4;
  const ink = "#3A2A12";

  return (
    <svg className={`rs ${jumping ? "rs-jump" : ""} ${asleep ? "rs-asleep" : ""} ${sad ? "rs-sad" : ""}`} width={size} height={size * 1.1} viewBox="0 0 100 110" aria-hidden
      style={{ ["--hop" as string]: `${-hop}px`, ["--period" as string]: `${period}s` }}>
      <defs>
        <radialGradient id={`g${id}`} cx=".38" cy=".3" r=".85"><stop offset="0" stopColor={light} /><stop offset="1" stopColor={dark} /></radialGradient>
      </defs>
      <ellipse className="rs-shadow" cx="50" cy="101" rx="26" ry="3.2" fill="#000" opacity=".12" />
      {level > 2.5 && !sad && (
        <g className="rs-sparkles" fill="#F5B041">
          <path d="M88 20 l1.8 4.6 4.6 1.8 -4.6 1.8 -1.8 4.6 -1.8 -4.6 -4.6 -1.8 4.6 -1.8z" />
          <path d="M11 34 l1.3 3.4 3.4 1.3 -3.4 1.3 -1.3 3.4 -1.3 -3.4 -3.4 -1.3 3.4 -1.3z" />
        </g>
      )}
      <g className={`rs-body ${hop ? "rs-hop" : ""}`}>
        <polygon points={POINTS} fill={`url(#g${id})`} stroke={`url(#g${id})`} strokeWidth="13" strokeLinejoin="round" />
        {sad && <polygon points={POINTS} fill="#9a9a96" stroke="#9a9a96" strokeWidth="13" strokeLinejoin="round" opacity=".25" />}
        <ellipse cx="42" cy="41" rx={2 + level * 1.2} ry={1.3 + level * 0.7} fill="#fff" opacity={sad ? 0.4 : 0.55 + 0.15 * level} transform="rotate(-25 42 41)" />
        {asleep ? (
          <g stroke={ink} strokeWidth="1.7" fill="none" strokeLinecap="round">
            <path d="M35 53 q4 3 8 0 M57 53 q4 3 8 0" /><path d="M46 63 h8" />
          </g>
        ) : (
          <>
            <g className={`rs-eyes ${blink ? "shut" : ""}`}>
              {[39, 61].map((x) => (
                <g key={x}>
                  <rect x={x - 2.4} y={sad ? 51.5 : 49} width="4.8" height={sad ? 6 : 10} rx="2.4" fill={ink} />
                  <circle cx={x + 0.8} cy={sad ? 53 : 51.4} r="1" fill="#fff" />
                </g>
              ))}
            </g>
            {sad && <path d="M34 46.5 L42.5 44.5 M66 46.5 L57.5 44.5" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />}
            {cheeks > 0 && [31, 69].map((x) => <ellipse key={x} cx={x} cy="60" rx="4" ry="2.3" fill="#F08A70" opacity={cheeks * 0.75} />)}
            {open
              ? <path d={`M${50 - mw} 62 Q50 63.5 ${50 + mw} 62 Q50 ${62 + md * 2.6} ${50 - mw} 62Z`} fill={ink} stroke={ink} strokeWidth="1.2" strokeLinejoin="round" />
              : <path d={`M${50 - mw} 63 Q50 ${63 + md * 2} ${50 + mw} 63`} stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />}
          </>
        )}
      </g>
    </svg>
  );
}

/** The sheet the corner star opens: the big star and how far you've come. */
export function StarSheet({ chapters, onClose }: { chapters: number; onClose: () => void }) {
  const stage = stageOf(chapters);
  const i = STAGES.indexOf(stage);
  const next = STAGES[i + 1];
  const sad = missedYou(chapters);
  const j = summary();
  const today = new Date().toDateString();
  const todayCount = Object.values(getProgress().done).filter((p) => [p.r, p.l].some((t) => t && new Date(t).toDateString() === today)).length;
  const run = streak().current;
  const toNext = next ? next.from - chapters : 0;
  const within = next ? (chapters - stage.from) / (next.from - stage.from) : 1;
  const line = chapters === 0 ? "Read a chapter to wake it."
    : sad ? `${chapters} ${chapters === 1 ? "chapter" : "chapters"} · It missed you. Read a chapter to cheer it up.`
    : next ? `${chapters} ${chapters === 1 ? "chapter" : "chapters"} · ${toNext} more to ${next.name}`
    : `${chapters} chapters · As bright as it gets`;
  return (
    <div className="bs-dim" onClick={onClose}>
      <div className="bs-gift bs-starsheet" role="dialog" aria-label="Your reading star" onClick={(e) => e.stopPropagation()}>
        <div className="bs-grab" />
        <button className="bs-x rs-x" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 16 16"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
        <ReadingStar chapters={chapters} size={170} />
        <h2 className="bs-gift-h">{sad ? "Missed you" : stage.name}</h2>
        <p className="bs-gift-p">{line}</p>
        <div className="rs-bar"><i style={{ width: `${Math.round(Math.max(0.02, within) * 100)}%` }} /></div>
        <div className="rs-stats">
          <div><b>{run}</b><span>{run === 1 ? "day in a row" : "days in a row"}</span></div>
          <div><b>{todayCount}</b><span>today</span></div>
          <div><b>{formatPercent(j.percent)}</b><span>of the Bible</span></div>
        </div>
        <p className="bs-small">It grows as you read: Waking, Glad at 100 chapters, Shining at 500.</p>
      </div>
    </div>
  );
}

/** On the last card, the moment a chapter counts: the star jumps for joy. */
export function ChapterDone({ title, chapters, before, next, onNext, onClose }: {
  title: string; chapters: number; before: number; next: string | null; onNext: () => void; onClose: () => void;
}) {
  const stage = stageOf(chapters), was = stageOf(before);
  const up = stage !== was;
  const i = STAGES.indexOf(stage), nxt = STAGES[i + 1];
  const within = nxt ? (chapters - stage.from) / (nxt.from - stage.from) : 1;
  return (
    <div className="rs-done" role="status" onClick={onClose}>
      <div className="rs-done-in" onClick={(e) => e.stopPropagation()}>
        <ReadingStar chapters={chapters} size={170} jump={1} />
        <h2 className="rs-done-h">{title}, read</h2>
        <p className="bs-gift-p">
          {up ? `Your star is now ${stage.name}! ` : ""}
          {chapters} {chapters === 1 ? "chapter" : "chapters"}{nxt ? ` · ${nxt.from - chapters} more to ${nxt.name}` : ""}
        </p>
        <div className="rs-bar"><i style={{ width: `${Math.round(Math.max(0.02, within) * 100)}%` }} /></div>
        <div className="rs-done-acts">
          {next && <button className="bs-next" onClick={onNext}>Next · {next} ›</button>}
          <button className="bs-lab bs-g" onClick={onClose}>Stay here</button>
        </div>
      </div>
    </div>
  );
}
