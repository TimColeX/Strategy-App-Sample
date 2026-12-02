import type { CircleMember } from "./storage";

/** The groups a Circle can be filtered by. The typed relationship ("cuz") stays as the person's own label. */
export type CircleGroup = "family" | "friends" | "church" | "work" | "other";
export const GROUPS: { key: CircleGroup; label: string }[] = [
  { key: "family", label: "Family" },
  { key: "friends", label: "Friends" },
  { key: "church", label: "Church" },
  { key: "work", label: "Work" },
  { key: "other", label: "Other" },
];

// Words people type, by group (whole words; short and informal forms included).
const WORDS: Record<Exclude<CircleGroup, "other">, string[]> = {
  family: [
    "family", "fam", "cousin", "cuz", "cuzzo", "coz", "sister", "sis", "sista", "brother", "bro", "bruv", "sibling", "twin",
    "mum", "mom", "mother", "mommy", "mummy", "mama", "ma", "dad", "daddy", "father", "papa", "pa", "parent",
    "aunt", "aunty", "auntie", "uncle", "niece", "nephew", "nan", "nana", "nanna", "gran", "granny", "grandma", "grandmother",
    "grandpa", "grandad", "granddad", "grandfather", "grandson", "granddaughter", "grandchild", "grandkid",
    "son", "daughter", "child", "kid", "baby", "wife", "husband", "hubby", "wifey", "spouse", "partner",
    "in-law", "inlaw", "law", "stepmum", "stepmom", "stepdad", "stepson", "stepdaughter", "stepsister", "stepbrother", "godmother", "godfather", "godson", "goddaughter",
  ],
  friends: ["friend", "friends", "bestie", "bff", "bestfriend", "best", "mate", "pal", "buddy", "homie", "guy", "girl", "neighbour", "neighbor", "classmate", "schoolmate", "roommate", "flatmate"],
  church: ["church", "pastor", "pst", "rev", "reverend", "deacon", "deaconess", "elder", "minister", "choir", "usher", "brethren", "cell", "fellowship", "bishop", "evangelist", "prophet", "mentor", "small-group", "member"],
  work: ["work", "colleague", "coworker", "co-worker", "boss", "manager", "office", "team", "client", "staff", "employer", "employee", "supervisor", "business"],
};

/** The group the typed words suggest, or null when they don't say. Family wins over friends ("my sis and best friend"). */
export function guessGroup(relation: string): CircleGroup | null {
  // Whole words, and the parts of hyphenated ones ("brother-in-law" → brother, in, law).
  const words = relation.toLowerCase().replace(/[^a-z\s-]/g, " ").split(/\s+/).filter(Boolean).flatMap((w) => (w.includes("-") ? [w, ...w.split("-").filter(Boolean)] : [w]));
  if (!words.length) return null;
  for (const g of ["family", "church", "work", "friends"] as const) {
    if (words.some((w) => WORDS[g].includes(w) || WORDS[g].includes(w.replace(/s$/, "")))) return g;
  }
  return null;
}

/** The person's group: the one chosen, else guessed from their relationship, else Other. */
export const groupOf = (m: Pick<CircleMember, "group" | "relation">): CircleGroup => m.group ?? guessGroup(m.relation) ?? "other";
