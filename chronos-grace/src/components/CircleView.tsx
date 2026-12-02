import { FormEvent, useEffect, useMemo, useState } from "react";
import { daysLived, diffDays, fmt, formatDate, isLeap, localToday, parseISODate, toISO, toUTCDay, type YMD } from "../lib/dates";
import { MilestoneDetail, allMilestones, detail } from "../lib/milestones";
import type { CircleMember } from "../lib/storage";
import { circleInviteLink, createCircleInvite, deleteCircleInvite, fetchSharedBirthdays, invitesAvailable, myShares, removeSharedBirthday, type MyShare } from "../lib/circleInvites";
import { APP_NAME, SHARE_SIGNOFF } from "../lib/brand";
import { Page } from "./Page";
import { DayBadge } from "./DayBadge";
import { DateField, DEFAULT_BIRTH_DATE } from "./DateField";
import { IconShare, IconTrash } from "./icons";
import { countdownLabel } from "./MilestoneViews";
import { upcomingCircleEvents } from "../lib/circleEvents";
import { disableReminders, enableReminders, pushStatus, type PushStatus } from "../lib/push";
import { CARD_WINDOW_DAYS, SignedCardPanel, type CardOccasion } from "./SignedCardPanel";
import { INVITE_BACK_KEY } from "./GuestCircleInvite";

