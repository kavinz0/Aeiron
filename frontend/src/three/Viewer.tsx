"use client";
import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Crosshair, Eye, EyeOff, Layers, Maximize2, RotateCcw, Scissors } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useSettings } from "@/lib/settings";
import { cx } from "@/components/ui";
import { MODEL_BY_ID, type ModelId } from "./catalog";
import { damp, ViewerCtx, type ViewerState } from "./kit";
import { EngineModel } from "./models";

type OrbitImpl = React.ComponentRef<typeof OrbitControls>;
type Preset = "iso" | "side" | "end" | "top";
interface Goal { pos: THREE.Vector3; target: THREE.Vector3; n: number }

function Rig({ goal, controls }: { goal: Goal; controls: React.RefObject<OrbitImpl | null> }) {
  const { camera, invalidate, size } = useThree();
  const anim = useRef(false);
  // keep the whole model in frame on narrow canvases by backing the camera off
  const fit = Math.min(2.4, Math.max(1.1, 1.45 / (size.width / size.height)));
  const pos = useMemo(() => goal.target.clone().add(goal.pos.clone().sub(goal.target).multiplyScalar(fit)), [goal, fit]);
  const { reducedMotion } = useSettings();
  useEffect(() => {
    anim.current = true;
    invalidate();
  }, [goal.n, fit, invalidate]);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const stop = () => { anim.current = false; };
    c.addEventListener("start", stop);
    return () => c.removeEventListener("start", stop);
  }, [controls]);
  useFrame((_, dt) => {
    const c = controls.current;
    if (!anim.current || !c) return;
    if (reducedMotion) {
      camera.position.copy(pos); c.target.copy(goal.target); c.update(); anim.current = false; return;
    }
    const d = Math.min(dt, 0.05);
    for (const k of ["x", "y", "z"] as const) {
      camera.position[k] = damp(camera.position[k], pos[k], 4.5, d);
      c.target[k] = damp(c.target[k], goal.target[k], 4.5, d);
    }
    c.update();
    if (camera.position.distanceTo(pos) + c.target.distanceTo(goal.target) < 0.002) anim.current = false;
    else invalidate();
  });
  return null;
}

function ModelSwap({ id, spin }: { id: ModelId; spin: boolean }) {
  const g = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const { reducedMotion } = useSettings();
  useFrame((_, dt) => {
    if (!g.current) return;
    const s = g.current.scale.x;
    if (reducedMotion) { g.current.scale.setScalar(1); return; }
    if (Math.abs(1 - s) > 1e-3) { g.current.scale.setScalar(damp(s, 1, 7, Math.min(dt, 0.05))); invalidate(); }
  });
  return <group ref={g} scale={reducedMotion ? 1 : 0.94}><EngineModel id={id} spin={spin} /></group>;
}

function Scene({ id, quality, spin }: { id: ModelId; quality: "high" | "balanced" | "low"; spin: boolean }) {
  return (
    <>
      <color attach="background" args={["#0a0d12"]} />
      <fog attach="fog" args={["#0a0d12", 14, 30]} />
      <hemisphereLight args={["#cfd8e6", "#0a0d12", 0.35]} />
      <directionalLight position={[5, 7, 4]} intensity={1.6} color="#f2efe9" castShadow={quality === "high"}
        shadow-mapSize={[1024, 1024]} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-bias={-0.0004} />
      <directionalLight position={[-6, 2, -5]} intensity={1.3} color="#8db6ff" />
      <directionalLight position={[-2, -4, 6]} intensity={0.35} color="#ffffff" />
      <Environment resolution={quality === "low" ? 32 : 128} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 5, -6]} scale={[12, 2, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-6, 1, 0]} rotation-y={Math.PI / 2} scale={[8, 1.2, 1]} color="#9fc0ff" />
        <Lightformer form="rect" intensity={0.8} position={[6, 0, 2]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer form="circle" intensity={0.6} position={[0, -5, 0]} rotation-x={-Math.PI / 2} scale={4} color="#334" />
      </Environment>
      <ModelSwap key={id} id={id} spin={spin} />
      {quality !== "low" && <ContactShadows position={[0, -3.05, 0]} opacity={0.45} scale={12} blur={2.6} far={4} frames={1} resolution={quality === "high" ? 512 : 256} />}
    </>
  );
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

export interface ViewerProps {
  model: ModelId;
  selected: string | null;
  onSelect: (id: string | null) => void;
  compact?: boolean;
  autoRotate?: boolean;
  className?: string;
  fallback: React.ReactNode;
}

type Anchors = Map<string, THREE.Object3D>;
type Buttons = Map<string, HTMLElement>;
const _v = new THREE.Vector3();

