import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Panel } from "./Panel";
import { IconChevronLeft, IconClose, IconSearch } from "./icons";
import { APP_NAME } from "../lib/brand";
import {
  churchBySlug, followChurch, followingOn, hidePost, mapsHref, markSeen, MAX_FOLLOWS, pastorName, recentPosts, searchChurches,
  setChurchMuted, setPendingFollow, siteHref, signedBy, unfollowChurch, unseenCount,
  type ChurchInfo, type FeedPost, type FollowedChurch, type FoundChurch, type HomePost,
} from "../lib/churchFollow";

// --- Small pieces --------------------------------------------------------------------
const TONES = [["#2b2340", "#d8b4fe"], ["#1d3340", "#7dd3fc"], ["#3a2a1a", "#fcd34d"], ["#1f3a2c", "#86efac"], ["#3a1f2a", "#f9a8d4"]];
export function ChurchAvatar({ name, size = 36 }: { name: string; size?: number }) {
  const [bg, fg] = TONES[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % TONES.length];
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full font-serif" style={{ width: size, height: size, fontSize: size * 0.42, background: bg, color: fg }}>
      {(name.trim()[0] ?? "✦").toUpperCase()}
    </span>
  );
}
const sub = (c: ChurchInfo) => [c.city, pastorName(c)].filter(Boolean).join(" · ");
const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const isApple = () => /iPhone|iPad|Macintosh/.test(navigator.userAgent);
const mapLink = (c: ChurchInfo) => isApple() ? mapsHref(c.address, c.city) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.address, c.city].filter(Boolean).join(", "))}`;

function Row({ icon, title, note, href, onClick, chevron, danger }: { icon?: ReactNode; title: ReactNode; note?: string; href?: string; onClick?: () => void; chevron?: boolean; danger?: boolean }) {
  const body = (
    <>
      {icon && <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold/[0.12] text-[13px] text-gold">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={`block text-[14px] ${danger ? "text-red-300" : "text-slate-100"}`}>{title}</span>
        {note && <span className="block text-[12px] text-slate-400">{note}</span>}
      </span>
      {chevron && <span aria-hidden className="text-gold">›</span>}
    </>
  );
  const cls = "flex w-full items-center gap-3 border-t border-white/[0.07] py-3 text-left first:border-t-0";
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{body}</a>;
  if (onClick) return <button onClick={onClick} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** Address, service times and website, as tappable rows. */
function Details({ c }: { c: ChurchInfo }) {
  if (!c.address && !c.service_times && !c.website) return null;
  return (
    <div className="mt-3">
      {c.address && <Row icon="⌖" title={c.address} note="Directions in your maps app" href={mapLink(c)} chevron />}
      {c.service_times && <Row icon="◷" title={c.service_times} note="Service times" />}
      {c.website && <Row icon="↗" title={c.website} note="Website" href={siteHref(c.website)} chevron />}
    </div>
  );
}

function Word({ c, label = "A word from your pastor" }: { c: ChurchInfo; label?: string }) {
  if (!c.word.trim()) return null;
  return (
    <div className="mt-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
      <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-gold/90">{label}</p>
      <p className="mt-1 font-reading text-[15px] italic leading-relaxed text-slate-200">“{c.word}”</p>
    </div>
  );
}

// --- astarinus.com/c/<slug>: the page behind a church's link and QR code ----------------
export function ChurchLanding({ slug }: { slug: string }) {
  const [c, setC] = useState<ChurchInfo | null | undefined>(undefined);
  useEffect(() => { churchBySlug(slug).then(setC).catch(() => setC(null)); }, [slug]);
  const on = followingOn();
  const follow = () => { setPendingFollow(slug); location.replace(`${location.origin}/`); };
  return (
    <main className="relative min-h-[100dvh] overflow-y-auto bg-obsidian px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,var(--sat))] text-slate-100">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(60%_55%_at_50%_25%,rgba(60,32,96,0.5),transparent_75%)]" />
      <div className="relative mx-auto max-w-md">
        <p className="text-center text-[10px] tracking-[0.35em] text-slate-200"><span className="text-gold">✦</span> {APP_NAME}</p>
        {c === undefined && <div className="mt-16 h-64 animate-pulse rounded-3xl bg-white/[0.03]" />}
        {c === null && (
          <div className="mt-16 text-center">
            <p className="font-serif text-[24px] text-star">This church link isn't working</p>
            <p className="mt-2 text-[14px] text-slate-400">The church may have changed its link. Ask them for the new one.</p>
            <a href="/" className="btn-primary mt-6 inline-block">Open {APP_NAME}</a>
          </div>
        )}
        {c && (
          <>
            <p className="mt-8 text-center text-[11px] uppercase tracking-[0.25em] text-gold">Your church is on {APP_NAME}</p>
            <section className="mt-4 rounded-3xl border border-white/10 bg-white/[0.04] px-5 py-6 text-center">
              <div className="flex justify-center"><ChurchAvatar name={c.name} size={60} /></div>
              <h1 className="mt-3 font-serif text-[28px] leading-tight text-star">{c.name}</h1>
              <p className="text-[13px] text-slate-400">{sub(c)}</p>
              {c.service_times && <p className="mt-3 text-[13.5px] text-slate-200">{c.service_times}</p>}
              {c.word.trim() && <p className="mt-3 font-reading text-[15.5px] italic leading-relaxed text-slate-100">“{c.word}”</p>}
            </section>
            {on ? (
              <>
                <button onClick={follow} className="btn-primary mt-5 w-full">Follow {c.name}</button>
                <p className="mt-3 text-center text-[12.5px] leading-relaxed text-slate-400">Opens {APP_NAME} and asks you to confirm. New here? It's free, and {c.name} is waiting when you've set up.</p>
                <p className="mt-4 rounded-2xl bg-white/[0.04] px-4 py-3 text-center text-[12.5px] leading-relaxed text-slate-400">Already have {APP_NAME} on your Home Screen? Open it, go to Profile, then Your churches, and search “{c.name}”.</p>
              </>
            ) : (
              <p className="mt-5 rounded-2xl bg-white/[0.04] px-4 py-3 text-center text-[13px] leading-relaxed text-slate-300">Following churches opens soon in {APP_NAME}. Until then, <a href="/" className="text-gold">open {APP_NAME}</a> for a daily blessing and the Bible.</p>
            )}
            <p className="mt-6 text-center text-[12px] text-slate-500">See your church's news, a word from your pastor, and a daily blessing.</p>
          </>
        )}
      </div>
    </main>
  );
}

// --- "Follow Test Church?" --------------------------------------------------------------
export function FollowSheet({ church, count, onDone, onClose, flash }: { church: ChurchInfo; count: number; onDone: () => void; onClose: () => void; flash: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const full = count >= MAX_FOLLOWS;
  const go = async () => {
    setBusy(true);
    try { await followChurch(church.id); flash(`You're following ${church.name}`); onDone(); }
    catch (e) {
      const m = (e as Error).message;
      flash(m === "follow_limit" ? `You can follow up to ${MAX_FOLLOWS} churches. Unfollow one in Profile first.` : m === "church_unavailable" ? `${church.name} isn't taking new followers just now.` : "That didn't work. Check your connection and try again.");
      setBusy(false);
    }
  };
  return (
    <Panel title="Follow a church" onClose={onClose}>
      <div className="flex items-center gap-3 pt-1">
        <ChurchAvatar name={church.name} size={50} />
        <div className="min-w-0">
          <h2 className="font-serif text-[23px] leading-tight text-star">Follow {church.name}?</h2>
          <p className="text-[12.5px] text-slate-400">{[church.city, church.service_times].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <div className="mt-3">
        <Row icon="✦" title="Their announcements on Home" note="Only on the days they choose" />
        <Row icon="❝" title={`A word from ${pastorName(church) || "your pastor"}`} note="Under your daily blessing" />
      </div>
      <p className="mt-2 rounded-2xl bg-white/[0.04] px-4 py-3 text-[12.5px] leading-relaxed text-slate-300">
        <b className="font-semibold text-star">What {church.name} sees:</b> only how many people follow. Never who you are, your Circle, your days or your Bible journey.
      </p>
      {full && <p className="mt-3 text-center text-[13px] text-amber">You follow {MAX_FOLLOWS} churches already, the most there can be. Unfollow one in Profile, Your churches, first.</p>}
      <div className="mt-4 flex gap-2">
        <button onClick={onClose} className="btn-ghost flex-1">Not now</button>
        <button onClick={() => void go()} disabled={busy || full} className="btn-primary flex-1 disabled:opacity-50">{busy ? "Following…" : "Follow"}</button>
      </div>
    </Panel>
  );
}

