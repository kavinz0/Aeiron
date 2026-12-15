"use client";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Copy } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { KindMark } from "@/components/provenance";
import { SaveToNotebook } from "@/components/notebook";
import { COND_LABEL, fromRecord, type LoadCond } from "@/components/studio";
import { Button, cx, inputBase, inputCls, Panel } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { circularSpeed, escape, hohmann, R_EARTH, size } from "@/lib/mission";
import type { SystemDetail, SystemSummary } from "@/lib/types";
import { formatNumber, G0 } from "@/lib/units";

type Kind = "transfer" | "escape" | "ascent" | "custom";
interface State {
  name: string; kind: Kind;
  h1: string; h2: string; h: string; losses: string; dv: string; margin: string;
  payload: string; dry: string; tank: string;
  thrust: string; isp: string; engineMass: string; engines: string; origin: string;
}
const START: State = { name: "", kind: "transfer", h1: "", h2: "", h: "", losses: "", dv: "", margin: "5", payload: "", dry: "", tank: "", thrust: "", isp: "", engineMass: "", engines: "1", origin: "" };
const STEPS = ["Mission", "Vehicle", "Propulsion", "Δv budget", "Propellant", "Burn", "Review"] as const;
const KINDS: { value: Kind; label: string; hint: string }[] = [
  { value: "transfer", label: "Orbit change", hint: "Hohmann transfer between two circular, coplanar Earth orbits" },
  { value: "escape", label: "Earth escape", hint: "One impulsive burn from a circular orbit to escape speed" },
  { value: "ascent", label: "Launch to orbit", hint: "Circular orbital speed plus the losses you enter" },
  { value: "custom", label: "Custom Δv", hint: "You supply the Δv, for example from a published budget" },
];

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const pos = (s: string) => num(s) > 0;
const nonneg = (s: string) => num(s) >= 0;
const b64 = (s: State) => btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function unb64(t: string): State | null {
  try { const s = JSON.parse(decodeURIComponent(escape_(atob(t.replace(/-/g, "+").replace(/_/g, "/"))))); return s && typeof s === "object" ? { ...START, ...s } : null; } catch { return null; }
}
const escape_ = (s: string) => globalThis.escape(s);

function duration(s: number) {
  if (s < 120) return `${formatNumber(s, 3)} s`;
  if (s < 7200) return `${formatNumber(s / 60, 3)} min`;
  if (s < 3 * 86400) return `${formatNumber(s / 3600, 3)} h`;
  return `${formatNumber(s / 86400, 3)} days`;
}
const kg = (m: number) => (m >= 1e4 ? `${formatNumber(m / 1000, 4)} t` : `${formatNumber(m, 4)} kg`);

function Field({ label, unit, value, onChange, hint, id }: { label: string; unit: string; value: string; onChange: (v: string) => void; hint?: string; id: string }) {
  return (
    <div className="flex flex-col gap-1.5 text-[12px] text-text-2">
      <label htmlFor={id}>{label}</label>
      <div className="flex items-center gap-2">
        <input id={id} type="number" inputMode="decimal" min="0" step="any" value={value} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, "num")} />
        <span className="num w-14 shrink-0 text-text-3">{unit}</span>
      </div>
      {hint && <span className="text-text-3">{hint}</span>}
    </div>
  );
}

