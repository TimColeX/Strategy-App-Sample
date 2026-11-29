import { describe, expect, it } from "vitest";
import { clipFingerprint, speechText } from "./clips";

describe("clip fingerprints", () => {
  it("is stable, and changes with the words, voice or model", async () => {
    const a = await clipFingerprint("Good morning, beloved.", "s2.1-pro-free", "voice-f");
    // Pinned: the server (supabase/functions/_shared/clips.ts) must produce the same value.
    expect(a).toBe(await clipFingerprint("Good  morning, beloved. ", "s2.1-pro-free", "voice-f"));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(await clipFingerprint("Good morning, beloved!", "s2.1-pro-free", "voice-f"));
    expect(a).not.toBe(await clipFingerprint("Good morning, beloved.", "s2.1-pro-free", "voice-m"));
    expect(a).not.toBe(await clipFingerprint("Good morning, beloved.", "s2.1-pro", "voice-f"));
  });
  it("speaks KJV text without the italic and red-letter marks", () => {
    expect(speechText("⸢Jesus⸣ said, ⸤Peace be⸥ unto you.")).toBe("Jesus said, Peace be unto you.");
  });
});
