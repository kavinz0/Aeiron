"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

// ---------------------------------------------------------------- materials
const base = {
  titanium: () => new THREE.MeshStandardMaterial({ color: "#7d848e", metalness: 0.9, roughness: 0.36 }),
  darkTitanium: () => new THREE.MeshStandardMaterial({ color: "#3d444e", metalness: 0.85, roughness: 0.45 }),
  brushed: () => new THREE.MeshStandardMaterial({ color: "#b9c0c8", metalness: 1, roughness: 0.26 }),
  painted: () => new THREE.MeshPhysicalMaterial({ color: "#8e959f", metalness: 0.35, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
  ceramic: () => new THREE.MeshStandardMaterial({ color: "#ddd8cc", metalness: 0, roughness: 0.72 }),
  copper: () => new THREE.MeshStandardMaterial({ color: "#9a6243", metalness: 0.85, roughness: 0.35 }),
  heat: () => new THREE.MeshStandardMaterial({ color: "#5b4c45", metalness: 0.8, roughness: 0.42 }),
  propellant: () => new THREE.MeshStandardMaterial({ color: "#8f8a7d", metalness: 0, roughness: 0.9 }),
  moly: () => new THREE.MeshStandardMaterial({ color: "#a3a9b0", metalness: 0.95, roughness: 0.3, side: THREE.DoubleSide, alphaTest: 0.5 }),
  plume: () => new THREE.MeshBasicMaterial({ color: "#5cc8da", transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  flame: () => new THREE.MeshBasicMaterial({ color: "#e9a23b", transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }),
};
export type MatKey = keyof typeof base;

const SECTION_PLANE = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const ACCENT = new THREE.Color("#4c8dff");
const BLACK = new THREE.Color("#000000");

// ---------------------------------------------------------------- viewer state shared with parts
export interface ViewerState {
  selected: string | null;
  hovered: string | null;
  setHovered: (id: string | null) => void;
  select: (id: string | null) => void;
  explode: number; // 0..1
  section: boolean;
  labels: boolean;
  reducedMotion: boolean;
  quality: "high" | "balanced" | "low";
  order: Record<string, number>;
  names: Record<string, string>;
  register: (id: string, obj: THREE.Object3D | null) => void;
}
export const ViewerCtx = createContext<ViewerState | null>(null);
export const useViewer = () => useContext(ViewerCtx)!;

const MatCtx = createContext<(k: MatKey) => THREE.Material>(() => base.titanium());
export const useMat = (k: MatKey) => useContext(MatCtx)(k);

export function damp(cur: number, goal: number, lambda: number, dt: number) {
  return THREE.MathUtils.damp(cur, goal, lambda, dt);
}

// ---------------------------------------------------------------- Part
export function Part({ id, explode, anchor, children }: {
  id: string; explode: [number, number, number]; anchor: [number, number, number]; children: React.ReactNode;
}) {
  const v = useViewer();
  const group = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const mats = useMemo(() => new Map<MatKey, THREE.Material>(), []);
  const getMat = useMemo(() => (k: MatKey) => {
    if (!mats.has(k)) mats.set(k, base[k]());
    return mats.get(k)!;
  }, [mats]);
  const isSel = v.selected === id, isHover = v.hovered === id;

  useEffect(() => {
    for (const [k, m] of mats) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.emissive.copy(isSel || isHover ? ACCENT : BLACK);
        m.emissiveIntensity = isSel ? 0.45 : isHover ? 0.18 : 0;
        // dim everything else while one part is selected so it reads first
        m.transparent = !!v.selected && !isSel;
        m.opacity = v.selected && !isSel ? 0.35 : 1;
        m.depthWrite = !(v.selected && !isSel);
      }
      if (k === "flame") (m as THREE.MeshBasicMaterial).opacity = v.section ? 0.35 : 0;
      m.clippingPlanes = v.section && k !== "plume" ? [SECTION_PLANE] : null;
      m.side = v.section || k === "plume" || k === "moly" ? THREE.DoubleSide : THREE.FrontSide;
      m.needsUpdate = true;
    }
    invalidate();
  }, [mats, isSel, isHover, v.selected, v.section, invalidate]);
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useLayoutEffect(() => { v.register(id, group.current); return () => v.register(id, null); }, [id, v]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const k = v.explode;
    if (v.reducedMotion) {
      g.position.set(explode[0] * k, explode[1] * k, explode[2] * k);
      return;
    }
    const d = Math.min(dt, 0.05);
    g.position.x = damp(g.position.x, explode[0] * k, 6, d);
    g.position.y = damp(g.position.y, explode[1] * k, 6, d);
    g.position.z = damp(g.position.z, explode[2] * k, 6, d);
    if (Math.abs(g.position.x - explode[0] * k) + Math.abs(g.position.y - explode[1] * k) + Math.abs(g.position.z - explode[2] * k) > 1e-3) invalidate();
  });

  return (
    <group
      ref={group} name={id}
      onPointerOver={(e) => { e.stopPropagation(); v.setHovered(id); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { v.setHovered(null); document.body.style.cursor = ""; }}
      onClick={(e) => { e.stopPropagation(); v.select(isSel ? null : id); }}
    >
      <MatCtx.Provider value={getMat}>{children}</MatCtx.Provider>
      <Marker id={id} position={anchor} />
    </group>
  );
}

function Marker({ id, position }: { id: string; position: [number, number, number] }) {
  const v = useViewer();
  const n = v.order[id];
  const on = v.selected === id;
  if (n === undefined) return null;
  return (
    <Html position={position} center zIndexRange={[20, 0]} style={{ pointerEvents: "auto" }}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); v.select(on ? null : id); }}
        onPointerEnter={() => v.setHovered(id)} onPointerLeave={() => v.setHovered(null)}
        aria-pressed={on} aria-label={`${n}. ${v.names[id]}`}
        className={
          "flex cursor-pointer items-center gap-1.5 rounded-full border py-0.5 pr-2 pl-0.5 text-[11px] whitespace-nowrap backdrop-blur transition-colors " +
          (on ? "border-accent bg-accent/25 text-white" : "border-white/15 bg-black/55 text-[#d6dce4] hover:border-white/35") +
          (v.labels || on ? "" : " pr-0.5")
        }
      >
        <span className="num grid size-[18px] place-items-center rounded-full bg-white/10 text-[10px]">{n}</span>
        {(v.labels || on) && <span>{v.names[id]}</span>}
      </button>
    </Html>
  );
}

