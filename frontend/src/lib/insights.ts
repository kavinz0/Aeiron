// Descriptive comparison helpers. They state spreads and coverage; they never rank a system as "best",
// because which direction is better depends on the mission and the sources rarely share a test basis.
import type { Spec, SystemSummary } from "./types";

export interface CmpRow { parameter: string; label: string; condition: string; condition_label: string; unit: string; cells: Record<string, Spec[]> }
export interface SharedRow { key: string; label: string; condition: string; condition_label: string; unit: string; values: Record<string, Spec> }

/** Rows where at least `min` systems have a value that is not marked approximate. */
export function sharedRows(systems: SystemSummary[], rows: CmpRow[], min = 2): SharedRow[] {
  const out: SharedRow[] = [];
  for (const r of rows) {
    const values: Record<string, Spec> = {};
    for (const s of systems) {
      const v = r.cells[s.slug]?.find((x) => x.bound !== "~");
      if (v) values[s.slug] = v;
    }
    if (Object.keys(values).length >= min) out.push({ key: `${r.parameter}|${r.condition}`, label: r.label, condition: r.condition, condition_label: r.condition_label, unit: r.unit, values });
  }
  return out;
}

export function year(s: Pick<SystemSummary, "first_operational">): number | null {
  const m = s.first_operational?.match(/\d{4}/);
  return m ? Number(m[0]) : null;
}

export interface Insight { text: string; tone: "info" | "caution" }

export function insights(systems: SystemSummary[], rows: CmpRow[], fmt: (v: number, unit: string) => string): Insight[] {
  const name = Object.fromEntries(systems.map((s) => [s.slug, s.name]));
  const out: Insight[] = [];
  const shared = sharedRows(systems, rows)
    .map((r) => {
      const vs = Object.entries(r.values).sort((a, b) => b[1].value - a[1].value);
      const hi = vs[0], lo = vs[vs.length - 1];
      return { r, hi, lo, ratio: lo[1].value > 0 ? hi[1].value / lo[1].value : Infinity, n: vs.length };
    })
    .filter((x) => isFinite(x.ratio) && x.ratio > 1.0001)
    .sort((a, b) => b.ratio - a.ratio);
  for (const x of shared.slice(0, 5)) {
    const spread = x.ratio >= 10 ? `${Math.round(x.ratio).toLocaleString()}×` : `${x.ratio.toFixed(2)}×`;
    out.push({ tone: "info", text: `${x.r.label}${x.r.condition === "unspecified" ? "" : ` (${x.r.condition_label.toLowerCase()})`}, ${x.n} of ${systems.length} systems: ${name[x.hi[0]]} ${fmt(x.hi[1].value, x.r.unit)} to ${name[x.lo[0]]} ${fmt(x.lo[1].value, x.r.unit)}, a ${spread} spread.` });
  }
  const weak = systems.filter((s) => s.confidence.total > 0 && (s.confidence.counts.D ?? 0) / s.confidence.total >= 0.5);
  if (weak.length) out.push({ tone: "caution", text: `Half or more of the stored values for ${weak.map((s) => s.name).join(", ")} are grade D (unverified). Treat differences involving them as provisional.` });
  const years = systems.map(year).filter((y): y is number => y !== null);
  if (years.length >= 2 && Math.max(...years) - Math.min(...years) >= 20)
    out.push({ tone: "caution", text: `First operation spans ${Math.min(...years)} to ${Math.max(...years)}. Materials, test practice and published conventions changed over that time.` });
  if (!shared.length) out.push({ tone: "caution", text: "No parameter is published for two of these systems at the same condition, so no spread can be stated." });
  return out;
}
