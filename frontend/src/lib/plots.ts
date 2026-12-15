import { FAMILY_HEX } from "@/components/ui";
import type { PerfPoint } from "./types";

/** Pair thrust and Isp per system at one shared condition (never mixed). */
export function pairs(points: PerfPoint[], x: string, y: string, sameCondition = true) {
  const by = new Map<string, PerfPoint[]>();
  for (const p of points) by.set(p.slug, [...(by.get(p.slug) ?? []), p]);
  const out: { slug: string; name: string; family: string; category_label: string; x: PerfPoint; y: PerfPoint; condition: string }[] = [];
  for (const [slug, ps] of by) {
    for (const px of ps.filter((p) => p.parameter === x && p.bound !== "~" && p.condition !== "unspecified")) {
      const cands = ps.filter((p) => p.parameter === y && p.bound !== "~" && (!sameCondition || p.condition === px.condition) && (px.operating_point === null || p.operating_point === null || p.operating_point === px.operating_point));
      for (const py of cands.slice(0, 1)) out.push({ slug, name: px.name, family: px.family, category_label: px.category_label, x: px, y: py, condition: px.condition_label });
    }
  }
  return out;
}

export const FAMILY_ORDER = ["chemical_rocket", "electric", "air_breathing"];
export const FAMILY_NAME: Record<string, string> = { chemical_rocket: "Chemical rocket", electric: "Electric", air_breathing: "Air-breathing" };
export const SYMBOL: Record<string, string> = { published: "square", measured: "circle", reported: "square-open", estimated: "triangle-up-open", calculated: "diamond-open", simulated: "circle-open" };
export { FAMILY_HEX };