/** Projects each part's anchor to canvas pixels and moves its DOM marker; runs only on rendered frames. */
function MarkerProjector({ anchors, buttons }: { anchors: React.RefObject<Anchors>; buttons: React.RefObject<Buttons> }) {
  const { camera, size } = useThree();
  useFrame(() => {
    for (const [id, el] of buttons.current) {
      const a = anchors.current.get(id);
      if (!a) { el.style.visibility = "hidden"; continue; }
      a.getWorldPosition(_v).project(camera);
      const off = _v.z > 1 || Math.abs(_v.x) > 1.05 || Math.abs(_v.y) > 1.05;
      el.style.visibility = off ? "hidden" : "visible";
      el.style.transform = `translate(${((_v.x + 1) / 2) * size.width}px, ${((1 - _v.y) / 2) * size.height}px) translate(-50%, -50%)`;
      el.style.zIndex = String(Math.round((1 - _v.z) * 1000));
    }
  });
  return null;
}

export default function Viewer({ model, selected, onSelect, compact, autoRotate, className, fallback }: ViewerProps) {
  const { settings, reducedMotion } = useSettings();
  const quality = settings.quality === "static" ? "low" : settings.quality;
  const def = MODEL_BY_ID[model];
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [lost, setLost] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [explode, setExplode] = useState(false);
  const [section, setSection] = useState(false);
  const [labels, setLabels] = useState(!compact);
  const controls = useRef<OrbitImpl | null>(null);
  const parts = useRef(new Map<string, THREE.Object3D>());
  const anchors = useRef<Anchors>(new Map());
  const buttons = useRef<Buttons>(new Map());
  const register = useCallback((id: string, obj: THREE.Object3D | null) => { if (obj) parts.current.set(id, obj); else parts.current.delete(id); }, []);
  const registerAnchor = useCallback((id: string, obj: THREE.Object3D | null) => { if (obj) anchors.current.set(id, obj); else anchors.current.delete(id); }, []);
  const camGoal = useMemo(() => new THREE.Vector3(...def.camera.position), [def]);
  const [goal, setGoal] = useState<Goal>({ pos: camGoal, target: new THREE.Vector3(...def.camera.target), n: 0 });

  // eslint-disable-next-line react-hooks/set-state-in-effect -- WebGL support is only knowable in the browser
  useEffect(() => setWebgl(hasWebGL()), []);
  const goPreset = useCallback((p: Preset) => {
    const t = new THREE.Vector3(...def.camera.target);
    const dist = camGoal.length();
    const pos = { iso: camGoal.clone(), side: new THREE.Vector3(0, t.y + 0.3, dist), end: new THREE.Vector3(-dist, t.y + 0.2, 0.01), top: new THREE.Vector3(0.01, dist, 0.01) }[p];
    setGoal((g) => ({ pos, target: t, n: g.n + 1 }));
  }, [def, camGoal]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- camera follows the chosen model
  useEffect(() => { goPreset("iso"); setExplode(false); setSection(false); }, [model, goPreset]);

  const focus = useCallback((id: string) => {
    const obj = parts.current.get(id);
    if (!obj || !controls.current) return;
    const box = new THREE.Box3().setFromObject(obj);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    const cam = controls.current.object.position;
    const dir = cam.clone().sub(controls.current.target).normalize();
    setGoal((g) => ({ target: center, pos: center.clone().add(dir.multiplyScalar(Math.max(size * 1.6, 2.4))), n: g.n + 1 }));
  }, []);

  const state: ViewerState = useMemo(() => ({
    selected, hovered, setHovered, select: onSelect, explode: explode ? 1 : 0, section, labels, reducedMotion, quality,
    order: Object.fromEntries(def.components.map((c, i) => [c.id, i + 1])),
    names: Object.fromEntries(def.components.map((c) => [c.id, c.name])),
    register, registerAnchor,
  }), [selected, hovered, onSelect, explode, section, labels, reducedMotion, quality, def, register, registerAnchor]);

  if (webgl === false || lost || settings.quality === "static") {
    return (
      <div className={cx("relative", className)}>
        {fallback}
        <p className="mt-2 text-[12px] text-text-3">
          {lost ? "The 3D view stopped because the graphics context was lost. Reload the page to restore it."
            : webgl === false ? "3D view unavailable: this browser does not support WebGL. The component list below has the same information."
            : "Static mode is on in Settings. Switch rendering quality to show the 3D view."}
        </p>
      </div>
    );
  }

  const spin = !!autoRotate && !reducedMotion;
  const tool = "grid size-8 cursor-pointer place-items-center rounded-[6px] text-text-2 transition-colors hover:bg-white/8 hover:text-text aria-pressed:bg-accent/20 aria-pressed:text-accent-ink";
  return (
    <ViewerCtx.Provider value={state}>
      <div className={cx("relative overflow-hidden", className)}>
        {webgl === null ? <div className="skeleton absolute inset-0" /> : (
          <Canvas
            frameloop={spin ? "always" : "demand"}
            shadows={quality === "high"}
            dpr={quality === "high" ? [1, 2] : quality === "balanced" ? [1, 1.5] : 1}
            gl={{ antialias: quality !== "low", powerPreference: "high-performance" }}
            camera={{ position: def.camera.position, fov: 34, near: 0.1, far: 60 }}
            onCreated={({ gl }) => {
              gl.localClippingEnabled = true;
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = 1.2;
              gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); });
            }}
            onPointerMissed={() => onSelect(null)}
            aria-label={`Interactive 3D model: ${def.name}. Use the numbered markers or the component list to inspect parts.`}
            role="img"
          >
            <Scene id={model} quality={quality} spin={spin} />
            <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} minDistance={2.4} maxDistance={18}
              enablePan={!compact} autoRotate={spin && !selected} autoRotateSpeed={0.5} maxPolarAngle={Math.PI * 0.92} />
            <Rig goal={goal} controls={controls} />
            <MarkerProjector anchors={anchors} buttons={buttons} />
          </Canvas>
        )}
        {webgl && (
          <div className="pointer-events-none absolute inset-0 isolate overflow-hidden">
            {def.components.map((c, i) => {
              const on = selected === c.id;
              return (
                <button
                  key={c.id} type="button" style={{ visibility: "hidden" }}
                  ref={(el) => { if (el) buttons.current.set(c.id, el); else buttons.current.delete(c.id); }}
                  onClick={() => onSelect(on ? null : c.id)}
                  onPointerEnter={() => setHovered(c.id)} onPointerLeave={() => setHovered(null)}
                  onFocus={() => setHovered(c.id)} onBlur={() => setHovered(null)}
                  aria-pressed={on} aria-label={`${i + 1}. ${c.name}`}
                  className={cx(
                    "pointer-events-auto absolute top-0 left-0 flex cursor-pointer items-center gap-1.5 rounded-full border py-0.5 pl-0.5 text-[11px] whitespace-nowrap backdrop-blur transition-colors",
                    on ? "border-accent bg-accent/25 text-white" : "border-white/15 bg-black/55 text-[#d6dce4] hover:border-white/35",
                    labels || on ? "pr-2" : "pr-0.5",
                  )}
                >
                  <span className="num grid size-[18px] place-items-center rounded-full bg-white/10 text-[10px]">{i + 1}</span>
                  {(labels || on) && <span>{c.name}</span>}
                </button>
              );
            })}
          </div>
        )}
        <div role="toolbar" aria-label="3D view controls"
          className="absolute top-3 right-3 flex items-center gap-0.5 rounded-[8px] border border-white/10 bg-black/45 p-1 backdrop-blur-md">
          {!compact && (["iso", "side", "end", "top"] as Preset[]).map((p) => (
            <button key={p} onClick={() => goPreset(p)} className="h-8 cursor-pointer rounded-[6px] px-2 text-[11px] text-text-2 transition-colors hover:bg-white/8 hover:text-text">
              {{ iso: "3/4", side: "Side", end: "End", top: "Top" }[p]}
            </button>
          ))}
          {!compact && <span aria-hidden className="mx-1 h-4 w-px bg-white/10" />}
          <button className={tool} aria-pressed={explode} onClick={() => setExplode((e) => !e)} title="Exploded view" aria-label="Exploded view"><Layers size={16} strokeWidth={1.5} /></button>
          <button className={tool} aria-pressed={section} onClick={() => setSection((s) => !s)} title="Section cut" aria-label="Section cut"><Scissors size={16} strokeWidth={1.5} /></button>
          <button className={tool} aria-pressed={labels} onClick={() => setLabels((l) => !l)} title="Labels" aria-label="Show labels">{labels ? <Eye size={16} strokeWidth={1.5} /> : <EyeOff size={16} strokeWidth={1.5} />}</button>
          <button className={tool} disabled={!selected} onClick={() => selected && focus(selected)} title="Focus selected component" aria-label="Focus selected component"><Crosshair size={16} strokeWidth={1.5} /></button>
          <button className={tool} onClick={() => { onSelect(null); goPreset("iso"); }} title="Reset camera" aria-label="Reset camera"><RotateCcw size={16} strokeWidth={1.5} /></button>
          {compact && <Link href={`/explorer?model=${model}`} className={tool} title="Open in Propulsion Explorer" aria-label="Open in Propulsion Explorer"><Maximize2 size={16} strokeWidth={1.5} /></Link>}
        </div>
      </div>
    </ViewerCtx.Provider>
  );
}
