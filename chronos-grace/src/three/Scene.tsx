import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { MutableRefObject, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { fragmentShader, vertexShader } from "./shaders";
import { guidePosition, starfieldLayout, starRadius } from "./layouts";
import type { Milestone } from "../lib/milestones";

export interface Snapshot {
  url: string;
  /** Square crop around the framed object, as fractions of the canvas. */
  cx: number;
  cy: number;
  size: number;
}

export interface SceneHandle {
  /** Fly the camera to a node by day index. `macro` = close-up, otherwise lifetime overview. */
  focus: (index: number, macro: boolean) => void;
  /** Snapshot the current canvas (for share cards). */
  snapshot: () => Snapshot | null;
  /** New Year: light stars `from`..`to` in order over `ms`, hold, then fade over `fadeMs`. */
  sweep: (from: number, to: number, ms: number, fadeMs?: number) => void;
  /** Where a day's star is on screen (client px), or null when it is off screen or behind the camera. */
  screenPos: (index: number) => { x: number; y: number } | null;
  /** A one-shot flare on the Today star (a star from the Word has just landed). */
  flare: () => void;
}

export interface SceneProps {
  total: number;
  todayIndex: number; // -1 while onboarding
  milestones: Milestone[];
  inclusive: boolean;
  selectedIndex: number;
  /** Upcoming milestone day indices, drawn as distant guiding stars. */
  guideIndices: number[];
  /** The person's upcoming days that matter: rose-gold stars waiting in the void. */
  personalIndices?: number[];
  /** Days that matter that have passed: bright rose-gold memory stars in the cluster. */
  memoryIndices?: number[];
  /** Today is a day that matters: the day star turns rose-gold. */
  todaySpecial?: boolean;
  /** Today has a chapter read or heard: the day star turns gold. */
  todayWord?: boolean;
  /** Days with a chapter read or heard: gold, twinkling Word stars. */
  wordIndices?: number[];
  /** Length of the bloom ripple; 0 = no ripple (quiet fade-in). */
  revealDurationMs: number;
  /** False while a blessing plays: the voice drives the glow instead of the breath. */
  breathing: boolean;
  /** Honour the OS "Reduce Motion" setting: no drift, sway or ripple, faint breath. */
  reducedMotion: boolean;
  /** Stop rendering (another tab is showing the sky as a still, blurred backdrop). */
  paused: boolean;
  pulse: MutableRefObject<number>;
  /** Free screen band (px from top) not covered by UI; the object is framed inside it. */
  viewport: { top: number; bottom: number };
  /** Bottom of the free band in the resting home layout; sets the whole-life zoom distance. */
  frameBottom: number;
  /** Top of the free band in the resting home layout (below the day count). */
  frameTop: number;
  handle: MutableRefObject<SceneHandle | null>;
  /** true: the person dragged, pinched or scrolled the sky (once per gesture); false: the app moved it back. */
  onUserMove?: (moved: boolean) => void;
  onSelect: (index: number) => void;
  /** Light Home test: ink stars on a white sky. */
  light?: boolean;
}

const FOV = 45;
const NONE: number[] = [];
/** Direction the whole-life camera looks from: slightly above the cluster. */
const VIEW_DIR: [number, number, number] = [0.05, 0.22, 1];
const ORIGIN = new THREE.Vector3();

/** Camera distance at which an object of radius r fits the free band. */
function fitDistance(r: number, band: number, width: number, height: number) {
  const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const byHeight = r / (t * Math.max(0.2, band / height));
  const byWidth = r / (t * (width / height) * 0.9);
  return Math.max(byHeight, byWidth, 2.2);
}

export function Scene(props: SceneProps) {
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 3]}
      camera={{ position: [0, 4, 14], fov: FOV, near: 0.05, far: 200 }}
      gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0, touchAction: "none" }}
    >
      {props.light ? <LightBackground /> : <NebulaBackground />}
      {!props.light && <Stars radius={60} depth={40} count={2600} factor={1.5} saturation={0} fade speed={0.6} />}
      <LifeCloud {...props} />
    </Canvas>
  );
}

/**
 * Deep space with glowing nebula clouds, drawn into the scene so snapshots
 * match the screen: violet and magenta top-left, blue and cyan down the left,
 * copper-orange pillars with bright rims rising on the right. The middle,
 * where the cluster sits, is kept dark so the stars read clearly.
 */
