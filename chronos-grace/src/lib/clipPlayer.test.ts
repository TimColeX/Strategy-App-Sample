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
});
