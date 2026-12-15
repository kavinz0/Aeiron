"use client";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Orbit, Rotate3d, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ComponentList, ComponentPanel, Viewer } from "@/components/engine";
import { SystemRow } from "@/components/system-bits";
import { Button, Dot, Empty, ErrorState, FAMILY_COLOR, LoadingBlock, Panel, cx } from "@/components/ui";
import { useApi } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import type { SystemSummary } from "@/lib/types";
import { MODEL_BY_ID } from "@/three/catalog";

interface Health {
  completeness_pct: number; missing_specs: number; unverified_values: number; recently_updated: number;
  source_coverage_pct: number; validation_issues: number; discrepancies: number; unspecified_condition: number;
}
interface IspPoint { slug: string; name: string; family: string; value: number; condition: string; operating_point: string | null; bound: string | null }
interface Overview {
  systems: number; categories: number; category_total: number; families: number; sources: number; primary_sources: number;
  specs: number; saved_comparisons: number; recently_explored: SystemSummary[]; recently_updated: SystemSummary[];
  activity: { action: string; subject: string; at: string }[]; by_family: { key: string; label: string; count: number }[];
  favorites: number; health: Health; technologies: { key: string; label: string; family: string; count: number }[]; isp_points: IspPoint[];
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
    ["Expected specifications present", Math.round(o.health.completeness_pct), <span key="p" className="text-text-3">%</span>],
    ["Saved comparisons", o.saved_comparisons],
    ["Favorites", o.favorites],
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
            <div className="max-w-[62ch]">
              <h1 className="font-display text-[38px] leading-[1.05] tracking-[-0.01em]">Explore. Analyze. Engineer.</h1>
              <p className="mt-2 text-[14px] text-text-2">
                Rocket, electric and air-breathing propulsion from published sources. Every value is marked with where it came from and how far to trust it.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/explorer"><Button variant="primary" size="sm"><Rotate3d size={14} aria-hidden />Explore propulsion</Button></Link>
                <Link href="/mission"><Button size="sm"><Orbit size={14} aria-hidden />Open Mission Design Lab</Button></Link>
                <Button size="sm" variant="ghost" onClick={() => window.dispatchEvent(new Event("aerion:open-palette"))}><Search size={14} aria-hidden />Search<kbd className="num ml-1 rounded border border-line-strong px-1 text-[10px] text-text-3">⌘K</kbd></Button>
              </div>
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

      {o && o.systems > 0 && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)]">
          <DatasetHealth h={o.health} />
          <IspOverview points={o.isp_points} />
          <Technologies techs={o.technologies} />
        </section>
      )}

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

function HealthRow({ label, value, hint, href, tone }: { label: string; value: React.ReactNode; hint: string; href?: string; tone?: "amber" }) {
  const body = (
    <>
      <span className="min-w-0">
        <span className="block text-[13px] text-text">{label}</span>
        <span className="block text-[12px] text-text-3">{hint}</span>
      </span>
      <span className={cx("num shrink-0 text-[16px]", tone === "amber" ? "text-amber" : "text-text")}>{value}</span>
    </>
  );
  return (
    <li>
      {href ? <Link href={href} className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] px-2 py-2 transition-colors hover:bg-surface-2">{body}</Link>
        : <div className="flex items-center justify-between gap-4 px-2 py-2">{body}</div>}
    </li>
  );
}

function DatasetHealth({ h }: { h: Health }) {
  return (
    <Panel title="Dataset health" aside={<Link href="/intelligence" className="hover:text-text">Details</Link>} pad={false}>
      <ul className="p-2">
        <HealthRow label="Missing specifications" value={h.missing_specs} hint="Expected parameters no source has given yet" href="/intelligence" />
        <HealthRow label="Unverified values" value={h.unverified_values} hint="Grade D: estimated, simulated or flagged by the source" tone={h.unverified_values ? "amber" : undefined} />
        <HealthRow label="Validation issues" value={h.validation_issues} hint={`${h.discrepancies} source discrepancies, ${h.unspecified_condition} values without a stated condition`} tone={h.validation_issues ? "amber" : undefined} />
        <HealthRow label="Source coverage" value={`${h.source_coverage_pct}%`} hint="Values linked to a citable source" />
        <HealthRow label="Updated in the last 30 days" value={h.recently_updated} hint="Records added, imported or re-verified" />
      </ul>
    </Panel>
  );
}

