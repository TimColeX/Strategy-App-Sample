import { useEffect, useId, useRef, useState } from "react";
import { formatPercent, getProgress, streak, summary } from "../../lib/bibleProgress";

/**
 * The reading star: a small glossy star that grows with your reading.
 * Asleep before the first chapter; then warmer colour, a wider smile and a livelier bounce
 * at 10, 100 and 500 chapters. After a few days away it droops and looks a little sad
 * (it never goes back to sleep). It blinks every few seconds. Design: docs/mockups/bible-star-*.
 * Tap it (where `tappable`) for a little reaction: a wink, a spin, giggle hops or a shy blush.
 * Late at night (10 pm – 5 am) it wears a nightcap, gets drowsy, yawns and dozes off.
 * Big moments (a whole book, a new stage, every 100 chapters) get a somersault and gold confetti.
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

export type Reaction = "wink" | "spin" | "giggle" | "blush" | "stir";
const REACTIONS: Reaction[] = ["wink", "spin", "giggle", "blush"];
const REACT_MS: Record<Reaction, number> = { wink: 1500, spin: 1100, giggle: 1500, blush: 2200, stir: 700 };

/** 10 pm to 5 am, on the phone's clock. */
export const isNight = (d = new Date()) => d.getHours() >= 22 || d.getHours() < 5;
function useNight() {
  const [night, setNight] = useState(isNight);
  useEffect(() => { const i = setInterval(() => setNight(isNight()), 60_000); return () => clearInterval(i); }, []);
  return night;
}
/** At night: drowsy, then a yawn, then a doze with closed eyes, round again (about 16 s). */
type Doze = "drowsy" | "yawn" | "dozing";
function useDoze(on: boolean): Doze {
  const [doze, setDoze] = useState<Doze>("drowsy");
  useEffect(() => {
    if (!on) { setDoze("drowsy"); return; }
    let t: ReturnType<typeof setTimeout>;
    const run = (d: Doze) => { setDoze(d); t = setTimeout(() => run(d === "drowsy" ? "yawn" : d === "yawn" ? "dozing" : "drowsy"), d === "drowsy" ? 7000 : d === "yawn" ? 1800 : 6000); };
    t = setTimeout(() => run("yawn"), 2500);
    return () => clearTimeout(t);
  }, [on]);
  return doze;
}

