"use client";
import { AlertTriangle, Info } from "lucide-react";
import { useMemo, useState } from "react";
import { AXIS, baseLayout, Chart } from "@/components/chart";
import { GradeBadge } from "@/components/provenance";
import { cx, Empty, inputBase, Panel, Segmented } from "@/components/ui";
import { useDisplay } from "@/components/value";
import { insights, sharedRows, year, type CmpRow, type SharedRow } from "@/lib/insights";
import type { Grade, SystemSummary } from "@/lib/types";
import { convert } from "@/lib/units";

// one hue per system (not per family) so overlapping radar outlines stay distinguishable
export const SERIES = ["#168bff", "#00d5ff", "#876bff", "#ffb547", "#a4b3c7", "#3fcf8e"];
const GRADE_FILL: Record<Grade, string> = { A: "#3fcf8e", B: "#168bff", C: "#a4b3c7", D: "#ffb547" };

type View = "profile" | "tradeoff" | "history" | "quality";
interface Props { systems: SystemSummary[]; rows: CmpRow[]; gaps: { slug: string; missing: string[] }[] }

function Radar({ systems, rows }: { systems: SystemSummary[]; rows: SharedRow[] }) {
  const disp = useDisplay();
  const R = 120, C = 170, n = rows.length;
  const pt = (i: number, f: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [C + Math.cos(a) * R * f, C + Math.sin(a) * R * f] as const;
  };
  const max = rows.map((r) => Math.max(...Object.values(r.values).map((v) => v.value)));
  return (
    <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
      <svg viewBox="-70 0 480 340" className="mx-auto w-full max-w-[440px]" role="img"
        aria-label={`Radar of ${n} parameters, each scaled to the largest value among the selected systems`}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <polygon key={f} points={rows.map((_, i) => pt(i, f).join(",")).join(" ")} fill="none" stroke="rgba(164,179,199,0.12)" />
        ))}
        {rows.map((r, i) => {
          const [x, y] = pt(i, 1), [lx, ly] = pt(i, 1.17);
          return (
            <g key={r.key}>
              <line x1={C} y1={C} x2={x} y2={y} stroke="rgba(164,179,199,0.12)" />
              <text x={lx} y={ly} fontSize="10" fill="#a4b3c7" textAnchor={Math.abs(lx - C) < 8 ? "middle" : lx > C ? "start" : "end"} dominantBaseline="middle">{r.label}</text>
            </g>
          );
        })}
        {systems.map((s, k) => (
          <polygon key={s.slug} points={rows.map((r, i) => pt(i, r.values[s.slug].value / max[i]).join(",")).join(" ")}
            fill={SERIES[k]} fillOpacity={0.08} stroke={SERIES[k]} strokeWidth={1.5}>
            <title>{s.name}</title>
          </polygon>
        ))}
      </svg>
      <div className="min-w-0 space-y-3 text-[12px]">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {systems.map((s, k) => <li key={s.slug} className="flex items-center gap-1.5 text-text-2"><span className="size-2.5 rounded-full" style={{ background: SERIES[k] }} />{s.name}</li>)}
        </ul>
        <table className="w-full text-[12px]">
          <thead><tr className="text-left text-text-3"><th className="py-1 font-normal">Axis (100% =)</th>{systems.map((s, k) => <th key={s.slug} className="py-1 text-right font-normal" style={{ color: SERIES[k] }}>{k + 1}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const d = disp(max[i], r.unit);
              return (
                <tr key={r.key} className="border-t border-line">
                  <td className="py-1 text-text-2">{r.label}{r.condition === "unspecified" ? "" : `, ${r.condition_label.toLowerCase()}`} <span className="num text-text-3">({d.text} {d.unit})</span></td>
                  {systems.map((s) => <td key={s.slug} className="num py-1 text-right text-text">{Math.round((r.values[s.slug].value / max[i]) * 100)}%</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="text-text-3">Each axis is scaled to the largest value among these systems. Outward means larger, not better: lower mass or fuel consumption is usually the aim.</p>
      </div>
    </div>
  );
}

function Scatter({ systems, rows, history }: { systems: SystemSummary[]; rows: SharedRow[]; history?: boolean }) {
  const disp = useDisplay();
  const [xk, setXk] = useState(rows[0]?.key ?? "");
  const [yk, setYk] = useState((history ? rows[0] : rows.find((r) => r.key.split("|")[0] !== rows[0]?.key.split("|")[0]) ?? rows[1] ?? rows[0])?.key ?? "");
  const [scale, setScale] = useState<"log" | "linear">("log");
  const xr = rows.find((r) => r.key === xk) ?? rows[0], yr = rows.find((r) => r.key === yk) ?? rows[0];
  const fig = useMemo(() => {
    const pts = systems.map((s, k) => {
      const yv = yr.values[s.slug];
      const xv = history ? year(s) : xr.values[s.slug]?.value;
      return { s, k, x: xv, y: yv?.value };
    });
    const have = pts.filter((p) => p.x != null && p.y != null) as { s: SystemSummary; k: number; x: number; y: number }[];
    const yu = disp(Math.max(...have.map((p) => p.y), 0), yr.unit).unit;
    const xu = history ? "" : disp(Math.max(...have.map((p) => p.x), 0), xr.unit).unit;
    const ky = yu ? convert(1, yr.unit, yu) : 1, kx = xu ? convert(1, xr.unit, xu) : 1;
    return {
      missing: pts.filter((p) => p.x == null || p.y == null).map((p) => p.s.name),
      data: [{
        type: "scatter", mode: "markers+text", x: have.map((p) => p.x * kx), y: have.map((p) => p.y * ky), text: have.map((p) => p.s.name),
        textposition: "top center", cliponaxis: false, textfont: { size: 11, color: "#a4b3c7" },
        marker: { size: 11, color: have.map((p) => SERIES[p.k]) },
        hovertemplate: `%{text}<br>${history ? "First operation %{x}" : `${xr.label} %{x:,.4~g} ${xu}`}<br>${yr.label} %{y:,.4~g} ${yu}<extra></extra>`,
      }],
      layout: baseLayout({
        showlegend: false, margin: { l: 64, r: 24, t: 28, b: 52 },
        xaxis: { ...AXIS, type: history ? "linear" : scale, title: { ...AXIS.title, text: history ? "First operation (year)" : `${xr.label}, ${xr.condition_label.toLowerCase()}${xu ? ` (${xu})` : ""}` }, ...(history ? { exponentformat: "none", separatethousands: false } : {}) },
        yaxis: { ...AXIS, type: scale, title: { ...AXIS.title, text: `${yr.label}, ${yr.condition_label.toLowerCase()}${yu ? ` (${yu})` : ""}` } },
      }),
    };
  }, [systems, xr, yr, history, scale, disp]);
  const sel = (v: string, on: (v: string) => void, label: string) => (
    <label className="flex items-center gap-2 text-[12px] text-text-2">{label}
      <select value={v} onChange={(e) => on(e.target.value)} className={cx(inputBase, "h-8 w-auto max-w-[240px] py-0")}>
        {rows.map((r) => <option key={r.key} value={r.key}>{r.label}{r.condition === "unspecified" ? "" : `, ${r.condition_label.toLowerCase()}`}</option>)}
      </select>
    </label>
  );
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        {!history && sel(xk, setXk, "Across")}
        {sel(yk, setYk, history ? "Value" : "Up")}
        <Segmented size="sm" label="Axis scale" value={scale} onChange={setScale} options={[{ value: "log", label: "Log" }, { value: "linear", label: "Linear" }]} />
      </div>
      <Chart data={fig.data} layout={fig.layout} height={340} label={history ? `${yr.label} against year of first operation` : `${yr.label} against ${xr.label}`} filename={history ? "aerion-history" : "aerion-tradeoff"} />
      <p className="mt-2 text-[12px] text-text-3">
        {history ? "Year of first operation as stored on each record. " : "Each axis uses one condition, so no point mixes sea-level and vacuum values. "}
        {fig.missing.length > 0 && `Not plotted (no value${history ? " or no year" : ""} for this pair): ${fig.missing.join(", ")}.`}
      </p>
    </div>
  );
}

function Quality({ systems, gaps }: Props) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-[13px]">
        <thead><tr className="border-b border-line text-left text-[12px] text-text-3">
          <th className="py-2 pr-2 font-normal">System</th><th className="px-2 py-2 font-normal">Grades of stored values</th>
          <th className="px-2 py-2 text-right font-normal">Values</th><th className="px-2 py-2 text-right font-normal">Sources</th><th className="py-2 pl-2 text-right font-normal">Expected but missing</th>
        </tr></thead>
        <tbody>
          {systems.map((s, k) => {
            const { counts, total } = s.confidence;
            const miss = gaps.find((g) => g.slug === s.slug)?.missing ?? [];
            return (
              <tr key={s.slug} className="border-b border-line last:border-0">
                <td className="py-2 pr-2 text-text"><span className="mr-2 inline-block size-2 rounded-full" style={{ background: SERIES[k] }} />{s.name}</td>
                <td className="px-2 py-2">
                  <div className="flex h-2 w-full max-w-[220px] overflow-hidden rounded-full bg-surface-3" aria-label={(["A", "B", "C", "D"] as Grade[]).map((g) => `${counts[g] ?? 0} grade ${g}`).join(", ")} role="img">
                    {(["A", "B", "C", "D"] as Grade[]).map((g) => total > 0 && counts[g] ? <span key={g} style={{ width: `${(counts[g] / total) * 100}%`, background: GRADE_FILL[g] }} /> : null)}
                  </div>
                  <span className="mt-1 flex gap-2 text-[11px] text-text-3">{(["A", "B", "C", "D"] as Grade[]).filter((g) => counts[g]).map((g) => <span key={g} className="flex items-center gap-1"><GradeBadge grade={g} />{counts[g]}</span>)}</span>
                </td>
                <td className="num px-2 py-2 text-right text-text-2">{s.spec_count}</td>
                <td className="num px-2 py-2 text-right text-text-2">{s.source_count}</td>
                <td className={cx("py-2 pl-2 text-right text-[12px]", miss.length ? "text-amber" : "text-text-3")} title={miss.join(", ")}>{miss.length ? `${miss.length}: ${miss.slice(0, 3).join(", ")}${miss.length > 3 ? "…" : ""}` : "None"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function CompareStudio({ systems, rows, gaps }: Props) {
  const disp = useDisplay();
  const shared = useMemo(() => sharedRows(systems, rows), [systems, rows]);
  const all = useMemo(() => sharedRows(systems, rows, systems.length), [systems, rows]);
  const notes = useMemo(() => insights(systems, rows, (v, u) => { const d = disp(v, u); return `${d.text}${d.unit ? ` ${d.unit}` : ""}`; }), [systems, rows, disp]);
  const [view, setView] = useState<View>("profile");
  return (
    <>
      <Panel title="What the numbers say" aside="Descriptive only, no ranking">
        <ul className="space-y-2 text-[13px]">
          {notes.map((n) => (
            <li key={n.text} className="flex gap-2.5 text-text-2">
              {n.tone === "caution" ? <AlertTriangle size={15} aria-hidden className="mt-0.5 shrink-0 text-amber" /> : <Info size={15} aria-hidden className="mt-0.5 shrink-0 text-accent-ink" />}
              {n.text}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] text-text-3">No system is called better here. Whether more thrust, higher Isp or lower mass matters depends on the mission, and published figures are not always measured the same way.</p>
      </Panel>
      <Panel
        title="Comparison studio"
        aside={<Segmented size="sm" label="Comparison view" value={view} onChange={setView}
          options={[{ value: "profile", label: "Profile" }, { value: "tradeoff", label: "Trade-off" }, { value: "history", label: "History" }, { value: "quality", label: "Data quality" }]} />}
      >
        {view === "profile" && (all.length >= 3 ? <Radar systems={systems} rows={all} />
          : <Empty title="Not enough shared parameters for a profile">A profile needs at least three parameters that every selected system publishes at the same condition. These share {all.length}. Try systems from one family, or use the trade-off view.</Empty>)}
        {view === "tradeoff" && (shared.length >= 2 ? <Scatter key="t" systems={systems} rows={shared} />
          : <Empty title="Not enough shared parameters">A trade-off plot needs two parameters published for at least two of these systems.</Empty>)}
        {view === "history" && (shared.length >= 1 ? <Scatter key="h" systems={systems} rows={shared} history />
          : <Empty title="No shared parameter">No parameter is published for two of these systems at the same condition.</Empty>)}
        {view === "quality" && <Quality systems={systems} rows={rows} gaps={gaps} />}
      </Panel>
    </>
  );
}
