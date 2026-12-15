"use client";
import { Calculator } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AXIS, baseLayout, Chart } from "@/components/chart";
import { SimulationStudio, UnitConverter } from "@/components/studio";
import { GRADE_TEXT, GradeBadge, KindLegend, KindMark } from "@/components/provenance";
import { Button, cx, ErrorState, inputBase, inputCls, LoadingBlock, PageHeader, Panel, Segmented } from "@/components/ui";
import { api, ApiError, useApi } from "@/lib/api";
import { FAMILY_HEX, FAMILY_NAME, FAMILY_ORDER, pairs, SYMBOL } from "@/lib/plots";
import { useSettings } from "@/lib/settings";
import type { Grade, PerfPoint } from "@/lib/types";
import { CHOICES, convert, formatNumber, G0 } from "@/lib/units";

type Cond = "all" | "sea_level" | "vacuum" | "operating_point";
const COND_OPTS: { value: Cond; label: string }[] = [
  { value: "all", label: "All matched" }, { value: "sea_level", label: "Sea level" }, { value: "vacuum", label: "Vacuum" }, { value: "operating_point", label: "Electric points" },
];

function PerformanceMap({ points }: { points: PerfPoint[] }) {
  const { settings } = useSettings();
  const [cond, setCond] = useState<Cond>("all");
  const [scale, setScale] = useState<"log" | "linear">(settings.chartScale);
  const all = useMemo(() => pairs(points, "thrust", "isp"), [points]);
  const shown = all.filter((p) => cond === "all" || p.x.condition === cond);
  const fig = useMemo(() => ({
    data: FAMILY_ORDER.map((fam) => {
      const s = shown.filter((p) => p.family === fam);
      return {
        type: "scatter", mode: "markers", name: FAMILY_NAME[fam], x: s.map((p) => p.x.value), y: s.map((p) => p.y.value),
        marker: { color: FAMILY_HEX[fam], size: 10, symbol: s.map((p) => SYMBOL[p.x.kind]), line: { width: 1.5, color: FAMILY_HEX[fam] } },
        customdata: s.map((p) => [p.name, p.condition, p.x.kind, p.y.kind, `${p.x.confidence}/${p.y.confidence}`]),
        hovertemplate: "<b>%{customdata[0]}</b><br>%{customdata[1]}<br>Thrust %{x:,.4s}N (%{customdata[2]})<br>Isp %{y:,.0f} s (%{customdata[3]})<br>Grades %{customdata[4]}<extra></extra>",
      };
    }).filter((t) => t.x.length),
    layout: baseLayout({
      xaxis: { ...AXIS, type: scale, title: { ...AXIS.title, text: "Thrust (N)" } },
      yaxis: { ...AXIS, type: scale, ...(scale === "log" ? { tickvals: [200, 300, 500, 1000, 2000, 3000, 5000] } : {}), title: { ...AXIS.title, text: "Specific impulse (s)" } },
      margin: { l: 64, r: 16, t: 36, b: 52 },
    }),
  }), [shown, scale]);
  const excluded = points.filter((p) => p.parameter === "thrust" && (p.bound === "~" || p.condition === "unspecified")).length;
  return (
    <Panel
      title="Thrust against specific impulse"
      aside={<Segmented size="sm" label="Axis scale" value={scale} onChange={setScale} options={[{ value: "log", label: "Log" }, { value: "linear", label: "Linear" }]} />}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented size="sm" label="Condition" value={cond} onChange={setCond} options={COND_OPTS} />
        <span className="text-[12px] text-text-3">{shown.length} pairs plotted</span>
      </div>
      <Chart data={fig.data} layout={fig.layout} height={440} label="Scatter of thrust against specific impulse, one point per system and shared condition" filename="aerion-performance-map" />
      <div className="mt-3 space-y-2 text-[12px] text-text-3">
        <KindLegend />
        <p>
          Each point pairs a thrust and an Isp from the same system at the same condition (and, for electric thrusters, the same operating point). Marker shape shows how the thrust is known.
          {excluded > 0 && ` ${excluded} thrust values are left out because they are approximate or have no stated condition.`}
          {" "}Air-breathing engines do not appear: their sources give TSFC or BSFC, not Isp.
        </p>
      </div>
    </Panel>
  );
}

