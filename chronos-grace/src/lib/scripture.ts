import { SCRIPTURES, Scripture, Tag } from "../data/scriptures";
import type { Milestone } from "./milestones";

function hash(n: number): number {
  // Small integer hash so consecutive days don't map to consecutive verses.
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

const byTags = (tags: Tag[]) => SCRIPTURES.filter((s) => s.tags.some((t) => tags.includes(t)));

export function lifeStage(years: number): Tag {
  return years < 25 ? "youth" : years < 60 ? "midlife" : "elder";
}

export function scriptureForMilestone(m: Milestone): Scripture {
  const pool = m.kind === "major" || m.kind === "round" ? byTags(["thousand", "milestone"]) : byTags(["milestone", "light"]);
  return pool[hash(m.dayNumber) % pool.length];
}

/** The verse for a given day: milestone verses on milestone days, otherwise life-stage matched. */
export function scriptureForDay(dayNumber: number, ageYears: number, milestone?: Milestone): Scripture {
  if (milestone) return scriptureForMilestone(milestone);
  const pool = byTags([lifeStage(ageYears), "general", "gratitude", "light"]);
  return pool[hash(dayNumber) % pool.length];
}
