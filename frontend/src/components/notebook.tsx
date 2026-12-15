"use client";
import { BookMarked, Download, FileText, Link2, NotebookPen, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, cx, Empty, ErrorState, inputBase, inputCls, LoadingBlock, Panel } from "@/components/ui";
import type { Paper } from "@/components/papers";
import { api, ApiError, download, useApi } from "@/lib/api";
import { Markdown } from "@/lib/markdown";
import type { SystemSummary } from "@/lib/types";

export type AttachKind = "scenario" | "mission" | "comparison";
export interface Attachment { kind: AttachKind; ref: string; label: string }
export interface Entry {
  id: number; title: string; body: string; tags: string[]; systems: string[]; papers: string[];
  attachment: Attachment | null; created_at: string; updated_at: string;
}
type Draft = Omit<Entry, "id" | "created_at" | "updated_at">;
const BLANK: Draft = { title: "", body: "", tags: [], systems: [], papers: [], attachment: null };

const ATTACH: Record<AttachKind, { label: string; href: (ref: string) => string }> = {
  scenario: { label: "Simulation scenario", href: (r) => `/analysis?s=${r}#studio` },
  mission: { label: "Mission plan", href: (r) => `/mission?m=${r}` },
  comparison: { label: "Comparison", href: (r) => `/compare?s=${r}` },
};
export const PDF_LINK = "inline-flex h-8 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-surface-2 px-3 text-[12px] font-medium text-text transition-colors hover:border-text-3/50 hover:bg-surface-3";
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** One-click "save to notebook" for the Studio, Mission Lab and Compare. */
export function SaveToNotebook({ make, disabled }: { make: () => Draft; disabled?: boolean }) {
  const [state, setState] = useState<{ id?: number; err?: string; busy?: boolean }>({});
  const save = async () => {
    setState({ busy: true });
    try { const e = await api<Entry>("/api/notebook", { method: "POST", body: JSON.stringify(make()) }); setState({ id: e.id }); }
    catch (x) { setState({ err: (x as ApiError).message }); }
  };
  if (state.id) return <Link href={`/notebook?e=${state.id}`} className="inline-flex h-8 items-center gap-1.5 text-[13px] text-accent-ink hover:underline"><BookMarked size={14} aria-hidden />Saved. Open in notebook</Link>;
  return (
    <span className="inline-flex items-center gap-2">
      <Button size="sm" onClick={save} disabled={disabled || state.busy}><NotebookPen size={14} aria-hidden />{state.busy ? "Saving" : "Save to notebook"}</Button>
      {state.err && <span role="alert" className="text-[12px] text-danger">{state.err}</span>}
    </span>
  );
}