function Quality({ points }: { points: PerfPoint[] }) {
  const rows = (["thrust", "isp", "mass", "power"] as const).map((p) => {
    const ps = points.filter((x) => x.parameter === p);
    const g: Record<Grade, number> = { A: 0, B: 0, C: 0, D: 0 };
    for (const x of ps) g[x.confidence]++;
    return { p, label: ps[0]?.label ?? p, n: ps.length, g, approx: ps.filter((x) => x.bound).length, unspec: ps.filter((x) => x.condition === "unspecified").length };
  });
  return (
    <Panel pad={false} title="Data quality behind the charts">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead><tr className="border-b border-line text-left text-[12px] text-text-3">
            <th className="px-4 py-2 font-normal">Parameter</th><th className="px-2 py-2 text-right font-normal">Values</th>
            {(["A", "B", "C", "D"] as Grade[]).map((g) => <th key={g} className="px-2 py-2 text-right font-normal"><GradeBadge grade={g} /></th>)}
            <th className="px-2 py-2 text-right font-normal">Bounds or approx.</th><th className="px-4 py-2 text-right font-normal">No condition</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.p} className="border-b border-line last:border-0">
                <td className="px-4 py-2 text-text">{r.label}</td><td className="num px-2 py-2 text-right text-text-2">{r.n}</td>
                {(["A", "B", "C", "D"] as Grade[]).map((g) => <td key={g} className={cx("num px-2 py-2 text-right", r.g[g] ? "text-text-2" : "text-text-3")}>{r.g[g]}</td>)}
                <td className="num px-2 py-2 text-right text-text-2">{r.approx}</td><td className="num px-4 py-2 text-right text-text-2">{r.p === "mass" ? <span className="text-text-3" title="Mass does not depend on an operating condition">n/a</span> : r.unspec}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-3 text-[12px] text-text-3">
        Grades: {(["A", "B", "C", "D"] as Grade[]).map((g) => `${g} ${GRADE_TEXT[g].toLowerCase()}`).join("; ")}. <Link href="/library#method" className="text-accent-ink hover:underline">Full method</Link>
      </p>
    </Panel>
  );
}

type Rel = "isp" | "mass_flow" | "exhaust_velocity" | "thrust_to_weight" | "electric_efficiency" | "jet_power";
type InKey = "thrust_n" | "mdot_kg_s" | "isp_s" | "mass_kg" | "input_power_w";
const RELS: Record<Rel, { label: string; inputs: InKey[]; formula: string }> = {
  isp: { label: "Specific impulse from thrust and mass flow", inputs: ["thrust_n", "mdot_kg_s"], formula: "Isp = F / (ṁ · g₀)" },
  mass_flow: { label: "Mass flow from thrust and Isp", inputs: ["thrust_n", "isp_s"], formula: "ṁ = F / (Isp · g₀)" },
  exhaust_velocity: { label: "Effective exhaust velocity from Isp", inputs: ["isp_s"], formula: "vₑ = Isp · g₀" },
  thrust_to_weight: { label: "Thrust-to-weight ratio", inputs: ["thrust_n", "mass_kg"], formula: "T/W = F / (m · g₀)" },
  electric_efficiency: { label: "Electric thruster efficiency", inputs: ["thrust_n", "isp_s", "input_power_w"], formula: "η = F · Isp · g₀ / (2P)" },
  jet_power: { label: "Jet (kinetic) power", inputs: ["thrust_n", "isp_s"], formula: "P_jet = F · Isp · g₀ / 2" },
};
const IN: Record<InKey, { label: string; units: string[]; si: string }> = {
  thrust_n: { label: "Thrust", units: ["N", "mN", "kN", "MN", "lbf"], si: "N" },
  mdot_kg_s: { label: "Mass flow", units: ["kg/s"], si: "kg/s" },
  isp_s: { label: "Specific impulse", units: ["s"], si: "s" },
  mass_kg: { label: "Mass", units: CHOICES.mass, si: "kg" },
  input_power_w: { label: "Input power", units: ["W", "kW", "MW", "hp"], si: "W" },
};

