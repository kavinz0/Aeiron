"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cx, ErrorState, LoadingBlock, Panel } from "@/components/ui";
import { useApi } from "@/lib/api";

type Kind = "system" | "category" | "manufacturer" | "source" | "paper";
interface GNode { id: string; kind: Kind; label: string; degree: number; family?: string; slug?: string; url?: string; organization?: string; year?: number }
interface GEdge { source: string; target: string; rel: string }

const KIND: Record<Kind, { label: string; color: string; r: number }> = {
  category: { label: "Category", color: "#f2f6fc", r: 7 },
  system: { label: "System", color: "#168bff", r: 5 },
  manufacturer: { label: "Manufacturer", color: "#876bff", r: 4 },
  source: { label: "Source", color: "#7f90a6", r: 3 },
  paper: { label: "Paper", color: "#ffb547", r: 4.5 },
};
const W = 900, H = 600;

/** Deterministic Fruchterman-Reingold layout run once (no animation), with a weak pull to the centre. */
function layout(nodes: GNode[], edges: GEdge[]) {
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const n = nodes.length;
  const x = nodes.map((_, i) => W / 2 + Math.cos(i * 2.399) * 6 * Math.sqrt(i + 1));
  const y = nodes.map((_, i) => H / 2 + Math.sin(i * 2.399) * 6 * Math.sqrt(i + 1));
  const links = edges.map((e) => [idx.get(e.source)!, idx.get(e.target)!] as const);
  const k = Math.sqrt((W * H) / Math.max(1, n)) * 0.32;
  const iters = 400;
  for (let it = 0; it < iters; it++) {
    const temp = 40 * (1 - it / iters) + 0.5, dx = new Float64Array(n), dy = new Float64Array(n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const ax = x[i] - x[j], ay = y[i] - y[j], d = Math.sqrt(ax * ax + ay * ay) + 0.01, f = (k * k) / d / d;
      dx[i] += ax * f; dy[i] += ay * f; dx[j] -= ax * f; dy[j] -= ay * f;
    }
    for (const [a, b] of links) {
      const ax = x[b] - x[a], ay = y[b] - y[a], d = Math.sqrt(ax * ax + ay * ay) + 0.01, f = d / k;
      dx[a] += ax * f; dy[a] += ay * f; dx[b] -= ax * f; dy[b] -= ay * f;
    }
    for (let i = 0; i < n; i++) {
      dx[i] += (W / 2 - x[i]) * 0.25; dy[i] += (H / 2 - y[i]) * 0.4;
      const m = Math.hypot(dx[i], dy[i]) || 1, step = Math.min(m, temp);
      x[i] = Math.min(W - 24, Math.max(24, x[i] + (dx[i] / m) * step));
      y[i] = Math.min(H - 16, Math.max(16, y[i] + (dy[i] / m) * step));
    }
  }
  return { x, y, idx };
}

