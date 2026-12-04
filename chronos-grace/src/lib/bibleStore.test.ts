import { afterEach, describe, expect, it, vi } from "vitest";

async function settingsWith(stored: unknown) {
  vi.resetModules();
  const store = new Map<string, string>();
  if (stored !== undefined) store.set("chronos-grace:bible-settings", JSON.stringify(stored));
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  return (await import("./bibleStore")).getSettings();
}
afterEach(() => vi.unstubAllGlobals());

describe("listening speed", () => {
  it("is Natural the first time the app opens", async () => {
    expect((await settingsWith(undefined)).rate).toBe(1);
  });
  it("resets speeds from the old scale to Natural", async () => {
    for (const r of [0.8, 0.95, 1.05, 1.2]) expect((await settingsWith({ rate: r })).rate).toBe(1);
  });
  it("keeps a speed chosen on the new scale", async () => {
    expect((await settingsWith({ rate: 1.15 })).rate).toBe(1.15);
  });
});
