import { FormEvent, useEffect, useMemo, useState } from "react";
import { daysLived, diffDays, fmt, formatDate, isLeap, localToday, parseISODate, toISO, toUTCDay, type YMD } from "../lib/dates";
import { MilestoneDetail, allMilestones, detail } from "../lib/milestones";
import type { CircleMember } from "../lib/storage";
import { circleInviteLink, createCircleInvite, deleteCircleInvite, fetchSharedBirthdays, invitesAvailable } from "../lib/circleInvites";
import { APP_NAME } from "../lib/brand";
import { Page } from "./Page";
import { DayBadge } from "./DayBadge";
import { DateField, DEFAULT_BIRTH_DATE } from "./DateField";
import { IconShare, IconTrash } from "./icons";
import { countdownLabel } from "./MilestoneViews";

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
  members, inclusive, onChange, onBless, dayNumber, inviterName, flash,
}: {
  members: CircleMember[];
  inclusive: boolean;
  onChange: (m: CircleMember[]) => void;
  onBless: (member: CircleMember, occasion: Occasion) => void;
  dayNumber: number;
  inviterName: string;
  flash: (msg: string) => void;
}) {
  const [mode, setMode] = useState<"none" | "add" | "invite">(members.length === 0 ? "add" : "none");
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
        if (r) invite = { ...invite, state: "shared", month: r.birth_month, day: r.birth_day, milestoneToday: r.milestone_today };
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

  return (
    <Page eyebrow="Circle" title="Circle of Blessings" badge={<DayBadge day={dayNumber} />}>
      <p className="mb-4 text-sm text-slate-400">The hidden milestones of the people you love, so you can bless them on days nobody else knows about.</p>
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
        <AddForm onCancel={members.length ? () => setMode("none") : undefined} onAdd={(m) => { onChange([...members, m]); setMode("none"); }} />
      )}
      {mode === "invite" && (
        <InviteForm inviterName={inviterName} flash={flash} onCancel={() => setMode("none")}
          onCreated={(m) => { onChange([...members, m]); setMode("none"); }} />
      )}
      {mode === "none" && <button onClick={() => setMode("add")} className="btn-primary mt-4 w-full">Add someone</button>}

      {mode !== "invite" && invitesAvailable() && (
        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-4 text-center">
          <p className="text-sm text-slate-300">Don't know their birthday?</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Send a private link so they can add it themselves. You'll only ever see the month and day.</p>
          <button onClick={() => setMode("invite")} className="btn-ghost mt-3 w-full">Invite them to add it</button>
        </div>
      )}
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

function InviteForm({ inviterName, onCreated, onCancel, flash }: {
  inviterName: string; onCreated: (m: CircleMember) => void; onCancel: () => void; flash: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return flash("Add their name.");
    setBusy(true);
    try {
      const inv = await createCircleInvite(inviterName, name.trim());
      onCreated({ id: crypto.randomUUID?.() ?? String(Date.now()), name: name.trim(), relation: relation.trim(), invite: { id: inv.id, state: "pending", expiresAt: inv.expires_at } });
      await shareInvite(inviterName, name.trim(), inv.id);
    } catch {
      flash("Couldn't create the invite. Please try again online.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="mt-4 min-w-0 space-y-4 rounded-2xl border border-gold/20 bg-gold/[0.03] p-4">
      <p className="text-sm text-slate-300">They'll get a private link to add their birthday. You'll see only the month and day, and you'll be told on their milestone days.</p>
      <label className="block">
        <span className="label">Their name</span>
        <input className="field" placeholder="e.g. Ayo" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" />
      </label>
      <label className="block">
        <span className="label">Relationship <span className="normal-case tracking-normal text-slate-500">(optional)</span></span>
        <input className="field" placeholder="e.g. Friend" value={relation} onChange={(e) => setRelation(e.target.value)} maxLength={30} autoComplete="off" />
      </label>
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="btn-ghost flex-1">Cancel</button>
        <button className="btn-primary flex-1" disabled={busy}>{busy ? "Creating…" : "Create & send link"}</button>
      </div>
    </form>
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
        <input className="field" placeholder="e.g. Ayo" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" />
      </label>
      <label className="block">
        <span className="label">Relationship <span className="normal-case tracking-normal text-slate-500">(optional)</span></span>
        <input className="field" placeholder="e.g. Sister" value={relation} onChange={(e) => setRelation(e.target.value)} maxLength={30} autoComplete="off" />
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
