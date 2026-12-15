"use client";
import { Download, ExternalLink, FileUp, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { GRADE_TEXT, GradeBadge, KIND_LABEL, KindMark } from "@/components/provenance";
import { Button, cx, Empty, ErrorState, inputBase, inputCls, LoadingBlock, PageHeader, Panel, Segmented } from "@/components/ui";
import { api, ApiError, download, useApi } from "@/lib/api";
import type { Grade, Kind, Source } from "@/lib/types";
import { KnowledgeGraph } from "@/components/knowledge-graph";
import { Papers } from "@/components/papers";

const TYPE_LABEL: Record<string, string> = {
  agency: "Space or defence agency", manufacturer: "Manufacturer", regulator: "Regulator", university: "University",
  encyclopedia: "Encyclopedia", press: "Press", user: "Imported by you",
};

function Sources() {
  const { data, error, loading, reload } = useApi<{ items: Source[] }>("/api/sources");
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const items = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.items ?? []).filter((s) => (type === "all" || s.source_type === type) &&
      (!t || `${s.title} ${s.organization} ${(s.related_systems ?? []).join(" ")}`.toLowerCase().includes(t)));
  }, [data, q, type]);
  const types = useMemo(() => {
    const c = new Map<string, number>();
    for (const s of data?.items ?? []) c.set(s.source_type, (c.get(s.source_type) ?? 0) + 1);
    return [...c];
  }, [data]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <Panel><LoadingBlock rows={8} label="Loading sources" /></Panel>;
  return (
    <section aria-labelledby="sources-h" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="sources-h" className="text-[17px] font-medium text-text">Sources <span className="num text-[13px] font-normal text-text-3">{data?.items.length}</span></h2>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="src-q">Search sources</label>
          <input id="src-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, organization or system" className={cx(inputBase, "w-72")} />
          <label className="sr-only" htmlFor="src-t">Source type</label>
          <select id="src-t" value={type} onChange={(e) => setType(e.target.value)} className={cx(inputBase, "w-auto")}>
            <option value="all">All types</option>
            {types.map(([t, n]) => <option key={t} value={t}>{TYPE_LABEL[t] ?? t} ({n})</option>)}
          </select>
        </div>
      </div>
      {items.length === 0 ? <Empty title="No sources match">Clear the search or pick another type.</Empty> : (
        <ul className="divide-y divide-line rounded-[var(--radius-panel)] border border-line bg-surface">
          {items.map((s) => (
            <li key={s.id} id={`src-${s.id}`} className="grid gap-x-8 gap-y-2 px-4 py-4 md:grid-cols-[minmax(0,1fr)_260px]">
              <div className="min-w-0">
                <a href={s.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-baseline gap-1.5 text-[14px] text-text hover:text-accent-ink">
                  {s.title}<ExternalLink size={12} aria-hidden className="shrink-0 translate-y-px text-text-3" /><span className="sr-only">(opens in a new tab)</span>
                </a>
                <p className="mt-0.5 text-[13px] text-text-2">{s.organization}</p>
                {s.notes && <p className="mt-1 max-w-[80ch] text-[12px] text-text-3">{s.notes}</p>}
                {!!s.related_systems?.length && <p className="mt-2 text-[12px] text-text-3">Used for {s.related_systems.join(", ")}</p>}
              </div>
              <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 text-[12px]">
                <dt className="text-text-3">Type</dt><dd className="text-text-2">{TYPE_LABEL[s.source_type] ?? s.source_type}</dd>
                <dt className="text-text-3">Published</dt><dd className="num text-text-2">{s.publication_date ?? "Not stated"}</dd>
                <dt className="text-text-3">Accessed</dt><dd className="num text-text-2">{s.access_date}</dd>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Method() {
  return (
    <Panel id="method" title="How confidence is graded" className="scroll-mt-20">
      <div className="space-y-4 text-[13px] text-text-2">
        <p>Every stored value gets one grade from three facts recorded with it: who published it, what kind of value it is, and whether its operating condition is stated. There is no weighting and no score; the first rule that applies decides.</p>
        <ul className="space-y-2">
          {(["D", "C", "B", "A"] as Grade[]).map((g) => <li key={g} className="flex gap-3"><GradeBadge grade={g} /><span>{GRADE_TEXT[g]}</span></li>)}
        </ul>
        <p>Rules are checked from D upwards. A missing condition lowers a value to B only for quantities that depend on it: thrust, specific impulse, power, efficiency and fuel consumption. A record’s overall grade is the best grade that, counted together with every better grade, covers at least half of its values.</p>
        <h3 className="pt-2 text-[13px] font-medium text-text">Kinds of value</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <li key={k} className="flex items-start gap-2"><KindMark kind={k} className="mt-1" /><span><span className="text-text">{k[0].toUpperCase() + k.slice(1)}.</span> {KIND_LABEL[k]}</span></li>)}
        </ul>
        <h3 className="pt-2 text-[13px] font-medium text-text">Calculated values</h3>
        <p>AERION calculates a value only from stored inputs that share a condition (and, for electric thrusters, a named operating point). Thrust-to-weight uses dry engine mass only, never a loaded vehicle mass. Each calculation lists its formula, inputs and assumptions on the system page.</p>
      </div>
    </Panel>
  );
}

const TEMPLATE = "system_slug,system_name,manufacturer,country,category,parameter,value,unit,condition,kind,operating_point,bound,note,source_title,source_organization,source_url\n";

interface Preview {
  ok: boolean; rows: (Record<string, string> & { row: number; valid: boolean })[];
  errors: { row: number; field: string | null; message: string }[]; warnings: { row: number; field: string | null; message: string }[];
  summary: { rows?: number; valid?: number; systems?: number; errors?: number; warnings?: number };
}

function ImportExport() {
  const [text, setText] = useState("");
  const [file, setFile] = useState<string | null>(null);
  const [prev, setPrev] = useState<Preview | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"file" | "paste">("file");
  const input = useRef<HTMLInputElement>(null);

  const preview = async (csv = text) => {
    setBusy(true); setErr(null); setDone(null);
    try { setPrev(await api<Preview>("/api/import/preview", { method: "POST", body: JSON.stringify({ csv }) })); }
    catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2_000_000) { setErr(new ApiError("That file is over 2 MB. Split it and import the parts.", 413)); return; }
    const t = await f.text();
    setFile(f.name); setText(t); preview(t);
  };
  const commit = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ added_specs: number; new_systems: string[]; skipped_duplicates: number }>("/api/import/commit", { method: "POST", body: JSON.stringify({ csv: text }) });
      setDone(`Imported ${r.added_specs} values${r.new_systems.length ? ` and ${r.new_systems.length} new systems` : ""}. ${r.skipped_duplicates} duplicates skipped.`);
      setPrev(null); setText(""); setFile(null);
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  };
  const byRow = useMemo(() => {
    const m = new Map<number, { e: string[]; w: string[] }>();
    for (const x of prev?.errors ?? []) { const v = m.get(x.row) ?? { e: [], w: [] }; v.e.push(x.message); m.set(x.row, v); }
    for (const x of prev?.warnings ?? []) { const v = m.get(x.row) ?? { e: [], w: [] }; v.w.push(x.message); m.set(x.row, v); }
    return m;
  }, [prev]);
  const fileErrors = prev?.errors.filter((e) => e.row === 0) ?? [];

  return (
    <Panel id="import" title="Import and export" className="scroll-mt-20">
      <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-3 text-[13px] text-text-2">
          <h3 className="font-medium text-text">Export</h3>
          <p>The whole dataset with every value as the source printed it, its unit, condition, kind and source.</p>
          <div className="flex flex-wrap gap-2">
            <a href="/api/export?format=csv" download className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-surface-2 px-3.5 text-[13px] font-medium text-text hover:bg-surface-3"><Download size={14} aria-hidden />CSV</a>
            <a href="/api/export?format=json" download className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-surface-2 px-3.5 text-[13px] font-medium text-text hover:bg-surface-3"><Download size={14} aria-hidden />JSON</a>
          </div>
          <h3 className="pt-4 font-medium text-text">Import your own values</h3>
          <p>CSV in the template format, or JSON: a list of row objects with the same column names. Each row needs a source URL. Curated records cannot be overwritten: imported data goes into new records marked as yours. Exact duplicates are skipped, and values that disagree with stored ones are kept side by side as a discrepancy. Nothing is saved until you confirm the preview.</p>
          <Button size="sm" variant="ghost" className="-ml-3" onClick={() => download("aerion-import-template.csv", TEMPLATE, "text/csv")}><Download size={14} aria-hidden />Blank template</Button>
        </div>

        <div className="min-w-0 space-y-4">
          <Segmented label="Import from" value={mode} onChange={setMode} options={[{ value: "file", label: "File" }, { value: "paste", label: "Paste" }]} />
          {mode === "file" ? (
            <div
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}
              className="flex flex-col items-start gap-3 rounded-[var(--radius-control)] border border-dashed border-line-strong p-6"
            >
              <FileUp size={18} aria-hidden className="text-text-3" />
              <p className="text-[13px] text-text-2">{file ? <>Loaded <span className="text-text">{file}</span></> : "Drop a .csv or .json file here, or choose one."}</p>
              <input ref={input} type="file" accept=".csv,text/csv,.json,application/json" className="sr-only" id="csv-file" onChange={(e) => onFile(e.target.files?.[0])} />
              <Button size="sm" variant="quiet" onClick={() => input.current?.click()}>Choose file</Button>
            </div>
          ) : (
            <div className="space-y-2">
              <label htmlFor="csv-paste" className="text-[12px] text-text-2">CSV with a header row, or a JSON array of rows</label>
              <textarea id="csv-paste" value={text} onChange={(e) => setText(e.target.value)} rows={8} spellCheck={false}
                className={cx(inputCls, "num h-auto py-2 text-[12px]")} placeholder={TEMPLATE.trim()} />
              <Button variant="quiet" disabled={!text.trim() || busy} onClick={() => preview()}>Preview</Button>
            </div>
          )}

          <div aria-live="polite">
            {err && <ErrorState error={err} />}
            {done && <p className="rounded-[var(--radius-control)] border border-ok/30 bg-ok/5 p-3 text-[13px] text-text">{done} <Link href="/database?sort=created_at&order=desc" className="text-accent-ink hover:underline">See them in the database</Link></p>}
            {busy && <p className="text-[13px] text-text-3">Checking…</p>}
          </div>

          {prev && (
            <div className="space-y-3">
              <p className="text-[13px] text-text-2">
                <span className="num text-text">{prev.summary.rows ?? 0}</span> rows, <span className="num text-text">{prev.summary.valid ?? 0}</span> valid, <span className="num text-text">{prev.summary.systems ?? 0}</span> systems.
                {" "}<span className={prev.errors.length ? "text-danger" : ""}>{prev.errors.length} errors</span>, <span className={prev.warnings.length ? "text-amber" : ""}>{prev.warnings.length} warnings</span>.
              </p>
              {fileErrors.map((e) => <p key={e.message} role="alert" className="text-[13px] text-danger">{e.message}</p>)}
              {prev.rows.length > 0 && (
                <div className="max-h-[420px] overflow-auto rounded-[var(--radius-control)] border border-line">
                  <table className="w-full min-w-[820px] text-[12px]">
                    <thead className="sticky top-0 bg-surface-2"><tr className="text-left text-text-3">
                      {["Row", "System", "Parameter", "Value", "Condition", "Kind", "Check"].map((h) => <th key={h} className="px-3 py-2 font-normal">{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {prev.rows.map((r) => {
                        const m = byRow.get(r.row);
                        return (
                          <tr key={r.row} className="border-t border-line align-top">
                            <td className="num px-3 py-2 text-text-3">{r.row}</td>
                            <td className="px-3 py-2 text-text">{r.system_name || r.system_slug}</td>
                            <td className="px-3 py-2 text-text-2">{r.parameter}</td>
                            <td className="num px-3 py-2 text-text-2">{r.value} {r.unit}</td>
                            <td className="px-3 py-2 text-text-2">{r.condition}</td>
                            <td className="px-3 py-2 text-text-2">{r.kind}</td>
                            <td className="px-3 py-2">
                              {!m && <span className="text-text-3">OK</span>}
                              {m?.e.map((x) => <p key={x} className="text-danger">{x}</p>)}
                              {m?.w.map((x) => <p key={x} className="text-amber">{x}</p>)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" disabled={!prev.ok || busy} onClick={commit}><Upload size={14} aria-hidden />Import {prev.summary.valid ?? 0} rows</Button>
                {!prev.ok && <span className="text-[12px] text-text-3">Fix the errors in your file and load it again.</span>}
              </div>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}

export default function LibraryPage() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-8">
      <PageHeader title="Research library" lede="Research papers, the knowledge graph linking them to the dataset, every source behind the values, the grading rules, and the way to bring your own data in."
        actions={<nav aria-label="On this page" className="flex gap-1">
          {[["#papers", "Papers"], ["#graph", "Knowledge graph"], ["#method", "Grading method"], ["#import", "Import and export"]].map(([h, l]) => <a key={h} href={h} className="inline-flex h-9 items-center rounded-[var(--radius-control)] px-3 text-[13px] text-text-2 hover:bg-surface-2 hover:text-text">{l}</a>)}
        </nav>} />
      <Papers />
      <KnowledgeGraph />
      <Sources />
      <Method />
      <ImportExport />
    </div>
  );
}
