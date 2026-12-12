import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  addChurch, addChurchLeader, emailChurchInvite, listChurchPosts, loadChurches, removeChurchLeader, setChurchStatus, setPostTakenDown,
  type AdminChurch, type AdminChurchPost,
} from "../../lib/admin";
import { dayRange, followLink, inviteMessage, postRefs, postState, shortDay, siteUrl } from "../../lib/church";
import { localToday, toISO } from "../../lib/dates";
import { Pill, copyOrShare } from "../portal";

const fmtDay = shortDay;
const ago = (iso: string) => {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};
const COLORS = [["#2b2340", "#d8b4fe"], ["#1d3340", "#7dd3fc"], ["#2d3320", "#bef264"], ["#33261d", "#fdba74"], ["#3a1f2a", "#f9a8d4"]];
export const ChurchAvatar = ({ name, size = 38 }: { name: string; size?: number }) => {
  const [bg, fg] = COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full font-serif" style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.42 }}>{(name.trim()[0] ?? "?").toUpperCase()}</span>;
};
/** Active once a leader has signed in; Invited until then. */
export const churchState = (c: AdminChurch) => c.status === "paused" ? "paused" : c.leaders.some((l) => l.last_seen_at) ? "active" : "invited";

export function Churches({ flash }: { flash: (m: string) => void }) {
  const [view, setView] = useState<"churches" | "posts">("churches");
  const [churches, setChurches] = useState<AdminChurch[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const reload = useCallback(() => loadChurches().then(setChurches).catch(() => { setChurches([]); flash("Couldn't load churches. Check your connection."); }), [flash]);
  useEffect(() => { void reload(); }, [reload]);
  const church = churches?.find((c) => c.id === open) ?? null;

  if (church) return <ChurchDetail c={church} onBack={() => setOpen(null)} onChange={reload} flash={flash} />;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h1 className="font-serif text-[28px] text-star">Churches</h1>
        {!adding && <button onClick={() => { setAdding(true); setView("churches"); }} className="rounded-full bg-gold px-3.5 py-1.5 text-[13px] font-semibold text-[#14110a]">+ Add</button>}
      </div>
      <div role="tablist" className="mb-4 flex rounded-xl bg-white/[0.04] p-[3px]">
        {(["churches", "posts"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)}
            className={`flex-1 rounded-[10px] px-2 py-2 text-[12.5px] ${view === k ? "bg-[#1e2436] text-star" : "text-slate-400"}`}>
            {k === "churches" ? `Churches${churches ? ` · ${churches.length}` : ""}` : "Church posts"}
          </button>
        ))}
      </div>
      {adding && <AddChurch onDone={async (id) => { setAdding(false); await reload(); if (id) setOpen(id); }} flash={flash} />}
      {view === "churches" && !adding && <ChurchList churches={churches} onOpen={setOpen} />}
      {view === "posts" && <Posts flash={flash} />}
    </div>
  );
}

