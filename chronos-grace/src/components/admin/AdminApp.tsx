import { Dashboard } from "./Dashboard";
import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import {
  adminDb, currentStaff, recordGift, deleteContent, listContent, listLog, listStaff, requestRecording, saveContent, sendSignInLink, signOut, signedInEmail, upsertStaff, verifySignInCode,
  type BlessingSlot, type ContentItem, type Kind, type LogEntry, type Staff, type Status,
} from "../../lib/admin";
import { loadChapter, parseRef, plain, refLabel, type Translation } from "../../lib/bible";
import { formatDate, localToday, parseISODate, toISO } from "../../lib/dates";
import { pickVoice } from "../../lib/speech";
import { APP_NAME } from "../../lib/brand";
import { Wordmark } from "../Wordmark";
import { DateField } from "../DateField";
import { Mark } from "../icons";
import { CodeSignIn } from "../CodeSignIn";
import { BottomBar, I } from "../portal";
import { Churches } from "./Churches";

const SLOT_LABEL: Record<BlessingSlot, string> = {
  greeting: "Greeting", day: "Day line", prayer: "Prayer", milestone_prayer: "Milestone prayer", closing: "Closing",
};
const STATUS_STYLE: Record<Status, string> = {
  draft: "bg-white/10 text-slate-300", submitted: "bg-amber/20 text-amber", approved: "bg-emerald-500/15 text-emerald-300",
  rejected: "bg-red-500/15 text-red-300", retired: "bg-white/5 text-slate-500",
};
const STATUS_LABEL: Record<Status, string> = { draft: "Draft", submitted: "Awaiting approval", approved: "Published", rejected: "Sent back", retired: "Retired" };

/** Read text aloud with the phone's own voice: a free preview before approving. */
function preview(text: string) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.9;
  const v = pickVoice();
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

const fmtDay = (iso: string | null) => (iso ? formatDate(parseISODate(iso)!, true) : "");

// =============================================================================
export function AdminApp() {
  const [state, setState] = useState<"loading" | "signed-out" | "not-staff" | "pastor" | "ready">("loading");
  const [me, setMe] = useState<Staff | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!adminDb) { setState("signed-out"); return; }
    const e = await signedInEmail();
    setEmail(e);
    if (!e) { setState("signed-out"); return; }
    const s = await currentStaff();
    setMe(s);
    // Pastors now use the church site; this admin is for the aSTARinUS team only.
    setState(!s ? "not-staff" : s.role === "admin" ? "ready" : "pastor");
  }, []);
  useEffect(() => {
    void refresh();
    const sub = adminDb?.auth.onAuthStateChange(() => { void refresh(); });
    return () => sub?.data.subscription.unsubscribe();
  }, [refresh]);

  return (
    <main className="min-h-[100dvh] bg-[#0a0e19] text-slate-100">
      <div className="mx-auto max-w-6xl px-4 pb-28 pt-[max(1rem,var(--sat))]">
        <header className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Mark />
            <span className="text-[12px] font-medium tracking-[0.3em]"><Wordmark /><span className="text-gold/80"> · Admin</span></span>
          </div>
          {state === "ready" && me && <span className="hidden text-xs text-slate-500 sm:inline">{me.display_name || me.email}</span>}
        </header>
        {state === "loading" && <p className="text-slate-400">Loading…</p>}
        {state === "signed-out" && (adminDb
          ? <CodeSignIn title="Sign in" intro={`For the ${APP_NAME} team. We'll email you a 6-digit sign-in code.`}
              footer="Pastors and church leaders: please use astarinus.com/church." send={sendSignInLink} verify={verifySignInCode} />
          : <p className="text-slate-400">The admin works once the {APP_NAME} cloud (Supabase) is connected.</p>)}
        {(state === "not-staff" || state === "pastor") && (
          <div className="mx-auto mt-12 max-w-sm rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            {state === "pastor"
              ? <><p className="text-slate-200">Pastors now post on the church site.</p><p className="mt-1 text-sm text-slate-400">This admin is for the {APP_NAME} team. <a href="/church/" className="text-gold">Open the church site</a>.</p></>
              : <><p className="text-slate-200">{email} isn't on the {APP_NAME} team.</p><p className="mt-1 text-sm text-slate-400">Pastors and church leaders: please use <a href="/church/" className="text-gold">astarinus.com/church</a>.</p></>}
            <button onClick={() => void signOut()} className="btn-ghost mt-4 w-full">Use a different email</button>
          </div>
        )}
        {state === "ready" && me && <Console me={me} />}
      </div>
    </main>
  );
}

