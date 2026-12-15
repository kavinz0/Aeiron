"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { ComponentList, ComponentPanel, Viewer } from "@/components/engine";
import { SystemRow } from "@/components/system-bits";
import { Dot, Empty, ErrorState, FAMILY_COLOR, LoadingBlock, PageHeader, Panel, Segmented, cx } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { Facets, SystemSummary } from "@/lib/types";
import { CATEGORY_TEXT, GROUPS, MODEL_BY_ID, MODEL_CAVEAT, MODEL_FOR_CATEGORY, MODELS, type ModelId } from "@/three/catalog";

function Explorer() {
  const params = useSearchParams();
  const router = useRouter();
  const { data: facets } = useApi<Facets>("/api/facets");
  const { data: all, error, loading, reload } = useApi<{ items: SystemSummary[] }>("/api/systems?sort=name");
  const category = params.get("category") ?? (params.get("model") ? MODEL_BY_ID[params.get("model") as ModelId]?.category[0] : null) ?? "turbofan";
  const model = MODEL_FOR_CATEGORY[category];
  const def = model ? MODEL_BY_ID[model] : null;
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<"overview" | "inspect">("overview");
  const group = GROUPS.find((g) => g.categories.includes(category)) ?? GROUPS[0];
  const members = useMemo(() => (all?.items ?? []).filter((s) => s.category === category), [all, category]);
  const names = useMemo(() => Object.fromEntries((all?.items ?? []).map((s) => [s.slug, s.name])), [all]);
  const count = (c: string) => facets?.categories.find((x) => x.key === c)?.count ?? 0;
  const label = (c: string) => facets?.categories.find((x) => x.key === c)?.label ?? c;
  const go = (c: string) => { setSel(null); router.replace(`/explorer?category=${c}`, { scroll: false }); };

  return (
    <>
      <PageHeader title="Propulsion Explorer"
        lede="Inspect how each propulsion architecture works, then jump to the sourced records that represent it. Models are procedural, built to show function, not any one engine's exact geometry." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[200px_minmax(0,1fr)_320px]">
        <nav aria-label="Propulsion categories" className="-mx-1 flex gap-6 overflow-x-auto px-1 pb-1 xl:mx-0 xl:flex-col xl:gap-5 xl:overflow-visible xl:px-0">
          {GROUPS.map((g) => (
            <div key={g.id} className="shrink-0">
              <p className="mb-1.5 px-2.5 text-[12px] text-text-3">{g.label}</p>
              {g.categories.length === 0 ? <p className="px-2.5 text-[12px] text-text-3">No sourced records yet</p> : (
                <ul className="flex gap-0.5 xl:flex-col">
                  {g.categories.map((c) => (
                    <li key={c}>
                      <button onClick={() => go(c)} aria-current={c === category ? "true" : undefined}
                        className={cx("flex h-8 w-full cursor-pointer items-center justify-between gap-3 whitespace-nowrap rounded-[var(--radius-control)] px-2.5 text-[13px] transition-colors",
                          c === category ? "bg-surface-2 text-text shadow-[inset_0_0_0_1px_var(--line)]" : "text-text-2 hover:bg-surface hover:text-text")}>
                        <span className="flex items-center gap-2">{label(c)}</span>
                        <span className="num text-[11px] text-text-3">{count(c)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </nav>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-bg">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-2 text-[13px]">
                <Dot color={FAMILY_COLOR[def?.family ?? "air_breathing"]} />
                <span className="text-text">{label(category)}</span>
                {def && <span className="text-text-3">model: {def.name.toLowerCase()}</span>}
              </div>
              {def && <Segmented label="Explorer mode" size="sm" value={mode} onChange={(m) => { setMode(m); if (m === "overview") setSel(null); }}
                options={[{ value: "overview", label: "Overview" }, { value: "inspect", label: "Inspect" }]} />}
            </div>
            {def ? (
              <Viewer model={def.id} selected={sel} onSelect={(id) => { setSel(id); if (id) setMode("inspect"); }}
                className="h-[420px] sm:h-[560px]"
                fallback={<div className="p-4"><ComponentList def={def} selected={sel} onSelect={setSel} /></div>} />
            ) : (
              <div className="grid h-[320px] place-items-center p-8">
                <div className="max-w-[52ch] text-center text-[13px] text-text-2">
                  <p className="text-text">No 3D model for {label(category).toLowerCase()} yet</p>
                  <p className="mt-2">AERION only shows models that represent the architecture correctly. Reusing a turbofan or rocket model here would be misleading, so the sourced records below are the reference for this category.</p>
                </div>
              </div>
            )}
          </div>
          {MODEL_CAVEAT[category] && <p className="text-[12px] text-amber">{MODEL_CAVEAT[category]}</p>}
          <Panel title={`Sourced ${label(category).toLowerCase()} records`} aside={<Link className="hover:text-text" href={`/database?category=${category}`}>Open in database</Link>} pad={false}>
            <div className="p-2">
              {error ? <div className="p-2"><ErrorState error={error} onRetry={reload} /></div> : loading ? <div className="p-2"><LoadingBlock rows={3} /></div> : members.length ? (
                <ul>{members.map((s) => <SystemRow key={s.slug} s={s} />)}</ul>
              ) : <div className="p-2"><Empty title="No verified records in this category">The dataset only includes systems with a traceable source. {category === "hybrid_rocket" ? "Hybrid rocket data is a known research gap." : ""}</Empty></div>}
            </div>
          </Panel>
        </div>

        <aside className="flex flex-col gap-4">
          {def && mode === "inspect" ? (
            <Panel title="Component inspection">
              <ComponentPanel def={def} id={sel} onClose={() => setSel(null)} names={names} />
              <div className="mt-4 border-t border-line pt-3"><ComponentList def={def} selected={sel} onSelect={setSel} /></div>
            </Panel>
          ) : (
            <Panel title={group.label}>
              <div className="flex flex-col gap-3 text-[13px] text-text-2">
                <p>{group.text}</p>
                <p className="text-text">{label(category)}</p>
                <p className="-mt-2">{CATEGORY_TEXT[category]}</p>
                {def && <>
                  <p className="text-text">How the model is organised</p>
                  <p className="-mt-2">{def.summary}</p>
                  <ComponentList def={def} selected={sel} onSelect={(id) => { setSel(id); setMode("inspect"); }} />
                </>}
              </div>
            </Panel>
          )}
          <Panel title="Other architectures">
            <ul className="flex flex-col gap-1 text-[13px]">
              {MODELS.filter((m) => m.id !== def?.id).map((m) => (
                <li key={m.id}><button onClick={() => go(m.category[0])} className="cursor-pointer text-text-2 hover:text-text">{m.name}</button></li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>
    </>
  );
}

export default function ExplorerPage() {
  return <Suspense fallback={<LoadingBlock rows={6} />}><Explorer /></Suspense>;
}
