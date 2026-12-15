// Analytic mission sizing: two-body orbits around Earth and the ideal rocket equation.
// Educational only. No finite-burn, gravity-loss, drag, plane-change or staging effects unless the user adds them.
import { G0 } from "./units";

export const MU_EARTH = 3.986004418e14; // m³/s², IERS/WGS-84 value
export const R_EARTH = 6378137; // m, WGS-84 equatorial radius

const vCirc = (r: number) => Math.sqrt(MU_EARTH / r);

/** Two-impulse Hohmann transfer between coplanar circular orbits given as altitudes in metres. */
export function hohmann(h1: number, h2: number) {
  const r1 = R_EARTH + h1, r2 = R_EARTH + h2, a = (r1 + r2) / 2;
  const v1 = vCirc(r1), v2 = vCirc(r2);
  const vp = Math.sqrt(MU_EARTH * (2 / r1 - 1 / a)), va = Math.sqrt(MU_EARTH * (2 / r2 - 1 / a));
  const dv1 = Math.abs(vp - v1), dv2 = Math.abs(v2 - va);
  return { dv1, dv2, total: dv1 + dv2, tof: Math.PI * Math.sqrt(a ** 3 / MU_EARTH), r1, r2 };
}

/** Impulsive escape from a circular orbit: escape speed minus circular speed at that radius. */
export function escape(h: number) {
  const r = R_EARTH + h;
  return { total: Math.sqrt(2 * MU_EARTH / r) - vCirc(r), r };
}

/** Speed of a circular orbit at altitude h; used for the ascent case together with user-entered losses. */
export const circularSpeed = (h: number) => vCirc(R_EARTH + h);

export interface Sizing {
  payload: number; dry: number; engineMass: number; tankFraction: number; // tank/structure mass per kg of propellant
  isp: number; thrust: number; engines: number; dv: number;
}
export type SizeResult =
  | { ok: true; m0: number; mf: number; mp: number; massRatio: number; mdot: number; burn: number; a0: number; af: number; tw0: number }
  | { ok: false; reason: string; maxDv: number };

/** Single stage. With tank mass proportional to propellant, mp = M·(R−1)/(1 − k(R−1)); impossible once k(R−1) ≥ 1. */
export function size(s: Sizing): SizeResult {
  const R = Math.exp(s.dv / (s.isp * G0));
  const fixed = s.payload + s.dry + s.engineMass * s.engines;
  const k = s.tankFraction;
  // highest Δv reachable as propellant → ∞, for the reason text
  const maxDv = k > 0 ? s.isp * G0 * Math.log(1 + 1 / k) : Infinity;
  if (k * (R - 1) >= 1) return { ok: false, reason: `A single stage cannot reach this Δv: with tank mass at ${(k * 100).toFixed(1)}% of propellant, the ceiling is ${(maxDv / 1000).toFixed(2)} km/s at this Isp, however much propellant is added.`, maxDv };
  const mp = (fixed * (R - 1)) / (1 - k * (R - 1));
  const mf = fixed + k * mp, m0 = mf + mp;
  const F = s.thrust * s.engines, mdot = F / (s.isp * G0);
  return { ok: true, m0, mf, mp, massRatio: R, mdot, burn: mp / mdot, a0: F / m0, af: F / mf, tw0: F / (m0 * G0) };
}
