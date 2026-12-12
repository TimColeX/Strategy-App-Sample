import { describe, expect, it } from "vitest";
import { postState } from "./church";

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
