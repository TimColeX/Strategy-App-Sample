import { test, expect } from "vitest";
import { parseRef } from "./bible";
import data from "../../public/songs/songs.json";
test("every song verse opens in the Bible", () => {
  for (const s of data.songs) for (const v of s.verses) expect(parseRef(v), v).not.toBeNull();
});
