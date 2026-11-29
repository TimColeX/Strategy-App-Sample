import { useState } from "react";
import { localToday, parseISODate, toISO, toUTCDay } from "../lib/dates";
import type { UserProfile } from "../lib/storage";
import { Panel } from "./Panel";

export function SettingsView({ profile, onSave, onReset, onClose }: {
  profile: UserProfile;
  onSave: (p: UserProfile) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(profile.name);
  const [date, setDate] = useState(profile.birthDate);
  const [confirmReset, setConfirmReset] = useState(false);
  const validDate = (() => { const b = parseISODate(date); return !!b && toUTCDay(b) <= toUTCDay(localToday()); })();

  const toggleGyro = async () => {
    if (!profile.gyroParallax) {
      const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      if (D.requestPermission) {
        try { if ((await D.requestPermission()) !== "granted") return; } catch { return; }
      }
    }
    onSave({ ...profile, gyroParallax: !profile.gyroParallax });
  };

  return (
    <Panel title="Settings" onClose={onClose}>
      <div className="space-y-5">
        <label className="block">
          <span className="label">First name</span>
          <input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={() => onSave({ ...profile, name: name.trim() })} />
        </label>
        <label className="block">
          <span className="label">Birth date</span>
          <input className="field" type="date" max={toISO(localToday())} value={date}
            onChange={(e) => setDate(e.target.value)}
            onBlur={() => validDate && onSave({ ...profile, birthDate: date })} />
        </label>
        <Toggle label="Count my birth day as Day 1" hint="Inclusive counting adds one to every day number." on={profile.inclusiveCount} onClick={() => onSave({ ...profile, inclusiveCount: !profile.inclusiveCount })} />
        <Toggle label="Show unlived days" hint="Turn off to see only the days you've lived, plus your next milestone." on={profile.showFuture} onClick={() => onSave({ ...profile, showFuture: !profile.showFuture })} />
        <Toggle label="Tilt parallax (Helix mode)" hint="Uses your phone's gyroscope for subtle depth." on={profile.gyroParallax} onClick={toggleGyro} />
        <div className="rounded-2xl bg-white/[0.03] p-4 text-sm text-slate-400">
          Scripture quotations are from the King James Version (public domain). Your data never leaves this device.
        </div>
        {confirmReset ? (
          <div className="flex gap-2">
            <button onClick={() => setConfirmReset(false)} className="btn-ghost flex-1">Keep</button>
            <button onClick={onReset} className="flex-1 rounded-full bg-red-500/20 px-5 py-3 text-sm font-medium text-red-200">Erase everything</button>
          </div>
        ) : (
          <button onClick={() => setConfirmReset(true)} className="btn-ghost w-full text-slate-400">Start over</button>
        )}
      </div>
    </Panel>
  );
}

function Toggle({ label, hint, on, onClick }: { label: string; hint: string; on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} role="switch" aria-checked={on} className="flex w-full items-center justify-between gap-4 text-left">
      <span>
        <span className="block text-slate-100">{label}</span>
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-gold/80" : "bg-white/10"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-star transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}
