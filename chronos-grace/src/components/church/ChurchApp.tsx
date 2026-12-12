import { FormEvent, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  addLeader, churchDb, churchEmail, churchSignOut, churchStats, followLink, inviteMessage, listLeaders, listPosts, myChurches, postState,
  removeLeader, emailChurchInvite, savePost, touchChurch, sendChurchCode, shortDay, dayRange, updateChurch, verifyChurchCode, MAX_REFS, postRefs, splitRefs, siteUrl, type Church, type ChurchPost, type Leader,
} from "../../lib/church";
import { parseRef, plain, refLabel } from "../../lib/bible";
import { addDays as addYMD, localToday, parseISODate, toISO } from "../../lib/dates";
import { Wordmark } from "../Wordmark";
import { Mark } from "../icons";
import { DateField } from "../DateField";
import { CodeSignIn } from "../CodeSignIn";
import { CompanyLink } from "../CompanyLink";
import { MONTHLY_AMOUNTS, monthlyLink, portalLink, TIP_AMOUNTS, tipLink, tipsReady } from "../../lib/monetization";
import { BottomBar, I, Pill, Qr, copyOrShare } from "../portal";

type Tab = "home" | "posts" | "invite" | "church" | "support";
// Small per-phone notes: the welcome still to show, the checklist hidden, the invite page seen.
const note = {
  get: (k: string) => { try { return localStorage.getItem(`astarinus-church:${k}`); } catch { return null; } },
  set: (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(`astarinus-church:${k}`); else localStorage.setItem(`astarinus-church:${k}`, v); } catch { /* ignore */ } },
};
const fmtDay = shortDay;
const todayISO = () => toISO(localToday());
const addDays = (iso: string, n: number) => toISO(addYMD(parseISODate(iso)!, n));
const STATE = {
  showing: { tone: "green", label: "Showing" }, scheduled: { tone: "blue", label: "Scheduled" },
  ended: { tone: "grey", label: "Ended" }, taken_down: { tone: "red", label: "Taken down" },
} as const;

// =============================================================================
export function ChurchApp() {
  const [state, setState] = useState<"loading" | "signed-out" | "no-church" | "ready">("loading");
  const [email, setEmail] = useState<string | null>(null);
  const [churches, setChurches] = useState<Church[]>([]);
  const [welcome, setWelcome] = useState(false);
  const touched = useRef(false);
  const [current, setCurrent] = useState<string | null>(() => { try { return localStorage.getItem("astarinus:church:current"); } catch { return null; } });

  const refresh = useCallback(async () => {
    if (!churchDb) { setState("signed-out"); return; }
    const e = await churchEmail();
    setEmail(e);
    if (!e) { setState("signed-out"); return; }
    try {
      const list = await myChurches();
      setChurches(list);
      if (list.length && !touched.current) {
        touched.current = true;
        if (await touchChurch()) note.set(`welcome:${e}`, "1");
      }
      setWelcome(!!list.length && note.get(`welcome:${e}`) === "1");
      setState(list.length ? "ready" : "no-church");
    } catch { setState("no-church"); }
  }, []);
  useEffect(() => {
    void refresh();
    const sub = churchDb?.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") void refresh(); });
    return () => sub?.data.subscription.unsubscribe();
  }, [refresh]);

  const church = churches.find((c) => c.id === current) ?? churches[0] ?? null;
  const pick = (id: string) => { setCurrent(id); try { localStorage.setItem("astarinus:church:current", id); } catch { /* ignore */ } };

  return (
    <main className="min-h-[100dvh] bg-[#0a0e19] text-slate-100">
      <div className="mx-auto max-w-xl px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))]">
        <header className="mb-5 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Mark />
            <span className="truncate text-[12px] font-medium tracking-[0.3em]"><Wordmark /><span className="text-gold/80"> · Church</span></span>
          </div>
          {state === "ready" && churches.length > 1 && church && (
            <select aria-label="Church" value={church.id} onChange={(e) => pick(e.target.value)}
              className="max-w-[46%] truncate rounded-full border border-white/10 bg-transparent px-3 py-1.5 text-xs text-slate-300">
              {churches.map((c) => <option key={c.id} value={c.id} className="bg-[#0a0e19]">{c.name}</option>)}
            </select>
          )}
        </header>
        {state === "loading" && <p className="text-slate-400">Loading…</p>}
        {state === "signed-out" && (churchDb
          ? <CodeSignIn title="Church sign in" intro="For pastors and church leaders on aSTARinUS. We'll email you a 6-digit code."
              footer="Not set up yet? Ask aSTARinUS to add your church." send={sendChurchCode} verify={verifyChurchCode} />
          : <p className="text-slate-400">The church site works once the aSTARinUS cloud is connected.</p>)}
        {state === "no-church" && (
          <div className="mx-auto mt-12 max-w-sm rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            <h1 className="font-serif text-2xl text-star">No church yet</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{email} isn't a leader of a church on aSTARinUS yet. Ask aSTARinUS, or a leader of your church, to add this email address.</p>
            <button onClick={() => void churchSignOut()} className="btn-ghost mt-4 w-full">Use a different email</button>
          </div>
        )}
        {state === "ready" && church && email && (welcome
          ? <Welcome church={church} me={email} onStart={() => { note.set(`welcome:${email}`, null); setWelcome(false); }} />
          : <Console key={church.id} church={church} me={email} onChurchChange={refresh} />)}
      </div>
    </main>
  );
}