// --- The card on Home -----------------------------------------------------------------------
export function ChurchHomeCard({ items, onOpen, onChange }: { items: HomePost[]; onOpen: (it: HomePost) => void; onChange: () => void }) {
  const [i, setI] = useState(0);
  const at = Math.min(i, items.length - 1);
  const it = items[at];
  if (!it) return null;
  const refs = it.post.refs;
  const hide = () => { hidePost(it.post.id); markSeen(it.post.id); onChange(); };
  return (
    <div className="mb-2">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={it.post.id} className="glass-soft flex items-start gap-3 rounded-2xl py-2.5 pl-3 pr-1.5"
          initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }}
          drag={items.length > 1 ? "x" : false} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.4}
          onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 60) setI((at + (info.offset.x < 0 ? 1 : items.length - 1)) % items.length); }}>
          <span className="mt-0.5"><ChurchAvatar name={it.church.name} size={30} /></span>
          <button className="min-w-0 flex-1 text-left" onClick={() => onOpen(it)}>
            <span className="block truncate text-[9.5px] font-medium uppercase tracking-[0.2em] text-gold">
              {it.church.name} · new{items.length > 1 && <span className="normal-case tracking-normal text-slate-400"> · {at + 1} of {items.length}</span>}
            </span>
            <span className="mt-0.5 block truncate text-[13px] font-semibold leading-snug text-star">{it.post.title}</span>
            <span className="block truncate text-[12px] leading-snug text-slate-300">{refs.length ? `Read ${refs.join(" · ")} ›` : it.post.body || "Tap to read ›"}</span>
          </button>
          {items.length > 1 && (
            <button onClick={() => setI((at + 1) % items.length)} aria-label="Next church post" className="grid h-8 w-7 shrink-0 place-items-center text-[18px] text-slate-400">›</button>
          )}
          <button onClick={hide} aria-label="Hide this post" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-white/5">
            <IconClose width={16} height={16} />
          </button>
        </motion.div>
      </AnimatePresence>
      {items.length > 1 && (
        <div className="mt-1.5 flex justify-center gap-1" aria-hidden>
          {items.map((x, k) => <i key={x.post.id} className={`h-[5px] rounded-full ${k === at ? "w-3.5 bg-gold" : "w-[5px] bg-white/30"}`} />)}
        </div>
      )}
    </div>
  );
}

