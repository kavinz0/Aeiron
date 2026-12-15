import { describe, expect, it } from "vitest";
import { pairs } from "@/lib/plots";
import type { PerfPoint } from "@/lib/types";

let id = 0;
const p = (slug: string, parameter: string, value: number, condition: string, extra: Partial<PerfPoint> = {}): PerfPoint => ({
  id: ++id, slug, name: slug, family: "chemical_rocket", category: "liquid_rocket", category_label: "Liquid rocket",
  parameter, label: parameter, value, unit: parameter === "isp" ? "s" : "N", original_value: null, original_unit: null,
  condition, condition_label: condition, condition_note: null, operating_point: null, kind: "published", bound: null,
  uncertainty: null, note: null, flagged: false, source_id: null, source_type: null, confidence: "A", ...extra,
});

describe("pairs", () => {
  it("never pairs values from different conditions", () => {
    const out = pairs([p("a", "thrust", 1e6, "sea_level"), p("a", "isp", 450, "vacuum")], "thrust", "isp");
    expect(out).toEqual([]);
  });
  it("pairs values at the same condition", () => {
    const out = pairs([p("a", "thrust", 1e6, "vacuum"), p("a", "isp", 450, "vacuum"), p("a", "isp", 300, "sea_level")], "thrust", "isp");
    expect(out).toHaveLength(1);
    expect(out[0].y.value).toBe(450);
  });
  it("skips approximate values and unstated conditions", () => {
    const out = pairs([
      p("a", "thrust", 1e6, "vacuum", { bound: "~" }), p("a", "isp", 450, "vacuum"),
      p("b", "thrust", 1e6, "unspecified"), p("b", "isp", 300, "unspecified"),
    ], "thrust", "isp");
    expect(out).toEqual([]);
  });
  it("keeps electric operating points apart", () => {
    const out = pairs([
      p("e", "thrust", 0.09, "operating_point", { operating_point: "high" }),
      p("e", "isp", 1600, "operating_point", { operating_point: "low" }),
    ], "thrust", "isp");
    expect(out).toEqual([]);
  });
});
