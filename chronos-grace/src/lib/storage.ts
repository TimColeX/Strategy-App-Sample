export interface UserProfile {
  name: string;
  /** Confirmed email (with a 6-digit code). Required when the cloud is connected. */
  email?: string;
  birthDate: string; // YYYY-MM-DD
  /**
   * Count the birth day as Day 1. The setting is retired for now (everyone counts
   * the birth day as Day 0); kept in the type so it can come back if people ask.
   */
  inclusiveCount: boolean;
  /** Show the day number on shared cards and messages (off: no number, so nothing hints at age). */
  showDayCount?: boolean;
}

export interface CircleMember {
  id: string;
  name: string;
  relation: string;
  /** Family, friends, church, work or other (chosen when added; guessed from `relation` for older entries). */
  group?: "family" | "friends" | "church" | "work" | "other";
  /** Known full birth date (entered by you). Absent for friends who shared through an invite. */
  birthDate?: string;
  /** Connected both ways: the name they use for themselves that you chose not to use (the suggestion stays hidden until it changes). */
  nameKept?: string;
  /** A friend invited to add their own birthday. Only month and day ever reach this device. */
  invite?: {
    id: string;
    state: "pending" | "shared" | "expired";
    month?: number;
    day?: number;
    milestoneToday?: boolean;
    expiresAt?: string;
    /** They just added their birthday: show a "say thank you" notice until dismissed. */
    joinedNotice?: boolean;
    /** They have shared before: if sharing is turned off and on again, no second "joined" notice. */
    everShared?: boolean;
    /** A connect link for someone you added yourself (you keep your own entry; it gets confirmed). */
    connect?: boolean;
    /** Connect: you let them see your birthday too (month and day). */
    shareMine?: boolean;
  };
}

const PROFILE_KEY = "chronos-grace:profile";
const CIRCLE_KEY = "chronos-grace:circle";

function read<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable (private mode) — app still works for this session */
  }
}

export const loadProfile = () => {
  const p = read<UserProfile>(PROFILE_KEY);
  // Profiles saved by older versions may carry view settings that no longer exist; keep only what is used.
  return p ? { name: p.name ?? "", birthDate: p.birthDate, inclusiveCount: false, ...(p.showDayCount === false ? { showDayCount: false } : {}), ...(p.email ? { email: p.email } : {}) } : null;
};
export const saveProfile = (p: UserProfile) => write(PROFILE_KEY, p);
export const clearProfile = () => {
  try { localStorage.removeItem(PROFILE_KEY); } catch { /* ignore */ }
};
export const loadCircle = () => read<CircleMember[]>(CIRCLE_KEY) ?? [];
export const saveCircle = (c: CircleMember[]) => write(CIRCLE_KEY, c);