/** What a blessing is for. Friends who shared through an invite never reveal their day number. */
export type Occasion =
  | { kind: "milestone"; m: MilestoneDetail }
  | { kind: "birthday" }
  | { kind: "private-milestone" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Days until the next birthday (0 = today). Feb 29 birthdays fall on Feb 28 in other years. */
function daysToBirthday(month: number, day: number, today: YMD) {
  const on = (y: number): YMD => ({ y, m: month, d: month === 2 && day === 29 && !isLeap(y) ? 28 : day });
  let next = on(today.y);
  if (toUTCDay(next) < toUTCDay(today)) next = on(today.y + 1);
  return { days: diffDays(today, next), date: next };
}

type Row =
  | { type: "known"; member: CircleMember; dayNumber: number; next: MilestoneDetail; birthday: { days: number; date: YMD }; sortKey: number }
  | { type: "shared"; member: CircleMember; birthday: { days: number; date: YMD }; milestoneToday: boolean; sortKey: number }
  | { type: "pending"; member: CircleMember; sortKey: number };

export function CircleView({
  members, inclusive, onChange, onAdded, onBless, dayNumber, inviterName, flash,
}: {
  members: CircleMember[];
  /** Someone was just added (the moment to offer reminders). */
  onAdded?: (name: string) => void;
  inclusive: boolean;
  onChange: (m: CircleMember[]) => void;
  onBless: (member: CircleMember, occasion: Occasion) => void;
  dayNumber: number;
  inviterName: string;
  flash: (msg: string) => void;
}) {
  const [inviteBack, setInviteBack] = useState<string | null>(() => { try { return localStorage.getItem(INVITE_BACK_KEY); } catch { return null; } });
  const [mode, setMode] = useState<"none" | "add" | "invite">(members.length === 0 && !inviteBack ? "add" : "none");
  const [prefill, setPrefill] = useState("");
  const clearInviteBack = () => { try { localStorage.removeItem(INVITE_BACK_KEY); } catch { /* ignore */ } setInviteBack(null); };
  const today = localToday();
  const todayISO = toISO(today);

  // Refresh friends who shared their birthday through an invite.
  useEffect(() => {
    const invited = members.filter((m) => m.invite);
    if (!invited.length || !invitesAvailable()) return;
    let alive = true;
    fetchSharedBirthdays(todayISO).then((rows) => {
      if (!alive) return;
      const byId = new Map(rows.map((r) => [r.invite_id, r]));
      let changed = false;
      const next = members.map((m) => {
        if (!m.invite) return m;
        const r = byId.get(m.invite.id);
        let invite = m.invite;
        if (r) invite = { ...invite, state: "shared", month: r.birth_month, day: r.birth_day, milestoneToday: r.milestone_today, ...(invite.state !== "shared" ? { joinedNotice: true } : {}) };
        else if (invite.state === "shared") invite = { id: invite.id, state: "pending" }; // they removed it
        else if (invite.state === "pending" && invite.expiresAt && new Date(invite.expiresAt) < new Date()) invite = { ...invite, state: "expired" };
        if (JSON.stringify(invite) !== JSON.stringify(m.invite)) { changed = true; return { ...m, invite }; }
        return m;
      });
      if (changed) onChange(next);
    }).catch(() => { /* offline: keep what we have */ });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayISO, members.length]);

  const rows: Row[] = useMemo(() => {
    return members.map((member): Row => {
      if (member.birthDate) {
        const birth = parseISODate(member.birthDate)!;
        const dn = daysLived(birth, today, inclusive);
        const list = allMilestones(dn + 6000);
        const nm = list.find((x) => x.dayNumber >= dn && (x.kind !== "pattern" || x.dayNumber - dn < 400))!;
        const next = detail(nm, birth, today, inclusive);
        const birthday = daysToBirthday(birth.m, birth.d, today);
        return { type: "known", member, dayNumber: dn, next, birthday, sortKey: Math.min(next.daysRemaining, birthday.days) };
      }
      const inv = member.invite;
      if (inv?.state === "shared" && inv.month && inv.day) {
        const birthday = daysToBirthday(inv.month, inv.day, today);
        return { type: "shared", member, birthday, milestoneToday: !!inv.milestoneToday, sortKey: inv.milestoneToday ? 0 : birthday.days };
      }
      return { type: "pending", member, sortKey: 100000 };
    }).sort((a, b) => a.sortKey - b.sortKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, inclusive, todayISO]);

  const remove = (m: CircleMember) => {
    if (m.invite && invitesAvailable()) void deleteCircleInvite(m.invite.id).catch(() => {});
    onChange(members.filter((x) => x.id !== m.id));
  };

  const soon = upcomingCircleEvents(members, today, inclusive, 1);
  const joined = members.filter((m) => m.invite?.joinedNotice);
  const dismissJoin = (id: string) => onChange(members.map((m) => (m.id === id && m.invite ? { ...m, invite: { ...m.invite, joinedNotice: false } } : m)));

  return (
    <Page eyebrow="Circle" title="Circle of Blessings" badge={<DayBadge day={dayNumber} />}>
      <p className="mb-4 text-sm text-slate-400">The hidden milestones of the people you love, so you can bless them on days nobody else knows about.</p>

      {joined.map((m) => (
        <div key={`j-${m.id}`} className="mb-3 rounded-2xl border border-gold/30 bg-gold/[0.06] p-4">
          <p className="font-medium text-star">✦ {m.name} joined your Circle</p>
          <p className="mt-1 text-sm text-slate-400">They added their birthday, so you'll know their special days. Send a quick thank you?</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => dismissJoin(m.id)} className="btn-ghost flex-1 text-sm">Later</button>
            <button onClick={async () => { await shareThanks(m.name, inviterName); dismissJoin(m.id); }} className="btn-primary flex-1 text-sm">Say thank you</button>
          </div>
        </div>
      ))}

      {soon.length > 0 && (
        <div className="mb-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
          {soon.map((e) => (
            <p key={`${e.memberId}-${e.kind}-${e.date}`} className="text-sm text-slate-200">
              <span className={e.daysAway === 0 ? "text-gold" : "text-beacon"}>{e.daysAway === 0 ? "Today" : "Tomorrow"}</span> · {e.label}
            </p>
          ))}
        </div>
      )}

      {inviteBack && mode !== "invite" && invitesAvailable() && (
        <div className="mb-3 rounded-2xl border border-gold/20 bg-gold/[0.04] p-4">
          <p className="font-medium text-star">Invite {inviteBack} back</p>
          <p className="mt-1 text-sm text-slate-400">{inviteBack} added you to their Circle. Send them a private link so you can celebrate their days too.</p>
          <div className="mt-3 flex gap-2">
            <button onClick={clearInviteBack} className="btn-ghost flex-1 text-sm">No thanks</button>
            <button onClick={() => { setPrefill(inviteBack); setMode("invite"); }} className="btn-primary flex-1 text-sm">Invite {inviteBack}</button>
          </div>
        </div>
      )}

      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.member.id} className="rounded-2xl border border-white/5 bg-white/[0.03] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-100">
                  {row.member.name} {row.member.relation && <span className="text-sm font-normal text-slate-500">· {row.member.relation}</span>}
                </p>
                <RowDetail row={row} />
              </div>
              <button onClick={() => remove(row.member)} aria-label={`Remove ${row.member.name}`} className="rounded-full p-2 text-slate-500 hover:text-slate-300">
                <IconTrash width={18} height={18} />
              </button>
            </div>
            <RowGroup row={row} organizerName={inviterName} flash={flash} />
            <RowAction row={row} onBless={onBless} onResend={async () => {
              try {
                const inv = await createCircleInvite(inviterName, row.member.name);
                onChange(members.map((m) => (m.id === row.member.id ? { ...m, invite: { id: inv.id, state: "pending", expiresAt: inv.expires_at } } : m)));
                await shareInvite(inviterName, row.member.name, inv.id);
              } catch { flash("Couldn't create the invite. Please try again online."); }
            }} />
          </li>
        ))}
      </ul>

      {mode === "add" && (
        <AddForm onCancel={members.length ? () => setMode("none") : undefined} onAdd={(m) => { onChange([...members, m]); setMode("none"); onAdded?.(m.name); }} />
      )}
      {mode === "invite" && (
        <InviteForm inviterName={inviterName} flash={flash} initialName={prefill} onCancel={() => { setMode("none"); setPrefill(""); }}
          onCreated={(added) => {
            onChange([...members, ...added]); setMode("none");
            if (added.length) onAdded?.(added[added.length - 1].name);
            if (prefill && added.some((m) => m.name === prefill)) clearInviteBack();
            setPrefill("");
          }} />
      )}
      {mode === "none" && <button onClick={() => setMode("add")} className="btn-primary mt-4 w-full">Add someone</button>}

      {mode !== "invite" && invitesAvailable() && (
        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-4 text-center">
          <p className="text-sm text-slate-300">Don't know their birthday?</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Send a private link so they can add it themselves. You'll only ever see the month and day.</p>
          <button onClick={() => setMode("invite")} className="btn-ghost mt-3 w-full">Invite them to add it</button>
          <p className="mt-2 text-[11px] text-slate-500">You can invite several people at once, e.g. a family group.</p>
        </div>
      )}

      {members.length > 0 && <Reminders members={members} inclusive={inclusive} flash={flash} />}
      <SharingWith flash={flash} />
    </Page>
  );
}