// =============================================================================
function Console({ church, me, onChurchChange }: { church: Church; me: string; onChurchChange: () => Promise<void> }) {
  const [tab, setTab] = useState<Tab>("home");
  const [posts, setPosts] = useState<ChurchPost[] | null>(null);
  const [stats, setStats] = useState<{ followers: number; new_7: number } | null>(null);
  const [editing, setEditing] = useState<Partial<ChurchPost> | null>(null);
  const [toast, setToast] = useState("");
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2800); };

  const reload = useCallback(async () => {
    try { setPosts(await listPosts(church.id)); } catch { setPosts([]); flash("Couldn't load posts. Check your connection."); }
    churchStats(church.id).then(setStats).catch(() => setStats(null));
  }, [church.id]);
  useEffect(() => { void reload(); }, [reload]);

  const today = todayISO();
  const paused = church.status === "paused";
  const startNew = () => { setEditing({ church_id: church.id, title: "", body: "", refs: [], starts_on: today, ends_on: addDays(today, 6) }); setTab("posts"); };

  return (
    <>
      {paused && (
        <p className="mb-4 rounded-2xl border border-amber/30 bg-amber/10 px-4 py-3 text-[13px] leading-relaxed text-amber">
          {church.name} is paused by aSTARinUS. Its posts aren't showing and new ones can't be added. Contact aSTARinUS if you have questions.
        </p>
      )}
      {editing
        ? <Editor post={editing} church={church} followers={stats?.followers ?? null} flash={flash} onDone={async (msg) => { setEditing(null); if (msg) flash(msg); await reload(); }} />
        : <>
          {tab === "home" && <HomeTab church={church} posts={posts} stats={stats} today={today} paused={paused} onNew={startNew} onOpen={(p) => { setEditing(p); setTab("posts"); }} onChurchChange={onChurchChange} flash={flash} onGo={setTab} />}
          {tab === "posts" && <PostsTab posts={posts} today={today} paused={paused} onNew={startNew} onOpen={setEditing} />}
          {tab === "invite" && <InviteTab church={church} stats={stats} flash={flash} />}
          {tab === "church" && <ChurchTab church={church} me={me} flash={flash} onChurchChange={onChurchChange} />}
          {tab === "support" && <SupportTab />}
        </>}
      <BottomBar<Tab> value={tab} onChange={(k) => { setEditing(null); setTab(k); }} items={[
        { key: "home", label: "Home", icon: I.home }, { key: "posts", label: "Posts", icon: I.pen },
        { key: "invite", label: "Invite", icon: I.qr }, { key: "church", label: "Church", icon: I.gear }, { key: "support", label: "Support", icon: I.heart },
      ]} />
      {toast && <div role="status" className="glass fixed bottom-24 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-full px-4 py-2 text-center text-sm text-slate-200">{toast}</div>}
    </>
  );
}

const Avatar = ({ name, size = 44 }: { name: string; size?: number }) => (
  <span aria-hidden className="grid shrink-0 place-items-center rounded-full bg-[#2b2340] font-serif text-[#d8b4fe]" style={{ width: size, height: size, fontSize: size * 0.42 }}>
    {(name.trim()[0] ?? "?").toUpperCase()}
  </span>
);

// --- First sign-in ---------------------------------------------------------------
function Welcome({ church, me, onStart }: { church: Church; me: string; onStart: () => void }) {
  const [name, setName] = useState("");
  useEffect(() => { listLeaders(church.id).then((ls) => setName(ls.find((l) => l.email === me)?.name.trim() ?? "")).catch(() => {}); }, [church.id, me]);
  const row = (icon: ReactNode, title: string, text: string) => (
    <li className="flex gap-3 border-t border-white/[0.07] py-3 first:border-t-0">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold/[0.12] text-gold">{icon}</span>
      <span><b className="block text-[14px] font-semibold text-star">{title}</b><span className="block text-[13px] leading-snug text-slate-400">{text}</span></span>
    </li>
  );
  return (
    <div className="mx-auto mt-4 max-w-md">
      <div className="text-center">
        <div className="flex justify-center"><Avatar name={church.name} size={64} /></div>
        <h1 className="mt-4 font-serif text-[30px] leading-tight text-star">Welcome{name ? `, ${name}` : ""}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-300"><b className="font-semibold text-star">{church.name}</b> is ready on aSTARinUS. Here's what you can do:</p>
      </div>
      <ul className="mt-5 rounded-3xl border border-white/10 bg-white/[0.03] px-4">
        {row(I.pen, "Announcements", "Prayer nights, special services, news: they show on your followers' Home, with up to 3 Bible passages.")}
        {row(I.church, "A word from your pastor", "A short weekly encouragement under each follower's daily blessing.")}
        {row(I.qr, "Invite your church", "Your own link and QR code for members to follow you.")}
      </ul>
      <p className="mt-3 text-center text-[12.5px] leading-relaxed text-slate-500">Following from the app opens soon. Everything you set up now will be ready. Your followers' privacy is kept: you see how many follow, never who.</p>
      <button onClick={onStart} className="btn-primary mt-5 w-full">Let's get started</button>
    </div>
  );
}

