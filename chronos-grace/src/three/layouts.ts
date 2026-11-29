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
 * Expanding Starfield: a round, organic star cluster. A day's distance from
 * the core depends only on its own index, never on how many days have been
 * lived, so the cluster grows outward without ever moving an existing star.
 * An exponent below 1/3 concentrates stars toward the core (dense centre,
 * sparse halo). Day 18,000 sits at radius ~1.
 */
const STAR_EXP = 0.42;
const STAR_C = 1 / Math.pow(18000, STAR_EXP);
// Loose sub-clusters give the cloud an irregular, organic outline.
const CLUMPS: [number, number, number][] = Array.from({ length: 9 }, (_, k) => {
  const x = gauss(9001, k * 3), y = gauss(9001, k * 3 + 1) * 0.8, z = gauss(9001, k * 3 + 2);
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
});

export function starRadius(i: number): number {
  return STAR_C * Math.pow(i + 30, STAR_EXP);
}

export function starPosition(i: number, out: Float32Array, o: number) {
  let x = gauss(i, 1), y = gauss(i, 2), z = gauss(i, 3);
  let l = Math.hypot(x, y, z) || 1;
  x /= l; y /= l; z /= l;
  if (rand(i, 4) < 0.38) {
    const c = CLUMPS[Math.floor(rand(i, 5) * CLUMPS.length)];
    x = x * 0.6 + c[0]; y = y * 0.6 + c[1]; z = z * 0.6 + c[2];
    l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
  }
  // A thick, fuzzy shell around the day's radius softens the edge.
  const r = starRadius(i) * (0.72 + 0.5 * Math.pow(rand(i, 6), 0.7));
  out[o] = x * r;
  out[o + 1] = y * r * 0.88;
  out[o + 2] = z * r;
}

/** Where a future milestone's guiding star hangs: out in the void in the
 * direction its day-star will be born, drifting in as the day approaches. */
export function guidePosition(dayIndex: number, todayIndex: number, out: Float32Array, o = 0) {
  starPosition(dayIndex, out, o);
  const l = Math.hypot(out[o], out[o + 1], out[o + 2]) || 1;
  const rToday = starRadius(Math.max(todayIndex, 400));
  const daysAway = Math.max(0, dayIndex - todayIndex);
  const d = rToday * (1.08 + 0.55 * Math.sqrt(Math.min(1, daysAway / 3650)));
  out[o] = (out[o] / l) * d;
  out[o + 1] = (out[o + 1] / l) * d;
  out[o + 2] = (out[o + 2] / l) * d;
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
