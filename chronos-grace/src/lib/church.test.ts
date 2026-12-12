import { describe, expect, it } from "vitest";
import { postRefs, postState, siteUrl, splitRefs } from "./church";

describe("church post state", () => {
  const p = (starts_on: string, ends_on: string, status: "live" | "ended" | "taken_down" = "live") => ({ starts_on, ends_on, status });
  it("shows between its first and last day", () => {
    expect(postState(p("2026-12-10", "2026-12-15"), "2026-12-12")).toBe("showing");
    expect(postState(p("2026-12-12", "2026-12-12"), "2026-12-12")).toBe("showing");
  });
  it("is scheduled before, ended after", () => {
    expect(postState(p("2026-12-13", "2026-12-15"), "2026-12-12")).toBe("scheduled");
    expect(postState(p("2026-12-01", "2026-12-11"), "2026-12-12")).toBe("ended");
  });
  it("ending early and taking down win over the dates", () => {
    expect(postState(p("2026-12-10", "2026-12-15", "ended"), "2026-12-12")).toBe("ended");
    expect(postState(p("2026-12-10", "2026-12-15", "taken_down"), "2026-12-12")).toBe("taken_down");
  });
});

describe("passages", () => {
  it("splits pasted references", () => {
    expect(splitRefs("John 1:1, James 5:1-2; Ps 23\nGen 1")).toEqual(["John 1:1", "James 5:1-2", "Ps 23", "Gen 1"]);
  });
  it("falls back to the old single passage", () => {
    expect(postRefs({ ref: "James 5", refs: [] })).toEqual(["James 5"]);
    expect(postRefs({ ref: null, refs: ["John 1:1"] })).toEqual(["John 1:1"]);
  });
  it("makes a website a link", () => {
    expect(siteUrl("grace.org")).toBe("https://grace.org");
    expect(siteUrl("http://x.org")).toBe("http://x.org");
  });
});
