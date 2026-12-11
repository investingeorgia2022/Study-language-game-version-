// 3D tree of Hebrew roots: every explored root family is a branch, its words are the leaves.
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useMemo, useRef, type MutableRefObject } from "react";
import { Quaternion, Vector3, type Group } from "three";
import { rootLabel, type RootFamily } from "@/lib/hebrew";

const UP = new Vector3(0, 1, 0);

function Branch({
  family,
  index,
  grown,
  active,
  onSelect,
  labelRefs,
}: {
  family: RootFamily;
  index: number;
  grown: boolean;
  active: boolean;
  onSelect: () => void;
  labelRefs: MutableRefObject<Record<string, HTMLDivElement | null>>;
}) {
  const tipRef = useRef<Group>(null);
  const worldPos = useMemo(() => new Vector3(), []);
  const projected = useMemo(() => new Vector3(), []);

  const g = useMemo(() => {
    const a = index * 2.4; // golden angle keeps branches apart
    const dir = new Vector3(Math.cos(a), 0.5, Math.sin(a)).normalize();
    const base = new Vector3(0, 1.1 + index * 0.25, 0);
    const len = grown ? 1.7 : 0.4;
    const side = new Vector3().crossVectors(dir, UP).normalize();
    const n = family.words.length;
    return {
      quat: new Quaternion().setFromUnitVectors(UP, dir),
      mid: base.clone().addScaledVector(dir, len / 2),
      tip: base.clone().addScaledVector(dir, len + 0.25),
      len,
      leaves: family.words.map((_, j) =>
        base
          .clone()
          .addScaledVector(dir, len * (0.5 + (0.5 * (j + 1)) / n))
          .addScaledVector(side, (j % 2 ? 1 : -1) * 0.2)
          .add(new Vector3(0, 0.12 + (j % 3) * 0.05, 0)),
      ),
    };
  }, [family, index, grown]);

  useFrame((s) => {
    if (!grown || !tipRef.current) return;
    const el = labelRefs.current[family.letters];
    if (!el) return;
    tipRef.current.updateWorldMatrix(true, false);
    s.camera.updateMatrixWorld();
    worldPos.setFromMatrixPosition(tipRef.current.matrixWorld);
    projected.copy(worldPos).project(s.camera);
    if (projected.z > 1) {
      el.style.display = "none";
      return;
    }
    const x = (projected.x * 0.5 + 0.5) * s.size.width;
    const y = (-projected.y * 0.5 + 0.5) * s.size.height;
    el.style.display = "block";
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    el.style.zIndex = String(Math.max(0, Math.min(5, Math.round((1 - projected.z) * 5))));
  });

  return (
    <group>
      <mesh position={g.mid} quaternion={g.quat}>
        <cylinderGeometry args={[grown ? 0.035 : 0.025, grown ? 0.07 : 0.04, g.len, 8]} />
        <meshStandardMaterial color={grown ? "#8a5a2b" : "#6b6b76"} roughness={0.8} />
      </mesh>
      {grown &&
        g.leaves.map((p, j) => (
          <mesh key={j} position={p} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
            <sphereGeometry args={[active ? 0.15 : 0.12, 16, 16]} />
            <meshStandardMaterial
              color={active ? "#f2b347" : "#4fbf7a"}
              emissive={active ? "#f2b347" : "#1d6b3c"}
              emissiveIntensity={active ? 0.6 : 0.25}
              roughness={0.5}
            />
          </mesh>
        ))}
      {grown && <group ref={tipRef} position={g.tip} />}
    </group>
  );
}

export default function RootTree3D({
  roots,
  learned,
  selected,
  onSelect,
  spin,
}: {
  roots: RootFamily[];
  learned: string[];
  selected: string | null;
  onSelect: (letters: string) => void;
  spin: boolean;
}) {
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const grownRoots = roots.filter((r) => learned.includes(r.letters));

  return (
    <div className="relative h-full w-full">
      <Canvas camera={{ position: [0, 1.4, 8.4], fov: 45 }} dpr={[1, 1.75]}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[4, 6, 5]} intensity={1.3} />
        <group position={[0, -2.5, 0]}>
          <mesh position={[0, 2.2, 0]}>
            <cylinderGeometry args={[0.14, 0.34, 4.4, 14]} />
            <meshStandardMaterial color="#7a4a21" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[2.2, 40]} />
            <meshStandardMaterial color="#2f6b45" transparent opacity={0.35} />
          </mesh>
          {roots.map((r, i) => (
            <Branch
              key={r.letters}
              family={r}
              index={i}
              grown={learned.includes(r.letters)}
              active={selected === r.letters}
              onSelect={() => onSelect(r.letters)}
              labelRefs={labelRefs}
            />
          ))}
        </group>
        <OrbitControls enablePan={false} enableZoom={false} autoRotate={spin} autoRotateSpeed={0.9} minPolarAngle={1} maxPolarAngle={1.75} />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {grownRoots.map((family) => {
          const active = selected === family.letters;
          return (
            <div
              key={family.letters}
              ref={(el) => { labelRefs.current[family.letters] = el; }}
              style={{ display: "none" }}
              className="pointer-events-auto absolute top-0 left-0"
            >
              <button
                type="button"
                dir="rtl"
                onClick={() => onSelect(family.letters)}
                className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-read text-2xl font-semibold ${active ? "bg-gold text-primary-foreground shadow-glow" : "glass text-foreground"}`}
              >
                {rootLabel(family.letters)}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
