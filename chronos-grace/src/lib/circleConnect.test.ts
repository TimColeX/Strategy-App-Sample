import { describe, expect, it } from "vitest";
import { confirmedBirthDate } from "./circleInvites";

describe("connecting someone you added yourself", () => {
  it("keeps your year, with their day and month, when your year was right", () => {
    expect(confirmedBirthDate("1978-06-05", { birth_month: 6, birth_day: 7, year_ok: true })).toBe("1978-06-07");
  });
  it("drops your year when it was wrong, so no wrong day count shows", () => {
    expect(confirmedBirthDate("1978-06-05", { birth_month: 6, birth_day: 5, year_ok: false })).toBeUndefined();
  });
  it("leaves ordinary invites alone", () => {
    expect(confirmedBirthDate("1978-06-05", { birth_month: 1, birth_day: 1, year_ok: null })).toBe("1978-06-05");
    expect(confirmedBirthDate(undefined, { birth_month: 1, birth_day: 1, year_ok: true })).toBeUndefined();
  });
});