// --- A post, opened ----------------------------------------------------------------------------
function Passage({ refText, onRead }: { refText: string; onRead: () => void }) {
  return (
    <button onClick={onRead} className="flex w-full items-center gap-3 border-t border-white/[0.07] py-3 text-left first:border-t-0">
      <span className="min-w-0 flex-1 text-[14px] font-semibold text-gold">{refText}</span>
      <span className="shrink-0 text-[13px] text-gold">Read ›</span>
    </button>
  );
}

export function ChurchPostSheet({ church, post, onRead, onAbout, onClose, onChange, flash }: {
  church: FollowedChurch; post: FeedPost; onRead: (ref: string) => void; onAbout: () => void; onClose: () => void; onChange: () => void; flash: (m: string) => void;
}) {
  useEffect(() => { markSeen(post.id); }, [post.id]);
  const mute = async () => {
    try { await setChurchMuted(church.id, true); flash(`${church.name}'s posts won't show on Home. They wait in Profile, Your churches.`); onChange(); onClose(); }
    catch { flash("That didn't work. Check your connection and try again."); }
  };
  return (
    <Panel title={church.name} onClose={onClose}>
      <div className="flex items-center gap-3">
        <ChurchAvatar name={church.name} size={40} />
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold text-star">{signedBy(church)}</p>
          <p className="text-[12px] text-slate-400">{post.ends_on > post.starts_on ? `Until ${shortDate(post.ends_on)}` : shortDate(post.starts_on)}</p>
        </div>
      </div>
      <h2 className="mt-4 font-serif text-[25px] leading-tight text-star">{post.title}</h2>
      {post.body && <p className="mt-2 text-[15px] leading-relaxed text-slate-200">{post.body}</p>}
      {post.refs.length > 0 && (
        <div className="mt-4 rounded-2xl border border-gold/20 bg-gold/[0.04] px-4">
          {post.refs.map((r) => <Passage key={r} refText={r} onRead={() => onRead(r)} />)}
        </div>
      )}
      <div className="mt-5 flex items-center justify-between text-[13px]">
        <button onClick={onAbout} className="text-slate-300">About {church.name} ›</button>
        {!church.muted && <button onClick={() => void mute()} className="text-slate-400">Mute this church</button>}
      </div>
    </Panel>
  );
}

