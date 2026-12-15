"use client";
import { Copy, Database, Save, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AXIS, baseLayout, Chart } from "@/components/chart";
import { KindMark } from "@/components/provenance";
import { SaveToNotebook } from "@/components/notebook";
import { Button, cx, inputBase, inputCls, Panel } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { bounds, decodeScenario, encodeScenario, evaluate, INPUTS, RELATIONS, SimError, sweep, tornado, type InKey, type Rel, type Scenario } from "@/lib/sim";
import type { SystemDetail, SystemSummary } from "@/lib/types";
import { convert, formatNumber, UNIT_FACTORS } from "@/lib/units";

const STORE = "aerion.scenarios";
const DEFAULT: Scenario = { name: "", rel: "isp", values: {}, units: { thrust_n: "kN", mass_kg: "kg", input_power_w: "kW" }, unc: {} };
export const COND_LABEL = { vacuum: "vacuum", sea_level: "sea level", operating_point: "electric operating point" } as const;
export type LoadCond = keyof typeof COND_LABEL;

function unitOf(k: InKey, s: Scenario) { return s.units[k] ?? INPUTS[k].units[0]; }
function si(k: InKey, s: Scenario) { return convert(Number(s.values[k]), unitOf(k, s), INPUTS[k].si); }
function outUnit(rel: Rel, y: number) {
  const u = RELATIONS[rel].unit;
  if (u === "W") return Math.abs(y) >= 1e6 ? "MW" : Math.abs(y) >= 1e3 ? "kW" : "W";
  return u;
}
const show = (y: number, u: string) => formatNumber(y / (UNIT_FACTORS[u] ?? 1), 4);

function readSaved(): Scenario[] {
  try { return JSON.parse(localStorage.getItem(STORE) ?? "[]") as Scenario[]; } catch { return []; }
}

/** Picks inputs from one stored record at one condition: thrust, Isp and power must share it; mass is condition-free. */
// stored SI values carry conversion noise (110093.48497…); 7 significant figures is beyond any source's precision
const sig = (v: number) => String(+v.toPrecision(7));

export function fromRecord(d: SystemDetail, cond: LoadCond): { values: Scenario["values"]; units: Scenario["units"]; note: string } | null {
  const at = d.specs.filter((s) => s.condition === cond);
  const thrust = at.find((s) => s.parameter === "thrust");
  const op = cond === "operating_point" ? thrust?.operating_point : undefined;
  const same = (p: string) => at.find((s) => s.parameter === p && (cond !== "operating_point" || s.operating_point === op));
  const isp = same("isp"), power = same("power"), mass = d.specs.find((s) => s.parameter === "mass");
  if (!thrust && !isp) return null;
  const values: Scenario["values"] = {}, units: Scenario["units"] = {};
  if (thrust) { values.thrust_n = sig(thrust.value); units.thrust_n = "N"; }
  if (isp) values.isp_s = sig(isp.value);
  if (power) { values.input_power_w = sig(power.value); units.input_power_w = "W"; }
  if (mass) { values.mass_kg = sig(mass.value); units.mass_kg = "kg"; }
  const approx = [thrust, isp, power, mass].some((s) => s?.bound);
  return { values, units, note: `${d.name}, ${COND_LABEL[cond]}${op ? ` (${op})` : ""}${approx ? ", includes approximate values" : ""}` };
}

