"use client";
import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Activity, Crosshair, Expand, Eye, EyeOff, Layers, ListChecks, Maximize2, RotateCcw, Scissors, Shrink, Wind } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useSettings } from "@/lib/settings";
import { cx } from "@/components/ui";
import { MODEL_BY_ID, type ModelDef, type ModelId } from "./catalog";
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
      <color attach="background" args={["#050a14"]} />
      <fog attach="fog" args={["#050a14", 14, 30]} />
      <hemisphereLight args={["#cfd8e6", "#050a14", 0.35]} />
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

// ---------------------------------------------------------------- conceptual flow particles
function lerpTable(tab: [number, number][], t: number) {
  if (t <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) {
    if (t <= tab[i][0]) {
      const [t0, v0] = tab[i - 1], [t1, v1] = tab[i];
      return v0 + ((t - t0) / (t1 - t0)) * (v1 - v0);
    }
  }
  return tab[tab.length - 1][1];
}
const COOL = new THREE.Color("#9cc4ff"), HOT = new THREE.Color("#ffb547"), ION = new THREE.Color("#00d5ff");

/** Particles along the model's flow path. Shows direction and where energy is added; not a simulation. */
function Flow({ flow, electric, count, animate }: { flow: ModelDef["flow"]; electric: boolean; count: number; animate: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const data = useMemo(() => {
    const pts = flow.path.map((p) => new THREE.Vector3(...p));
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const len = cum[cum.length - 1];
    // stable pseudo-random seeds so the cloud looks the same on every mount
    const seed = (i: number) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
    const t = new Float32Array(count), a = new Float32Array(count), r = new Float32Array(count);
    for (let i = 0; i < count; i++) { t[i] = seed(i); a[i] = seed(i + 999) * Math.PI * 2; r[i] = Math.sqrt(seed(i + 1999)); }
    return { pts, cum, len, t, a, r };
  }, [flow, count]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    return g;
  }, [count]);
  useEffect(() => () => geo.dispose(), [geo]);
  const mat = useMemo(() => new THREE.PointsMaterial({ size: 0.05, vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  useEffect(() => () => mat.dispose(), [mat]);

  const P = useMemo(() => new THREE.Vector3(), []), D = useMemo(() => new THREE.Vector3(), []);
  const U = useMemo(() => new THREE.Vector3(), []), W = useMemo(() => new THREE.Vector3(), []), C = useMemo(() => new THREE.Color(), []);
  const write = useCallback((dt: number) => {
    const { pts, cum, len, t, a, r } = data;
    const pos = geo.attributes.position as THREE.BufferAttribute, col = geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      t[i] += (lerpTable(flow.speed, t[i]) * dt * 1.4) / len;
      if (t[i] > 1) t[i] -= 1;
      const s = t[i] * len;
      let k = 1;
      while (k < cum.length - 1 && cum[k] < s) k++;
      const f = (s - cum[k - 1]) / (cum[k] - cum[k - 1]);
      P.lerpVectors(pts[k - 1], pts[k], f);
      D.subVectors(pts[k], pts[k - 1]).normalize();
      U.crossVectors(D, Math.abs(D.y) < 0.9 ? THREE.Object3D.DEFAULT_UP : W.set(1, 0, 0)).normalize();
      W.crossVectors(D, U).normalize();
      const rad = lerpTable(flow.radius, t[i]) * r[i];
      if (flow.planar) P.addScaledVector(W, rad * Math.cos(a[i])).addScaledVector(U, flow.planar * (r[i] * 2 - 1) * Math.sign(Math.sin(a[i])));
      else P.addScaledVector(U, rad * Math.cos(a[i])).addScaledVector(W, rad * Math.sin(a[i]));
      pos.setXYZ(i, P.x, P.y, P.z);
      if (electric) C.copy(ION);
      else if (flow.heat === undefined || t[i] < flow.heat) C.copy(COOL);
      else C.copy(HOT).lerp(COOL, Math.min(1, Math.max(0, (t[i] - flow.heat) / (1 - flow.heat)) * 0.45));
      const fade = Math.min(1, t[i] * 12, (1 - t[i]) * 6);
      col.setXYZ(i, C.r * fade, C.g * fade, C.b * fade);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }, [data, geo, count, flow, electric, P, D, U, W, C]);
  useLayoutEffect(() => { write(0); invalidate(); }, [write, invalidate]);
  useFrame((_, dt) => { if (animate) write(Math.min(dt, 0.05)); });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

/** Renderer counters for the performance readout: frame rate, draw calls, triangles. */
function Stats({ out }: { out: React.RefObject<HTMLSpanElement | null> }) {
  const gl = useThree((s) => s.gl);
  const acc = useRef({ t: 0, n: 0 });
  useFrame((_, dt) => {
    const a = acc.current;
    a.t += dt; a.n++;
    if (a.t < 0.5 || !out.current) return;
    const { calls, triangles } = gl.info.render;
    out.current.textContent = `${Math.round(a.n / a.t)} fps · ${calls} draws · ${(triangles / 1000).toFixed(0)}k tris`;
    a.t = 0; a.n = 0;
  });
  return null;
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

/** Projects each part's anchor to canvas pixels and moves its DOM marker; runs only on rendered frames.
 *  Overlapping markers are nudged apart vertically so labels stay readable from any angle. */
function MarkerProjector({ anchors, buttons, hidden, labels }: { anchors: React.RefObject<Anchors>; buttons: React.RefObject<Buttons>; hidden: ReadonlySet<string>; labels: boolean }) {
  const { camera, size, invalidate } = useThree();
  // label widths change when fonts arrive or labels toggle; re-run the layout then
  useEffect(() => { void document.fonts?.ready.then(() => invalidate()); }, [invalidate]);
  useEffect(() => { requestAnimationFrame(() => invalidate()); }, [labels, invalidate]);
  useFrame(() => {
    const live: { el: HTMLElement; x: number; y: number; w: number; h: number; z: number }[] = [];
    for (const [id, el] of buttons.current) {
      const a = anchors.current.get(id);
      if (!a || hidden.has(id)) { el.style.visibility = "hidden"; continue; }
      a.getWorldPosition(_v).project(camera);
      if (_v.z > 1 || Math.abs(_v.x) > 1.05 || Math.abs(_v.y) > 1.05) { el.style.visibility = "hidden"; continue; }
      live.push({ el, x: ((_v.x + 1) / 2) * size.width, y: ((1 - _v.y) / 2) * size.height, w: el.offsetWidth, h: el.offsetHeight, z: _v.z });
    }
    live.sort((p, q) => p.y - q.y);
    const placed: typeof live = [];
    for (const m of live) {
      for (let guard = 0; guard < 8; guard++) {
        const hit = placed.find((o) => Math.abs(o.x - m.x) < (o.w + m.w) / 2 + 4 && Math.abs(o.y - m.y) < (o.h + m.h) / 2 + 2);
        if (!hit) break;
        m.y = hit.y + (hit.h + m.h) / 2 + 2;
      }
      placed.push(m);
      m.el.style.visibility = "visible";
      m.el.style.transform = `translate(${m.x}px, ${m.y}px) translate(-50%, -50%)`;
      m.el.style.zIndex = String(Math.round((1 - m.z) * 1000));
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
  const [flowOn, setFlowOn] = useState(false);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [partsOpen, setPartsOpen] = useState(false);
  const [statsOn, setStatsOn] = useState(false);
  const [full, setFull] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const statsOut = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.().catch(() => {});
  };
  const toggleHidden = (id: string) => setHidden((h) => { const n = new Set(h); if (n.has(id)) n.delete(id); else n.add(id); return n; });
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
  useEffect(() => { goPreset("iso"); setExplode(false); setSection(false); setHidden(new Set()); }, [model, goPreset]);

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
    selected, hovered, setHovered, select: onSelect, explode: explode ? 1 : 0, section, labels, hidden, reducedMotion, quality,
    order: Object.fromEntries(def.components.map((c, i) => [c.id, i + 1])),
    names: Object.fromEntries(def.components.map((c) => [c.id, c.name])),
    register, registerAnchor,
  }), [selected, hovered, onSelect, explode, section, labels, hidden, reducedMotion, quality, def, register, registerAnchor]);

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
  const live = spin || ((flowOn || statsOn) && !reducedMotion);
  const particles = quality === "high" ? 900 : quality === "balanced" ? 500 : 220;
  const tool = "grid size-8 cursor-pointer place-items-center rounded-[6px] text-text-2 transition-colors hover:bg-white/8 hover:text-text aria-pressed:bg-accent/20 aria-pressed:text-accent-ink";
  return (
    <ViewerCtx.Provider value={state}>
      <div ref={root} className={cx("relative overflow-hidden", full && "bg-bg", className)}>
        {webgl === null ? <div className="skeleton absolute inset-0" /> : (
          <Canvas
            frameloop={live ? "always" : "demand"}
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
            <MarkerProjector anchors={anchors} buttons={buttons} hidden={hidden} labels={labels} />
            {flowOn && <Flow key={model} flow={def.flow} electric={def.family === "electric"} count={particles} animate={!reducedMotion} />}
            {statsOn && <Stats out={statsOut} />}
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
            <button key={p} onClick={() => goPreset(p)} className="hidden h-8 sm:block cursor-pointer rounded-[6px] px-2 text-[11px] text-text-2 transition-colors hover:bg-white/8 hover:text-text">
              {{ iso: "3/4", side: "Side", end: "End", top: "Top" }[p]}
            </button>
          ))}
          {!compact && <span aria-hidden className="mx-1 hidden h-4 w-px bg-white/10 sm:block" />}
          <button className={tool} aria-pressed={explode} onClick={() => setExplode((e) => !e)} title="Exploded view" aria-label="Exploded view"><Layers size={16} strokeWidth={1.5} /></button>
          <button className={tool} aria-pressed={section} onClick={() => setSection((s) => !s)} title="Section cut" aria-label="Section cut"><Scissors size={16} strokeWidth={1.5} /></button>
          <button className={tool} aria-pressed={flowOn} onClick={() => setFlowOn((f) => !f)} title="Conceptual flow" aria-label="Conceptual flow"><Wind size={16} strokeWidth={1.5} /></button>
          {!compact && <button className={tool} aria-pressed={partsOpen} aria-expanded={partsOpen} onClick={() => setPartsOpen((o) => !o)} title="Show or hide components" aria-label="Show or hide components"><ListChecks size={16} strokeWidth={1.5} /></button>}
          <button className={tool} aria-pressed={labels} onClick={() => setLabels((l) => !l)} title="Labels" aria-label="Show labels">{labels ? <Eye size={16} strokeWidth={1.5} /> : <EyeOff size={16} strokeWidth={1.5} />}</button>
          <button className={tool} disabled={!selected} onClick={() => selected && focus(selected)} title="Focus selected component" aria-label="Focus selected component"><Crosshair size={16} strokeWidth={1.5} /></button>
          <button className={tool} onClick={() => { onSelect(null); goPreset("iso"); }} title="Reset camera" aria-label="Reset camera"><RotateCcw size={16} strokeWidth={1.5} /></button>
          {!compact && <button className={cx(tool, "max-sm:hidden")} aria-pressed={statsOn} onClick={() => setStatsOn((o) => !o)} title="Performance readout" aria-label="Performance readout"><Activity size={16} strokeWidth={1.5} /></button>}
          <button className={tool} aria-pressed={full} onClick={toggleFull} title={full ? "Exit full screen" : "Full screen"} aria-label={full ? "Exit full screen" : "Full screen"}>{full ? <Shrink size={16} strokeWidth={1.5} /> : <Expand size={16} strokeWidth={1.5} />}</button>
          {compact && <Link href={`/explorer?model=${model}`} className={tool} title="Open in Propulsion Explorer" aria-label="Open in Propulsion Explorer"><Maximize2 size={16} strokeWidth={1.5} /></Link>}
        </div>
        {partsOpen && !compact && (
          <div className="absolute top-14 right-3 w-60 rounded-[8px] border border-white/10 bg-black/70 p-2 text-[12px] backdrop-blur-md">
            <div className="mb-1 flex items-center justify-between px-1 text-text-3">
              <span>Visible components</span>
              <button className="cursor-pointer rounded px-1 text-accent-ink hover:underline disabled:opacity-40" disabled={!hidden.size} onClick={() => setHidden(new Set())}>Show all</button>
            </div>
            {def.components.map((c, i) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-[6px] px-1 py-1 text-text-2 hover:bg-white/6 hover:text-text">
                <input type="checkbox" className="accent-[#168bff]" checked={!hidden.has(c.id)} onChange={() => toggleHidden(c.id)} />
                <span className="num w-4 text-text-3">{i + 1}</span>{c.name}
              </label>
            ))}
          </div>
        )}
        {(flowOn || statsOn) && (
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-col gap-1 text-[11px]">
            {statsOn && <span ref={statsOut} className="num w-fit rounded-[6px] bg-black/55 px-2 py-1 text-text-2">measuring…</span>}
            {flowOn && <span className="w-fit max-w-[320px] rounded-[6px] bg-black/55 px-2 py-1 text-text-2">
              Conceptual flow: direction{def.family === "electric" ? " of the ion stream" : " and where energy is added (amber)"}. Not a simulation.
            </span>}
          </div>
        )}
      </div>
    </ViewerCtx.Provider>
  );
}
