"use client";
import { Download, Info, Plus, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { AXIS, baseLayout, Chart } from "@/components/chart";
import { CompareStudio } from "@/components/compare-studio";
import { PDF_LINK, SaveToNotebook } from "@/components/notebook";
import { GradeBadge, KindLegend, KindMark } from "@/components/provenance";
import { Button, cx, Dot, Empty, ErrorState, FAMILY_COLOR, inputBase, inputCls, LoadingBlock, PageHeader, Panel, Segmented } from "@/components/ui";
import { useDisplay, Value } from "@/components/value";
import { api, ApiError, download, useApi } from "@/lib/api";
import { FAMILY_HEX } from "@/lib/plots";
import { useSettings } from "@/lib/settings";
import type { Derived, Spec, SystemSummary } from "@/lib/types";
import { convert } from "@/lib/units";
import { SYMBOL } from "@/lib/plots";

// Parameters whose value depends on the operating condition; an unstated condition matters only for these
const SENSITIVE = new Set(["thrust", "isp", "power", "efficiency", "tsfc", "bsfc"]);

interface Row { parameter: string; label: string; condition: string; condition_label: string; unit: string; cells: Record<string, Spec[]> }
interface Comparison { systems: SystemSummary[]; rows: Row[]; notes: string[]; gaps: { slug: string; name: string; missing: string[] }[]; derived: Record<string, Derived[]> }
interface Saved { id: number; name: string; slugs: string[]; created_at: string }

const MAX = 6;

function Picker({ all, selected, onAdd }: { all: SystemSummary[]; selected: string[]; onAdd: (slug: string) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    return all.filter((s) => !selected.includes(s.slug) && (!t || `${s.name} ${s.manufacturer ?? ""} ${s.category_label}`.toLowerCase().includes(t))).slice(0, 8);
  }, [all, q, selected]);
  const full = selected.length >= MAX;
  return (
    <div className="relative w-full max-w-sm">
      <label className="sr-only" htmlFor="cmp-add">Add a system to compare</label>
      <input
        id="cmp-add" role="combobox" aria-expanded={open && hits.length > 0} aria-controls="cmp-list" autoComplete="off"
        disabled={full} value={q} placeholder={full ? `Limit of ${MAX} systems reached` : "Add a system"}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) { onAdd(hits[0].slug); setQ(""); } if (e.key === "Escape") setOpen(false); }}
        className={inputCls}
      />
      {open && hits.length > 0 && (
        <ul id="cmp-list" role="listbox" className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-[var(--radius-control)] border border-line-strong bg-surface-2 py-1 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
          {hits.map((s) => (
            <li key={s.slug} role="option" aria-selected={false}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onAdd(s.slug); setQ(""); }}
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] text-text-2 hover:bg-surface-3 hover:text-text">
                <Dot color={FAMILY_COLOR[s.family]} /><span className="flex-1 truncate">{s.name}</span><span className="text-[12px] text-text-3">{s.category_label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Cell({ specs }: { specs: Spec[] }) {
  if (!specs.length) return <span className="text-[12px] text-text-3">Not published</span>;
  return (
    <div className="flex flex-col items-end gap-1">
      {specs.map((s) => (
        <div key={s.id} className="flex items-center gap-2">
          <Value v={s} />
          <GradeBadge grade={s.confidence} />
          {(s.operating_point || s.condition_note) && <span className="sr-only">{s.operating_point ?? s.condition_note}</span>}
        </div>
      ))}
      {specs.some((s) => s.operating_point || s.condition_note) && (
        <span className="max-w-[24ch] text-right text-[11px] text-text-3">{specs.map((s) => s.operating_point ?? s.condition_note).filter(Boolean).join("; ")}</span>
      )}
    </div>
  );
}

function RowChart({ c }: { c: Comparison }) {
  const disp = useDisplay();
  const { settings } = useSettings();
  const rows = useMemo(() => c.rows.filter((r) => c.systems.filter((s) => r.cells[s.slug].some((x) => x.bound !== "~")).length >= 2), [c]);
  const [key, setKey] = useState("");
  const row = useMemo(() => rows.find((r) => `${r.parameter}|${r.condition}` === key) ?? rows[0], [rows, key]);
  const [scale, setScale] = useState<"log" | "linear">(settings.chartScale);
  const fig = useMemo(() => {
    if (!row) return null;
    const pts = c.systems.map((s) => ({ s, v: row.cells[s.slug].find((x) => x.bound !== "~") }));
    const ref = pts.find((p) => p.v)!.v!;
    const unit = disp(Math.max(...pts.map((p) => p.v?.value ?? 0)), ref.unit).unit;
    const f = ref.unit === "-" || !unit ? 1 : convert(1, ref.unit, unit);
    const have = pts.filter((p) => p.v);
    return {
      data: [{
        // dot plot, not bars: a bar on a log axis has no honest baseline
        type: "scatter", mode: "markers+text", y: have.map((p) => p.s.name), x: have.map((p) => p.v!.value * f),
        marker: { color: have.map((p) => FAMILY_HEX[p.s.family]), symbol: have.map((p) => SYMBOL[p.v!.kind]), size: 12, line: { width: 1.5, color: have.map((p) => FAMILY_HEX[p.s.family]) } },
        text: have.map((p) => `${(p.v!.value * f).toLocaleString(undefined, { maximumSignificantDigits: 4 })} ${unit}`), textposition: "middle right", cliponaxis: false,
        textfont: { family: "Geist Mono, ui-monospace, monospace", size: 11, color: "#a4b3c7" },
        customdata: have.map((p) => [p.v!.kind, p.v!.confidence]),
        hovertemplate: `%{y}<br>%{text}<br>%{customdata[0]}, grade %{customdata[1]}<extra></extra>`,
      }],
      layout: baseLayout({
        showlegend: false, margin: { l: 8, r: 96, t: 8, b: 40 },
        xaxis: { ...AXIS, type: row.unit === "-" ? "linear" : scale, exponentformat: "none", separatethousands: true, title: { ...AXIS.title, text: `${row.label}${unit ? ` (${unit})` : ""}, ${row.condition_label.toLowerCase()}` } },
        yaxis: { ...AXIS, automargin: true, showgrid: false, range: [have.length - 0.5, -0.5], tickfont: { ...AXIS.tickfont, family: "Geist, ui-sans-serif, sans-serif", color: "#a4b3c7", size: 12 } },
      }),
      missing: pts.filter((p) => !p.v).map((p) => p.s.name),
    };
  }, [row, c, disp, scale]);
  if (!row || !fig) return <Empty title="No shared rows to chart">None of the stored parameters is published for two or more of these systems at the same condition.</Empty>;
  return (
    <Panel
      title="Side by side, one row at a time"
      aside={<Segmented size="sm" label="Axis scale" value={scale} onChange={setScale} options={[{ value: "log", label: "Log" }, { value: "linear", label: "Linear" }]} />}
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[12px] text-text-2">
          Row
          <select value={`${row.parameter}|${row.condition}`} onChange={(e) => setKey(e.target.value)} className={cx(inputBase, "h-8 w-auto py-0")}>
            {rows.map((r) => <option key={`${r.parameter}|${r.condition}`} value={`${r.parameter}|${r.condition}`}>{r.label}, {r.condition_label.toLowerCase()}</option>)}
          </select>
        </label>
        <span className="text-[12px] text-text-3">Only rows where two or more systems share the same condition are offered.</span>
      </div>
      <Chart data={fig.data} layout={fig.layout} height={Math.max(160, 56 + c.systems.length * 44)} label={`Bar chart of ${row.label} at ${row.condition_label}`} filename="aerion-comparison" />
      {fig.missing.length > 0 && <p className="mt-2 text-[12px] text-text-3">No value at this condition for {fig.missing.join(", ")}. Missing is shown as missing, not as zero.</p>}
    </Panel>
  );
}

function ComparePage() {
  const router = useRouter();
  const params = useSearchParams();
  const slugs = useMemo(() => (params.get("s") ?? "").split(",").filter(Boolean).slice(0, MAX), [params]);
  const setSlugs = (next: string[]) => router.replace(next.length ? `/compare?s=${next.join(",")}` : "/compare", { scroll: false });
  const all = useApi<{ items: SystemSummary[] }>("/api/systems");
  const saved = useApi<{ items: Saved[] }>("/api/comparisons");
  const [c, setC] = useState<Comparison | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const key = slugs.join(",");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- result mirrors the URL-selected systems
    if (slugs.length < 2) { setC(null); setErr(null); return; }
    let alive = true;
    setBusy(true);
    api<Comparison>("/api/compare", { method: "POST", body: JSON.stringify({ slugs }) })
      .then((d) => { if (alive) { setC(d); setErr(null); } })
      .catch((e: ApiError) => alive && setErr(e))
      .finally(() => alive && setBusy(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const derivedRows = useMemo(() => {
    if (!c) return [];
    const m = new Map<string, { label: string; unit: string; cells: Record<string, Derived | undefined> }>();
    for (const s of c.systems) for (const d of c.derived[s.slug] ?? []) {
      const k = `${d.metric}|${d.condition}`;
      if (!m.has(k)) m.set(k, { label: `${d.label}`, unit: d.unit, cells: {} });
      m.get(k)!.cells[s.slug] = d;
    }
    return [...m.values()];
  }, [c]);

  const report = async () => {
    try {
      const md = await api<string>(`/api/compare/report?${slugs.map((s) => `slugs=${encodeURIComponent(s)}`).join("&")}`);
      download(`aerion-comparison-${slugs.join("-")}.md`, md, "text/markdown");
    } catch (e) { setErr(e as ApiError); }
  };
  const save = async () => {
    const n = name.trim() || c!.systems.map((s) => s.name).join(" vs ");
    try {
      await api("/api/comparisons", { method: "POST", body: JSON.stringify({ name: n.slice(0, 120), slugs }) });
      setName(""); setMsg(`Saved as “${n}”`); saved.reload();
    } catch (e) { setErr(e as ApiError); }
  };
  const remove = async (id: number) => { await api(`/api/comparisons/${id}`, { method: "DELETE" }).catch(() => undefined); saved.reload(); };

  const bySlug = new Map((all.data?.items ?? []).map((s) => [s.slug, s]));

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        title="Compare systems"
        lede="Up to six systems side by side. Values sit in the same row only when they share a parameter and a condition, so a sea-level figure is never lined up against a vacuum one."
        actions={c && <>
          <a href={`/api/reports/compare.pdf?${slugs.map((s) => `slugs=${encodeURIComponent(s)}`).join("&")}`} download className={PDF_LINK.replace("h-8", "h-9").replace("text-[12px]", "text-[13px]")}><Download size={14} aria-hidden />Report (PDF)</a>
          <Button variant="quiet" onClick={report}><Download size={14} aria-hidden />Report (.md)</Button>
          <Button variant="quiet" onClick={() => download(`aerion-comparison-${slugs.join("-")}.json`, JSON.stringify(c, null, 2), "application/json")}><Download size={14} aria-hidden />JSON</Button>
        </>}
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {slugs.map((s) => {
          const sys = bySlug.get(s);
          return (
            <span key={s} className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-surface-2 pr-1 pl-3 text-[13px] text-text">
              {sys && <Dot color={FAMILY_COLOR[sys.family]} />}{sys?.name ?? s}
              <button type="button" aria-label={`Remove ${sys?.name ?? s}`} onClick={() => setSlugs(slugs.filter((x) => x !== s))}
                className="grid size-7 cursor-pointer place-items-center rounded-[4px] text-text-3 hover:bg-surface-3 hover:text-text"><X size={14} aria-hidden /></button>
            </span>
          );
        })}
        {all.data && <Picker all={all.data.items} selected={slugs} onAdd={(s) => setSlugs([...slugs, s])} />}
      </div>

      {all.error && <ErrorState error={all.error} onRetry={all.reload} />}
      {err && <div className="mb-6"><ErrorState error={err} /></div>}

      {slugs.length < 2 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Empty title={slugs.length ? "Add one more system" : "Pick two or more systems"}>
            Use the field above, or tick rows in the <Link href="/database" className="text-accent-ink hover:underline">Engine Database</Link> and press Compare. Mixing families works: the comparison explains which rows cannot be read across.
            <div className="mt-4 flex flex-wrap gap-2">
              {[["rs-25", "rl10b-2", "be-4"], ["nstar", "next-c", "spt-100"], ["cfm56-7b27", "leap-1a", "ge90-115b"]].map((set) => (
                <Button key={set.join()} size="sm" variant="quiet" onClick={() => setSlugs(set)}><Plus size={13} aria-hidden />{set.map((x) => bySlug.get(x)?.name ?? x).join(", ")}</Button>
              ))}
            </div>
          </Empty>
          <SavedList saved={saved.data?.items} bySlug={bySlug} onOpen={setSlugs} onDelete={remove} />
        </div>
      )}

      {slugs.length >= 2 && busy && !c && <Panel><LoadingBlock rows={6} label="Building comparison" /></Panel>}

      {c && slugs.length >= 2 && (
        <div className={cx("space-y-6 transition-opacity", busy && "opacity-60")}>
          {c.notes.length > 0 && (
            <ul className="space-y-2">
              {c.notes.map((n) => (
                <li key={n} className="flex gap-3 rounded-[var(--radius-control)] border border-line bg-surface p-3 text-[13px] text-text-2">
                  <Info size={16} aria-hidden className="mt-0.5 shrink-0 text-accent-ink" />{n}
                </li>
              ))}
            </ul>
          )}

          <Panel pad={false} title="Stored values" aside={<KindLegend />}>
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-[13px]" style={{ minWidth: 260 + c.systems.length * 180 }}>
                <colgroup><col style={{ width: 240 }} />{c.systems.map((s) => <col key={s.slug} />)}</colgroup>
                <caption className="sr-only">Values for each system grouped by parameter and condition</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className="sticky left-0 z-10 bg-surface px-4 py-3 text-left text-[12px] font-normal text-text-3">Parameter and condition</th>
                    {c.systems.map((s) => (
                      <th key={s.slug} scope="col" className="px-4 py-3 text-right align-bottom font-normal">
                        <Link href={`/database/${s.slug}`} className="font-medium text-text hover:text-accent-ink">{s.name}</Link>
                        <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[12px] text-text-3"><Dot color={FAMILY_COLOR[s.family]} />{s.category_label}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {c.rows.map((r) => (
                    <tr key={`${r.parameter}|${r.condition}`} className="border-b border-line align-top last:border-0 hover:bg-surface-2/50">
                      <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-2.5 text-left font-normal">
                        <span className="text-text">{r.label}</span>
                        <span className={cx("block text-[12px]", r.condition === "unspecified" && SENSITIVE.has(r.parameter) ? "text-amber" : "text-text-3")}>{r.condition_label}</span>
                      </th>
                      {c.systems.map((s) => <td key={s.slug} className="px-4 py-2.5 text-right"><Cell specs={r.cells[s.slug]} /></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <CompareStudio systems={c.systems} rows={c.rows} gaps={c.gaps} />

          <RowChart c={c} />

          {derivedRows.length > 0 && (
            <Panel pad={false} title={<span className="flex items-center gap-2"><KindMark kind="calculated" />Calculated from stored values</span>} aside="Only from inputs at one shared condition">
              <div className="overflow-x-auto">
                <table className="w-full table-fixed text-[13px]" style={{ minWidth: 260 + c.systems.length * 180 }}>
                <colgroup><col style={{ width: 240 }} />{c.systems.map((s) => <col key={s.slug} />)}</colgroup>
                  <tbody>
                    {derivedRows.map((r) => (
                      <tr key={r.label} className="border-b border-line last:border-0">
                        <th scope="row" className="sticky left-0 bg-surface px-4 py-2.5 text-left font-normal text-text">{r.label}</th>
                        {c.systems.map((s) => {
                          const d = r.cells[s.slug];
                          return (
                            <td key={s.slug} className="px-4 py-2.5 text-right">
                              {d ? <span title={`${d.formula}. ${d.assumptions.join(" ")}`}><Value v={{ value: d.value, unit: d.unit, kind: "calculated", bound: null }} /></span>
                                : <span className="text-[12px] text-text-3">Inputs incomplete</span>}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Panel title="What the sources do not give">
              <ul className="space-y-3 text-[13px]">
                {c.gaps.map((g) => (
                  <li key={g.slug}>
                    <span className="text-text">{g.name}</span>
                    <p className="text-text-3">{g.missing.length ? g.missing.join(", ") : "Every parameter expected for this family is stored."}</p>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Save this comparison">
              <div className="flex flex-col gap-3 sm:flex-row">
                <label className="sr-only" htmlFor="cmp-name">Name</label>
                <input id="cmp-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={c.systems.map((s) => s.name).join(" vs ")} className={inputCls} />
                <Button variant="primary" onClick={save}><Save size={14} aria-hidden />Save</Button>
              </div>
              <div className="mt-2"><SaveToNotebook make={() => ({
                title: name.trim() || c!.systems.map((x) => x.name).join(" vs "), tags: ["comparison"], systems: slugs, papers: [],
                attachment: { kind: "comparison", ref: slugs.join(","), label: c!.systems.map((x) => x.name).join(" vs ") },
                body: "## Observations\n\n- \n\nValues are compared only within one row (same parameter and condition).",
              })} /></div>
              <p aria-live="polite" className="mt-2 text-[12px] text-text-3">{msg ?? "Saved comparisons appear on the Overview and on this page."}</p>
              <div className="mt-4"><SavedList saved={saved.data?.items} bySlug={bySlug} onOpen={setSlugs} onDelete={remove} bare /></div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

function SavedList({ saved, bySlug, onOpen, onDelete, bare }: {
  saved?: Saved[]; bySlug: Map<string, SystemSummary>; onOpen: (s: string[]) => void; onDelete: (id: number) => void; bare?: boolean;
}) {
  const body = !saved ? <LoadingBlock rows={2} /> : saved.length === 0 ? <p className="text-[13px] text-text-3">No saved comparisons yet.</p> : (
    <ul className="divide-y divide-line">
      {saved.map((s) => (
        <li key={s.id} className="flex items-center gap-2 py-2">
          <button type="button" onClick={() => onOpen(s.slugs)} className="flex-1 cursor-pointer text-left text-[13px] text-text hover:text-accent-ink">
            {s.name}<span className="block text-[12px] text-text-3">{s.slugs.map((x) => bySlug.get(x)?.name ?? x).join(", ")}</span>
          </button>
          <button type="button" aria-label={`Delete ${s.name}`} onClick={() => onDelete(s.id)} className="grid size-8 cursor-pointer place-items-center rounded-[4px] text-text-3 hover:bg-surface-2 hover:text-danger"><Trash2 size={14} aria-hidden /></button>
        </li>
      ))}
    </ul>
  );
  return bare ? body : <Panel title="Saved comparisons">{body}</Panel>;
}

export default function Page() {
  return <Suspense fallback={<LoadingBlock rows={6} />}><ComparePage /></Suspense>;
}