function NebulaBackground() {
  const { scene } = useThree();
  useEffect(() => {
    const W = 384, H = 768;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(W, H);
    const lattice = (x: number, y: number) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return n - Math.floor(n);
    };
    const smooth = (t: number) => t * t * (3 - 2 * t);
    const noise = (x: number, y: number) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = smooth(x - xi), yf = smooth(y - yi);
      const a = lattice(xi, yi), b = lattice(xi + 1, yi), c2 = lattice(xi, yi + 1), d = lattice(xi + 1, yi + 1);
      return a + (b - a) * xf + (c2 - a) * yf + (a - b - c2 + d) * xf * yf;
    };
    const fbm = (x: number, y: number) => {
      let v = 0, amp = 0.5, f = 1;
      for (let o = 0; o < 5; o++) { v += amp * noise(x * f, y * f); f *= 2.03; amp *= 0.5; }
      return v;
    };
    const blob = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
      Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));
    // Palette taken from the reference: violet, magenta, blue, cyan, copper, ember.
    const VIOLET = [0.42, 0.2, 0.75], MAGENTA = [0.85, 0.18, 0.58], BLUE = [0.16, 0.36, 0.85];
    const CYAN = [0.2, 0.62, 0.86], COPPER = [0.92, 0.45, 0.2], EMBER = [1.0, 0.72, 0.38];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const nx = x / W, ny = y / H;
        const wx = fbm(nx * 2.4 + 7, ny * 2.4) * 1.5;
        const d = fbm(nx * 2.2 + wx, ny * 1.8 + wx * 0.7);
        const dust = fbm(nx * 5 + 31, ny * 5 - wx);
        // Where each colour of gas lives.
        const wV = blob(nx, ny, 0.12, 0.12, 0.45, 0.22);
        const wM = blob(nx, ny, 0.3, 0.2, 0.28, 0.14) * (0.5 + fbm(nx * 4, ny * 4));
        const wB = blob(nx, ny, 0.05, 0.5, 0.35, 0.3);
        const wC = blob(nx, ny, 0.25, 0.62, 0.22, 0.14);
        const wO = blob(nx, ny, 0.95, 0.55, 0.32, 0.32) + blob(nx, ny, 0.72, 0.82, 0.3, 0.16) * 0.8;
        const wSum = wV + wM + wB + wC + wO + 1e-4;
        let r = 0, g = 0, bl = 0;
        for (const [w, col] of [[wV, VIOLET], [wM, MAGENTA], [wB, BLUE], [wC, CYAN], [wO, COPPER]] as [number, number[]][]) {
          r += w * col[0]; g += w * col[1]; bl += w * col[2];
        }
        r /= wSum; g /= wSum; bl /= wSum;
        // Gas brightness, carved by dark dust lanes; dimmed behind the cluster and the card.
        const gas = Math.pow(Math.max(0, d - 0.42), 1.15) * 2.2 * Math.min(1.2, wSum) * (1 - 0.65 * smooth(Math.max(0, Math.min(1, (dust - 0.55) / 0.2))));
        const centre = 0.25 + 0.75 * smooth(Math.min(1, Math.hypot((nx - 0.5) * 1.3, ny - 0.4) / 0.42));
        const bottom = ny > 0.8 ? 1 - (ny - 0.8) / 0.2 * 0.75 : 1;
        const k = gas * centre * bottom;
        // Glowing rims on the copper pillars, like light catching a cloud's edge.
        const rim = Math.exp(-(((d - 0.5) / 0.025) ** 2)) * wO * 0.9 * centre * bottom;
        const i = (y * W + x) * 4;
        const base = [0.027, 0.035, 0.07];
        img.data[i] = 255 * Math.min(1, base[0] + r * k + EMBER[0] * rim);
        img.data[i + 1] = 255 * Math.min(1, base[1] + g * k + EMBER[1] * rim);
        img.data[i + 2] = 255 * Math.min(1, base[2] + bl * k + EMBER[2] * rim);
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
    return () => { scene.background = null; tex.dispose(); };
  }, [scene]);
  return null;
}

/** Light Home test: a plain warm-white sky. */
function LightBackground() {
  const { scene } = useThree();
  useEffect(() => {
    scene.background = new THREE.Color("#FAFAF8");
    return () => { scene.background = null; };
  }, [scene]);
  return null;
}

function scatterLayout(n: number): Float32Array {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = 4 + Math.random() * 10;
    const u = Math.random() * 2 - 1;
    const t = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    out[i * 3] = Math.cos(t) * s * r;
    out[i * 3 + 1] = u * r;
    out[i * 3 + 2] = Math.sin(t) * s * r;
  }
  return out;
}

