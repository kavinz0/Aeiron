"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { ModelId } from "./catalog";
import { Around, BladeRing, Lathe, Part, Spin, Tube, useMat, useViewer } from "./kit";

const HALF = Math.PI / 2;

function Cyl({ r, h, mat, pos = [0, 0, 0], rot = [0, 0, 0], rTop }: {
  r: number; h: number; mat: Parameters<typeof useMat>[0]; pos?: [number, number, number]; rot?: [number, number, number]; rTop?: number;
}) {
  return (
    <mesh position={pos} rotation={rot} material={useMat(mat)} castShadow receiveShadow>
      <cylinderGeometry args={[rTop ?? r, r, h, 32]} />
    </mesh>
  );
}
function Torus({ r, tube, mat, y = 0 }: { r: number; tube: number; mat: Parameters<typeof useMat>[0]; y?: number }) {
  return (
    <mesh position={[0, y, 0]} rotation={[HALF, 0, 0]} material={useMat(mat)} castShadow>
      <torusGeometry args={[r, tube, 12, 72]} />
    </mesh>
  );
}

// ---------------------------------------------------------------- turbofan (axis along local Y, rotated to world X)
function Turbofan({ spin }: { spin: boolean }) {
  return (
    <group rotation={[0, 0, -HALF]} scale={0.92}>
      <Part id="fan" explode={[0, -1.6, 0]} anchor={[0, -2.5, 1.35]}>
        <Lathe mat="brushed" points={[[0, -3.25], [0.12, -3.18], [0.28, -2.95], [0.38, -2.7], [0.4, -2.3], [0, -2.3]]} />
        <Spin speed={1.2} enabled={spin}>
          <BladeRing count={22} rIn={0.38} rOut={1.26} y={-2.5} chord={0.42} thickness={0.025} twist={0.9} sweep={0.08} />
        </Spin>
      </Part>
      <Part id="nacelle" explode={[-1.9, 0, 0]} anchor={[0, -1.2, 1.52]}>
        <Lathe mat="painted" points={[[1.36, -3.0], [1.31, -2.7], [1.3, -1.6], [1.26, 0.2], [1.17, 1.3], [1.21, 1.32], [1.4, 0.4], [1.5, -1.6], [1.5, -2.6], [1.45, -2.98], [1.36, -3.0]]} />
        <Around count={10} radius={0.95} y={-1.55}>
          <mesh material={useMat("darkTitanium")} castShadow><boxGeometry args={[0.62, 0.32, 0.03]} /></mesh>
        </Around>
      </Part>
      <Part id="compressor" explode={[0, -0.6, 0]} anchor={[0.62, -1.4, 0.4]}>
        <Lathe mat="titanium" points={[[0.66, -2.25], [0.64, -1.4], [0.56, -0.4], [0.53, -0.4], [0.61, -1.4], [0.62, -2.25]]} />
        <Cyl r={0.18} h={2} mat="darkTitanium" pos={[0, -1.3, 0]} rTop={0.16} />
        {[-2.1, -1.8, -1.5, -1.2, -0.9, -0.6].map((y, i) => (
          <BladeRing key={y} count={28} rIn={0.2} rOut={0.6 - i * 0.015} y={y} chord={0.12} twist={0.6} mat="titanium" />
        ))}
      </Part>
      <Part id="combustor" explode={[0, 0, 0]} anchor={[0.55, 0.05, 0.3]}>
        <Lathe mat="ceramic" points={[[0.32, -0.35], [0.36, 0.45], [0.5, 0.45], [0.52, -0.35]]} />
        <Lathe mat="darkTitanium" points={[[0.56, -0.4], [0.58, 0.5], [0.55, 0.5], [0.53, -0.4]]} />
        <Around count={18} radius={0.42} y={-0.4}><Cyl r={0.022} h={0.14} mat="brushed" /></Around>
        <Lathe mat="flame" points={[[0.36, -0.2], [0.4, 0.42], [0.46, 0.42], [0.48, -0.2]]} />
      </Part>
      <Part id="turbine" explode={[0, 0.7, 0]} anchor={[0.6, 1.0, 0.3]}>
        <Lathe mat="heat" points={[[0.55, 0.5], [0.6, 1.6], [0.57, 1.6], [0.52, 0.5]]} />
        {[0.65, 0.9, 1.15, 1.4].map((y, i) => (
          <BladeRing key={y} count={36} rIn={0.2} rOut={0.5 + i * 0.02} y={y} chord={0.1} twist={-0.7} mat="heat" />
        ))}
      </Part>
      <Part id="nozzle" explode={[0, 1.5, 0]} anchor={[0, 2.4, 0.6]}>
        <Lathe mat="darkTitanium" points={[[0.6, 1.6], [0.56, 2.3], [0.44, 2.95], [0.42, 2.95], [0.54, 2.3], [0.57, 1.6]]} />
        <Lathe mat="heat" points={[[0.32, 1.6], [0.3, 2.4], [0.16, 3.1], [0, 3.35]]} />
      </Part>
    </group>
  );
}

