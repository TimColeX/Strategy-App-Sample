import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { MutableRefObject, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { fragmentShader, vertexShader } from "./shaders";
import { guidePosition, layoutFor, starRadius } from "./layouts";
import { Armillary } from "./Armillary";
import type { Geometry } from "../lib/storage";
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
}

export interface SceneProps {
  total: number;
  todayIndex: number; // -1 while onboarding
  milestones: Milestone[];
  inclusive: boolean;
  geometry: Geometry;
  selectedIndex: number;
  showFuture: boolean;
  nextMilestoneIndex: number;
  /** Upcoming milestone day indices drawn as distant nebulae (starfield mode). */
  nebulaIndices: number[];
  /** Length of the bloom ripple; 0 = no ripple (quiet fade-in). */
  revealDurationMs: number;
  /** False while a blessing plays: the voice drives the glow instead of the breath. */
  breathing: boolean;
  /** Honour the OS "Reduce Motion" setting: no drift, sway or ripple, faint breath. */
  reducedMotion: boolean;
  pulse: MutableRefObject<number>;
  gyro: boolean;
  armillaryDates: { ageYears: number; month: number; day: number; dayOfYear: number; locked: boolean };
  /** Free screen band (px from top) not covered by UI; the object is framed inside it. */
  viewport: { top: number; bottom: number };
  handle: MutableRefObject<SceneHandle | null>;
  onSelect: (index: number) => void;
}

const FOV = 45;
const RADIUS: Record<Geometry, number> = { expanding_starfield: 1.2, constellation_sphere: 1.2, orbital_armillary: 1.45, golden_helix: 1.3 };
/** Direction the lifetime camera looks from: the starfield is viewed from above its disc. */
const VIEW_DIR: Record<Geometry, [number, number, number]> = {
  expanding_starfield: [0.05, 0.22, 1], constellation_sphere: [0.15, 0.55, 1], orbital_armillary: [0, 0.35, 1], golden_helix: [0, 0.35, 1],
};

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
      dpr={[1, 2]}
      camera={{ position: [0, 4, 14], fov: FOV, near: 0.05, far: 200 }}
      gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0, touchAction: "none" }}
    >
      <ViewOffset viewport={props.viewport} />
      <NebulaBackground />
      <ambientLight intensity={0.35} />
      <pointLight position={[3, 4, 5]} intensity={40} color="#FFF8E7" />
      <pointLight position={[-4, -2, -3]} intensity={15} color="#38BDF8" />
      <Stars radius={60} depth={40} count={2600} factor={1.5} saturation={0} fade speed={0.3} />
      <LifeCloud {...props} />
    </Canvas>
  );
}

/** Shift the render so the object sits in the upper ~65% of the screen, above the bottom sheet. */
function ViewOffset({ viewport }: { viewport: { top: number; bottom: number } }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const center = (viewport.top + viewport.bottom) / 2;
    cam.setViewOffset(size.width, size.height, 0, size.height / 2 - center, size.width, size.height);
    cam.updateProjectionMatrix();
  }, [camera, size, viewport.top, viewport.bottom]);
  return null;
}

