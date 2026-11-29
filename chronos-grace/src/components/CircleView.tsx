import { FormEvent, useMemo, useState } from "react";
import { daysLived, fmt, localToday, parseISODate, toUTCDay } from "../lib/dates";
import { MilestoneDetail, allMilestones, detail } from "../lib/milestones";
import type { CircleMember } from "../lib/storage";
import { Page } from "./Page";
import { DayBadge } from "./DayBadge";
import { DateField, DEFAULT_BIRTH_DATE } from "./DateField";
import { IconShare, IconTrash } from "./icons";
import { countdownLabel } from "./MilestoneViews";

interface Row {
  member: CircleMember;
  dayNumber: number;
  next: MilestoneDetail;
}

export function CircleView({
  members, inclusive, onChange, onBless, dayNumber,
}: {
  members: CircleMember[];
  inclusive: boolean;
  onChange: (m: CircleMember[]) => void;
  onBless: (member: CircleMember, m: MilestoneDetail) => void;
  dayNumber: number;
}) {
  const [adding, setAdding] = useState(members.length === 0);
  const today = localToday();
  const rows: Row[] = useMemo(() => {
    return members
      .map((member) => {
        const birth = parseISODate(member.birthDate)!;
        const dayNumber = daysLived(birth, today, inclusive);
        const list = allMilestones(dayNumber + 6000);
        const nm = list.find((x) => x.dayNumber >= dayNumber && (x.kind !== "pattern" || x.dayNumber - dayNumber < 400))!;
        return { member, dayNumber, next: detail(nm, birth, today, inclusive) };
      })
      .sort((a, b) => a.next.daysRemaining - b.next.daysRemaining);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, inclusive]);

  return (
    <Page eyebrow="Circle" title="Circle of Blessings" badge={<DayBadge day={dayNumber} />}>
      <p className="mb-4 text-sm text-slate-400">The hidden milestones of the people you love, so you can bless them on days nobody else knows about.</p>
      <ul className="space-y-3">
        {rows.map(({ member, dayNumber, next }) => (
          <li key={member.id} className="rounded-2xl border border-white/5 bg-white/[0.03] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-100">{member.name} {member.relation && <span className="text-sm font-normal text-slate-500">· {member.relation}</span>}</p>
                <p className="mt-0.5 text-sm text-slate-400">
                  {next.daysRemaining === 0 ? (
                    <span className="text-gold">Reaches Day {fmt(next.dayNumber)} today!</span>
                  ) : (
                    <>Hits <span className="text-beacon">{fmt(next.dayNumber)}</span> days {countdownLabel(next.daysRemaining)}</>
                  )}
                </p>
                <p className="text-xs text-slate-500">Currently day {fmt(dayNumber)}</p>
              </div>
              <button onClick={() => onChange(members.filter((m) => m.id !== member.id))} aria-label={`Remove ${member.name}`} className="rounded-full p-2 text-slate-500 hover:text-slate-300">
                <IconTrash width={18} height={18} />
              </button>
            </div>
            <button onClick={() => onBless(member, next)} className="btn-ghost mt-3 flex w-full items-center justify-center gap-2">
              <IconShare width={16} height={16} /> Send blessing
            </button>
          </li>
        ))}
      </ul>
      {adding ? (
        <AddForm onCancel={members.length ? () => setAdding(false) : undefined} onAdd={(m) => { onChange([...members, m]); setAdding(false); }} />
      ) : (
        <button onClick={() => setAdding(true)} className="btn-primary mt-4 w-full">Add someone</button>
      )}
    </Page>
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
