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

/** Deterministic per-day random numbers in [0,1): the same day always lands in the same place. */
function rand(i: number, k: number): number {
  let x = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
}

function gauss(i: number, k: number): number {
  const u = Math.max(1e-6, rand(i, k));
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand(i, k + 1));
}

/**
 * Expanding Starfield. A day's distance from the core depends only on its own
 * index, never on how many days have been lived, so the galaxy grows outward
 * without ever moving an existing star. Day 18,000 sits at radius ~1.
 */
const STAR_EXP = 0.7;
const STAR_C = 1 / Math.pow(18000, STAR_EXP);
const ARMS = 3;
const TWIST = 3.6; // radians of spiral per unit radius

export function starRadius(i: number): number {
  return STAR_C * Math.pow(i + 30, STAR_EXP);
}

export function starPosition(i: number, out: Float32Array, o: number) {
  const r = starRadius(i) * (0.9 + 0.2 * rand(i, 1));
  let theta: number;
  if (rand(i, 2) < 0.72) {
    // Arm star: hug one of the logarithmic spiral arms, spreading wider further out.
    const arm = Math.floor(rand(i, 3) * ARMS);
    theta = (arm / ARMS) * Math.PI * 2 + r * TWIST + gauss(i, 4) * (0.16 + 0.1 * r);
  } else {
    theta = rand(i, 6) * Math.PI * 2; // diffuse halo between the arms
  }
  // Thin disc, with a round (not tall) bulge at the core.
  const bulge = 0.05 * Math.exp(-r * 6);
  out[o] = Math.cos(theta) * r + gauss(i, 9) * bulge;
  out[o + 1] = gauss(i, 7) * (0.016 + bulge * 0.6);
  out[o + 2] = Math.sin(theta) * r + gauss(i, 11) * bulge;
}

export function starfieldLayout(n: number): Float32Array {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) starPosition(i, out, i * 3);
  return out;
}

export function layoutFor(g: Geometry, n: number): Float32Array {
  switch (g) {
    case "expanding_starfield": return starfieldLayout(n);
    case "golden_helix": return helixLayout(n);
    case "orbital_armillary": return armillaryLayout(n);
    default: return sphereLayout(n);
  }
}
