import { describe, expect, it } from "vitest";
import { insights, sharedRows, year, type CmpRow } from "@/lib/insights";
import type { Spec, SystemSummary } from "@/lib/types";

const sys = (slug: string, first: string | null, d = 0, total = 4) =>
  ({ slug, name: slug.toUpperCase(), first_operational: first, confidence: { counts: { A: total - d, B: 0, C: 0, D: d }, total, overall: "A" } }) as unknown as SystemSummary;
const sp = (value: number, bound: string | null = null) => ({ value, bound } as Spec);
const row = (cells: Record<string, Spec[]>): CmpRow => ({ parameter: "thrust", label: "Thrust", condition: "vacuum", condition_label: "Vacuum", unit: "N", cells });

describe("insights", () => {
  it("ignores approximate values when finding shared rows", () => {
    const r = sharedRows([sys("a", null), sys("b", null)], [row({ a: [sp(10)], b: [sp(5, "~")] })]);
    expect(r).toEqual([]);
  });
  it("states the spread without naming a winner", () => {
    const out = insights([sys("a", "1981"), sys("b", "2014", 3)], [row({ a: [sp(2000)], b: [sp(1000)] })], (v) => String(v));
    expect(out[0].text).toContain("2.00× spread");
    expect(out.map((o) => o.text).join(" ")).not.toMatch(/best|winner|better/i);
    expect(out.some((o) => o.text.includes("grade D"))).toBe(true);
    expect(out.some((o) => o.text.includes("1981 to 2014"))).toBe(true);
  });
  it("parses years from free text", () => {
    expect(year({ first_operational: "c. 1958" })).toBe(1958);
    expect(year({ first_operational: null })).toBeNull();
  });
});