export function KnowledgeGraph() {
  const { data, error, reload } = useApi<{ nodes: GNode[]; edges: GEdge[] }>("/api/graph");
  const [hidden, setHidden] = useState<Set<Kind>>(new Set(["source"]));
  const [focus, setFocus] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const view = useMemo(() => {
    if (!data) return null;
    const nodes = data.nodes.filter((n) => !hidden.has(n.kind));
    const ids = new Set(nodes.map((n) => n.id));
    const edges = data.edges.filter((e) => ids.has(e.source) && ids.has(e.target));
    return { nodes, edges, ...layout(nodes, edges) };
  }, [data, hidden]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const active = hover ?? focus;
  const near = new Set<string>(active ? [active] : []);
  if (active && view) for (const e of view.edges) { if (e.source === active) near.add(e.target); if (e.target === active) near.add(e.source); }
  const sel = focus && data ? data.nodes.find((n) => n.id === focus) : null;
  const links = sel && data ? data.edges.filter((e) => e.source === sel.id || e.target === sel.id).map((e) => ({ rel: e.rel, other: data.nodes.find((n) => n.id === (e.source === sel.id ? e.target : e.source))!, out: e.source === sel.id })) : [];
  return (
    <Panel id="graph" title="Knowledge graph" className="scroll-mt-20"
      aside={<span>Built only from stored links: category, manufacturer, cited sources, paper tags</span>}>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Node types shown">
        {(Object.keys(KIND) as Kind[]).map((k) => (
          <button key={k} aria-pressed={!hidden.has(k)} onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
            className={cx("flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition-colors", hidden.has(k) ? "border-line text-text-3" : "border-line-strong text-text-2")}>
            <span className="size-2 rounded-full" style={{ background: hidden.has(k) ? "transparent" : KIND[k].color, outline: `1px solid ${KIND[k].color}` }} />{KIND[k].label}
            <span className="num text-text-3">{data?.nodes.filter((n) => n.kind === k).length ?? ""}</span>
          </button>
        ))}
      </div>
      {!view ? <LoadingBlock rows={8} label="Building graph" /> : (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
          <div className="overflow-hidden rounded-[var(--radius-control)] border border-line bg-bg">
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Graph of ${view.nodes.length} entities and ${view.edges.length} relationships. Select a node for its links, or use the list beside it.`}
              onClick={() => setFocus(null)}>
              {view.edges.map((e, i) => {
                const a = view.idx.get(e.source)!, b = view.idx.get(e.target)!;
                const on = active && (e.source === active || e.target === active);
                return <line key={i} x1={view.x[a]} y1={view.y[a]} x2={view.x[b]} y2={view.y[b]} stroke={on ? "#6cb4ff" : "rgba(164,179,199,0.14)"} strokeWidth={on ? 1.4 : 0.8} />;
              })}
              {view.nodes.map((n, i) => {
                const dim = active && !near.has(n.id);
                const big = n.kind === "category" || near.has(n.id);
                return (
                  <g key={n.id} transform={`translate(${view.x[i]},${view.y[i]})`} opacity={dim ? 0.18 : 1} className="cursor-pointer"
                    onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)}
                    onClick={(e) => { e.stopPropagation(); setFocus(focus === n.id ? null : n.id); }}>
                    <circle r={KIND[n.kind].r + Math.min(4, n.degree * 0.25)} fill={KIND[n.kind].color} stroke={focus === n.id ? "#fff" : "#050a14"} strokeWidth={focus === n.id ? 2 : 1} />
                    {big && <text x={view.x[i] > W - 160 ? -9 : 9} textAnchor={view.x[i] > W - 160 ? "end" : "start"} y={3.5} fontSize={n.kind === "category" ? 12 : 10.5} fill={n.kind === "category" ? "#f2f6fc" : "#a4b3c7"}
                      style={{ paintOrder: "stroke", stroke: "#050a14", strokeWidth: 3 }}>{n.label.length > 34 ? `${n.label.slice(0, 33)}…` : n.label}</text>}
                    <title>{`${KIND[n.kind].label}: ${n.label}`}</title>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="min-w-0 text-[13px]">
            {sel ? (
              <>
                <p className="text-[12px] text-text-3">{KIND[sel.kind].label}</p>
                <p className="text-text">{sel.label}</p>
                {sel.slug && <Link href={`/database/${sel.slug}`} className="text-[12px] text-accent-ink hover:underline">Open record</Link>}
                {sel.url && <a href={sel.url} target="_blank" rel="noreferrer" className="text-[12px] text-accent-ink hover:underline">Open on NTRS</a>}
                <ul className="mt-3 max-h-[440px] space-y-1 overflow-auto">
                  {links.map((l, i) => (
                    <li key={i}><button onClick={() => setFocus(l.other.id)} className="w-full cursor-pointer rounded px-1.5 py-1 text-left text-text-2 hover:bg-surface-2 hover:text-text">
                      <span className="text-text-3">{l.out ? l.rel : `← ${l.rel}`}</span> {l.other.label}
                    </button></li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className="text-text-3">Select a node to list its links. Most connected:</p>
                <ul className="mt-2 space-y-1">
                  {view.nodes.filter((n) => n.kind !== "category").sort((a, b) => b.degree - a.degree).slice(0, 10).map((n) => (
                    <li key={n.id}><button onClick={() => setFocus(n.id)} className="flex w-full cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-left text-text-2 hover:bg-surface-2 hover:text-text">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: KIND[n.kind].color }} /><span className="flex-1 truncate">{n.label}</span><span className="num text-text-3">{n.degree}</span>
                    </button></li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