function Picker({ label, options, value, onChange }: { label: string; options: { id: string; name: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  const names = new Map(options.map((o) => [o.id, o.name]));
  return (
    <div className="space-y-2">
      <label className="flex flex-col gap-1.5 text-[12px] text-text-2">
        {label}
        <select value="" onChange={(e) => e.target.value && onChange([...value, e.target.value])} className={inputCls}>
          <option value="">Add a link</option>
          {options.filter((o) => !value.includes(o.id)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </label>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((v) => (
            <li key={v} className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-line bg-surface-2 py-0.5 pl-2 pr-0.5 text-[12px] text-text-2">
              <span className="max-w-56 truncate">{names.get(v) ?? v}</span>
              <button type="button" aria-label={`Remove ${names.get(v) ?? v}`} onClick={() => onChange(value.filter((x) => x !== v))}
                className="grid size-6 cursor-pointer place-items-center rounded text-text-3 hover:text-text"><X size={12} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Editor({ start, systems, papers, onSaved, onCancel, id }: {
  start: Draft; id: number | null; systems: SystemSummary[]; papers: Paper[]; onSaved: (e: Entry) => void; onCancel: () => void;
}) {
  const [d, setD] = useState(start);
  const [tags, setTags] = useState(start.tags.join(", "));
  const [preview, setPreview] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setBusy(true); setErr(null);
    const body = JSON.stringify({ ...d, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) });
    try { onSaved(await api<Entry>(id ? `/api/notebook/${id}` : "/api/notebook", { method: id ? "PUT" : "POST", body })); }
    catch (x) { setErr((x as ApiError).message); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="flex flex-col gap-1.5 text-[12px] text-text-2">
        Title
        <input required maxLength={200} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} className={inputCls} />
      </label>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[12px] text-text-2">
          <label htmlFor="nb-body">Notes, in Markdown</label>
          <button type="button" onClick={() => setPreview(!preview)} className="cursor-pointer text-accent-ink hover:underline">{preview ? "Edit text" : "Preview"}</button>
        </div>
        {preview
          ? <div className="min-h-64 rounded-[var(--radius-control)] border border-line p-3">{d.body.trim() ? <Markdown text={d.body} /> : <p className="text-[13px] text-text-3">Nothing written yet.</p>}</div>
          : <textarea id="nb-body" rows={14} maxLength={50000} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })}
              placeholder={"## Question\nWhat limits the burn time?\n\n- Supports **bold**, `code`, lists and [links](https://ntrs.nasa.gov)"}
              className={cx(inputBase, "num min-h-64 w-full resize-y py-2 text-[13px] leading-relaxed")} />}
      </div>
      <label className="flex flex-col gap-1.5 text-[12px] text-text-2">
        Tags, separated by commas
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="nozzle, staging" className={inputCls} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Picker label="Linked records" value={d.systems} onChange={(v) => setD({ ...d, systems: v })} options={systems.map((s) => ({ id: s.slug, name: s.name }))} />
        <Picker label="Linked papers" value={d.papers} onChange={(v) => setD({ ...d, papers: v })} options={papers.map((p) => ({ id: p.id, name: `${p.title}${p.year ? ` (${p.year})` : ""}` }))} />
      </div>
      {d.attachment && (
        <p className="flex items-center gap-2 text-[13px] text-text-2">
          <Link2 size={14} aria-hidden className="text-text-3" />{ATTACH[d.attachment.kind].label}: {d.attachment.label || "attached"}
          <button type="button" onClick={() => setD({ ...d, attachment: null })} className="cursor-pointer text-[12px] text-text-3 hover:text-danger">Detach</button>
        </p>
      )}
      {err && <p role="alert" className="text-[13px] text-danger">{err}</p>}
      <div className="flex gap-2 border-t border-line pt-4">
        <Button type="submit" variant="primary" size="sm" disabled={busy || !d.title.trim()}>{busy ? "Saving" : id ? "Save changes" : "Create entry"}</Button>
        <Button type="button" size="sm" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function View({ e, systems, papers, onEdit, onDeleted }: { e: Entry; systems: SystemSummary[]; papers: Paper[]; onEdit: () => void; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sysName = new Map(systems.map((s) => [s.slug, s.name]));
  const paper = new Map(papers.map((p) => [p.id, p]));
  const del = async () => {
    try { await api(`/api/notebook/${e.id}`, { method: "DELETE" }); onDeleted(); }
    catch (x) { setErr((x as ApiError).message); }
  };
  const md = `# ${e.title}\n\n${e.body}\n`;
  return (
    <article className="space-y-5">
      <header className="space-y-2">
        <h2 className="text-[20px] font-medium leading-tight text-text [overflow-wrap:anywhere]">{e.title}</h2>
        <p className="text-[12px] text-text-3">Updated {when(e.updated_at)}{when(e.created_at) !== when(e.updated_at) && <> · created {when(e.created_at)}</>}</p>
        {e.tags.length > 0 && <p className="flex flex-wrap gap-1.5">{e.tags.map((t) => <span key={t} className="rounded-[var(--radius-control)] bg-surface-2 px-2 py-0.5 text-[12px] text-text-2">{t}</span>)}</p>}
      </header>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onEdit}><Pencil size={14} aria-hidden />Edit</Button>
        <a href={`/api/reports/notebook/${e.id}.pdf`} download className={PDF_LINK}><FileText size={14} aria-hidden />PDF</a>
        <Button size="sm" onClick={() => download(`aerion-note-${e.id}.md`, md, "text/markdown")}><Download size={14} aria-hidden />Markdown</Button>
        {confirm
          ? <><Button size="sm" className="!border-danger/60 !text-danger" onClick={del}>Delete this entry</Button><Button size="sm" onClick={() => setConfirm(false)}>Keep it</Button></>
          : <Button size="sm" onClick={() => setConfirm(true)}><Trash2 size={14} aria-hidden />Delete</Button>}
      </div>
      {err && <p role="alert" className="text-[13px] text-danger">{err}</p>}
      {e.body.trim() ? <Markdown text={e.body} /> : <p className="text-[13px] text-text-3">No notes written yet.</p>}
      {(e.attachment || e.systems.length > 0 || e.papers.length > 0) && (
        <dl className="space-y-3 border-t border-line pt-4 text-[13px]">
          {e.attachment && (
            <div><dt className="text-[12px] text-text-3">{ATTACH[e.attachment.kind].label}</dt>
              <dd><Link href={ATTACH[e.attachment.kind].href(e.attachment.ref)} className="text-accent-ink hover:underline">{e.attachment.label || "Open"}</Link></dd></div>
          )}
          {e.systems.length > 0 && (
            <div><dt className="text-[12px] text-text-3">Records</dt>
              <dd className="flex flex-wrap gap-x-3">{e.systems.map((s) => <Link key={s} href={`/database/${s}`} className="text-accent-ink hover:underline">{sysName.get(s) ?? s}</Link>)}</dd></div>
          )}
          {e.papers.length > 0 && (
            <div><dt className="text-[12px] text-text-3">Papers</dt>
              <dd className="space-y-1">{e.papers.map((p) => <a key={p} href={paper.get(p)?.url} target="_blank" rel="noreferrer" className="block text-accent-ink hover:underline">{paper.get(p)?.title ?? p}</a>)}</dd></div>
          )}
        </dl>
      )}
    </article>
  );
}

export function Notebook() {
  const router = useRouter();
  const params = useSearchParams();
  const sel = Number(params.get("e")) || null;
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [mode, setMode] = useState<"view" | "edit" | "new">("view");
  const list = useApi<{ items: Entry[] }>("/api/notebook");
  const systems = useApi<{ items: SystemSummary[] }>("/api/systems?sort=name&page_size=200");
  const papers = useApi<{ items: Paper[] }>("/api/papers");
  const all = useMemo(() => list.data?.items ?? [], [list.data]);
  const tags = useMemo(() => [...new Set(all.flatMap((e) => e.tags))].sort(), [all]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return all.filter((e) => (!t || `${e.title}\n${e.body}`.toLowerCase().includes(t)) && (!tag || e.tags.includes(tag)));
  }, [all, q, tag]);
  const current = all.find((e) => e.id === sel) ?? null;
  const go = (id: number | null) => { router.replace(id ? `/notebook?e=${id}` : "/notebook", { scroll: false }); setMode("view"); };

  // open the newest entry when none is selected, so the page never starts on a blank pane
  useEffect(() => { if (!sel && all.length && mode === "view") router.replace(`/notebook?e=${all[0].id}`, { scroll: false }); }, [sel, all, mode, router]);

  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (list.loading && !list.data) return <Panel><LoadingBlock rows={6} label="Loading notebook" /></Panel>;
  const sys = systems.data?.items ?? [], pap = papers.data?.items ?? [];
  const saved = (e: Entry) => { list.reload(); go(e.id); };

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="space-y-3" aria-label="Entries">
        <Button variant="primary" size="sm" className="w-full justify-center" onClick={() => setMode("new")}><Plus size={14} aria-hidden />New entry</Button>
        <label className="sr-only" htmlFor="nb-q">Search notebook</label>
        <input id="nb-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles and notes" className={inputCls} />
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by tag">
            {tags.map((t) => (
              <button key={t} aria-pressed={tag === t} onClick={() => setTag(tag === t ? "" : t)}
                className={cx("h-7 cursor-pointer rounded-[var(--radius-control)] border px-2 text-[12px] transition-colors",
                  tag === t ? "border-accent/60 bg-accent-soft text-text" : "border-line text-text-2 hover:text-text")}>{t}</button>
            ))}
          </div>
        )}
        <ul className="space-y-1">
          {shown.map((e) => (
            <li key={e.id}>
              <button onClick={() => go(e.id)} aria-current={e.id === sel && mode !== "new" ? "true" : undefined}
                className={cx("w-full cursor-pointer rounded-[var(--radius-control)] px-3 py-2.5 text-left transition-colors",
                  e.id === sel && mode !== "new" ? "bg-surface-2 shadow-[inset_0_0_0_1px_var(--line-strong)]" : "hover:bg-surface-2/60")}>
                <span className="line-clamp-2 text-[13px] font-medium text-text [overflow-wrap:anywhere]">{e.title}</span>
                <span className="mt-0.5 flex items-center gap-2 text-[11px] text-text-3">
                  {new Date(e.updated_at).toLocaleDateString()}
                  {e.attachment && <span>{ATTACH[e.attachment.kind].label}</span>}
                  {e.tags.length > 0 && <span className="truncate">{e.tags.join(", ")}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {all.length > 0 && shown.length === 0 && <p className="px-1 text-[13px] text-text-3">No entries match.</p>}
      </aside>
      <Panel>
        {mode === "new" ? (
          <Editor key="new" id={null} start={BLANK} systems={sys} papers={pap} onSaved={saved} onCancel={() => setMode("view")} />
        ) : mode === "edit" && current ? (
          <Editor key={current.id} id={current.id} start={current} systems={sys} papers={pap} onSaved={saved} onCancel={() => setMode("view")} />
        ) : current ? (
          <View e={current} systems={sys} papers={pap} onEdit={() => setMode("edit")} onDeleted={() => { list.reload(); go(null); }} />
        ) : (
          <Empty title={all.length ? "Choose an entry" : "No entries yet"}
            action={<Button size="sm" variant="primary" onClick={() => setMode("new")}><Plus size={14} aria-hidden />New entry</Button>}>
            {all.length ? "Pick an entry from the list." : "Write notes in Markdown, link records and papers, and save scenarios from the Simulation Studio, plans from the Mission Lab or comparisons straight here."}
          </Empty>
        )}
      </Panel>
    </div>
  );
}
