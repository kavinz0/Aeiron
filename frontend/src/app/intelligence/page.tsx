"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AXIS, baseLayout, Chart } from "@/components/chart";
import { GradeBadge, KIND_LABEL, KindMark } from "@/components/provenance";
import { cx, Dot, ErrorState, FAMILY_COLOR, LoadingBlock, PageHeader, Panel, Segmented } from "@/components/ui";
import { useDisplay } from "@/components/value";
import { useApi } from "@/lib/api";
import { FAMILY_HEX } from "@/lib/plots";
import type { Grade, Kind } from "@/lib/types";

interface Intel {
  category_stats: { category: string; category_label: string; parameter: string; condition: string; condition_label: string; unit: string; n: number; min: number; median: number; max: number; systems: string[]; summarisable: boolean }[];
  completeness: { category: string; category_label: string; family: string; systems: number; parameters: { parameter: string; label: string; have: number }[]; score: number | null }[];
  timeline: { slug: string; name: string; year: number; category: string; category_label: string; note: string | null }[];
  provenance: { kinds: Record<string, number>; grades: Record<string, number>; source_types: Record<string, number> };
  manufacturers: { name: string; systems: number; specs: number; categories: string[] }[];
  distribution: { category: string; label: string; family: string; count: number }[];
  gaps: { type: string; text: string }[];
  method: string;
}

const PLABEL: Record<string, string> = { thrust: "Thrust", isp: "Specific impulse", power: "Power" };