// --- About a church -------------------------------------------------------------------------------
function About({ c }: { c: ChurchInfo }) {
  return (
    <>
      <div className="flex items-center gap-3 pt-1">
        <ChurchAvatar name={c.name} size={52} />
        <div className="min-w-0">
          <h2 className="font-serif text-[25px] leading-tight text-star">{c.name}</h2>
          <p className="text-[12.5px] text-slate-400">{sub(c)}</p>
        </div>
      </div>
      <Details c={c} />
      <Word c={c} />
    </>
  );
}

// --- Profile: Your churches ----------------------------------------------------------------------
type View = { v: "list" } | { v: "find" } | { v: "church"; id: string } | { v: "about"; id: string } | { v: "posts"; id: string };

export function ChurchesPanel({ feed, today, onChange, onOpenPost, onClose, flash, onFollowFound }: {
  feed: FollowedChurch[]; today: string; onChange: () => Promise<void> | void; onOpenPost: (c: FollowedChurch, p: FeedPost) => void;
  onClose: () => void; flash: (m: string) => void; onFollowFound: (c: ChurchInfo) => void;
}) {
  const [view, setView] = useState<View>(feed.length ? { v: "list" } : { v: "find" });
  const church = "id" in view ? feed.find((c) => c.id === view.id) : undefined;
  const back = (to: View) => (
    <button onClick={() => setView(to)} className="-ml-1 mb-2 flex items-center gap-1 text-[13px] text-gold"><IconChevronLeft width={16} height={16} /> Back</button>
  );
  const act = async (fn: () => Promise<void>, msg: string) => {
    try { await fn(); flash(msg); await onChange(); } catch { flash("That didn't work. Check your connection and try again."); }
  };

  let body: ReactNode = null;
  if (view.v === "list") {
    body = (
      <>
        <p className="text-[13px] leading-relaxed text-slate-400">Announcements from your churches show on Home, and your pastor's word under the daily blessing.</p>
        {feed.length > 0 && (
          <ul className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4">
            {feed.map((c) => {
              const n = unseenCount(c, today);
              return (
                <li key={c.id}>
                  <button onClick={() => setView({ v: "church", id: c.id })} className="flex w-full items-center gap-3 border-t border-white/[0.07] py-3 text-left first:border-t-0">
                    <ChurchAvatar name={c.name} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[14px] text-slate-100"><span className="truncate">{c.name}</span>{n > 0 && <span className="shrink-0 rounded-full bg-gold px-1.5 text-[10px] font-semibold leading-[16px] text-[#14110a]">{n} new</span>}</span>
                      <span className="block truncate text-[12px] text-slate-400">{[sub(c), c.muted ? "muted" : "", c.active ? "" : "paused"].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span aria-hidden className="text-gold">›</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {feed.length < MAX_FOLLOWS
          ? <button onClick={() => setView({ v: "find" })} className="btn-primary mt-4 w-full">+ Add a church</button>
          : <p className="mt-4 text-center text-[12.5px] text-slate-400">You follow {MAX_FOLLOWS} churches, the most there can be. Unfollow one to add another.</p>}
        <p className="mt-4 text-center text-[11.5px] leading-relaxed text-slate-500">A church sees how many people follow, never who. It never sees your Circle, your days or your Bible journey.</p>
      </>
    );
  } else if (view.v === "find") {
    body = <Find feed={feed} back={feed.length ? back({ v: "list" }) : null} onPick={onFollowFound} />;
  } else if (view.v === "church" && church) {
    body = (
      <>
        {back({ v: "list" })}
        <div className="flex items-center gap-3">
          <ChurchAvatar name={church.name} size={44} />
          <div className="min-w-0">
            <p className="truncate text-[16px] font-semibold text-star">{church.name}</p>
            <p className="text-[12px] text-slate-400">Following since {shortDate(church.followed_at)}</p>
          </div>
        </div>
        <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4">
          <button onClick={() => void act(() => setChurchMuted(church.id, !church.muted), church.muted ? `${church.name}'s posts will show on Home` : `${church.name}'s posts won't show on Home`)}
            className="flex w-full items-center gap-3 py-3 text-left" role="switch" aria-checked={!church.muted}>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] text-slate-100">Posts on Home</span>
              <span className="block text-[12px] text-slate-400">{church.muted ? "Off: they wait here instead" : "On: new posts show on Home"}</span>
            </span>
            <span className={`relative h-6 w-10 shrink-0 rounded-full transition ${church.muted ? "bg-white/15" : "bg-[#c98a2c]"}`}>
              <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-all ${church.muted ? "left-[3px]" : "left-[19px]"}`} />
            </span>
          </button>
          <Row title={`About ${church.name}`} onClick={() => setView({ v: "about", id: church.id })} chevron />
          <Row title="Recent posts" note={unseenCount(church, today) ? `${unseenCount(church, today)} new` : undefined} onClick={() => setView({ v: "posts", id: church.id })} chevron />
          <Row title="Unfollow" danger onClick={() => {
            if (!confirm(`Unfollow ${church.name}? Its posts stop showing. ${church.name} isn't told.`)) return;
            void act(() => unfollowChurch(church.id), `You've unfollowed ${church.name}`).then(() => setView({ v: "list" }));
          }} />
        </div>
      </>
    );
  } else if (view.v === "about" && church) {
    body = <>{back({ v: "church", id: church.id })}<About c={church} /></>;
  } else if (view.v === "posts" && church) {
    const posts = recentPosts(church, today);
    body = (
      <>
        {back({ v: "church", id: church.id })}
        <p className="font-serif text-[22px] text-star">{church.name}</p>
        {posts.length === 0 && <p className="mt-3 text-[13.5px] text-slate-400">No posts in the last month.</p>}
        <ul className="mt-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 empty:hidden">
          {posts.map((p) => {
            const showing = !p.ended && p.ends_on >= today;
            return (
              <li key={p.id}>
                <button onClick={() => onOpenPost(church, p)} className="block w-full border-t border-white/[0.07] py-3 text-left first:border-t-0">
                  <span className="block text-[14px] font-semibold text-star">{p.title}</span>
                  {p.refs.length > 0 && <span className="block truncate text-[12px] text-gold/80">{p.refs.join(" · ")}</span>}
                  <span className="block text-[12px] text-slate-400">{showing ? `Showing until ${shortDate(p.ends_on)}` : `Ended ${shortDate(p.ends_on < today ? p.ends_on : today)}`}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </>
    );
  } else {
    body = null;
    queueMicrotask(() => setView({ v: "list" }));
  }
  return <Panel title="Your churches" onClose={onClose}>{body}</Panel>;
}

function Find({ feed, back, onPick }: { feed: FollowedChurch[]; back: ReactNode; onPick: (c: ChurchInfo) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<FoundChurch[] | null>(null);
  const [err, setErr] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(null); return; }
    const n = ++seq.current;
    const t = setTimeout(() => {
      searchChurches(term).then((r) => { if (n === seq.current) { setRes(r); setErr(false); } }).catch(() => { if (n === seq.current) setErr(true); });
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const full = feed.length >= MAX_FOLLOWS;
  const following = useMemo(() => new Set(feed.map((c) => c.id)), [feed]);
  return (
    <>
      {back}
      <p className="font-serif text-[24px] text-star">Find your church</p>
      <label className="relative mt-3 block">
        <IconSearch width={16} height={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
        <input className="field pl-10" placeholder="Church name or city" value={q} onChange={(e) => setQ(e.target.value)} autoFocus enterKeyHint="search" aria-label="Church name or city" />
      </label>
      {err && <p className="mt-3 text-[13px] text-amber">Couldn't search just now. Check your connection.</p>}
      {res && res.length === 0 && <p className="mt-3 text-[13.5px] text-slate-400">No church called “{q.trim()}” has joined {APP_NAME} yet.</p>}
      {res && res.length > 0 && (
        <ul className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4">
          {res.map((c) => {
            const on = following.has(c.id) || c.following;
            return (
              <li key={c.id} className="flex items-center gap-3 border-t border-white/[0.07] py-3 first:border-t-0">
                <ChurchAvatar name={c.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-slate-100">{c.name}</span>
                  <span className="block truncate text-[12px] text-slate-400">{[c.city, c.service_times].filter(Boolean).join(" · ")}</span>
                </span>
                {on
                  ? <span className="shrink-0 rounded-full border border-white/15 px-3 py-1.5 text-[12px] text-slate-300">Following</span>
                  : <button onClick={() => onPick(c)} disabled={full} className="shrink-0 rounded-full bg-gold px-3.5 py-1.5 text-[12px] font-semibold text-[#14110a] disabled:opacity-40">Follow</button>}
              </li>
            );
          })}
        </ul>
      )}
      {full && <p className="mt-3 text-[12.5px] text-amber">You follow {MAX_FOLLOWS} churches, the most there can be. Unfollow one first.</p>}
      <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
        <p className="text-[13.5px] text-slate-100">Don't see yours?</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">Ask your pastor for the church's link, or point your camera at its QR code. Only churches that have joined {APP_NAME} show here.</p>
      </div>
    </>
  );
}

// --- The pastor's word, under today's blessing ------------------------------------------------
export function PastorWord({ church }: { church: FollowedChurch }) {
  const who = pastorName(church);
  return (
    <div className="mt-3 flex gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
      <span className="mt-0.5"><ChurchAvatar name={church.name} size={32} /></span>
      <div className="min-w-0">
        <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#d8b4fe]">A word from {who || "your pastor"}</p>
        <p className="mt-1 font-reading text-[15px] italic leading-relaxed text-slate-100">“{church.word}”</p>
        <p className="mt-1 text-[11.5px] text-slate-500">{church.name}{church.word_updated_at ? ` · ${shortDate(church.word_updated_at)}` : ""}</p>
      </div>
    </div>
  );
}

// --- Profile card -------------------------------------------------------------------------------
export function ChurchProfileCard({ feed, today, onOpen }: { feed: FollowedChurch[]; today: string; onOpen: () => void }) {
  const n = feed.reduce((a, c) => a + unseenCount(c, today), 0);
  return (
    <button onClick={onOpen} className="flex w-full items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-left">
      <span className="flex min-w-0 items-center gap-3">
        {feed.length ? (
          <span className="flex shrink-0 -space-x-2">{feed.map((c) => <span key={c.id} className="rounded-full ring-2 ring-[#0b101e]"><ChurchAvatar name={c.name} size={26} /></span>)}</span>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-gold" aria-hidden>
            <path d="M12 2v4M10 4h4M6 21V11l6-5 6 5v10M3 21h18M10 21v-4a2 2 0 0 1 4 0v4" />
          </svg>
        )}
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-slate-100">{feed.length ? "Your churches" : "Follow your church"}{n > 0 && <span className="rounded-full bg-gold px-1.5 text-[10px] font-semibold leading-[16px] text-[#14110a]">{n} new</span>}</span>
          <span className="block truncate text-xs text-slate-500">{feed.length ? feed.map((c) => c.name).join(" · ") : "See your church's news on Home"}</span>
        </span>
      </span>
      <span aria-hidden className="text-gold">›</span>
    </button>
  );
}