/** "Get started": ticks itself off, and goes away when everything is done (or when hidden). */
function GetStarted({ church, posts, onGo, onWord, onNew }: { church: Church; posts: ChurchPost[] | null; onGo: (t: Tab) => void; onWord: () => void; onNew: () => void }) {
  const [hidden, setHidden] = useState(() => note.get(`checklist-hidden:${church.id}`) === "1");
  const steps: { done: boolean; title: string; go: () => void }[] = [
    { done: !!(church.address || church.service_times), title: "Add your address and service times", go: () => onGo("church") },
    { done: !!church.word.trim(), title: "Write this week's word", go: onWord },
    { done: !!posts?.length, title: "Post your first announcement", go: onNew },
    { done: note.get(`invite-seen:${church.id}`) === "1", title: "See your invite link and QR code", go: () => onGo("invite") },
  ];
  const done = steps.filter((s) => s.done).length;
  if (hidden || posts === null || done === steps.length) return null;
  return (
    <section className="rounded-2xl border border-gold/30 bg-gold/[0.05] p-4">
      <div className="flex items-center justify-between">
        <p className="text-[10.5px] uppercase tracking-[0.2em] text-gold">Get started · {done} of {steps.length}</p>
        <button onClick={() => { note.set(`checklist-hidden:${church.id}`, "1"); setHidden(true); }} className="text-[12px] text-slate-500">Hide</button>
      </div>
      <ul className="mt-2">
        {steps.map((s) => (
          <li key={s.title}>
            <button onClick={s.go} disabled={s.done} className="flex w-full items-center gap-3 py-2 text-left">
              <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${s.done ? "bg-gold text-[#14110a]" : "border border-gold/50"}`}>{s.done ? "✓" : ""}</span>
              <span className={`flex-1 text-[14px] ${s.done ? "text-slate-500 line-through" : "text-slate-100"}`}>{s.title}</span>
              {!s.done && <span aria-hidden className="text-gold">›</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// --- Home ----------------------------------------------------------------------
function HomeTab({ church, posts, stats, today, paused, onNew, onOpen, onChurchChange, flash, onGo }: {
  church: Church; posts: ChurchPost[] | null; stats: { followers: number; new_7: number } | null; today: string; paused: boolean;
  onNew: () => void; onOpen: (p: ChurchPost) => void; onChurchChange: () => Promise<void>; flash: (m: string) => void; onGo: (t: Tab) => void;
}) {
  const showing = (posts ?? []).filter((p) => postState(p, today) === "showing");
  const next = (posts ?? []).filter((p) => postState(p, today) === "scheduled").sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
  const [word, setWord] = useState(church.word);
  const [editingWord, setEditingWord] = useState(false);
  const saveWord = async () => {
    try { await updateChurch(church.id, { word: word.trim() }); setEditingWord(false); flash("Saved"); await onChurchChange(); }
    catch { flash("Couldn't save. Check your connection."); }
  };
  return (
    <div className="space-y-3">
      <div className="mb-1 flex items-center gap-3">
        <Avatar name={church.name} size={48} />
        <div className="min-w-0">
          <h1 className="truncate font-serif text-[26px] leading-tight text-star">{church.name}</h1>
          <p className="text-[12.5px] text-slate-400">{church.city || " "}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Stat n={stats?.followers} label="following" />
        <Stat n={stats?.new_7} label="new this week" plus />
      </div>
      <p className="text-[12px] leading-relaxed text-slate-500">Following from the app opens soon. Until then, these stay at 0, and posts are saved and ready.</p>
      {!paused && <GetStarted church={church} posts={posts} onGo={onGo} onWord={() => setEditingWord(true)} onNew={onNew} />}

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <p className="text-[10.5px] uppercase tracking-[0.2em] text-gold">Showing now</p>
        {posts === null && <div className="mt-2 h-12 animate-pulse rounded-xl bg-white/[0.04]" />}
        {posts && showing.length === 0 && <p className="mt-1.5 text-[13.5px] text-slate-400">Nothing is showing today.{next ? ` Next: “${next.title}” from ${fmtDay(next.starts_on)}.` : ""}</p>}
        {showing.map((p) => (
          <button key={p.id} onClick={() => onOpen(p)} className="mt-2 block w-full text-left">
            <span className="block text-[14.5px] font-semibold text-star">{p.title}</span>
            <span className="block text-[12px] text-slate-400">Until {fmtDay(p.ends_on)}{postRefs(p).length ? ` · ${postRefs(p).join(" · ")}` : ""}</span>
          </button>
        ))}
        {!paused && <button onClick={onNew} className="btn-primary mt-3.5 w-full">+ New announcement</button>}
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <p className="text-[10.5px] uppercase tracking-[0.2em] text-gold">A word from your pastor</p>
        {editingWord ? (
          <>
            <textarea className="field mt-2 min-h-[84px]" maxLength={200} value={word} onChange={(e) => setWord(e.target.value)} placeholder="A sentence or two for your church this week." autoFocus />
            <div className="mt-2 flex items-center justify-between text-[12px] text-slate-500">
              <span>{word.length}/200 · shown under the daily blessing, to your followers</span>
            </div>
            <div className="mt-3 flex gap-2"><button onClick={() => { setWord(church.word); setEditingWord(false); }} className="btn-ghost flex-1">Cancel</button><button onClick={() => void saveWord()} className="btn-primary flex-1">Save</button></div>
          </>
        ) : (
          <>
            <p className={`mt-1.5 font-reading text-[15px] leading-relaxed ${church.word ? "italic text-slate-200" : "text-slate-500"}`}>{church.word ? `“${church.word}”` : "Nothing yet."}</p>
            <button onClick={() => setEditingWord(true)} disabled={paused} className="mt-2 text-[13px] text-gold disabled:text-slate-600">{church.word ? "Change this week's word →" : "Write this week's word →"}</button>
          </>
        )}
      </section>

    </div>
  );
}

function Stat({ n, label, plus }: { n?: number; label: string; plus?: boolean }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] px-3.5 py-3">
      <span className="block font-serif text-[26px] leading-none text-star">{n === undefined ? "–" : `${plus && n > 0 ? "+" : ""}${n.toLocaleString()}`}</span>
      <span className="mt-1 block text-[11.5px] text-slate-400">{label}</span>
    </div>
  );
}

// --- Posts ---------------------------------------------------------------------
function PostsTab({ posts, today, paused, onNew, onOpen }: { posts: ChurchPost[] | null; today: string; paused: boolean; onNew: () => void; onOpen: (p: ChurchPost) => void }) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h1 className="font-serif text-[26px] text-star">Posts</h1>
        {!paused && <button onClick={onNew} className="rounded-full bg-gold px-3.5 py-1.5 text-[13px] font-semibold text-[#14110a]">+ New</button>}
      </div>
      {posts === null && <div className="h-40 animate-pulse rounded-2xl bg-white/[0.03]" />}
      {posts && posts.length === 0 && <p className="rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-sm text-slate-500">No posts yet. Your first announcement goes to everyone who follows your church.</p>}
      {posts && posts.length > 0 && (
        <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/10 bg-white/[0.03] px-4">
          {posts.map((p) => {
            const s = STATE[postState(p, today)];
            return (
              <li key={p.id}>
                <button onClick={() => onOpen(p)} className="block w-full py-3 text-left">
                  <span className="block text-[14px] font-semibold text-star">{p.title}</span>
                  {postRefs(p).length > 0 && <span className="mt-0.5 block truncate text-[12px] text-gold/80">{postRefs(p).join(" · ")}</span>}
                  <span className="mt-1 flex items-center justify-between gap-3 text-[12px] text-slate-400">
                    <span>{dayRange(p.starts_on, p.ends_on)}</span>
                    <Pill tone={s.tone}>{s.label}</Pill>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-2 text-[12px] text-slate-500">Tap a post to edit it, end it early or post it again.</p>
    </div>
  );
}

function Editor({ post, church, followers, flash, onDone }: {
  post: Partial<ChurchPost>; church: Church; followers: number | null; flash: (m: string) => void; onDone: (msg?: string) => Promise<void>;
}) {
  const [d, setD] = useState<Partial<ChurchPost>>({ ...post, refs: postRefs({ ref: post.ref ?? null, refs: post.refs ?? [] }) });
  const [busy, setBusy] = useState(false);
  const today = todayISO();
  const isNew = !post.id;
  const st = post.id ? postState(post as ChurchPost, today) : null;
  const locked = st === "taken_down" || st === "ended" || church.status === "paused";
  const problem = useMemo(() => {
    if (!d.title?.trim()) return "Add a title.";
    if ((d.refs ?? []).length > MAX_REFS) return `Up to ${MAX_REFS} passages.`;
    if ((d.ends_on ?? "") < (d.starts_on ?? "")) return "The last day is before the first day.";
    const span = (Date.parse(d.ends_on!) - Date.parse(d.starts_on!)) / 86400000;
    if (span > 60) return "A post can show for up to 60 days.";
    if (isNew && (d.ends_on ?? "") < today) return "The last day has already passed.";
    return null;
  }, [d, isNew, today]);

  const save = async (change: Partial<ChurchPost> = {}, msg?: string) => {
    if (problem && !change.status) return flash(problem);
    setBusy(true);
    try { await savePost({ ...d, ...change, church_id: church.id }); await onDone(msg ?? (isNew ? "Published to your followers" : "Saved")); }
    catch (e) { flash(String((e as Error).message).includes("church_paused") ? "Your church is paused, so posts can't be changed." : "That didn't save. Check your connection and try again."); setBusy(false); }
  };
  const again = () => setD({ church_id: church.id, title: d.title, body: d.body, refs: d.refs, starts_on: today, ends_on: addDays(today, 6) });

  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); void save(); }} className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-[24px] text-star">{d.id ? (locked ? (st === "ended" ? "Ended post" : "Post") : "Edit post") : "New announcement"}</h1>
        <button type="button" onClick={() => void onDone()} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300">Cancel</button>
      </div>
      {st === "taken_down" && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-[13px] text-red-300">aSTARinUS took this post down, so it isn't showing and can't be edited.</p>}
      <div className="flex items-center gap-3 rounded-xl border border-gold/35 bg-gold/[0.07] px-3.5 py-3">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-gold/15 text-gold">{I.church}</span>
        <span className="text-[13px] leading-snug"><b className="font-semibold text-star">Goes to {church.name}'s followers</b><br /><span className="text-slate-400">{followers === null ? "Only people who follow your church" : `${followers.toLocaleString()} ${followers === 1 ? "person" : "people"}`} · nobody else</span></span>
      </div>
      <fieldset disabled={locked || busy} className="space-y-4 disabled:opacity-60">
        <label className="block"><span className="label">Title</span>
          <input className="field" maxLength={60} placeholder="e.g. Prayer night this Friday" value={d.title ?? ""} onChange={(e) => setD({ ...d, title: e.target.value })} />
        </label>
        <label className="block"><span className="label">Message <span className="normal-case tracking-normal text-slate-500">(optional, up to 160 characters)</span></span>
          <textarea className="field min-h-[72px]" maxLength={160} value={d.body ?? ""} onChange={(e) => setD({ ...d, body: e.target.value })} />
        </label>
        <Passages refs={d.refs ?? []} onChange={(refs) => setD({ ...d, refs })} flash={flash} />
        <DateField schedule label="First day" value={d.starts_on ?? today} onChange={(v) => setD({ ...d, starts_on: v })} />
        <DateField schedule label="Last day" value={d.ends_on ?? today} onChange={(v) => setD({ ...d, ends_on: v })} />
      </fieldset>
      {problem && !locked && <p className="text-sm text-amber">{problem}</p>}
      {!locked && (
        <>
          <button disabled={busy || !!problem} className="btn-primary w-full">{busy ? "Saving…" : isNew ? "Publish" : "Save changes"}</button>
          <p className="text-center text-[12px] text-slate-500">{isNew ? "Appears on your followers' Home on the first day. " : ""}Signed “{church.sign_as || church.name}”.</p>
        </>
      )}
      {d.id && !locked && (st === "showing" || st === "scheduled") && (
        <button type="button" disabled={busy} onClick={() => void save({ status: "ended" }, "Ended. It's no longer showing.")} className="btn-ghost w-full">End it now</button>
      )}
      {d.id && st !== "taken_down" && church.status !== "paused" && (
        <button type="button" onClick={again} className="w-full py-1 text-[13px] text-gold">Post it again with new dates</button>
      )}
    </form>
  );
}

// --- Invite --------------------------------------------------------------------
function InviteTab({ church, stats, flash }: { church: Church; stats: { followers: number } | null; flash: (m: string) => void }) {
  const link = followLink(church.slug);
  useEffect(() => { note.set(`invite-seen:${church.id}`, "1"); }, [church.id]);
  const message = `Follow ${church.name} on aSTARinUS to see our announcements on your Home screen: ${link}`;
  return (
    <div className="space-y-3">
      <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 text-center">
        <h1 className="font-serif text-[24px] text-star">Invite your church</h1>
        <p className="mt-1 text-[13px] text-slate-400">Put it on a slide, in the bulletin or on WhatsApp.</p>
        <div className="mt-4 flex justify-center"><Qr text={link} size={184} label={`QR code for ${link}`} /></div>
        <p className="mt-3 break-all rounded-xl border border-white/10 bg-[#1a1f2b] px-3 py-2.5 text-[13px] text-slate-200">{link.replace(/^https?:\/\//, "")}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={async () => { const r = await copyOrShare(link); flash(r === "copied" ? "Link copied" : r === "shared" ? "Shared" : "Couldn't copy. Press and hold the link to copy it."); }} className="btn-ghost">Copy link</button>
          <button onClick={async () => {
            try { if (navigator.share) { await navigator.share({ title: church.name, text: message }); return; } } catch { return; }
            const r = await copyOrShare(message); flash(r === "copied" ? "Message copied, ready to paste" : "Couldn't share.");
          }} className="btn-primary">Share</button>
        </div>
      </section>
      <p className="rounded-2xl border border-amber/25 bg-amber/[0.06] px-4 py-3 text-[12.5px] leading-relaxed text-amber/90">
        Following opens in the app soon. Until then this link opens aSTARinUS without following your church, so you may want to wait before sharing it widely.
      </p>
      <p className="text-center text-[12px] text-slate-500">{stats ? `${stats.followers.toLocaleString()} following. ` : ""}You see how many people follow, never who.</p>
    </div>
  );
}

// --- Church settings -------------------------------------------------------------
/** Up to three Bible passages for a post, as chips with the opening words of each. */
function Passages({ refs, onChange, flash }: { refs: string[]; onChange: (r: string[]) => void; flash: (m: string) => void }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const full = refs.length >= MAX_REFS;
  const add = (raw = text) => {
    const parts = splitRefs(raw);
    if (!parts.length) return;
    const next = [...refs];
    const bad: string[] = [];
    for (const part of parts) {
      const r = parseRef(part);
      if (!r) { bad.push(part); continue; }
      const label = refLabel(r.b, r.c, r.v, r.vEnd);
      if (!next.includes(label)) next.push(label);
    }
    if (next.length > MAX_REFS) flash(`Up to ${MAX_REFS} passages: kept the first ${MAX_REFS}.`);
    onChange(next.slice(0, MAX_REFS));
    setText(bad.join(", "));
    setErr(bad.length ? `${bad.length === 1 ? `“${bad[0]}” isn't` : "These aren't"} a Bible reference. Try e.g. John 1:1 or James 5:13–16.` : null);
  };
  return (
    <div>
      <span className="label">Passages <span className="normal-case tracking-normal text-slate-500">(optional, up to {MAX_REFS})</span></span>
      {refs.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {refs.map((ref) => (
            <li key={ref} className="flex items-start gap-2 rounded-xl border border-gold/25 bg-gold/[0.06] px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold text-gold">{ref}</span>
                <Preview refText={ref} />
              </span>
              <button type="button" aria-label={`Remove ${ref}`} onClick={() => onChange(refs.filter((x) => x !== ref))} className="-mr-1 shrink-0 px-1.5 text-[18px] leading-none text-slate-400">×</button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <div className="flex gap-2">
          <input className="field flex-1" placeholder={refs.length ? "Add another" : "e.g. John 1:1, James 5:13–16"} value={text}
            onChange={(e) => { setErr(null); const v = e.target.value; if (/[,;\n]\s*\S/.test(v) && v.length - text.length > 1) add(v); else setText(v); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }}
            onBlur={() => { if (text.trim() && parseRef(text)) add(); }} />
          <button type="button" onClick={() => add()} disabled={!text.trim()} className="btn-ghost shrink-0 px-4">Add</button>
        </div>
      )}
      {err && <p className="mt-1.5 text-[12.5px] text-amber">{err}</p>}
      <p className="mt-1.5 text-[11.5px] text-slate-500">{full ? `That's ${MAX_REFS}, the most a post can open.` : "Followers tap a passage to read it in the app's Bible."}</p>
    </div>
  );
}

/** The first words of a passage, so the leader can see they picked the right one. */
function Preview({ refText }: { refText: string }) {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => {
    const r = parseRef(refText);
    if (!r) return;
    let live = true;
    fetch(`/bible/kjv/${r.b}.json`).then((res) => (res.ok ? res.json() : null)).then((book: { c: (string | [string, number])[][] } | null) => {
      const vs = (book?.c[r.c - 1] ?? []).map((raw, i) => ({ n: i + 1, text: typeof raw === "string" ? raw : raw[0] }));
      if (!live || !vs.length) return;
      const from = r.v ?? 1;
      const v = vs.find((x) => x.n === from);
      if (!v) return setT(`There's no verse ${from} in this chapter.`);
      const words = plain(v.text);
      const span = r.v ? (r.vEnd && r.vEnd > r.v ? ` (verses ${r.v}–${Math.min(r.vEnd, vs.length)})` : "") : ` (whole chapter, ${vs.length} verses)`;
      setT(`${words.length > 90 ? `${words.slice(0, 88).trimEnd()}…` : words}${span}`);
    }).catch(() => {});
    return () => { live = false; };
  }, [refText]);
  return t ? <span className="mt-0.5 block font-reading text-[12.5px] italic leading-snug text-slate-300">“{t.replace(/ \((verses|whole).*$/, "")}”<span className="not-italic text-slate-500">{t.match(/ \((verses|whole).*$/)?.[0] ?? ""}</span></span> : null;
}

/** Support aSTARinUS: the app's own gift links (Stripe), opened in a new page so the church site stays open. */
function SupportTab() {
  const [monthly, setMonthly] = useState(true);
  const portal = portalLink();
  const amount = "block text-[26px] font-light leading-none text-[#E8D5A8] tabular-nums";
  const box = "rounded-2xl border border-gold/25 bg-gold/[0.06] py-4 text-center transition active:scale-[0.98]";
  const off = "pointer-events-none opacity-40";
  return (
    <div className="space-y-3">
      <h1 className="font-serif text-[26px] text-star">Support aSTARinUS</h1>
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-center">
        <Mark width={40} height={40} className="mx-auto" />
        <p className="mt-3 font-serif text-[20px] leading-snug text-star">Free for your church and everyone who follows it.</p>
        <p className="mt-2 text-[13.5px] leading-relaxed text-slate-400">If aSTARinUS has blessed your church, a gift helps keep it free for every church: the daily blessings, the Bible, and the servers that carry your announcements.</p>

        <div role="group" aria-label="How often" className="mx-auto mt-5 flex w-fit rounded-full border border-white/10 bg-white/[0.04] p-1 text-[13.5px]">
          {([true, false] as const).map((m) => (
            <button key={String(m)} aria-pressed={monthly === m} onClick={() => setMonthly(m)}
              className={`rounded-full px-5 py-1.5 transition ${monthly === m ? "bg-gold/[0.16] text-[#E8D5A8]" : "text-slate-400"}`}>{m ? "Monthly" : "Once"}</button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {monthly
            ? MONTHLY_AMOUNTS.map((a) => { const u = monthlyLink(a); return (
              <a key={a} href={u ?? undefined} target="_blank" rel="noopener noreferrer" className={`${box} ${u ? "" : off}`}>
                <span className={amount}>${a}</span><span className="mt-1.5 block text-[11px] tracking-wide text-slate-400">a month</span>
              </a>); })
            : TIP_AMOUNTS.map((a) => { const u = tipLink(a); return (
              <a key={a} href={u ?? undefined} target="_blank" rel="noopener noreferrer" className={`${box} ${u ? "" : off}`}>
                <span className={amount}>${a}</span><span className="mt-1.5 block text-[11px] tracking-wide text-slate-400">once</span>
              </a>); })}
        </div>
        {monthly
          ? <p className="mt-3 text-[13px] text-slate-400">Cancel any time with “Manage a monthly gift” below.</p>
          : <a href={tipLink("custom") ?? undefined} target="_blank" rel="noopener noreferrer" className={`btn-ghost mt-2 block w-full ${tipLink("custom") ? "" : off}`}>Choose your own amount</a>}
        {!tipsReady() && <p className="mt-3 rounded-xl bg-white/[0.04] px-4 py-3 text-sm text-slate-400">Payments aren't connected yet. Thank you for wanting to help.</p>}
      </section>
      <p className="px-1 text-center text-[11.5px] leading-relaxed text-slate-500">
        Amounts are in Canadian dollars. {monthly ? "A monthly gift renews each month until you cancel; Stripe emails a receipt each time." : "A one-time gift is a single payment."} Pay by card, Apple Pay or Google Pay, processed securely by Stripe. Gifts support <CompanyLink />, the company behind aSTARinUS, and aren't tax-deductible. Giving is never needed to post for your church.
      </p>
      {portal && <a href={portal} target="_blank" rel="noopener noreferrer" className="block text-center text-[13px] text-slate-300 underline decoration-white/20 underline-offset-4">Manage a monthly gift</a>}
    </div>
  );
}

function ChurchTab({ church, me, flash, onChurchChange }: { church: Church; me: string; flash: (m: string) => void; onChurchChange: () => Promise<void> }) {
  const [f, setF] = useState({ name: church.name, city: church.city, sign_as: church.sign_as, address: church.address ?? "", website: church.website ?? "", service_times: church.service_times ?? "" });
  const [leaders, setLeaders] = useState<Leader[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [nl, setNl] = useState({ email: "", name: "" });
  const changed = (Object.keys(f) as (keyof typeof f)[]).some((k) => f[k] !== (church[k] ?? ""));
  const loadLeaders = useCallback(() => listLeaders(church.id).then(setLeaders).catch(() => setLeaders([])), [church.id]);
  useEffect(() => { void loadLeaders(); }, [loadLeaders]);

  const save = async () => {
    if (f.name.trim().length < 2) return flash("Add your church's name.");
    const web = f.website.trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
    if (web && !/^[^\s/]+\.[^\s/]{2,}(\/\S*)?$/.test(web)) return flash("The website doesn’t look right, e.g. radarlade.com");
    const clean = { name: f.name.trim(), city: f.city.trim(), sign_as: f.sign_as.trim(), address: f.address.trim(), website: web, service_times: f.service_times.trim() };
    try { await updateChurch(church.id, clean); setF(clean); flash("Saved"); await onChurchChange(); }
    catch { flash("Couldn't save. Check your connection."); }
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nl.email.trim())) return flash("Enter their email address.");
    try {
      await addLeader(church.id, nl.email, nl.name);
      if (await emailChurchInvite(church.id, nl.email) === "sent") flash(`Added. We've emailed ${nl.email.trim().toLowerCase()} an invite.`);
      else {
        const r = await copyOrShare(inviteMessage(church.name, nl.name, nl.email), `${church.name} on aSTARinUS`);
        flash(r === "copied" ? "Added. An invite message is copied: paste it to them." : "Added. Ask them to sign in at astarinus.com/church.");
      }
      setNl({ email: "", name: "" }); setAdding(false); await loadLeaders();
    } catch { flash("Couldn't add them. They may already be a leader here."); }
  };

  return (
    <div className="space-y-3">
      <h1 className="font-serif text-[26px] text-star">Church</h1>
      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <label className="block"><span className="label">Church name</span><input className="field" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="block"><span className="label">City</span><input className="field" maxLength={40} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
        <label className="block"><span className="label">Sign posts as</span><input className="field" maxLength={60} placeholder={`e.g. Pastor David · ${church.name}`} value={f.sign_as} onChange={(e) => setF({ ...f, sign_as: e.target.value })} /></label>
        <div className="border-t border-white/[0.06] pt-3">
          <p className="mb-2 text-[12px] leading-relaxed text-slate-500">Optional. Shown to people deciding to follow, and to followers on your church's page in the app.</p>
          <div className="space-y-3">
            <label className="block"><span className="label">Address</span><input className="field" maxLength={120} autoComplete="street-address" placeholder="e.g. #123, ABC Street, Regina, SK, Canada" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
            <label className="block"><span className="label">Website</span><input className="field" maxLength={120} inputMode="url" autoCapitalize="none" placeholder="e.g. https://radarlade.com" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
              {church.website && !changed && <a href={siteUrl(church.website)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[12px] text-gold">Open {church.website} ↗</a>}
            </label>
            <label className="block"><span className="label">Service times</span><input className="field" maxLength={80} placeholder="e.g. Sundays 9am & 11am · Wed 6pm" value={f.service_times} onChange={(e) => setF({ ...f, service_times: e.target.value })} /></label>
          </div>
        </div>
        {changed && <button onClick={() => void save()} className="btn-primary w-full">Save</button>}
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
        <p className="text-[12.5px] text-slate-400">Leaders who can post</p>
        <ul className="divide-y divide-white/[0.06]">
          {leaders === null && <li className="py-3 text-sm text-slate-500">Loading…</li>}
          {leaders?.map((l) => (
            <li key={l.email} className="flex items-center gap-3 py-2.5">
              <Avatar name={l.name || l.email} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] text-slate-100">{l.name || l.email}{l.email === me ? " (you)" : ""}</span>
                <span className="block truncate text-[11.5px] text-slate-500">{l.last_seen_at ? l.email : `${l.email} · invited`}</span>
              </span>
              {l.email !== me && (
                <button onClick={async () => { if (!confirm(`Remove ${l.name || l.email} as a leader of ${church.name}?`)) return; try { await removeLeader(church.id, l.email); await loadLeaders(); } catch { flash("Couldn't remove them."); } }}
                  className="shrink-0 text-[12px] text-slate-500">Remove</button>
              )}
            </li>
          ))}
        </ul>
        {adding ? (
          <form onSubmit={add} className="space-y-2 pb-1 pt-2">
            <input className="field" placeholder="Their name, e.g. Funmi (media team)" maxLength={60} value={nl.name} onChange={(e) => setNl({ ...nl, name: e.target.value })} />
            <input className="field" type="email" placeholder="Their email" value={nl.email} onChange={(e) => setNl({ ...nl, email: e.target.value })} />
            <div className="flex gap-2"><button type="button" onClick={() => setAdding(false)} className="btn-ghost flex-1">Cancel</button><button className="btn-primary flex-1">Add leader</button></div>
            <p className="text-[11.5px] text-slate-500">They can post for {church.name} and add or remove other leaders.</p>
          </form>
        ) : (
          <button onClick={() => setAdding(true)} className="py-2 text-[13px] text-gold">+ Invite a leader</button>
        )}
      </section>
      <button onClick={() => void churchSignOut()} className="btn-ghost w-full">Sign out</button>
      <p className="text-center text-[11.5px] text-slate-500">Signed in as {me}</p>
    </div>
  );
}
