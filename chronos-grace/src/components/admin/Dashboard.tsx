import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { loadCountries, loadDashboard, loadInstall, loadSongStats, type Dashboard as Data, type InstallStats, type SongStats, type AdminChurch, loadChurches } from "../../lib/admin";

/**
 * Admin dashboard: eight headline measures and their charts, plus a health
 * check. Chart colours were checked for colour-blind separation and contrast
 * on this surface: gold = this period / the main series, blue = a second
 * series, grey = past periods. Status colours always come with an icon and a word.
 */
const GOLD = "#D28E05", BLUE = "#4F8FEA", GRAY = "#444c63", GRID = "#262d40", AXIS = "#3a4257", SURFACE = "#111624";
const EMAIL_CAP = 90, DB_CAP = 500 * 1024 * 1024;

const fmt = (n: number) => n.toLocaleString("en-GB");
const day = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
/** Axis top with four round steps, so every tick is a whole number. */
const niceMax = (v: number) => {
  if (v <= 4) return 4;
  const raw = v / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
  const c = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => k >= m && Number.isInteger(k * p)) ?? 10;
  return c * p * 4;
};
/** Rounded data end, square at the baseline. */
const bar = (x: number, top: number, w: number, base: number) => {
  const r = Math.min(4, Math.max(0, base - top), w / 2);
  return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`;
};

export function Dashboard({ onChurches }: { onChurches?: () => void }) {
  const [churches, setChurches] = useState<AdminChurch[] | null>(null);
  // Phones get the headline numbers first; the charts are one tap away.
  const [charts, setCharts] = useState(() => typeof window !== "undefined" && window.innerWidth >= 768);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState<7 | 30>(7);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [countries, setCountries] = useState<Record<number, { country: string | null; people: number }[]>>({});
  const [install, setInstall] = useState<Record<number, InstallStats>>({});
  const [installErr, setInstallErr] = useState(false);
  const [songs, setSongs] = useState<Record<number, SongStats>>({});
  const [songsErr, setSongsErr] = useState(false);
  const load = () => {
    void Promise.all([7, 30].map((n) => loadInstall(n).then((r) => [n, r] as const))).then((all) => { setInstall(Object.fromEntries(all)); setInstallErr(false); }).catch(() => setInstallErr(true));
    void Promise.all([7, 30].map((n) => loadSongStats(n).then((r) => [n, r] as const))).then((all) => { setSongs(Object.fromEntries(all)); setSongsErr(false); }).catch(() => setSongsErr(true));
    void Promise.all([7, 30].map((n) => loadCountries(n).then((r) => [n, r] as const))).then((all) => setCountries(Object.fromEntries(all))).catch(() => setCountries({}));
    loadChurches().then(setChurches).catch(() => setChurches([]));
    return loadDashboard().then((d) => { setData(d); setLoadedAt(new Date()); setError(""); }).catch(() => setError("Couldn't load the dashboard. Check your connection and try again."));
  };
  useEffect(() => { void load(); }, []);

  if (error) return <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-slate-300">{error} <button onClick={() => void load()} className="ml-2 text-gold">Try again</button></p>;
  if (!data) return <div className="grid gap-3 sm:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/[0.04]" />)}</div>;

  const d = data, w = period === 7;
  const sharesNow = w ? d.shares_7 : d.shares_30, sharesTotal = Object.values(sharesNow).reduce((a, b) => a + b, 0);
  const sharesPrev = w ? d.shares_prev_7 : d.shares_prev_30;
  const back = d.back_by_week.length > 1 ? d.back_by_week[d.back_by_week.length - 2] : null; // last full week's new people
  const startedRecently = d.counting_since && (Date.parse(d.today) - Date.parse(d.counting_since)) / 86400000 < 30;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="font-serif text-[32px] leading-none text-star">Dashboard</h1>
        <span className="text-xs text-slate-500">{loadedAt ? `Updated ${loadedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""} · <button onClick={() => void load()} className="text-gold">Refresh</button></span>
        <div role="group" aria-label="Period" className="ml-auto inline-flex rounded-full border border-white/10 bg-[#111624] p-[3px]">
          {([7, 30] as const).map((p) => (
            <button key={p} onClick={() => setPeriod(p)} aria-pressed={period === p}
              className={`rounded-full px-3 py-1.5 text-[12.5px] ${period === p ? "bg-[#161c2d] text-slate-100" : "text-slate-400"}`}>{p === 7 ? "Last 7 days" : "Last 30 days"}</button>
          ))}
        </div>
      </div>
      {startedRecently && (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-[13px] text-slate-400">
          Counting started on {day(d.counting_since!)}. Charts fill in from then; earlier days show as zero. “People” counts devices until email sign-up is on.
        </p>
      )}

      <section aria-label="Headline numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Total people" value={fmt(d.total_people)} note={`+${fmt(w ? d.new_this_week : d.new_30)} in ${period} days`}
          trend={d.new_by_week.map((_, i) => d.new_by_week.slice(0, i + 1).reduce((a, x) => a + x[1], 0))} />
        <Tile label={`New people · ${period} days`} value={fmt(w ? d.new_this_week : d.new_30)} delta={change(w ? d.new_this_week : d.new_30, w ? d.new_prev_week : d.new_prev_30)}
          note={`vs ${fmt(w ? d.new_prev_week : d.new_prev_30)} before`} trend={d.new_by_week.map((x) => x[1])} />
        <Tile label="Active today" value={fmt(d.active_today)} sub={` · ${fmt(w ? d.active_7 : d.active_30)} in ${period} days`}
          delta={change(d.active_today, d.active_week_ago)} note={`vs ${fmt(d.active_week_ago)} a week ago`} trend={d.active_by_day.slice(-14).map((x) => x[1])} />
        <Tile label="Coming back" value={back ? `${pct(back[2], back[1])}` : "–"} unit={back ? "%" : ""}
          note={back ? `${back[2]} of ${back[1]} new last week` : "Not enough data yet"} trend={d.back_by_week.map((x) => pct(x[2], x[1]))} />
        <Tile label={`Blessings played · ${period} days`} value={fmt(w ? d.blessings_7 : d.blessings_30)} delta={change(w ? d.blessings_7 : d.blessings_30, w ? d.blessings_prev_7 : d.blessings_prev_30)}
          note={`vs ${fmt(w ? d.blessings_prev_7 : d.blessings_prev_30)} before`} trend={d.blessings_by_day.map((x) => x[1])} />
        <Tile label={`Shares · ${period} days`} value={fmt(sharesTotal)} delta={change(sharesTotal, sharesPrev)} note={`vs ${fmt(sharesPrev)} before`} />
      </section>

      <ChurchesCard churches={churches} onOpen={onChurches} />

      <button onClick={() => setCharts(!charts)} aria-expanded={charts}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left">
        <span className="text-[14px] text-slate-100">{charts ? "Hide charts" : "More charts"}</span>
        <span className="min-w-0 truncate text-[12px] text-slate-500">{charts ? "▴" : "Active per day, songs, shares, countries, installs, invites, health ▾"}</span>
      </button>

      {charts && <div className="grid gap-4 md:grid-cols-2">
        <Card title="Active people per day" what="People who opened aSTARinUS each day, last 30 days" wide>
          <LineChart points={d.active_by_day} unit="active" />
        </Card>
        <Card title="New people per week" what="First opens each week, last 12 weeks · this week in gold">
          <Columns points={d.new_by_week.map(([wk, n]) => [day(wk), n])} unit="new people" first="Week of" every={3} />
        </Card>
        <Card title="Coming back" what="Of each week's new people, the share who opened again within 7 days">
          <Columns points={d.back_by_week.map(([wk, n, b]) => [day(wk), pct(b, n), `${b} of ${n}`])} unit="came back" first="Joined week of" percent color={BLUE} />
        </Card>
        <Card title="Blessings played per day" what="Daily blessings started, last 14 days · today in gold">
          <Columns points={d.blessings_by_day.map(([x, n]) => [day(x), n])} unit="blessings" first="Day" every={3} />
        </Card>
        <Card title="Song listeners per day" what="People who played a song for 30 seconds or more, in the app's Songs tab or on the Songs page, last 14 days · today in gold">
          <SongDays s={songs[period] ?? songs[7]} failed={songsErr} />
        </Card>
        <Card title={`Songs · last ${period} days`} what="Plays of 30 seconds or more for each song, and how many different people played it">
          <SongTotals s={songs[period]} failed={songsErr} />
        </Card>
        <Card title={`Shares · last ${period} days`} what="What people shared to WhatsApp and other apps">
          <HBars rows={[["Day cards", sharesNow.day_card ?? 0], ["Verse cards", sharesNow.verse_card ?? 0], ["Sent to someone", sharesNow.sent_to_someone ?? 0]]} />
        </Card>
        <Card title={`People by country · last ${period} days`} what="Where people opened aSTARinUS, by their connection's country. Someone who travelled counts in each country.">
          <Countries rows={countries[period]} />
        </Card>
        <Card title={`Add to Home Screen · last ${period} days`} what="Phones at each step of installing, and how many of the period's people opened aSTARinUS from the Home Screen icon">
          <Install s={install[period]} failed={installErr} />
        </Card>
        <Card title="Circle invites" what="Invites sent and accepted per week, last 8 weeks">
          <Grouped points={d.invites_by_week} />
        </Card>
        <Card title="Health check" what="Things that could stop the app working or start costing money">
          <Health h={d.health} />
        </Card>
      </div>}
    </div>
  );
}

