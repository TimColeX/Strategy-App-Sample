import { ensureSession, supabase } from "./supabase";

export interface Mosaic {
  id: string;
  honoree_name: string;
  /** Null for a birthday capsule. */
  day_number: number | null;
  milestone_title: string;
  unlock_at: string;
  organizer_name?: string | null;
  member_key?: string | null;
  gift_token?: string | null;
}

export interface MosaicInvite {
  honoree_name: string;
  day_number: number | null;
  milestone_title: string;
  unlock_at: string;
  is_open: boolean;
  /** Set when someone is gathering blessings for a friend in their Circle. */
  organizer_name: string | null;
}

export interface MosaicEntry {
  id: string;
  author_name: string;
  message: string | null;
  verse_ref: string | null;
  verse_text: string | null;
  audio_path: string | null;
  audioUrl?: string;
}

const need = () => {
  if (!supabase) throw new Error("Cloud features are not configured.");
  return supabase;
};

export function inviteLink(id: string) {
  const base = `${location.origin}${location.pathname}`;
  return `${base}#/bless/${id}`;
}

/** The capsule opens at 6:00 am local time on the milestone date. */
export function unlockMoment(date: { y: number; m: number; d: number }) {
  return new Date(date.y, date.m - 1, date.d, 6, 0, 0);
}

export async function findMosaic(dayNumber: number): Promise<Mosaic | null> {
  const sb = need();
  await ensureSession();
  const { data, error } = await sb.from("mosaics").select("*").eq("day_number", dayNumber).is("member_key", null).order("created_at").limit(1);
  if (error) throw error;
  return (data?.[0] as Mosaic) ?? null;
}

export async function createMosaic(input: { honoreeName: string; dayNumber: number; title: string; unlockAt: Date }): Promise<Mosaic> {
  const sb = need();
  await ensureSession();
  const { data, error } = await sb
    .from("mosaics")
    .insert({ honoree_name: input.honoreeName || "Friend", day_number: input.dayNumber, milestone_title: input.title, unlock_at: input.unlockAt.toISOString() })
    .select()
    .single();
  if (error) throw error;
  return data as Mosaic;
}

// --- Group blessing for someone in your Circle ---------------------------------

/** The private link the person being celebrated opens on the day. */
export function giftLink(token: string) {
  return `${location.origin}${location.pathname}#/gift/${token}`;
}

/** The most recent group blessing for a Circle member that hasn't opened yet (or opened in the last week). */
export async function findMemberMosaic(memberKey: string): Promise<Mosaic | null> {
  const sb = need();
  await ensureSession();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data, error } = await sb.from("mosaics").select("*").eq("member_key", memberKey).gte("unlock_at", since).order("unlock_at").limit(1);
  if (error) throw error;
  return (data?.[0] as Mosaic) ?? null;
}

export async function createMemberMosaic(input: { memberKey: string; honoreeName: string; organizerName: string; dayNumber: number | null; title: string; unlockAt: Date }): Promise<Mosaic> {
  const sb = need();
  await ensureSession();
  const { data, error } = await sb
    .from("mosaics")
    .insert({
      honoree_name: input.honoreeName, organizer_name: input.organizerName || "A friend", member_key: input.memberKey,
      day_number: input.dayNumber, milestone_title: input.title, unlock_at: input.unlockAt.toISOString(), gift_token: crypto.randomUUID(),
    })
    .select()
    .single();
  if (error) throw error;
  return data as Mosaic;
}

export interface Gift { mosaic: Mosaic; open: boolean; entries?: MosaicEntry[] }

/** What the gift page shows: when it opens, then the blessings. No sign-in. */
export async function getGift(token: string): Promise<Gift | null> {
  const { data, error } = await need().functions.invoke("mosaic-gift", { body: { token } });
  if (error) return null;
  return data as Gift;
}

export async function entryCount(id: string): Promise<number> {
  const sb = need();
  const { data, error } = await sb.rpc("mosaic_entry_count", { p_id: id });
  if (error) throw error;
  return data as number;
}

/** Owner only, after unlock (enforced by the database). */
export async function unlockedEntries(id: string): Promise<MosaicEntry[]> {
  const sb = need();
  const { data, error } = await sb.from("mosaic_entries").select("*").eq("mosaic_id", id).order("created_at");
  if (error) throw error;
  const entries = (data ?? []) as MosaicEntry[];
  await Promise.all(
    entries.map(async (e) => {
      if (!e.audio_path) return;
      const { data: signed } = await sb.storage.from("mosaic-audio").createSignedUrl(e.audio_path, 3600);
      e.audioUrl = signed?.signedUrl;
    }),
  );
  return entries;
}

// --- Guest side (no sign-in) ----------------------------------------------

export async function getInvite(id: string): Promise<MosaicInvite | null> {
  const sb = need();
  const { data, error } = await sb.rpc("mosaic_invite", { p_id: id });
  if (error) throw error;
  return ((data as MosaicInvite[]) ?? [])[0] ?? null;
}

export async function submitEntry(
  mosaicId: string,
  entry: { authorName: string; message?: string; verseRef?: string; verseText?: string; audio?: Blob },
) {
  const sb = need();
  let audioPath: string | null = null;
  if (entry.audio) {
    const type = entry.audio.type.split(";")[0] || "audio/webm";
    const ext = type.includes("mp4") || type.includes("m4a") || type.includes("aac") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("mpeg") ? "mp3" : "webm";
    audioPath = `${mosaicId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage.from("mosaic-audio").upload(audioPath, entry.audio, { contentType: type, upsert: false });
    if (error) throw error;
  }
  const { error } = await sb.from("mosaic_entries").insert({
    mosaic_id: mosaicId,
    author_name: entry.authorName,
    message: entry.message || null,
    verse_ref: entry.verseRef || null,
    verse_text: entry.verseText || null,
    audio_path: audioPath,
  });
  if (error) throw error;
}
