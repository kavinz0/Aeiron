// Client-side mirror of backend/app/calc.py for sweeps and bounds (dozens of evaluations per change).
// Same formulas and the same refusals; the single-shot calculator still uses the API.
import { G0 } from "./units";

export type InKey = "thrust_n" | "mdot_kg_s" | "isp_s" | "mass_kg" | "input_power_w";
export type Rel = "isp" | "mass_flow" | "exhaust_velocity" | "thrust_to_weight" | "electric_efficiency" | "jet_power";
type Inputs = Partial<Record<InKey, number>>;

export const RELATIONS: Record<Rel, {
  label: string; output: string; unit: string; inputs: InKey[]; formula: string; assumptions: string[];
  f: (x: Inputs) => number;
}> = {
  isp: { label: "Specific impulse from thrust and mass flow", output: "Specific impulse", unit: "s", inputs: ["thrust_n", "mdot_kg_s"], formula: "Isp = F / (ṁ · g₀)",
    assumptions: ["F and ṁ measured at the same operating condition", "F is total thrust including pressure thrust"], f: (x) => x.thrust_n! / (x.mdot_kg_s! * G0) },
  mass_flow: { label: "Mass flow from thrust and Isp", output: "Mass flow", unit: "kg/s", inputs: ["thrust_n", "isp_s"], formula: "ṁ = F / (Isp · g₀)",
    assumptions: ["Thrust and Isp refer to the same condition"], f: (x) => x.thrust_n! / (x.isp_s! * G0) },
  exhaust_velocity: { label: "Effective exhaust velocity from Isp", output: "Exhaust velocity", unit: "m/s", inputs: ["isp_s"], formula: "c = Isp · g₀",
    assumptions: ["Effective, not nozzle-exit, velocity"], f: (x) => x.isp_s! * G0 },
  thrust_to_weight: { label: "Thrust-to-weight ratio", output: "Thrust-to-weight", unit: "-", inputs: ["thrust_n", "mass_kg"], formula: "T/W = F / (m · g₀)",
    assumptions: ["Engine mass as published (dry unless stated)", "Weight at standard gravity"], f: (x) => x.thrust_n! / (x.mass_kg! * G0) },
  electric_efficiency: { label: "Electric thruster efficiency", output: "Efficiency", unit: "-", inputs: ["thrust_n", "isp_s", "input_power_w"], formula: "η = F · Isp · g₀ / (2 P_in)",
    assumptions: ["Thrust, Isp and power from one operating point", "Results above 1 are refused as inconsistent inputs"], f: (x) => (x.thrust_n! * x.isp_s! * G0) / (2 * x.input_power_w!) },
  jet_power: { label: "Jet (kinetic) power", output: "Jet power", unit: "W", inputs: ["thrust_n", "isp_s"], formula: "P_jet = F · Isp · g₀ / 2",
    assumptions: ["Ideal monoenergetic exhaust"], f: (x) => (x.thrust_n! * x.isp_s! * G0) / 2 },
};

export const INPUTS: Record<InKey, { label: string; units: string[]; si: string; symbol: string }> = {
  thrust_n: { label: "Thrust", units: ["N", "mN", "kN", "MN", "lbf"], si: "N", symbol: "F" },
  mdot_kg_s: { label: "Mass flow", units: ["kg/s"], si: "kg/s", symbol: "ṁ" },
  isp_s: { label: "Specific impulse", units: ["s"], si: "s", symbol: "Isp" },
  mass_kg: { label: "Mass", units: ["kg", "t", "lb"], si: "kg", symbol: "m" },
  input_power_w: { label: "Input power", units: ["W", "kW", "MW", "hp"], si: "W", symbol: "P" },
};

export class SimError extends Error {}

/** Evaluate with the backend's refusals: inputs finite and positive, efficiency not above 1. */
export function evaluate(rel: Rel, x: Inputs): number {
  const r = RELATIONS[rel];
  for (const k of r.inputs) {
    const v = x[k];
    if (v === undefined || !(v > 0) || !isFinite(v)) throw new SimError(`${INPUTS[k].label} must be a finite positive number`);
  }
  const y = r.f(x);
  if (rel === "electric_efficiency" && y > 1) throw new SimError(`Inputs imply efficiency ${y.toFixed(2)} above 1; they are not from one operating point`);
  return y;
}

/** Worst-case bounds from ± relative input ranges, by evaluating every corner of the input box.
 *  Exact for these relations because each is monotonic in every input. Not a statistical interval. */
export function bounds(rel: Rel, x: Inputs, rel_unc: Partial<Record<InKey, number>>): { lo: number; hi: number } {
  const keys = RELATIONS[rel].inputs;
  let lo = Infinity, hi = -Infinity;
  for (let mask = 0; mask < 1 << keys.length; mask++) {
    const c: Inputs = { ...x };
    keys.forEach((k, i) => { const u = rel_unc[k] ?? 0; c[k] = x[k]! * (mask & (1 << i) ? 1 + u : 1 - u); });
    const y = RELATIONS[rel].f(c);
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  return { lo, hi };
}

/** Output across a range of one input, others held at nominal. */
export function sweep(rel: Rel, x: Inputs, key: InKey, from: number, to: number, n = 41): { x: number[]; y: number[] } {
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = from + ((to - from) * i) / (n - 1);
    if (!(v > 0)) continue;
    xs.push(v); ys.push(RELATIONS[rel].f({ ...x, [key]: v }));
  }
  return { x: xs, y: ys };
}

/** One-at-a-time sensitivity: % change of the output when each input moves by ±pct. */
export function tornado(rel: Rel, x: Inputs, pct: number): { key: InKey; down: number; up: number }[] {
  const y0 = RELATIONS[rel].f(x);
  return RELATIONS[rel].inputs.map((k) => ({
    key: k,
    down: (RELATIONS[rel].f({ ...x, [k]: x[k]! * (1 - pct) }) / y0 - 1) * 100,
    up: (RELATIONS[rel].f({ ...x, [k]: x[k]! * (1 + pct) }) / y0 - 1) * 100,
  }));
}

export interface Scenario {
  name: string; rel: Rel;
  values: Partial<Record<InKey, string>>; units: Partial<Record<InKey, string>>; unc: Partial<Record<InKey, string>>;
  origin?: string; // where the inputs came from, e.g. "RD-180, vacuum (database)"
  saved?: string;
}

export function encodeScenario(s: Scenario): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeScenario(t: string): Scenario | null {
  try {
    const s = JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g, "+").replace(/_/g, "/"))))) as Scenario;
    return s && s.rel in RELATIONS ? s : null;
  } catch { return null; }
}