/** Opaque obsidian background with a midnight-indigo nebula, drawn into the scene so snapshots match the screen. */
function NebulaBackground() {
  const { scene } = useThree();
  useEffect(() => {
    const W = 384, H = 768;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    // Deep obsidian-to-indigo void.
    const g = ctx.createRadialGradient(W / 2, H * 0.38, 10, W / 2, H * 0.42, H * 0.7);
    g.addColorStop(0, "#111a30");
    g.addColorStop(0.5, "#0b111f");
    g.addColorStop(1, "#06080d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Wispy blue-grey gas: fractal value noise, strongest toward the sides.
    const img = ctx.getImageData(0, 0, W, H);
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
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const nx = x / W, ny = y / H;
        // Domain warp makes the clouds stream like smoke rather than blobs.
        const wx = fbm(nx * 3 + 11, ny * 3) * 1.6;
        const v = fbm(nx * 2.6 + wx, ny * 2.2 + wx * 0.6);
        const side = 0.35 + 0.65 * Math.min(1, Math.abs(nx - 0.5) * 2.4);
        const band = Math.exp(-Math.pow((ny - 0.42) / 0.32, 2));
        const k = Math.pow(Math.max(0, v - 0.5), 1.25) * 3.4 * side * (0.3 + band) * (ny < 0.85 ? 1 : 1 - (ny - 0.85) / 0.15);
        const i = (y * W + x) * 4;
        img.data[i] += 58 * k;
        img.data[i + 1] += 72 * k;
        img.data[i + 2] += 86 * k;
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
  total, todayIndex, milestones, inclusive, geometry, selectedIndex, showFuture: showFutureProp, nextMilestoneIndex: nextProp, nebulaIndices, revealDurationMs,
  pulse, gyro, armillaryDates, viewport, handle, onSelect, breathing, reducedMotion,
}: SceneProps) {
  const { camera, gl, size } = useThree();
  const starfield = geometry === "expanding_starfield";
  // The starfield never shows unlived days; upcoming milestones are nebulae instead.
  const showFuture = starfield ? false : showFutureProp;
  const nextMilestoneIndex = starfield ? -100 : nextProp;
  const frameRadius = starfield
    ? starRadius(Math.max(todayIndex, 400)) * 1.4
    : RADIUS[geometry];
  const lifetimeDist = fitDistance(frameRadius, viewport.bottom - viewport.top, size.width, size.height) * (starfield ? 0.9 : 1);
  const lifetimeRef = useRef(lifetimeDist);
  lifetimeRef.current = lifetimeDist;
  const group = useRef<THREE.Group>(null!);
  const controls = useRef<OrbitControlsImpl>(null!);
  const n = total + 1; // last vertex is the "today" halo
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
    const to = layoutFor(geometry, total);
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

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uMix: { value: 0 }, uTime: { value: 0 }, uPulse: { value: 0 }, uScale: { value: 800 },
          uToday: { value: -1 }, uReveal: { value: -1 }, uSelected: { value: -100 },
          uOpacity: { value: 0 }, uFocusDepth: { value: 0.9 }, uShowFuture: { value: 1 }, uNextMilestone: { value: -100 }, uSizeScale: { value: 1 }, uVariety: { value: 0 }, uBreath: { value: 1 }, uBloomWidth: { value: 1 }, uFlare: { value: 0 }, uPointCap: { value: 22 },
        },
      }),
    [],
  );

  // --- Morphing between layouts -------------------------------------------
  const morph = useRef({ start: performance.now(), duration: 3800 });
  const prevGeometry = useRef(geometry);
  const guideBuf = useMemo(() => new Float32Array(3), []);
  /** Position used for picking/focus: guiding stars hang out in the void, not at their layout slot. */
  const pickPos = (i: number, out: THREE.Vector3) => {
    if (starfield && i > todayIndex && nebulaIndices.includes(i)) {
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

  useEffect(() => {
    if (prevGeometry.current === geometry) return;
    prevGeometry.current = geometry;
    const a = geom.getAttribute("position") as THREE.BufferAttribute;
    const b = geom.getAttribute("aPosB") as THREE.BufferAttribute;
    const t = material.uniforms.uMix.value as number;
    const A = a.array as Float32Array, B = b.array as Float32Array;
    for (let i = 0; i < A.length; i++) A[i] = A[i] + (B[i] - A[i]) * t;
    B.set(layoutFor(geometry, total));
    a.needsUpdate = b.needsUpdate = true;
    material.uniforms.uMix.value = 0;
    morph.current = { start: performance.now(), duration: 1600 };
    focusState.current.active = true;
    focusState.current.dir.set(...VIEW_DIR[geometry]).normalize();
    focusState.current.dist = lifetimeRef.current;
    focusState.current.target.set(0, 0, 0);
    group.current.rotation.set(0, 0, 0);
  }, [geometry, geom, material, total]);

  // Keep the halo vertex glued to today's node.
  useEffect(() => {
    if (todayIndex < 0) return;
    const A = geom.getAttribute("position").array as Float32Array;
    const B = geom.getAttribute("aPosB").array as Float32Array;
    for (const arr of [A, B]) for (let k = 0; k < 3; k++) arr[(n - 1) * 3 + k] = arr[todayIndex * 3 + k];
    geom.getAttribute("position").needsUpdate = geom.getAttribute("aPosB").needsUpdate = true;
  }, [todayIndex, geom, n, geometry]);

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
      // Returning user: start already framed, no fly-in.
      snapped.current = true;
      camera.position.copy(new THREE.Vector3(...VIEW_DIR[geometry]).normalize().multiplyScalar(lifetimeRef.current));
      camera.lookAt(0, 0, 0);
    } else if (todayIndex >= 0) {
      // Fly in from the far onboarding vantage to the lifetime view.
      focusState.current = { active: true, dir: new THREE.Vector3(...VIEW_DIR[geometry]).normalize(), dist: lifetimeRef.current, speed: 1.6, target: new THREE.Vector3() };
    }
  }, [todayIndex, material]);

  useEffect(() => { material.uniforms.uSelected.value = selectedIndex; }, [selectedIndex, material]);
  useEffect(() => { material.uniforms.uNextMilestone.value = nextMilestoneIndex; }, [nextMilestoneIndex, material]);

  // --- Camera focus -------------------------------------------------------
  const focusState = useRef({ active: false, dir: new THREE.Vector3(0, 0, 1), dist: lifetimeDist, speed: 2.4, target: new THREE.Vector3() });
  const autoRotate = useRef(true);
  const breathAmp = useRef(1);
  const breathShared = useRef(1);
  const interaction = useRef({ down: false, last: 0 });
  const drift = useRef({ speed: 0, sway: 0 });
  /** Until when to render at full frame rate (touches, flights, ripples). */
  const hotUntil = useRef(performance.now() + 3000);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  handle.current = {
    focus(index, macro) {
      if (index < 0 || index >= total) return;
      hotUntil.current = performance.now() + 4000;
      const p = pickPos(index, new THREE.Vector3()).applyMatrix4(group.current.matrixWorld);
      const len = Math.max(p.length(), 0.3);
      autoRotate.current = !macro;
      if (starfield) {
        // Fly through the field and hover above the chosen star, looking down at it
        // from just outside the galaxy's rim.
        if (!macro) {
          focusState.current = { active: true, dir: new THREE.Vector3(...VIEW_DIR[geometry]).normalize(), dist: lifetimeRef.current, speed: 2.2, target: new THREE.Vector3() };
          return;
        }
        const out = new THREE.Vector3(p.x, 0, p.z).normalize();
        const dir = out.multiplyScalar(0.7).add(new THREE.Vector3(0, 1, 0)).normalize();
        const r = Math.max(starRadius(Math.max(todayIndex, 400)), 0.2);
        // Future milestones are whole nebulae: stand further back to see the cloud.
        const dist = index > todayIndex ? 0.45 * Math.max(0.35, r) + 0.1 : 0.6 * r + 0.15;
        focusState.current = { active: true, dir, dist, speed: 2.2, target: p.clone() };
        return;
      }
      const dir = geometry === "golden_helix" ? new THREE.Vector3(p.x, p.y * 0.4, p.z).normalize() : p.clone().normalize();
      focusState.current = { active: true, dir, dist: macro ? len + 0.55 : lifetimeRef.current, speed: 2.4, target: new THREE.Vector3() };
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

  // Re-frame the lifetime view when the free band or geometry changes.
  useEffect(() => {
    if (focusState.current.active || camera.position.length() < 2) return;
    focusState.current = { active: true, dir: camera.position.clone().normalize(), dist: lifetimeDist, speed: 2.4, target: new THREE.Vector3() };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lifetimeDist]);

  // --- Tap picking + haptic scrubbing --------------------------------------
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number } | null = null;
    let lastNear = -1;
    const nearest = (cx: number, cy: number, radius: number) => {
      const rect = el.getBoundingClientRect();
      const center = new THREE.Vector3().applyMatrix4(group.current.matrixWorld).project(camera);
      let best = -1, bestD = radius;
      const visible = starfield
        ? [...milestoneIdx.filter((i) => i < todayIndex), ...nebulaIndices]
        : showFuture ? milestoneIdx : milestoneIdx.filter((i) => i < todayIndex || i === nextMilestoneIndex);
      const candidates = todayIndex >= 0 ? [...visible, todayIndex] : [];
      for (const i of candidates) {
        pickPos(i, tmp).applyMatrix4(group.current.matrixWorld);
        const ndc = tmp.clone().project(camera);
        if (ndc.z > center.z + 0.002 && geometry === "constellation_sphere") continue; // far side
        const sx = ((ndc.x + 1) / 2) * rect.width + rect.left;
        const sy = ((1 - ndc.y) / 2) * rect.height + rect.top;
        const d = Math.hypot(sx - cx, sy - cy);
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    };
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
      focusState.current.active = false;
      interaction.current.down = true;
      hotUntil.current = performance.now() + 2500;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      hotUntil.current = performance.now() + 2500;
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
    const onWheel = () => { hotUntil.current = performance.now() + 2000; interaction.current.last = performance.now(); };
    el.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("wheel", onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, camera, milestoneIdx, todayIndex, geometry, onSelect, showFuture, nextMilestoneIndex, nebulaIndices, starfield]);

  // --- Gyroscope parallax (helix) ----------------------------------------
  const tilt = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!gyro) return;
    const h = (e: DeviceOrientationEvent) => {
      tilt.current.x = THREE.MathUtils.clamp(((e.beta ?? 45) - 45) / 90, -0.5, 0.5);
      tilt.current.y = THREE.MathUtils.clamp((e.gamma ?? 0) / 90, -0.5, 0.5);
    };
    window.addEventListener("deviceorientation", h);
    return () => window.removeEventListener("deviceorientation", h);
  }, [gyro]);

  // --- Frame loop ---------------------------------------------------------
  const spherical = useMemo(() => new THREE.Spherical(), []);
  const targetSph = useMemo(() => new THREE.Spherical(), []);
  useFrame((state, dt) => {
    const now = performance.now();
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uScale.value = (size.height * gl.getPixelRatio() * 0.5) / (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)));
    u.uPointCap.value = 22 * gl.getPixelRatio() * 0.5;
    u.uPulse.value += (pulse.current - u.uPulse.value) * Math.min(1, dt * 12);

    const m = Math.min(1, (now - morph.current.start) / morph.current.duration);
    u.uMix.value = m < 1 ? 1 - Math.pow(1 - m, 3) : 1;
    if (m < 1 || focusState.current.active || pulse.current > 0.01) hotUntil.current = Math.max(hotUntil.current, now + 300);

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
    if (u.uFlare.value > 0.01) hotUntil.current = Math.max(hotUntil.current, now + 200);

    // The Melody: one shared breath, 92–100% brightness over 6 seconds.
    // It yields to the voice while a blessing plays, and is faint under Reduce Motion.
    const breathTarget = !breathing ? 0 : reducedMotion ? 0.25 : 1;
    breathAmp.current += (breathTarget - breathAmp.current) * Math.min(1, dt * 1.5);
    const t = state.clock.elapsedTime;
    u.uBreath.value = 1 - 0.08 * breathAmp.current * (0.5 - 0.5 * Math.cos((t * Math.PI * 2) / 6));
    breathShared.current = u.uBreath.value;

    const targetOpacity = geometry === "orbital_armillary" ? 0.35 : 1;
    u.uOpacity.value += (targetOpacity - u.uOpacity.value) * Math.min(1, dt * 3);
    u.uFocusDepth.value = geometry === "golden_helix" ? 0.35 : starfield ? 0.12 : 0.9;
    u.uVariety.value = starfield ? 1 : 0;
    u.uShowFuture.value += ((showFuture ? 1 : 0) - u.uShowFuture.value) * Math.min(1, dt * 2.5);

    // The Bassline: ~4 minutes per turn, easing to a stop while touched and
    // resuming 4 s after the last touch; plus a very slow sway for parallax.
    const idle = !interaction.current.down && now - interaction.current.last > 4000;
    const driftOn = autoRotate.current && idle && !focusState.current.active && !reducedMotion;
    drift.current.speed += ((driftOn ? 0.025 : 0) - drift.current.speed) * Math.min(1, dt * 0.6);
    drift.current.sway += ((driftOn ? 1 : 0) - drift.current.sway) * Math.min(1, dt * 0.4);
    group.current.rotation.y += drift.current.speed * dt;
    if (!(gyro && geometry === "golden_helix")) {
      group.current.rotation.x = 0.035 * drift.current.sway * Math.sin((t * Math.PI * 2) / 47);
      group.current.rotation.z = 0.02 * drift.current.sway * Math.sin((t * Math.PI * 2) / 61);
    }
    if (gyro && geometry === "golden_helix") {
      group.current.rotation.x += (tilt.current.x * 0.25 - group.current.rotation.x) * dt * 3;
      group.current.rotation.z += (-tilt.current.y * 0.25 - group.current.rotation.z) * dt * 3;
    }

    const f = focusState.current;
    if (f.active && controls.current) {
      const ctr = controls.current.target;
      const tk = Math.min(1, dt * f.speed);
      ctr.lerp(f.target, tk);
      spherical.setFromVector3(tmp.copy(camera.position).sub(ctr));
      targetSph.setFromVector3(tmp.copy(f.dir).multiplyScalar(f.dist));
      let dTheta = targetSph.theta - spherical.theta;
      if (dTheta > Math.PI) dTheta -= Math.PI * 2;
      if (dTheta < -Math.PI) dTheta += Math.PI * 2;
      const k = Math.min(1, dt * f.speed);
      spherical.theta += dTheta * k;
      spherical.phi += (targetSph.phi - spherical.phi) * k;
      spherical.radius += (targetSph.radius - spherical.radius) * k;
      camera.position.setFromSpherical(spherical).add(ctr);
      camera.lookAt(ctr);
      controls.current.update();
      if (Math.abs(dTheta) < 0.002 && Math.abs(targetSph.phi - spherical.phi) < 0.002 && Math.abs(targetSph.radius - spherical.radius) < 0.003 && ctr.distanceTo(f.target) < 0.002) f.active = false;
    }
  });

  // Battery: render at full rate only while something is happening; ~30 fps for idle drift and breath.
  const invalidate = useThree((st) => st.invalidate);
  useEffect(() => {
    let raf = 0, last = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      if (ts < hotUntil.current || ts - last >= 32) { last = ts; invalidate(); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [invalidate]);

  return (
    <>
      <OrbitControls
        ref={controls}
        enablePan={false}
        enableDamping
        dampingFactor={0.06}
        rotateSpeed={0.55}
        zoomSpeed={0.7}
        minDistance={starfield ? 0.25 : 1.15}
        maxDistance={Math.max(9, lifetimeDist * 1.6)}
      />
      <group ref={group}>
        <points geometry={geom} material={material} frustumCulled={false} />
        <GuideStars visible={starfield} indices={nebulaIndices} todayIndex={todayIndex} selectedIndex={selectedIndex} breath={breathShared} />
        <CoreGlow visible={starfield} radius={starRadius(Math.max(todayIndex, 400))} />
      </group>
      <Armillary visible={geometry === "orbital_armillary"} {...armillaryDates} />
      <HelixPlane visible={geometry === "golden_helix"} />
    </>
  );
}

function HelixPlane({ visible }: { visible: boolean }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: `uniform float uOpacity; uniform float uTime; varying vec2 vUv;
          void main(){ float d = length(vUv - 0.5) * 2.0; if (d > 1.0) discard;
            float ring = smoothstep(0.02, 0.0, abs(fract(d * 6.0 - uTime * 0.05) - 0.5) - 0.47);
            vec3 col = mix(vec3(0.961,0.690,0.255) * 0.35, vec3(0.03,0.04,0.07), smoothstep(0.0, 0.9, d));
            gl_FragColor = vec4(col + ring * 0.05, (1.0 - d) * 0.9 * uOpacity); }`,
      }),
    [],
  );
  useFrame((s, dt) => {
    material.uniforms.uTime.value = s.clock.elapsedTime;
    material.uniforms.uOpacity.value += ((visible ? 1 : 0) - material.uniforms.uOpacity.value) * Math.min(1, dt * 3);
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.2, 0]} material={material}>
      <planeGeometry args={[4.2, 4.2]} />
    </mesh>
  );
}

