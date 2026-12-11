import { FormEvent, useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence } from "framer-motion";
import { daysLived, diffDays, fmt, formatDate, isLeap, localToday, parseISODate, toISO, toUTCDay, type YMD } from "../lib/dates";
import { MilestoneDetail, allMilestones, detail } from "../lib/milestones";
import type { CircleMember } from "../lib/storage";
import { circleInviteLink, circleMutual, circleTheirNames, confirmedBirthDate, createCircleInvite, deleteCircleInvite, editPendingInvite, fetchSharedBirthdays, invitesAvailable, myShares, pauseSharedBirthday, removeSharedBirthday, type Mutual, type MyShare } from "../lib/circleInvites";
import { GROUPS, groupOf, guessGroup, type CircleGroup } from "../lib/circleGroups";
import { APP_NAME, SHARE_SIGNOFF } from "../lib/brand";
import { Page } from "./Page";
import { Panel } from "./Panel";
import { DayBadge } from "./DayBadge";
import { DateField } from "./DateField";
import { IconShare, IconTrash } from "./icons";
import { countdownLabel } from "./MilestoneViews";
import { disableReminders, enableReminders, pushStatus, type PushStatus } from "../lib/push";
import { CARD_WINDOW_DAYS, SignedCardPanel, type CardOccasion } from "./SignedCardPanel";
import { INVITE_BACK_KEY } from "./GuestCircleInvite";
import { dismissReadTogether, loadCircleJourneys, readThisWeek, setReadTogether, useReadTogether, type CircleJourney } from "../lib/readTogether";
import { GroupEmpty, GroupInviteLine } from "./GroupInvite";
import { JourneyLine, JourneyRing, PersonJourney, ReadTogetherAsk, TogetherJoined, WeekInWord } from "./ReadTogether";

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

// ---------------------------------------------------------------------------
// Small pieces, shared by the list, the cards and the sheets

