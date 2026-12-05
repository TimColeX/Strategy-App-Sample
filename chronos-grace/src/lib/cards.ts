import { ensureSession, supabase } from "./supabase";
import { SCRIPTURES } from "../data/scriptures";

/**
 * Signed cards: an organiser starts a card for someone's birthday or milestone
 * (someone in their Circle, or themselves), family and friends sign their
 * names, and the person receives a private link to their card. Only names are
 * stored; the card picture is drawn on the phone. Closes a week after the day.
 */
export interface Card {
  id: string; gift_token: string; member_key: string | null;
  honoree_name: string; organizer_name: string; occasion: "birthday" | "milestone";
  title: string; subtitle: string | null; occasion_date: string;
  verse_ref: string; verse_text: string; closes_at: string;
}
export interface Signature { id: string; name: string; created_at: string }

const need = () => {
  if (!supabase) throw new Error("Signed cards need the aSTARinUS cloud.");
  return supabase;
};
export const cardsAvailable = () => !!supabase;
const base = () => `${location.origin}${location.pathname}`;
export const signLink = (id: string) => `${base()}#/sign/${id}`;
export const cardLink = (token: string) => `${base()}#/card/${token}`;

/** Four verses to choose from (the first is pre-selected). */
export function verseChoices(occasion: "birthday" | "milestone") {
  const refs = occasion === "birthday"
    ? ["Numbers 6:24–26", "Psalm 118:24", "Jeremiah 29:11", "Psalm 90:12"]
    : ["Psalm 90:12", "1 Samuel 7:12", "Lamentations 3:22–23", "Psalm 16:11"];
  return refs.map((ref) => SCRIPTURES.find((s) => s.ref === ref)).filter((s): s is (typeof SCRIPTURES)[number] => !!s);
}

/** The newest card for a Circle member (or, with no key, for yourself on a given day) that hasn't closed. */
export async function findCard(opts: { memberKey?: string; date?: string }): Promise<Card | null> {
  const sb = need();
  await ensureSession();
  let q = sb.from("cards").select("*").gt("closes_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1);
  q = opts.memberKey ? q.eq("member_key", opts.memberKey) : q.is("member_key", null);
  if (opts.date) q = q.eq("occasion_date", opts.date);
  const { data, error } = await q;
  if (error) throw error;
  return (data?.[0] as Card) ?? null;
}

export async function createCard(c: Omit<Card, "id" | "gift_token" | "closes_at">): Promise<Card> {
  const sb = need();
  await ensureSession();
  const { data, error } = await sb.from("cards").insert(c).select().single();
  if (error) throw error;
  const card = data as Card;
  await sb.from("card_signatures").insert({ card_id: card.id, name: c.organizer_name }); // the organiser signs first
  return card;
}

export async function listSignatures(cardId: string): Promise<Signature[]> {
  const { data, error } = await need().from("card_signatures").select("id, name, created_at").eq("card_id", cardId).order("created_at");
  if (error) throw error;
  return data as Signature[];
}

export async function removeSignature(id: string) {
  const { error } = await need().from("card_signatures").delete().eq("id", id);
  if (error) throw error;
}

// --- Guests (no sign-in) ----------------------------------------------------------
export interface Invite { honoree_name: string; organizer_name: string; title: string; occasion: string; occasion_date: string; signed: number; is_open: boolean }
export async function getInvite(id: string): Promise<Invite | null> {
  const { data, error } = await need().rpc("card_invite", { p_id: id });
  if (error) throw error;
  return ((data ?? []) as Invite[])[0] ?? null;
}
export async function signCard(id: string, name: string): Promise<string[]> {
  const { data, error } = await need().rpc("card_sign", { p_id: id, p_name: name });
  if (error) throw error;
  return data as string[];
}
export interface Gift { honoree_name: string; organizer_name: string; title: string; subtitle: string | null; occasion: string; occasion_date: string; verse_ref: string; verse_text: string; names: string[]; closes_at: string; is_open: boolean }
export async function getGift(token: string): Promise<Gift | null> {
  const { data, error } = await need().rpc("card_gift", { p_token: token });
  if (error) throw error;
  return ((data ?? []) as Gift[])[0] ?? null;
}

/** "Monday 30 November" */
export const longDay = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
