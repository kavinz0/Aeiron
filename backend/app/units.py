"""Unit definitions and conversions.

All values are stored in SI base units. Conversion factors are exact
definitions where one exists (lbf, lb, hp, psi are defined exactly in
terms of SI), so round trips are lossless to floating-point precision.
"""
from __future__ import annotations

G0 = 9.80665  # m/s^2, standard gravity (exact, CGPM 1901)
LB_TO_KG = 0.45359237  # exact (international pound, 1959)
LBF_TO_N = LB_TO_KG * G0  # exact: 4.4482216152605 N
HP_TO_W = 550 * 0.3048 * LBF_TO_N  # mechanical horsepower, 745.69987158227 W
PSI_TO_PA = LBF_TO_N / (0.0254**2)  # 6894.757293168 Pa
FT_TO_M = 0.3048
IN_TO_M = 0.0254

# quantity -> {unit: factor to SI}
UNITS: dict[str, dict[str, float]] = {
    "force": {"N": 1.0, "kN": 1e3, "MN": 1e6, "mN": 1e-3, "lbf": LBF_TO_N, "klbf": 1e3 * LBF_TO_N, "tf": 1e3 * G0},
    "mass": {"kg": 1.0, "t": 1e3, "g": 1e-3, "lb": LB_TO_KG},
    "power": {"W": 1.0, "kW": 1e3, "MW": 1e6, "hp": HP_TO_W, "shp": HP_TO_W},
    "pressure": {"Pa": 1.0, "kPa": 1e3, "MPa": 1e6, "bar": 1e5, "psi": PSI_TO_PA},
    "time": {"s": 1.0, "min": 60.0, "h": 3600.0},
    "length": {"m": 1.0, "cm": 1e-2, "mm": 1e-3, "ft": FT_TO_M, "in": IN_TO_M},
    "voltage": {"V": 1.0, "kV": 1e3},
    # thrust-specific fuel consumption, SI kg/(N*s)
    "tsfc": {"kg/(N·s)": 1.0, "g/(kN·s)": 1e-6, "lb/(lbf·h)": LB_TO_KG / (LBF_TO_N * 3600)},
    # brake/shaft-specific fuel consumption, SI kg/J
    "bsfc": {"kg/J": 1.0, "g/kWh": 1e-3 / 3.6e6, "lb/(hp·h)": LB_TO_KG / (HP_TO_W * 3600)},
    "ratio": {"-": 1.0, "%": 0.01},
}

SI_UNIT = {"force": "N", "mass": "kg", "power": "W", "pressure": "Pa", "time": "s", "length": "m",
           "voltage": "V", "tsfc": "kg/(N·s)", "bsfc": "kg/J", "ratio": "-"}


class UnitError(ValueError):
    pass


def quantity_of(unit: str) -> str:
    for q, table in UNITS.items():
        if unit in table:
            return q
    raise UnitError(f"Unknown unit '{unit}'")


def to_si(value: float, unit: str) -> float:
    return value * UNITS[quantity_of(unit)][unit]


def from_si(value: float, unit: str) -> float:
    return value / UNITS[quantity_of(unit)][unit]


def convert(value: float, from_unit: str, to_unit: str) -> float:
    q1, q2 = quantity_of(from_unit), quantity_of(to_unit)
    if q1 != q2:
        raise UnitError(f"Cannot convert {from_unit} ({q1}) to {to_unit} ({q2})")
    return from_si(to_si(value, from_unit), to_unit)