const TINTS = ["#F5B041", "#9BC2FF", "#E9A3C9", "#9EE6C2", "#C9B6FF", "#FFB08A"];
const tintFor = (name: string) => TINTS[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS.length];
const norm = (s: string) => s.trim().toLowerCase();
const shortDate = (d: YMD, days: number) => {
  const dt = new Date(Date.UTC(d.y, d.m - 1, d.d));
  return dt.toLocaleDateString("en-GB", days < 7 ? { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" });
};
const whenLabel = (days: number, date: YMD) => (days === 0 ? "Today" : days === 1 ? "Tomorrow" : days < 7 ? `In ${days} days` : shortDate(date, days));

function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full font-semibold text-[#0B0F1C]"
      style={{ width: size, height: size, background: tintFor(name), fontSize: Math.round(size * 0.4) }}>
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

type BadgeKind = "both" | "sees" | "waiting" | "expired";
function Badge({ kind }: { kind: BadgeKind }) {
  const look: Record<BadgeKind, [string, string]> = {
    both: ["⇄ Both ways", "border-gold/35 bg-gold/[0.12] text-[#FFD58A]"],
    sees: ["Sees yours", "border-[#6EA8FF]/35 bg-[#6EA8FF]/[0.12] text-[#BFD5FF]"],
    waiting: ["Waiting", "border-dashed border-white/25 text-slate-400"],
    expired: ["Expired", "border-dashed border-white/25 text-slate-500"],
  };
  const [text, cls] = look[kind];
  return <span className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 text-[11px] font-medium ${cls}`}>{text}</span>;
}

/** The next thing to celebrate for a row (shown in the list and on Coming up cards). */
function nextFor(row: Row): { what: string; days: number | null; when: string; today: boolean } {
  if (row.type === "known") {
    const ms = row.next.daysRemaining <= row.birthday.days;
    const days = ms ? row.next.daysRemaining : row.birthday.days;
    const date = ms ? row.next.date : row.birthday.date;
    return { what: ms ? `Day ${fmt(row.next.dayNumber)}` : "Birthday", days, when: whenLabel(days, date), today: days === 0 };
  }
  if (row.type === "shared") {
    if (row.milestoneToday) return { what: "A milestone day", days: 0, when: "Today", today: true };
    return { what: "Birthday", days: row.birthday.days, when: whenLabel(row.birthday.days, row.birthday.date), today: row.birthday.days === 0 };
  }
  if (!row.member.invite) return { what: "Sees yours", days: null, when: "Connect", today: false };
  const expired = row.member.invite?.state === "expired";
  return { what: expired ? "Invite expired" : "Invite sent", days: null, when: expired ? "Send a new one" : "Waiting for them", today: false };
}

const pill = "inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium leading-none transition";
const pillOn = "border-gold/50 bg-gold/[0.16] text-[#FFE7B8]";
const pillOff = "border-white/[0.10] bg-white/[0.03] text-slate-300 hover:border-white/20";
const twin = "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] font-semibold transition active:scale-[0.98]";
const twinPrimary = `${twin} bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] text-[#111]`;
const twinGhost = `${twin} border border-white/15 bg-white/[0.03] font-medium text-slate-100`;

/** Choose a group: required, pre-selected from the words typed (until the person picks one themselves). */
function GroupPicker({ value, onChange, from }: { value: CircleGroup | null; onChange: (g: CircleGroup) => void; from?: string }) {
  return (
    <fieldset className="min-w-0">
      <legend className="label">Group</legend>
      <div className="grid grid-cols-5 gap-1.5">
        {GROUPS.map((g) => (
          <button type="button" key={g.key} onClick={() => onChange(g.key)} aria-pressed={value === g.key}
            className={`${pill} h-9 w-full px-0 text-[12.5px] ${value === g.key ? pillOn : pillOff}`}>
            {g.label}
          </button>
        ))}
      </div>
      {from && value && <p className="mt-2 text-[12.5px] text-slate-400">Picked <b className="font-semibold text-[#FFE7B8]">{GROUPS.find((g) => g.key === value)!.label}</b> from “{from}”. Tap another group if that's not right.</p>}
    </fieldset>
  );
}

// ---------------------------------------------------------------------------

type Sheet =
  | { kind: "person"; id: string }
  | { kind: "menu" }
  | { kind: "add" }
  | { kind: "edit"; id: string }
  | { kind: "invite"; name?: string; group?: CircleGroup }
  | { kind: "sharer"; token: string }
  | { kind: "settings" }
  | { kind: "together" };

export function CircleView({
  members, inclusive, onChange, onAdded, onBless, dayNumber, inviterName, myBirthDate, flash,
}: {
  /** Your own birth date: offered (month and day) when you connect with someone. */
  myBirthDate?: string;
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
  const clearInviteBack = () => { try { localStorage.removeItem(INVITE_BACK_KEY); } catch { /* ignore */ } setInviteBack(null); };
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [sort, setSort] = useState<"soonest" | "az">("soonest");
  const [filter, setFilter] = useState<CircleGroup | null>(null);
  const [query, setQuery] = useState("");
  const [sharers, setSharers] = useState<MyShare[]>([]);
  const [mutual, setMutual] = useState<Mutual[]>([]);
  // Names connected people use for themselves (both ways only), offered as a suggestion.
  const [theirNames, setTheirNames] = useState<Map<string, string>>(new Map());
  const theirName = (m: CircleMember) => {
    const t = m.invite && theirNames.get(m.invite.id);
    return t && norm(t) !== norm(m.name) ? t : null;
  };
  const nameNote = (m: CircleMember) => { const t = theirName(m); return t && m.nameKept !== t ? t : null; };
  const adoptTheirName = (m: CircleMember, t: string) => {
    onChange(members.map((x) => (x.id === m.id ? { ...x, name: t, nameKept: undefined } : x)));
    flash(`Now showing ${t} ✓`);
  };
  const keepMyName = (m: CircleMember, t: string) => onChange(members.map((x) => (x.id === m.id ? { ...x, nameKept: t } : x)));
  // Read Together: Bible journeys of people who are in your Circle and you in theirs.
  const rt = useReadTogether();
  const [rtBusy, setRtBusy] = useState(false);
  useEffect(() => { if (invitesAvailable()) void loadCircleJourneys().catch(() => {}); }, []);
  const journeyFor = (m: CircleMember): CircleJourney | undefined => (m.invite ? rt.rows.find((j) => j.invite_id === m.invite!.id) : undefined);
  const turnOnReading = async () => {
    setRtBusy(true);
    try { await setReadTogether(true); setSheet({ kind: "together" }); }
    catch { flash("Couldn't turn on Read Together. Please try again online."); }
    finally { setRtBusy(false); }
  };
  const today = localToday();
  const todayISO = toISO(today);

  // People who can see your birthday (shares linked to your account).
  const loadSharers = () => {
    if (!invitesAvailable()) return;
    myShares().then(setSharers).catch(() => setSharers([]));
    circleMutual().then(setMutual).catch(() => setMutual([]));
    circleTheirNames().then(setTheirNames).catch(() => setTheirNames(new Map()));
  };
  useEffect(loadSharers, []);

  // Refresh friends who shared their birthday through an invite.
  useEffect(() => {
    const invited = members.filter((m) => m.invite);
    if (!invitesAvailable()) return;
    let alive = true;
    // With no invites on this phone, ask only if it already has an account (a connection
    // accepted in another browser can still be waiting to appear here).
    fetchSharedBirthdays(todayISO, !invited.length).then((rows) => {
      if (!alive) return;
      const byId = new Map(rows.map((r) => [r.invite_id, r]));
      const known0 = new Set(members.flatMap((m) => (m.invite ? [m.invite.id] : [])));
      const claimed = new Set<string>();
      let changed = false;
      const next = members.map((m) => {
        if (!m.invite) return m;
        let r = byId.get(m.invite.id);
        let invite = m.invite;
        // Their share on this link is gone, but they still share through another link of yours
        // to the same name (they accepted two, then removed one as a duplicate): use that one.
        if (!r) {
          const alt = rows.find((x) => !known0.has(x.invite_id) && !claimed.has(x.invite_id) && !!x.name && norm(x.name) === norm(m.name));
          if (alt) { r = alt; claimed.add(alt.invite_id); invite = { ...invite, id: alt.invite_id, everShared: invite.everShared || invite.state === "shared" }; }
        }
        if (r) invite = { ...invite, state: "shared", month: r.birth_month, day: r.birth_day, milestoneToday: r.milestone_today, everShared: true, ...(invite.state !== "shared" && !invite.everShared ? { joinedNotice: true } : {}) };
        else if (invite.state === "shared") invite = { ...invite, state: "pending", month: undefined, day: undefined, milestoneToday: undefined }; // they removed it
        else if (invite.state === "pending" && invite.expiresAt && new Date(invite.expiresAt) < new Date()) invite = { ...invite, state: "expired" };
        // Someone you added yourself confirmed their birthday. The server says only whether the
        // year you typed is right: keep it (with their day and month) if so, drop it if not.
        const birthDate = r ? confirmedBirthDate(m.birthDate, r) : m.birthDate;
        if (JSON.stringify(invite) !== JSON.stringify(m.invite) || birthDate !== m.birthDate) {
          changed = true;
          const { birthDate: _old, ...rest } = m;
          return { ...rest, invite, ...(birthDate ? { birthDate } : {}) };
        }
        return m;
      });
      // Connections accepted in another browser (Safari rather than the Home Screen app): add them.
      const known = new Set([...known0, ...claimed]);
      for (const r of rows) {
        if (!r.connect || known.has(r.invite_id) || !r.name) continue;
        const invite = { id: r.invite_id, state: "shared" as const, month: r.birth_month, day: r.birth_day, milestoneToday: r.milestone_today, connect: true };
        const same = next.findIndex((m) => !m.invite && norm(m.name) === norm(r.name!));
        if (same >= 0) next[same] = { ...next[same], invite };
        else next.push({ id: crypto.randomUUID?.() ?? `c-${r.invite_id}`, name: r.name, relation: "", group: "other", invite });
        changed = true;
      }
      if (changed) onChange(next);
    }).catch(() => { /* offline: keep what we have */ });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayISO, members.map((m) => m.invite?.id ?? "").join()]);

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

  // Match "who can see your birthday" to the people in your Circle, so nobody is listed twice:
  // by account first (your invite and theirs accepted while signed in), then by name for the rest.
  const { sharerFor, unmatched } = useMemo(() => {
    const byToken = new Map(sharers.map((s) => [s.remove_token, s]));
    const claimed = new Set<string>();
    const match = new Map<string, MyShare>();
    for (const m of members) {
      const mu = m.invite && mutual.find((x) => x.invite_id === m.invite!.id);
      const s = mu ? byToken.get(mu.remove_token) : undefined;
      if (s) { match.set(m.id, s); claimed.add(s.remove_token); }
    }
    for (const m of members) {
      if (match.has(m.id)) continue;
      const s = sharers.find((x) => !claimed.has(x.remove_token) && norm(x.inviter_name) === norm(m.name));
      if (s) { match.set(m.id, s); claimed.add(s.remove_token); }
    }
    return { sharerFor: (m: CircleMember) => match.get(m.id), unmatched: sharers.filter((s) => !claimed.has(s.remove_token) && !s.paused) };
  }, [members, sharers, mutual]);
  const badgeFor = (row: Row): BadgeKind | null => {
    const sh = sharerFor(row.member);
    if (row.type === "pending" && !row.member.invite) return sh && !sh.paused ? "sees" : null;
    if (row.type === "pending" || (row.type === "known" && row.member.invite && row.member.invite.state !== "shared")) return row.member.invite?.state === "expired" ? "expired" : "waiting";
    return sh && !sh.paused ? "both" : null;
  };

  // Removing someone is complete: their link stops, they stop seeing your birthday,
  // and nothing suggests inviting them back.
  // The same account behind two entries (they were added twice, e.g. each invited the other):
  // the extra entry points at the one to keep (the one with a relationship, else the older).
  const accountOf = (m: CircleMember) => (m.invite ? mutual.find((x) => x.invite_id === m.invite!.id)?.remove_token : undefined);
  const dupOf = useMemo(() => {
    const groups = new Map<string, CircleMember[]>();
    for (const m of members) { const a = accountOf(m); if (a) groups.set(a, [...(groups.get(a) ?? []), m]); }
    const out = new Map<string, CircleMember>();
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      const keep = g.find((m) => m.relation) ?? g[0];
      for (const m of g) if (m !== keep) out.set(m.id, keep);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, mutual]);
  const removeDuplicate = (dup: CircleMember, keep: CircleMember) => {
    if (dup.invite && invitesAvailable()) void deleteCircleInvite(dup.invite.id).catch(() => {});
    onChange(members.filter((x) => x.id !== dup.id).map((x) => (x.id === keep.id
      ? { ...x, relation: x.relation || dup.relation, group: x.group === "other" ? dup.group : x.group } : x)));
    flash(`Removed the extra ${dup.name}. ${keep.name} stays, with everything shared ✓`);
  };
  // Someone who sees your birthday through a second link from the same person (you accepted two
  // of their invites): the one already in your Circle, by name, whose other link is matched.
  const sameAsMember = (s: MyShare) => members.find((m) => norm(m.name) === norm(s.inviter_name) && sharerFor(m) && sharerFor(m)!.remove_token !== s.remove_token);
  /** Stop one person seeing your birthday through this one link. */
  const stopSharing = async (shown: MyShare, dup: boolean) => {
    // Of two links from the same person, the newer one goes: their app keeps the older entry
    // (see dupOf), so both sides end up with the same single connection.
    const other = dup ? sharerFor(sameAsMember(shown)!) : undefined;
    const s = other && new Date(other.shared_at) > new Date(shown.shared_at) ? other : shown;
    setSharers((all) => all.filter((x) => x.remove_token !== s.remove_token));
    setSheet(null);
    try {
      await removeSharedBirthday(s.remove_token);
      flash(dup ? `Removed the extra ${s.inviter_name}. ${s.inviter_name} in your Circle stays as it is ✓` : `${s.inviter_name} no longer sees your birthday.`);
    } catch { flash("Couldn't change that. Please try again online."); }
    loadSharers();
  };
  const remove = (m: CircleMember) => {
    if (m.invite && invitesAvailable()) void deleteCircleInvite(m.invite.id).catch(() => {});
    // Never stop sharing your birthday with someone who is still in your Circle under another entry.
    const acct = accountOf(m);
    const s = acct && members.some((x) => x.id !== m.id && accountOf(x) === acct) ? undefined : sharerFor(m);
    if (s) {
      setSharers((all) => all.filter((x) => x.remove_token !== s.remove_token));
      void removeSharedBirthday(s.remove_token).catch(() => {}).finally(loadSharers);
    }
    if (inviteBack && norm(inviteBack) === norm(m.name)) clearInviteBack();
    onChange(members.filter((x) => x.id !== m.id));
  };
  const resend = async (m: CircleMember) => {
    try {
      const shareMine = m.invite?.shareMine !== false && !!myBirthDate; // a new link keeps the both-ways choice
      const inv = await createCircleInvite(inviterName, m.name, { inviterBirth: shareMine ? myBirthDate : null });
      onChange(members.map((x) => (x.id === m.id ? { ...x, invite: { id: inv.id, state: "pending", expiresAt: inv.expires_at, shareMine } } : x)));
      await shareInvite(inviterName, m.name, inv.id, shareMine);
    } catch { flash("Couldn't create the invite. Please try again online."); }
  };

  // Connect someone you added yourself: a private link; your entry stays as it is until they confirm.
  const connect = async (m: CircleMember, shareMine: boolean) => {
    try {
      const inv = await createCircleInvite(inviterName, m.name, { connect: true, yearHint: m.birthDate ? Number(m.birthDate.slice(0, 4)) : undefined, inviterBirth: shareMine ? myBirthDate ?? null : null });
      onChange(members.map((x) => (x.id === m.id ? { ...x, invite: { id: inv.id, state: "pending", expiresAt: inv.expires_at, connect: true, shareMine } } : x)));
      await shareConnect(inviterName, m.name, inv.id);
    } catch { flash("Couldn't create the link. Please try again online."); }
  };
  const cancelLink = (m: CircleMember) => {
    if (m.invite && invitesAvailable()) void deleteCircleInvite(m.invite.id).catch(() => {});
    onChange(members.map((x) => { if (x.id !== m.id) return x; const { invite: _i, ...rest } = x; return rest; }));
  };

  const joined = members.filter((m) => m.invite?.joinedNotice);
  // Fix a mistake. While a link is waiting, the server's copy (name, and the year to check) follows.
  const saveEdit = async (next: CircleMember) => {
    const before = members.find((x) => x.id === next.id);
    onChange(members.map((x) => (x.id === next.id ? next : x)));
    setSheet({ kind: "person", id: next.id });
    const inv = next.invite;
    if (!inv || inv.state === "shared" || !before) return flash(`${next.name} updated.`);
    if (before.name === next.name && before.birthDate === next.birthDate) return flash(`${next.name} updated.`);
    try { await editPendingInvite(inv.id, next.name, inv.connect ? next.birthDate : undefined); flash(`${next.name} updated.`); }
    catch { flash(`Saved on this phone. Couldn't update ${next.name}'s link; please try again online.`); }
  };
  const dismissJoin = (id: string) => onChange(members.map((m) => (m.id === id && m.invite ? { ...m, invite: { ...m.invite, joinedNotice: false } } : m)));

  const coming = rows.filter((r) => { const n = nextFor(r); return n.days !== null && n.days <= 30; }).slice(0, 5);
  const thisWeek = rows.filter((r) => { const n = nextFor(r); return n.days !== null && n.days <= 6; }).length;
  // Every group always shows, the same five as the invite form; empty ones sit dimmed at the end of the row.
  const counts = GROUPS.map((g) => ({ ...g, n: members.filter((m) => groupOf(m) === g.key).length }));
  const q = norm(query);
  const listed = rows
    .filter((r) => (!filter || groupOf(r.member) === filter) && (!q || norm(r.member.name).includes(q) || norm(r.member.relation).includes(q)))
    .sort((a, b) => (sort === "az" ? a.member.name.localeCompare(b.member.name) : a.sortKey - b.sortKey));
  const listedSharers = filter ? [] : unmatched.filter((s) => !q || norm(s.inviter_name).includes(q));
  const person = sheet?.kind === "person" ? rows.find((r) => r.member.id === sheet.id) : undefined;
  const editing = sheet?.kind === "edit" ? members.find((m) => m.id === sheet.id) : undefined;
  const empty = members.length === 0;

  const settingsButton = (
    <button onClick={() => setSheet({ kind: "settings" })} aria-label="Circle settings"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/[0.12] bg-white/[0.04] text-slate-300 hover:text-slate-100">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>
    </button>
  );

  return (
    <Page eyebrow="My Circle" title={empty ? "Circle of Blessings" : `${members.length} ${members.length === 1 ? "Person" : "People"}`} badge={<DayBadge day={dayNumber} />} actions={empty ? undefined : settingsButton}>
      {empty ? (
        <p className="mb-5 text-[15px] leading-relaxed text-slate-400">The hidden milestones of the people you love, so you can bless them on days nobody else knows about.</p>
      ) : thisWeek > 0 && (
        <p className="-mt-3 mb-5 text-[14px] text-gold">{thisWeek} special {thisWeek === 1 ? "day" : "days"} this week</p>
      )}

      {joined.map((m) => (
        <Notice key={`j-${m.id}`} title={m.invite?.connect ? `✦ You and ${m.name} are connected` : `✦ ${m.name} joined your Circle`}
          text={m.invite?.connect ? `${m.name} confirmed their birthday. You can celebrate each other's days and read together. Send a quick thank you?` : "They added their birthday, so you'll know their special days. Send a quick thank you?"}
          left={["Later", () => dismissJoin(m.id)]} right={["Say thank you", async () => { await shareThanks(m.name, inviterName); dismissJoin(m.id); }]} />
      ))}
      {inviteBack && invitesAvailable() && (
        <Notice title={`Invite ${inviteBack} back`} text={`${inviteBack} added you to their Circle. Send them a private link so you can celebrate their days too.`}
          left={["No thanks", clearInviteBack]} right={[`Invite ${inviteBack}`, () => setSheet({ kind: "invite", name: inviteBack })]} />
      )}

      {!empty && !rt.on && !rt.asked && members.some((m) => journeyFor(m)) && (
        <ReadTogetherAsk names={members.filter((m) => journeyFor(m)).map((m) => m.name)} busy={rtBusy} onYes={() => void turnOnReading()} onLater={dismissReadTogether} />
      )}
      {!empty && rt.on && !q && (
        <WeekInWord names={members.filter((m) => { const j = journeyFor(m); return j?.joined && readThisWeek(j.recent); }).map((m) => m.name)} />
      )}

      {empty ? (
        <div className="space-y-3">
          <AddChoices onKnow={() => setSheet({ kind: "add" })} onInvite={invitesAvailable() ? () => setSheet({ kind: "invite" }) : undefined} />
          {unmatched.map((s) => <SharerNudge key={s.remove_token} name={s.inviter_name} onInvite={() => setSheet({ kind: "invite", name: s.inviter_name })} />)}
        </div>
      ) : (
        <>
          {members.length > 8 && (
            <label className="mb-6 flex h-12 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8B95A7" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your Circle" aria-label="Search your Circle"
                className="min-w-0 flex-1 bg-transparent text-[16px] text-slate-100 placeholder:text-slate-500 focus:outline-none" />
              {query && <button onClick={() => setQuery("")} aria-label="Clear search" className="text-slate-500">✕</button>}
            </label>
          )}

          {coming.length > 0 && !q && (
            <section className="mb-8">
              <SectionHead title="Coming up" note="next 30 days" />
              <div className="space-y-3">
                {coming.map((r) => {
                  const n = nextFor(r);
                  const occasion = r.type === "known" ? (r.next.daysRemaining === 0 ? { kind: "milestone", m: r.next } as Occasion : r.birthday.days === 0 ? { kind: "birthday" } as Occasion : null)
                    : r.type === "shared" ? (r.milestoneToday ? { kind: "private-milestone" } as Occasion : r.birthday.days === 0 ? { kind: "birthday" } as Occasion : null) : null;
                  return (
                    <article key={r.member.id} className={`rounded-3xl border p-4 ${n.today ? "border-gold/40 bg-gold/[0.08]" : "border-gold/20 bg-gold/[0.04]"}`}>
                      <div className="flex items-center gap-3">
                        <JourneyRing size={44} journey={journeyFor(r.member)}><Avatar name={r.member.name} size={44} /></JourneyRing>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[16px] text-star"><span className="font-semibold">{r.member.name}</span>{r.member.relation && <span className="text-slate-500"> · {r.member.relation}</span>}</p>
                          <p className="mt-0.5 text-[13px] text-gold">{n.what}</p>
                        </div>
                        <span className={`shrink-0 text-[12.5px] ${n.today ? "font-semibold text-gold" : "text-slate-400"}`}>{n.when}</span>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2">
                        {occasion
                          ? <button onClick={() => onBless(r.member, occasion)} className={twinPrimary}><IconShare width={15} height={15} /> Send a blessing</button>
                          : <button onClick={() => setSheet({ kind: "person", id: r.member.id })} className={twinPrimary}>Signed card</button>}
                        <button onClick={() => setSheet({ kind: "person", id: r.member.id })} className={twinGhost}>{occasion ? "Signed card" : "Details"}</button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          <section>
            <SectionHead title={filter ? `${GROUPS.find((g) => g.key === filter)!.label} · ${listed.length}` : "Everyone"} />
            {/* Swipe sideways for more groups; the right edge fades to show the row carries on. */}
            <div className="-mx-5 mb-2 flex snap-x scroll-px-5 gap-2 overflow-x-auto px-5 pb-1 pr-10 [mask-image:linear-gradient(to_right,#000_calc(100%-3rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="toolbar" aria-label="Sort and filter">
              <div role="group" aria-label="Sort" className="inline-flex h-8 shrink-0 snap-start items-center rounded-full border border-white/[0.10] bg-white/[0.03] p-0.5">
                {(["soonest", "az"] as const).map((k) => (
                  <button key={k} onClick={() => setSort(k)} aria-pressed={sort === k}
                    className={`h-full rounded-full px-3 text-[13px] font-medium leading-none transition ${sort === k ? "bg-gold/[0.18] text-[#FFE7B8]" : "text-slate-400"}`}>
                    {k === "soonest" ? "Soonest" : "A–Z"}
                  </button>
                ))}
              </div>
              <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 self-center bg-white/[0.12]" />
              {counts.map((g) => (
                <button key={g.key} onClick={() => setFilter(filter === g.key ? null : g.key)} aria-pressed={filter === g.key}
                  className={`${pill} snap-start ${filter === g.key ? pillOn : g.n ? pillOff : `${pillOff} !text-slate-500`}`}>{g.label}{g.n > 0 && <span className="ml-1.5 tabular-nums opacity-70">{g.n}</span>}</button>
              ))}
            </div>

            <ul>
              {listed.map((r) => {
                const n = nextFor(r), badge = badgeFor(r);
                return (
                  <li key={r.member.id}>
                    <button onClick={() => setSheet({ kind: "person", id: r.member.id })}
                      className="flex min-h-[66px] w-full items-center gap-3 border-b border-white/[0.06] py-3 text-left">
                      <JourneyRing size={40} journey={journeyFor(r.member)}><Avatar name={r.member.name} /></JourneyRing>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15.5px] text-slate-100">{r.member.name}{r.member.relation && <span className="text-slate-500"> · {r.member.relation}</span>}</span>
                        <span className={`mt-0.5 block truncate text-[13px] ${n.today ? "text-gold" : "text-slate-400"}`}>{n.what} · {n.when}</span>
                        <JourneyLine journey={journeyFor(r.member)} />
                      </span>
                      {badge && <Badge kind={badge} />}
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2" strokeLinecap="round" aria-hidden className="shrink-0"><path d="M9 6l6 6-6 6" /></svg>
                    </button>
                    {(() => { const keep = dupOf.get(r.member.id); return keep && (
                      <div className="-mt-1 mb-2 ml-[52px] rounded-2xl border border-gold/25 bg-gold/[0.06] px-3 py-2.5">
                        <p className="text-[13px] leading-snug text-slate-200">Same person as <span className="font-semibold text-gold">{keep.name}</span>, added twice.</p>
                        <button onClick={() => removeDuplicate(r.member, keep)} className="mt-2 rounded-full bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] px-3 py-1.5 text-[12.5px] font-semibold text-[#111]">Remove duplicate</button>
                      </div>
                    ); })()}
                    {(() => { const t = !dupOf.has(r.member.id) && nameNote(r.member); return t && (
                      <div className="-mt-1 mb-2 ml-[52px] rounded-2xl border border-gold/25 bg-gold/[0.06] px-3 py-2.5">
                        <p className="text-[13px] leading-snug text-slate-200">{r.member.name} now goes by <span className="font-semibold text-gold">{t}</span> in their own app.</p>
                        <div className="mt-2 flex gap-2">
                          <button onClick={() => adoptTheirName(r.member, t)} className="rounded-full bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] px-3 py-1.5 text-[12.5px] font-semibold text-[#111]">Use {t}</button>
                          <button onClick={() => keepMyName(r.member, t)} className="rounded-full border border-white/15 px-3 py-1.5 text-[12.5px] text-slate-300">Keep {r.member.name}</button>
                        </div>
                      </div>
                    ); })()}
                  </li>
                );
              })}
              {listedSharers.map((s) => (
                <li key={s.remove_token}>
                  <button onClick={() => setSheet({ kind: "sharer", token: s.remove_token })}
                    className="flex min-h-[66px] w-full items-center gap-3 border-b border-white/[0.06] py-3 text-left">
                    <Avatar name={s.inviter_name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15.5px] text-slate-100">{s.inviter_name}</span>
                      <span className="mt-0.5 block truncate text-[13px] text-[#BFD5FF]">Tap to add theirs</span>
                    </span>
                    <Badge kind="sees" />
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="2" strokeLinecap="round" aria-hidden className="shrink-0"><path d="M9 6l6 6-6 6" /></svg>
                  </button>
                  {sameAsMember(s) && (
                    <div className="-mt-1 mb-2 ml-[52px] rounded-2xl border border-gold/25 bg-gold/[0.06] px-3 py-2.5">
                      <p className="text-[13px] leading-snug text-slate-200">A second link from <span className="font-semibold text-gold">{s.inviter_name}</span>, who is already in your Circle.</p>
                      <button onClick={() => void stopSharing(s, true)} className="mt-2 rounded-full bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] px-3 py-1.5 text-[12.5px] font-semibold text-[#111]">Remove duplicate</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {listed.length + listedSharers.length === 0 && (
              <div className="py-8 text-center">
                <p className="text-sm text-slate-500">{q ? `No one called “${query}”.` : `No one in ${filter ? GROUPS.find((g) => g.key === filter)!.label : "this group"} yet.`}</p>
                {!q && <button onClick={() => setSheet({ kind: "menu" })} className="mt-3 text-sm font-medium text-gold">+ Add someone</button>}
              </div>
            )}
            {!q && (filter
              ? (listed.length + listedSharers.length === 0
                ? <GroupEmpty group={filter} onInvite={invitesAvailable() ? () => setSheet({ kind: "invite", group: filter }) : undefined} />
                : <GroupInviteLine group={filter} onInvite={invitesAvailable() ? () => setSheet({ kind: "invite", group: filter }) : undefined} />)
              : null)}
            {/* room for the + button, so the last rows can scroll clear of it */}
            <div aria-hidden className="h-20" />
          </section>
        </>
      )}

      {!empty && (
        <button onClick={() => setSheet({ kind: "menu" })} aria-label="Add to your Circle"
          className="fixed bottom-[calc(var(--tabbar)+0.9rem)] right-[max(1.25rem,calc(50%-18rem+1.25rem))] z-30 grid h-14 w-14 place-items-center rounded-full bg-gradient-to-b from-[#F7C46C] to-[#F0A93A] text-[#111] shadow-[0_10px_30px_rgba(245,176,65,0.35),0_4px_12px_rgba(0,0,0,0.5)] transition active:scale-95">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
        </button>
      )}

      <AnimatePresence>
        {sheet?.kind === "menu" && (
          <Panel key="menu" title="Add to your Circle" onClose={() => setSheet(null)}>
            <AddChoices onKnow={() => setSheet({ kind: "add" })} onInvite={invitesAvailable() ? () => setSheet({ kind: "invite" }) : undefined} />
            {unmatched.length > 0 && <div className="mt-3 space-y-3">{unmatched.map((s) => <SharerNudge key={s.remove_token} name={s.inviter_name} onInvite={() => setSheet({ kind: "invite", name: s.inviter_name })} />)}</div>}
          </Panel>
        )}
        {sheet?.kind === "add" && (
          <Panel key="add" title="Add someone" onClose={() => setSheet(null)}>
            <AddForm onCancel={() => setSheet(null)} onAdd={(m) => { onChange([...members, m]); setSheet(null); onAdded?.(m.name); }} />
          </Panel>
        )}
        {sheet?.kind === "edit" && editing && (
          <Panel key="edit" title={`Edit ${editing.name}`} onClose={() => setSheet({ kind: "person", id: editing.id })}>
            <AddForm initial={editing} theirName={theirName(editing) ?? undefined} onCancel={() => setSheet({ kind: "person", id: editing.id })} onAdd={(m) => void saveEdit(m)} />
          </Panel>
        )}
        {sheet?.kind === "invite" && (
          <Panel key="invite" title="Invite to your Circle" onClose={() => setSheet(null)}>
            <InviteForm inviterName={inviterName} myBirthDate={myBirthDate} flash={flash}
              already={(name) => { const m = members.find((x) => norm(x.name) === norm(name) && x.invite?.state === "shared"); return m?.name ?? null; }} initialName={sheet.name} initialGroup={sheet.group} onCancel={() => setSheet(null)}
              onCreated={(added) => {
                onChange([...members, ...added]); setSheet(null);
                if (added.length) onAdded?.(added[added.length - 1].name);
                if (inviteBack && added.some((m) => norm(m.name) === norm(inviteBack))) clearInviteBack();
              }} />
          </Panel>
        )}
        {sheet?.kind === "sharer" && (() => {
          const s = sharers.find((x) => x.remove_token === sheet.token);
          if (!s) return null;
          const dup = sameAsMember(s);
          return (
            <Panel key="sharer" title="Circle" onClose={() => setSheet(null)}>
              <SharerSheet share={s} duplicateOf={dup?.name}
                onAddTheirs={() => setSheet({ kind: "invite", name: s.inviter_name })}
                onOpenMember={dup ? () => setSheet({ kind: "person", id: dup.id }) : undefined}
                onStop={() => void stopSharing(s, !!dup)} />
            </Panel>
          );
        })()}
        {sheet?.kind === "settings" && (
          <Panel key="settings" title="Circle settings" onClose={() => setSheet(null)}>
            <Reminders members={members} inclusive={inclusive} flash={flash} />
            <p className="mt-4 text-[13px] leading-relaxed text-slate-400">People who share their birthday with you show only the month and day, never the year. Your Circle is kept on this phone, and privately with your account if you added an email.</p>
          </Panel>
        )}
        {sheet?.kind === "together" && (
          <Panel key="together" title="Read Together" onClose={() => setSheet(null)}>
            <TogetherJoined
              people={members.flatMap((m) => { const j = journeyFor(m); return j?.joined ? [{ name: m.name, journey: j }] : []; })}
              waiting={members.filter((m) => { const j = journeyFor(m); return j && !j.joined; }).map((m) => m.name)}
              avatar={(name, size) => <Avatar name={name} size={size} />} onDone={() => setSheet(null)} />
          </Panel>
        )}
        {person && (
          <Panel key="person" title="Circle" onClose={() => setSheet(null)}>
            <PersonSheet row={person} sharer={sharerFor(person.member)} organizerName={inviterName} flash={flash}
              journey={<PersonJourney name={person.member.name} journey={journeyFor(person.member)} on={rt.on} busy={rtBusy} onTurnOn={() => void turnOnReading()} />}
              journeyOf={journeyFor(person.member)}
              canConnect={invitesAvailable()} hasMyBirth={!!myBirthDate}
              onConnect={(shareMine) => void connect(person.member, shareMine)}
              onShareAgain={() => person.member.invite && void shareConnect(inviterName, person.member.name, person.member.invite.id)}
              onCancelLink={() => cancelLink(person.member)}
              onBless={(o) => { setSheet(null); onBless(person.member, o); }}
              onResend={() => void resend(person.member)}
              onEdit={() => setSheet({ kind: "edit", id: person.member.id })}
              onShareToggle={async (sh, on) => {
                setSharers((all) => all.map((x) => (x.remove_token === sh.remove_token ? { ...x, paused: !on } : x)));
                try { await pauseSharedBirthday(sh.remove_token, !on); flash(on ? `${sh.inviter_name} can see your birthday again.` : `${sh.inviter_name} no longer sees your birthday.`); }
                catch { setSharers((all) => all.map((x) => (x.remove_token === sh.remove_token ? { ...x, paused: on } : x))); flash("Couldn't change that. Please try again online."); }
              }}
              onRemove={() => { remove(person.member); setSheet(null); flash(`${person.member.name} was removed from your Circle.`); }} />
          </Panel>
        )}
      </AnimatePresence>
    </Page>
  );
}

function SectionHead({ title, note }: { title: string; note?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="text-[11px] font-medium uppercase tracking-[0.26em] text-slate-400">{title}</h2>
      {note && <span className="text-[12px] text-slate-500">{note}</span>}
    </div>
  );
}

/** A dismissable card with two equal buttons. */
function Notice({ title, text, left, right }: { title: string; text: string; left: [string, () => void]; right: [string, () => void] }) {
  return (
    <div className="mb-4 rounded-3xl border border-gold/25 bg-gold/[0.05] p-4">
      <p className="font-medium text-star">{title}</p>
      <p className="mt-1 text-[13.5px] leading-relaxed text-slate-400">{text}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={left[1]} className={twinGhost}>{left[0]}</button>
        <button onClick={right[1]} className={twinPrimary}>{right[0]}</button>
      </div>
    </div>
  );
}

/** The two ways to add someone. */
function AddChoices({ onKnow, onInvite }: { onKnow: () => void; onInvite?: () => void }) {
  const option = (icon: ReactNode, title: string, text: string, onClick: () => void, gold: boolean) => (
    <button onClick={onClick} className={`flex w-full items-center gap-4 rounded-3xl border p-4 text-left transition active:scale-[0.99] ${gold ? "border-gold/30 bg-gold/[0.06]" : "border-white/[0.12] bg-white/[0.03]"}`}>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${gold ? "bg-gold/[0.14] text-gold" : "bg-[#6EA8FF]/[0.14] text-[#9BC2FF]"}`}>{icon}</span>
      <span className="min-w-0"><span className="block text-[15.5px] font-semibold text-slate-100">{title}</span><span className="mt-0.5 block text-[13px] leading-snug text-slate-400">{text}</span></span>
    </button>
  );
  return (
    <div className="space-y-3">
      {option(<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>,
        "I know their birthday", "Add their name and birth date", onKnow, true)}
      {onInvite && option(<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></svg>,
        "Invite them to join", "Send a private link. It's just between you and them, and you'll see only their birthday's day and month.", onInvite, false)}
    </div>
  );
}

/** Someone who sees your birthday but isn't in your Circle: add theirs, or stop sharing (with a second tap). */
function SharerSheet({ share, duplicateOf, onAddTheirs, onOpenMember, onStop }: {
  share: MyShare; duplicateOf?: string; onAddTheirs: () => void; onOpenMember?: () => void; onStop: () => void;
}) {
  const [sure, setSure] = useState(false);
  const since = new Date(share.shared_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  return (
    <div>
      <div className="flex items-center gap-3">
        <Avatar name={share.inviter_name} size={48} />
        <div className="min-w-0">
          <p className="truncate font-serif text-[24px] leading-tight text-star">{share.inviter_name}</p>
          <div className="mt-1"><Badge kind="sees" /></div>
        </div>
      </div>
      {duplicateOf ? (
        <>
          <p className="mt-4 text-[14px] leading-relaxed text-slate-300">
            This is a second link from <b className="font-semibold text-slate-100">{share.inviter_name}</b> (accepted on {since}). {duplicateOf} is already in your Circle, so this one can go. {duplicateOf} stays as it is.
          </p>
          <button onClick={onStop} className={`${twinPrimary} mt-4`}>Remove duplicate</button>
          {onOpenMember && <button onClick={onOpenMember} className={`${twinGhost} mt-2.5`}>Open {duplicateOf}</button>}
        </>
      ) : (
        <>
          <p className="mt-4 text-[14px] leading-relaxed text-slate-300">
            <b className="font-semibold text-slate-100">{share.inviter_name}</b> can see your birthday's day and month (since {since}), but isn't in your Circle yet.
          </p>
          <button onClick={onAddTheirs} className={`${twinPrimary} mt-4`}>Add theirs</button>
          <button onClick={() => (sure ? onStop() : setSure(true))} className={`${twinGhost} mt-2.5 ${sure ? "border-red-400/40 text-red-200" : ""}`}>
            {sure ? `Tap again: ${share.inviter_name} stops seeing it` : "Stop sharing my birthday"}
          </button>
        </>
      )}
    </div>
  );
}

function SharerNudge({ name, onInvite }: { name: string; onInvite: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#6EA8FF]/25 bg-[#6EA8FF]/[0.06] p-3.5">
      <Avatar name={name} size={36} />
      <p className="min-w-0 flex-1 text-[13px] leading-snug text-slate-300"><b className="font-semibold text-slate-100">{name}</b> can see your birthday but isn't in your Circle yet.</p>
      <button onClick={onInvite} className="h-9 shrink-0 rounded-full border border-[#6EA8FF]/40 px-3.5 text-[13px] font-medium text-[#BFD5FF]">Invite back</button>
    </div>
  );
}

/** One person, opened from the list: what's coming, blessing and signed card, both directions of sharing, group, remove. */
function PersonSheet({ row, sharer, organizerName, flash, journey, journeyOf, canConnect, hasMyBirth, onConnect, onShareAgain, onCancelLink, onBless, onResend, onEdit, onShareToggle, onRemove }: {
  row: Row; sharer?: MyShare; organizerName: string; flash: (m: string) => void; journey?: ReactNode; journeyOf?: CircleJourney;
  canConnect: boolean; hasMyBirth: boolean; onConnect: (shareMine: boolean) => void; onShareAgain: () => void; onCancelLink: () => void;
  onBless: (o: Occasion) => void; onResend: () => void; onEdit: () => void; onShareToggle: (s: MyShare, on: boolean) => Promise<void>; onRemove: () => void;
}) {
  const m = row.member;
  const [confirm, setConfirm] = useState<"remove" | null>(null);
  const [toggling, setToggling] = useState(false);
  const group = groupOf(m);
  const groupLabel = GROUPS.find((g) => g.key === group)!.label;
  // "Friend" in the Friends group says the same thing twice: show the group only.
  const label = m.relation && ![groupLabel.toLowerCase(), groupLabel.toLowerCase().replace(/s$/, "")].includes(norm(m.relation)) ? m.relation : "";
  const on = !!sharer && !sharer.paused;
  const badge: BadgeKind | null = row.type === "pending" && !m.invite ? (on ? "sees" : null)
    : row.type === "pending" || (row.type === "known" && m.invite && m.invite.state !== "shared") ? (m.invite?.state === "expired" ? "expired" : "waiting") : on ? "both" : null;
  return (
    <div className="space-y-5 pb-2">
      <div className="flex items-center gap-4">
        <JourneyRing size={56} journey={journeyOf}><Avatar name={m.name} size={56} /></JourneyRing>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-serif text-[30px] leading-tight text-star">{m.name}</h2>
          <p className="mt-0.5 text-[13px] text-slate-400">
            {label && <>{label} · </>}<span className="text-slate-300">{groupLabel}</span>
            <button onClick={onEdit} className="ml-2 text-gold">Edit</button>
          </p>
        </div>
        {badge && <Badge kind={badge} />}
      </div>

      {journey}

      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-4">
        <p className="text-[11px] uppercase tracking-[0.24em] text-slate-400">Coming up</p>
        <div className="mt-2"><RowDetail row={row} /></div>
      </div>

      <RowAction row={row} onBless={(_m, o) => onBless(o)} onResend={onResend} />
      {(row.type === "known" || (row.type === "pending" && !m.invite)) && canConnect && (
        !m.invite ? <ConnectCard name={m.name} hasMyBirth={hasMyBirth} onConnect={onConnect} />
        : m.invite.state !== "shared" ? <ConnectWaiting name={m.name} invite={m.invite} onShareAgain={onShareAgain} onCancel={onCancelLink} onNew={() => onConnect(m.invite?.shareMine ?? true)} />
        : null
      )}
      <RowGroup row={row} organizerName={organizerName} flash={flash} />

      {(row.type !== "pending" || !m.invite) && (
        <div className="rounded-3xl border border-white/10 bg-white/[0.03] px-4">
          {row.type !== "pending" && (
            <div className="border-b border-white/[0.06] py-3.5">
              <p className="text-[14.5px] text-slate-100">You see {m.name}'s birthday</p>
              <p className="mt-0.5 text-[12.5px] text-slate-400">{row.type === "shared" ? "Shared by them · month and day only" : m.invite?.state === "shared" ? `You added it · confirmed by ${m.name}` : "You added it yourself"}</p>
            </div>
          )}
          <div className="py-3.5">
            {sharer ? (
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0"><span className="block text-[14.5px] text-slate-100">{m.name} can see my birthday</span>
                  <span className="mt-0.5 block text-[12.5px] text-slate-400">{on ? "Day and month only, never the year" : `Off · ${m.name} won't see it or be reminded`}</span></span>
                <button role="switch" aria-checked={on} aria-label={`${m.name} can see my birthday`} disabled={toggling}
                  onClick={async () => { setToggling(true); try { await onShareToggle(sharer, !on); } finally { setToggling(false); } }}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-gold" : "bg-white/15"}`}>
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-6" : "left-1"}`} />
                </button>
              </div>
            ) : (
              <p className="text-[13px] text-slate-400">{m.name} doesn't see your birthday. If they invite you to their Circle, it will show here.</p>
            )}
          </div>
        </div>
      )}

      {confirm === "remove" ? (
        <div className="rounded-2xl border border-rose-300/25 bg-rose-300/[0.05] p-3">
          <p className="text-[13px] text-slate-300">Remove {m.name} from your Circle?{sharer ? ` You'll stop seeing each other's birthdays.` : m.invite ? " Their invite link will stop working." : ""}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={() => setConfirm(null)} className={twinGhost}>Keep</button>
            <button onClick={onRemove} className={`${twin} border border-rose-300/40 font-medium text-rose-200`}>Remove</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setConfirm("remove")} className="flex w-full items-center justify-center gap-2 py-2 text-[14px] text-rose-300/90">
          <IconTrash width={16} height={16} /> Remove {m.name} from your Circle
        </button>
      )}
    </div>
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
  if (!inv) return <p className="mt-0.5 text-sm text-slate-500">Can see your birthday · connect to see theirs</p>;
  return (
    <p className="mt-0.5 text-sm text-slate-500">
      {inv?.state === "expired" ? "Invite expired before they replied" : `Invite sent · waiting for them${inv?.expiresAt ? ` (link works until ${formatDate(parseISODate(inv.expiresAt.slice(0, 10))!, false)})` : ""}`}
    </p>
  );
}

function RowAction({ row, onBless, onResend }: { row: Row; onBless: (m: CircleMember, o: Occasion) => void; onResend: () => void }) {
  if (row.type === "pending" && !row.member.invite) return null; // not invited: Connect is offered below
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
      <button onClick={onResend} className={twinGhost}>
        {row.member.invite?.state === "expired" ? "Send a new invite" : "Send the invite again"}
      </button>
    );
  }
  if (!occasion) return <p className="rounded-2xl bg-white/[0.03] px-4 py-3 text-[13px] leading-relaxed text-slate-400">{hint}</p>;
  const label = occasion.kind === "birthday" ? "Send birthday blessing" : "Send blessing";
  return (
    <button onClick={() => onBless(row.member, occasion!)} className={twinPrimary}>
      <IconShare width={16} height={16} /> {label}
    </button>
  );
}

async function shareInvite(inviterName: string, friendName: string, id: string, both = false) {
  const link = circleInviteLink(id);
  const who = inviterName || "A friend";
  const text = both
    ? `${friendName}, ${who} would love to connect with you on ${APP_NAME} ✨ so you can celebrate each other's special days. ` +
      `It's just between you two: only your birthdays' day and month are shared, never the year. Leave any time.\n${link}`
    : `${friendName}, ${who} would love to add you to their Circle on ${APP_NAME} ✨ so they can celebrate your special days. ` +
      `It's just between you two: only your birthday's day and month are shared, never the year. Leave any time.\n${link}`;
  if ("share" in navigator) {
    try { await navigator.share({ text }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

interface Draft { key: number; name: string; relation: string; group?: CircleGroup }

function InviteForm({ inviterName, myBirthDate, initialName, initialGroup, onCreated, onCancel, flash, already }: {
  inviterName: string; myBirthDate?: string; initialName?: string; initialGroup?: CircleGroup; onCreated: (m: CircleMember[]) => void; onCancel: () => void; flash: (msg: string) => void;
  /** The name of someone with this name who already joined your Circle, if any. */
  already?: (name: string) => string | null;
}) {
  const [people, setPeople] = useState<Draft[]>([{ key: 0, name: initialName ?? "", relation: "", group: initialGroup }]);
  const [busy, setBusy] = useState(false);
  // Both ways in one step: they see your birthday too (day and month), so they needn't invite you back.
  const [shareMine, setShareMine] = useState(!!myBirthDate);
  const set = (key: number, patch: Partial<Draft>) => setPeople((p) => p.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const list = people.map((d) => ({ ...d, name: d.name.trim(), relation: d.relation.trim() })).filter((d) => d.name);
    if (!list.length) return flash("Add at least one name.");
    if (list.some((d) => !(d.group ?? guessGroup(d.relation)))) return flash("Choose a group for each person.");
    setBusy(true);
    try {
      // One link per person, so each one agrees to share for themselves.
      const mine = shareMine && myBirthDate ? myBirthDate : null;
      const made = await Promise.all(list.map(async (d) => ({ d, inv: await createCircleInvite(inviterName, d.name, { inviterBirth: mine }) })));
      onCreated(made.map(({ d, inv }) => ({ id: crypto.randomUUID?.() ?? `${Date.now()}-${d.key}`, name: d.name, relation: d.relation, group: d.group ?? guessGroup(d.relation) ?? "other", invite: { id: inv.id, state: "pending", expiresAt: inv.expires_at, shareMine: !!mine } })));
      if (made.length === 1) await shareInvite(inviterName, made[0].d.name, made[0].inv.id, !!mine);
      else await shareGroupInvite(inviterName, made.map(({ d, inv }) => ({ name: d.name, id: inv.id })), !!mine);
    } catch {
      flash("Couldn't create the invites. Please try again online.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="min-w-0 space-y-5">
      <p className="text-sm text-slate-300">Each person gets their own private link, just between you and them. {shareMine ? "When they join, you can see each other's birthdays (day and month only) and be told on each other's milestone days." : "You'll see only their birthday's day and month, and you'll be told on their milestone days."}</p>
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
          {(() => { const a = d.name.trim() && already?.(d.name.trim()); return a && (
              <p className="rounded-xl border border-gold/25 bg-gold/[0.06] px-3 py-2 text-[12.5px] leading-snug text-slate-200">
                <b className="font-semibold text-gold">{a}</b> has already joined your Circle. A new link would add you to theirs a second time, so only send one if this is someone else.
              </p>
            ); })()}
          <label className="block">
            <span className="label">Relationship <span className="normal-case tracking-normal text-slate-500">(optional)</span></span>
            <input className="field" placeholder="e.g. Brother, Cousin, my pastor" value={d.relation} onChange={(e) => set(d.key, { relation: e.target.value })} maxLength={30} autoComplete="off" />
          </label>
          <GroupPicker value={d.group ?? guessGroup(d.relation)} onChange={(g) => set(d.key, { group: g })} from={!d.group && guessGroup(d.relation) ? d.relation.trim() : undefined} />
        </div>
      ))}
      {people.length < 12 && (
        <button type="button" onClick={() => setPeople((p) => [...p, { key: Math.max(...p.map((x) => x.key)) + 1, name: "", relation: "", group: initialGroup }])}
          className="h-11 w-full rounded-full border border-dashed border-white/20 text-[14px] text-slate-300 hover:border-gold/40">
          + Add another person
        </button>
      )}
      {myBirthDate && (
        <label className="flex items-start gap-3 rounded-2xl border border-gold/30 bg-gold/[0.06] px-3.5 py-3 text-[13.5px] text-slate-200">
          <input type="checkbox" checked={shareMine} onChange={(e) => setShareMine(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#F5B041]" />
          <span><b className="font-semibold text-star">Let them see my birthday too</b><span className="block text-[12px] leading-snug text-slate-400">So you can connect both ways in one step. Day and month only, never the year.</span></span>
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className={twinGhost}>Cancel</button>
        <button className={twinPrimary} disabled={busy}>{busy ? "Creating…" : people.filter((d) => d.name.trim()).length > 1 ? "Create & send links" : "Create & send link"}</button>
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
async function shareGroupInvite(inviterName: string, people: { name: string; id: string }[], both = false) {
  const who = inviterName || "A friend";
  const text =
    `${who} would love to celebrate each of you on ${APP_NAME}. ` +
    (both
      ? `Please tap your own link to connect: you'll see each other's birthdays, the month and day only, never the year, `
      : `Please tap your own link to add your birthday privately: ${who} will only see the month and day, never the year, `) +
    `and you can remove it at any time.\n\n` +
    people.map((p) => `${p.name}: ${circleInviteLink(p.id)}`).join("\n");
  await shareText(text);
}

/** Someone you added yourself: send a private link so they can confirm and connect. */
function ConnectCard({ name, hasMyBirth, onConnect }: { name: string; hasMyBirth: boolean; onConnect: (shareMine: boolean) => void }) {
  const [shareMine, setShareMine] = useState(hasMyBirth);
  const [busy, setBusy] = useState(false);
  return (
    <div className="rounded-3xl border border-gold/30 bg-gold/[0.06] p-4">
      <p className="font-serif text-[18px] text-star">Connect with {name}</p>
      <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">Send a private link. When {name} accepts, you're connected: you can read the Bible together and celebrate each other's days.</p>
      {hasMyBirth && (
        <label className="mt-3 flex items-start gap-3 text-[13px] text-slate-200">
          <input type="checkbox" checked={shareMine} onChange={(e) => setShareMine(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#F5B041]" />
          <span>Let {name} see my birthday too<span className="block text-[12px] text-slate-400">Month and day only, never the year</span></span>
        </label>
      )}
      <button disabled={busy} onClick={async () => { setBusy(true); try { await onConnect(shareMine); } finally { setBusy(false); } }} className={`${twinPrimary} mt-4`}>
        {busy ? "One moment…" : `Send ${name} a link`}
      </button>
    </div>
  );
}

function ConnectWaiting({ name, invite, onShareAgain, onCancel, onNew }: {
  name: string; invite: NonNullable<CircleMember["invite"]>; onShareAgain: () => void; onCancel: () => void; onNew: () => void;
}) {
  const until = invite.expiresAt ? new Date(invite.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
  const expired = invite.state === "expired";
  return (
    <div className="rounded-3xl border border-dashed border-gold/30 p-4">
      <p className="font-serif text-[18px] text-star">{expired ? `${name}'s link expired` : `Waiting for ${name}`}</p>
      <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">{expired ? "Send a new link to connect." : `The link works until ${until}. Once ${name} accepts, you'll be connected.`}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {expired ? <button onClick={onNew} className={twinPrimary}>Send a new link</button> : <button onClick={onShareAgain} className={twinGhost}>Send again</button>}
        <button onClick={onCancel} className={twinGhost}>Cancel link</button>
      </div>
    </div>
  );
}

async function shareConnect(inviterName: string, friendName: string, id: string) {
  const who = inviterName || "A friend";
  await shareText(`${friendName}, ${who} would love to connect with you on ${APP_NAME} ✨: just the two of you, celebrating each other's special days and reading the Bible together. ` +
    `Only your birthday's day and month are shared, never the year. Leave any time.\n${circleInviteLink(id)}`);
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
            {status === "install-first" ? "On iPhone, add aSTARinUS to your Home Screen first (Share, then Add to Home Screen), then open it from there."
              : status === "denied" ? "Notifications are blocked for aSTARinUS. Allow them in your phone's settings."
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

/** Add someone, or (with `initial`) fix a mistake in someone already added. */
function AddForm({ onAdd, onCancel, initial, theirName }: { onAdd: (m: CircleMember) => void; onCancel?: () => void; initial?: CircleMember; /** The name they use for themselves (both ways only), offered under the name field. */ theirName?: string }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [relation, setRelation] = useState(initial?.relation ?? "");
  const [group, setGroup] = useState<CircleGroup | null>(initial ? groupOf(initial) : null);
  const [picked, setPicked] = useState(!!initial); // the person chose the group themselves
  const [date, setDate] = useState(initial?.birthDate ?? "");
  // Once they've confirmed or shared it, the birthday is theirs: it can't be changed here.
  const confirmed = initial?.invite?.state === "shared";
  const dateEditable = !initial || (!confirmed && !!initial.birthDate);
  const waiting = !!initial?.invite && !confirmed && !!initial.invite.connect;
  const [err, setErr] = useState("");
  const guessed = picked ? null : guessGroup(relation);
  const shown = picked ? group : guessed;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = parseISODate(date);
    if (!name.trim()) return setErr("Add a name.");
    if (!shown) return setErr("Choose a group.");
    if (dateEditable && (!b || toUTCDay(b) > toUTCDay(localToday()))) return setErr("Choose a valid birth date.");
    if (initial) return onAdd({ ...initial, name: name.trim(), relation: relation.trim(), group: shown, ...(dateEditable ? { birthDate: date } : {}) });
    onAdd({ id: crypto.randomUUID?.() ?? String(Date.now()), name: name.trim(), relation: relation.trim(), group: shown, birthDate: date });
  };
  return (
    <form onSubmit={submit} className="min-w-0 space-y-5">
      <label className="block">
        <span className="label">Name</span>
        <input className="field" placeholder="e.g. David" value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} maxLength={40} autoComplete="off" />
        {theirName && norm(theirName) !== norm(name) && (
          <p className="mt-2 text-[12.5px] text-slate-400">They go by <span className="font-semibold text-gold">{theirName}</span> in their own app · <button type="button" onClick={() => { setName(theirName); setErr(""); }} className="text-gold underline underline-offset-[3px]">Use {theirName}</button></p>
        )}
      </label>
      <label className="block">
        <span className="label">Relationship <span className="normal-case tracking-normal text-slate-500">(optional, your own words)</span></span>
        <input className="field" placeholder="e.g. Brother, Cousin, my pastor" value={relation} onChange={(e) => setRelation(e.target.value)} maxLength={30} autoComplete="off" />
      </label>
      <GroupPicker value={shown} onChange={(g) => { setGroup(g); setPicked(true); setErr(""); }} from={!picked && guessed ? relation.trim() : undefined} />
      {dateEditable && <DateField blank={!initial} value={date} onChange={(v) => { setDate(v); setErr(""); }} />}
      {waiting && <p className="-mt-2 text-[12.5px] leading-relaxed text-slate-400">Your link to {initial!.name} is still waiting. Any change here is used when {initial!.name} answers.</p>}
      {initial && confirmed && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-[13px] leading-relaxed text-slate-400">
          <span className="text-gold">✓</span>&nbsp; <b className="font-medium text-slate-200">Birthday {initial.invite?.connect ? "confirmed" : "shared"} by {initial.name}.</b> It's theirs now, so it can't be changed here.
        </div>
      )}
      {err && <p className="text-sm text-amber">{err}</p>}
      <div className={`grid gap-2 ${onCancel ? "grid-cols-2" : "grid-cols-1"}`}>
        {onCancel && <button type="button" onClick={onCancel} className={twinGhost}>Cancel</button>}
        <button className={twinPrimary}>{initial ? "Save" : name.trim() ? `Add ${name.trim()}` : "Add"}</button>
      </div>
    </form>
  );
}
