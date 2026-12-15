import { describe, expect, it } from "vitest";
import { bounds, decodeScenario, encodeScenario, evaluate, SimError, sweep, tornado } from "@/lib/sim";
import { G0 } from "@/lib/units";

describe("sim", () => {
  it("matches the backend relations", () => {
    expect(evaluate("isp", { thrust_n: G0 * 300, mdot_kg_s: 1 })).toBeCloseTo(300);
    expect(evaluate("jet_power", { thrust_n: 2, isp_s: 1000 })).toBeCloseTo(G0 * 1000);
  });
  it("refuses bad inputs and efficiency above 1", () => {
    expect(() => evaluate("isp", { thrust_n: 1, mdot_kg_s: 0 })).toThrow(SimError);
    expect(() => evaluate("electric_efficiency", { thrust_n: 1, isp_s: 3000, input_power_w: 1000 })).toThrow(/above 1/);
  });
  it("bounds bracket the nominal and are exact at corners", () => {
    const b = bounds("isp", { thrust_n: 1000, mdot_kg_s: 1 }, { thrust_n: 0.1, mdot_kg_s: 0.1 });
    expect(b.lo).toBeCloseTo((900 / 1.1) / G0);
    expect(b.hi).toBeCloseTo((1100 / 0.9) / G0);
  });
  it("sweeps and ranks sensitivity", () => {
    const s = sweep("thrust_to_weight", { thrust_n: 1000, mass_kg: 10 }, "mass_kg", 5, 15, 3);
    expect(s.x).toEqual([5, 10, 15]);
    const t = tornado("isp", { thrust_n: 1000, mdot_kg_s: 1 }, 0.1);
    expect(t[0].up).toBeCloseTo(10);
    expect(t[1].up).toBeCloseTo(-9.0909, 3);
  });
  it("round-trips scenarios through a URL-safe token", () => {
    const s = { name: "Test ṁ", rel: "isp" as const, values: { thrust_n: "1" }, units: { thrust_n: "kN" }, unc: {} };
    const t = encodeScenario(s);
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeScenario(t)).toEqual(s);
    expect(decodeScenario("garbage!")).toBeNull();
  });
});