function ChurchList({ churches, onOpen }: { churches: AdminChurch[] | null; onOpen: (id: string) => void }) {
  if (!churches) return <div className="h-40 animate-pulse rounded-2xl bg-white/[0.03]" />;
  if (!churches.length) return <p className="rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-sm text-slate-500">No churches yet. Add one, and its pastor gets their own church site to post from.</p>;
  return (
    <>
      <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/10 bg-white/[0.03] px-4">
        {churches.map((c) => {
          const st = churchState(c), lead = c.leaders[0];
          return (
            <li key={c.id}>
              <button onClick={() => onOpen(c.id)} className="flex w-full items-center gap-3 py-3 text-left">
                <ChurchAvatar name={c.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-slate-100">{c.name}</span>
                  <span className="block truncate text-[12px] text-slate-500">
                    {[c.city, lead?.name || lead?.email, st === "invited" ? `invited ${ago(c.created_at)}` : `${c.followers.toLocaleString()} following`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {st === "active" ? <Pill tone="green">Active</Pill> : st === "invited" ? <Pill tone="amber">Invited</Pill> : <Pill tone="grey">Paused</Pill>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[12px] text-slate-500">Tap a church to see its leaders and link, or to pause it. A paused church's posts stop showing and its leaders can't post.</p>
    </>
  );
}

function AddChurch({ onDone, flash }: { onDone: (id?: string) => Promise<void>; flash: (m: string) => void }) {
  const [f, setF] = useState({ name: "", city: "", leader: "", email: "" });
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.name.trim().length < 2) return flash("Add the church's name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return flash("Add the leader's email address.");
    setBusy(true);
    try {
      const r = await addChurch(f.name, f.city, f.leader, f.email);
      const mailed = await emailChurchInvite(r.id, f.email);
      if (mailed === "sent") flash(`Church added. Invite emailed to ${f.email.trim().toLowerCase()}`);
      else {
        const sent = await copyOrShare(inviteMessage(f.name.trim(), f.leader, f.email), `${f.name.trim()} on aSTARinUS`);
        flash(sent === "copied" ? "Church added, but the email didn't send. An invite message is copied: paste it to them." : "Church added. Send them the invite from the church's page.");
      }
      await onDone(r.id);
    } catch { flash("Couldn't add the church. Check the details and your connection."); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mb-4 space-y-3 rounded-2xl border border-gold/25 bg-gold/[0.04] p-4">
      <h2 className="font-serif text-[22px] text-star">Add a church</h2>
      <div className="grid grid-cols-[1.4fr_1fr] gap-2">
        <label className="block"><span className="label">Church</span><input className="field" maxLength={60} placeholder="Grace Chapel" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="block"><span className="label">City</span><input className="field" maxLength={40} placeholder="Lagos" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
      </div>
      <label className="block"><span className="label">Pastor or leader</span><input className="field" maxLength={60} placeholder="Pastor Ade Okon" value={f.leader} onChange={(e) => setF({ ...f, leader: e.target.value })} /></label>
      <label className="block"><span className="label">Their email</span><input className="field" type="email" placeholder="ade@example.org" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <div className="flex gap-2"><button type="button" onClick={() => void onDone()} className="btn-ghost flex-1">Cancel</button><button disabled={busy} className="btn-primary flex-1">{busy ? "Adding…" : "Add church"}</button></div>
      <p className="text-[12px] leading-relaxed text-slate-500">We email them an invite straight away. They sign in at astarinus.com/church with this email and never see this admin. You can also copy the invite from the church’s page.</p>
    </form>
  );
}

function ChurchDetail({ c, onBack, onChange, flash }: { c: AdminChurch; onBack: () => void; onChange: () => Promise<void>; flash: (m: string) => void }) {
  const [nl, setNl] = useState({ name: "", email: "" });
  const [adding, setAdding] = useState(false);
  const st = churchState(c);
  const toggle = async () => {
    const pause = c.status === "active";
    if (pause && !confirm(`Pause ${c.name}? Its posts stop showing and its leaders can't post until you resume it.`)) return;
    try { await setChurchStatus(c.id, pause ? "paused" : "active"); flash(pause ? "Paused" : "Resumed"); await onChange(); }
    catch { flash("Couldn't change that. Check your connection."); }
  };
  const copyInvite = async (name: string, email: string) => {
    const r = await copyOrShare(inviteMessage(c.name, name, email), `${c.name} on aSTARinUS`);
    flash(r === "copied" ? "Invite message copied: paste it to them." : r === "shared" ? "Shared" : "Couldn't copy the message.");
  };
  const invite = async (name: string, email: string) => {
    const r = await emailChurchInvite(c.id, email);
    if (r === "sent") flash(`Invite emailed to ${email}`);
    else if (r === "recent") flash("An invite went to them a few minutes ago. Try again later, or copy it.");
    else await copyInvite(name, email);
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nl.email.trim())) return flash("Enter their email address.");
    try { await addChurchLeader(c.id, nl.email, nl.name); await invite(nl.name, nl.email); setNl({ name: "", email: "" }); setAdding(false); await onChange(); }
    catch { flash("Couldn't add them. They may already be a leader here."); }
  };
  return (
    <div className="space-y-3">
      <button onClick={onBack} className="text-[13px] text-gold">‹ Churches</button>
      <div className="flex items-center gap-3">
        <ChurchAvatar name={c.name} size={48} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-serif text-[26px] leading-tight text-star">{c.name}</h1>
          <p className="text-[12.5px] text-slate-400">{c.city || " "}</p>
        </div>
        {st === "active" ? <Pill tone="green">Active</Pill> : st === "invited" ? <Pill tone="amber">Invited</Pill> : <Pill tone="grey">Paused</Pill>}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-white/[0.04] px-3.5 py-3"><span className="block font-serif text-[24px] leading-none text-star">{c.followers.toLocaleString()}</span><span className="mt-1 block text-[11.5px] text-slate-400">following</span></div>
        <div className="rounded-2xl bg-white/[0.04] px-3.5 py-3"><span className="block font-serif text-[24px] leading-none text-star">{c.posts_7.toLocaleString()}</span><span className="mt-1 block text-[11.5px] text-slate-400">posts this week</span></div>
      </div>
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
        <p className="text-[12.5px] text-slate-400">Leaders</p>
        <ul className="divide-y divide-white/[0.06]">
          {c.leaders.map((l) => (
            <li key={l.email} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] text-slate-100">{l.name || l.email}</span>
                <span className="block truncate text-[11.5px] text-slate-500">{l.email} · {l.last_seen_at ? `last in ${ago(l.last_seen_at)}` : "hasn't signed in yet"}</span>
              </span>
              {!l.last_seen_at && <>
                <button onClick={() => void invite(l.name, l.email)} className="shrink-0 text-[12px] text-gold">Email invite</button>
                <button onClick={() => void copyInvite(l.name, l.email)} className="shrink-0 text-[12px] text-slate-400">Copy</button>
              </>}
              {c.leaders.length > 1 && (
                <button onClick={async () => { if (!confirm(`Remove ${l.name || l.email}?`)) return; try { await removeChurchLeader(c.id, l.email); await onChange(); } catch { flash("Couldn't remove them."); } }}
                  className="shrink-0 text-[12px] text-slate-500">Remove</button>
              )}
            </li>
          ))}
        </ul>
        {adding ? (
          <form onSubmit={add} className="space-y-2 pb-1 pt-2">
            <input className="field" placeholder="Name" maxLength={60} value={nl.name} onChange={(e) => setNl({ ...nl, name: e.target.value })} />
            <input className="field" type="email" placeholder="Email" value={nl.email} onChange={(e) => setNl({ ...nl, email: e.target.value })} />
            <div className="flex gap-2"><button type="button" onClick={() => setAdding(false)} className="btn-ghost flex-1">Cancel</button><button className="btn-primary flex-1">Add leader</button></div>
          </form>
        ) : <button onClick={() => setAdding(true)} className="py-2 text-[13px] text-gold">+ Add a leader</button>}
      </section>
      {(c.address || c.website || c.service_times) && (
        <section className="space-y-1 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[13px] text-slate-200">
          <p className="text-[12.5px] text-slate-400">Details the church added</p>
          {c.address && <p>{c.address}</p>}
          {c.service_times && <p>{c.service_times}</p>}
          {c.website && <a href={siteUrl(c.website)} target="_blank" rel="noreferrer" className="block break-all text-gold">{c.website} ↗</a>}
        </section>
      )}
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[13px]">
        <p className="text-[12.5px] text-slate-400">Follow link</p>
        <p className="mt-1 break-all text-slate-200">{followLink(c.slug).replace(/^https?:\/\//, "")}</p>
        <p className="mt-1 text-[11.5px] text-slate-500">Works once following opens in the app.</p>
      </section>
      <button onClick={() => void toggle()} className={c.status === "active" ? "btn-ghost w-full text-red-300" : "btn-primary w-full"}>{c.status === "active" ? "Pause this church" : "Resume this church"}</button>
    </div>
  );
}

function Posts({ flash }: { flash: (m: string) => void }) {
  const [posts, setPosts] = useState<AdminChurchPost[] | null>(null);
  const reload = useCallback(() => listChurchPosts().then(setPosts).catch(() => setPosts([])), []);
  useEffect(() => { void reload(); }, [reload]);
  const today = toISO(localToday());
  if (!posts) return <div className="h-40 animate-pulse rounded-2xl bg-white/[0.03]" />;
  if (!posts.length) return <p className="rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-sm text-slate-500">No church posts yet.</p>;
  const take = async (p: AdminChurchPost, down: boolean) => {
    if (down && !confirm(`Take down “${p.title}”? It stops showing, and ${p.churches?.name ?? "the church"} sees that it was taken down.`)) return;
    try { await setPostTakenDown(p.id, down); flash(down ? "Taken down" : "Put back"); await reload(); } catch { flash("Couldn't change that."); }
  };
  return (
    <>
      <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/10 bg-white/[0.03] px-4">
        {posts.map((p) => {
          const s = postState(p, today);
          return (
            <li key={p.id} className="py-3">
              <p className="text-[10.5px] uppercase tracking-[0.15em] text-gold">{p.churches?.name ?? "Church"} · {ago(p.created_at)}</p>
              <p className={`mt-0.5 text-[14px] font-semibold ${s === "taken_down" ? "text-slate-400" : "text-star"}`}>{p.title}</p>
              {p.body && <p className="text-[12.5px] text-slate-300">{p.body}</p>}
              {postRefs(p).length > 0 && <p className="mt-0.5 text-[12px] text-gold/80">{postRefs(p).join(" · ")}</p>}
              <div className="mt-1 flex items-center justify-between gap-3 text-[12px] text-slate-400">
                <span>{s === "taken_down" ? `Taken down ${p.taken_down_at ? ago(p.taken_down_at) : ""}` : `${dayRange(p.starts_on, p.ends_on)} · by ${p.author_email}`}</span>
                {s === "showing" ? <Pill tone="green">Showing</Pill> : s === "scheduled" ? <Pill tone="blue">Scheduled</Pill> : s === "ended" ? <Pill tone="grey">Ended</Pill> : <Pill tone="red">Taken down</Pill>}
              </div>
              {s === "taken_down"
                ? <button onClick={() => void take(p, false)} className="mt-1.5 text-[12px] text-slate-400">Put it back</button>
                : s !== "ended" && <button onClick={() => void take(p, true)} className="mt-1.5 text-[12px] text-red-300">Take down</button>}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[12px] text-slate-500">Posts go out straight away. You can take one down; the church sees that it was taken down.</p>
    </>
  );
}