const POINTS = (() => {
  const p: string[] = [];
  for (let i = 0; i < 10; i++) { const a = ((-90 + i * 36) * Math.PI) / 180, r = i % 2 ? 17.5 : 30; p.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(56 + r * Math.sin(a)).toFixed(2)}`); }
  return p.join(" ");
})();

export function ReadingStar({ chapters, size, jump = 0, still = false, tappable = false, flip = false, greet = false }: {
  chapters: number; size: number; /** Change this number to make it jump for joy. */ jump?: number; still?: boolean;
  /** Tapping it plays a little reaction. */ tappable?: boolean;
  /** The jump is a full somersault (big moments). */ flip?: boolean;
  /** Plays a reaction when it first appears. */ greet?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const level = starLevel(chapters);
  const asleep = chapters <= 0;
  const sad = !asleep && missedYou(chapters);
  const [blink, setBlink] = useState(false);
  const [jumping, setJumping] = useState(false);
  const [react, setReact] = useState<Reaction | null>(null);
  const last = useRef<Reaction | null>(null);
  const reactTimer = useRef<ReturnType<typeof setTimeout>>();
  const night = useNight() && !asleep;
  const doze = useDoze(night && !still);

  const play = (r?: Reaction) => {
    const pick = r ?? (asleep ? "stir" : REACTIONS.filter((x) => x !== last.current)[Math.floor(Math.random() * 3)]);
    last.current = pick;
    clearTimeout(reactTimer.current);
    setReact(null);
    requestAnimationFrame(() => setReact(pick));
    reactTimer.current = setTimeout(() => setReact(null), REACT_MS[pick]);
  };
  useEffect(() => () => clearTimeout(reactTimer.current), []);
  useEffect(() => {
    if (!greet) return;
    const t = setTimeout(() => play(), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [greet]);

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
    const t = setTimeout(() => setJumping(false), flip ? 1500 : 1100);
    return () => clearTimeout(t);
  }, [jump, flip]);

  const show = sad ? Math.min(level, 1.6) : level;
  const light = colour(show, 0), dark = colour(show, 1);
  const hop = asleep || sad || still ? 0 : [0, 2.5, 5, 8][Math.round(level)] ?? 8;
  const period = level >= 2.5 ? 0.8 : level >= 1.5 ? 0.95 : 1.2;
  const mood = sad ? -0.7 : asleep ? 0 : 0.35 + 0.65 * Math.min(1, (level - 0.5) / 2.5); // mouth curve
  const open = !sad && level >= 2.6; // the big open smile
  const cheeks = sad ? 0.15 : Math.max(0, Math.min(1, (level - 1.3) / 1.2));
  const mw = 5 + Math.abs(mood) * 5, md = mood * 4;
  const ink = "#3A2A12";
  // What the face does now: a reaction wins, then the night's doze.
  const face: Reaction | Doze | null = react && react !== "stir" ? react : night && !sad ? doze : null;
  const happyEyes = face === "giggle";
  const eyeY = face === "blush" ? 2 : 0;
  const drowsy = face === "drowsy";
  const showCheeks = face === "blush" ? 1 : face === "giggle" || face === "wink" ? Math.max(cheeks, 0.7) : cheeks;
  const bigSmile = face === "wink" || face === "giggle" || face === "spin";
  const arc = (x: number, up: boolean) => <path key={x} d={up ? `M${x - 3.6} 54 q3.6 -4 7.2 0` : `M${x - 3.6} 52 q3.6 3 7.2 0`} stroke={ink} strokeWidth="1.7" fill="none" strokeLinecap="round" />;
  const onTap = tappable ? (e: React.MouseEvent) => { e.stopPropagation(); play(); } : undefined;

  return (
    <svg className={`rs ${jumping ? (flip ? "rs-flip" : "rs-jump") : ""} ${asleep ? "rs-asleep" : ""} ${sad ? "rs-sad" : ""} ${night ? "rs-night" : ""} ${react ? `rs-r-${react}` : ""} ${tappable ? "rs-tap" : ""}`}
      width={size} height={size * 1.1} viewBox="0 0 100 110" aria-hidden={!tappable} role={tappable ? "button" : undefined} aria-label={tappable ? "Tap the star" : undefined}
      onClick={onTap} style={{ ["--hop" as string]: `${-hop}px`, ["--period" as string]: `${period}s` }}>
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
      {night && doze === "dozing" && !react && (
        <g className="rs-zzz" fill="#9A9A96" fontFamily="Inter, sans-serif" fontWeight="800">
          <text x="16" y="30" fontSize="9">z</text><text x="9" y="20" fontSize="11">z</text><text x="2" y="8" fontSize="13">z</text>
        </g>
      )}
      <g className="rs-react">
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
            {happyEyes || face === "dozing" ? (
              <g>{[39, 61].map((x) => arc(x, happyEyes))}</g>
            ) : face === "yawn" ? (
              <g stroke={ink} strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M36 50 L41.5 52.5 L36 55" /><path d="M64 50 L58.5 52.5 L64 55" />
              </g>
            ) : (
              <g className={`rs-eyes ${blink ? "shut" : ""}`}>
                {[39, 61].map((x) => face === "wink" && x === 61 ? arc(x, true) : (
                  <g key={x}>
                    <rect x={x - 2.4} y={(sad ? 51.5 : drowsy ? 52 : 49) + eyeY} width="4.8" height={sad ? 6 : drowsy ? 5 : 10} rx="2.4" fill={ink} />
                    {!drowsy && <circle cx={x + 0.8} cy={(sad ? 53 : 51.4) + eyeY * 1.4} r="1" fill="#fff" />}
                  </g>
                ))}
              </g>
            )}
            {sad && <path d="M34 46.5 L42.5 44.5 M66 46.5 L57.5 44.5" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />}
            {showCheeks > 0 && [31, 69].map((x) => <ellipse key={x} cx={x} cy="60" rx={face === "blush" ? 5 : 4} ry={face === "blush" ? 3 : 2.3} fill="#F08A70" opacity={showCheeks * (face === "blush" ? 0.95 : 0.75)} />)}
            {face === "yawn"
              ? <g className="rs-yawn"><ellipse cx="50" cy="65" rx="4" ry="5" fill={ink} /><ellipse cx="50" cy="67.5" rx="2.4" ry="1.7" fill="#E86A6A" /></g>
              : face === "blush" || drowsy || face === "dozing"
              ? <path d={face === "blush" ? "M46.5 63.5 Q50 65.5 53.5 63.5" : "M46 63.5 Q50 65 54 63.5"} stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />
              : open || bigSmile
              ? <path d={`M${50 - Math.max(mw, 8)} 62 Q50 63.5 ${50 + Math.max(mw, 8)} 62 Q50 ${62 + Math.max(md, 3.4) * 2.6} ${50 - Math.max(mw, 8)} 62Z`} fill={ink} stroke={ink} strokeWidth="1.2" strokeLinejoin="round" />
              : <path d={`M${50 - mw} 63 Q50 ${63 + md * 2} ${50 + mw} 63`} stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />}
          </>
        )}
        {night && (
          <g className="rs-cap">
            <path d="M37.6 26 Q44 6 58 3.6 Q74 3.6 78.4 20 Q66 9.6 62 26Z" fill="#7C8794" />
            <path d="M44 15 Q54 9.6 64 10.4" stroke="#A9B2BC" strokeWidth="2" fill="none" strokeLinecap="round" />
            <rect x="35.2" y="22.8" width="29.6" height="6" rx="3" fill="#F2F2F0" />
            <circle cx="79.2" cy="21.6" r="3.6" fill="#F2F2F0" />
          </g>
        )}
      </g>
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
        <ReadingStar chapters={chapters} size={170} tappable greet />
        <h2 className="bs-gift-h">{sad ? "Missed you" : stage.name}</h2>
        <p className="bs-gift-p">{line}</p>
        <div className="rs-bar"><i style={{ width: `${Math.round(Math.max(0.02, within) * 100)}%` }} /></div>
        <div className="rs-stats">
          <div><b>{run}</b><span>{run === 1 ? "day in a row" : "days in a row"}</span></div>
          <div><b>{todayCount}</b><span>today</span></div>
          <div><b>{formatPercent(j.percent)}</b><span>of the Bible</span></div>
        </div>
        <p className="bs-small">Tap the star. It grows as you read: Waking, Glad at 100 chapters, Shining at 500.</p>
      </div>
    </div>
  );
}

/** On the last card, the moment a chapter counts: the star jumps for joy. */
export function ChapterDone({ title, chapters, before, next, book, onNext, onClose }: {
  title: string; chapters: number; before: number; next: string | null;
  /** The book's name when this chapter finished the whole book. */ book?: string | null;
  onNext: () => void; onClose: () => void;
}) {
  const stage = stageOf(chapters), was = stageOf(before);
  const up = stage !== was;
  const hundred = chapters > 0 && chapters % 100 === 0;
  const big = !!book || up || hundred;
  const i = STAGES.indexOf(stage), nxt = STAGES[i + 1];
  const within = nxt ? (chapters - stage.from) / (nxt.from - stage.from) : 1;
  return (
    <div className="rs-done" role="status" onClick={onClose}>
      {big && <Confetti />}
      <div className="rs-done-in" onClick={(e) => e.stopPropagation()}>
        <ReadingStar chapters={chapters} size={170} jump={1} flip={big} tappable />
        <h2 className="rs-done-h">{book ? `${book}, finished` : `${title}, read`}</h2>
        <p className="bs-gift-p">
          {up ? `Your star is now ${stage.name}! ` : hundred && !book ? `${chapters} chapters! ` : ""}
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

/** Gold and grey little stars bursting up and falling, for big moments only. */
function Confetti() {
  const pieces = useRef(Array.from({ length: 60 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 140 + Math.random() * 220;
    return {
      i, x: Math.cos(a) * v, y: Math.sin(a) * v, r: 6 + Math.random() * 9, d: Math.random() * 0.2,
      spin: (Math.random() - 0.5) * 900, c: ["#F5B041", "#E2C585", "#DFA43A", "#FCE29C", "#B9B9B4"][i % 5],
    };
  })).current;
  return (
    <div className="rs-confetti" aria-hidden>
      {pieces.map((p) => (
        <svg key={p.i} viewBox="-10 -10 20 20" width={p.r * 2} height={p.r * 2}
          style={{ ["--x" as string]: `${p.x}px`, ["--y" as string]: `${p.y}px`, ["--s" as string]: `${p.spin}deg`, animationDelay: `${0.35 + p.d}s` }}>
          <polygon points="0,-10 2.6,-3.6 9.5,-3.1 4.2,1.4 5.9,8.1 0,4.4 -5.9,8.1 -4.2,1.4 -9.5,-3.1 -2.6,-3.6" fill={p.c} />
        </svg>
      ))}
    </div>
  );
}