/** Earth, the two circular orbits and the transfer half-ellipse, to scale. */
function OrbitDiagram({ r1, r2, kind }: { r1: number; r2?: number; kind: Kind }) {
  const rMax = Math.max(r1, r2 ?? r1) * (kind === "escape" ? 1.6 : 1.08);
  const k = 130 / rMax, C = 150;
  // half ellipse from the start orbit to the target, apsides on the horizontal line through Earth
  const a = r2 ? (r1 + r2) / 2 : 0, b = r2 ? Math.sqrt(r1 * r2) : 0;
  return (
    <svg viewBox="0 0 300 300" className="mx-auto w-full max-w-[300px]" role="img" aria-label="Orbit diagram to scale: Earth, the starting orbit and the transfer path">
      <circle cx={C} cy={C} r={R_EARTH * k} fill="#101f32" stroke="rgba(164,179,199,0.3)" />
      <circle cx={C} cy={C} r={r1 * k} fill="none" stroke="#a4b3c7" strokeDasharray="3 3" />
      {r2 && <circle cx={C} cy={C} r={r2 * k} fill="none" stroke="#a4b3c7" strokeDasharray="3 3" />}
      {r2 && kind === "transfer" && (
        <path d={`M ${C + r1 * k} ${C} A ${a * k} ${b * k} 0 0 0 ${C - r2 * k} ${C}`} fill="none" stroke="#168bff" strokeWidth={2} />
      )}
      {kind === "escape" && <path d={`M ${C + r1 * k} ${C} Q ${C + r1 * k * 1.4} ${C - r1 * k * 0.9} ${C + rMax * k * 0.98} ${C - rMax * k * 0.95}`} fill="none" stroke="#168bff" strokeWidth={2} />}
      {kind === "ascent" && <path d={`M ${C} ${C - R_EARTH * k} Q ${C + r1 * k * 0.6} ${C - r1 * k * 1.05} ${C + r1 * k} ${C}`} fill="none" stroke="#168bff" strokeWidth={2} />}
      <circle cx={C + r1 * k} cy={C} r={3.5} fill="#ffb547" />
      <text x={C} y={292} textAnchor="middle" fontSize="10" fill="#7f90a6">Scale: Earth radius {Math.round(R_EARTH / 1000).toLocaleString()} km</text>
    </svg>
  );
}

