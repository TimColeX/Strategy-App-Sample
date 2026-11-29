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
}

export interface SceneProps {
  total: number;
  todayIndex: number; // -1 while onboarding
  milestones: Milestone[];
  inclusive: boolean;
  selectedIndex: number;
  /** Upcoming milestone day indices, drawn as distant guiding stars. */
  guideIndices: number[];
  /** Star colour concept. */
  palette: Palette;
  /** Length of the bloom ripple; 0 = no ripple (quiet fade-in). */
  revealDurationMs: number;
  /** False while a blessing plays: the voice drives the glow instead of the breath. */
  breathing: boolean;
  /** Honour the OS "Reduce Motion" setting: no drift, sway or ripple, faint breath. */
  reducedMotion: boolean;
  pulse: MutableRefObject<number>;
  /** Free screen band (px from top) not covered by UI; the object is framed inside it. */
  viewport: { top: number; bottom: number };
  handle: MutableRefObject<SceneHandle | null>;
  onSelect: (index: number) => void;
}

const FOV = 45;
/** Direction the whole-life camera looks from: slightly above the cluster. */
const VIEW_DIR: [number, number, number] = [0.05, 0.22, 1];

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

/** Star colour concepts (preview): 0 = golden cluster, 1 = starlight mix, 2 = colours of a life. */
export type Palette = 0 | 1 | 2;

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
  total, todayIndex, milestones, inclusive, selectedIndex, guideIndices, palette, revealDurationMs,
  pulse, viewport, handle, onSelect, breathing, reducedMotion,
}: SceneProps) {
  const { camera, gl, size } = useThree();
  const clusterRadius = starRadius(Math.max(todayIndex, 400));
  const lifetimeDist = fitDistance(clusterRadius * 1.4, viewport.bottom - viewport.top, size.width, size.height) * 0.9;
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
          uOpacity: { value: 0 }, uBreath: { value: 1 }, uBloomWidth: { value: 1 }, uFlare: { value: 0 }, uPointCap: { value: 22 }, uPalette: { value: 0 },
        },
      }),
    [],
  );

  // --- Onboarding formation: scattered → cluster ---------------------------
  const morph = useRef({ start: performance.now(), duration: 3800 });
  const guideBuf = useMemo(() => new Float32Array(3), []);
  /** Position used for picking/focus: guiding stars hang out in the void, not at their layout slot. */
  const pickPos = (i: number, out: THREE.Vector3) => {
    if (i > todayIndex && guideIndices.includes(i)) {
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
      // Returning user: start already framed, no fly-in.
      snapped.current = true;
      camera.position.copy(new THREE.Vector3(...VIEW_DIR).normalize().multiplyScalar(lifetimeRef.current));
      camera.lookAt(0, 0, 0);
    } else if (todayIndex >= 0) {
      // Fly in from the far onboarding vantage to the lifetime view.
      focusState.current = { active: true, dir: new THREE.Vector3(...VIEW_DIR).normalize(), dist: lifetimeRef.current, speed: 1.6, target: new THREE.Vector3() };
    }
  }, [todayIndex, material]);

  useEffect(() => { material.uniforms.uSelected.value = selectedIndex; }, [selectedIndex, material]);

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
      autoRotate.current = !macro;
      if (!macro) {
        focusState.current = { active: true, dir: new THREE.Vector3(...VIEW_DIR).normalize(), dist: lifetimeRef.current, speed: 2.2, target: new THREE.Vector3() };
        return;
      }
      // Fly through the field and hover just outside the chosen star, looking at it.
      const p = pickPos(index, new THREE.Vector3()).applyMatrix4(group.current.matrixWorld);
      const dir = new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(0.7).add(new THREE.Vector3(0, 1, 0)).normalize();
      const r = Math.max(clusterRadius, 0.2);
      // A guiding star sits out in the void: stand a little further back.
      const dist = index > todayIndex ? 0.45 * Math.max(0.35, r) + 0.1 : 0.6 * r + 0.15;
      focusState.current = { active: true, dir, dist, speed: 2.2, target: p.clone() };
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
      let best = -1, bestD = radius;
      const candidates = todayIndex >= 0 ? [...milestoneIdx.filter((i) => i < todayIndex), ...guideIndices, todayIndex] : [];
      for (const i of candidates) {
        pickPos(i, tmp).applyMatrix4(group.current.matrixWorld);
        const ndc = tmp.clone().project(camera);
        if (ndc.z > 1) continue; // behind the camera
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
  }, [gl, camera, milestoneIdx, todayIndex, onSelect, guideIndices]);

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

    u.uOpacity.value += (1 - u.uOpacity.value) * Math.min(1, dt * 3); // quiet fade-in
    u.uPalette.value = palette;

    // The Bassline: ~4 minutes per turn, easing to a stop while touched and
    // resuming 4 s after the last touch; plus a very slow sway for parallax.
    const idle = !interaction.current.down && now - interaction.current.last > 4000;
    const driftOn = autoRotate.current && idle && !focusState.current.active && !reducedMotion;
    drift.current.speed += ((driftOn ? 0.025 : 0) - drift.current.speed) * Math.min(1, dt * 0.6);
    drift.current.sway += ((driftOn ? 1 : 0) - drift.current.sway) * Math.min(1, dt * 0.4);
    group.current.rotation.y += drift.current.speed * dt;
    group.current.rotation.x = 0.035 * drift.current.sway * Math.sin((t * Math.PI * 2) / 47);
    group.current.rotation.z = 0.02 * drift.current.sway * Math.sin((t * Math.PI * 2) / 61);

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
        minDistance={0.25}
        maxDistance={Math.max(9, lifetimeDist * 1.6)}
      />
      <group ref={group}>
        <points geometry={geom} material={material} frustumCulled={false} />
        <GuideStars indices={guideIndices} todayIndex={todayIndex} selectedIndex={selectedIndex} breath={breathShared} />
        <CoreGlow radius={clusterRadius} palette={palette} />
      </group>
    </>
  );
}

/**
 * Upcoming milestones as distant guiding stars: brilliant cyan points with a
 * diffraction sparkle, hanging in the void in the direction where that day's
 * star will be born. They drift inward as the day approaches.
 */
function GuideStars({ indices, todayIndex, selectedIndex, breath }: { indices: number[]; todayIndex: number; selectedIndex: number; breath: MutableRefObject<number> }) {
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
    u.uOpacity.value += (1 - u.uOpacity.value) * Math.min(1, dt * 2);
    u.uScale.value = (viewSize.height * gl.getPixelRatio() * 0.5) / (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)));
    u.uSelected.value = selectedIndex;
    u.uBreath.value = breath.current;
  });
  return <points geometry={geom} material={material} frustumCulled={false} />;
}

/** Warm light pooled at the cluster's core, where the earliest days live. */
function CoreGlow({ radius, palette }: { radius: number; palette: Palette }) {
  const material = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: (() => {
          const c = document.createElement("canvas");
          c.width = c.height = 256;
          const ctx = c.getContext("2d")!;
          const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
          // Copper-gold for the golden and life-colour concepts; rose-violet for starlight.
          const tint = palette === 1 ? "200,120,255" : "245,150,70";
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
    [palette],
  );
  useFrame((_, dt) => { material.opacity += (0.55 - material.opacity) * Math.min(1, dt * 2); });
  const s = radius * 1.1;
  return <sprite material={material} scale={[s, s, s]} />;
}
