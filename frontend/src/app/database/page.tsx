"use client";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronLeft, ChevronRight, Columns3, Download, SlidersHorizontal, Star, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { GradeBadge, KindLegend } from "@/components/provenance";
import { Button, Dot, Empty, ErrorState, FAMILY_COLOR, inputBase, inputCls, LoadingBlock, PageHeader, cx } from "@/components/ui";
import { Value } from "@/components/value";
import { download, api, useApi } from "@/lib/api";
import type { Facets, Headline, SystemSummary } from "@/lib/types";
import { convert } from "@/lib/units";

const MULTI = ["family", "category", "country", "status"] as const;
const RANGES = [
  { key: "thrust", label: "Thrust", units: ["N", "kN", "lbf"], def: "kN" },
  { key: "isp", label: "Specific impulse", units: ["s"], def: "s" },
  { key: "power", label: "Power", units: ["W", "kW"], def: "kW" },
] as const;

function Check({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className="flex h-7 cursor-pointer items-center gap-2 rounded-[4px] px-1.5 text-[13px] text-text-2 hover:bg-surface-2 hover:text-text">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-3.5 accent-[var(--accent)]" />
      <span className="flex flex-1 items-center justify-between gap-2">{children}</span>
    </label>
  );
}

function cond(h: Headline | null) {
  if (!h) return null;
  return { sea_level: "SL", vacuum: "vac", static_takeoff: "T/O", max_reheat: "reheat", dry: "dry", operating_point: "op. pt", unspecified: "n/s", flight: "flight", cruise: "cruise", altitude: "alt" }[h.condition] ?? h.condition;
}

