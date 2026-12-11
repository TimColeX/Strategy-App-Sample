import { useEffect, useSyncExternalStore } from "react";
import { ambient } from "./ambient";
import { primeChime } from "./chime";
import { primeBibleMusic } from "./bibleMusic";

/** Ambient sound state for React; also wires the first-tap unlock once. */
export function useAmbient() {
  useEffect(() => {
    void ambient.probe();
    // iPhone grants sound on a touch's end (touchend/click), not its start. Keep
    // listening: iPhone can suspend web audio (a call, another app), and a tap wakes it.
    const events = ["touchend", "click", "keydown"] as const;
    const unlock = () => { if (!ambient.awake) ambient.unlock(); primeChime(); primeBibleMusic(); }; // iPhone only, once each
    events.forEach((e) => window.addEventListener(e, unlock, true));
    return () => events.forEach((e) => window.removeEventListener(e, unlock, true));
  }, []);
  const snap = useSyncExternalStore(
    (fn) => ambient.subscribe(fn),
    () => `${ambient.available}|${ambient.enabled}`,
  );
  const [available, enabled] = snap.split("|").map((v) => v === "true");
  return { available, enabled, setEnabled: (on: boolean) => ambient.setEnabled(on) };
}