function LifeCloud({
  total, todayIndex, milestones, inclusive, selectedIndex, guideIndices, revealDurationMs,
  pulse, viewport, frameBottom, frameTop, handle, onSelect, onUserMove, breathing, reducedMotion, paused,
  personalIndices = NONE, memoryIndices = NONE, todaySpecial = false, todayWord = false, wordIndices = NONE, light = false,
}: SceneProps) {
  const { camera, gl, size } = useThree();
  const userMoved = useRef(onUserMove); userMoved.current = onUserMove;
  const clusterRadius = starRadius(Math.max(todayIndex, 400));
  const lifetimeDist = fitDistance(clusterRadius * 1.08, frameBottom - frameTop, size.width, size.height) * 0.9;
  const lifetimeRef = useRef(lifetimeDist);
  lifetimeRef.current = lifetimeDist;
  const group = useRef<THREE.Group>(null!);
  const controls = useRef<OrbitControlsImpl>(null!);
  const n = total + 1; // last vertex is the "today" halo
  const futurePersonal = useMemo(() => personalIndices.filter((i) => i > todayIndex), [personalIndices, todayIndex]);
  const milestoneIdx = useMemo(
    () => milestones.map((m) => m.dayNumber - (inclusive ? 1 : 0)).filter((i) => i >= 0 && i < total),
    [milestones, inclusive, total],
  );

  // --- Geometry ------------------------------------------------------------
  // Stars gather from scattered space only during onboarding; returning users
  // see their cluster in place immediately.
  const openedWithProfile = useRef(todayIndex >= 0);
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const to = starfieldLayout(total);
    const from = openedWithProfile.current ? (() => { const f = new Float32Array(n * 3); f.set(to); return f; })() : scatterLayout(n);
    const toN = new Float32Array(n * 3);
    toN.set(to);
    g.setAttribute("position", new THREE.BufferAttribute(from, 3));
    g.setAttribute("aPosB", new THREE.BufferAttribute(toN, 3));
    const idx = new Float32Array(n);
    const halo = new Float32Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    halo[n - 1] = 1;
    idx[n - 1] = -10;
    g.setAttribute("aIndex", new THREE.BufferAttribute(idx, 1));
    g.setAttribute("aHalo", new THREE.BufferAttribute(halo, 1));
    g.setAttribute("aMilestone", new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setAttribute("aMark", new THREE.BufferAttribute(new Float32Array(n), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  useEffect(() => {
    const attr = geom.getAttribute("aMilestone") as THREE.BufferAttribute;
    (attr.array as Float32Array).fill(0);
    for (const m of milestones) {
      const i = m.dayNumber - (inclusive ? 1 : 0);
      if (i >= 0 && i < total) attr.array[i] = m.kind === "major" ? 2 : 1;
    }
    attr.needsUpdate = true;
  }, [geom, milestones, inclusive, total]);

  useEffect(() => {
    const attr = geom.getAttribute("aMark") as THREE.BufferAttribute;
    (attr.array as Float32Array).fill(0);
    for (const i of wordIndices) if (i >= 0 && i < total) attr.array[i] = 1;
    for (const i of memoryIndices) if (i >= 0 && i < total) attr.array[i] = 2;
    attr.needsUpdate = true;
  }, [geom, memoryIndices, wordIndices, total]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: light ? THREE.NormalBlending : THREE.AdditiveBlending,
        uniforms: {
          uLight: { value: light ? 1 : 0 },
          uMix: { value: 0 }, uTime: { value: 0 }, uPulse: { value: 0 }, uScale: { value: 800 },
          uToday: { value: -1 }, uReveal: { value: -1 }, uSelected: { value: -100 },
          uOpacity: { value: 0 }, uBreath: { value: 1 }, uBloomWidth: { value: 1 }, uFlare: { value: 0 }, uPointCap: { value: 22 }, uTodaySpecial: { value: 0 }, uTodayWord: { value: todayWord ? 1 : 0 }, uTwinkle: { value: 1 }, uSweep: { value: new THREE.Vector2(0, -1) }, uSweepWave: { value: -1 }, uSweepOn: { value: 0 },
        },
      }),
    [],
  );

  /** Turn the cluster about its axis so Today sits on the side facing the camera. */
  const faceToday = () => {
    if (todayIndex < 0 || !group.current) return;
    const b = geom.getAttribute("aPosB").array as Float32Array;
    const todayAz = Math.atan2(b[todayIndex * 3], b[todayIndex * 3 + 2]);
    const camAz = Math.atan2(VIEW_DIR[0], VIEW_DIR[2]);
    // Near side, a little right of centre, so it shines against dark sky rather than the bright core.
    group.current.rotation.y = camAz + 0.65 - todayAz;
  };

  // --- Onboarding formation: scattered → cluster ---------------------------
  const morph = useRef({ start: performance.now(), duration: 3800 });
  const guideBuf = useMemo(() => new Float32Array(3), []);
  /** Position used for picking/focus: guiding stars hang out in the void, not at their layout slot. */
  const pickPos = (i: number, out: THREE.Vector3) => {
    if (i > todayIndex && (guideIndices.includes(i) || personalIndices.includes(i))) {
      guidePosition(i, todayIndex, guideBuf, 0);
      return out.set(guideBuf[0], guideBuf[1], guideBuf[2]);
    }
    return mixedPos(i, out);
  };
  const mixedPos = (i: number, out: THREE.Vector3) => {
    const a = geom.getAttribute("position").array as Float32Array;
    const b = geom.getAttribute("aPosB").array as Float32Array;
    const t = material.uniforms.uMix.value as number;
    return out.set(a[i * 3] + (b[i * 3] - a[i * 3]) * t, a[i * 3 + 1] + (b[i * 3 + 1] - a[i * 3 + 1]) * t, a[i * 3 + 2] + (b[i * 3 + 2] - a[i * 3 + 2]) * t);
  };

  // Keep the halo vertex glued to today's node.
  useEffect(() => {
    if (todayIndex < 0) return;
    const A = geom.getAttribute("position").array as Float32Array;
    const B = geom.getAttribute("aPosB").array as Float32Array;
    for (const arr of [A, B]) for (let k = 0; k < 3; k++) arr[(n - 1) * 3 + k] = arr[todayIndex * 3 + k];
    geom.getAttribute("position").needsUpdate = geom.getAttribute("aPosB").needsUpdate = true;
  }, [todayIndex, geom, n]);

  // --- Count-up reveal ----------------------------------------------------
  const snapped = useRef(false);
  const reveal = useRef({ start: 0, from: -1, to: -1, duration: 0, width: 1, flareAt: 0 });
  useEffect(() => {
    const u = material.uniforms;
    u.uToday.value = todayIndex;
    const from = Math.max(-1, u.uReveal.value);
    const duration = revealDurationMs;
    if (duration > 0 && todayIndex > from) {
      // A star warms up over ~1.5 s of the wave's travel.
      const width = Math.max(1, ((todayIndex - from) * 1500) / duration);
      reveal.current = { start: performance.now() + 500, from, to: todayIndex + width, duration, width, flareAt: 0 };
      u.uBloomWidth.value = width;
    } else {
      reveal.current = { start: 0, from: todayIndex, to: todayIndex, duration: 0, width: 1, flareAt: 0 };
      u.uReveal.value = todayIndex;
      u.uBloomWidth.value = 1;
    }
    if (todayIndex >= 0 && openedWithProfile.current && !snapped.current) {
      // Returning user: start already framed, no fly-in, with the cluster turned
      // so the day star (Today) is on the near side, facing you.
      snapped.current = true;
      faceToday();
      camera.position.copy(new THREE.Vector3(...VIEW_DIR).normalize().multiplyScalar(lifetimeRef.current));
      camera.lookAt(0, 0, 0);
    } else if (todayIndex >= 0) {
      // Fly in from the far onboarding vantage to the whole-life view.
      faceToday();
      startFlight(ORIGIN, new THREE.Vector3(...VIEW_DIR), lifetimeRef.current, 2800);
    }
  }, [todayIndex, material]);

  useEffect(() => { material.uniforms.uSelected.value = selectedIndex; }, [selectedIndex, material]);
  useEffect(() => { material.uniforms.uTodaySpecial.value = todaySpecial ? 1 : 0; }, [todaySpecial, material]);
  // Today's star warms to gold over about a second (the frame loop eases toward this).
  const todayWordTarget = useRef(todayWord ? 1 : 0);
  useEffect(() => { todayWordTarget.current = todayWord ? 1 : 0; hotUntil.current = Math.max(hotUntil.current, performance.now() + 1600); }, [todayWord]);
  useEffect(() => { material.uniforms.uTwinkle.value = reducedMotion ? 0 : 1; }, [reducedMotion, material]);

  // --- Camera focus -------------------------------------------------------
  /**
   * Camera flights are timed tweens: the look-at point glides from where it is
   * to the destination, the viewing direction turns along one great-circle arc,
   * and the distance changes on a log scale (so zooming feels even), all on an
   * ease-in-out curve. The destination is stored in the cluster's own
   * coordinates, so the camera stays locked on a star even while the cluster
   * settles out of its drift.
   */
  const flight = useRef({
    active: false, start: 0, duration: 1,
    fromTarget: new THREE.Vector3(), toLocal: new THREE.Vector3(),
    fromDir: new THREE.Vector3(0, 0, 1), toDir: new THREE.Vector3(0, 0, 1), fromDist: 1, toDist: 1,
  });
  /** "whole" = whole-life view (drifts); "star" = parked on a star (follows it). */
  const mode = useRef<"whole" | "star">("whole");
  const startFlight = (toLocal: THREE.Vector3, toDir: THREE.Vector3, toDist: number, duration?: number) => {
    const ctr = controls.current ? controls.current.target.clone() : new THREE.Vector3();
    const off = camera.position.clone().sub(ctr);
    const fromDist = Math.max(off.length(), 1e-3);
    const ms = duration ?? THREE.MathUtils.clamp(1200 + 420 * Math.abs(Math.log(toDist / fromDist)), 1200, 2200);
    flight.current = {
      active: true, start: performance.now(), duration: ms,
      fromTarget: ctr, toLocal: toLocal.clone(),
      fromDir: off.normalize(), toDir: toDir.clone().normalize(), fromDist, toDist,
    };
    hotUntil.current = Math.max(hotUntil.current, performance.now() + ms + 600);
  };
  const autoRotate = useRef(true);
  const breathAmp = useRef(1);
  const breathShared = useRef(1);
  const interaction = useRef({ down: false, last: 0 });
  /** Drift strength (0–1, eases in and out) and its own clock, so the sway freezes in place when drift stops. */
  const drift = useRef({ amount: 0, clock: 0 });
  /** Until when to render at full frame rate (touches, flights, ripples). */
  const hotUntil = useRef(performance.now() + 3000);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const sweepRef = useRef<{ from: number; to: number; start: number; ms: number; fadeMs: number } | null>(null);

  handle.current = {
    focus(index, macro) {
      if (index < 0 || index >= total) return;
      userMoved.current?.(false);
      hotUntil.current = performance.now() + 4000;
      autoRotate.current = !macro;
      if (!macro) {
        mode.current = "whole";
        startFlight(ORIGIN, new THREE.Vector3(...VIEW_DIR), lifetimeRef.current);
        return;
      }
      // Fly through the field and hover just outside the chosen star, looking at it.
      mode.current = "star";
      const local = pickPos(index, new THREE.Vector3());
      const p = local.clone().applyMatrix4(group.current.matrixWorld);
      const dir = new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(0.7).add(new THREE.Vector3(0, 1, 0)).normalize();
      const r = Math.max(clusterRadius, 0.2);
      // A guiding star sits out in the void: stand a little further back.
      const dist = index > todayIndex ? 0.45 * Math.max(0.35, r) + 0.1 : 0.6 * r + 0.15;
      startFlight(local, dir, dist);
    },
    screenPos(index) {
      if (index < 0 || index >= total) return null;
      const p = pickPos(index, new THREE.Vector3()).applyMatrix4(group.current.matrixWorld).project(camera);
      if (p.z > 1) return null;
      const rect = gl.domElement.getBoundingClientRect();
      const x = ((p.x + 1) / 2) * rect.width + rect.left, y = ((1 - p.y) / 2) * rect.height + rect.top;
      return x < rect.left || x > rect.right || y < rect.top || y > rect.bottom ? null : { x, y };
    },
    flare() {
      reveal.current.flareAt = performance.now();
      hotUntil.current = performance.now() + 3000;
    },
    sweep(from, to, ms, fadeMs = 1800) {
      sweepRef.current = { from, to, start: performance.now(), ms, fadeMs };
      hotUntil.current = performance.now() + ms + fadeMs + 4000;
    },
    snapshot() {
      try {
        const h = size.height;
        const band = viewport.bottom - viewport.top;
        return { url: gl.domElement.toDataURL("image/png"), cx: 0.5, cy: (viewport.top + band / 2) / h, size: Math.min(1.25 * band / h, size.width / h) };
      } catch {
        return null;
      }
    },
  };

  // Re-frame the whole-life view when the free screen band changes.
  // (Only in the whole-life view, so it never pulls the camera away from a chosen star.)
  useEffect(() => {
    if (mode.current !== "whole" || flight.current.active || todayIndex < 0) return;
    const ctr = controls.current?.target ?? ORIGIN;
    startFlight(ORIGIN, camera.position.clone().sub(ctr), lifetimeDist, 900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lifetimeDist]);

  // --- Tap picking + haptic scrubbing --------------------------------------
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number } | null = null;
    let moved = false;
    let lastNear = -1;
    const wordSet = new Set(wordIndices);
    const nearest = (cx: number, cy: number, radius: number) => {
      const rect = el.getBoundingClientRect();
      let best = -1, bestD = radius;
      const candidates = todayIndex >= 0 ? [...milestoneIdx.filter((i) => i < todayIndex), ...memoryIndices.filter((i) => i < todayIndex), ...wordIndices.filter((i) => i < todayIndex), ...guideIndices, ...personalIndices.filter((i) => i > todayIndex), todayIndex] : [];
      for (const i of candidates) {
        pickPos(i, tmp).applyMatrix4(group.current.matrixWorld);
        const ndc = tmp.clone().project(camera);
        if (ndc.z > 1) continue; // behind the camera
        const sx = ((ndc.x + 1) / 2) * rect.width + rect.left;
        const sy = ((1 - ndc.y) / 2) * rect.height + rect.top;
        // Word stars are many and small: they give way to milestones and the day star nearby.
        const d = Math.hypot(sx - cx, sy - cy) + (wordSet.has(i) ? 14 : 0);
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    };
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
      moved = false;
      interaction.current.down = true;
      hotUntil.current = performance.now() + 2500;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      hotUntil.current = performance.now() + 2500;
      // A real drag (not a tap on a star): the view is no longer where the app put it.
      if (!moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) { moved = true; flight.current.active = false; userMoved.current?.(true); }
      const near = nearest(e.clientX, e.clientY, 22);
      if (near !== -1 && near !== lastNear && "vibrate" in navigator) navigator.vibrate?.(5);
      lastNear = near;
    };
    const onUp = (e: PointerEvent) => {
      interaction.current = { down: false, last: performance.now() };
      hotUntil.current = performance.now() + 2500;
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) {
        const hit = nearest(e.clientX, e.clientY, 34);
        if (hit !== -1) onSelect(hit);
      }
      down = null;
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    const onWheel = () => { flight.current.active = false; hotUntil.current = performance.now() + 2000; interaction.current.last = performance.now(); userMoved.current?.(true); };
    el.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("wheel", onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, camera, milestoneIdx, todayIndex, onSelect, guideIndices, personalIndices, memoryIndices, wordIndices]);

  // --- Frame loop ---------------------------------------------------------
  const fv = useMemo(() => ({ to: new THREE.Vector3(), at: new THREE.Vector3(), dir: new THREE.Vector3(), q: new THREE.Quaternion(), q0: new THREE.Quaternion() }), []);
  const viewOffset = useRef<number | null>(null);
  useFrame((state, dt) => {
    const now = performance.now();
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uScale.value = (size.height * gl.getPixelRatio() * 0.5) / (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)));
    u.uPointCap.value = 22 * gl.getPixelRatio() * 0.5;
    u.uPulse.value += (pulse.current - u.uPulse.value) * Math.min(1, dt * 12);
    const tw = todayWordTarget.current - u.uTodayWord.value;
    u.uTodayWord.value = Math.abs(tw) < 0.002 ? todayWordTarget.current : u.uTodayWord.value + tw * Math.min(1, dt * 3.2);

    // Keep the cluster centred in the strip of screen above the bottom card or
    // panel. When that strip changes (a panel opens or closes) the centre glides
    // there instead of jumping.
    const cam = camera as THREE.PerspectiveCamera;
    const wantOffset = size.height / 2 - (viewport.top + viewport.bottom) / 2;
    const cur = viewOffset.current;
    const next = cur === null ? wantOffset : cur + (wantOffset - cur) * Math.min(1, dt * 4.5);
    if (cur === null || Math.abs(next - cur) > 0.05) {
      viewOffset.current = Math.abs(next - wantOffset) < 0.1 ? wantOffset : next;
      cam.setViewOffset(size.width, size.height, 0, viewOffset.current, size.width, size.height);
      cam.updateProjectionMatrix();
      hotUntil.current = Math.max(hotUntil.current, now + 150);
    }

    const m = Math.min(1, (now - morph.current.start) / morph.current.duration);
    u.uMix.value = m < 1 ? 1 - Math.pow(1 - m, 3) : 1;
    if (m < 1 || flight.current.active || pulse.current > 0.01) hotUntil.current = Math.max(hotUntil.current, now + 300);

    const r = reveal.current;
    if (r.duration > 0) {
      const k = Math.min(1, Math.max(0, (now - r.start) / r.duration));
      const eased = k * k * (3 - 2 * k); // smooth in and out
      u.uReveal.value = r.from + (r.to - r.from) * eased;
      if (!r.flareAt && u.uReveal.value >= todayIndex) r.flareAt = now; // the wave reaches Today
      if (k < 1) hotUntil.current = Math.max(hotUntil.current, now + 200);
      else { u.uBloomWidth.value = 1; u.uReveal.value = todayIndex; r.duration = 0; }
    }
    u.uFlare.value = r.flareAt ? Math.exp(-(now - r.flareAt) / 900) : 0;
    const sw = sweepRef.current;
    if (sw) {
      const e = now - sw.start;
      const k = Math.min(1, Math.max(0, e / sw.ms));
      (u.uSweep.value as THREE.Vector2).set(sw.from, sw.to);
      u.uSweepWave.value = sw.from + (sw.to - sw.from + 20) * k;
      // Fade in quickly, hold for 2 s after the wave reaches the end, then fade out.
      const hold = sw.ms + 2000;
      u.uSweepOn.value = e < 300 ? e / 300 : e < hold ? 1 : Math.max(0, 1 - (e - hold) / sw.fadeMs);
      if (e > hold + sw.fadeMs) { sweepRef.current = null; u.uSweepOn.value = 0; }
      hotUntil.current = Math.max(hotUntil.current, now + 200);
    }
    if (u.uFlare.value > 0.01) hotUntil.current = Math.max(hotUntil.current, now + 200);

    // The Melody: one shared breath, 92–100% brightness over 6 seconds.
    // It yields to the voice while a blessing plays, and is faint under Reduce Motion.
    const breathTarget = !breathing ? 0 : reducedMotion ? 0.25 : 1;
    breathAmp.current += (breathTarget - breathAmp.current) * Math.min(1, dt * 1.5);
    const t = state.clock.elapsedTime;
    u.uBreath.value = 1 - 0.08 * breathAmp.current * (0.5 - 0.5 * Math.cos((t * Math.PI * 2) / 6));
    breathShared.current = u.uBreath.value;

    u.uOpacity.value += (1 - u.uOpacity.value) * Math.min(1, dt * 3); // quiet fade-in

    // The Bassline: ~2 minutes per turn, easing to a stop while touched and
    // resuming 4 s after the last touch; plus a slow sway for parallax.
    const idle = !interaction.current.down && now - interaction.current.last > 4000;
    const driftOn = autoRotate.current && mode.current === "whole" && idle && !flight.current.active && !reducedMotion;
    const d = drift.current;
    d.amount += ((driftOn ? 1 : 0) - d.amount) * Math.min(1, dt * 0.6);
    d.clock += 2 * dt * d.amount; // sway at twice the original pace
    group.current.rotation.y += 0.05 * d.amount * dt;
    group.current.rotation.x = 0.035 * Math.sin((d.clock * Math.PI * 2) / 47);
    group.current.rotation.z = 0.02 * Math.sin((d.clock * Math.PI * 2) / 61);
    group.current.updateMatrixWorld();

    const fl = flight.current;
    if (fl.active && controls.current) {
      const k = Math.min(1, Math.max(0, (now - fl.start) / fl.duration));
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // ease in-out
      fv.to.copy(fl.toLocal).applyMatrix4(group.current.matrixWorld);
      fv.at.copy(fl.fromTarget).lerp(fv.to, e);
      fv.q.setFromUnitVectors(fl.fromDir, fl.toDir);
      fv.dir.copy(fl.fromDir).applyQuaternion(fv.q0.identity().slerp(fv.q, e));
      const dist = Math.exp(Math.log(fl.fromDist) + (Math.log(fl.toDist) - Math.log(fl.fromDist)) * e);
      camera.position.copy(fv.at).addScaledVector(fv.dir, dist);
      controls.current.target.copy(fv.at);
      camera.lookAt(fv.at);
      controls.current.update();
      if (k >= 1) {
        fl.active = false;
        // The free band changed while gliding (a sheet settled, the screen resized): finish at the right zoom.
        if (mode.current === "whole" && Math.abs(fl.toDist - lifetimeRef.current) > 0.01 * lifetimeRef.current) {
          startFlight(ORIGIN, camera.position.clone().sub(controls.current.target), lifetimeRef.current, 700);
        }
      }
    } else if (mode.current === "star" && controls.current && !interaction.current.down) {
      // Parked on a star: if the cluster is still settling, carry the camera with it.
      fv.to.copy(fl.toLocal).applyMatrix4(group.current.matrixWorld);
      fv.dir.copy(fv.to).sub(controls.current.target);
      if (fv.dir.lengthSq() > 1e-10) {
        camera.position.add(fv.dir);
        controls.current.target.copy(fv.to);
        controls.current.update();
      }
    }
  });

  // Test hook: exposes the camera only when the hidden "chronos-grace:debug" flag is set.
  useEffect(() => {
    try {
      if (localStorage.getItem("chronos-grace:debug")) (window as unknown as { __chronos: unknown }).__chronos = { camera, viewOffset };
    } catch { /* storage unavailable */ }
  }, [camera]);

  // Battery: render at full rate only while something is happening; ~30 fps for idle drift and breath.
  // While another tab is open the sky is a still, blurred backdrop: render nothing at all.
  const invalidate = useThree((st) => st.invalidate);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  useEffect(() => {
    let raf = 0, last = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (pausedRef.current) return;
      if (ts < hotUntil.current || ts - last >= 32) { last = ts; invalidate(); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [invalidate]);
  useEffect(() => { if (!paused) hotUntil.current = performance.now() + 600; }, [paused]);

  return (
    <>
      <OrbitControls
        ref={controls}
        enablePan={false}
        enableDamping
        dampingFactor={0.06}
        rotateSpeed={0.55}
        zoomSpeed={0.7}
        minDistance={0.25}
        maxDistance={Math.max(9, lifetimeDist * 1.6)}
      />
      <group ref={group}>
        <points geometry={geom} material={material} frustumCulled={false} />
        <GuideStars indices={guideIndices} todayIndex={todayIndex} selectedIndex={selectedIndex} breath={breathShared} light={light} tint={light ? INK_TINT : undefined} />
        {futurePersonal.length > 0 && (
          <GuideStars indices={futurePersonal} todayIndex={todayIndex} selectedIndex={selectedIndex} breath={breathShared} tint={light ? ROSE_INK : ROSE_GOLD} scale={1.7} orb light={light} />
        )}
        {!light && <CoreGlow radius={clusterRadius} />}
      </group>
    </>
  );
}

/**
 * Upcoming milestones as distant guiding stars: brilliant cyan points with a
 * diffraction sparkle, hanging in the void in the direction where that day's
 * star will be born. They drift inward as the day approaches.
 */
const CYAN_TINT: [number, number, number] = [0.62, 0.95, 0.88];   // the pale cyan-green of a guiding star
const ROSE_GOLD: [number, number, number] = [1.0, 0.6, 0.5];   // a day that matters
const INK_TINT: [number, number, number] = [0.07, 0.07, 0.08];   // light sky: guiding stars in ink
const ROSE_INK: [number, number, number] = [0.76, 0.4, 0.33];   // light sky: a day that matters

function GuideStars({ indices, todayIndex, selectedIndex, breath, tint = CYAN_TINT, scale = 1, whiteCore = 1, halo = 0.45, orb = false, light = false }: {
  indices: number[]; todayIndex: number; selectedIndex: number; breath: MutableRefObject<number>;
  tint?: [number, number, number]; scale?: number;
  /** How white the centre burns (1 = pure white). */
  whiteCore?: number;
  /** Strength of the coloured glow around it. */
  halo?: number;
  /** Draw as a rose-gold orb with a ring (days that matter), at least ~34 px across. */
  orb?: boolean;
  /** Light Home test: crisp ink shapes on a white sky. */
  light?: boolean;
}) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: light ? THREE.NormalBlending : THREE.AdditiveBlending,
        uniforms: { uLight: { value: light ? 1 : 0 }, uTime: { value: 0 }, uOpacity: { value: 0 }, uScale: { value: 800 }, uSelected: { value: -1 }, uBreath: { value: 1 }, uCap: { value: 200 }, uTint: { value: new THREE.Vector3(...tint) }, uWhite: { value: whiteCore }, uHalo: { value: halo }, uOrb: { value: orb ? 1 : 0 }, uMinPx: { value: 2 } },
        vertexShader: /* glsl */ `
          uniform float uTime; uniform float uScale; uniform float uSelected; uniform float uBreath; uniform float uCap; uniform float uMinPx;
          attribute float aId; attribute float aSize;
          varying float vSel;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vSel = 1.0 - step(0.5, abs(aId - uSelected));
            float s = aSize * (0.95 + 0.05 * clamp((uBreath - 0.92) / 0.08, 0.0, 1.0)) * (1.0 + vSel * 0.5);
            // Up close the sparkle stays a crisp star instead of swelling into a disc.
            gl_PointSize = clamp(s * uScale / -mv.z, uMinPx * (1.0 + vSel * 0.4), uCap);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uOpacity; uniform float uTime; uniform vec3 uTint; uniform float uWhite; uniform float uHalo; uniform float uOrb; uniform float uLight; varying float vSel;
          void main() {
            vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0; if (d > 1.0) discard;
            if (uLight > 0.5) {
              // Light sky: a crisp four-point star with fine rays; a day that matters adds a thin ring that beats slowly.
              float sx = abs(c.x) * 2.0, sy = abs(c.y) * 2.0;
              float star = 1.0 - smoothstep(0.5, 0.58, sqrt(sx) + sqrt(sy));
              float rays = ((1.0 - smoothstep(0.008, 0.02, sy)) + (1.0 - smoothstep(0.008, 0.02, sx))) * (1.0 - smoothstep(0.15, 0.6, d)) * 0.7;
              float a = max(star, rays);
              if (uOrb > 0.5) {
                float beat = 0.85 + 0.15 * sin(uTime * 1.6);
                a = max(1.0 - smoothstep(0.42, 0.5, sqrt(sx) + sqrt(sy)), exp(-pow((d - 0.66) / 0.03, 2.0)) * 0.8 * beat);
              }
              gl_FragColor = vec4(uTint, clamp(a, 0.0, 1.0) * uOpacity);
              return;
            }
            float core = exp(-d * d * 90.0);
            float halo = exp(-d * 5.5) * uHalo;
            float spikes = exp(-abs(c.y) * 140.0) * exp(-abs(c.x) * 3.2) + exp(-abs(c.x) * 140.0) * exp(-abs(c.y) * 3.2);
            vec3 tint = uTint;
            vec3 col = mix(tint, vec3(1.0), core * uWhite) * (core * 1.6 + halo) + tint * spikes * 0.9;
            float a = (core + halo + spikes * 0.8) * (1.0 - d * 0.6);
            if (uOrb > 0.5) {
              // A day that matters: a white-hot centre in a wide rose-gold glow, a soft ring, and a slow heartbeat.
              float beat = 0.9 + 0.1 * sin(uTime * 1.6);
              float c2 = exp(-d * d * 160.0);
              float glow = (exp(-d * d * 5.0) * 0.95 + exp(-d * 2.2) * 0.25) * beat;
              float ring = exp(-pow((d - 0.62) / 0.035, 2.0)) * 0.55;
              float sp = spikes * 0.55;
              col = vec3(1.0, 0.97, 0.94) * c2 * 1.8 + uTint * (glow + ring + sp);
              a = clamp(c2 + glow + ring + sp, 0.0, 1.0) * (1.0 - smoothstep(0.85, 1.0, d));
            }
            gl_FragColor = vec4(col, a * uOpacity);
          }`,
      }),
    [],
  );
  const geom = useMemo(() => {
    const pos = new Float32Array(indices.length * 3);
    const id = new Float32Array(indices.length);
    const size = new Float32Array(indices.length);
    indices.forEach((dayIdx, k) => {
      guidePosition(dayIdx, todayIndex, pos, k * 3);
      id[k] = dayIdx;
      size[k] = (k === 0 ? 1.0 : 0.7) * scale * Math.min(1, Math.max(0.4, starRadius(Math.max(todayIndex, 400)))); // the nearest milestone shines brightest
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aId", new THREE.BufferAttribute(id, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
    return g;
  }, [indices, todayIndex, scale]);
  const { size: viewSize, camera, gl } = useThree();
  useFrame((s, dt) => {
    const u = material.uniforms;
    u.uTime.value = s.clock.elapsedTime;
    u.uOpacity.value += (1 - u.uOpacity.value) * Math.min(1, dt * 2);
    u.uScale.value = (viewSize.height * gl.getPixelRatio() * 0.5) / (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)));
    u.uCap.value = 200 * gl.getPixelRatio() * 0.5;
    u.uMinPx.value = orb ? 34 * gl.getPixelRatio() : 2;
    u.uSelected.value = selectedIndex;
    u.uBreath.value = breath.current;
  });
  return <points geometry={geom} material={material} frustumCulled={false} />;
}

/** Warm light pooled at the cluster's core, where the earliest days live. */
function CoreGlow({ radius }: { radius: number }) {
  const material = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: (() => {
          const c = document.createElement("canvas");
          c.width = c.height = 256;
          const ctx = c.getContext("2d")!;
          const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
          const tint = "245,150,70"; // copper, the colour of the earliest days at the core
          g.addColorStop(0, "rgba(255,244,230,0.85)");
          g.addColorStop(0.18, `rgba(${tint},0.38)`);
          g.addColorStop(0.5, `rgba(${tint},0.08)`);
          g.addColorStop(1, `rgba(${tint},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 256, 256);
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return t;
        })(),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0,
      }),
    [],
  );
  useFrame((_, dt) => { material.opacity += (0.55 - material.opacity) * Math.min(1, dt * 2); });
  const s = radius * 1.1;
  return <sprite material={material} scale={[s, s, s]} />;
}
