import { beforeEach, describe, expect, it } from "vitest";
import { homePosts, pastorName, pastorWord, unseenCount, type FollowedChurch } from "./churchFollow";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
});
const church = (id: string, extra: Partial<FollowedChurch> = {}): FollowedChurch => ({
  id, slug: id, name: id, city: "", sign_as: "", word: "", word_updated_at: null, address: "", website: "", service_times: "",
  muted: false, followed_at: "", active: true, posts: [], ...extra,
});
const post = (id: string, starts_on: string, ends_on: string, extra = {}) => ({ id, title: id, body: "", refs: [], starts_on, ends_on, ended: false, created_at: `${starts_on}T10:00:00Z`, ...extra });

describe("church posts on Home", () => {
  const feed = [
    church("a", { posts: [post("a1", "2026-12-10", "2026-12-14"), post("a-old", "2026-11-01", "2026-11-05"), post("a-later", "2026-12-20", "2026-12-22")] }),
    church("b", { posts: [post("b1", "2026-12-12", "2026-12-12"), post("b-ended", "2026-12-11", "2026-12-15", { ended: true })] }),
    church("m", { muted: true, posts: [post("m1", "2026-12-12", "2026-12-13")] }),
  ];
  it("shows today's posts, newest first, without muted churches, ended or future posts", () => {
    expect(homePosts(feed, "2026-12-12").map((x) => x.post.id)).toEqual(["b1", "a1"]);
  });
  it("leaves out posts hidden with ×", () => {
    expect(homePosts(feed, "2026-12-12", ["b1"]).map((x) => x.post.id)).toEqual(["a1"]);
  });
  it("counts new posts", () => {
    expect(unseenCount(feed[0], "2026-12-12")).toBe(1);
  });
});

describe("pastor's word", () => {
  it("uses the most recently updated word, skipping muted churches", () => {
    const feed = [
      church("a", { word: "Old", word_updated_at: "2026-12-01T00:00:00Z" }),
      church("b", { word: "New", word_updated_at: "2026-12-10T00:00:00Z" }),
      church("m", { word: "Muted", word_updated_at: "2026-12-11T00:00:00Z", muted: true }),
    ];
    expect(pastorWord(feed)?.word).toBe("New");
    expect(pastorWord([church("x")])).toBeNull();
  });
  it("finds the pastor's name in the signature", () => {
    expect(pastorName(church("Test Church", { name: "Test Church", sign_as: "Pastor Tim · Test Church" }))).toBe("Pastor Tim");
    expect(pastorName(church("Test Church", { name: "Test Church", sign_as: "Test Church" }))).toBe("");
  });
});
