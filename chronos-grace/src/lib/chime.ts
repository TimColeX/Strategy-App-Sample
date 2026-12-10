import { ambient } from "./ambient";
import { unlockAudio } from "./clipPlayer";

/**
 * A soft bell as a star lands: two quiet sine partials that ring out over
 * about a second and a half. Only while the soundtrack is on and playing,
 * so it follows the person's sound setting and the iPhone silent switch.
 */
export function playChime() {
  if (!ambient.playing) return;
  // iPhone plays the soundtrack without Web Audio, so the bell uses the blessing's context there.
  const own = ambient.context ?? unlockAudio(false);
  const ac = own && own.state === "running" ? own : null;
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const out = ac.createGain();
  out.gain.value = 0.0001;
  out.connect(ac.destination);
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
  out.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
  for (const [f, g] of [[1318.5, 1], [1975.5, 0.35], [2637, 0.15]] as const) {
    const o = ac.createOscillator(), v = ac.createGain();
    o.type = "sine"; o.frequency.value = f; v.gain.value = g;
    o.connect(v).connect(out);
    o.start(t); o.stop(t + 1.7);
  }
}
