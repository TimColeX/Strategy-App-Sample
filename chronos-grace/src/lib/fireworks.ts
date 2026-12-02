/**
 * Soft fireworks for the New Year moment, made on the phone (no audio files):
 * a gentle bell-like "ting" for each month of last year as its stars light up,
 * and a fine sparkle of tiny pops in between, one for each star lighting. Quiet by design; it sits under the sky, not over it.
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

/** A gentle "ting": a soft bell tone with a faint shimmer above it, fading slowly. */
function ting(ac: AudioContext, out: AudioNode, at: number, freq: number, pan: number) {
  const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (p) { p.pan.value = pan; p.connect(out); }
  const dest = p ?? out;
  // Fundamental, a bell-like partial (2.76×) and a quiet octave, each fading at its own pace.
  for (const [mult, level, decay] of [[1, 0.22, 1.8], [2.76, 0.05, 0.7], [2, 0.06, 1.1]] as const) {
    const o = ac.createOscillator();
    o.type = "sine";
    o.frequency.value = freq * mult;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    o.connect(g).connect(dest);
    o.start(at); o.stop(at + decay + 0.05);
  }
}

/** Twelve tings climbing gently through a major pentatonic scale, one for each month. */
const NOTES = [392.0, 440.0, 523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1174.7, 1318.5, 1568.0, 1760.0]; // G4 to A6

/**
 * Play over `ms`: 12 tings (one per month) and a sparkle for the stars between them.
 * Returns a stop function that fades everything out.
 */
export function playFireworks(ac: AudioContext, ms: number, volume = 0.55): () => void {
  const out = ac.createGain();
  out.gain.value = volume;
  out.connect(ac.destination);
  const start = ac.currentTime + 0.05, dur = ms / 1000;
  for (let m = 0; m < 12; m++) ting(ac, out, start + (m + 0.3) * (dur / 12), NOTES[m], (m % 2 ? 0.35 : -0.35));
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