// Log-scale dot strip of specific impulse. Rockets at vacuum, electric at their stated operating point;
// the two conditions are drawn on separate rows and never mixed.
function IspOverview({ points }: { points: IspPoint[] }) {
  const rows = [
    { key: "chemical_rocket", label: "Chemical rockets, vacuum", pts: points.filter((p) => p.family === "chemical_rocket" && p.condition === "vacuum") },
    { key: "electric", label: "Electric, operating point", pts: points.filter((p) => p.family === "electric" && p.condition === "operating_point") },
  ];
  const lo = Math.log10(100), hi = Math.log10(10000);
  const x = (v: number) => 4 + ((Math.log10(v) - lo) / (hi - lo)) * 92;
  const ticks = [100, 300, 1000, 3000, 10000];
  return (
    <Panel title="Specific impulse across the database" aside={<Link href="/analysis" className="hover:text-text">Performance map</Link>}>
      <figure>
        <div className="flex flex-col gap-5" role="img" aria-label={rows.map((r) => `${r.label}: ${r.pts.map((p) => `${p.name} ${Math.round(p.value)} s`).join(", ") || "no values"}`).join(". ")}>
          {rows.map((r) => (
            <div key={r.key}>
              <p className="mb-2 flex items-center gap-2 text-[12px] text-text-2"><Dot color={FAMILY_COLOR[r.key]} />{r.label}<span className="num text-text-3">{r.pts.length}</span></p>
              <div className="relative h-7 rounded-md bg-surface-2">
                {ticks.map((t) => <span key={t} aria-hidden className="absolute inset-y-0 w-px bg-line" style={{ left: `${x(t)}%` }} />)}
                {r.pts.map((p) => (
                  <Link key={p.slug + p.value} href={`/database/${p.slug}`} title={`${p.name}: ${Math.round(p.value).toLocaleString("en-US")} s${p.operating_point ? ` at ${p.operating_point}` : ""}`}
                    className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface transition-transform hover:scale-125"
                    style={{ left: `${x(p.value)}%`, background: FAMILY_COLOR[r.key] }}>
                    <span className="sr-only">{p.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
          <div className="relative h-4" aria-hidden>
            {ticks.map((t) => <span key={t} className="num absolute -translate-x-1/2 text-[11px] text-text-3" style={{ left: `${x(t)}%` }}>{t.toLocaleString("en-US")}</span>)}
          </div>
        </div>
        <figcaption className="mt-3 text-[12px] text-text-3">Seconds, log scale. Approximate (~) values are left out. Hover a dot for the system; select it to open the record.</figcaption>
      </figure>
    </Panel>
  );
}

function Technologies({ techs }: { techs: Overview["technologies"] }) {
  return (
    <Panel title="Technologies" aside={<Link href="/explorer" className="hover:text-text">Explorer</Link>} pad={false}>
      <ul className="grid grid-cols-2 gap-px p-2">
        {techs.map((t) => (
          <li key={t.key}>
            <Link href={`/explorer?category=${t.key}`} className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 py-2 text-[13px] transition-colors hover:bg-surface-2">
              <span className="flex min-w-0 items-center gap-2 text-text-2"><Dot color={FAMILY_COLOR[t.family]} /><span className="truncate">{t.label}</span></span>
              <span className={cx("num text-[12px]", t.count ? "text-text" : "text-text-3")}>{t.count || "gap"}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="px-4 pb-3 text-[12px] text-text-3">&ldquo;gap&rdquo; means no sourced record yet, not that the technology is unimportant.</p>
    </Panel>
  );
}
