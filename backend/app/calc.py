"""Propulsion relations used by AERION. Each returns a value plus the
method text shown to users, and refuses inputs it cannot defend."""
from __future__ import annotations

from dataclasses import dataclass

from .units import G0


class CalcError(ValueError):
    pass


@dataclass(frozen=True)
class Result:
    value: float
    unit: str
    formula: str
    assumptions: tuple[str, ...]


def _positive(**kw: float | None) -> None:
    for k, v in kw.items():
        if v is None:
            raise CalcError(f"Missing input: {k}")
        if not (v > 0) or v != v or v == float("inf"):
            raise CalcError(f"{k} must be a finite positive number (got {v})")


def specific_impulse(thrust_n: float, mdot_kg_s: float) -> Result:
    """Isp = F / (mdot * g0)."""
    _positive(thrust_n=thrust_n, mdot_kg_s=mdot_kg_s)
    return Result(thrust_n / (mdot_kg_s * G0), "s", "Isp = F / (ṁ · g₀)",
                  ("g₀ = 9.80665 m/s² (standard gravity)",
                   "F and ṁ must be measured at the same operating condition",
                   "F is total thrust including any pressure thrust at that condition"))


def mass_flow(thrust_n: float, isp_s: float) -> Result:
    """ṁ = F / (Isp * g0)."""
    _positive(thrust_n=thrust_n, isp_s=isp_s)
    return Result(thrust_n / (isp_s * G0), "kg/s", "ṁ = F / (Isp · g₀)",
                  ("Thrust and Isp must refer to the same condition (sea level or vacuum)",))


def exhaust_velocity(isp_s: float) -> Result:
    """Effective exhaust velocity c = Isp * g0."""
    _positive(isp_s=isp_s)
    return Result(isp_s * G0, "m/s", "c = Isp · g₀", ("Effective (not nozzle-exit) velocity",))


def thrust_to_weight(thrust_n: float, mass_kg: float) -> Result:
    """Engine thrust-to-weight ratio F / (m * g0)."""
    _positive(thrust_n=thrust_n, mass_kg=mass_kg)
    return Result(thrust_n / (mass_kg * G0), "-", "T/W = F / (m · g₀)",
                  ("Uses the engine mass as published (dry unless stated)",
                   "Weight evaluated at standard gravity"))


def jet_power(thrust_n: float, isp_s: float) -> Result:
    """Kinetic power in the exhaust P_jet = F * c / 2."""
    _positive(thrust_n=thrust_n, isp_s=isp_s)
    return Result(thrust_n * isp_s * G0 / 2, "W", "P_jet = F · Isp · g₀ / 2",
                  ("Ideal monoenergetic exhaust",))


def electric_thruster_efficiency(thrust_n: float, isp_s: float, input_power_w: float) -> Result:
    """Total thruster efficiency η = F² / (2 ṁ P) = F·Isp·g0 / (2P)."""
    _positive(thrust_n=thrust_n, isp_s=isp_s, input_power_w=input_power_w)
    eta = thrust_n * isp_s * G0 / (2 * input_power_w)
    if eta > 1:
        raise CalcError(f"Inputs imply efficiency {eta:.2f} > 1; they are not from one operating point")
    return Result(eta, "-", "η = F · Isp · g₀ / (2 P_in)",
                  ("Thrust, Isp and input power must be from one operating point",
                   "Uses the power definition the source gives (thruster or PPU input)"))
