import { Dashboard } from "./Dashboard";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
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

type Section = "dashboard" | "review" | "verse_pick" | "announcement" | "blessing_line" | "team" | "gifts" | "log";

const SLOT_LABEL: Record<BlessingSlot, string> = {
  greeting: "Greeting", day: "Day line", prayer: "Prayer", milestone_prayer: "Milestone prayer", closing: "Closing",
};
const STATUS_STYLE: Record<Status, string> = {
  draft: "bg-white/10 text-slate-300", submitted: "bg-amber/20 text-amber", approved: "bg-emerald-500/15 text-emerald-300",
  rejected: "bg-red-500/15 text-red-300", retired: "bg-white/5 text-slate-500",
};
const STATUS_LABEL: Record<Status, string> = { draft: "Draft", submitted: "Awaiting approval", approved: "Approved", rejected: "Sent back", retired: "Retired" };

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
  const [state, setState] = useState<"loading" | "signed-out" | "not-staff" | "ready">("loading");
  const [me, setMe] = useState<Staff | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!adminDb) { setState("signed-out"); return; }
    const e = await signedInEmail();
    setEmail(e);
    if (!e) { setState("signed-out"); return; }
    const s = await currentStaff();
    setMe(s);
    setState(s ? "ready" : "not-staff");
  }, []);
  useEffect(() => {
    void refresh();
    const sub = adminDb?.auth.onAuthStateChange(() => { void refresh(); });
    return () => sub?.data.subscription.unsubscribe();
  }, [refresh]);

  return (
    <main className="min-h-[100dvh] bg-[#0a0e19] text-slate-100">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-[max(1rem,var(--sat))]">
        <header className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Mark />
            <span className="text-[12px] font-medium tracking-[0.3em]"><Wordmark /><span className="text-gold/80"> · Admin</span></span>
          </div>
          {state === "ready" && me && (
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="hidden sm:inline">{me.display_name || me.email} · {me.role === "admin" ? "Admin" : "Pastor"}</span>
              <button onClick={() => void signOut()} className="rounded-full border border-white/10 px-3 py-1.5">Sign out</button>
            </div>
          )}
        </header>
        {state === "loading" && <p className="text-slate-400">Loading…</p>}
        {state === "signed-out" && <SignIn />}
        {state === "not-staff" && (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <p className="text-slate-200">{email} isn't on the {APP_NAME} team yet.</p>
            <p className="mt-1 text-sm text-slate-400">Ask the admin to invite this email address, then sign in again.</p>
            <button onClick={() => void signOut()} className="btn-ghost mt-4">Use a different email</button>
          </div>
        )}
        {state === "ready" && me && <Console me={me} />}
      </div>
    </main>
  );
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const codeBox = useRef<HTMLInputElement>(null);
  if (!adminDb) return <p className="text-slate-400">The admin works once the {APP_NAME} cloud (Supabase) is connected.</p>;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    try { await sendSignInLink(email); setSent(true); setTimeout(() => codeBox.current?.focus(), 50); } catch { setErr("Couldn't send the code. Check the address and try again."); }
  };
  const check = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!/^\d{6}$/.test(code)) return setErr("Enter the 6-digit code from the email.");
    setBusy(true); setErr("");
    // On success the auth listener above loads the console.
    try { await verifySignInCode(email, code); }
    catch { setErr("That code didn't work. Check the newest email; each code works for 15 minutes."); setBusy(false); }
  };
  return (
    <form onSubmit={sent ? check : submit} className="mx-auto mt-16 max-w-sm rounded-3xl border border-white/10 bg-white/[0.03] p-6">
      <h1 className="font-serif text-3xl text-star">{sent ? "Check your email" : "Sign in"}</h1>
      {sent ? (
        <>
          <p className="mt-1 text-sm text-slate-400">We sent a 6-digit code to <b className="font-medium text-slate-200">{email}</b>. Type or paste it here.</p>
          <input ref={codeBox} value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="6-digit code" placeholder="••••••"
            onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); setErr(""); if (v.length === 6) setTimeout(() => codeBox.current?.form?.requestSubmit(), 0); }}
            className="field mt-5 text-center text-[26px] tracking-[0.5em] tabular-nums" />
          {err && <p className="mt-2 text-sm text-amber">{err}</p>}
          <button className="btn-primary mt-4 w-full" disabled={busy}>{busy ? "Checking…" : "Sign in"}</button>
          <p className="mt-3 text-[12px] leading-relaxed text-slate-500">The link in the email signs in the browser it opens. On a phone, use the code to sign in to the app on your Home Screen.</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-400">For the {APP_NAME} admin and invited pastors. We'll email you a 6-digit sign-in code.</p>
          <label className="mt-5 block"><span className="label">Email</span>
            <input className="field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
          {err && <p className="mt-2 text-sm text-amber">{err}</p>}
          <button className="btn-primary mt-4 w-full">Email me a code</button>
        </>
      )}
    </form>
  );
}

