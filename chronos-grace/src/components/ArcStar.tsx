import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Pt = { x: number; y: number };
interface Spark { x: number; y: number; born: number; size: number; phase: number }

/**
 * A shooting star on a gentle curve: it rises, eases in and slows as it
 * arrives, with a long tapering tail that sheds a few twinkling sparkles.
 * With `ring`, a soft ring of light ripples out where it lands.
 */
export function ArcStar({ from, to, bow = 0.32, ms = 2400, ring = false, bethlehem = false, onArrive, onDone }: {
  from: Pt; to: Pt;
  /** Christmas: the head is the four-pointed Bethlehem star. */
  bethlehem?: boolean;
  /** How far the path bows sideways, as a share of its length (negative bows the other way). */
  bow?: number;
  ms?: number;
  ring?: boolean;
  onArrive?: () => void;
  onDone: () => void;
}) {
  const [, setFrame] = useState(0);
  const t0 = useRef(performance.now());
  const arrived = useRef<number | null>(null);
  const sparks = useRef<Spark[]>([]);
  const lastSpark = useRef(0);
  const cb = useRef({ onArrive, onDone });
  cb.current = { onArrive, onDone };

  const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
  const ctrl = { x: (from.x + to.x) / 2 - (dy / len) * len * bow, y: (from.y + to.y) / 2 + (dx / len) * len * bow };
  const at = (s: number): Pt => {
    const u = 1 - s;
    return { x: u * u * from.x + 2 * u * s * ctrl.x + s * s * to.x, y: u * u * from.y + 2 * u * s * ctrl.y + s * s * to.y };
  };
  // Eases in, then slows right down as it settles.
  const ease = (t: number) => { const s = t * t * (3 - 2 * t); return 1 - Math.pow(1 - s, 1.7); };

  const AFTER = ring ? 1500 : 900; // ripple and sparkles fading after arrival
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const now = performance.now();
      const t = Math.min(1, (now - t0.current) / ms);
      if (t < 1 && now - lastSpark.current > 85) {
        lastSpark.current = now;
        const p = at(Math.max(0, ease(t) - 0.03));
        sparks.current.push({ x: p.x + (Math.random() - 0.5) * 10, y: p.y + (Math.random() - 0.5) * 10, born: now, size: 5 + Math.random() * 6, phase: Math.random() * 6 });
      }
      sparks.current = sparks.current.filter((s) => now - s.born < 1100);
      if (t >= 1 && arrived.current === null) { arrived.current = now; cb.current.onArrive?.(); }
      if (arrived.current !== null && now - arrived.current > AFTER) { cb.current.onDone(); return; }
      setFrame((f) => f + 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const now = performance.now();
  const t = Math.min(1, (now - t0.current) / ms);
  const e = ease(t);
  const head = at(e);
  const fadeIn = Math.min(1, t / 0.12);
  const flying = arrived.current === null;
  // The tail: the last stretch of the path behind the head, thinning and fading.
  const TAIL = 0.3, N = 22;
  const segs = flying ? Array.from({ length: N }, (_, i) => {
    const a = Math.max(0, e - TAIL * (1 - i / N)), b = Math.max(0, e - TAIL * (1 - (i + 1) / N));
    const p = at(a), q = at(b), k = (i + 1) / N;
    return { p, q, w: 0.6 + 3.2 * k, o: 0.85 * k * k * fadeIn };
  }) : [];
  const since = arrived.current === null ? -1 : now - arrived.current;

  return createPortal(
    <svg aria-hidden className="pointer-events-none fixed inset-0 z-30 h-full w-full">
      <defs>
        <radialGradient id="arcstar-head">
          <stop offset="0" stopColor="#FFFDF3" />
          <stop offset="0.25" stopColor="#FFE7B0" stopOpacity="0.95" />
          <stop offset="0.6" stopColor="#F5B041" stopOpacity="0.35" />
          <stop offset="1" stopColor="#F5B041" stopOpacity="0" />
        </radialGradient>
      </defs>
      {segs.map((s, i) => (
        <line key={i} x1={s.p.x} y1={s.p.y} x2={s.q.x} y2={s.q.y} stroke="#FFDFA0" strokeWidth={s.w} strokeOpacity={s.o} strokeLinecap="round" />
      ))}
      {sparks.current.map((s, i) => {
        const age = (now - s.born) / 1100;
        const tw = 0.55 + 0.45 * Math.sin(s.phase + age * 14);
        const o = (1 - age) * tw * 0.9, r = s.size * (1 - age * 0.5) / 2;
        return (
          <g key={i} transform={`translate(${s.x} ${s.y})`} opacity={o}>
            <line x1={-r} y1={0} x2={r} y2={0} stroke="#FFF3D6" strokeWidth={1} strokeLinecap="round" />
            <line x1={0} y1={-r} x2={0} y2={r} stroke="#FFF3D6" strokeWidth={1} strokeLinecap="round" />
          </g>
        );
      })}
      {flying && <circle cx={head.x} cy={head.y} r={16 * (0.4 + 0.6 * fadeIn) * (t > 0.85 ? 1 - (t - 0.85) * 2.5 : 1)} fill="url(#arcstar-head)" opacity={fadeIn} />}
      {flying && bethlehem && (() => {
        const r = 13 * (0.5 + 0.5 * fadeIn) * (t > 0.88 ? 1 - (t - 0.88) * 3 : 1), b = r * 0.16;
        return <path transform={`translate(${head.x} ${head.y})`} opacity={fadeIn} fill="#FFF6DE"
          d={`M0 ${-r * 1.25} Q${b} ${-b} ${r} 0 Q${b} ${b} 0 ${r * 1.7} Q${-b} ${b} ${-r} 0 Q${-b} ${-b} 0 ${-r * 1.25}Z`} />;
      })()}
      {ring && since >= 0 && [0, 260].map((d) => {
        const k = Math.max(0, Math.min(1, (since - d) / 1200));
        if (k <= 0 || k >= 1) return null;
        const ek = 1 - Math.pow(1 - k, 3);
        return <circle key={d} cx={to.x} cy={to.y} r={10 + 70 * ek} fill="none" stroke="#FFD58A" strokeWidth={2 * (1 - k) + 0.5} strokeOpacity={0.8 * (1 - k)} />;
      })}
    </svg>,
    document.body,
  );
}

/** Where the Bible tab's icon is on screen, if the tab bar is showing. */
export function bibleIconPos(): Pt | null {
  const el = document.querySelector('[data-tab-icon="bible"]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}