// =============================================================================
type Tab = "dashboard" | "churches" | "content" | "gifts" | "more";
type More = "menu" | "team" | "log";

function Console({ me }: { me: Staff }) {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [kind, setKind] = useState<Kind>("announcement");
  const [more, setMore] = useState<More>("menu");
  const [items, setItems] = useState<ContentItem[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [editing, setEditing] = useState<Partial<ContentItem> & { kind: Kind } | null>(null);
  const [toast, setToast] = useState("");
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2800); };

  const reload = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([listContent(), listStaff()]);
      setItems(c); setStaff(s);
    } catch { flash("Couldn't load. Check your connection."); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, more, kind]);

  const nameOf = (email: string) => staff.find((s) => s.email === email)?.display_name || email;
  const act = async (item: ContentItem, change: Partial<ContentItem>, msg: string) => {
    try {
      const saved = await saveContent({ ...item, ...change });
      if (change.status === "approved" && (saved.kind === "blessing_line" || saved.kind === "verse_pick")) {
        requestRecording(saved).catch(() => { /* recording service unavailable: stays "queued" */ });
      }
      flash(msg);
      await reload();
    } catch { flash("That didn't save. Check your connection and try again."); }
  };
  const list = items.filter((i) => i.kind === kind);
  const go = (t: Tab) => { setTab(t); setEditing(null); if (t === "more") setMore("menu"); };

  return (
    <>
      <div className={tab === "dashboard" ? "" : "mx-auto max-w-3xl"}>
        {tab === "dashboard" && <Dashboard onChurches={() => go("churches")} />}
        {tab === "churches" && <Churches flash={flash} />}
        {tab === "gifts" && <><h1 className="mb-4 font-serif text-[28px] text-star">Gifts</h1><Gifts flash={flash} /></>}
        {tab === "more" && more === "menu" && <MoreMenu me={me} onPick={setMore} />}
        {tab === "more" && more !== "menu" && (
          <>
            <button onClick={() => setMore("menu")} className="mb-3 text-[13px] text-gold">‹ More</button>
            {more === "team" && <Team staff={staff} me={me} onChange={reload} flash={flash} />}
            {more === "log" && <><h1 className="mb-4 font-serif text-[28px] text-star">Activity</h1><Activity nameOf={nameOf} /></>}
          </>
        )}

        {tab === "content" && (
          <>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h1 className="font-serif text-[28px] text-star">Content</h1>
              {!editing && <button onClick={() => setEditing(newItem(kind))} className="rounded-full bg-gold px-3.5 py-1.5 text-[13px] font-semibold text-[#14110a]">+ New</button>}
            </div>
            <div role="tablist" className="mb-2 flex rounded-xl bg-white/[0.04] p-[3px]">
              {(["verse_pick", "announcement", "blessing_line"] as Kind[]).map((k) => (
                <button key={k} role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setEditing(null); }}
                  className={`flex-1 rounded-[10px] px-2 py-2 text-[12.5px] ${kind === k ? "bg-[#1e2436] text-star" : "text-slate-400"}`}>{KIND_LABEL[k]}</button>
              ))}
            </div>
            <p className="mb-4 text-[12px] text-slate-500">For everyone using {APP_NAME}. Only the admin team posts these; churches post to their own followers on the church site.</p>
            {editing && (
              <Editor item={editing} onCancel={() => setEditing(null)} flash={flash}
                onSaved={async () => { setEditing(null); await reload(); }} />
            )}
            {!editing && (
              <ul className="space-y-3">
                {list.length === 0 && <li className="rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-sm text-slate-500">Nothing here yet.</li>}
                {list.map((item) => (
                  <Card key={item.id} item={item} author={nameOf(item.author_email)} onEdit={() => setEditing(item)} onAct={act}
                    onDelete={async () => { if (!confirm("Delete this for good?")) return; try { await deleteContent(item.id); flash("Deleted"); await reload(); } catch { flash("Couldn't delete."); } }} />
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <BottomBar<Tab> value={tab} onChange={go} items={[
        { key: "dashboard", label: "Dashboard", icon: I.chart }, { key: "churches", label: "Churches", icon: I.church },
        { key: "content", label: "Content", icon: I.pen }, { key: "gifts", label: "Gifts", icon: I.heart }, { key: "more", label: "More", icon: I.more },
      ]} />
      {toast && <div role="status" className="glass fixed bottom-24 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-full px-4 py-2 text-center text-sm text-slate-200">{toast}</div>}
    </>
  );
}

const KIND_LABEL: Record<Kind, string> = { verse_pick: "Verse picks", announcement: "Announcements", blessing_line: "Blessings" };

function MoreMenu({ me, onPick }: { me: Staff; onPick: (m: More) => void }) {
  const Row = ({ icon, title, sub, onClick, href }: { icon: ReactNode; title: string; sub: string; onClick?: () => void; href?: string }) => {
    const body = (
      <>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold/[0.12] text-gold">{icon}</span>
        <span className="min-w-0 flex-1"><span className="block text-[14.5px] text-slate-100">{title}</span><span className="block text-[12px] text-slate-500">{sub}</span></span>
        <span aria-hidden className="text-gold">›</span>
      </>
    );
    return href
      ? <a href={href} className="flex items-center gap-3 px-4 py-3.5">{body}</a>
      : <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">{body}</button>;
  };
  return (
    <div>
      <h1 className="mb-4 font-serif text-[28px] text-star">More</h1>
      <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        <Row icon={I.gear} title="Team" sub="Who can open this admin" onClick={() => onPick("team")} />
        <Row icon={I.pen} title="Activity" sub="Every change, who made it and when" onClick={() => onPick("log")} />
        <Row icon={I.church} title="Open the church site" sub="astarinus.com/church, as church leaders see it" href="/church/" />
      </div>
      <button onClick={() => void signOut()} className="btn-ghost mt-4 w-full">Sign out</button>
      <p className="mt-2 text-center text-[11.5px] text-slate-500">Signed in as {me.email}</p>
    </div>
  );
}

function newItem(kind: Kind): Partial<ContentItem> & { kind: Kind } {
  const today = toISO(localToday());
  if (kind === "verse_pick") return { kind, payload: { ref: "", translation: "kjv" }, starts_on: today, show_credit: true };
  if (kind === "announcement") return { kind, payload: { title: "", body: "", ref: "" }, starts_on: today, ends_on: today, show_credit: false };
  return { kind, payload: { slot: "prayer", text: "" } };
}

/** What an item says, as one line of text (for previews and listening). */
function spokenText(item: Partial<ContentItem>, verseText?: string) {
  const p = item.payload ?? {};
  if (item.kind === "verse_pick") return `${p.ref ?? ""}. ${verseText ?? ""}`;
  if (item.kind === "announcement") return `${p.title ?? ""}. ${p.body ?? ""}`;
  return p.text ?? "";
}

function useVerseText(ref?: string, t: Translation = "kjv") {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    setText(null);
    const r = ref ? parseRef(ref) : null;
    if (!r || !r.v) return;
    let alive = true;
    loadChapter(t, r.b, r.c).then((vs) => {
      if (!alive) return;
      const end = r.vEnd ?? r.v!;
      setText(vs.filter((v) => v.n >= r.v! && v.n <= end).map((v) => plain(v.text)).join(" ") || null);
    }).catch(() => {});
    return () => { alive = false; };
  }, [ref, t]);
  return text;
}

// --- A content card --------------------------------------------------------------
function Card({ item, author, onEdit, onAct, onDelete }: {
  item: ContentItem; author: string; onEdit: () => void; onAct: (i: ContentItem, c: Partial<ContentItem>, msg: string) => void; onDelete: () => void;
}) {
  const verse = useVerseText(item.kind === "verse_pick" ? item.payload.ref : undefined, item.payload.translation ?? "kjv");
  const p = item.payload;
  const live = item.status === "approved";
  return (
    <li className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className={`rounded-full px-2 py-0.5 font-medium ${live ? STATUS_STYLE.approved : STATUS_STYLE.draft}`}>{live ? "Published" : "Draft"}</span>
        <span className="text-slate-500">
          {item.kind === "verse_pick" && `Verse for ${fmtDay(item.starts_on)}`}
          {item.kind === "announcement" && `Shows ${fmtDay(item.starts_on)} – ${fmtDay(item.ends_on)}`}
          {item.kind === "blessing_line" && SLOT_LABEL[p.slot ?? "prayer"]}
          {" · "}{author}{item.show_credit ? " · credited" : ""}
        </span>
        {live && item.kind !== "announcement" && <span className="text-slate-500">{item.recorded_at ? "· recorded" : "· recording queued"}</span>}
      </div>
      <div className="mt-2">
        {item.kind === "verse_pick" && (
          <>
            <p className="text-sm font-medium text-gold">{p.ref} · {(p.translation ?? "kjv").toUpperCase()}</p>
            <p className="font-reading mt-1 text-[15px] leading-relaxed text-slate-200">{verse ?? "…"}</p>
          </>
        )}
        {item.kind === "announcement" && (
          <>
            <p className="font-medium text-slate-100">{p.title}</p>
            {p.body && <p className="mt-0.5 text-sm text-slate-300">{p.body}</p>}
            {p.ref && <p className="mt-1 text-xs text-gold">Opens {p.ref}</p>}
          </>
        )}
        {item.kind === "blessing_line" && <p className="font-serif text-lg italic text-star/90">“{p.text}”</p>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <button onClick={() => preview(spokenText(item, verse ?? undefined))} className="rounded-full border border-white/10 px-3 py-1.5 text-slate-300">▶ Listen</button>
        <button onClick={onEdit} className="rounded-full border border-white/10 px-3 py-1.5 text-slate-300">Edit</button>
        {!live && <button onClick={() => onAct(item, { status: "approved", review_note: null }, "Published")} className="rounded-full bg-emerald-500/15 px-3 py-1.5 text-emerald-300">Publish</button>}
        {live && <button onClick={() => onAct(item, { status: "retired" }, "Retired")} className="rounded-full border border-white/10 px-3 py-1.5 text-slate-400">Retire</button>}
        <button onClick={onDelete} className="rounded-full px-3 py-1.5 text-slate-500">Delete</button>
      </div>
    </li>
  );
}

// --- Editor ------------------------------------------------------------------------
function Editor({ item, onCancel, onSaved, flash }: {
  item: Partial<ContentItem> & { kind: Kind }; onCancel: () => void; onSaved: () => void; flash: (m: string) => void;
}) {
  const [d, setD] = useState(item);
  const p = d.payload ?? {};
  const set = (patch: Partial<ContentItem["payload"]>) => setD({ ...d, payload: { ...p, ...patch } });
  const ref = p.ref ? parseRef(p.ref) : null;
  const verse = useVerseText(d.kind === "verse_pick" ? p.ref : undefined, p.translation ?? "kjv");
  const [busy, setBusy] = useState(false);

  const problem = useMemo(() => {
    if (d.kind === "verse_pick") {
      if (!ref || !ref.v) return "Enter a verse reference such as Luke 2:11 or Psalm 23:1–3.";
      if (!verse) return "That verse couldn't be found.";
    }
    if (d.kind === "announcement") {
      if (!p.title?.trim()) return "Add a title.";
      if ((d.ends_on ?? "") < (d.starts_on ?? "")) return "The end date is before the start date.";
      if (p.ref && !parseRef(p.ref)) return "The passage to open isn't a valid reference.";
    }
    if (d.kind === "blessing_line" && !(p.text ?? "").trim()) return "Write the line.";
    return null;
  }, [d, ref, verse, p]);

  const save = async (status: Status) => {
    if (problem) return flash(problem);
    setBusy(true);
    try {
      const normalized = d.kind === "verse_pick" && ref ? { ...d, payload: { ...p, ref: refLabel(ref.b, ref.c, ref.v, ref.vEnd) } } : d;
      const saved = await saveContent({ ...normalized, status });
      if (status === "approved" && saved.kind !== "announcement") requestRecording(saved).catch(() => {});
      flash(status === "approved" ? "Published" : "Saved as draft");
      onSaved();
    } catch {
      flash("That didn't save. You may not have permission for this change.");
    } finally { setBusy(false); }
  };

  return (
    <div className="mb-5 space-y-4 rounded-2xl border border-gold/20 bg-gold/[0.03] p-4">
      {d.kind === "verse_pick" && (
        <>
          <DateField schedule label="Day" value={d.starts_on ?? ""} onChange={(v) => setD({ ...d, starts_on: v })} />
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <label className="block"><span className="label">Verse</span>
              <input className="field" placeholder="e.g. Luke 2:11" value={p.ref ?? ""} onChange={(e) => set({ ref: e.target.value })} />
            </label>
            <label className="block"><span className="label">Translation</span>
              <select className="field" value={p.translation ?? "kjv"} onChange={(e) => set({ translation: e.target.value as Translation })}>
                <option value="kjv">KJV</option><option value="web">WEB</option><option value="bsb">BSB</option>
              </select>
            </label>
          </div>
          {verse && <p className="font-reading rounded-xl bg-white/[0.04] px-4 py-3 text-[15px] leading-relaxed text-slate-200">{verse}</p>}
          <p className="text-xs text-slate-500">Everyone gets this verse on that day. On someone's milestone day, their milestone verse is shown instead.</p>
        </>
      )}
      {d.kind === "announcement" && (
        <>
          <label className="block"><span className="label">Title</span>
            <input className="field" maxLength={60} placeholder="e.g. Advent begins today" value={p.title ?? ""} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <label className="block"><span className="label">Message <span className="normal-case tracking-normal text-slate-500">(optional, up to 160 characters)</span></span>
            <textarea className="field min-h-[72px]" maxLength={160} value={p.body ?? ""} onChange={(e) => set({ body: e.target.value })} />
          </label>
          <label className="block"><span className="label">Opens a passage <span className="normal-case tracking-normal text-slate-500">(optional)</span></span>
            <input className="field" placeholder="e.g. Luke 1" value={p.ref ?? ""} onChange={(e) => set({ ref: e.target.value })} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <DateField schedule label="First day" value={d.starts_on ?? ""} onChange={(v) => setD({ ...d, starts_on: v })} />
            <DateField schedule label="Last day" value={d.ends_on ?? ""} onChange={(v) => setD({ ...d, ends_on: v })} />
          </div>
        </>
      )}
      {d.kind === "blessing_line" && (
        <>
          <label className="block"><span className="label">Part of the blessing</span>
            <select className="field" value={p.slot ?? "prayer"} onChange={(e) => set({ slot: e.target.value as BlessingSlot })}>
              {Object.entries(SLOT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="block"><span className="label">Words <span className="normal-case tracking-normal text-slate-500">(no names; spoken to everyone)</span></span>
            <textarea className="field min-h-[84px]" maxLength={240} value={p.text ?? ""} onChange={(e) => set({ text: e.target.value })} />
          </label>
        </>
      )}
      {d.kind !== "blessing_line" && (
        <label className="flex items-center gap-3 text-sm text-slate-300">
          <input type="checkbox" checked={!!d.show_credit} onChange={(e) => setD({ ...d, show_credit: e.target.checked })} className="h-4 w-4 accent-[#F5B041]" />
          Show my name with this in the app
        </label>
      )}
      {problem && <p className="text-sm text-amber">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => preview(spokenText(d, verse ?? undefined))} className="btn-ghost">▶ Listen</button>
        <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
        <span className="flex-1" />
        <button type="button" disabled={busy} onClick={() => save("draft")} className="btn-ghost">Save draft</button>
        <button type="button" disabled={busy || !!problem} onClick={() => save("approved")} className="btn-primary">Publish</button>
      </div>
    </div>
  );
}

// --- Team: who can open this admin ---------------------------------------------------
function Team({ staff, me, onChange, flash }: { staff: Staff[]; me: Staff; onChange: () => void; flash: (m: string) => void }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) return flash("Enter their email address.");
    if (!confirm(`${name || email} will be able to do everything in this admin, including pausing churches and recording gifts. Add them?`)) return;
    try {
      await upsertStaff({ email, role: "admin", display_name: name.trim(), active: true });
      flash(`Added. Ask ${name || "them"} to sign in at astarinus.com/admin with ${email}.`);
      setEmail(""); setName(""); setOpen(false);
      onChange();
    } catch { flash("Couldn't add them."); }
  };
  const team = staff.filter((s) => s.role === "admin");
  const old = staff.filter((s) => s.role !== "admin" && s.active);
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-[28px] text-star">Team</h1>
      <p className="text-[13px] text-slate-400">People who can open this admin. Pastors and church leaders use the church site instead and are added under Churches.</p>
      <ul className="divide-y divide-white/5 rounded-2xl border border-white/10 bg-white/[0.02]">
        {team.map((s) => (
          <li key={s.email} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0">
              <span className="block truncate text-slate-100">{s.display_name || s.email}{s.email === me.email ? " (you)" : ""}{s.active ? "" : <span className="text-xs text-slate-500"> · removed</span>}</span>
              <span className="block truncate text-xs text-slate-500">{s.email}</span>
            </span>
            {s.email !== me.email && (
              <button onClick={async () => { await upsertStaff({ ...s, active: !s.active }); onChange(); }} className="shrink-0 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300">
                {s.active ? "Remove access" : "Restore access"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {open ? (
        <form onSubmit={add} className="space-y-3 rounded-2xl border border-gold/20 bg-gold/[0.03] p-4">
          <input className="field" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          <input className="field" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <div className="flex gap-2"><button type="button" onClick={() => setOpen(false)} className="btn-ghost flex-1">Cancel</button><button className="btn-primary flex-1">Add to the team</button></div>
        </form>
      ) : <button onClick={() => setOpen(true)} className="text-[13px] text-gold">+ Add someone to the team</button>}
      {old.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <p className="text-[13px] text-slate-300">Old pastor access</p>
          <p className="mt-0.5 text-[12px] text-slate-500">From before the church site. They can no longer use this admin; add their church under Churches instead.</p>
          <ul className="mt-2 space-y-2">
            {old.map((s) => (
              <li key={s.email} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate text-slate-300">{s.display_name || s.email} <span className="text-slate-500">· {s.email}</span></span>
                <button onClick={async () => { await upsertStaff({ ...s, active: false }); onChange(); }} className="shrink-0 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-400">Remove</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// --- Activity log --------------------------------------------------------------------------
function Activity({ nameOf }: { nameOf: (email: string) => string }) {
  const [log, setLog] = useState<LogEntry[] | null>(null);
  useEffect(() => { listLog().then(setLog).catch(() => setLog([])); }, []);
  if (!log) return <p className="text-slate-400">Loading…</p>;
  return (
    <ul className="divide-y divide-white/5 rounded-2xl border border-white/10 bg-white/[0.02] text-sm">
      {log.length === 0 && <li className="px-4 py-6 text-center text-slate-500">No activity yet.</li>}
      {log.map((l) => {
        const [op, status] = l.action.split(":");
        const d = l.detail as LogEntry["detail"] & { church?: string };
        if (op === "church" || op === "church_post") {
          const verb = op === "church"
            ? { added: "added the church", paused: "paused", resumed: "resumed", first_sign_in: "signed in for the first time ·", invite_sent: `emailed an invite to ${(d as { to?: string })?.to ?? ""} ·` }[status] ?? status
            : { posted: "posted", edited: "edited", ended: "ended", taken_down: "took down", restored: "put back" }[status] ?? status;
          return (
            <li key={l.id} className="flex gap-3 px-4 py-2.5">
              <span className="w-28 shrink-0 text-xs text-slate-500">{new Date(l.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
              <span className="min-w-0 text-slate-300">
                <b className="font-medium text-slate-100">{status === "first_sign_in" ? (d as { name?: string })?.name || l.actor : nameOf(l.actor)}</b> {verb}{" "}
                <span className="text-slate-400">{op === "church_post" ? `“${String(d?.payload?.title ?? "").slice(0, 60)}” · ${d?.church ?? ""}` : d?.church ?? ""}</span>
              </span>
            </li>
          );
        }
        const what = l.detail?.payload?.ref || l.detail?.payload?.title || l.detail?.payload?.text || l.detail?.kind || "";
        return (
          <li key={l.id} className="flex gap-3 px-4 py-2.5">
            <span className="w-28 shrink-0 text-xs text-slate-500">{new Date(l.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
            <span className="min-w-0 text-slate-300">
              <b className="font-medium text-slate-100">{nameOf(l.actor)}</b>{" "}
              {op === "delete" ? "deleted" : op === "insert" ? "created" : "updated"}{status ? ` (${STATUS_LABEL[status as Status]?.toLowerCase() ?? status})` : ""}{" "}
              <span className="text-slate-400">{String(what).slice(0, 70)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Record a gift made outside Stripe (a transfer, cash): the giver's app shows the violet heart and says thank you. */
function Gifts({ flash }: { flash: (m: string) => void }) {
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) return flash("Enter the giver's email address.");
    setBusy(true);
    try {
      const r = await recordGift(email, note);
      if (r === "ok") { flash(`Recorded. ${email} will see the violet heart and hear a thank-you on their next blessing.`); setEmail(""); setNote(""); }
      else flash("No aSTARinUS account has that email. They need to add their email in the app first.");
    } catch { flash("Couldn't record that gift."); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="space-y-3 rounded-2xl border border-[#B98BFF]/25 bg-[#B98BFF]/[0.04] p-4">
      <p className="text-sm text-slate-300">Record a gift made another way (a bank transfer, cash). The giver sees a violet heart beside their name, pulsing for a week, and hears a thank-you on their next blessing. Gifts through Stripe are recorded on their own.</p>
      <input className="field" type="email" placeholder="The giver's email, as used in the app" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="field" placeholder="Note for your records (optional), e.g. Transfer, 5 Dec" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
      <button disabled={busy} className="btn-primary w-full sm:w-auto">Record gift</button>
    </form>
  );
}