// ---------------------------------------------------------------- gas-generator liquid rocket (vertical, nozzle down)
function bell(): [number, number][] {
  const pts: [number, number][] = [[0.56, 0.45], [0.5, 0.25], [0.32, 0.06], [0.3, 0.0]];
  for (let i = 1; i <= 14; i++) {
    const t = i / 14;
    pts.push([0.3 + 0.95 * Math.pow(t, 0.62), -2.85 * t]);
  }
  const back = pts.slice().reverse().map(([r, y]) => [r - 0.025, y] as [number, number]);
  return [...pts, ...back];
}
function LiquidRocket() {
  const nozzle = useMemo(() => bell(), []);
  return (
    <group position={[0, 0.3, 0]}>
      <Part id="feedlines" explode={[-0.9, 0.9, 0]} anchor={[-0.55, 2.3, 0.2]}>
        <Tube mat="brushed" radius={0.07} points={[[-0.5, 2.9, 0], [-0.55, 2.2, 0.1], [0.5, 1.75, 0.25], [1.05, 1.75, 0.1]]} />
        <Tube mat="brushed" radius={0.06} points={[[0.5, 2.9, -0.1], [0.75, 2.4, -0.2], [1.05, 2.15, -0.05]]} />
        <Tube mat="titanium" radius={0.05} points={[[1.05, 0.95, 0.05], [0.7, 1.05, 0.25], [0.15, 1.95, 0.3], [0.05, 2.05, 0.1]]} />
      </Part>
      <Part id="turbopump" explode={[1.2, 0.2, 0]} anchor={[1.42, 1.55, 0.3]}>
        <Cyl r={0.28} h={1.1} mat="titanium" pos={[1.08, 1.55, 0]} />
        <mesh position={[1.08, 2.05, 0]} rotation={[HALF, 0, 0]} material={useMat("darkTitanium")} castShadow><torusGeometry args={[0.3, 0.09, 12, 40]} /></mesh>
        <mesh position={[1.08, 1.05, 0]} rotation={[HALF, 0, 0]} material={useMat("darkTitanium")} castShadow><torusGeometry args={[0.3, 0.09, 12, 40]} /></mesh>
      </Part>
      <Part id="gasgen" explode={[1.0, -0.6, 0.3]} anchor={[0.95, 0.3, 0.35]}>
        <Cyl r={0.12} h={0.42} mat="copper" pos={[0.85, 0.42, 0.25]} />
        <Tube mat="heat" radius={0.075} points={[[1.08, 0.95, 0], [1.25, 0.2, 0.05], [1.35, -0.8, 0.1], [1.4, -1.5, 0.1]]} />
      </Part>
      <Part id="injector" explode={[0, 1.1, 0]} anchor={[0, 2.25, 0.5]}>
        <Lathe mat="darkTitanium" points={[[0, 2.25], [0.25, 2.2], [0.5, 2.0], [0.58, 1.78], [0.58, 1.7], [0, 1.7]]} />
        <Cyl r={0.1} h={0.35} mat="brushed" pos={[0, 2.4, 0]} rTop={0.05} />
      </Part>
      <Part id="chamber" explode={[0, 0.35, 0]} anchor={[0.56, 1.15, 0.25]}>
        <Lathe mat="copper" points={[[0.56, 1.7], [0.56, 0.45], [0.53, 0.45], [0.53, 1.7]]} />
        <Lathe mat="flame" points={[[0.5, 1.6], [0.48, 0.5], [0.3, 0.1], [0.05, 0.1], [0.05, 1.6]]} />
        <Torus r={0.575} tube={0.025} mat="darkTitanium" y={1.68} />
      </Part>
      <Part id="nozzle" explode={[0, -0.9, 0]} anchor={[0.95, -1.6, 0.4]}>
        <Lathe mat="heat" points={nozzle} />
        {[-0.6, -1.4, -2.2].map((y) => <Torus key={y} r={0.3 + 0.95 * Math.pow(-y / 2.85, 0.62) + 0.01} tube={0.02} mat="darkTitanium" y={y} />)}
      </Part>
    </group>
  );
}

