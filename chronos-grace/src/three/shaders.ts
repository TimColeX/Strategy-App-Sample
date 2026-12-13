/**
 * Star cluster shader. One point per lived day (plus one extra vertex for the
 * Today halo). Unlived days are never drawn; upcoming milestones are separate
 * guiding stars (see GuideStars in Scene.tsx).
 */
export const vertexShader = /* glsl */ `
uniform float uMix;        // onboarding: scattered → cluster
uniform float uTime;
uniform float uPulse;      // blessing voice loudness, 0–1
uniform float uScale;      // world size → device pixels at distance 1
uniform float uToday;      // today's day index
uniform float uReveal;     // bloom wavefront position (day index)
uniform float uSelected;   // tapped star's day index
/** Shared "breath": a brightness factor between 0.92 and 1.0 (6-second cycle). */
uniform float uBreath;
/** Ripple bloom: how many day-indices behind the wavefront a star takes to warm up. */
uniform float uBloomWidth;
/** One-shot flare on the Today star when the ripple reaches it (1 → 0). */
uniform float uFlare;
/** Max on-screen size of an ordinary star, in device pixels. */
uniform float uPointCap;
/** 1 when today is one of the person's days that matter: the day star turns rose-gold. */
uniform float uTodaySpecial;
/** 1 once today has a chapter read or heard (after its star has flown home): the day star turns gold. */
uniform float uTodayWord;
attribute vec3 aPosB;
attribute float aIndex;
attribute float aMilestone;
attribute float aHalo;
/** 1 = a day in the Word (gold glow, twinkling); 2 = a day that matters, now a memory (rose-gold, bright, sparkling). */
attribute float aMark;
/** Twinkle strength for Word stars (0 under Reduce Motion). */
uniform float uTwinkle;
/** New Year: last year's stars light up in order. First and last index, the wave's position, and its strength (0 = off). */
uniform vec2 uSweep;
uniform float uSweepWave;
uniform float uSweepOn;
/** Light Home test: ink stars on a white sky. */
uniform float uLight;
varying vec3 vColor;
varying float vAlpha;
varying float vHalo;
varying float vSpike;

float hash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }

const vec3 COPPER = vec3(1.0, 0.56, 0.24);   // earliest days
const vec3 ROSE = vec3(1.0, 0.42, 0.58);
const vec3 VIOLET = vec3(0.74, 0.45, 1.0);
const vec3 BLUE = vec3(0.42, 0.66, 1.0);
const vec3 NOW = vec3(0.86, 0.94, 1.0);      // most recent days
const vec3 TODAY = vec3(1.0, 0.93, 0.74);    // the Today star: warm white-gold, the day star
const vec3 ROSEGOLD = vec3(1.0, 0.78, 0.71);  // days that matter
// Light sky: ink for ordinary days, gold for the Word and Today, deep rose-gold for days that matter.
const vec3 INK = vec3(0.07, 0.07, 0.08);
const vec3 GOLD_INK = vec3(0.71, 0.53, 0.19);
const vec3 ROSE_INK = vec3(0.76, 0.40, 0.33);

void main() {
  vec3 p = mix(position, aPosB, uMix);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // Stars behind the cluster's centre dim slightly, for depth.
  float facing = clamp(0.55 + (mv.z - c.z) * 0.12, 0.12, 1.0);

  float breathPhase = clamp((uBreath - 0.92) / 0.08, 0.0, 1.0);
  // Bloom: stars warm up in a wave from the core (Day 1) outward to Today.
  float bloom = clamp((uReveal - aIndex + 1.0) / max(uBloomWidth, 1.0), 0.0, 1.0);
  float lived = step(aIndex, uToday - 0.5) * step(0.0001, bloom);
  float isToday = 1.0 - step(0.5, abs(aIndex - uToday));
  float revealedToday = isToday * step(uToday, uReveal + 0.5);

  // Star magnitudes follow a steep power law: mostly faint dust, a few beacons.
  float h = hash(aIndex);
  float h2 = hash(aIndex + 71.3);
  float mag = pow(h, 5.0);
  float size = 0.013 + 0.075 * mag;
  float alpha = 0.45 + 0.55 * pow(h, 1.5);
  // Colours of a life: each star takes the colour of the age at which it was lived.
  // Childhood copper (0–12) → youth rose (~20) → violet (~35) → blue (~55) → pale blue (80+).
  float age = aIndex / 365.25;
  vec3 era = age < 12.0 ? COPPER
           : age < 20.0 ? mix(COPPER, ROSE, (age - 12.0) / 8.0)
           : age < 35.0 ? mix(ROSE, VIOLET, (age - 20.0) / 15.0)
           : age < 55.0 ? mix(VIOLET, BLUE, (age - 35.0) / 20.0)
           :              mix(BLUE, NOW, clamp((age - 55.0) / 25.0, 0.0, 1.0));
  // The most recent two years always shade toward blue-white, leading up to Today.
  era = mix(era, NOW, 0.55 * smoothstep(uToday - 730.0, uToday, aIndex));
  vec3 col = mix(era, vec3(1.0), h2 * 0.25);   // slight per-star variation toward white
  vec3 ink = INK;
  // Light sky: faint dust stays faint so the dense core doesn't become a smudge.
  if (uLight > 0.5) alpha = 0.18 + 0.82 * pow(h, 3.0);
  float spike = 0.0;
  if (h > 0.9965) { spike = 1.0; size = 0.12; alpha = 1.0; }

  // Past milestones (Day 10,000 and so on) glow a little brighter.
  if (aMilestone > 0.5) {
    col = mix(col, vec3(1.0), 0.35);
    size = max(size, 0.042) * (0.95 + 0.05 * breathPhase);
    alpha = 1.0;
  }
  // A day in the Word: a warm gold glow that twinkles gently, each star on its own rhythm.
  if (aMark > 0.5 && aMark < 1.5) {
    col = vec3(1.0, 0.76, 0.36);
    ink = GOLD_INK;
    size = max(size, 0.075);
    alpha = (0.8 + 0.2 * h2) * (1.0 - uTwinkle * 0.35 * (0.5 + 0.5 * sin(uTime * (1.2 + h2) + h * 40.0)));
    facing = max(facing, 0.6);
  }
  // A day that matters, now behind: a bright rose-gold memory star with a sparkle.
  if (aMark > 1.5) {
    ink = ROSE_INK;
    col = vec3(1.0, 0.58, 0.48);   // deeper than ROSEGOLD: the sparkle's white core lifts it back to rose-gold
    size = max(size, 0.11) * (0.94 + 0.06 * breathPhase);
    alpha = 1.0;
    spike = 1.0;
    facing = max(facing, 0.75);
  }
  // New Year: last year's days glow gold as the wave passes them, the newest brightest.
  if (uSweepOn > 0.001 && aHalo < 0.5 && aIndex >= uSweep.x && aIndex <= min(uSweep.y, uSweepWave)) {
    float fresh = clamp(1.0 - (uSweepWave - aIndex) / 20.0, 0.0, 1.0);
    col = mix(col, mix(vec3(1.0, 0.72, 0.3), vec3(1.0, 0.95, 0.8), fresh), uSweepOn);
    ink = mix(ink, GOLD_INK, uSweepOn);
    size = mix(size, max(size, 0.11 + 0.14 * fresh), uSweepOn);
    if (fresh > 0.55 && uSweepOn > 0.5) spike = 1.0;   // the newest few sparkle as they light
    alpha = mix(alpha, 1.0, uSweepOn);
    facing = mix(facing, 1.0, uSweepOn);
  }
  if (revealedToday > 0.5) {
    col = mix(mix(TODAY, vec3(1.0, 0.8, 0.42), uTodayWord), vec3(1.0, 0.62, 0.52), uTodaySpecial);
    ink = mix(GOLD_INK, ROSE_INK, uTodaySpecial);
    spike = 2.0;   // the day star has its own, fuller look in the fragment shader
    size = 0.3 * (0.94 + 0.06 * breathPhase) * (1.0 + uFlare * 0.8);
    alpha = 1.0;
    facing = max(facing, 0.8);
  }
  if (aHalo > 0.5) {
    col = mix(mix(TODAY, vec3(1.0, 0.7, 0.32), 0.5 + 0.3 * uTodayWord), vec3(1.0, 0.6, 0.55), uTodaySpecial);
    ink = mix(GOLD_INK, ROSE_INK, uTodaySpecial);   // a warm dawn glow around the day star (rose on a day that matters)
    size = 0.42 * (0.9 + 0.1 * breathPhase) * step(uToday, uReveal + 0.5) * (1.0 + uFlare * 1.6) + uPulse * 0.5;
    alpha = 0.85 + uPulse * 0.4 + uFlare * 0.4;
    facing = max(facing, 0.7);
  }
  if (abs(aIndex - uSelected) < 0.5 && aHalo < 0.5) {
    size = max(size * 1.8, 0.14);
    alpha = 1.0;
    facing = 1.0;
    spike = 1.0;
  }

  // Warm-up: a lived star fades in with a brief warm swell as the wave passes.
  if (lived > 0.5 && isToday < 0.5) {
    float swell = sin(3.14159 * bloom) * (1.0 - step(0.999, bloom));
    alpha *= smoothstep(0.0, 0.35, bloom);
    size *= 1.0 + 0.3 * swell;
    col = mix(col, TODAY, 0.2 * swell);
    ink = mix(ink, GOLD_INK, 0.6 * swell);   // light sky: a gold wave passes through the ink
  }

  // Unlived days are never drawn, except a future day found by search: a gold star.
  float chosen = 1.0 - step(0.5, abs(aIndex - uSelected));
  if (chosen > 0.5 && lived < 0.5 && isToday < 0.5) { col = vec3(1.0, 0.8, 0.45); ink = GOLD_INK; }
  alpha *= max(max(lived, chosen * (1.0 - aHalo)), max(revealedToday, aHalo));

  size *= 1.0 + uPulse * 0.55;
  gl_PointSize = max(1.5, size * uScale / -mv.z);
  // Close up, ordinary stars stay crisp points; only Today and sparkle stars may grow large.
  if (spike < 0.5 && aHalo < 0.5) gl_PointSize = min(gl_PointSize, uPointCap);
  // Light sky: ink reads heavier than light, so ordinary stars are drawn as fine points.
  if (uLight > 0.5 && spike < 0.5 && aHalo < 0.5) gl_PointSize = max(1.0, min(gl_PointSize * 0.4, uPointCap * 0.28));
  // The day star always reads as the leading star, however far out the camera is.
  float px = uPointCap / 22.0;   // device pixels per CSS-ish unit
  if (revealedToday > 0.5 && aHalo < 0.5) gl_PointSize = max(gl_PointSize, 96.0 * px * (0.94 + 0.06 * breathPhase) * (1.0 + uFlare * 0.6));
  if (aHalo > 0.5) gl_PointSize = max(gl_PointSize, 190.0 * px * step(uToday, uReveal + 0.5) * (0.9 + 0.1 * breathPhase) * (1.0 + uFlare));
  gl_Position = projectionMatrix * mv;
  vColor = uLight > 0.5 ? ink : col;
  vAlpha = alpha * facing * uBreath;
  vHalo = aHalo;
  vSpike = spike;
}
`;