function RowDetail({ row }: { row: Row }) {
  if (row.type === "known") {
    const { next, birthday, dayNumber } = row;
    return (
      <>
        <p className="mt-0.5 text-sm text-slate-400">
          {next.daysRemaining === 0 ? <span className="text-gold">Reaches Day {fmt(next.dayNumber)} today!</span>
            : <>Hits <span className="text-beacon">{fmt(next.dayNumber)}</span> days {countdownLabel(next.daysRemaining)}</>}
        </p>
        <p className="text-xs text-slate-500">
          Currently day {fmt(dayNumber)} · {birthday.days === 0 ? <span className="text-gold">Birthday today</span> : `Birthday ${countdownLabel(birthday.days)}`}
        </p>
      </>
    );
  }
  if (row.type === "shared") {
    const inv = row.member.invite!;
    return (
      <>
        <p className="mt-0.5 text-sm text-slate-400">
          {row.milestoneToday ? <span className="text-gold">✦ Has a milestone today</span>
            : row.birthday.days === 0 ? <span className="text-gold">Birthday today!</span>
            : <>Birthday {inv.day} {MONTHS[(inv.month ?? 1) - 1]} · {countdownLabel(row.birthday.days)}</>}
        </p>
        <p className="text-xs text-slate-500">Shared by them · you'll see their milestone days as they come</p>
      </>
    );
  }
  const inv = row.member.invite;
  return (
    <p className="mt-0.5 text-sm text-slate-500">
      {inv?.state === "expired" ? "Invite expired before they replied" : `Invite sent · waiting for them${inv?.expiresAt ? ` (link works until ${formatDate(parseISODate(inv.expiresAt.slice(0, 10))!, false)})` : ""}`}
    </p>
  );
}