export function MissionLab() {
  const [s, setS] = useState<State>(START);
  const [step, setStep] = useState(0);
  const [copied, setCopied] = useState(false);
  const systems = useApi<{ items: SystemSummary[] }>("/api/systems?sort=name");
  const [pick, setPick] = useState({ slug: "", cond: "vacuum" as LoadCond, msg: "" });
  const set = (p: Partial<State>) => { setS((o) => ({ ...o, ...p })); setCopied(false); };
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("m");
    const got = t ? unb64(t) : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a shared plan in the browser
    if (got) { setS(got); setStep(STEPS.length - 1); }
  }, []);

  const mission = useMemo(() => {
    const km = 1000;
    if (s.kind === "transfer" && nonneg(s.h1) && nonneg(s.h2) && num(s.h1) !== num(s.h2)) {
      const h = hohmann(num(s.h1) * km, num(s.h2) * km);
      return { dv: h.total, r1: h.r1, r2: h.r2, lines: [[`First burn at ${s.h1} km`, h.dv1], [`Second burn at ${s.h2} km`, h.dv2]] as [string, number][], note: `Transfer time ${duration(h.tof)} (half the transfer ellipse).` };
    }
    if (s.kind === "escape" && nonneg(s.h)) {
      const e = escape(num(s.h) * km);
      return { dv: e.total, r1: e.r, lines: [[`Escape burn at ${s.h} km`, e.total]] as [string, number][], note: "Reaches escape speed exactly (zero excess speed); a departure to another planet needs more." };
    }
    if (s.kind === "ascent" && nonneg(s.h) && nonneg(s.losses)) {
      const v = circularSpeed(num(s.h) * km);
      return { dv: v + num(s.losses) * km, r1: R_EARTH + num(s.h) * km, lines: [[`Circular speed at ${s.h} km`, v], ["Gravity, drag and steering losses (your estimate)", num(s.losses) * km]] as [string, number][], note: "Earth's rotation is ignored. A launch eastward from low latitude needs less; a polar launch more." };
    }
    if (s.kind === "custom" && pos(s.dv)) return { dv: num(s.dv) * km, lines: [["Δv you entered", num(s.dv) * km]] as [string, number][], note: "Source of this Δv is yours to record." };
    return null;
  }, [s]);
  const margin = Math.max(0, num(s.margin) || 0) / 100;
  const total = mission ? mission.dv * (1 + margin) : null;
  const vehicleOk = pos(s.payload) && nonneg(s.dry || "0") && nonneg(s.tank || "0");
  const propOk = pos(s.thrust) && pos(s.isp) && nonneg(s.engineMass || "0") && Number.isInteger(num(s.engines)) && num(s.engines) >= 1;
  const result = useMemo(() => total && vehicleOk && propOk ? size({
    payload: num(s.payload), dry: num(s.dry || "0"), tankFraction: num(s.tank || "0") / 100, engineMass: num(s.engineMass || "0"),
    engines: num(s.engines), isp: num(s.isp), thrust: num(s.thrust), dv: total,
  }) : null, [total, vehicleOk, propOk, s]);
  const ready = [!!mission, vehicleOk, propOk, !!total, !!result, !!result?.ok, !!result?.ok];

  const loadRecord = async () => {
    try {
      const d = await api<SystemDetail>(`/api/systems/${pick.slug}`);
      const got = fromRecord(d, pick.cond);
      if (!got?.values.thrust_n || !got.values.isp_s) { setPick({ ...pick, msg: `${d.name} does not have both thrust and Isp stored at ${COND_LABEL[pick.cond]}.` }); return; }
      set({ thrust: got.values.thrust_n, isp: got.values.isp_s, engineMass: got.values.mass_kg ?? "", origin: got.note });
      setPick({ ...pick, msg: "" });
    } catch { setPick({ ...pick, msg: "Could not load that record. Try again." }); }
  };
  const share = async () => {
    const url = `${location.origin}/mission?m=${b64(s)}`;
    history.replaceState(null, "", url);
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); }
  };

  const r = result?.ok ? result : null;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_320px]">
      <nav aria-label="Mission steps">
        <ol className="flex gap-1 overflow-x-auto lg:flex-col">
          {STEPS.map((t, i) => (
            <li key={t} className="shrink-0">
              <button onClick={() => setStep(i)} aria-current={step === i ? "step" : undefined}
                className={cx("flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-left text-[13px] transition-colors",
                  step === i ? "bg-surface-2 text-text" : "text-text-2 hover:bg-surface-2/60 hover:text-text")}>
                <span className={cx("num grid size-5 place-items-center rounded-full text-[11px]", ready[i] ? "bg-accent/20 text-accent-ink" : "bg-surface-3 text-text-3")}>
                  {ready[i] ? <Check size={12} aria-label="complete" /> : i + 1}
                </span>{t}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <Panel title={`${step + 1}. ${STEPS[step]}`}>
        <div className="space-y-5">
          {step === 0 && (
            <>
              <input aria-label="Plan name" placeholder="Plan name (optional)" value={s.name} onChange={(e) => set({ name: e.target.value })} className={inputCls} />
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Mission type">
                {KINDS.map((k) => (
                  <button key={k.value} role="radio" aria-checked={s.kind === k.value} onClick={() => set({ kind: k.value })}
                    className={cx("cursor-pointer rounded-[var(--radius-control)] border p-3 text-left transition-colors",
                      s.kind === k.value ? "border-accent bg-accent/10" : "border-line hover:border-line-strong")}>
                    <span className="block text-[13px] text-text">{k.label}</span><span className="block text-[12px] text-text-3">{k.hint}</span>
                  </button>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {s.kind === "transfer" && <>
                  <Field id="h1" label="Start orbit altitude" unit="km" value={s.h1} onChange={(v) => set({ h1: v })} />
                  <Field id="h2" label="Target orbit altitude" unit="km" value={s.h2} onChange={(v) => set({ h2: v })} hint="35,786 km is geostationary altitude" />
                </>}
                {(s.kind === "escape" || s.kind === "ascent") && <Field id="h" label={s.kind === "escape" ? "Parking orbit altitude" : "Target circular orbit altitude"} unit="km" value={s.h} onChange={(v) => set({ h: v })} />}
                {s.kind === "ascent" && <Field id="loss" label="Ascent losses" unit="km/s" value={s.losses} onChange={(v) => set({ losses: v })} hint="Gravity, drag and steering losses depend on the vehicle and trajectory. Enter a figure you can cite." />}
                {s.kind === "custom" && <Field id="dv" label="Mission Δv" unit="km/s" value={s.dv} onChange={(v) => set({ dv: v })} />}
              </div>
              {s.kind === "transfer" && s.h1 !== "" && s.h1 === s.h2 && <p className="text-[12px] text-amber">Start and target altitudes are the same, so no transfer is needed.</p>}
            </>
          )}
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="pl" label="Payload mass" unit="kg" value={s.payload} onChange={(v) => set({ payload: v })} />
              <Field id="dry" label="Fixed structure mass" unit="kg" value={s.dry} onChange={(v) => set({ dry: v })} hint="Everything that does not scale with propellant, without engines" />
              <Field id="tank" label="Tank and structure fraction" unit="% of mp" value={s.tank} onChange={(v) => set({ tank: v })} hint="Mass that grows with propellant load. 0 ignores it and gives an optimistic answer." />
            </div>
          )}
          {step === 2 && (
            <>
              <div className="rounded-[var(--radius-control)] border border-line p-3">
                <p className="mb-2 text-[12px] text-text-2">Fill from a stored record</p>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <select aria-label="Engine record" value={pick.slug} onChange={(e) => setPick({ ...pick, slug: e.target.value })} className={inputCls}>
                    <option value="">Choose a system</option>
                    {systems.data?.items.filter((x) => x.family !== "air_breathing").map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
                  </select>
                  <select aria-label="Engine condition" value={pick.cond} onChange={(e) => setPick({ ...pick, cond: e.target.value as LoadCond })} className={inputBase}>
                    {(Object.keys(COND_LABEL) as LoadCond[]).map((c) => <option key={c} value={c}>{COND_LABEL[c]}</option>)}
                  </select>
                </div>
                <Button size="sm" className="mt-2" disabled={!pick.slug} onClick={loadRecord}>Use this engine</Button>
                {pick.msg && <p role="status" className="mt-2 text-[12px] text-amber">{pick.msg}</p>}
                <p className="mt-2 text-[12px] text-text-3">Air-breathing engines are left out: they need atmospheric oxygen, so the rocket equation does not apply.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="th" label="Thrust per engine" unit="N" value={s.thrust} onChange={(v) => set({ thrust: v, origin: "" })} />
                <Field id="isp" label="Specific impulse" unit="s" value={s.isp} onChange={(v) => set({ isp: v, origin: "" })} />
                <Field id="em" label="Mass per engine" unit="kg" value={s.engineMass} onChange={(v) => set({ engineMass: v, origin: "" })} />
                <Field id="n" label="Number of engines" unit="" value={s.engines} onChange={(v) => set({ engines: v })} />
              </div>
              {s.origin && <p className="text-[12px] text-text-3">From {s.origin} (database). Editing a field drops this note.</p>}
            </>
          )}
          {step === 3 && (mission ? (
            <>
              <table className="w-full text-[13px]">
                <tbody>
                  {mission.lines.map(([l, v]) => <tr key={l} className="border-b border-line"><td className="py-2 text-text-2">{l}</td><td className="num py-2 text-right text-text">{formatNumber(v / 1000, 4)} km/s</td></tr>)}
                  <tr className="border-b border-line"><td className="py-2 text-text-2">Margin</td><td className="py-2 text-right"><input aria-label="Margin percent" type="number" min="0" step="any" value={s.margin} onChange={(e) => set({ margin: e.target.value })} className={cx(inputBase, "num w-20 text-right")} /> <span className="text-text-3">%</span></td></tr>
                  <tr><td className="py-2 text-text">Total Δv</td><td className="num py-2 text-right text-[16px] text-text"><KindMark kind="calculated" className="mr-1.5" />{formatNumber(total! / 1000, 4)} km/s</td></tr>
                </tbody>
              </table>
              <p className="text-[12px] text-text-3">{mission.note}</p>
            </>
          ) : <p className="text-[13px] text-text-3">Finish step 1 to build the budget.</p>)}
          {step === 4 && (!result ? <p className="text-[13px] text-text-3">Complete steps 1 to 3 to size the propellant.</p> : !result.ok ? (
            <p role="alert" className="flex gap-2 text-[13px] text-amber"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />{result.reason}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {[["Propellant", kg(result.mp)], ["Initial mass", kg(result.m0)], ["Final mass", kg(result.mf)]].map(([l, v]) => (
                  <div key={l} className="rounded-[var(--radius-control)] border border-line p-3"><p className="text-[12px] text-text-3">{l}</p><p className="num mt-1 text-[20px] text-text">{v}</p></div>
                ))}
              </div>
              <div className="flex h-3 overflow-hidden rounded-full" role="img" aria-label="Share of initial mass: propellant, structure and engines, payload">
                <span className="bg-accent" style={{ width: `${(result.mp / result.m0) * 100}%` }} />
                <span className="bg-text-3" style={{ width: `${((result.mf - num(s.payload)) / result.m0) * 100}%` }} />
                <span className="bg-amber" style={{ width: `${(num(s.payload) / result.m0) * 100}%` }} />
              </div>
              <p className="flex flex-wrap gap-4 text-[12px] text-text-2">
                <span><span className="mr-1.5 inline-block size-2 rounded-full bg-accent" />Propellant {((result.mp / result.m0) * 100).toFixed(1)}%</span>
                <span><span className="mr-1.5 inline-block size-2 rounded-full bg-text-3" />Structure and engines {(((result.mf - num(s.payload)) / result.m0) * 100).toFixed(1)}%</span>
                <span><span className="mr-1.5 inline-block size-2 rounded-full bg-amber" />Payload {((num(s.payload) / result.m0) * 100).toFixed(1)}%</span>
              </p>
              <p className="num text-[12px] text-text-3">m₀ / m_f = e^(Δv / (Isp · g₀)) = {formatNumber(result.massRatio, 4)}</p>
            </>
          ))}
          {step === 5 && (r ? (
            <>
              <table className="w-full text-[13px]">
                <tbody>
                  {[["Mass flow, all engines", `${formatNumber(r.mdot, 4)} kg/s`], ["Burn time", duration(r.burn)], ["Acceleration at ignition", `${formatNumber(r.a0, 4)} m/s² (${formatNumber(r.a0 / G0, 3)} g)`], ["Acceleration at burnout", `${formatNumber(r.af, 4)} m/s² (${formatNumber(r.af / G0, 3)} g)`], ["Thrust-to-weight at ignition", formatNumber(r.tw0, 3)]].map(([l, v]) => (
                    <tr key={l} className="border-b border-line last:border-0"><td className="py-2 text-text-2">{l}</td><td className="num py-2 text-right text-text">{v}</td></tr>
                  ))}
                </tbody>
              </table>
              {s.kind === "ascent" && r.tw0 <= 1 && <p className="flex gap-2 text-[13px] text-amber"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />Thrust-to-weight at ignition is {formatNumber(r.tw0, 3)}, so this vehicle cannot lift off from Earth&apos;s surface.</p>}
              {r.burn > 3600 && s.kind !== "ascent" && <p className="text-[12px] text-text-3">A burn this long is far from impulsive: the Δv above assumes instantaneous burns, so a real low-thrust spiral needs more Δv than this estimate.</p>}
            </>
          ) : <p className="text-[13px] text-text-3">Burn figures appear once the propellant step has a result.</p>)}
          {step === 6 && (
            <div className="space-y-4">
              <div className="rounded-[var(--radius-control)] border border-amber/40 bg-amber/5 p-3 text-[12px] text-text-2">
                Educational estimate, not for flight planning. Two-body Earth orbits, coplanar impulsive burns, ideal rocket equation, one stage, standard gravity.
              </div>
              <table className="w-full text-[13px]">
                <tbody>
                  {[["Plan", s.name || "Untitled"], ["Mission", KINDS.find((k) => k.value === s.kind)!.label], ["Total Δv", total ? `${formatNumber(total / 1000, 4)} km/s (margin ${s.margin || 0}%)` : "–"],
                    ["Engine", s.origin || (pos(s.thrust) ? `${s.engines} × ${formatNumber(num(s.thrust), 4)} N, Isp ${s.isp} s (entered)` : "–")],
                    ["Propellant", r ? kg(r.mp) : result && !result.ok ? "Not reachable with one stage" : "–"], ["Initial mass", r ? kg(r.m0) : "–"], ["Burn time", r ? duration(r.burn) : "–"]].map(([l, v]) => (
                    <tr key={l} className="border-b border-line last:border-0"><td className="py-2 pr-3 text-text-2">{l}</td><td className="py-2 text-right text-text">{v}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={share}><Copy size={14} aria-hidden />{copied ? "Link copied" : "Copy link to this plan"}</Button>
                <SaveToNotebook make={() => ({
                  title: s.name.trim() || `${KINDS.find((k) => k.value === s.kind)!.label} plan`, tags: ["mission"], systems: [], papers: [],
                  attachment: { kind: "mission", ref: b64(s), label: s.name.trim() || "Mission plan" },
                  body: [`Mission: ${KINDS.find((k) => k.value === s.kind)!.label}`, "",
                    `- Total Δv: ${total ? `${formatNumber(total / 1000, 4)} km/s (margin ${s.margin || 0}%)` : "not set"}`,
                    `- Engine: ${s.origin || (pos(s.thrust) ? `${s.engines} × ${formatNumber(num(s.thrust), 4)} N, Isp ${s.isp} s (entered)` : "not set")}`,
                    `- Propellant: ${r ? kg(r.mp) : result && !result.ok ? "not reachable with one stage" : "not computed"}`,
                    `- Initial mass: ${r ? kg(r.m0) : "not computed"}`, `- Burn time: ${r ? duration(r.burn) : "not computed"}`, "",
                    "Educational estimate, not for flight planning. Two-body Earth orbits, impulsive burns, ideal rocket equation, one stage."].join("\n"),
                })} />
              </div>
            </div>
          )}
          <div className="flex justify-between border-t border-line pt-4">
            <Button size="sm" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft size={14} aria-hidden />Back</Button>
            {step < STEPS.length - 1 && <Button size="sm" variant="primary" onClick={() => setStep(step + 1)}>Next: {STEPS[step + 1]}<ArrowRight size={14} aria-hidden /></Button>}
          </div>
        </div>
      </Panel>

      <aside className="space-y-6 lg:col-start-2 xl:col-start-auto">
        <Panel title="Orbit sketch">
          {mission?.r1 ? <OrbitDiagram r1={mission.r1} r2={mission.r2} kind={s.kind} /> : <p className="text-[13px] text-text-3">{s.kind === "custom" ? "A custom Δv has no orbit to draw." : "Enter altitudes to draw the orbits to scale."}</p>}
        </Panel>
        <Panel title="Assumptions">
          <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-text-3">
            <li>μ = 3.986004418 × 10¹⁴ m³/s², Earth radius 6,378.137 km (WGS-84).</li>
            <li>Burns are instantaneous and in the orbit plane; no plane changes.</li>
            <li>Single stage: payload, fixed structure, engines and tank mass proportional to propellant.</li>
            <li>Isp is constant through the burn; use the vacuum value for in-space burns.</li>
            <li>g₀ = 9.80665 m/s².</li>
          </ul>
        </Panel>
      </aside>
    </div>
  );
}