export const fragmentShader = /* glsl */ `
uniform float uOpacity;
uniform float uLight;
varying vec3 vColor;
varying float vAlpha;
varying float vHalo;
varying float vSpike;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  if (uLight > 0.5) {
    // Light sky: crisp ink shapes, no glow. Dots, four-point sparkles, the day star, and a fine ring around it.
    float sx = abs(c.x) * 2.0, sy = abs(c.y) * 2.0;
    float astroid = sqrt(sx) + sqrt(sy);   // < k: a concave four-point star
    float a;
    if (vHalo > 0.5) {
      a = exp(-pow((d - 0.62) / 0.022, 2.0)) * 0.75 + exp(-pow((d - 0.9) / 0.014, 2.0)) * 0.3;
    } else if (vSpike > 1.5) {
      float star = 1.0 - smoothstep(0.6, 0.66, astroid);
      float rays = ((1.0 - smoothstep(0.006, 0.016, sy)) + (1.0 - smoothstep(0.006, 0.016, sx))) * (1.0 - smoothstep(0.55, 1.0, d)) * 0.85;
      a = max(star, rays);
    } else if (vSpike > 0.5) {
      float star = 1.0 - smoothstep(0.62, 0.72, astroid);
      float rays = ((1.0 - smoothstep(0.01, 0.03, sy)) + (1.0 - smoothstep(0.01, 0.03, sx))) * (1.0 - d) * 0.6;
      a = max(star, rays);
    } else {
      a = 1.0 - smoothstep(0.6, 0.95, d);
    }
    gl_FragColor = vec4(vColor, clamp(a, 0.0, 1.0) * clamp(vAlpha, 0.0, 1.0) * uOpacity);
    return;
  }
  float core = 1.0 - d;
  // A crisp, bright centre with a faint glow around it, rather than one soft blur.
  float disc = 1.0 - smoothstep(0.16, 0.38, d);
  float glow = vHalo > 0.5 ? pow(core, 2.6) : disc + pow(core, 3.2) * 0.45;
  if (vSpike > 1.5) {
    // The day star: a broad white-gold core, a warm glow and long four-point rays.
    float rays = (exp(-abs(c.y) * 70.0) * exp(-abs(c.x) * 3.0) + exp(-abs(c.x) * 70.0) * exp(-abs(c.y) * 2.4));
    glow = exp(-d * d * 18.0) * 1.4 + exp(-d * 4.0) * 0.55 + rays * 1.1 * (1.0 - d);
  } else if (vSpike > 0.5) {
    // Soft core + halo + four-point diffraction sparkle.
    float spikes = (exp(-abs(c.y) * 110.0) * exp(-abs(c.x) * 4.5) + exp(-abs(c.x) * 110.0) * exp(-abs(c.y) * 4.5));
    glow = exp(-d * d * 60.0) + exp(-d * 7.0) * 0.35 + spikes * 0.9 * (1.0 - d);
  }
  float hot = (1.0 - smoothstep(0.0, 0.22, d)) * (1.0 - vHalo) * (1.0 - vSpike);
  vec3 col = vColor * (0.55 + glow) + hot * 0.35;
  gl_FragColor = vec4(col, glow * vAlpha * uOpacity);
}
`;
