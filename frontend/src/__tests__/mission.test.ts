import { describe, expect, it } from "vitest";
import { escape, hohmann, size } from "@/lib/mission";
import { G0 } from "@/lib/units";

describe("mission", () => {
  it("Hohmann LEO 300 km to GEO radius matches the textbook ~3.9 km/s total", () => {
    const h = hohmann(300e3, 35786e3);
    expect(h.total / 1000).toBeCloseTo(3.89, 1);
    expect(h.tof / 3600).toBeCloseTo(5.27, 1);
  });
  it("escape from 300 km is about 3.2 km/s", () => {
    expect(escape(300e3).total / 1000).toBeCloseTo(3.2, 1);
  });
  it("rocket equation without tank mass", () => {
    const r = size({ payload: 1000, dry: 0, engineMass: 0, engines: 1, tankFraction: 0, isp: 300, thrust: 1e4, dv: 300 * G0 * Math.log(2) });
    expect(r.ok && r.mp).toBeCloseTo(1000);
    expect(r.ok && r.burn).toBeCloseTo((1000 / (1e4 / (300 * G0))));
  });
  it("refuses Δv above the single-stage ceiling", () => {
    const r = size({ payload: 100, dry: 0, engineMass: 0, engines: 1, tankFraction: 0.1, isp: 300, thrust: 1e4, dv: 9000 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.maxDv).toBeCloseTo(300 * G0 * Math.log(11));
  });
});
