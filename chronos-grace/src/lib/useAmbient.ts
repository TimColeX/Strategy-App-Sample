import { useEffect, useSyncExternalStore } from "react";
import { ambient } from "./ambient";

/** Ambient sound state for React; also wires the first-tap unlock once. */
export function useAmbient() {
  useEffect(() => {
    void ambient.probe();
    const unlock = () => ambient.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  }, []);
  const snap = useSyncExternalStore(
    (fn) => ambient.subscribe(fn),
    () => `${ambient.available}|${ambient.enabled}`,
  );
  const [available, enabled] = snap.split("|").map((v) => v === "true");
  return { available, enabled, setEnabled: (on: boolean) => ambient.setEnabled(on) };
}
