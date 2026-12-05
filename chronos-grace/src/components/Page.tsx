import { APP_NAME } from "../lib/brand";
import type { ReactNode } from "react";

/** A full-screen tab page over the blurred star sky, scrolling above the tab bar. */
export function Page({ title, eyebrow, children, actions, badge, subtitle }: { title: ReactNode; subtitle?: ReactNode; eyebrow?: string; children: ReactNode; actions?: ReactNode; badge?: ReactNode }) {
  return (
    <section className="tab-page absolute inset-0 z-20 overflow-y-auto overscroll-contain">
      <div className="mx-auto w-full max-w-xl px-5 pb-[calc(var(--tabbar)+1.5rem)] pt-[max(1.25rem,var(--sat))]">
        {badge && <div className="mt-2 flex justify-end">{badge}</div>}
        <header className="mb-6 mt-4 flex items-end justify-between gap-3">
          <div>
            {eyebrow && <p className={`text-[11px] font-medium tracking-[0.3em] text-gold/80 ${eyebrow === APP_NAME ? "" : "uppercase"}`}>{eyebrow}</p>}
            <h1 className="mt-1 flex items-center gap-2.5 font-serif text-[34px] leading-tight text-star">{title}</h1>
            {subtitle}
          </div>
          {actions}
        </header>
        {children}
      </div>
    </section>
  );
}
