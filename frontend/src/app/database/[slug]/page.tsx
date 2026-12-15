"use client";
import { AlertTriangle, ArrowLeft, Columns3, ExternalLink, FileText, Rotate3d, Star } from "lucide-react";
import { PDF_LINK } from "@/components/notebook";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { setCrumb } from "@/components/shell";
import { AXIS, baseLayout, Chart } from "@/components/chart";
import { GRADE_TEXT, GradeBadge, KindLegend, KindMark } from "@/components/provenance";
import { Button, Dot, Empty, ErrorState, FAMILY_COLOR, LoadingBlock, Panel } from "@/components/ui";
import { useDisplay, Value } from "@/components/value";
import { api, useApi } from "@/lib/api";
import { FAMILY_HEX, pairs } from "@/lib/plots";
import { useSettings } from "@/lib/settings";
import type { Grade, PerfPoint, Spec, SystemDetail } from "@/lib/types";
import { formatNumber } from "@/lib/units";
import { MODEL_FOR_CATEGORY } from "@/three/catalog";

const SECTIONS = [["overview", "Overview"], ["specifications", "Technical specifications"], ["description", "Engineering description"],
  ["performance", "Performance data"], ["visualizations", "Visualizations"], ["sources", "Source references"], ["confidence", "Confidence and limitations"]] as const;

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="scroll-mt-20 border-b border-line pb-2 text-[17px] font-medium text-text">{children}</h2>;
}