// ---------------------------------------------------------------- geometry helpers
export function useLathe(points: [number, number][], segments = 64) {
  return useMemo(() => {
    const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
    g.computeVertexNormals();
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(points), segments]);
}

export function Lathe({ points, mat, segments }: { points: [number, number][]; mat: MatKey; segments?: number }) {
  const v = useViewer();
  const g = useLathe(points, segments ?? (v.quality === "low" ? 32 : 72));
  useEffect(() => () => g.dispose(), [g]);
  return <mesh geometry={g} material={useMat(mat)} castShadow receiveShadow />;
}

/** A ring of blades around the Y axis, drawn as one instanced mesh (one draw call). */
export function BladeRing({ count, rIn, rOut, y, chord, thickness = 0.02, twist = 0.5, mat = "brushed" as MatKey, sweep = 0 }: {
  count: number; rIn: number; rOut: number; y: number; chord: number; thickness?: number; twist?: number; mat?: MatKey; sweep?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const v = useViewer();
  const n = v.quality === "low" ? Math.max(8, Math.round(count / 2)) : count;
  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(rOut - rIn, chord, thickness, 4, 1, 1);
    // twist the blade along its span so it reads as an aerofoil row, not a slab
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), yy = p.getY(i), z = p.getZ(i);
      const t = (x / (rOut - rIn) + 0.5) * twist;
      p.setY(i, yy * Math.cos(t) - z * Math.sin(t) + sweep * (x / (rOut - rIn) + 0.5));
      p.setZ(i, yy * Math.sin(t) + z * Math.cos(t));
    }
    g.computeVertexNormals();
    return g;
  }, [rIn, rOut, chord, thickness, twist, sweep]);
  useEffect(() => () => geo.dispose(), [geo]);
  useLayoutEffect(() => {
    const m = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      m.position.set(Math.cos(a) * (rIn + rOut) / 2, y, Math.sin(a) * (rIn + rOut) / 2);
      m.rotation.set(0, -a, 0.35);
      m.updateMatrix();
      ref.current!.setMatrixAt(i, m.matrix);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [n, rIn, rOut, y]);
  return <instancedMesh ref={ref} args={[geo, useMat(mat), n]} castShadow />;
}

/** Small parts arranged around the Y axis (bolts, injectors, coils). */
export function Around({ count, radius, y, children, tilt = 0 }: { count: number; radius: number; y: number; children: React.ReactNode; tilt?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * radius, y, Math.sin(a) * radius]} rotation={[0, -a, tilt]}>{children}</group>
        );
      })}
    </>
  );
}

export function Tube({ points, radius, mat }: { points: [number, number, number][]; radius: number; mat: MatKey }) {
  const v = useViewer();
  const g = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 48, radius, v.quality === "low" ? 8 : 14),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(points), radius, v.quality]);
  useEffect(() => () => g.dispose(), [g]);
  return <mesh geometry={g} material={useMat(mat)} castShadow />;
}

export function Spin({ children, speed, enabled }: { children: React.ReactNode; speed: number; enabled: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (enabled && ref.current) ref.current.rotation.y += Math.min(dt, 0.05) * speed; });
  return <group ref={ref}>{children}</group>;
}

export function useMeshMat(k: MatKey) { return useMat(k); }
