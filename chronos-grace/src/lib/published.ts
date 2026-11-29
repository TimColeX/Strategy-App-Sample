import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { BlessingSlot } from "./admin";

/** Approved admin content for a day: scheduled verse, announcements, extra blessing lines. */
export interface Published {
  versePick: { ref: string; translation: "kjv" | "web" | "bsb"; credit: string | null } | null;
  announcements: { id: string; title: string; body: string; ref: string | null; credit: string | null }[];
  blessingLines: { id: string; slot: BlessingSlot; text: string }[];
}
const EMPTY: Published = { versePick: null, announcements: [], blessingLines: [] };
const KEY = "chronos-grace:published";

type Row = { id: string; kind: string; payload: Record<string, string>; credit: string | null };

export function usePublished(dayISO: string): Published {
  const [data, setData] = useState<Published>(() => {
    try { const c = JSON.parse(localStorage.getItem(KEY) ?? "null"); return c?.day === dayISO ? c.data : EMPTY; } catch { return EMPTY; }
  });
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.rpc("published_content", { p_day: dayISO }).then(({ data: rows, error }) => {
      if (!alive || error || !rows) return;
      const r = rows as Row[];
      const vp = r.find((x) => x.kind === "verse_pick");
      const next: Published = {
        versePick: vp ? { ref: vp.payload.ref, translation: vp.payload.translation === "web" || vp.payload.translation === "bsb" ? vp.payload.translation : "kjv", credit: vp.credit } : null,
        announcements: r.filter((x) => x.kind === "announcement").map((x) => ({ id: x.id, title: x.payload.title, body: x.payload.body ?? "", ref: x.payload.ref || null, credit: x.credit })),
        blessingLines: r.filter((x) => x.kind === "blessing_line").map((x) => ({ id: x.id, slot: x.payload.slot as BlessingSlot, text: x.payload.text })),
      };
      setData(next);
      try { localStorage.setItem(KEY, JSON.stringify({ day: dayISO, data: next })); } catch { /* ignore */ }
    });
    return () => { alive = false; };
  }, [dayISO]);
  return data;
}