// ---------------------------------------------------------------- solid motor (horizontal)
function starGrain(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.72, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  const n = 8;
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.42 : 0.2;
    if (i === 0) hole.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else hole.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: 4.1, bevelEnabled: false, curveSegments: 48 });
  g.rotateX(-HALF);
  g.translate(0, -2.15, 0);
  return g;
}
function SolidMotor() {
  const grain = useMemo(() => starGrain(), []);
  useEffect(() => () => grain.dispose(), [grain]);
  const propellant = useMat("propellant");
  return (
    <group rotation={[0, 0, -HALF]}>
      <Part id="igniter" explode={[0, -1.2, 0]} anchor={[0, -2.75, 0.3]}>
        <Cyl r={0.12} h={0.45} mat="brushed" pos={[0, -2.6, 0]} />
      </Part>
      <Part id="grain" explode={[1.6, 0, 0]} anchor={[0.5, -0.6, 0.55]}>
        <mesh geometry={grain} material={propellant} castShadow receiveShadow />
      </Part>
      <Part id="liner" explode={[-1.0, 0, 0]} anchor={[0, 1.3, 0.79]}>
        <Lathe mat="ceramic" points={[[0.77, -2.2], [0.77, 1.95], [0.74, 1.95], [0.74, -2.2]]} />
      </Part>
      <Part id="case" explode={[-2.1, 0, 0]} anchor={[0, 0.5, 0.86]}>
        <Lathe mat="painted" points={[[0, -2.75], [0.4, -2.65], [0.7, -2.4], [0.82, -2.1], [0.82, 1.95], [0.7, 2.2], [0.36, 2.3], [0.34, 2.24], [0.68, 2.14], [0.79, 1.95], [0.79, -2.1], [0.67, -2.38], [0.38, -2.62], [0, -2.71]]} />
        {[-1.05, 0.1, 1.2].map((y) => <Torus key={y} r={0.825} tube={0.025} mat="darkTitanium" y={y} />)}
      </Part>
      <Part id="nozzle" explode={[0, 1.3, 0]} anchor={[0.75, 3.1, 0.4]}>
        <Lathe mat="heat" points={[[0.36, 2.25], [0.24, 2.5], [0.22, 2.55], [0.45, 2.95], [0.72, 3.4], [0.69, 3.4], [0.42, 2.95], [0.2, 2.55], [0.21, 2.5], [0.33, 2.25]]} />
        <Torus r={0.36} tube={0.05} mat="darkTitanium" y={2.28} />
      </Part>
    </group>
  );
}

// ---------------------------------------------------------------- Hall thruster (vertical, plume up)
function HallThruster() {
  return (
    <group scale={1.1}>
      <Part id="anode" explode={[0, -1.3, 0]} anchor={[0.5, -0.05, 0.55]}>
        <Torus r={0.5} tube={0.05} mat="copper" y={-0.02} />
        <Around count={12} radius={0.5} y={-0.12}><Cyl r={0.015} h={0.12} mat="brushed" /></Around>
      </Part>
      <Part id="channel" explode={[0, 0.2, 0]} anchor={[0.62, 0.3, 0.2]}>
        <Lathe mat="ceramic" points={[[0.36, 0.34], [0.36, -0.08], [0.64, -0.08], [0.64, 0.34], [0.62, 0.34], [0.62, -0.06], [0.38, -0.06], [0.38, 0.34]]} />
      </Part>
      <Part id="magnets" explode={[0, -0.6, 0]} anchor={[-1.0, 0, 0.4]}>
        <Lathe mat="darkTitanium" points={[[0.66, 0.36], [1.02, 0.36], [1.02, -0.36], [0.66, -0.36], [0.66, -0.3], [0.97, -0.3], [0.97, 0.3], [0.66, 0.3]]} />
        <Cyl r={0.33} h={0.7} mat="darkTitanium" pos={[0, 0, 0]} />
        <Around count={6} radius={0.83} y={0}><Cyl r={0.1} h={0.58} mat="copper" /></Around>
        <Cyl r={1.02} h={0.08} mat="titanium" pos={[0, -0.4, 0]} />
      </Part>
      <Part id="cathode" explode={[0.9, 0.3, 0]} anchor={[1.32, 0.55, 0.2]}>
        <Cyl r={0.07} h={0.55} mat="brushed" pos={[1.22, 0.32, 0]} rot={[0, 0, 0.5]} />
        <Cyl r={0.04} h={0.4} mat="darkTitanium" pos={[1.1, -0.1, 0]} />
      </Part>
      <Part id="plume" explode={[0, 0.8, 0]} anchor={[0, 1.8, 0.9]}>
        <Lathe mat="plume" points={[[0.62, 0.36], [0.9, 1.0], [1.25, 1.8], [1.5, 2.4], [0.2, 2.4], [0.3, 1.2], [0.38, 0.36]]} />
      </Part>
    </group>
  );
}

