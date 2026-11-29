import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

interface Props {
  visible: boolean;
  ageYears: number;
  month: number; // 1-12
  day: number;
  dayOfYear: number; // 0-based
  locked: boolean; // previewing a milestone: rings align
}

const GOLD = new THREE.Color("#F5B041");
const STAR = new THREE.Color("#FFF8E7");
const SLATE = new THREE.Color("#334155");

interface RingSpec {
  radius: number;
  tube: number;
  ticks: number;
  lit: number; // ticks fully lived
  bead: number; // 0..1 around the ring
  tilt: [number, number];
  speed: number;
}

/**
 * Three nested gyroscopic rings — decades (outer), months (middle), days of the
 * year (inner). They counter-rotate at rest; when `locked`, they straighten and
 * spin so each ring's bead points straight up, aligned on one ray.
 */
export function Armillary({ visible, ageYears, month, day, dayOfYear, locked }: Props) {
  const root = useRef<THREE.Group>(null!);
  const opacity = useRef(0);

  const rings: RingSpec[] = useMemo(
    () => [
      { radius: 1.42, tube: 0.018, ticks: 9, lit: Math.floor(ageYears / 10), bead: Math.min(ageYears, 90) / 90, tilt: [0.5, 0.2], speed: 0.07 },
      { radius: 1.05, tube: 0.015, ticks: 12, lit: month - 1, bead: (month - 1 + (day - 1) / 31) / 12, tilt: [-0.35, -0.45], speed: -0.11 },
      { radius: 0.7, tube: 0.012, ticks: 365, lit: dayOfYear, bead: dayOfYear / 365, tilt: [0.2, 0.6], speed: 0.16 },
    ],
    [ageYears, month, day, dayOfYear],
  );

  const ringGroups = useRef<THREE.Group[]>([]);
  const spins = useRef([0, 1.3, 2.4]);

  const metal = useMemo(
    () => new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.9, roughness: 0.28, emissive: GOLD, emissiveIntensity: 0.12, transparent: true }),
    [],
  );
  const glass = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#9fb4d4", metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.12 }),
    [],
  );
  const beadMat = useMemo(() => new THREE.MeshBasicMaterial({ color: STAR, transparent: true }), []);

  useFrame((_, dt) => {
    opacity.current += ((visible ? 1 : 0) - opacity.current) * Math.min(1, dt * 3);
    root.current.visible = opacity.current > 0.01;
    metal.opacity = opacity.current;
    glass.opacity = 0.12 * opacity.current;
    beadMat.opacity = opacity.current;
    const k = Math.min(1, dt * 2.2);
    rings.forEach((r, i) => {
      const g = ringGroups.current[i];
      if (!g) return;
      if (locked) {
        // Spin so the bead sits at the top (angle π/2), straighten the tilt.
        const target = Math.PI / 2 - r.bead * Math.PI * 2;
        let d = target - spins.current[i];
        d = Math.atan2(Math.sin(d), Math.cos(d));
        spins.current[i] += d * k;
        g.rotation.x += (0 - g.rotation.x) * k;
        g.rotation.y += (0 - g.rotation.y) * k;
      } else {
        spins.current[i] += r.speed * dt;
        g.rotation.x += (r.tilt[0] - g.rotation.x) * k;
        g.rotation.y += (r.tilt[1] - g.rotation.y) * k;
      }
      g.rotation.z = spins.current[i];
    });
  });

  return (
    <group ref={root}>
      {rings.map((r, i) => (
        <group key={i} ref={(el) => { if (el) ringGroups.current[i] = el; }}>
          <mesh material={metal}>
            <torusGeometry args={[r.radius, r.tube, 16, 220]} />
          </mesh>
          <mesh material={glass}>
            <torusGeometry args={[r.radius, r.tube * 4, 8, 120]} />
          </mesh>
          <Ticks ring={r} opacity={opacity} />
          <mesh material={beadMat} position={[Math.cos(r.bead * Math.PI * 2) * r.radius, Math.sin(r.bead * Math.PI * 2) * r.radius, 0]}>
            <sphereGeometry args={[r.tube * 3.2, 20, 20]} />
          </mesh>
        </group>
      ))}
      <mesh material={beadMat}>
        <sphereGeometry args={[0.07, 24, 24]} />
      </mesh>
    </group>
  );
}

function Ticks({ ring, opacity }: { ring: RingSpec; opacity: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, vertexColors: false }), []);
  const small = ring.ticks > 50;
  useLayoutEffect(() => {
    {
      const m = ref.current;
      const o = new THREE.Object3D();
      for (let i = 0; i < ring.ticks; i++) {
        const a = (i / ring.ticks) * Math.PI * 2;
        o.position.set(Math.cos(a) * ring.radius, Math.sin(a) * ring.radius, 0);
        o.rotation.set(0, 0, a);
        o.scale.setScalar(1);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, i < ring.lit ? GOLD : i === ring.lit ? STAR : SLATE);
      }
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }, [ring]);
  useFrame(() => { mat.opacity = opacity.current * (small ? 0.8 : 1); });
  return (
    <instancedMesh ref={ref} args={[undefined, mat, ring.ticks]}>
      <boxGeometry args={small ? [0.035, 0.006, 0.006] : [0.09, 0.016, 0.016]} />
    </instancedMesh>
  );
}
