import { ensureSession, supabase } from "./supabase";

/**
 * Following a church from the app. Step 1: built, but switched on only on phones that
 * opened astarinus.com/?churches=on (and off again with ?churches=off). Step 2 sets
 * FOLLOWING_FOR_EVERYONE to true.
 */
export const FOLLOWING_FOR_EVERYONE = false;
export const MAX_FOLLOWS = 3;
const FLAG = "astarinus:churches";
const PENDING = "astarinus:church-pending";
const SEEN = "astarinus:church-seen";
const HIDDEN = "astarinus:church-hidden";
const CACHE = "astarinus:church-feed";

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* ignore */ } };
const list = (k: string): string[] => { try { const v = JSON.parse(get(k) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

export const followingOn = () => FOLLOWING_FOR_EVERYONE || get(FLAG) === "on";

/** ?churches=on / ?churches=off: switch following on or off for this phone only (for testing). */
export function readFollowingSwitch() {
  const params = new URLSearchParams(location.search);
  const v = params.get("churches");
  if (v !== "on" && v !== "off") return;
  set(FLAG, v === "on" ? "on" : null);
  params.delete("churches");
  const q = params.toString();
  history.replaceState(null, "", location.pathname + (q ? `?${q}` : "") + location.hash);
}

export interface ChurchInfo {
  id: string; slug: string; name: string; city: string; sign_as: string; word: string; word_updated_at: string | null;
  address: string; website: string; service_times: string;
}
export interface FeedPost { id: string; title: string; body: string; refs: string[]; starts_on: string; ends_on: string; ended: boolean; created_at: string }
export interface FollowedChurch extends ChurchInfo { muted: boolean; followed_at: string; active: boolean; posts: FeedPost[] }
export interface FoundChurch extends ChurchInfo { following: boolean }
export interface HomePost { church: FollowedChurch; post: FeedPost }

const db = () => {
  if (!supabase) throw new Error("offline");
  return supabase;
};

/** The church behind a follow link (works before any sign-in). */
export async function churchBySlug(slug: string): Promise<ChurchInfo | null> {
  const { data, error } = await db().rpc("church_public", { p_slug: slug });
  if (error) throw error;
  return (data as ChurchInfo | null) ?? null;
}

export async function searchChurches(q: string): Promise<FoundChurch[]> {
  await ensureSession();
  const { data, error } = await db().rpc("church_search", { p_q: q });
  if (error) throw error;
  return (data ?? []) as FoundChurch[];
}

export function cachedFeed(): FollowedChurch[] {
  try { const v = JSON.parse(get(CACHE) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
export async function loadFeed(): Promise<FollowedChurch[]> {
  await ensureSession();
  const { data, error } = await db().rpc("my_church_feed");
  if (error) throw error;
  const feed = (data ?? []) as FollowedChurch[];
  set(CACHE, JSON.stringify(feed));
  return feed;
}

/** Follow a church. Throws "follow_limit" when already following three. */
export async function followChurch(id: string) {
  await ensureSession();
  const { error } = await db().from("church_follows").insert({ church_id: id });
  if (error && error.code !== "23505") throw new Error(error.message.includes("follow_limit") ? "follow_limit" : error.message.includes("church_unavailable") ? "church_unavailable" : error.message);
}
export async function unfollowChurch(id: string) {
  await ensureSession();
  const { error } = await db().from("church_follows").delete().eq("church_id", id);
  if (error) throw error;
}
export async function setChurchMuted(id: string, muted: boolean) {
  await ensureSession();
  const { error } = await db().from("church_follows").update({ muted }).eq("church_id", id);
  if (error) throw error;
}

// --- The follow link (astarinus.com/c/<slug>) waiting for the app to open ----------------
export const pendingFollow = () => get(PENDING);
export const setPendingFollow = (slug: string | null) => set(PENDING, slug);

// --- What shows on Home ----------------------------------------------------------------
/** Posts showing today from churches whose posts are on Home, newest first, minus the ones hidden with ×. */
export function homePosts(feed: FollowedChurch[], today: string, hidden: string[] = list(HIDDEN)): HomePost[] {
  return feed
    .filter((c) => !c.muted && c.active)
    .flatMap((church) => church.posts.filter((p) => !p.ended && p.starts_on <= today && p.ends_on >= today && !hidden.includes(p.id)).map((post) => ({ church, post })))
    .sort((a, b) => b.post.starts_on.localeCompare(a.post.starts_on) || b.post.created_at.localeCompare(a.post.created_at));
}
export function hidePost(id: string) { set(HIDDEN, JSON.stringify([...list(HIDDEN).filter((x) => x !== id), id].slice(-100))); }

/** "1 new": posts showing today that haven't been opened or hidden on this phone. */
export function unseenCount(church: FollowedChurch, today: string) {
  const seen = list(SEEN), hidden = list(HIDDEN);
  return church.posts.filter((p) => !p.ended && p.starts_on <= today && p.ends_on >= today && !seen.includes(p.id) && !hidden.includes(p.id)).length;
}
export function markSeen(id: string) { const s = list(SEEN); if (!s.includes(id)) set(SEEN, JSON.stringify([...s, id].slice(-200))); }

/** The pastor's word under the daily blessing: the most recently updated, from churches on Home. */
export function pastorWord(feed: FollowedChurch[]): FollowedChurch | null {
  return feed.filter((c) => !c.muted && c.active && c.word.trim())
    .sort((a, b) => (b.word_updated_at ?? "").localeCompare(a.word_updated_at ?? ""))[0] ?? null;
}

/** Recent posts for a church's page: started already, newest first. */
export const recentPosts = (c: FollowedChurch, today: string) => c.posts.filter((p) => p.starts_on <= today);

export const signedBy = (c: ChurchInfo) => c.sign_as.trim() || c.name;
/** "Pastor Tim" from "Pastor Tim · Test Church" (the first part of the signature, if it isn't just the church). */
export const pastorName = (c: ChurchInfo) => { const s = c.sign_as.split("·")[0].trim(); return s && s !== c.name ? s : ""; };
export const siteHref = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);
export const mapsHref = (address: string, city: string) => `https://maps.apple.com/?q=${encodeURIComponent([address, city].filter(Boolean).join(", "))}`;