function Facts({ d }: { d: SystemDetail }) {
  const rows: [string, React.ReactNode][] = [
    ["Manufacturer", d.manufacturer], ["Country of origin", d.country], ["Category", <span key="c" className="flex items-center gap-2"><Dot color={FAMILY_COLOR[d.family]} />{d.category_label} ({d.family_label.toLowerCase()})</span>],
    ["Engine type", d.engine_type], ["Application", d.application], ["Status", d.status_label],
    ["First operational", d.first_operational ? <span key="f">{d.first_operational}{d.first_operational_note && <span className="text-text-3"> ({d.first_operational_note})</span>}</span> : <span className="text-text-3">Not documented in the stored sources</span>],
    ["Propellants", d.propellants], ["Cycle", d.cycle], ["Last verified", d.last_verified],
  ];
  return (
    <dl className="grid gap-x-8 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-b border-line py-2 text-[13px]">
          <dt className="shrink-0 text-text-3">{k}</dt><dd className="text-right text-text-2">{v ?? <span className="text-text-3">Unavailable</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

function SpecTable({ specs, refNo }: { specs: Spec[]; refNo: (id: string | null) => number | null }) {
  const { settings } = useSettings();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-[13px]">
        <thead><tr className="border-b border-line text-left text-[12px] text-text-3">
          <th className="py-2 pr-4 font-normal">Parameter</th><th className="py-2 pr-4 text-right font-normal">Value</th>
          {settings.showOriginal && <th className="py-2 pr-4 text-right font-normal">As published</th>}
          <th className="py-2 pr-4 font-normal">Condition</th><th className="py-2 pr-4 font-normal">Kind</th><th className="py-2 pr-4 font-normal">Grade</th><th className="py-2 font-normal">Ref.</th>
        </tr></thead>
        <tbody>
          {specs.map((s) => (
            <tr key={s.id} className="border-b border-line align-top last:border-0">
              <td className="py-2 pr-4 text-text">{s.label}{s.note && <div className="max-w-[34ch] text-[12px] text-text-3">{s.note}</div>}</td>
              <td className="py-2 pr-4 text-right"><Value v={s} mark={false} /></td>
              {settings.showOriginal && <td className="num py-2 pr-4 text-right text-[12px] text-text-3">{s.original_value !== null ? `${formatNumber(s.original_value, 6)} ${s.original_unit === "-" ? "" : s.original_unit}` : "–"}</td>}
              <td className="py-2 pr-4 text-text-2">{s.condition_label}{(s.condition_note || s.operating_point) && <div className="text-[12px] text-text-3">{s.condition_note ?? s.operating_point}</div>}</td>
              <td className="py-2 pr-4"><span className="flex items-center gap-1.5 text-text-2"><KindMark kind={s.kind} />{s.kind}{s.flagged && <span className="text-[11px] text-amber">flagged</span>}</span></td>
              <td className="py-2 pr-4"><GradeBadge grade={s.confidence} /></td>
              <td className="num py-2 text-[12px]">{refNo(s.source_id) ? <a href={`#ref-${refNo(s.source_id)}`} className="text-accent-ink hover:underline">[{refNo(s.source_id)}]</a> : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Context({ d }: { d: SystemDetail }) {
  const { data } = useApi<{ points: PerfPoint[] }>("/api/performance");
  const { settings } = useSettings();
  const disp = useDisplay();
  const fig = useMemo(() => {
    if (!data) return null;
    const pts = pairs(data.points.filter((p) => p.family === d.family), "thrust", "isp");
    if (!pts.some((p) => p.slug === d.slug)) return { empty: true as const };
    const tu = disp(Math.max(...pts.map((p) => p.x.value)), "N").unit;
    const conv = (v: number) => v / ({ mN: 1e-3, N: 1, kN: 1e3, MN: 1e6 } as Record<string, number>)[tu];
    const trace = (mine: boolean) => {
      const sub = pts.filter((p) => (p.slug === d.slug) === mine);
      return {
        type: "scatter", mode: "markers+text", name: mine ? d.name : `Other ${d.family_label.toLowerCase()}`,
        x: sub.map((p) => conv(p.x.value)), y: sub.map((p) => p.y.value), text: sub.map((p) => (mine ? "" : p.name)), textposition: "top center",
        textfont: { size: 10, color: "#7f90a6" },
        customdata: sub.map((p) => [p.name, p.condition]),
        hovertemplate: `%{customdata[0]}<br>%{customdata[1]}<br>Thrust %{x:,.4g} ${tu}<br>Isp %{y:,.4g} s<extra></extra>`,
        marker: { size: mine ? 13 : 8, color: mine ? "#168bff" : FAMILY_HEX[d.family] + "66", line: { width: mine ? 2 : 0, color: "#f2f6fc" } },
      };
    };
    return {
      empty: false as const, tu,
      data: [trace(false), trace(true)],
      layout: baseLayout({ xaxis: { ...AXIS, type: settings.chartScale, title: { ...AXIS.title, text: `Thrust (${tu})` } }, yaxis: { ...AXIS, title: { ...AXIS.title, text: "Specific impulse (s)" } } }),
    };
  }, [data, d, settings.chartScale, disp]);
  if (!fig) return <LoadingBlock rows={4} />;
  if (fig.empty) return <p className="text-[13px] text-text-3">This system has no thrust and Isp stored at a shared condition, so it cannot be placed on the family chart.</p>;
  return <Chart data={fig.data} layout={fig.layout} height={340} label={`${d.name} thrust and specific impulse compared with other ${d.family_label.toLowerCase()} systems at matching conditions`} filename={`aerion-${d.slug}-context`} />;
}

export default function ProfilePage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { data: d, error, loading, reload } = useApi<SystemDetail>(`/api/systems/${slug}`);
  const refs = useMemo(() => (d ? d.sources.map((s) => s.id) : []), [d]);
  const refNo = (id: string | null) => (id ? refs.indexOf(id) + 1 || null : null);
  const favs = useApi<string[]>("/api/favorites");
  useEffect(() => { if (d?.name) setCrumb(d.name); }, [d?.name]);
  const [favBusy, setFavBusy] = useState(false);
  const fav = !!favs.data?.includes(slug);
  const toggleFav = async () => {
    setFavBusy(true);
    try { await api(`/api/favorites/${slug}`, { method: fav ? "DELETE" : "PUT" }); await favs.reload(); } finally { setFavBusy(false); }
  };

  if (error) return <div className="max-w-xl"><ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} />{error.status === 404 && <Link href="/database" className="mt-3 inline-block text-[13px] text-accent-ink">Back to the database</Link>}</div>;
  if (loading || !d) return <LoadingBlock rows={10} label="Loading system profile" />;
  const model = MODEL_FOR_CATEGORY[d.category];
  const grades = (Object.keys(d.confidence.counts) as Grade[]).filter((g) => d.confidence.counts[g] > 0);

  return (
    <article className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_220px]">
      <div className="flex min-w-0 flex-col gap-10">
        <header>
          <Link href="/database" className="mb-4 inline-flex items-center gap-1.5 text-[12px] text-text-3 hover:text-text"><ArrowLeft size={14} aria-hidden />Engine Database</Link>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-[38px] leading-[1.05] tracking-[-0.01em]">{d.name}</h1>
              <p className="mt-2 text-[14px] text-text-2">{d.engine_type}{d.manufacturer && `, ${d.manufacturer}`}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={toggleFav} disabled={favBusy || !favs.data} aria-pressed={fav}>
                <Star size={14} aria-hidden className={fav ? "fill-amber text-amber" : ""} />{fav ? "Favorited" : "Favorite"}
              </Button>
              {model && <Link href={`/explorer?category=${d.category}`}><Button size="sm"><Rotate3d size={14} aria-hidden />View architecture</Button></Link>}
              <a href={`/api/reports/system/${d.slug}.pdf`} download className={PDF_LINK}><FileText size={14} aria-hidden />PDF</a>
              <Button size="sm" variant="primary" onClick={() => router.push(`/compare?s=${d.slug}`)}><Columns3 size={14} aria-hidden />Compare</Button>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line sm:grid-cols-4">
            {(["thrust", "isp", "mass", "power"] as const).map((k) => (
              <div key={k} className="bg-surface px-4 py-3">
                <p className="text-[12px] text-text-3">{{ thrust: "Thrust", isp: "Specific impulse", mass: "Mass", power: "Power" }[k]}</p>
                {d.headline[k] ? <><Value v={d.headline[k]!} className="mt-1 text-[18px]" /><p className="text-[11px] text-text-3">{d.specs.find((s) => s.parameter === k && s.condition === d.headline[k]!.condition)?.condition_label}</p></> : <p className="mt-1 text-[14px] text-text-3">Not published</p>}
              </div>
            ))}
          </div>
        </header>

        <section className="flex flex-col gap-4"><H id="overview">Overview</H><Facts d={d} /></section>

        <section className="flex flex-col gap-4">
          <H id="specifications">Technical specifications</H>
          <KindLegend />
          {d.discrepancies.length > 0 && (
            <div role="note" className="flex gap-3 rounded-[var(--radius-control)] border border-amber/30 bg-amber/5 px-4 py-3 text-[13px] text-text-2">
              <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0 text-amber" />
              <div>
                <p className="text-text">Sources disagree on {d.discrepancies.map((x) => `${x.label.toLowerCase()} (${x.condition_label.toLowerCase()}, ${x.spread_pct}% apart)`).join("; ")}.</p>
                <p className="mt-1 text-text-3">Both figures are kept with their own source below. Differences often come from engine variants, rating changes or rounding; check the references before relying on either.</p>
              </div>
            </div>
          )}
          <SpecTable specs={d.specs} refNo={refNo} />
          <p className="text-[12px] text-text-3">Values are stored in SI and shown in your preferred units (Settings). The as-published column keeps the figure exactly as the source printed it.</p>
        </section>

        <section className="flex flex-col gap-3">
          <H id="description">Engineering description</H>
          <p className="max-w-[72ch] text-[14px] leading-relaxed text-text-2">{d.description}</p>
          {model && <p className="text-[13px] text-text-3">See how this architecture works in the <Link className="text-accent-ink hover:underline" href={`/explorer?category=${d.category}`}>Propulsion Explorer</Link>.</p>}
        </section>

        <section className="flex flex-col gap-4">
          <H id="performance">Performance data</H>
          {d.derived.length === 0 ? <p className="text-[13px] text-text-3">No values can be calculated: the stored inputs do not share a compatible condition or operating point.</p> : (
            <ul className="flex flex-col gap-2">
              {d.derived.map((x, i) => (
                <li key={i} className="rounded-[var(--radius-control)] border border-line bg-surface">
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-[13px]">
                      <span className="flex items-center gap-2 text-text"><KindMark kind="calculated" />{x.label}</span>
                      <span className="flex items-center gap-3"><Value v={{ value: x.value, unit: x.unit, kind: "calculated", bound: null }} mark={false} /><span className="text-[12px] text-text-3 group-open:hidden">How</span></span>
                    </summary>
                    <div className="border-t border-line px-4 py-3 text-[12px] text-text-2">
                      <p className="num text-text">{x.formula}</p>
                      <ul className="mt-2 flex flex-col gap-1">
                        {x.inputs.map((inp) => (
                          <li key={inp.spec_id} className="flex flex-wrap items-center gap-2">
                            <span className="text-text-3">{inp.parameter}</span><Value v={{ value: inp.value, unit: inp.unit, kind: inp.kind, bound: null }} />
                            {refNo(inp.source_id) && <a className="num text-accent-ink" href={`#ref-${refNo(inp.source_id)}`}>[{refNo(inp.source_id)}]</a>}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-text-3">Assumptions: {x.assumptions.join("; ")}.</p>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-4">
          <H id="visualizations">Visualizations</H>
          <Panel title={`Position among ${d.family_label.toLowerCase()} systems`} aside="Matching conditions only"><Context d={d} /></Panel>
        </section>

        <section className="flex flex-col gap-3">
          <H id="sources">Source references</H>
          {d.sources.length === 0 ? <Empty title="No sources stored">Values without a source cannot be verified.</Empty> : (
            <ol className="flex flex-col gap-3">
              {d.sources.map((s, i) => (
                <li key={s.id} id={`ref-${i + 1}`} className="grid scroll-mt-20 grid-cols-[28px_1fr] text-[13px]">
                  <span className="num text-text-3">[{i + 1}]</span>
                  <div>
                    <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-text hover:text-accent-ink">{s.title}<ExternalLink size={12} aria-hidden /></a>
                    <p className="text-text-3">{s.organization}, {s.source_type}{s.publication_date && `, published ${s.publication_date}`}, accessed {s.access_date}</p>
                    {s.notes && <p className="text-[12px] text-text-3">{s.notes}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="flex flex-col gap-4">
          <H id="confidence">Data confidence and limitations</H>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="text-[13px]">
              <p className="mb-2 text-text-3">Grades of the {d.confidence.total} stored values</p>
              <ul className="flex flex-col gap-1.5">
                {grades.map((g) => <li key={g} className="flex items-center gap-3"><GradeBadge grade={g} /><span className="num text-text">{d.confidence.counts[g]}</span><span className="text-text-2">{GRADE_TEXT[g]}</span></li>)}
              </ul>
              <p className="mt-3 text-[12px] text-text-3">Each value is graded from three facts: who published it, what kind of value it is, and whether its condition is stated. No weighting is involved. <Link className="text-accent-ink hover:underline" href="/library#method">Read the method</Link>.</p>
            </div>
            <div className="text-[13px] text-text-2">
              <p className="mb-2 text-text-3">Known limitations</p>
              <p>{d.limitations ?? "None recorded."}</p>
              {d.missing.length > 0 && <p className="mt-3"><span className="text-text-3">Not yet sourced: </span>{d.missing.map((m) => m.label.toLowerCase()).join(", ")}. Missing values are unknown, not zero.</p>}
            </div>
          </div>
        </section>
      </div>
      <nav aria-label="On this page" className="hidden xl:block">
        <div className="sticky top-20 flex flex-col gap-1 text-[13px]">
          <p className="mb-1 text-[12px] text-text-3">On this page</p>
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="py-0.5 text-text-2 hover:text-text">{label}</a>)}
        </div>
      </nav>
    </article>
  );
}
