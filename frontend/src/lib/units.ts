// Mirrors backend/app/units.py. Values arrive in SI; these convert for display only.
export const G0 = 9.80665;
const LB = 0.45359237;
const LBF = LB * G0;
const HP = 550 * 0.3048 * LBF;
const PSI = LBF / 0.0254 ** 2;

export const UNIT_FACTORS: Record<string, number> = {
  N: 1, kN: 1e3, MN: 1e6, mN: 1e-3, lbf: LBF, klbf: 1e3 * LBF,
  kg: 1, t: 1e3, lb: LB,
  W: 1, kW: 1e3, MW: 1e6, hp: HP,
  Pa: 1, kPa: 1e3, MPa: 1e6, bar: 1e5, psi: PSI,
  s: 1, m: 1, ft: 0.3048, in: 0.0254, V: 1, "-": 1, "m/s": 1, "kg/s": 1,
  "kg/(N·s)": 1, "g/(kN·s)": 1e-6, "kg/J": 1, "g/kWh": 1e-3 / 3.6e6,
};

export type Quantity = "force" | "mass" | "power" | "pressure";
export const QUANTITY_OF_SI: Record<string, Quantity | undefined> = { N: "force", kg: "mass", W: "power", Pa: "pressure" };
export const CHOICES: Record<Quantity, string[]> = {
  force: ["N", "kN", "MN", "lbf"],
  mass: ["kg", "t", "lb"],
  power: ["W", "kW", "hp"],
  pressure: ["MPa", "bar", "psi"],
};

export function convert(value: number, from: string, to: string): number {
  const a = UNIT_FACTORS[from], b = UNIT_FACTORS[to];
  if (a === undefined || b === undefined) throw new Error(`Unknown unit ${from} or ${to}`);
  return (value * a) / b;
}

// "auto" picks a readable prefix for SI force/power so 0.092 N reads as 92 mN.
export function autoUnit(si: number, siUnit: string): string {
  const q = QUANTITY_OF_SI[siUnit];
  const a = Math.abs(si);
  if (q === "force") return a < 1 ? "mN" : a < 1e4 ? "N" : a < 1e7 ? "kN" : "MN";
  if (q === "power") return a < 1e3 ? "W" : a < 1e6 ? "kW" : "MW";
  if (q === "pressure") return "MPa";
  if (q === "mass") return a >= 1e5 ? "t" : "kg";
  if (siUnit === "kg/(N·s)") return "g/(kN·s)";
  if (siUnit === "kg/J") return "g/kWh";
  return siUnit;
}

export function formatNumber(v: number, sig = 4): string {
  if (!isFinite(v)) return "–";
  if (v === 0) return "0";
  const mag = Math.floor(Math.log10(Math.abs(v)));
  const decimals = Math.max(0, sig - 1 - mag);
  return v.toLocaleString("en-US", { maximumFractionDigits: Math.min(decimals, 6), minimumFractionDigits: 0 });
}
