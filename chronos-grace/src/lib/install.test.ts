import { beforeEach, describe, expect, it, vi } from "vitest";

function setup(ua: string, standalone = false) {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal("navigator", { userAgent: ua, platform: "", maxTouchPoints: 0 });
  vi.stubGlobal("matchMedia", () => ({ matches: standalone }));
  vi.stubGlobal("window", { addEventListener: () => {} });
  return store;
}
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
const IN_APP = IPHONE + " Instagram 300.0";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

async function load() { vi.resetModules(); return import("./install"); }

describe("install", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("picks the route for each kind of phone and browser", async () => {
    setup(IPHONE); let m = await load(); m.initInstall({ storagePrefix: "t" }); expect(m.installRoute()).toBe("ios");
    setup(ANDROID); m = await load(); m.initInstall({ storagePrefix: "t" }); expect(m.installRoute()).toBe("manual");
    setup(IN_APP); m = await load(); m.initInstall({ storagePrefix: "t" }); expect(m.installRoute()).toBe("inapp");
    setup(IPHONE, true); m = await load(); m.initInstall({ storagePrefix: "t" }); expect(m.installRoute()).toBe("installed");
  });

  it("invites on the third day, or after a good moment; never on desktop", async () => {
    const store = setup(ANDROID); const m = await load(); m.initInstall({ storagePrefix: "t" });
    expect(m.inviteDue()).toBe(false);
    m.noteInstallMoment(); expect(m.inviteDue()).toBe(true);
    store.set("t:moment", "0");
    store.set("t:visits", JSON.stringify(["a", "b", "c"])); expect(m.inviteDue()).toBe(true);
    setup(DESKTOP); const d = await load(); d.initInstall({ storagePrefix: "t" }); d.noteInstallMoment(); expect(d.inviteDue()).toBe(false);
  });

  it("waits two weeks after Not now, and stops after the second", async () => {
    const store = setup(IPHONE); const m = await load(); m.initInstall({ storagePrefix: "t" });
    store.set("t:visits", JSON.stringify(["a", "b", "c"])); // third visit: due whenever not snoozed
    const now = Date.now();
    expect(m.inviteDue(now)).toBe(true);
    m.inviteNotNow(now);
    expect(m.inviteDue(now + 86_400_000)).toBe(false);
    expect(m.inviteDue(now + 15 * 86_400_000)).toBe(true);
    m.inviteNotNow(now + 15 * 86_400_000);
    expect(m.inviteDue(now + 60 * 86_400_000)).toBe(false);
  });

  it("thanks once on the first open from the Home Screen", async () => {
    setup(IPHONE, true); const m = await load(); m.initInstall({ storagePrefix: "t" });
    expect(m.firstStandaloneOpen()).toBe(true);
    expect(m.firstStandaloneOpen()).toBe(false);
  });
});
