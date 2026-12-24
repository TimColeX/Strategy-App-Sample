import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** Little gold stars drifting down over the sky for a few seconds (Christmas Day). */
export function GoldSnow({ ms = 7000, onDone }: { ms?: number; onDone: () => void }) {
  const [, setFrame] = useState(0);
  const t0 = useRef(performance.now());
  const flakes = useRef(Array.from({ length: 46 }, () => ({
    x: Math.random(), v: 0.1 + Math.random() * 0.12, ph: Math.random() * 6.28, r: 3 + Math.random() * 4.5, o: 0.45 + Math.random() * 0.5, spin: (Math.random() - 0.5) * 2, start: -Math.random() * 0.5,
  })));
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (performance.now() - t0.current > ms) { done.current(); return; }
      setFrame((f) => f + 1); raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ms]);
  const sec = (performance.now() - t0.current) / 1000;
  const W = window.innerWidth, H = window.innerHeight;
  const fade = Math.min(1, sec / 0.8) * Math.min(1, (ms / 1000 - sec) / 1.2);
  const pts = (r: number) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; return `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`; }).join(" ");
  return createPortal(
    <svg aria-hidden className="pointer-events-none fixed inset-0 z-30 h-full w-full">
      {flakes.current.map((f, i) => {
        const y = (f.start + sec * f.v) * H;
        if (y < -20 || y > H + 20) return null;
        const x = f.x * W + Math.sin(sec * 0.9 + f.ph) * 14;
        return <polygon key={i} points={pts(f.r)} fill="#F5B041" opacity={f.o * fade} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((sec * f.spin + f.ph) * 57).toFixed(0)})`} />;
      })}
    </svg>,
    document.body,
  );
}