function RowAction({ row, onBless, onResend }: { row: Row; onBless: (m: CircleMember, o: Occasion) => void; onResend: () => void }) {
  // Blessings are sent on the day: a milestone day or a birthday.
  let occasion: Occasion | null = null;
  let hint = "";
  if (row.type === "known") {
    if (row.next.daysRemaining === 0) occasion = { kind: "milestone", m: row.next };
    else if (row.birthday.days === 0) occasion = { kind: "birthday" };
    else {
      const first = row.next.daysRemaining < row.birthday.days ? { date: row.next.date, what: `Day ${fmt(row.next.dayNumber)}` } : { date: row.birthday.date, what: "their birthday" };
      hint = `You can send a blessing on ${formatDate(first.date, false)}, ${first.what}.`;
    }
  } else if (row.type === "shared") {
    if (row.milestoneToday) occasion = { kind: "private-milestone" };
    else if (row.birthday.days === 0) occasion = { kind: "birthday" };
    else hint = `You can send a blessing on their birthday, ${formatDate(row.birthday.date, false)}, or on a milestone day.`;
  } else {
    return (
      <button onClick={onResend} className="btn-ghost mt-3 w-full text-sm">
        {row.member.invite?.state === "expired" ? "Send a new invite" : "Send the invite again"}
      </button>
    );
  }
  if (!occasion) return <p className="mt-3 rounded-xl bg-white/[0.03] px-3 py-2 text-xs text-slate-500">{hint}</p>;
  const label = occasion.kind === "birthday" ? "Send birthday blessing" : "Send blessing";
  return (
    <button onClick={() => onBless(row.member, occasion!)} className="btn-primary mt-3 flex w-full items-center justify-center gap-2">
      <IconShare width={16} height={16} /> {label}
    </button>
  );
}