/**
 * Upcoming milestones as distant guiding stars: brilliant cyan points with a
 * diffraction sparkle, hanging in the void in the direction where that day's
 * star will be born. They drift inward as the day approaches.
 */
function GuideStars({ visible, indices, todayIndex, selectedIndex, breath }: { visible: boolean; indices: number[]; todayIndex: number; selectedIndex: number; breath: MutableRefObject<number> }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uScale: { value: 800 }, uSelected: { value: -1 }, uBreath: { value: 1 } },
        vertexShader: /* glsl */ `
          uniform float uTime; uniform float uScale; uniform float uSelected; uniform float uBreath;
          attribute float aId; attribute float aSize;
          varying float vSel;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vSel = 1.0 - step(0.5, abs(aId - uSelected));
            float s = aSize * (0.95 + 0.05 * clamp((uBreath - 0.92) / 0.08, 0.0, 1.0)) * (1.0 + vSel * 0.5);
            gl_PointSize = max(2.0, s * uScale / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uOpacity; uniform float uTime; varying float vSel;
          void main() {
            vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0; if (d > 1.0) discard;
            float core = exp(-d * d * 90.0);
            float halo = exp(-d * 5.5) * 0.45;
            float spikes = exp(-abs(c.y) * 140.0) * exp(-abs(c.x) * 3.2) + exp(-abs(c.x) * 140.0) * exp(-abs(c.y) * 3.2);
            vec3 tint = vec3(0.62, 0.95, 0.88);   // the pale cyan-green of a guiding star
            vec3 col = mix(tint, vec3(1.0), core) * (core * 1.6 + halo) + tint * spikes * 0.9;
            gl_FragColor = vec4(col, (core + halo + spikes * 0.8) * (1.0 - d * 0.6) * uOpacity);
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
      size[k] = (k === 0 ? 1.0 : 0.7) * Math.min(1, Math.max(0.4, starRadius(Math.max(todayIndex, 400)))); // the nearest milestone shines brightest
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aId", new THREE.BufferAttribute(id, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
    return g;
  }, [indices, todayIndex]);
  const { size: viewSize, camera, gl } = useThree();
  useFrame((s, dt) => {
    const u = material.uniforms;
    u.uTime.value = s.clock.elapsedTime;
    u.uOpacity.value += ((visible ? 1 : 0) - u.uOpacity.value) * Math.min(1, dt * 2);
    u.uScale.value = (viewSize.height * gl.getPixelRatio() * 0.5) / (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)));
    u.uSelected.value = selectedIndex;
    u.uBreath.value = breath.current;
  });
  return <points geometry={geom} material={material} frustumCulled={false} />;
}

/** Warm light pooled at the galaxy's core, where the earliest days live. */
function CoreGlow({ visible, radius }: { visible: boolean; radius: number }) {
  const material = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: (() => {
          const c = document.createElement("canvas");
          c.width = c.height = 256;
          const ctx = c.getContext("2d")!;
          const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
          g.addColorStop(0, "rgba(255,244,220,0.85)");
          g.addColorStop(0.18, "rgba(245,176,65,0.38)");
          g.addColorStop(0.5, "rgba(245,176,65,0.08)");
          g.addColorStop(1, "rgba(245,176,65,0)");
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
  useFrame((_, dt) => { material.opacity += ((visible ? 0.55 : 0) - material.opacity) * Math.min(1, dt * 2); });
  const s = radius * 1.1;
  return <sprite material={material} scale={[s, s, s]} />;
}
