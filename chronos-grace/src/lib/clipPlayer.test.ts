import { describe, expect, it } from "vitest";
import { joinClips } from "./clipPlayer";

const fake = (seconds: number, level: number, sr = 1000) => {
  const data = new Float32Array(Math.round(seconds * sr)).fill(level);
  return { sampleRate: sr, length: data.length, numberOfChannels: 1, getChannelData: () => data } as unknown as AudioBuffer;
};

describe("joining a blessing for iPhone", () => {
  it("makes one WAV with the gaps, and a loudness track for the stars", () => {
    const { wav, env, hop, sr } = joinClips([fake(1, 0.5), fake(0.5, 0.25)], 0.45, 0.1);
    const samples = 100 + 1000 + 450 + 500;
    expect(wav.size).toBe(44 + samples * 2);
    expect(sr).toBe(1000);
    expect(env.length).toBe(Math.ceil(samples / hop));
    expect(env[0]).toBe(0); // the lead-in is quiet
    expect(env[Math.floor(500 / hop)]).toBeCloseTo(1, 5); // 0.5 × 4, capped at 1
    expect(env[Math.floor(1300 / hop)]).toBe(0); // the gap between pieces
    expect(env[Math.floor(1800 / hop)]).toBeCloseTo(1, 5);
  });

  it("can mix the soundtrack underneath, softly, without moving the stars", () => {
    const voice = [fake(1, 0.5), fake(0.5, 0.25)];
    const plain = joinClips(voice, 0.45, 0.1);
    const mixed = joinClips(voice, 0.45, 0.1, { buf: fake(3, 0.8), level: 0.021 });
    expect(mixed.wav.size).toBe(plain.wav.size); // same length: the blessing ends when the voice does
    expect(Array.from(mixed.env)).toEqual(Array.from(plain.env)); // the stars follow the voice only
    const sample = async (w: Blob, i: number) => new DataView(await w.arrayBuffer()).getInt16(44 + i * 2, true);
    return Promise.all([sample(plain.wav, 1300), sample(mixed.wav, 1300), sample(mixed.wav, 0)]).then(([a, b, first]) => {
      expect(a).toBe(0); // the gap is silent without music
      expect(b).toBe(Math.trunc(0.8 * 0.021 * (750 / 1500) * 0x7fff)); // and softly musical with it (here halfway through the fade-out)
      expect(first).toBe(0); // the music fades in from nothing
    });
  });
});