async function shareInvite(inviterName: string, friendName: string, id: string) {
  const link = circleInviteLink(id);
  const who = inviterName || "A friend";
  const text =
    `${friendName}, ${who} would love to celebrate you on ${APP_NAME}. ` +
    `Add your birthday privately here: ${who} will only see the month and day, never the year, ` +
    `and will be told when you reach a milestone day so they can send you wishes. ` +
    `You can remove it at any time.\n${link}`;
  if ("share" in navigator) {
    try { await navigator.share({ text }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

interface Draft { key: number; name: string; relation: string }

function InviteForm({ inviterName, initialName, onCreated, onCancel, flash }: {
  inviterName: string; initialName?: string; onCreated: (m: CircleMember[]) => void; onCancel: () => void; flash: (msg: string) => void;
}) {
  const [people, setPeople] = useState<Draft[]>([{ key: 0, name: initialName ?? "", relation: "" }]);
  const [busy, setBusy] = useState(false);
  const set = (key: number, patch: Partial<Draft>) => setPeople((p) => p.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const list = people.map((d) => ({ ...d, name: d.name.trim(), relation: d.relation.trim() })).filter((d) => d.name);
    if (!list.length) return flash("Add at least one name.");
    setBusy(true);
    try {
      // One link per person, so each one agrees to share for themselves.
      const made = await Promise.all(list.map(async (d) => ({ d, inv: await createCircleInvite(inviterName, d.name) })));
      onCreated(made.map(({ d, inv }) => ({ id: crypto.randomUUID?.() ?? `${Date.now()}-${d.key}`, name: d.name, relation: d.relation, invite: { id: inv.id, state: "pending", expiresAt: inv.expires_at } })));
      if (made.length === 1) await shareInvite(inviterName, made[0].d.name, made[0].inv.id);
      else await shareGroupInvite(inviterName, made.map(({ d, inv }) => ({ name: d.name, id: inv.id })));
    } catch {
      flash("Couldn't create the invites. Please try again online.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="mt-4 min-w-0 space-y-4 rounded-2xl border border-gold/20 bg-gold/[0.03] p-4">
      <p className="text-sm text-slate-300">Each person gets their own private link to add their birthday. You'll see only the month and day, and you'll be told on their milestone days.</p>
      {people.map((d, i) => (
        <div key={d.key} className={`space-y-3 ${i ? "border-t border-white/5 pt-4" : ""}`}>
          <div className="flex items-end gap-2">
            <label className="block min-w-0 flex-1">
              <span className="label">{people.length > 1 ? `Person ${i + 1}` : "Their name"}</span>
              <input className="field" placeholder="e.g. Ruth" value={d.name} onChange={(e) => set(d.key, { name: e.target.value })} maxLength={40} autoComplete="off" />
            </label>
            {people.length > 1 && (
              <button type="button" onClick={() => setPeople((p) => p.filter((x) => x.key !== d.key))} aria-label={`Remove person ${i + 1}`} className="mb-1 rounded-full p-2 text-slate-500 hover:text-slate-300">
                <IconTrash width={18} height={18} />
              </button>
            )}
          </div>
          <label className="block">
            <span className="label">Relationship <span className="normal-case tracking-normal text-slate-500">(optional)</span></span>
            <input className="field" placeholder="e.g. Sister" value={d.relation} onChange={(e) => set(d.key, { relation: e.target.value })} maxLength={30} autoComplete="off" />
          </label>
        </div>
      ))}
      {people.length < 12 && (
        <button type="button" onClick={() => setPeople((p) => [...p, { key: Math.max(...p.map((x) => x.key)) + 1, name: "", relation: "" }])}
          className="w-full rounded-xl border border-dashed border-white/15 py-2.5 text-sm text-slate-300 hover:border-gold/40">
          + Add another person
        </button>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="btn-ghost flex-1">Cancel</button>
        <button className="btn-primary flex-1" disabled={busy}>{busy ? "Creating…" : people.filter((d) => d.name.trim()).length > 1 ? "Create & send links" : "Create & send link"}</button>
      </div>
    </form>
  );
}

async function shareText(text: string) {
  if ("share" in navigator) {
    try { await navigator.share({ text }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

/** One message for a family group, with a separate private link for each person. */
async function shareGroupInvite(inviterName: string, people: { name: string; id: string }[]) {
  const who = inviterName || "A friend";
  const text =
    `${who} would love to celebrate each of you on ${APP_NAME}. ` +
    `Please tap your own link to add your birthday privately: ${who} will only see the month and day, never the year, ` +
    `and you can remove it at any time.\n\n` +
    people.map((p) => `${p.name}: ${circleInviteLink(p.id)}`).join("\n");
  await shareText(text);
}

async function shareThanks(name: string, inviterName: string) {
  await shareText(`Thank you for joining my Circle on ${APP_NAME}, ${name}! I'll be celebrating your special days with you. 🙏${inviterName ? `\n— ${inviterName}` : ""}\n\n${SHARE_SIGNOFF}`);
}

/** The signed card for a row, offered within 30 days of a birthday or milestone day. */
function RowGroup({ row, organizerName, flash }: { row: Row; organizerName: string; flash: (m: string) => void }) {
  let occasion: CardOccasion | null = null;
  if (row.type === "known") {
    const ms = row.next.daysRemaining <= row.birthday.days
      ? { date: row.next.date, daysAway: row.next.daysRemaining, dayNumber: row.next.dayNumber, title: row.next.title }
      : { date: row.birthday.date, daysAway: row.birthday.days, dayNumber: null, title: "Birthday" };
    occasion = ms;
  } else if (row.type === "shared") {
    occasion = { date: row.birthday.date, daysAway: row.birthday.days, dayNumber: null, title: "Birthday" };
  }
  if (!occasion || occasion.daysAway > CARD_WINDOW_DAYS) return null;
  return <SignedCardPanel honoree={row.member.name} organizer={organizerName} memberKey={row.member.id} occasion={occasion} flash={flash} />;
}

/** "You share your birthday with": invites you accepted from this account, each with Stop sharing. */
function SharingWith({ flash }: { flash: (m: string) => void }) {
  const [list, setList] = useState<MyShare[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  useEffect(() => {
    if (!invitesAvailable()) return;
    let alive = true;
    myShares().then((l) => alive && setList(l)).catch(() => alive && setList([]));
    return () => { alive = false; };
  }, []);
  if (!list?.length) return null;
  const stop = async (s: MyShare) => {
    try {
      await removeSharedBirthday(s.remove_token);
      setList((l) => (l ?? []).filter((x) => x.remove_token !== s.remove_token));
      setConfirm(null);
      flash(`${s.inviter_name} no longer has your birthday.`);
    } catch { flash("Couldn't change that. Please try again online."); }
  };
  return (
    <section className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-4">
      <p className="text-sm text-slate-200">You share your birthday with</p>
      <p className="mt-0.5 text-xs text-slate-500">They see the month and day only, never the year.</p>
      <ul className="mt-3 divide-y divide-white/5">
        {list.map((s) => (
          <li key={s.remove_token} className="py-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate text-[15px] text-star">{s.inviter_name}</span>
                <span className="block text-xs text-slate-500">Since {new Date(s.shared_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
              </span>
              {confirm === s.remove_token ? null : (
                <button onClick={() => setConfirm(s.remove_token)} className="shrink-0 rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300">Stop sharing</button>
              )}
            </div>
            {confirm === s.remove_token && (
              <div className="mt-2 rounded-xl bg-white/[0.03] p-3">
                <p className="text-xs text-slate-300">{s.inviter_name} won't see your birthday or be reminded of it any more.</p>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => setConfirm(null)} className="btn-ghost flex-1 text-sm">Keep sharing</button>
                  <button onClick={() => void stop(s)} className="flex-1 rounded-full border border-rose-300/40 px-3 py-2 text-sm text-rose-200">Stop sharing</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Remind me the day before": web push, sent the evening before. */
function Reminders({ members, inclusive, flash }: { members: CircleMember[]; inclusive: boolean; flash: (m: string) => void }) {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushStatus().then(setStatus).catch(() => setStatus("unavailable")); }, []);
  if (!status || status === "unavailable") return null;
  const toggle = async () => {
    setBusy(true);
    try {
      if (status === "on") { await disableReminders(); setStatus("off"); flash("Reminders are off."); }
      else {
        const s = await enableReminders(members, inclusive);
        setStatus(s);
        flash(s === "on" ? "You'll be reminded the evening before." : s === "denied" ? "Notifications are blocked in your settings." : "Reminders weren't turned on.");
      }
    } catch { flash("Couldn't change reminders. Please try again online."); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-200">Remind me the day before</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
            {status === "install-first" ? "On iPhone, add ASTARiNUS to your Home Screen first (Share, then Add to Home Screen), then open it from there."
              : status === "denied" ? "Notifications are blocked for ASTARiNUS. Allow them in your phone's settings."
              : "A notification around 7 pm the evening before a birthday or milestone day."}
          </p>
        </div>
        {(status === "on" || status === "off") && (
          <button role="switch" aria-checked={status === "on"} aria-label="Remind me the day before" disabled={busy} onClick={toggle}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${status === "on" ? "bg-gold" : "bg-white/15"}`}>
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${status === "on" ? "left-6" : "left-1"}`} />
          </button>
        )}
      </div>
      {status === "on" && <p className="mt-2 text-[11px] text-slate-500">To send these, only names and upcoming dates are kept on our server, never birth dates.</p>}
    </div>
  );
}

function AddForm({ onAdd, onCancel }: { onAdd: (m: CircleMember) => void; onCancel?: () => void }) {
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [date, setDate] = useState(DEFAULT_BIRTH_DATE);
  const [err, setErr] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = parseISODate(date);
    if (!name.trim()) return setErr("Add a name.");
    if (!b || toUTCDay(b) > toUTCDay(localToday())) return setErr("Choose a valid birth date.");
    onAdd({ id: crypto.randomUUID?.() ?? String(Date.now()), name: name.trim(), relation: relation.trim(), birthDate: date });
  };
  return (
    <form onSubmit={submit} className="mt-4 min-w-0 space-y-4 rounded-2xl border border-gold/20 bg-gold/[0.03] p-4">
      <label className="block">
        <span className="label">Name</span>
        <input className="field" placeholder="e.g. David" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" />
      </label>
      <label className="block">
        <span className="label">Relationship <span className="normal-case tracking-normal text-slate-500">(optional)</span></span>
        <input className="field" placeholder="e.g. Friend" value={relation} onChange={(e) => setRelation(e.target.value)} maxLength={30} autoComplete="off" />
      </label>
      <DateField value={date} onChange={setDate} />
      {err && <p className="text-sm text-amber">{err}</p>}
      <div className="flex gap-2">
        {onCancel && <button type="button" onClick={onCancel} className="btn-ghost flex-1">Cancel</button>}
        <button className="btn-primary flex-1">Save</button>
      </div>
    </form>
  );
}