export function SimulationStudio() {
  const [s, setS] = useState<Scenario>(DEFAULT);
  const [saved, setSaved] = useState<Scenario[]>([]);
  const [sweepKey, setSweepKey] = useState<InKey | null>(null);
  const [span, setSpan] = useState(50);
  const [copied, setCopied] = useState(false);
  const [loadMsg, setLoadMsg] = useState<string | null>(null);
  const systems = useApi<{ items: SystemSummary[] }>("/api/systems?sort=name");
  const [pick, setPick] = useState({ slug: "", cond: "vacuum" as LoadCond });

  // a shared link (?s=…) restores the exact inputs; saved scenarios live in this browser; "Save to notebook" stores one in the database
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("s");
    const fromUrl = t ? decodeScenario(t) : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only state
    setSaved(readSaved());
    if (fromUrl) { setS(fromUrl); requestAnimationFrame(() => document.getElementById("studio")?.scrollIntoView()); }
  }, []);

  const r = RELATIONS[s.rel];
  const key = sweepKey && r.inputs.includes(sweepKey) ? sweepKey : r.inputs[0];
  type Ok = { x: Record<InKey, number>; y: number; unc: Partial<Record<InKey, number>>; b: { lo: number; hi: number }; t: ReturnType<typeof tornado> };
  const calc = useMemo((): { missing: InKey[] } | { error: string } | Ok => {
    const missing = r.inputs.filter((k) => !(Number(s.values[k]) > 0));
    if (missing.length) return { missing };
    const x = Object.fromEntries(r.inputs.map((k) => [k, si(k, s)])) as Record<InKey, number>;
    const unc = Object.fromEntries(r.inputs.map((k) => [k, Math.min(0.9, Math.max(0, Number(s.unc[k] ?? 0) / 100))]));
    try {
      const y = evaluate(s.rel, x);
      return { x, y, unc, b: bounds(s.rel, x, unc), t: tornado(s.rel, x, 0.1) };
    } catch (e) { return { error: (e as SimError).message }; }
  }, [s, r]);

  const set = (patch: Partial<Scenario>) => { setS((o) => ({ ...o, ...patch })); setCopied(false); };
  const setIn = (field: "values" | "units" | "unc", k: InKey, v: string) => set({ [field]: { ...s[field], [k]: v }, origin: field === "unc" ? s.origin : undefined });

  const loadRecord = async () => {
    setLoadMsg(null);
    try {
      const d = await api<SystemDetail>(`/api/systems/${pick.slug}`);
      const got = fromRecord(d, pick.cond);
      if (!got) { setLoadMsg(`${d.name} has no thrust or Isp stored at ${COND_LABEL[pick.cond]}.`); return; }
      set({ values: { ...s.values, ...got.values }, units: { ...s.units, ...got.units }, origin: got.note });
    } catch { setLoadMsg("Could not load that record. Try again."); }
  };
  const persist = (list: Scenario[]) => { setSaved(list); localStorage.setItem(STORE, JSON.stringify(list)); };
  const save = () => {
    const name = s.name.trim() || `${r.output} ${new Date().toLocaleString()}`;
    persist([{ ...s, name, saved: new Date().toISOString() }, ...saved.filter((x) => x.name !== name)].slice(0, 30));
    set({ name });
  };
  const share = async () => {
    const url = `${location.origin}/analysis?s=${encodeScenario(s)}#studio`;
    history.replaceState(null, "", url);
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); }
  };

  const ok = "y" in calc ? calc : null;
  const u = ok ? outUnit(s.rel, ok.y) : r.unit;
  const sw = useMemo(() => {
    if (!ok) return null;
    const x0 = ok.x[key], from = x0 * (1 - span / 100), to = x0 * (1 + span / 100);
    const line = sweep(s.rel, ok.x, key, from, to);
    const lo = line.x.map((v) => bounds(s.rel, { ...ok.x, [key]: v }, { ...ok.unc, [key]: 0 }).lo);
    const hi = line.x.map((v) => bounds(s.rel, { ...ok.x, [key]: v }, { ...ok.unc, [key]: 0 }).hi);
    const iu = unitOf(key, s), k = UNIT_FACTORS[u] ?? 1, ki = UNIT_FACTORS[iu] ?? 1;
    const xs = line.x.map((v) => v / ki);
    const band = r.inputs.some((i) => i !== key && Number(s.unc[i]) > 0);
    return {
      data: [
        ...(band ? [{ type: "scatter", mode: "lines", x: [...xs, ...xs.slice().reverse()], y: [...hi, ...lo.slice().reverse()].map((v) => v / k), fill: "toself", fillcolor: "rgba(22,139,255,0.12)", line: { width: 0 }, hoverinfo: "skip", name: "Range from other inputs" }] : []),
        { type: "scatter", mode: "lines", x: xs, y: line.y.map((v) => v / k), line: { color: "#168bff", width: 2 }, name: r.output, hovertemplate: `${INPUTS[key].symbol} %{x:,.4~g} ${iu}<br>${r.output} %{y:,.4~g} ${u === "-" ? "" : u}<extra></extra>` },
        { type: "scatter", mode: "markers", x: [ok.x[key] / ki], y: [ok.y / k], marker: { color: "#ffb547", size: 9 }, name: "Current inputs", hoverinfo: "skip" },
      ],
      layout: baseLayout({
        xaxis: { ...AXIS, title: { ...AXIS.title, text: `${INPUTS[key].label} (${iu})` } },
        yaxis: { ...AXIS, title: { ...AXIS.title, text: `${r.output}${u === "-" ? "" : ` (${u})`}` } },
        showlegend: band, margin: { l: 64, r: 16, t: band ? 32 : 12, b: 52 },
      }),
    };
  }, [ok, key, span, s, r, u]);

  return (
    <Panel id="studio" title="Simulation Studio" aside="Analytic relations, computed in your browser">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <label className="flex flex-col gap-1.5 text-[12px] text-text-2">
            Relation
            <select value={s.rel} onChange={(e) => set({ rel: e.target.value as Rel })} className={inputCls}>
              {(Object.keys(RELATIONS) as Rel[]).map((k) => <option key={k} value={k}>{RELATIONS[k].label}</option>)}
            </select>
          </label>
          <p className="num text-[13px] text-cyan">{r.formula}</p>

          <div className="space-y-3">
            <div className="grid grid-cols-[minmax(0,1fr)_88px_64px] gap-2 text-[12px] text-text-3"><span>Input</span><span>Unit</span><span title="Plus or minus, as a percentage of the value">± %</span></div>
            {r.inputs.map((k) => (
              <div key={k} className="grid grid-cols-[minmax(0,1fr)_88px_64px] items-center gap-2">
                <input aria-label={INPUTS[k].label} placeholder={INPUTS[k].label} inputMode="decimal" type="number" min="0" step="any"
                  value={s.values[k] ?? ""} onChange={(e) => setIn("values", k, e.target.value)} className={cx(inputCls, "num")} />
                {INPUTS[k].units.length > 1
                  ? <select aria-label={`${INPUTS[k].label} unit`} value={unitOf(k, s)} onChange={(e) => {
                      const v = Number(s.values[k]);
                      // keep the physical value when the unit changes
                      set({ units: { ...s.units, [k]: e.target.value }, values: { ...s.values, [k]: v > 0 ? String(+convert(v, unitOf(k, s), e.target.value).toPrecision(8)) : s.values[k] } });
                    }} className={cx(inputBase, "w-full")}>{INPUTS[k].units.map((x) => <option key={x}>{x}</option>)}</select>
                  : <span className="num px-2 text-[13px] text-text-3">{INPUTS[k].units[0]}</span>}
                <input aria-label={`${INPUTS[k].label} uncertainty, plus or minus percent`} inputMode="decimal" type="number" min="0" max="90" step="any" placeholder="0"
                  value={s.unc[k] ?? ""} onChange={(e) => setIn("unc", k, e.target.value)} className={cx(inputCls, "num")} />
              </div>
            ))}
          </div>

          <div className="rounded-[var(--radius-control)] border border-line p-3">
            <p className="mb-2 flex items-center gap-2 text-[12px] text-text-2"><Database size={14} aria-hidden className="text-text-3" />Fill from a stored record</p>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <select aria-label="Record to load" value={pick.slug} onChange={(e) => setPick({ ...pick, slug: e.target.value })} className={inputCls}>
                <option value="">Choose a system</option>
                {systems.data?.items.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
              </select>
              <select aria-label="Condition to load" value={pick.cond} onChange={(e) => setPick({ ...pick, cond: e.target.value as LoadCond })} className={inputBase}>
                {(Object.keys(COND_LABEL) as LoadCond[]).map((c) => <option key={c} value={c}>{COND_LABEL[c]}</option>)}
              </select>
            </div>
            <Button size="sm" className="mt-2" disabled={!pick.slug} onClick={loadRecord}>Use these values</Button>
            {loadMsg && <p role="status" className="mt-2 text-[12px] text-amber">{loadMsg}</p>}
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div aria-live="polite" className="rounded-[var(--radius-control)] border border-line bg-bg p-4">
            {"missing" in calc && <p className="text-[13px] text-text-3">Enter {calc.missing.map((k) => INPUTS[k].label.toLowerCase()).join(" and ")} to see the result.</p>}
            {"error" in calc && <p role="alert" className="text-[13px] text-danger">{calc.error}</p>}
            {ok && (
              <>
                <p className="text-[12px] text-text-3">{r.output}</p>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <KindMark kind="calculated" />
                  <span className="num text-[28px] leading-none text-text">{show(ok.y, u)}</span>
                  <span className="num text-text-3">{u === "-" ? "" : u}</span>
                  {ok.b.hi - ok.b.lo > 0 && <span className="num text-[13px] text-text-2">range {show(ok.b.lo, u)} to {show(ok.b.hi, u)}</span>}
                </p>
                <ul className="mt-3 list-disc space-y-1 pl-4 text-[12px] text-text-3">
                  {r.assumptions.map((a) => <li key={a}>{a}</li>)}
                  <li>g₀ = 9.80665 m/s²</li>
                  {ok.b.hi - ok.b.lo > 0 && <li>Range is the worst case over the ± input ranges (every corner evaluated), not a statistical confidence interval.</li>}
                  {s.origin && <li>Inputs from {s.origin} (database). Edit any field and this note is dropped.</li>}
                </ul>
              </>
            )}
          </div>

          {ok && sw && (
            <>
              <div className="flex flex-wrap items-center gap-3 text-[12px] text-text-2">
                <label className="flex items-center gap-2">Vary
                  <select value={key} onChange={(e) => setSweepKey(e.target.value as InKey)} className={inputBase}>
                    {r.inputs.map((k) => <option key={k} value={k}>{INPUTS[k].label}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-2">by ±
                  <select value={span} onChange={(e) => setSpan(Number(e.target.value))} className={inputBase}>
                    {[10, 25, 50, 75].map((p) => <option key={p} value={p}>{p}%</option>)}
                  </select>
                </label>
                <span className="text-text-3">Other inputs held at the values above</span>
              </div>
              <Chart data={sw.data} layout={sw.layout} height={300} label={`${r.output} as ${INPUTS[key].label.toLowerCase()} varies by plus or minus ${span} percent`} filename="aerion-sensitivity" />
              {r.inputs.length > 1 && (
                <div>
                  <p className="mb-2 text-[12px] text-text-3">Change in {r.output.toLowerCase()} when one input moves down 10% / up 10%</p>
                  <div className="space-y-1.5">
                    {ok.t.slice().sort((a, b) => Math.max(Math.abs(b.up), Math.abs(b.down)) - Math.max(Math.abs(a.up), Math.abs(a.down))).map((t) => (
                      <div key={t.key} className="grid grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)_auto] sm:grid-cols-[120px_minmax(0,1fr)_minmax(0,1fr)_120px] items-center gap-2 text-[12px]">
                        <span className="text-text-2">{INPUTS[t.key].label}</span>
                        <div className="flex justify-end"><div className="h-2 rounded-l-sm bg-text-3/60" style={{ width: `${Math.min(100, Math.abs(Math.min(t.up, t.down)) * 4)}%` }} /></div>
                        <div><div className="h-2 rounded-r-sm bg-accent" style={{ width: `${Math.min(100, Math.max(t.up, t.down) * 4)}%` }} /></div>
                        <span className="num text-right text-text-3">{t.down > 0 ? "+" : ""}{t.down.toFixed(1)}% / {t.up > 0 ? "+" : ""}{t.up.toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <input aria-label="Scenario name" placeholder="Scenario name" value={s.name} onChange={(e) => set({ name: e.target.value })} className={cx(inputBase, "w-56")} />
            <Button size="sm" onClick={save} disabled={!ok}><Save size={14} aria-hidden />Save scenario</Button>
            <Button size="sm" onClick={share} disabled={!ok}><Copy size={14} aria-hidden />{copied ? "Link copied" : "Copy link"}</Button>
            <SaveToNotebook disabled={!ok} make={() => ({
              title: s.name.trim() || r.label, tags: ["scenario"], systems: [], papers: [],
              attachment: { kind: "scenario", ref: encodeScenario(s), label: s.name.trim() || r.label },
              body: [`Relation: ${r.label}`, "", `**${r.output}: ${ok ? show(ok.y, u) : "–"} ${u === "-" ? "" : u}**` +
                (ok && ok.b.hi - ok.b.lo > 0 ? ` (worst-case range ${show(ok.b.lo, u)} to ${show(ok.b.hi, u)})` : ""), "", "## Inputs",
                ...r.inputs.map((k) => `- ${INPUTS[k].label}: ${s.values[k]} ${unitOf(k, s)}${Number(s.unc[k]) > 0 ? ` ±${s.unc[k]}%` : ""}`),
                ...(s.origin ? ["", `Inputs loaded from ${s.origin}.`] : []), "", "Analytic relation computed in the browser by AERION; educational estimate."].join("\n"),
            })} />
          </div>
          {saved.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-[13px]">
                <thead><tr className="border-b border-line text-left text-[12px] text-text-3">
                  <th className="py-2 pr-2 font-normal">Saved in this browser</th><th className="px-2 py-2 font-normal">Relation</th><th className="px-2 py-2 text-right font-normal">Result</th><th className="w-16" />
                </tr></thead>
                <tbody>
                  {saved.map((x) => {
                    let res = "–";
                    try {
                      const ins = Object.fromEntries(RELATIONS[x.rel].inputs.map((k) => [k, si(k, x)]));
                      const y = evaluate(x.rel, ins), uu = outUnit(x.rel, y);
                      res = `${show(y, uu)}${uu === "-" ? "" : ` ${uu}`}`;
                    } catch { /* incomplete scenario */ }
                    return (
                      <tr key={x.name} className="border-b border-line last:border-0">
                        <td className="py-2 pr-2"><button className="cursor-pointer text-left text-accent-ink hover:underline" onClick={() => setS(x)}>{x.name}</button></td>
                        <td className="px-2 py-2 text-text-2">{RELATIONS[x.rel].output}</td>
                        <td className="num px-2 py-2 text-right text-text">{res}</td>
                        <td className="py-2 text-right">
                          <button aria-label={`Delete ${x.name}`} className="cursor-pointer rounded p-1 text-text-3 hover:text-danger" onClick={() => persist(saved.filter((y) => y.name !== x.name))}><Trash2 size={14} /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}

const QUANTITIES: Record<string, string[]> = {
  Force: ["N", "mN", "kN", "MN", "lbf", "klbf"],
  Mass: ["kg", "t", "lb"],
  Power: ["W", "kW", "MW", "hp"],
  Pressure: ["Pa", "kPa", "MPa", "bar", "psi"],
  Length: ["m", "ft", "in"],
  "Thrust-specific fuel consumption": ["g/(kN·s)", "kg/(N·s)"],
  "Brake-specific fuel consumption": ["g/kWh", "kg/J"],
};

export function UnitConverter() {
  const [q, setQ] = useState("Force");
  const [v, setV] = useState("1");
  const [from, setFrom] = useState("kN");
  const [to, setTo] = useState("lbf");
  const units = QUANTITIES[q];
  const n = Number(v);
  const out = v !== "" && isFinite(n) ? convert(n, from, to) : null;
  return (
    <Panel title="Unit converter" aside="Exact factors, SI base">
      <div className="space-y-3 text-[12px] text-text-2">
        <select aria-label="Quantity" value={q} onChange={(e) => { const u = QUANTITIES[e.target.value]; setQ(e.target.value); setFrom(u[0]); setTo(u[1]); }} className={inputCls}>
          {Object.keys(QUANTITIES).map((k) => <option key={k}>{k}</option>)}
        </select>
        <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-2">
          <input aria-label="Value" inputMode="decimal" type="number" step="any" value={v} onChange={(e) => setV(e.target.value)} className={cx(inputCls, "num")} />
          <select aria-label="From unit" value={from} onChange={(e) => setFrom(e.target.value)} className={inputBase}>{units.map((x) => <option key={x}>{x}</option>)}</select>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_110px] items-center gap-2">
          <output className="num block truncate text-[18px] text-text" aria-live="polite">{out === null ? "–" : formatNumber(out, 6)}</output>
          <select aria-label="To unit" value={to} onChange={(e) => setTo(e.target.value)} className={inputBase}>{units.map((x) => <option key={x}>{x}</option>)}</select>
        </div>
        <p className="text-text-3">1 lbf = 4.4482216 N (exact via 0.45359237 kg and g₀). 1 hp is mechanical horsepower (550 ft·lbf/s).</p>
      </div>
    </Panel>
  );
}
