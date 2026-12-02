import { describe, expect, it } from "vitest";
import { groupOf, guessGroup } from "./circleGroups";

describe("guessGroup", () => {
  it("reads informal family words", () => {
    for (const w of ["cuz", "Cousin", "big sis", "Bro", "my mum", "Aunty", "Nan", "brother-in-law", "Grandma", "wifey"]) expect(guessGroup(w), w).toBe("family");
  });
  it("church, work and friends", () => {
    expect(guessGroup("Pastor")).toBe("church");
    expect(guessGroup("from choir")).toBe("church");
    expect(guessGroup("Colleague")).toBe("work");
    expect(guessGroup("bestie")).toBe("friends");
    expect(guessGroup("My guy from uni")).toBe("friends");
  });
  it("family wins when both appear", () => expect(guessGroup("sis and best friend")).toBe("family"));
  it("unknown words and empty say nothing", () => {
    expect(guessGroup("")).toBeNull();
    expect(guessGroup("Ade")).toBeNull();
  });
  it("a chosen group beats the guess; nothing goes to Other", () => {
    expect(groupOf({ relation: "cuz", group: "friends" })).toBe("friends");
    expect(groupOf({ relation: "" })).toBe("other");
  });
});
