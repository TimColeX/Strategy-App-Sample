export const vertexShader = /* glsl */ `
uniform float uMix;
uniform float uTime;
uniform float uPulse;
uniform float uScale;
uniform float uToday;
uniform float uReveal;
uniform float uSelected;
uniform float uFocusDepth;
uniform float uShowFuture;
uniform float uNextMilestone;
uniform float uSizeScale;
/** 1 = starfield look: varied magnitudes, warm colour variety, sparkle spikes. */
uniform float uVariety;
/** Shared "breath": a brightness factor between 0.92 and 1.0 (6-second cycle). */
uniform float uBreath;
/** Ripple bloom: how many day-indices behind the wavefront a star takes to warm up. */
uniform float uBloomWidth;
/** One-shot flare on the Today star when the ripple reaches it (1 → 0). */
uniform float uFlare;
/** Max on-screen size of an ordinary star, in device pixels. */
uniform float uPointCap;
attribute vec3 aPosB;
attribute float aIndex;
attribute float aMilestone;
attribute float aHalo;
varying vec3 vColor;
varying float vAlpha;
varying float vHalo;
varying float vSpike;

float hash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }

const vec3 PAST = vec3(0.961, 0.690, 0.255);     // #F5B041
const vec3 TODAY = vec3(1.0, 0.973, 0.906);      // #FFF8E7
const vec3 BEACON = vec3(0.220, 0.741, 0.973);   // #38BDF8
const vec3 AMBER = vec3(1.0, 0.624, 0.110);      // #FF9F1C
const vec3 FUTURE = vec3(0.333, 0.400, 0.520);   // slate, a touch lifted for additive glow

void main() {
  vec3 p = mix(position, aPosB, uMix);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // Nodes on the far side of the object fade so the near hemisphere reads clearly.
  float facing = clamp(0.55 + (mv.z - c.z) * uFocusDepth, 0.12, 1.0);

  float breathPhase = clamp((uBreath - 0.92) / 0.08, 0.0, 1.0);
  // Bloom: stars warm up in a wave from the core (Day 1) outward to Today.
  float bloom = clamp((uReveal - aIndex) / max(uBloomWidth, 1.0) + 1.0 / max(uBloomWidth, 1.0), 0.0, 1.0);
  float lived = step(aIndex, uToday - 0.5) * step(0.0001, bloom);
  float isToday = 1.0 - step(0.5, abs(aIndex - uToday));
  float revealedToday = isToday * step(uToday, uReveal + 0.5);

  vec3 col = mix(FUTURE, PAST, lived);
  float size = mix(0.020, 0.026, lived);
  float alpha = mix(0.28, 0.85, lived);
  float spike = 0.0;

  if (uVariety > 0.5) {
    // Star magnitudes follow a steep power law: mostly faint dust, a few beacons.
    float h = hash(aIndex);
    float h2 = hash(aIndex + 71.3);
    float mag = pow(h, 5.0);
    size = 0.013 + 0.075 * mag;
    alpha = 0.45 + 0.55 * pow(h, 1.5);
    col = mix(vec3(1.0, 0.62, 0.22), vec3(1.0, 0.84, 0.55), h2);   // deep amber → warm gold
    col = mix(col, vec3(1.0, 0.95, 0.85), step(0.93, h2) * 0.7);    // a few cream-white
    if (h > 0.9965) { spike = 1.0; size = 0.12; alpha = 1.0; }
  }

  if (aMilestone > 0.5) {
    col = lived > 0.5 ? mix(PAST, TODAY, 0.35) : (aMilestone > 1.5 ? AMBER : BEACON);
    size = lived > 0.5 ? 0.042 : 0.060;
    alpha = 1.0;
    size *= 0.95 + 0.05 * breathPhase;
  }
  if (revealedToday > 0.5) {
    col = TODAY;
    spike = uVariety;
    size = mix(0.085, 0.3, uVariety) * (0.94 + 0.06 * breathPhase) * (1.0 + uFlare * 0.8);
    alpha = 1.0;
    facing = max(facing, 0.8);
  }
  if (aHalo > 0.5) {
    col = mix(TODAY, PAST, 0.45);
    size = 0.42 * (0.9 + 0.1 * breathPhase) * step(uToday, uReveal + 0.5) * (1.0 + uFlare * 1.6) + uPulse * 0.5;
    alpha = 0.55 + uPulse * 0.4 + uFlare * 0.4;
    facing = max(facing, 0.7);
  }
  if (abs(aIndex - uSelected) < 0.5 && aHalo < 0.5) {
    size *= 1.8;
    alpha = 1.0;
    facing = 1.0;
    spike = uVariety;
    size = max(size, 0.14 * uVariety);
  }

  // Warm-up: a lived star fades in with a brief warm swell as the wave passes.
  if (lived > 0.5 && isToday < 0.5) {
    float swell = sin(3.14159 * bloom) * (1.0 - step(0.999, bloom));
    alpha *= smoothstep(0.0, 0.35, bloom);
    size *= 1.0 + 0.3 * swell;
    col = mix(col, TODAY, 0.2 * swell);
  }

  // "Hide unlived days": fade the future, but keep today, the next milestone
  // beacon and whatever node is selected.
  float keep = max(max(lived, isToday), max(aHalo, max(1.0 - step(0.5, abs(aIndex - uNextMilestone)), 1.0 - step(0.5, abs(aIndex - uSelected)))));
  alpha *= mix(uShowFuture, 1.0, keep);

  size *= (1.0 + uPulse * 0.55) * (aHalo > 0.5 ? 1.0 : uSizeScale);
  gl_PointSize = max(1.5, size * uScale / -mv.z);
  // Close up, ordinary stars stay crisp points; only Today and sparkle stars may grow large.
  if (uVariety > 0.5 && spike < 0.5 && aHalo < 0.5) gl_PointSize = min(gl_PointSize, uPointCap);
  gl_Position = projectionMatrix * mv;
  vColor = col;
  vAlpha = alpha * facing * uBreath;
  vHalo = aHalo;
  vSpike = spike;
}
`;

export const fragmentShader = /* glsl */ `
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;
varying float vHalo;
varying float vSpike;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float core = 1.0 - d;
  float glow = vHalo > 0.5 ? pow(core, 2.6) : pow(core, 1.6);
  if (vSpike > 0.5) {
    // Soft core + halo + four-point diffraction sparkle.
    float spikes = (exp(-abs(c.y) * 110.0) * exp(-abs(c.x) * 4.5) + exp(-abs(c.x) * 110.0) * exp(-abs(c.y) * 4.5));
    glow = exp(-d * d * 60.0) + exp(-d * 7.0) * 0.35 + spikes * 0.9 * (1.0 - d);
  }
  float hot = smoothstep(0.55, 1.0, core) * (1.0 - vHalo) * (1.0 - vSpike);
  vec3 col = vColor * (0.55 + glow) + hot * 0.35;
  gl_FragColor = vec4(col, glow * vAlpha * uOpacity);
}
`;
