"use client";
import { ExternalLink, FolderPlus, MessageSquare, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button, cx, Empty, ErrorState, inputBase, LoadingBlock, Panel } from "@/components/ui";
import { api, ApiError, useApi } from "@/lib/api";

export interface Paper {
  id: string; title: string; authors: string[]; year: number | null; venue: string | null; doc_type: string; url: string;
  report_number: string | null; topics: string[]; topic_labels: string[]; systems: string[]; verified: string; notes: number; collections: number[];
}
interface Note { id: number; text: string; created_at: string }
interface Coll { id: number; name: string; paper_ids: string[] }

function Notes({ paper, onChange }: { paper: Paper; onChange: () => void }) {
  const d = useApi<Paper & { note_items: Note[] }>(`/api/papers/${paper.id}`);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try { await api(`/api/papers/${paper.id}/notes`, { method: "POST", body: JSON.stringify({ text }) }); setText(""); d.reload(); onChange(); }
    catch (x) { setErr((x as ApiError).message); }
  };
  const del = async (id: number) => { await api(`/api/notes/${id}`, { method: "DELETE" }).catch(() => undefined); d.reload(); onChange(); };
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3">
      {d.data?.note_items.map((n) => (
        <div key={n.id} className="flex gap-2 text-[13px]">
          <p className="flex-1 whitespace-pre-wrap text-text-2">{n.text}<span className="ml-2 text-[11px] text-text-3">{new Date(n.created_at).toLocaleDateString()}</span></p>
          <button aria-label="Delete note" onClick={() => del(n.id)} className="grid size-7 shrink-0 cursor-pointer place-items-center rounded text-text-3 hover:text-danger"><Trash2 size={13} /></button>
        </div>
      ))}
      <form onSubmit={add} className="flex gap-2">
        <label className="sr-only" htmlFor={`note-${paper.id}`}>Add a note</label>
        <textarea id={`note-${paper.id}`} rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Your note on this paper" maxLength={4000}
          className={cx(inputBase, "min-h-9 flex-1 resize-y py-2")} />
        <Button size="sm" type="submit" disabled={!text.trim()}>Add note</Button>
      </form>
      {err && <p role="alert" className="text-[12px] text-danger">{err}</p>}
    </div>
  );
}