function change(now: number, before: number) {
  if (!before) return now ? { text: "new", up: true } : null;
  const p = Math.round(((now - before) / before) * 100);
  return { text: `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p)}%`, up: p >= 0 };
}

function Tile({ label, value, unit, sub, delta, note, trend }: { label: string; value: string; unit?: string; sub?: string; delta?: { text: string; up: boolean } | null; note?: string; trend?: number[] }) {
  return (
    <div className="min-w-0 rounded-2xl border border-[#262d40] bg-[#111624] px-4 pb-3 pt-3.5">
      <p className="text-[12.5px] text-slate-400">{label}</p>
      <p className="mt-1 text-[28px] font-semibold tabular-nums tracking-tight">{value}{unit && <span className="text-sm font-medium text-slate-400">{unit}</span>}{sub && <span className="text-[13px] font-medium text-slate-400">{sub}</span>}</p>
      <p className="mt-0.5 text-xs tabular-nums text-slate-400">{delta && <b className={`mr-1 font-semibold ${delta.up ? "text-[#53c556]" : "text-[#f18a59]"}`}>{delta.text}</b>}{note}</p>
      {trend && trend.length > 1 && <Spark values={trend} />}
    </div>
  );
}

function Spark({ values }: { values: number[] }) {
  const mx = Math.max(...values), mn = Math.min(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 116 + 2, 26 - ((v - mn) / (mx - mn || 1)) * 22]);
  return (
    <svg viewBox="0 0 120 30" preserveAspectRatio="none" aria-hidden className="mt-2 block h-[30px] w-full">
      <polyline points={pts.slice(0, -1).map((p) => p.join(",")).join(" ")} fill="none" stroke={GRAY} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <polyline points={pts.slice(-2).map((p) => p.join(",")).join(" ")} fill="none" stroke={GOLD} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Card({ title, what, wide, children }: { title: string; what: string; wide?: boolean; children: ReactNode }) {
  return (
    <section className={`relative min-w-0 rounded-[18px] border border-[#262d40] bg-[#111624] px-[18px] pb-3.5 pt-4 ${wide ? "md:col-span-2" : ""}`}>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <p className="mb-2.5 mt-0.5 text-[12.5px] text-slate-400">{what}</p>
      {children}
    </section>
  );
}

// --- Tooltip shared by the charts ---------------------------------------------
type Tip = { x: number; y: number; html: ReactNode } | null;
function useTip() {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [tip, setTip] = useState<Tip>(null);
  const show = (vx: number, vy: number, html: ReactNode) => {
    const s = svg.current, b = box.current;
    if (!s || !b) return;
    const r = s.getBoundingClientRect(), br = b.getBoundingClientRect(), vb = s.viewBox.baseVal;
    setTip({ x: Math.min(Math.max((vx / vb.width) * r.width + r.left - br.left, 80), br.width - 80), y: (vy / vb.height) * r.height + r.top - br.top, html });
  };
  const view = tip && (
    <div role="status" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-[10px] border border-[#3a4257] bg-[#1c2338] px-2.5 py-1.5 text-xs shadow-lg" style={{ left: tip.x, top: tip.y }}>{tip.html}</div>
  );
  return { box, svg, show, hide: () => setTip(null), view };
}
const TipText = ({ v, rest }: { v: string; rest: string }) => <><b className="font-semibold">{v}</b> <span className="text-slate-400">{rest}</span></>;

function TableView({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs text-slate-500">Show as table</summary>
      <table className="mt-1.5 w-full border-collapse text-[12.5px] tabular-nums">
        <thead><tr>{head.map((h, i) => <th key={h} className={`border-b border-[#262d40] px-1 py-1.5 font-medium text-slate-400 ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, k) => <tr key={k}>{r.map((c, i) => <td key={i} className={`border-b border-[#262d40] px-1 py-1.5 ${i ? "text-right" : ""}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </details>
  );
}

function Axis({ max, y, L, W, R, percent }: { max: number; y: (v: number) => number; L: number; W: number; R: number; percent?: boolean }) {
  return <>{[0, 1, 2, 3, 4].map((k) => { const v = (max / 4) * k; return (
    <g key={k}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={k ? GRID : AXIS} /><text x={L - 6} y={y(v) + 4} textAnchor="end" className="fill-slate-400 text-[11px]">{percent ? `${v}%` : fmt(v)}</text></g>
  ); })}</>;
}

// --- Line: one series, area wash, end label, crosshair ----------------------------
function LineChart({ points, unit }: { points: [string, number][]; unit: string }) {
  const t = useTip();
  const [hover, setHover] = useState(-1);
  const W = 1060, H = 230, L = 34, R = 40, T = 16, B = 26, n = points.length - 1;
  const max = niceMax(Math.max(1, ...points.map((p) => p[1])));
  const x = (i: number) => L + ((W - L - R) * i) / n, y = (v: number) => T + (H - T - B) * (1 - v / max);
  const line = points.map((p, i) => `${x(i)},${y(p[1])}`).join(" ");
  const pick = (e: React.PointerEvent) => {
    const r = t.svg.current!.getBoundingClientRect(), i = Math.max(0, Math.min(n, Math.round(((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * n)));
    setHover(i);
    t.show(x(i), y(points[i][1]), <TipText v={fmt(points[i][1])} rest={`${unit} · ${day(points[i][0])}`} />);
  };
  return (
    <div ref={t.box} className="relative">
      <svg ref={t.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`People ${unit} per day, last 30 days`} className="block h-auto w-full overflow-visible">
        <Axis max={max} y={y} L={L} W={W} R={R} />
        {points.map((p, i) => (i % 7 === 2 || i === n) && <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="fill-slate-400 text-[11px]">{day(p[0])}</text>)}
        <polygon points={`${x(0)},${y(0)} ${line} ${x(n)},${y(0)}`} fill={GOLD} opacity={0.1} />
        <polyline points={line} fill="none" stroke={GOLD} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(n)} cy={y(points[n][1])} r={4.5} fill={GOLD} stroke={SURFACE} strokeWidth={2} />
        <text x={x(n) + 9} y={y(points[n][1]) + 4} className="fill-slate-100 text-[11px] font-semibold">{fmt(points[n][1])}</text>
        {hover >= 0 && <><line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke={AXIS} /><circle cx={x(hover)} cy={y(points[hover][1])} r={4.5} fill={GOLD} stroke={SURFACE} strokeWidth={2} /></>}
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="transparent" onPointerMove={pick} onPointerLeave={() => { setHover(-1); t.hide(); }} />
      </svg>
      {t.view}
      <TableView head={["Day", `People ${unit}`]} rows={points.map((p) => [day(p[0]), p[1]])} />
    </div>
  );
}

// --- Churches: how many, how many follow, and the biggest -----------------------------
function ChurchesCard({ churches, onOpen }: { churches: AdminChurch[] | null; onOpen?: () => void }) {
  const followers = (churches ?? []).reduce((a, c) => a + c.followers, 0);
  const posts = (churches ?? []).reduce((a, c) => a + c.posts_7, 0);
  const top = [...(churches ?? [])].filter((c) => c.status === "active").sort((a, b) => b.followers - a.followers).slice(0, 3);
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-slate-100">Churches</h2>
        {onOpen && <button onClick={onOpen} className="text-[12.5px] text-gold">See all ›</button>}
      </div>
      {churches === null ? <div className="mt-3 h-16 animate-pulse rounded-xl bg-white/[0.03]" /> : (
        <>
          <div className="mt-2 flex gap-6">
            {[[churches.length, churches.length === 1 ? "church" : "churches"], [followers, "following"], [posts, "posts this week"]].map(([n, l]) => (
              <div key={String(l)}><span className="block font-serif text-[26px] leading-none text-star">{fmt(Number(n))}</span><span className="mt-1 block text-[11.5px] text-slate-400">{l}</span></div>
            ))}
          </div>
          {top.length > 0 && (
            <ul className="mt-3 divide-y divide-white/[0.06] text-[13px]">
              {top.map((c) => <li key={c.id} className="flex justify-between gap-3 py-2"><span className="truncate text-slate-200">{c.name}{c.city ? `, ${c.city}` : ""}</span><span className="shrink-0 text-slate-500">{fmt(c.followers)} following</span></li>)}
            </ul>
          )}
          {churches.length === 0 && <p className="mt-2 text-[12.5px] text-slate-500">No churches yet. Add one under Churches.</p>}
          <p className="mt-2 text-[11.5px] text-slate-500">Following from the app isn't switched on yet, so these show 0 for now.</p>
        </>
      )}
    </section>
  );
}

// --- Columns: one series; the last (current) column in gold, the rest grey ------------
function Columns({ points, unit, first, every = 1, percent, color }: { points: [string, number, string?][]; unit: string; first: string; every?: number; percent?: boolean; color?: string }) {
  const t = useTip();
  const W = 520, H = 210, L = 34, R = 8, T = 18, B = 26, n = points.length - 1;
  const max = percent ? Math.max(20, niceMax(Math.max(...points.map((p) => p[1])))) : niceMax(Math.max(1, ...points.map((p) => p[1])));
  const y = (v: number) => T + (H - T - B) * (1 - v / max), band = (W - L - R) / points.length, bw = Math.min(24, band - 6);
  const show = (p: [string, number, string?]) => `${percent ? `${p[1]}%` : fmt(p[1])}`;
  return (
    <div ref={t.box} className="relative">
      <svg ref={t.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${unit} by ${first.toLowerCase()}`} className="block h-auto w-full overflow-visible">
        <Axis max={max} y={y} L={L} W={W} R={R} percent={percent} />
        {points.map((p, i) => {
          const xx = L + band * i + (band - bw) / 2, last = i === n;
          const on = () => t.show(xx + bw / 2, y(p[1]), <TipText v={show(p)} rest={`${unit}${p[2] ? ` (${p[2]})` : ""} · ${p[0]}`} />);
          return (
            <g key={i}>
              {p[1] > 0 && <path d={bar(xx, y(p[1]), bw, y(0))} fill={color ?? (last ? GOLD : GRAY)} />}
              {(last || (i % every === 0 && n - i >= every)) && <text x={xx + bw / 2} y={H - 8} textAnchor="middle" className="fill-slate-400 text-[11px]">{p[0]}</text>}
              {last && <text x={xx + bw / 2} y={y(p[1]) - 6} textAnchor="middle" className="fill-slate-100 text-[11px] font-semibold">{show(p)}</text>}
              <rect x={L + band * i} y={T} width={band} height={H - T - B} fill="transparent" tabIndex={0} aria-label={`${p[0]}: ${show(p)}`}
                onPointerEnter={on} onFocus={on} onPointerLeave={t.hide} onBlur={t.hide} />
            </g>
          );
        })}
      </svg>
      {t.view}
      <TableView head={[first, unit[0].toUpperCase() + unit.slice(1)]} rows={points.map((p) => [p[0], p[2] ? `${show(p)} (${p[2]})` : show(p)])} />
    </div>
  );
}

// --- Ranked horizontal bars, one hue --------------------------------------------
function HBars({ rows, label = "Shares by kind", unit = "shares", head = ["Kind", "Shares"] }: { rows: [string, number][]; label?: string; unit?: string; head?: [string, string] }) {
  const t = useTip();
  const W = 520, rowH = 44, H = rows.length * rowH + 6, max = Math.max(1, ...rows.map((r) => r[1])), total = rows.reduce((a, r) => a + r[1], 0);
  return (
    <div ref={t.box} className="relative">
      <svg ref={t.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full overflow-visible">
        {rows.map(([name, v], i) => {
          const y0 = i * rowH, w = (v / max) * (W - 64), by = y0 + 22;
          const on = () => t.show(Math.max(w, 8) / 2, by, <TipText v={fmt(v)} rest={`${unit === "shares" ? name.toLowerCase() : name} · ${pct(v, total)}% of ${unit}`} />);
          return (
            <g key={name}>
              <text x={0} y={y0 + 14} className="fill-slate-400 text-[11px]">{name}</text>
              {v > 0 ? <path d={`M0,${by} H${w - 4} Q${w},${by} ${w},${by + 4} V${by + 10} Q${w},${by + 14} ${w - 4},${by + 14} H0 Z`} fill={BLUE} /> : <rect x={0} y={by + 6} width={2} height={2} fill={AXIS} />}
              <text x={w + 8} y={by + 11} className="fill-slate-100 text-[11px] font-semibold">{fmt(v)}</text>
              <rect x={0} y={y0} width={W} height={rowH} fill="transparent" tabIndex={0} aria-label={`${name}: ${v}`} onPointerEnter={on} onFocus={on} onPointerLeave={t.hide} onBlur={t.hide} />
            </g>
          );
        })}
      </svg>
      {t.view}
      <TableView head={head} rows={rows.map((r) => [r[0], r[1]])} />
    </div>
  );
}

// --- Songs: listeners per day, and plays by song -----------------------------------
function SongDays({ s, failed }: { s?: SongStats; failed: boolean }) {
  if (failed) return <p className="text-[13px] text-slate-400">Couldn't load song listening.</p>;
  if (!s) return <div className="h-40 animate-pulse rounded-xl bg-white/[0.03]" />;
  return <Columns points={s.by_day.map(([x, p, n]) => [day(x), p, `${n} ${n === 1 ? "play" : "plays"}`])} unit="listeners" first="Day" every={3} />;
}
function SongTotals({ s, failed }: { s?: SongStats; failed: boolean }) {
  if (failed) return <p className="text-[13px] text-slate-400">Couldn't load song listening.</p>;
  if (!s) return <div className="h-40 animate-pulse rounded-xl bg-white/[0.03]" />;
  if (!s.songs.length) return <p className="text-[13px] leading-relaxed text-slate-400">No songs played for 30 seconds yet. Counting started with the latest version of the app.</p>;
  return (
    <div>
      <p className="mb-3 text-[13px] text-slate-300"><span className="font-semibold text-slate-100">{fmt(s.people)}</span> {s.people === 1 ? "person" : "people"} · <span className="font-semibold text-slate-100">{fmt(s.plays)}</span> {s.plays === 1 ? "play" : "plays"}</p>
      <HBars rows={s.songs.map((r) => [`${r.title} · ${fmt(r.people)} ${r.people === 1 ? "person" : "people"}`, r.plays] as [string, number])} label="Plays by song" unit="plays" head={["Song", "Plays"]} />
    </div>
  );
}

// --- People by country: the top eight, then the rest folded into "Other countries" ---
const REGION = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
function Countries({ rows }: { rows?: { country: string | null; people: number }[] }) {
  if (!rows) return <div className="h-40 animate-pulse rounded-xl bg-white/[0.03]" />;
  const known = rows.filter((r) => r.country), unknown = rows.find((r) => !r.country)?.people ?? 0;
  if (!known.length) return (
    <p className="text-[13px] leading-relaxed text-slate-400">No countries yet. They appear as people open the latest version of the app{unknown ? `; ${fmt(unknown)} ${unknown === 1 ? "person" : "people"} opened an older version` : ""}.</p>
  );
  const name = (c: string) => { try { return REGION?.of(c) ?? c; } catch { return c; } };
  const top = known.slice(0, 8).map((r) => [name(r.country!), r.people] as [string, number]);
  const rest = known.slice(8).reduce((a, r) => a + r.people, 0);
  if (rest) top.push([`Other countries (${known.length - 8})`, rest]);
  return (
    <div>
      <HBars rows={top} label="People by country" unit="people" head={["Country", "People"]} />
      {unknown > 0 && <p className="mt-2 text-[12px] text-slate-500">Not counted above: {fmt(unknown)} {unknown === 1 ? "person" : "people"} on an older version (no country).</p>}
    </div>
  );
}

function Install({ s, failed }: { s?: InstallStats; failed: boolean }) {
  if (failed) return <p className="text-[13px] leading-relaxed text-slate-400">Not available yet: the database function for these numbers hasn't been set up.</p>;
  if (!s) return <div className="h-40 animate-pulse rounded-xl bg-white/[0.03]" />;
  return (
    <div>
      <p className="mb-2 text-[13px] text-slate-300"><span className="font-serif text-[22px] text-star">{pct(s.active_home, s.active)}%</span> of active people use the Home Screen icon <span className="text-slate-500">({fmt(s.active_home)} of {fmt(s.active)})</span></p>
      <HBars rows={[["Invitation shown", s.invited], ["Install tapped", s.tapped], ["Install box: yes", s.accepted], ["Install box: not now", s.dismissed], ["Installed (Android)", s.installed], ["First open from the icon", s.first_open]]} label="Add to Home Screen steps" unit="phones" head={["Step", "Phones"]} />
      <p className="mt-2 text-[12px] text-slate-500">iPhone doesn't report installs; its first open from the icon does.</p>
    </div>
  );
}

// --- Grouped columns: sent (blue) and accepted (gold) ----------------------------
function Grouped({ points }: { points: [string, number, number][] }) {
  const t = useTip();
  const W = 520, H = 200, L = 30, R = 8, T = 14, B = 26;
  const max = niceMax(Math.max(1, ...points.map((p) => p[1]))), y = (v: number) => T + (H - T - B) * (1 - v / max);
  const band = (W - L - R) / points.length, bw = Math.min(16, (band - 12) / 2);
  const sent = points.reduce((a, p) => a + p[1], 0), acc = points.reduce((a, p) => a + p[2], 0);
  return (
    <div ref={t.box} className="relative">
      <div className="mb-1.5 flex gap-3.5 text-xs text-slate-400">
        <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] align-[-1px]" style={{ background: BLUE }} />Sent</span>
        <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-[3px] align-[-1px]" style={{ background: GOLD }} />Accepted</span>
      </div>
      <svg ref={t.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Circle invites sent and accepted per week" className="block h-auto w-full overflow-visible">
        <Axis max={max} y={y} L={L} W={W} R={R} />
        {points.map(([wk, s, a], i) => {
          const cx = L + band * i + band / 2;
          const on = () => t.show(cx, y(s), <><TipText v={fmt(s)} rest="sent ·" /> <TipText v={fmt(a)} rest={`accepted · week of ${day(wk)}`} /></>);
          return (
            <g key={wk}>
              {s > 0 && <path d={bar(cx - bw - 1, y(s), bw, y(0))} fill={BLUE} />}
              {a > 0 && <path d={bar(cx + 1, y(a), bw, y(0))} fill={GOLD} />}
              {(i % 2 === 1 || i === points.length - 1) && <text x={cx} y={H - 8} textAnchor="middle" className="fill-slate-400 text-[11px]">{day(wk)}</text>}
              <rect x={L + band * i} y={T} width={band} height={H - T - B} fill="transparent" tabIndex={0} aria-label={`Week of ${day(wk)}: ${s} sent, ${a} accepted`} onPointerEnter={on} onFocus={on} onPointerLeave={t.hide} onBlur={t.hide} />
            </g>
          );
        })}
      </svg>
      {t.view}
      <p className="mt-2 text-[12.5px] text-slate-400"><b className="text-slate-100">{acc} of {sent}</b> invites accepted over 8 weeks{sent ? ` (${pct(acc, sent)}%)` : ""}</p>
      <TableView head={["Week of", "Sent", "Accepted"]} rows={points.map((p) => [day(p[0]), p[1], p[2]])} />
    </div>
  );
}

// --- Health check -----------------------------------------------------------------
function Health({ h }: { h: Data["health"] }) {
  const rows = useMemo(() => {
    const mb = h.db_bytes / 1024 / 1024;
    const level = (share: number) => (share >= 0.9 ? "critical" : share >= 0.7 ? "warning" : "good") as "good" | "warning" | "critical";
    return [
      { s: h.clips_failed_7 ? "warning" : "good", name: "Recordings", note: `${fmt(h.clips_ready)} blessing clips ready · ${h.clips_failed_7} failed in 7 days`, state: h.clips_failed_7 ? "Check failures" : "All good" },
      { s: level(h.emails_24h / EMAIL_CAP), name: "Emails, last 24 hours", note: `Resend free plan: ${EMAIL_CAP} a day`, state: `${h.emails_24h} of ${EMAIL_CAP}`, meter: h.emails_24h / EMAIL_CAP },
      { s: level(h.db_bytes / DB_CAP), name: "Database", note: "Supabase free plan: 500 MB", state: `${mb.toFixed(mb < 10 ? 1 : 0)} MB of 500 MB`, meter: h.db_bytes / DB_CAP },
      { s: "good", name: "Supabase project", note: "Free projects pause after 7 quiet days", state: "Active · answering now" },
      ...(h.voice_model?.endsWith("-free") ? [{ s: "warning", name: "Recording voice model", note: "The free Fish model is for non-commercial use; switch before launch", state: "Action before launch" }] : []),
    ] as { s: "good" | "warning" | "critical"; name: string; note: string; state: string; meter?: number }[];
  }, [h]);
  const col = { good: "#0aac23", warning: "#fbb315", critical: "#dc3c3d" };
  return (
    <ul>
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 border-b border-[#262d40] py-2.5 last:border-0"
          aria-label={`${r.name}: ${r.s === "good" ? "good" : "needs attention"}. ${r.state}`}>
          <span aria-hidden className="grid h-[18px] w-[18px] place-items-center rounded-full text-[11px] font-bold" style={{ background: col[r.s], color: r.s === "warning" ? "#0b0b0b" : "#fff" }}>{r.s === "good" ? "✓" : r.s === "warning" ? "!" : "×"}</span>
          <span className="text-[13.5px]">{r.name}<small className="mt-px block text-xs text-slate-400">{r.note}</small></span>
          <span className="text-right text-xs tabular-nums text-slate-400">{r.state}</span>
          {r.meter != null && (
            <span className="col-start-2 col-end-4 h-1.5 overflow-hidden rounded-[3px] bg-[#1f2a1f]" role="meter" aria-valuenow={Math.round(r.meter * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={r.name}>
              <i className="block h-full rounded-[3px]" style={{ width: `${Math.max(2, Math.min(100, r.meter * 100))}%`, background: col[r.s] }} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
