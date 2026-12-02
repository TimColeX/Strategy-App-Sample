/**
 * Soft fireworks for the New Year moment, made on the phone (no audio files):
 * a muffled burst for each month of last year as its stars light up, with a
 * glittering crackle after it, and a fine sparkle of tiny pops in between,
 * one for each star lighting. Quiet by design; it sits under the sky, not over it.
 */
let noise: AudioBuffer | null = null;

function noiseBuffer(ac: AudioContext) {
  if (noise && noise.sampleRate === ac.sampleRate) return noise;
  const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (noise = b);
}

/** One tiny pop of light: a few milliseconds of bright, filtered noise. */
function grain(ac: AudioContext, out: AudioNode, at: number, level: number, freq: number, pan: number) {
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = 1.4;
  const g = ac.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(level, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.03 + Math.random() * 0.03);
  const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (p) p.pan.value = pan;
  src.connect(bp).connect(g);
  (p ? g.connect(p) : g).connect(out);
  src.start(at, Math.random() * 0.9, 0.08);
}

/** A distant burst: a soft low thump with a rush of air, then a crackling tail. */
function burst(ac: AudioContext, out: AudioNode, at: number, pan: number) {
  // Thump
  const o = ac.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(110, at);
  o.frequency.exponentialRampToValueAtTime(42, at + 0.35);
  const og = ac.createGain();
  og.gain.setValueAtTime(0, at);
  og.gain.linearRampToValueAtTime(0.5, at + 0.01);
  og.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
  o.connect(og).connect(out);
  o.start(at); o.stop(at + 0.55);
  // Rush of air
  const n = ac.createBufferSource();
  n.buffer = noiseBuffer(ac);
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.setValueAtTime(2400, at); lp.frequency.exponentialRampToValueAtTime(300, at + 0.6);
  const ng = ac.createGain();
  ng.gain.setValueAtTime(0, at);
  ng.gain.linearRampToValueAtTime(0.28, at + 0.015);
  ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
  n.connect(lp).connect(ng).connect(out);
  n.start(at, Math.random() * 0.2, 0.75);
  // Crackle
  const count = 18 + Math.floor(Math.random() * 14);
  for (let i = 0; i < count; i++) {
    const t = at + 0.25 + Math.pow(Math.random(), 1.6) * 1.1;
    grain(ac, out, t, 0.18 * (1 - (t - at) / 1.6), 3000 + Math.random() * 4000, pan + (Math.random() - 0.5) * 0.6);
  }
}

/**
 * Play over `ms`: 12 bursts (one per month) and a sparkle for the stars between them.
 * Returns a stop function that fades everything out.
 */
export function playFireworks(ac: AudioContext, ms: number, volume = 0.55): () => void {
  const out = ac.createGain();
  out.gain.value = volume;
  out.connect(ac.destination);
  const start = ac.currentTime + 0.05, dur = ms / 1000;
  for (let m = 0; m < 12; m++) burst(ac, out, start + (m + 0.3) * (dur / 12), (Math.random() - 0.5) * 1.2);
  // About 40 tiny pops a second as the wave lights the stars.
  for (let t = 0; t < dur; t += 0.012 + Math.random() * 0.04) {
    grain(ac, out, start + t, 0.05 + Math.random() * 0.05, 5000 + Math.random() * 4000, (Math.random() - 0.5) * 1.6);
  }
  return () => {
    try {
      out.gain.setTargetAtTime(0, ac.currentTime, 0.15);
      setTimeout(() => out.disconnect(), 800);
    } catch { /* ignore */ }
  };
}