function CalcPanel() {
  const [rel, setRel] = useState<Rel>("isp");
  const [vals, setVals] = useState<Record<InKey, string>>({ thrust_n: "", mdot_kg_s: "", isp_s: "", mass_kg: "", input_power_w: "" });
  const [units, setUnits] = useState<Record<InKey, string>>({ thrust_n: "kN", mdot_kg_s: "kg/s", isp_s: "s", mass_kg: "kg", input_power_w: "kW" });
  const [res, setRes] = useState<{ value: number; unit: string; formula: string; assumptions: string[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const r = RELS[rel];
  const missing = r.inputs.filter((k) => !(Number(vals[k]) > 0));
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setRes(null);
    const body: Record<string, unknown> = { relation: rel };
    for (const k of r.inputs) body[k] = convert(Number(vals[k]), units[k], IN[k].si);
    try { setRes(await api("/api/calc", { method: "POST", body: JSON.stringify(body) })); }
    catch (x) { setErr((x as ApiError).message); }
  };
  return (
    <Panel id="calculator" title={<span className="flex items-center gap-2"><Calculator size={14} aria-hidden className="text-text-3" />Calculator</span>} aside={`g₀ = ${G0} m/s²`}>
      <form onSubmit={run} className="space-y-4">
        <label className="flex flex-col gap-1.5 text-[12px] text-text-2">
          Relation
          <select value={rel} onChange={(e) => { setRel(e.target.value as Rel); setRes(null); setErr(null); }} className={inputCls}>
            {(Object.keys(RELS) as Rel[]).map((k) => <option key={k} value={k}>{RELS[k].label}</option>)}
          </select>
        </label>
        <p className="num text-[13px] text-cyan">{r.formula}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {r.inputs.map((k) => (
            <div key={k} className="flex flex-col gap-1.5 text-[12px] text-text-2">
              <label htmlFor={`in-${k}`}>{IN[k].label}</label>
              <div className="flex gap-2">
                <input id={`in-${k}`} inputMode="decimal" type="number" min="0" step="any" value={vals[k]}
                  onChange={(e) => setVals({ ...vals, [k]: e.target.value })} className={cx(inputCls, "num")} />
                {IN[k].units.length > 1
                  ? <select aria-label={`${IN[k].label} unit`} value={units[k]} onChange={(e) => setUnits({ ...units, [k]: e.target.value })} className={cx(inputBase, "w-24")}>{IN[k].units.map((u) => <option key={u}>{u}</option>)}</select>
                  : <span className="num grid h-9 w-24 place-items-center text-text-3">{IN[k].units[0]}</span>}
              </div>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-text-3">Use inputs measured at one condition. Mixing a sea-level thrust with a vacuum Isp gives a number with no physical meaning.</p>
        <Button type="submit" variant="primary" disabled={missing.length > 0}>Calculate</Button>
        <div aria-live="polite">
          {err && <p role="alert" className="text-[13px] text-danger">{err}</p>}
          {res && (
            <div className="rounded-[var(--radius-control)] border border-line bg-bg p-3">
              <p className="flex items-baseline gap-2"><KindMark kind="calculated" /><span className="num text-[20px] text-text">{formatNumber(res.value, 5)}</span><span className="num text-text-3">{res.unit === "-" ? "" : res.unit}</span></p>
              <p className="num mt-1 text-[12px] text-text-2">{res.formula}</p>
              {res.assumptions.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px] text-text-3">{res.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>}
            </div>
          )}
        </div>
      </form>
    </Panel>
  );
}

const EXPLAIN = [
  ["What specific impulse measures", "Specific impulse is thrust divided by the weight flow of propellant, Isp = F / (ṁ · g₀). It is measured in seconds and equals effective exhaust velocity divided by g₀. A higher Isp means less propellant for the same total impulse, not more thrust."],
  ["Why sea level and vacuum differ", "A rocket nozzle sized for vacuum is over-expanded at sea level, so ambient pressure pushes back on the exit plane. The same engine therefore shows lower thrust and Isp at sea level. AERION never pools the two."],
  ["Why air-breathing engines are kept apart", "Jet engines take their oxidizer from the air, so their propellant consumption is quoted as TSFC (or BSFC for turboprops). An Isp computed from fuel flow alone would be several thousand seconds and is not comparable to rocket Isp."],
  ["How electric thruster efficiency is computed", "Efficiency is jet power over electrical input power, η = F · Isp · g₀ / (2P). It is calculated only when thrust, Isp and power were published for the same named operating point; any result above 1 is rejected as an input error."],
  ["How uncertainty is shown", "AERION does not invent error bars. Values carry their source's own qualifier (approximate, upper bound) and a grade for provenance. Where a source gives a tolerance it is kept in the record's note."],
] as const;

export default function AnalysisPage() {
  const { data, error, loading, reload } = useApi<{ points: PerfPoint[] }>("/api/performance");
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="Performance analysis" lede="Published performance plotted only where inputs are compatible, with the calculation shown for every derived figure." />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Panel><LoadingBlock rows={8} label="Loading performance data" /></Panel>}
      {data && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0 space-y-6">
            <PerformanceMap points={data.points} />
            <Quality points={data.points} />
          </div>
          <div className="space-y-6">
            <CalcPanel />
            <UnitConverter />
            <Panel title="How to read these numbers" pad={false}>
              {EXPLAIN.map(([q, a]) => (
                <details key={q} className="group border-b border-line last:border-0">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[13px] text-text hover:bg-surface-2/60">
                    {q}<span aria-hidden className="text-text-3 transition-transform duration-150 group-open:rotate-45">+</span>
                  </summary>
                  <p className="px-4 pb-4 text-[13px] leading-relaxed text-text-2">{a}</p>
                </details>
              ))}
            </Panel>
          </div>
        </div>
      )}
      <div className="mt-6"><SimulationStudio /></div>
    </div>
  );
}