function Database() {
  const params = useSearchParams();
  const router = useRouter();
  const [showFilters, setShowFilters] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState(params.get("q") ?? "");
  const { data: facets } = useApi<Facets>("/api/facets");
  const sort = params.get("sort") ?? "name";
  const order = params.get("order") ?? "asc";

  // eslint-disable-next-line react-hooks/set-state-in-effect -- keep the box in sync with global search navigation
  useEffect(() => setQ(params.get("q") ?? ""), [params]);
  // Any filter or sort change returns to page 1; paging itself passes keepPage.
  const setParam = (mut: (p: URLSearchParams) => void, keepPage = false) => {
    const p = new URLSearchParams(params.toString());
    if (!keepPage) p.delete("page");
    mut(p);
    router.replace(`/database${p.toString() ? `?${p}` : ""}`, { scroll: false });
  };
  useEffect(() => {
    const t = setTimeout(() => { if ((params.get("q") ?? "") !== q) setParam((p) => (q ? p.set("q", q) : p.delete("q"))); }, 220);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const apiQuery = useMemo(() => {
    const p = new URLSearchParams();
    for (const [k, v] of params.entries()) {
      if (k.endsWith("_unit")) continue;
      const r = RANGES.find((r) => k === `${r.key}_min` || k === `${r.key}_max`);
      if (r) { const u = params.get(`${r.key}_unit`) ?? r.def; const n = Number(v); if (isFinite(n) && v !== "") p.append(k, String(convert(n, u, r.key === "power" ? "W" : r.key === "thrust" ? "N" : "s"))); }
      else p.append(k, v);
    }
    if (!p.has("page")) p.set("page", "1");
    if (!p.has("page_size")) p.set("page_size", "25");
    return p.toString();
  }, [params]);
  const { data, error, loading, reload } = useApi<{ items: SystemSummary[]; total: number; page: number; pages: number; page_size: number }>(`/api/systems?${apiQuery}`);
  const [favPending, setFavPending] = useState<Record<string, boolean>>({});
  const [favError, setFavError] = useState<string | null>(null);
  const isFav = (s: SystemSummary) => favPending[s.slug] ?? !!s.favorite;
  const toggleFav = async (s: SystemSummary) => {
    const next = !isFav(s);
    setFavPending((m) => ({ ...m, [s.slug]: next }));
    setFavError(null);
    try {
      await api(`/api/favorites/${s.slug}`, { method: next ? "PUT" : "DELETE" });
      await reload();
    } catch {
      setFavError(`Couldn't update favorites for ${s.name}. Try again.`);
    } finally {
      setFavPending((m) => { const rest = { ...m }; delete rest[s.slug]; return rest; });
    }
  };
  const favOnly = params.get("favorites") === "true";
  const active = ((favOnly ? [["favorites", "true"]] : []) as string[][]).concat(MULTI.flatMap((k) => params.getAll(k).map((v) => [k, v])).concat(RANGES.flatMap((r) => ["min", "max"].filter((b) => params.get(`${r.key}_${b}`)).map((b) => [`${r.key}_${b}`, params.get(`${r.key}_${b}`)!]))));
  const toggle = (k: string, v: string) => setParam((p) => { const cur = p.getAll(k); p.delete(k); (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]).forEach((x) => p.append(k, x)); });
  const labelFor = (k: string, v: string) => k === "family" ? facets?.families.find((f) => f.key === v)?.label : k === "category" ? facets?.categories.find((f) => f.key === v)?.label : k === "status" ? facets?.statuses.find((f) => f.key === v)?.label : v;

  const filters = (
    <div className="flex flex-col gap-5">
      {facets && (<>
        <fieldset><legend className="sr-only">Saved</legend>
          <Check checked={favOnly} onChange={() => setParam((p) => (favOnly ? p.delete("favorites") : p.set("favorites", "true")))}>
            <span className="flex items-center gap-2"><Star size={13} aria-hidden className="text-amber" />Favorites only</span>
          </Check>
        </fieldset>
        <fieldset><legend className="mb-1 text-[12px] text-text-3">Family</legend>
          {facets.families.map((f) => <Check key={f.key} checked={params.getAll("family").includes(f.key)} onChange={() => toggle("family", f.key)}><span className="flex items-center gap-2"><Dot color={FAMILY_COLOR[f.key]} />{f.label}</span><span className="num text-[11px] text-text-3">{f.count}</span></Check>)}
        </fieldset>
        <fieldset><legend className="mb-1 text-[12px] text-text-3">Category</legend>
          {facets.categories.filter((c) => c.count > 0).map((c) => <Check key={c.key} checked={params.getAll("category").includes(c.key)} onChange={() => toggle("category", c.key)}>{c.label}<span className="num text-[11px] text-text-3">{c.count}</span></Check>)}
        </fieldset>
        <fieldset><legend className="mb-1 text-[12px] text-text-3">Country of origin</legend>
          {facets.countries.map((c) => <Check key={c.key} checked={params.getAll("country").includes(c.key)} onChange={() => toggle("country", c.key)}>{c.key}<span className="num text-[11px] text-text-3">{c.count}</span></Check>)}
        </fieldset>
        <fieldset><legend className="mb-1 text-[12px] text-text-3">Status</legend>
          {facets.statuses.map((c) => <Check key={c.key} checked={params.getAll("status").includes(c.key)} onChange={() => toggle("status", c.key)}>{c.label}<span className="num text-[11px] text-text-3">{c.count}</span></Check>)}
        </fieldset>
        {RANGES.map((r) => (
          <fieldset key={r.key}><legend className="mb-1.5 text-[12px] text-text-3">{r.label}</legend>
            <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5">
              {(["min", "max"] as const).map((b) => (
                <input key={b} type="number" min={0} step="any" inputMode="decimal" aria-label={`${r.label} ${b}imum`} placeholder={b === "min" ? "Min" : "Max"}
                  defaultValue={params.get(`${r.key}_${b}`) ?? ""} className={cx(inputCls, "num h-8 px-2 text-[12px]")}
                  onBlur={(e) => setParam((p) => (e.target.value ? p.set(`${r.key}_${b}`, e.target.value) : p.delete(`${r.key}_${b}`)))}
                  onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
              ))}
              <select aria-label={`${r.label} unit`} value={params.get(`${r.key}_unit`) ?? r.def} disabled={r.units.length === 1}
                onChange={(e) => setParam((p) => p.set(`${r.key}_unit`, e.target.value))} className={cx(inputCls, "num h-8 w-auto px-2 text-[12px]")}>
                {r.units.map((u) => <option key={u}>{u}</option>)}
              </select>
            </div>
            {r.key === "thrust" && (
              <select aria-label="Thrust condition" value={params.get("thrust_condition") ?? ""} className={cx(inputCls, "mt-1.5 h-8 text-[12px]")}
                onChange={(e) => setParam((p) => (e.target.value ? p.set("thrust_condition", e.target.value) : p.delete("thrust_condition")))}>
                <option value="">Any condition</option>
                {Object.entries(facets.conditions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            )}
          </fieldset>
        ))}
      </>)}
    </div>
  );

  const items = data?.items ?? [];
  return (
    <>
      <PageHeader title="Engine Database"
        lede={<>Every value carries a provenance mark and a confidence grade. Thrust and Isp show the condition they were measured at.</>}
        actions={<>
          <Button size="sm" onClick={async () => download("aerion-dataset.csv", await api<string>("/api/export?format=csv"), "text/csv")}><Download size={14} aria-hidden />CSV</Button>
          <Button size="sm" onClick={async () => download("aerion-dataset.json", JSON.stringify(await api("/api/export?format=json"), null, 2), "application/json")}><Download size={14} aria-hidden />JSON</Button>
        </>} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[232px_minmax(0,1fr)]">
        <aside className="hidden lg:block" aria-label="Filters">{filters}</aside>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" aria-label="Search the database" placeholder="Name, manufacturer, country, propellant or application" className={cx(inputCls, "max-w-[420px] flex-1")} />
            <Button className="lg:hidden" onClick={() => setShowFilters(true)}><SlidersHorizontal size={14} aria-hidden />Filters{active.length ? ` (${active.length})` : ""}</Button>
            <div className="ml-auto flex items-center gap-2">
              <label className="sr-only" htmlFor="sort">Sort by</label>
              <select id="sort" value={sort} onChange={(e) => setParam((p) => p.set("sort", e.target.value))} className={cx(inputBase, "w-auto")}>
                {facets?.sorts.map((s) => <option key={s.key} value={s.key}>Sort: {s.label}{s.available ? ` (${s.available} with data)` : ""}</option>)}
              </select>
              <Button aria-label={order === "asc" ? "Ascending, switch to descending" : "Descending, switch to ascending"} onClick={() => setParam((p) => p.set("order", order === "asc" ? "desc" : "asc"))}>
                {order === "asc" ? <ArrowUpNarrowWide size={15} /> : <ArrowDownWideNarrow size={15} />}
              </Button>
            </div>
          </div>
          {active.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {active.map(([k, v]) => (
                <button key={k + v} onClick={() => setParam((p) => { if (MULTI.includes(k as typeof MULTI[number])) { const cur = p.getAll(k).filter((x) => x !== v); p.delete(k); cur.forEach((x) => p.append(k, x)); } else p.delete(k); })}
                  className="flex h-7 cursor-pointer items-center gap-1.5 rounded-[6px] border border-line-strong bg-surface-2 px-2 text-[12px] text-text-2 hover:text-text">
                  {k === "favorites" ? "Favorites" : k.includes("_") ? `${k.replace("_", " ")} ${v}` : labelFor(k, v)}<X size={12} aria-hidden /><span className="sr-only">Remove filter</span>
                </button>
              ))}
              <button className="cursor-pointer px-1 text-[12px] text-text-3 hover:text-text" onClick={() => router.replace("/database")}>Clear all</button>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 text-[12px] text-text-3">
            <span aria-live="polite">{loading ? "Searching" : `${data?.total ?? 0} system${data?.total === 1 ? "" : "s"}`}</span>
            <KindLegend />
          </div>

          {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <LoadingBlock rows={8} /> : items.length === 0 ? (
            favOnly && active.length === 1 && !q ? (
              <Empty title="No favorites yet" action={<Button size="sm" onClick={() => router.replace("/database")}>Show all systems</Button>}>
                Star a system in the list or on its profile to keep it here.
              </Empty>
            ) : (
              <Empty title="No systems match these filters" action={<Button size="sm" onClick={() => router.replace("/database")}>Clear filters</Button>}>
                Performance filters only match values stored at the selected condition. Missing values never count as a match.
              </Empty>
            )
          ) : (
            <div className={cx("overflow-x-auto rounded-[var(--radius-panel)] border border-line bg-surface transition-opacity", loading && "opacity-60")}>
              <table className="w-full min-w-[860px] border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-line text-left text-[12px] text-text-3">
                    <th className="w-10 py-2.5 pl-4 font-normal"><span className="sr-only">Select for comparison</span></th>
                    <th className="w-8 py-2.5 font-normal"><span className="sr-only">Favorite</span></th>
                    <th className="py-2.5 pr-4 font-normal">System</th>
                    <th className="py-2.5 pr-4 font-normal">Category</th>
                    <th className="hidden py-2.5 pr-4 font-normal 2xl:table-cell">Origin</th>
                    <th className="py-2.5 pr-4 text-right font-normal">Thrust</th>
                    <th className="py-2.5 pr-4 text-right font-normal">Isp</th>
                    <th className="py-2.5 pr-4 text-right font-normal">Mass</th>
                    <th className="py-2.5 pr-4 text-right font-normal">Power</th>
                    <th className="py-2.5 pr-4 font-normal">Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((s) => (
                    <tr key={s.slug} className={cx("border-b border-line last:border-0 transition-colors hover:bg-surface-2", picked.includes(s.slug) && "bg-accent-soft")}>
                      <td className="py-2 pl-4">
                        <input type="checkbox" aria-label={`Select ${s.name} for comparison`} checked={picked.includes(s.slug)} disabled={!picked.includes(s.slug) && picked.length >= 6}
                          onChange={() => setPicked((p) => (p.includes(s.slug) ? p.filter((x) => x !== s.slug) : [...p, s.slug]))} className="size-3.5 accent-[var(--accent)]" />
                      </td>
                      <td className="py-2">
                        <button onClick={() => toggleFav(s)} aria-pressed={isFav(s)} aria-label={isFav(s) ? `Remove ${s.name} from favorites` : `Add ${s.name} to favorites`}
                          className="grid size-8 cursor-pointer place-items-center rounded-md text-text-3 transition-colors hover:bg-surface-3 hover:text-text">
                          <Star size={15} strokeWidth={1.5} aria-hidden className={isFav(s) ? "fill-amber text-amber" : ""} />
                        </button>
                      </td>
                      <td className="py-2 pr-4">
                        <Link href={`/database/${s.slug}`} className="font-medium text-text hover:text-accent-ink">{s.name}</Link>
                        <div className="text-[12px] text-text-3">{s.manufacturer}</div>
                      </td>
                      <td className="py-2 pr-4 whitespace-nowrap text-text-2"><span className="flex items-center gap-2"><Dot color={FAMILY_COLOR[s.family]} />{s.category_label}</span></td>
                      <td className="hidden py-2 pr-4 whitespace-nowrap text-text-2 2xl:table-cell">{s.country}<div className="text-[12px] text-text-3">{s.status_label}{s.first_operational ? `, ${s.first_operational.slice(0, 4)}` : ""}</div></td>
                      {(["thrust", "isp", "mass", "power"] as const).map((k) => (
                        <td key={k} className="py-2 pr-4 text-right">
                          {s.headline[k] ? <><Value v={s.headline[k]!} />{(k === "thrust" || k === "isp") && <div className="num text-[11px] text-text-3">{cond(s.headline[k])}</div>}</> : <span className="text-text-3" aria-label="not available">–</span>}
                        </td>
                      ))}
                      <td className="py-2 pr-4 whitespace-nowrap"><span className="flex items-center gap-2"><GradeBadge grade={s.confidence.overall} /><span className="num hidden text-[11px] text-text-3 2xl:inline">{s.spec_count} values, {s.source_count} src</span></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {favError && <p role="alert" className="text-[12px] text-danger">{favError}</p>}
          {data && data.total > 0 && (
            <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 text-[12px] text-text-2">
              <span className="num">{(data.page - 1) * data.page_size + 1}–{Math.min(data.page * data.page_size, data.total)} of {data.total}</span>
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor="page-size">Rows per page</label>
                <select id="page-size" value={data.page_size} onChange={(e) => setParam((p) => p.set("page_size", e.target.value))} className={cx(inputBase, "h-8 w-auto text-[12px]")}>
                  {[...new Set([25, 50, 100, data.page_size])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} per page</option>)}
                </select>
                <Button size="sm" aria-label="Previous page" disabled={data.page <= 1} onClick={() => setParam((p) => p.set("page", String(data.page - 1)), true)}><ChevronLeft size={14} /></Button>
                <span className="num">Page {data.page} of {data.pages}</span>
                <Button size="sm" aria-label="Next page" disabled={data.page >= data.pages} onClick={() => setParam((p) => p.set("page", String(data.page + 1)), true)}><ChevronRight size={14} /></Button>
              </div>
            </nav>
          )}
          <p className="text-[12px] text-text-3">Thrust shows the preferred condition for each system (sea level, then take-off, then vacuum). Open a record to see every condition. Sorting by a parameter places systems without that value last.</p>
        </div>
      </div>

      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
          <div className="flex items-center gap-3 rounded-[10px] border border-line-strong bg-surface-3 px-3 py-2 shadow-[0_8px_30px_rgb(0_0_0/0.45)]">
            <span className="text-[13px] text-text-2"><span className="num text-text">{picked.length}</span> selected{picked.length < 2 ? ", pick one more" : ""}</span>
            <Button size="sm" variant="ghost" onClick={() => setPicked([])}>Clear</Button>
            <Button size="sm" variant="primary" disabled={picked.length < 2} onClick={() => router.push(`/compare?s=${picked.join(",")}`)}><Columns3 size={14} aria-hidden />Compare</Button>
          </div>
        </div>
      )}

      {showFilters && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-black/60" onClick={() => setShowFilters(false)} />
          <div className="absolute inset-y-0 right-0 w-[min(340px,90vw)] overflow-y-auto border-l border-line bg-rail p-4">
            <div className="mb-4 flex items-center justify-between"><p className="text-[14px] font-medium">Filters</p><Button size="sm" variant="ghost" onClick={() => setShowFilters(false)}>Done</Button></div>
            {filters}
          </div>
        </div>
      )}
    </>
  );
}

export default function DatabasePage() {
  return <Suspense fallback={<LoadingBlock rows={8} />}><Database /></Suspense>;
}
