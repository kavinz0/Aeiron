"use client";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ComponentList, ComponentPanel, Viewer } from "@/components/engine";
import { SystemRow } from "@/components/system-bits";
import { Button, Dot, Empty, ErrorState, FAMILY_COLOR, LoadingBlock, Panel } from "@/components/ui";
import { useApi } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import type { SystemSummary } from "@/lib/types";
import { MODEL_BY_ID } from "@/three/catalog";

interface Overview {
  systems: number; categories: number; category_total: number; families: number; sources: number; primary_sources: number;
  specs: number; saved_comparisons: number; recently_explored: SystemSummary[]; recently_updated: SystemSummary[];
  activity: { action: string; subject: string; at: string }[]; by_family: { key: string; label: string; count: number }[];
}

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
const ACTION: Record<string, string> = { viewed: "Opened", compared: "Compared", imported: "Imported", seeded: "Dataset loaded" };

function Readout({ o }: { o: Overview }) {
  const ref = useRef<HTMLDListElement>(null);
  const { reducedMotion } = useSettings();
  // the one authored moment on this page: figures count up once from zero to their real values
  useGSAP(() => {
    if (reducedMotion) return;
    ref.current!.querySelectorAll<HTMLElement>("[data-count]").forEach((n) => {
      const end = Number(n.dataset.count);
      const obj = { v: 0 };
      gsap.to(obj, { v: end, duration: 0.9, ease: "power3.out", onUpdate: () => { n.textContent = Math.round(obj.v).toLocaleString("en-US"); } });
    });
  }, { scope: ref, dependencies: [o.systems, reducedMotion] });
  const rows: [string, number, React.ReactNode?][] = [
    ["Propulsion systems", o.systems],
    ["Categories represented", o.categories, <span key="c" className="text-text-3">of {o.category_total}</span>],
    ["Sources in the library", o.sources],
    ["Primary sources (agency, regulator, maker)", o.primary_sources],
    ["Values with provenance", o.specs],
    ["Saved comparisons", o.saved_comparisons],
  ];
  return (
    <dl ref={ref} className="divide-y divide-line">
      {rows.map(([k, v, extra]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
          <dt className="text-[13px] text-text-2">{k}</dt>
          <dd className="flex items-baseline gap-1.5"><span className="num text-[18px] text-text" data-count={v}>{v.toLocaleString("en-US")}</span>{extra}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function OverviewPage() {
  const { data: o, error, loading, reload } = useApi<Overview>("/api/overview");
  const { data: saved } = useApi<{ items: { id: number; name: string; slugs: string[] }[] }>("/api/comparisons");
  const [sel, setSel] = useState<string | null>(null);
  const { settings } = useSettings();
  const router = useRouter();
  const def = MODEL_BY_ID.turbofan;
  useEffect(() => {
    if (settings.landing !== "/" && !sessionStorage.getItem("aerion.landed")) {
      sessionStorage.setItem("aerion.landed", "1");
      router.replace(settings.landing);
    } else sessionStorage.setItem("aerion.landed", "1");
  }, [settings.landing, router]);

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,1fr)]">
        <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-bg">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line px-5 pt-5 pb-4">
            <div className="max-w-[60ch]">
              <h1 className="font-display text-[34px] leading-[1.08] tracking-[-0.01em]">Propulsion, with its sources attached</h1>
              <p className="mt-2 text-[14px] text-text-2">
                Published specifications for rocket, electric and air-breathing engines, each value marked with where it came from and how far to trust it.
              </p>
            </div>
          </div>
          <div className="relative">
            <Viewer model="turbofan" selected={sel} onSelect={setSel} compact autoRotate className="h-[400px] sm:h-[480px]"
              fallback={<div className="p-5"><ComponentList def={def} selected={sel} onSelect={setSel} /></div>} />
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex sm:inset-x-auto sm:left-3">
              <div className="pointer-events-auto w-full rounded-[8px] border border-white/10 bg-black/55 p-4 backdrop-blur-md sm:w-[340px]">
                <ComponentPanel def={def} id={sel} onClose={() => setSel(null)} brief />
              </div>
            </div>
          </div>
        </div>

        <Panel title="Dataset" aside={<Link href="/library" className="hover:text-text">How confidence is graded</Link>}>
          {error ? <ErrorState error={error} onRetry={reload} /> : loading || !o ? <LoadingBlock rows={6} /> : o.systems === 0 ? (
            <Empty title="The database is empty" action={<Link href="/library#import"><Button variant="primary" size="sm">Import a CSV</Button></Link>}>
              Start the API once to load the curated dataset (it seeds itself on first run), or import your own CSV with sources.
            </Empty>
          ) : (
            <>
              <Readout o={o} />
              <div className="mt-4">
                <p className="mb-2 text-[12px] text-text-3">Systems by family</p>
                <div className="flex h-2 overflow-hidden rounded-full bg-surface-2" role="img"
                  aria-label={o.by_family.map((f) => `${f.label} ${f.count}`).join(", ")}>
                  {o.by_family.map((f) => <span key={f.key} style={{ width: `${(f.count / o.systems) * 100}%`, background: FAMILY_COLOR[f.key] }} />)}
                </div>
                <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-2">
                  {o.by_family.map((f) => (
                    <li key={f.key}><Link href={`/database?family=${f.key}`} className="flex items-center gap-1.5 hover:text-text"><Dot color={FAMILY_COLOR[f.key]} />{f.label}<span className="num text-text-3">{f.count}</span></Link></li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </Panel>
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,1fr)]">
        <Panel title="Recently explored" aside={<Link href="/database" className="hover:text-text">Open database</Link>} pad={false}>
          <div className="p-2">
            {loading ? <div className="p-2"><LoadingBlock rows={5} /></div> : o && o.recently_explored.length ? (
              <ul>{o.recently_explored.map((s) => <SystemRow key={s.slug} s={s} meta={<span className="hidden md:inline">{s.status_label}</span>} />)}</ul>
            ) : (
              <div className="p-2">
                <Empty title="Nothing opened yet">Systems you open appear here. Start with the <Link className="text-accent-ink underline" href="/database/f-1">F-1</Link>, or browse the <Link className="text-accent-ink underline" href="/database">database</Link>.</Empty>
              </div>
            )}
          </div>
        </Panel>
        <div className="flex flex-col gap-6">
          <Panel title="Recently updated records" pad={false}>
            <ul className="p-2">
              {loading || !o ? <div className="p-2"><LoadingBlock rows={4} /></div> : o.recently_updated.slice(0, 4).map((s) => (
                <li key={s.slug}>
                  <Link href={`/database/${s.slug}`} className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] px-3 py-2 text-[13px] transition-colors hover:bg-surface-2">
                    <span className="truncate text-text">{s.name}</span>
                    <span className="num shrink-0 text-[12px] text-text-3">verified {s.last_verified ?? "unknown"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Research activity" aside={saved && saved.items.length > 0 && <Link className="hover:text-text" href="/compare">{saved.items.length} saved comparison{saved.items.length > 1 ? "s" : ""}</Link>}>
            {loading || !o ? <LoadingBlock rows={4} /> : o.activity.length === 0 ? <p className="text-[13px] text-text-3">No activity yet.</p> : (
              <ol className="flex flex-col gap-2 text-[13px]">
                {o.activity.slice(0, 6).map((a, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-text-2"><span className="text-text">{ACTION[a.action] ?? a.action}</span> {a.action === "viewed" ? <Link className="hover:text-text" href={`/database/${a.subject}`}>{a.subject}</Link> : a.action === "compared" ? a.subject.split(",").join(", ") : a.subject}</span>
                    <span className="num shrink-0 text-[11px] text-text-3">{ago(a.at)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </section>
    </div>
  );
}
