import { describe, expect, it } from "vitest";
import { autoUnit, convert, formatNumber, UNIT_FACTORS } from "@/lib/units";

describe("unit conversion mirrors the backend definitions", () => {
  it("uses exact defined factors", () => {
    expect(UNIT_FACTORS.lbf).toBeCloseTo(4.4482216152605, 12);
    expect(UNIT_FACTORS.hp).toBeCloseTo(745.69987158227, 9);
    expect(UNIT_FACTORS.psi).toBeCloseTo(6894.757293168, 6);
  });
  it("converts and round-trips", () => {
    expect(convert(418000, "lbf", "kN")).toBeCloseTo(1859.3566, 3); // RS-25 sea-level thrust
    expect(convert(convert(123.4, "psi", "MPa"), "MPa", "psi")).toBeCloseTo(123.4, 9);
    expect(convert(4591, "hp", "kW")).toBeCloseTo(3423.5, 1);
  });
  it("rejects unknown units", () => {
    expect(() => convert(1, "furlong", "m")).toThrow(/Unknown unit/);
  });
  it("picks readable units automatically", () => {
    expect(autoUnit(0.092, "N")).toBe("mN");
    expect(autoUnit(845000, "N")).toBe("kN");
    expect(autoUnit(2300, "W")).toBe("kW");
  });
  it("formats to significant figures", () => {
    expect(formatNumber(1859.355)).toBe("1,859");
    expect(formatNumber(0.0921)).toBe("0.0921");
    expect(formatNumber(Number.NaN)).toBe("–");
  });
});