function Distribution({ d }: { d: Intel["distribution"] }) {
  const max = Math.max(1, ...d.map((x) => x.count));
  return (
    <Panel title="Systems by category">
      <ul className="space-y-2">
        {d.map((x) => (
          <li key={x.category} className="grid grid-cols-[132px_minmax(0,1fr)_28px] items-center gap-3 text-[13px]">
            <Link href={`/database?category=${x.category}`} className="truncate text-text-2 hover:text-text">{x.label}</Link>
            {x.count ? <span className="h-2 rounded-full" style={{ width: `${(x.count / max) * 100}%`, background: FAMILY_COLOR[x.family] }} />
              : <span className="text-[12px] text-amber">None with verifiable sources yet</span>}
            <span className="num text-right text-text-2">{x.count}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Completeness({ c }: { c: Intel["completeness"] }) {
  const params = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of c) for (const p of r.parameters) seen.set(p.parameter, p.label);
    return [...seen];
  }, [c]);
  return (
    <Panel pad={false} title="Data completeness" aside="Share of systems in each category with a stored value">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-[12px]">
          <thead><tr className="border-b border-line text-text-3">
            <th className="px-4 py-2 text-left font-normal">Category</th>
            <th className="px-2 py-2 text-right font-normal">Systems</th>
            {params.map(([k, l]) => <th key={k} className="px-2 py-2 text-center font-normal">{l}</th>)}
            <th className="px-4 py-2 text-right font-normal">Overall</th>
          </tr></thead>
          <tbody>
            {c.map((r) => (
              <tr key={r.category} className="border-b border-line last:border-0">
                <th scope="row" className="px-4 py-2 text-left font-normal text-text"><span className="flex items-center gap-2"><Dot color={FAMILY_COLOR[r.family]} />{r.category_label}</span></th>
                <td className="num px-2 py-2 text-right text-text-2">{r.systems}</td>
                {params.map(([k]) => {
                  const p = r.parameters.find((x) => x.parameter === k);
                  if (!p) return <td key={k} className="px-2 py-2 text-center text-text-3" title="Not expected for this category">·</td>;
                  if (!r.systems) return <td key={k} className="px-2 py-2 text-center text-text-3">–</td>;
                  const f = p.have / r.systems;
                  return (
                    <td key={k} className="px-1 py-1 text-center">
                      <span title={`${p.label}: ${p.have} of ${r.systems}`}
                        className={cx("num inline-grid h-7 w-full min-w-12 place-items-center rounded-[4px]", f < 0.5 ? "text-amber" : "text-text")}
                        style={{ background: `rgba(76,141,255,${0.06 + f * 0.34})` }}>{p.have}/{r.systems}</span>
                    </td>
                  );
                })}
                <td className="num px-4 py-2 text-right text-text-2">{r.score === null ? "–" : `${Math.round(r.score * 100)}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-3 text-[12px] text-text-3">A blank cell means the sources do not give the value. It says nothing about how the engine performs. Amber marks parameters known for fewer than half of a category.</p>
    </Panel>
  );
}

function Stats({ s }: { s: Intel["category_stats"] }) {
  const disp = useDisplay();
  const rows = [...s].sort((a, b) => Number(b.summarisable) - Number(a.summarisable) || a.category_label.localeCompare(b.category_label));
  const f = (v: number, u: string) => { const d = disp(v, u); return `${d.text}${d.unit ? ` ${d.unit}` : ""}`; };
  return (
    <Panel pad={false} title="Performance by category" aside="Same parameter and condition only">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead><tr className="border-b border-line text-left text-[12px] text-text-3">
            <th className="px-4 py-2 font-normal">Category</th><th className="px-2 py-2 font-normal">Parameter</th><th className="px-2 py-2 font-normal">Condition</th>
            <th className="px-2 py-2 text-right font-normal">n</th><th className="px-2 py-2 text-right font-normal">Min</th><th className="px-2 py-2 text-right font-normal">Median</th><th className="px-4 py-2 text-right font-normal">Max</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.category}-${r.parameter}-${r.condition}`} className="border-b border-line last:border-0">
                <td className="px-4 py-2 text-text">{r.category_label}</td><td className="px-2 py-2 text-text-2">{PLABEL[r.parameter] ?? r.parameter}</td><td className="px-2 py-2 text-text-2">{r.condition_label}</td>
                <td className="num px-2 py-2 text-right text-text-2">{r.n}</td>
                {r.summarisable
                  ? <><td className="num px-2 py-2 text-right text-text-2">{f(r.min, r.unit)}</td><td className="num px-2 py-2 text-right text-text">{f(r.median, r.unit)}</td><td className="num px-4 py-2 text-right text-text-2">{f(r.max, r.unit)}</td></>
                  : <td colSpan={3} className="px-4 py-2 text-right text-[12px] text-text-3">Fewer than three systems; not summarised</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function Timeline({ t, fam }: { t: Intel["timeline"]; fam: Record<string, string> }) {
  const fig = useMemo(() => {
    const cats = [...new Set(t.map((x) => x.category_label))];
    return {
      data: [{
        type: "scatter", mode: "markers+text", x: t.map((x) => x.year), y: t.map((x) => x.category_label),
        text: t.map((x) => x.name), // alternate label side within each row so neighbours in one category do not collide
        textposition: t.map((x, i) => (t.slice(0, i).filter((y) => y.category === x.category).length % 2 ? "bottom center" : "top center")), cliponaxis: false,
        textfont: { size: 11, color: "#a4b3c7" },
        marker: { size: 9, color: t.map((x) => FAMILY_HEX[fam[x.category]] ?? "#a4b3c7") },
        customdata: t.map((x) => [x.name, x.note ?? ""]), hovertemplate: "<b>%{customdata[0]}</b><br>%{x}<br>%{customdata[1]}<extra></extra>",
      }],
      layout: baseLayout({
        showlegend: false, margin: { l: 8, r: 24, t: 16, b: 40 },
        xaxis: { ...AXIS, title: { ...AXIS.title, text: "First operational (year)" }, dtick: 10, exponentformat: "none", separatethousands: false, tickformat: "d" },
        yaxis: { ...AXIS, automargin: true, categoryorder: "array", categoryarray: cats, tickfont: { ...AXIS.tickfont, family: "Geist, ui-sans-serif, sans-serif", color: "#a4b3c7", size: 12 } },
      }),
    };
  }, [t, fam]);
  return (
    <Panel title="Timeline" aside={`${t.length} systems with a sourced first-operational year`}>
      <Chart data={fig.data} layout={fig.layout} height={Math.max(260, 70 * new Set(t.map((x) => x.category)).size)} label="Timeline of first operational years by category" filename="aerion-timeline" />
    </Panel>
  );
}

function Provenance({ p }: { p: Intel["provenance"] }) {
  const total = Object.values(p.kinds).reduce((a, b) => a + b, 0) || 1;
  const bar = (entries: [string, number][], color: (k: string) => string) => (
    <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-3">
      {entries.map(([k, n]) => <span key={k} title={`${k}: ${n}`} style={{ width: `${(n / total) * 100}%`, background: color(k) }} />)}
    </div>
  );
  const gradeColor: Record<string, string> = { A: "#f2f6fc", B: "#a4b3c7", C: "#6d7e94", D: "#ffb547" };
  const kinds = Object.entries(p.kinds).sort((a, b) => b[1] - a[1]);
  const grades = (["A", "B", "C", "D"] as Grade[]).map((g) => [g, p.grades[g] ?? 0] as [string, number]);
  return (
    <Panel title="Provenance mix" aside={<span className="num">{total} stored values</span>}>
      <div className="space-y-5 text-[13px]">
        <div className="space-y-2">
          <p className="text-text-2">By confidence grade</p>
          {bar(grades, (g) => gradeColor[g])}
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-2">{grades.map(([g, n]) => <li key={g} className="flex items-center gap-1.5"><GradeBadge grade={g as Grade} /><span className="num">{n}</span></li>)}</ul>
        </div>
        <div className="space-y-2">
          <p className="text-text-2">By kind of value</p>
          <ul className="space-y-1.5">
            {kinds.map(([k, n]) => (
              <li key={k} className="grid grid-cols-[16px_96px_minmax(0,1fr)_32px] items-center gap-2 text-[12px]">
                <KindMark kind={k as Kind} /><span className="text-text-2" title={KIND_LABEL[k as Kind]}>{k}</span>
                <span className="h-1.5 rounded-full bg-text-3/60" style={{ width: `${(n / total) * 100}%` }} /><span className="num text-right text-text-2">{n}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-1">
          <p className="text-text-2">By source type</p>
          <p className="text-[12px] text-text-3">{Object.entries(p.source_types).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}</p>
        </div>
      </div>
    </Panel>
  );
}

function Trends() {
  const { data } = useApi<{ papers: [number, number][]; sources: [number, number][]; undated_sources: number }>("/api/trends");
  const fig = useMemo(() => data && ({
    data: [
      { type: "bar", name: "Papers", x: data.papers.map((p) => p[0]), y: data.papers.map((p) => p[1]), marker: { color: "#ffb547" }, hovertemplate: "%{x}: %{y} paper(s)<extra></extra>" },
      { type: "bar", name: "Dated sources", x: data.sources.map((p) => p[0]), y: data.sources.map((p) => p[1]), marker: { color: "#168bff" }, hovertemplate: "%{x}: %{y} source(s)<extra></extra>" },
    ],
    layout: baseLayout({ barmode: "group", margin: { l: 36, r: 8, t: 28, b: 36 }, xaxis: { ...AXIS, tickformat: "d", exponentformat: "none", separatethousands: false }, yaxis: { ...AXIS, dtick: 1, title: { ...AXIS.title, text: "Count" } } }),
  }), [data]);
  return (
    <Panel title="Publication years" aside="Papers and sources in the library">
      {!fig ? <LoadingBlock rows={4} /> : <Chart data={fig.data} layout={fig.layout} height={240} label="Bar chart of papers and dated sources by publication year" filename="aerion-publication-years" />}
      {data && <p className="mt-2 text-[12px] text-text-3">{data.undated_sources} sources (mostly web pages) carry no publication date and are not shown. Small counts: read this as coverage, not a trend in the field.</p>}
    </Panel>
  );
}

const FAMILY_OPTS = [{ value: "all", label: "All" }, { value: "chemical_rocket", label: "Chemical" }, { value: "electric", label: "Electric" }, { value: "air_breathing", label: "Air-breathing" }];

export default function IntelligencePage() {
  const { data, error, loading, reload } = useApi<Intel>("/api/intelligence");
  const fam = useMemo(() => Object.fromEntries((data?.distribution ?? []).map((d) => [d.category, d.family])), [data]);
  const [family, setFamily] = useState("all");
  const v = useMemo(() => {
    if (!data) return null;
    const keep = (cat: string) => family === "all" || fam[cat] === family;
    return {
      distribution: data.distribution.filter((d) => keep(d.category)), completeness: data.completeness.filter((c) => keep(c.category)),
      category_stats: data.category_stats.filter((c) => keep(c.category)), timeline: data.timeline.filter((t) => keep(t.category)),
    };
  }, [data, fam, family]);
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="Data intelligence" lede="What the dataset covers, how well, and where the sources run out."
        actions={<Segmented size="sm" label="Propulsion family" value={family} onChange={setFamily} options={FAMILY_OPTS} />} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !data && <Panel><LoadingBlock rows={10} label="Analysing dataset" /></Panel>}
      {data && v && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Distribution d={v.distribution} />
            <div className="min-w-0">
              <Provenance p={data.provenance} />
              {family !== "all" && <p className="mt-2 text-[12px] text-text-3">Provenance, gaps and manufacturers cover all families.</p>}
            </div>
          </div>
          <Completeness c={v.completeness} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
            <div className="min-w-0 space-y-6">
              <Stats s={v.category_stats} />
              {v.timeline.length > 0 && <Timeline t={v.timeline} fam={fam} />}
            </div>
            <div className="space-y-6">
              <Trends />
              <Panel title="Research gaps" aside={<span className="num">{data.gaps.length}</span>}>
                <ul className="space-y-2 text-[13px] text-text-2">
                  {data.gaps.map((g) => <li key={g.text} className="flex gap-2"><span aria-hidden className={cx("mt-1.5 size-1.5 shrink-0 rounded-full", g.type === "empty_category" ? "bg-amber" : "bg-text-3")} />{g.text}</li>)}
                </ul>
                <p className="mt-4 text-[12px] text-text-3">Know a primary source that fills one of these? Add it through the <Link href="/library#import" className="text-accent-ink hover:underline">import</Link>.</p>
              </Panel>
              <Panel pad={false} title="Manufacturers">
                <ul className="divide-y divide-line text-[13px]">
                  {data.manufacturers.slice(0, 8).map((m) => (
                    <li key={m.name} className="flex items-baseline justify-between gap-4 px-4 py-2">
                      <span className="min-w-0"><span className="block truncate text-text">{m.name}</span><span className="text-[12px] text-text-3">{m.categories.join(", ")}</span></span>
                      <span className="num shrink-0 text-[12px] text-text-2">{m.systems} {m.systems === 1 ? "system" : "systems"}, {m.specs} values</span>
                    </li>
                  ))}
                </ul>
                {data.manufacturers.length > 8 && (
                  <details className="border-t border-line">
                    <summary className="cursor-pointer px-4 py-2 text-[12px] text-text-3 hover:text-text">Show {data.manufacturers.length - 8} more</summary>
                    <ul className="divide-y divide-line text-[13px]">
                      {data.manufacturers.slice(8).map((m) => (
                        <li key={m.name} className="flex items-baseline justify-between gap-4 px-4 py-2">
                          <span className="min-w-0 truncate text-text">{m.name}</span>
                          <span className="num shrink-0 text-[12px] text-text-2">{m.specs} values</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </Panel>
              <p className="text-[12px] text-text-3">{data.method}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
