export type Geometry = "expanding_starfield" | "constellation_sphere" | "orbital_armillary" | "golden_helix";

export interface UserProfile {
  name: string;
  birthDate: string; // YYYY-MM-DD
  inclusiveCount: boolean;
  preferredGeometry: Geometry;
  gyroParallax: boolean;
  /** Show the translucent unlived (future) days. */
  showFuture: boolean;
}

export interface CircleMember {
  id: string;
  name: string;
  relation: string;
  birthDate: string;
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
  return p ? ({ ...p, gyroParallax: p.gyroParallax ?? false, showFuture: p.showFuture ?? true } as UserProfile) : null;
};
export const saveProfile = (p: UserProfile) => write(PROFILE_KEY, p);
export const clearProfile = () => {
  try { localStorage.removeItem(PROFILE_KEY); } catch { /* ignore */ }
};
export const loadCircle = () => read<CircleMember[]>(CIRCLE_KEY) ?? [];
export const saveCircle = (c: CircleMember[]) => write(CIRCLE_KEY, c);
