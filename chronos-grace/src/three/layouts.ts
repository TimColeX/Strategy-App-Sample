import type { Geometry } from "../lib/storage";

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Fibonacci lattice: day 0 at the north pole, spiralling south. */
export function sphereLayout(n: number, radius = 1): Float32Array {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const t = i * GOLDEN_ANGLE;
    out[i * 3] = Math.cos(t) * r * radius;
    out[i * 3 + 1] = y * radius;
    out[i * 3 + 2] = Math.sin(t) * r * radius;
  }
  return out;
}

/**
 * Golden spiral helix: one revolution per year, rising from a dark plane.
 * The radius widens with a logarithmic curve, like a vortex opening upward.
 */
export function helixLayout(n: number): Float32Array {
  const out = new Float32Array(n * 3);
  const years = n / 365.25;
  for (let i = 0; i < n; i++) {
    const yearF = i / 365.25;
    const t = yearF / years; // 0..1 through the lifespan
    const theta = yearF * Math.PI * 2;
    const r = 0.18 + 0.95 * Math.log1p(t * 6) / Math.log1p(6);
    // A little per-day jitter in radius gives the strand some body.
    const j = ((i * 7919) % 97) / 97 - 0.5;
    out[i * 3] = Math.cos(theta) * (r + j * 0.035);
    out[i * 3 + 1] = -1.15 + t * 2.3;
    out[i * 3 + 2] = Math.sin(theta) * (r + j * 0.035);
  }
  return out;
}

/**
 * Armillary: the point cloud collapses into a faint ring of dust around the
 * gyroscope (the rings themselves are drawn as meshes).
 */
export function armillaryLayout(n: number): Float32Array {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 * 3;
    const band = ((i * 2654435761) >>> 0) / 4294967296;
    const r = 1.5 + band * 0.12;
    out[i * 3] = Math.cos(t + band) * r;
    out[i * 3 + 1] = (band - 0.5) * 0.06;
    out[i * 3 + 2] = Math.sin(t + band) * r;
  }
  return out;
}

export function layoutFor(g: Geometry, n: number): Float32Array {
  return g === "golden_helix" ? helixLayout(n) : g === "orbital_armillary" ? armillaryLayout(n) : sphereLayout(n);
}
