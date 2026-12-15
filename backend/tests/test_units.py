import math

import pytest

from app.units import G0, UnitError, convert, to_si


def close(a, b, rel=1e-12):
    return math.isclose(a, b, rel_tol=rel)


def test_definitions_are_exact():
    # NIST SP 811 reference values
    assert close(convert(1, "lbf", "N"), 4.4482216152605)
    assert close(convert(1, "lb", "kg"), 0.45359237)
    assert close(convert(1, "hp", "W"), 745.69987158227022, 1e-12)
    assert close(convert(1, "psi", "Pa"), 6894.757293168361, 1e-12)
    assert G0 == 9.80665


@pytest.mark.parametrize("v,a,b,expected", [
    (1, "kN", "N", 1000), (1_522_000, "lbf", "kN", 6770.19333834), (92, "mN", "N", 0.092),
    (2.3, "kW", "W", 2300), (117.3, "bar", "MPa", 11.73), (24, "g/(kN·s)", "kg/(N·s)", 2.4e-5),
    (61, "in", "m", 1.5494), (1, "lb/(lbf·h)", "g/(kN·s)", 1e6 / (9.80665 * 3600))  # lb/lbf = 1/g0,
])
def test_known_conversions(v, a, b, expected):
    assert math.isclose(convert(v, a, b), expected, rel_tol=1e-8)


def test_round_trip():
    for u in ("N", "kN", "lbf", "mN", "klbf"):
        assert close(convert(convert(12345.678, "N", u), u, "N"), 12345.678)


def test_incompatible_units_rejected():
    with pytest.raises(UnitError):
        convert(1, "N", "kg")
    with pytest.raises(UnitError):
        to_si(1, "furlong")