export function Papers() {
  const [q, setQ] = useState("");
  // the global search links here with ?pq=<title>
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read the URL once in the browser
  useEffect(() => { const t = new URLSearchParams(location.search).get("pq"); if (t) setQ(t); }, []);
  const [topic, setTopic] = useState("");
  const [coll, setColl] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const all = useApi<{ items: Paper[] }>("/api/papers");
  const cols = useApi<{ items: Coll[] }>("/api/collections");
  const items = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (all.data?.items ?? []).filter((p) =>
      (!t || `${p.title} ${p.authors.join(" ")} ${p.venue ?? ""}`.toLowerCase().includes(t)) &&
      (!topic || p.topics.includes(topic)) && (coll === null || p.collections.includes(coll)));
  }, [all.data, q, topic, coll]);
  const topics = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of all.data?.items ?? []) p.topics.forEach((t, i) => m.set(t, p.topic_labels[i] ?? t));
    return [...m];
  }, [all.data]);
  const reload = () => { all.reload(); cols.reload(); };
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    try { await api("/api/collections", { method: "POST", body: JSON.stringify({ name: newName }) }); setNewName(""); cols.reload(); }
    catch (x) { setMsg((x as ApiError).message); }
  };
  const toggle = async (c: Coll, p: Paper) => {
    const on = !p.collections.includes(c.id);
    await api(`/api/collections/${c.id}/papers/${p.id}`, { method: on ? "PUT" : "DELETE" }).catch(() => undefined);
    reload();
  };
  const removeColl = async (id: number) => { await api(`/api/collections/${id}`, { method: "DELETE" }).catch(() => undefined); if (coll === id) setColl(null); reload(); };

  if (all.error) return <ErrorState error={all.error} onRetry={all.reload} />;
  return (
    <section aria-labelledby="papers-h" id="papers" className="scroll-mt-20">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="papers-h" className="text-[17px] font-medium text-text">Papers <span className="num text-[13px] font-normal text-text-3">{all.data?.items.length}</span></h2>
          <p className="text-[12px] text-text-3">Recorded from their NASA Technical Reports Server pages. Title, authors, year and venue are as catalogued; topics are AERION&apos;s tagging.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="pap-q">Search papers</label>
          <input id="pap-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, author or venue" className={cx(inputBase, "w-64")} />
          <label className="sr-only" htmlFor="pap-t">Topic</label>
          <select id="pap-t" value={topic} onChange={(e) => setTopic(e.target.value)} className={cx(inputBase, "w-auto")}>
            <option value="">All topics</option>{topics.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <Panel pad={false}>
          {!all.data ? <div className="p-4"><LoadingBlock rows={5} label="Loading papers" /></div> : items.length === 0 ? (
            <div className="p-4"><Empty title="No papers match">Clear the search, topic or collection filter.</Empty></div>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((p) => (
                <li key={p.id} className="px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                    <div className="min-w-0 flex-1">
                      <a href={p.url} target="_blank" rel="noreferrer" className="group text-[14px] text-text hover:text-accent-ink">
                        {p.title}<ExternalLink size={12} aria-label="(opens NTRS)" className="ml-1.5 inline text-text-3 group-hover:text-accent-ink" />
                      </a>
                      <p className="mt-1 text-[12px] text-text-2">{p.authors.join(", ")}</p>
                      <p className="text-[12px] text-text-3">{[p.doc_type, p.venue, p.report_number].filter(Boolean).join(" · ")}</p>
                      <p className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                        {p.topic_labels.map((t) => <span key={t} className="rounded-[4px] bg-surface-3 px-1.5 py-0.5 text-text-2">{t}</span>)}
                        {p.systems.map((s) => <Link key={s} href={`/database/${s}`} className="rounded-[4px] border border-line px-1.5 py-0.5 text-accent-ink hover:border-accent">{s}</Link>)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2 text-[12px]">
                      <span className="num text-[15px] text-text">{p.year ?? "n.d."}</span>
                      <button onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}
                        className="flex cursor-pointer items-center gap-1 text-text-2 hover:text-text"><MessageSquare size={13} aria-hidden />{p.notes ? `${p.notes} note${p.notes > 1 ? "s" : ""}` : "Add note"}</button>
                      {(cols.data?.items.length ?? 0) > 0 && (
                        <details className="relative">
                          <summary className="cursor-pointer list-none text-text-2 hover:text-text">Collections{p.collections.length ? ` (${p.collections.length})` : ""}</summary>
                          <div className="absolute right-0 z-20 mt-1 w-52 rounded-[var(--radius-control)] border border-line-strong bg-surface-2 p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                            {cols.data!.items.map((c) => (
                              <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-text-2 hover:bg-surface-3">
                                <input type="checkbox" className="accent-[#168bff]" checked={p.collections.includes(c.id)} onChange={() => toggle(c, p)} />{c.name}
                              </label>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  </div>
                  {open === p.id && <Notes paper={p} onChange={all.reload} />}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Collections">
          <ul className="space-y-0.5 text-[13px]">
            <li><button onClick={() => setColl(null)} className={cx("w-full cursor-pointer rounded px-2 py-1.5 text-left", coll === null ? "bg-surface-2 text-text" : "text-text-2 hover:text-text")}>All papers</button></li>
            {cols.data?.items.map((c) => (
              <li key={c.id} className="flex items-center gap-1">
                <button onClick={() => setColl(c.id)} className={cx("flex-1 cursor-pointer rounded px-2 py-1.5 text-left", coll === c.id ? "bg-surface-2 text-text" : "text-text-2 hover:text-text")}>
                  {c.name} <span className="num text-text-3">{c.paper_ids.length}</span>
                </button>
                <button aria-label={`Delete collection ${c.name}`} onClick={() => removeColl(c.id)} className="grid size-7 cursor-pointer place-items-center rounded text-text-3 hover:text-danger"><Trash2 size={13} /></button>
              </li>
            ))}
          </ul>
          <form onSubmit={create} className="mt-3 flex gap-2">
            <label className="sr-only" htmlFor="coll-new">New collection name</label>
            <input id="coll-new" value={newName} maxLength={120} onChange={(e) => setNewName(e.target.value)} placeholder="New collection" className={cx(inputBase, "min-w-0 flex-1")} />
            <Button size="sm" type="submit" disabled={!newName.trim()} aria-label="Create collection"><FolderPlus size={14} aria-hidden /></Button>
          </form>
          {msg && <p role="alert" className="mt-2 text-[12px] text-danger">{msg}</p>}
        </Panel>
      </div>
    </section>
  );
}