// ---------------------------------------------------------------- gridded ion thruster
function useGridTexture(rings: number) {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(256, 256, 255, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = "destination-out";
    const step = 512 / (rings * 2);
    for (let y = step / 2; y < 512; y += step * 0.87) {
      const odd = Math.round(y / (step * 0.87)) % 2;
      for (let x = (odd ? step / 2 : 0) + step / 2; x < 512; x += step) {
        if ((x - 256) ** 2 + (y - 256) ** 2 < 228 ** 2) { g.beginPath(); g.arc(x, y, step * 0.3, 0, Math.PI * 2); g.fill(); }
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [rings]);
}
function GridDisc({ y, scale }: { y: number; scale: number }) {
  const v = useViewer();
  const tex = useGridTexture(v.quality === "low" ? 16 : 30);
  const mat = useMat("moly") as THREE.MeshStandardMaterial;
  useEffect(() => { mat.alphaMap = tex; mat.needsUpdate = true; return () => tex.dispose(); }, [mat, tex]);
  return (
    <mesh position={[0, y, 0]} rotation={[-HALF, 0, 0]} scale={scale} material={mat}>
      <circleGeometry args={[0.88, 64]} />
    </mesh>
  );
}
function IonThruster() {
  return (
    <group scale={1.05}>
      <Part id="chamber" explode={[0, -1.1, 0]} anchor={[0.92, -0.3, 0.3]}>
        <Lathe mat="titanium" points={[[0.2, -0.75], [0.6, -0.68], [0.9, -0.45], [0.92, 0.4], [0.89, 0.4], [0.87, -0.43], [0.58, -0.65], [0.2, -0.72]]} />
        <Tube mat="brushed" radius={0.04} points={[[0, -1.2, 0.3], [0, -0.9, 0.15], [0, -0.74, 0]]} />
      </Part>
      <Part id="magnets" explode={[-1.1, -0.5, 0]} anchor={[-0.95, 0.15, 0.3]}>
        {[-0.4, -0.05, 0.3].map((y) => <Torus key={y} r={0.93} tube={0.035} mat="darkTitanium" y={y} />)}
      </Part>
      <Part id="grids" explode={[0, 0.7, 0]} anchor={[0.6, 0.5, 0.6]}>
        <GridDisc y={0.42} scale={1} />
        <GridDisc y={0.5} scale={1} />
        <Torus r={0.9} tube={0.04} mat="darkTitanium" y={0.46} />
      </Part>
      <Part id="neutralizer" explode={[0.9, 0.4, 0]} anchor={[1.28, 0.7, 0.2]}>
        <Cyl r={0.07} h={0.5} mat="brushed" pos={[1.15, 0.55, 0]} rot={[0, 0, 0.45]} />
      </Part>
      <Part id="plume" explode={[0, 1.2, 0]} anchor={[0, 1.9, 0.95]}>
        <Lathe mat="plume" points={[[0.86, 0.52], [0.92, 1.3], [1.0, 2.4], [0.05, 2.4], [0.05, 0.52]]} />
      </Part>
    </group>
  );
}

export function EngineModel({ id, spin }: { id: ModelId; spin: boolean }) {
  switch (id) {
    case "turbofan": return <Turbofan spin={spin} />;
    case "liquid": return <LiquidRocket />;
    case "solid": return <SolidMotor />;
    case "hall": return <HallThruster />;
    case "ion": return <IonThruster />;
  }
}