// =============================================================================
function Console({ me }: { me: Staff }) {
  const isAdmin = me.role === "admin";
  const [section, setSection] = useState<Section>(isAdmin ? "dashboard" : "verse_pick");
  const [items, setItems] = useState<ContentItem[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [editing, setEditing] = useState<Partial<ContentItem> & { kind: Kind } | null>(null);
  const [toast, setToast] = useState("");
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2600); };

  const reload = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([listContent(), listStaff()]);
      setItems(c); setStaff(s);
    } catch { flash("Couldn't load. Check your connection."); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const nameOf = (email: string) => staff.find((s) => s.email === email)?.display_name || email;
  const queue = items.filter((i) => i.status === "submitted");
  const sections: { key: Section; label: string; adminOnly?: boolean; badge?: number }[] = [
    { key: "dashboard", label: "Dashboard", adminOnly: true },
    { key: "review", label: "Review", adminOnly: true, badge: queue.length },
    { key: "verse_pick", label: "Verse picks" },
    { key: "announcement", label: "Announcements" },
    { key: "blessing_line", label: "Blessings", adminOnly: true },
    { key: "team", label: "Team", adminOnly: true },
    { key: "gifts", label: "Gifts", adminOnly: true },
    { key: "log", label: "Activity" },
  ];

  const act = async (item: ContentItem, change: Partial<ContentItem>, msg: string) => {
    try {
      const saved = await saveContent({ ...item, ...change });
      if (change.status === "approved" && (saved.kind === "blessing_line" || saved.kind === "verse_pick")) {
        requestRecording(saved).catch(() => { /* recording service unavailable: stays "queued" */ });
      }
      flash(msg);
      await reload();
    } catch { flash("That didn't save. You may not have permission for this change."); }
  };

  const list = section === "review" ? queue : items.filter((i) => i.kind === section);

  return (
    <>
      <nav className="-mx-1 mb-5 flex gap-1 overflow-x-auto pb-1">
        {sections.filter((s) => isAdmin || !s.adminOnly).map((s) => (
          <button key={s.key} onClick={() => { setSection(s.key); setEditing(null); }}
            className={`shrink-0 rounded-full px-4 py-2 text-sm ${section === s.key ? "bg-gold/15 text-gold" : "text-slate-400 hover:bg-white/5"}`}>
            {s.label}{s.badge ? <span className="ml-1.5 rounded-full bg-amber/25 px-1.5 text-[11px] text-amber">{s.badge}</span> : null}
          </button>
        ))}
      </nav>

      <div className={section === "dashboard" ? "" : "mx-auto max-w-3xl"}>
      {section === "dashboard" && isAdmin && <Dashboard />}
      {section === "team" && <Team staff={staff} me={me} onChange={reload} flash={flash} />}
      {section === "gifts" && isAdmin && <Gifts flash={flash} />}
      {section === "log" && <Activity nameOf={nameOf} />}

      {(section === "verse_pick" || section === "announcement" || section === "blessing_line") && !editing && (
        <button onClick={() => setEditing(newItem(section))} className="btn-primary mb-4 w-full sm:w-auto">
          {section === "verse_pick" ? "Schedule a verse" : section === "announcement" ? "New announcement" : "New blessing line"}
        </button>
      )}
      {editing && (
        <Editor item={editing} isAdmin={isAdmin} onCancel={() => setEditing(null)} flash={flash}
          onSaved={async () => { setEditing(null); await reload(); }} />
      )}

      {section !== "team" && section !== "gifts" && section !== "log" && section !== "dashboard" && !editing && (
        <ul className="space-y-3">
          {list.length === 0 && (
            <li className="rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-8 text-center text-sm text-slate-500">
              {section === "review" ? "Nothing is waiting for approval." : "Nothing here yet."}
            </li>
          )}
          {list.map((item) => (
            <Card key={item.id} item={item} author={nameOf(item.author_email)} isAdmin={isAdmin} mine={item.author_email === me.email}
              onEdit={() => setEditing(item)} onAct={act}
              onDelete={async () => { try { await deleteContent(item.id); flash("Deleted"); await reload(); } catch { flash("Couldn't delete."); } }} />
          ))}
        </ul>
      )}

      </div>

      {toast && <div className="glass fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-sm text-slate-200">{toast}</div>}
    </>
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
function Card({ item, author, isAdmin, mine, onEdit, onAct, onDelete }: {
  item: ContentItem; author: string; isAdmin: boolean; mine: boolean;
  onEdit: () => void; onAct: (i: ContentItem, c: Partial<ContentItem>, msg: string) => void; onDelete: () => void;
}) {
  const verse = useVerseText(item.kind === "verse_pick" ? item.payload.ref : undefined, item.payload.translation ?? "kjv");
  const [note, setNote] = useState("");
  const [sendingBack, setSendingBack] = useState(false);
  const p = item.payload;
  const editable = isAdmin || (mine && item.status !== "approved");
  return (
    <li className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className={`rounded-full px-2 py-0.5 font-medium ${STATUS_STYLE[item.status]}`}>{STATUS_LABEL[item.status]}</span>
        <span className="text-slate-500">
          {item.kind === "verse_pick" && `Verse for ${fmtDay(item.starts_on)}`}
          {item.kind === "announcement" && `Shows ${fmtDay(item.starts_on)} – ${fmtDay(item.ends_on)}`}
          {item.kind === "blessing_line" && SLOT_LABEL[p.slot ?? "prayer"]}
          {" · "}{author}{item.show_credit ? " · credited" : ""}
        </span>
        {item.status === "approved" && (item.kind !== "announcement") && (
          <span className="text-slate-500">{item.recorded_at ? "· recorded" : "· recording queued"}</span>
        )}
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
      {item.review_note && <p className="mt-2 rounded-lg bg-white/[0.04] px-3 py-2 text-xs text-slate-400">Note from the admin: {item.review_note}</p>}

      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <button onClick={() => preview(spokenText(item, verse ?? undefined))} className="rounded-full border border-white/10 px-3 py-1.5 text-slate-300">▶ Listen</button>
        {editable && <button onClick={onEdit} className="rounded-full border border-white/10 px-3 py-1.5 text-slate-300">Edit</button>}
        {!isAdmin && mine && (item.status === "draft" || item.status === "rejected") && (
          <button onClick={() => onAct(item, { status: "submitted" }, "Submitted for approval")} className="rounded-full bg-gold/15 px-3 py-1.5 text-gold">Submit for approval</button>
        )}
        {isAdmin && item.status !== "approved" && (
          <button onClick={() => onAct(item, { status: "approved", review_note: null }, "Approved")} className="rounded-full bg-emerald-500/15 px-3 py-1.5 text-emerald-300">Approve</button>
        )}
        {isAdmin && item.status === "submitted" && !sendingBack && (
          <button onClick={() => setSendingBack(true)} className="rounded-full border border-white/10 px-3 py-1.5 text-slate-300">Send back</button>
        )}
        {isAdmin && item.status === "approved" && (
          <button onClick={() => onAct(item, { status: "retired" }, "Retired")} className="rounded-full border border-white/10 px-3 py-1.5 text-slate-400">Retire</button>
        )}
        {(isAdmin || (mine && (item.status === "draft" || item.status === "rejected"))) && (
          <button onClick={onDelete} className="rounded-full px-3 py-1.5 text-slate-500">Delete</button>
        )}
      </div>
      {sendingBack && (
        <div className="mt-3 flex gap-2">
          <input className="field py-2 text-sm" placeholder="What should change?" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          <button onClick={() => { onAct(item, { status: "rejected", review_note: note || null }, "Sent back"); setSendingBack(false); }} className="btn-ghost shrink-0 py-2">Send</button>
        </div>
      )}
    </li>
  );
}

// --- Editor ------------------------------------------------------------------------
function Editor({ item, isAdmin, onCancel, onSaved, flash }: {
  item: Partial<ContentItem> & { kind: Kind }; isAdmin: boolean; onCancel: () => void; onSaved: () => void; flash: (m: string) => void;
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
      flash(status === "approved" ? "Approved" : status === "submitted" ? "Submitted for approval" : "Saved as draft");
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
        {isAdmin
          ? <button type="button" disabled={busy || !!problem} onClick={() => save("approved")} className="btn-primary">Approve & publish</button>
          : <button type="button" disabled={busy || !!problem} onClick={() => save("submitted")} className="btn-primary">Submit for approval</button>}
      </div>
    </div>
  );
}

// --- Team ---------------------------------------------------------------------------
function Team({ staff, me, onChange, flash }: { staff: Staff[]; me: Staff; onChange: () => void; flash: (m: string) => void }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [credit, setCredit] = useState("");
  const invite = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) return flash("Enter their email address.");
    try {
      await upsertStaff({ email, role: "pastor", display_name: name.trim(), credit_name: credit.trim() || null, active: true });
      flash(`Invited. Ask ${name || "them"} to sign in at this admin address with ${email}.`);
      setEmail(""); setName(""); setCredit("");
      onChange();
    } catch { flash("Couldn't add them."); }
  };
  return (
    <div className="space-y-4">
      <form onSubmit={invite} className="space-y-3 rounded-2xl border border-gold/20 bg-gold/[0.03] p-4">
        <p className="text-sm text-slate-300">Invite a pastor. They sign in at this page with their email and can schedule verse picks and announcements for your approval.</p>
        <input className="field" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="field" placeholder="Name, e.g. Ade Okafor" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        <input className="field" placeholder="Name shown in the app when credited, e.g. Pastor Ade, Lagos" value={credit} onChange={(e) => setCredit(e.target.value)} maxLength={60} />
        <button className="btn-primary w-full sm:w-auto">Invite pastor</button>
      </form>
      <ul className="divide-y divide-white/5 rounded-2xl border border-white/10 bg-white/[0.02]">
        {staff.map((s) => (
          <li key={s.email} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0">
              <span className="block truncate text-slate-100">{s.display_name || s.email} <span className="text-xs text-slate-500">· {s.role === "admin" ? "Admin" : "Pastor"}{s.active ? "" : " · removed"}</span></span>
              <span className="block truncate text-xs text-slate-500">{s.email}{s.credit_name ? ` · credited as “${s.credit_name}”` : ""}</span>
            </span>
            {s.email !== me.email && s.role === "pastor" && (
              <button onClick={async () => { await upsertStaff({ ...s, active: !s.active }); onChange(); }} className="shrink-0 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300">
                {s.active ? "Remove access" : "Restore access"}
              </button>
            )}
          </li>
        ))}
      </ul>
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
