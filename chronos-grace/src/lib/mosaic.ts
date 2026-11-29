import { ensureSession, supabase } from "./supabase";

export interface Mosaic {
  id: string;
  honoree_name: string;
  day_number: number;
  milestone_title: string;
  unlock_at: string;
}

export interface MosaicInvite {
  honoree_name: string;
  day_number: number;
  milestone_title: string;
  unlock_at: string;
  is_open: boolean;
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
  const { data, error } = await sb.from("mosaics").select("*").eq("day_number", dayNumber).order("created_at").limit(1);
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
