import math

import pytest

from app import calc


def test_isp_reference_case():
    # 1 kg/s producing g0 newtons is exactly 1 s
    assert calc.specific_impulse(9.80665, 1).value == pytest.approx(1.0)
    # RS-25 vacuum: F = 2,278,824 N at 452.3 s -> mdot = F/(Isp g0) ~ 513.7 kg/s, and back again
    mdot = calc.mass_flow(2_278_824, 452.3).value
    assert mdot == pytest.approx(513.77, rel=1e-3)
    assert calc.specific_impulse(2_278_824, mdot).value == pytest.approx(452.3)


def test_exhaust_velocity():
    assert calc.exhaust_velocity(300).value == pytest.approx(2941.995)


def test_thrust_to_weight():
    assert calc.thrust_to_weight(9.80665 * 100, 1).value == pytest.approx(100)


def test_electric_efficiency_matches_published_spt100():
    # SPT-100: 80 mN, 1600 s, 1350 W; source lists 47 %
    eta = calc.electric_thruster_efficiency(0.080, 1600, 1350).value
    assert eta == pytest.approx(0.4649, abs=1e-4)
    assert abs(eta - 0.47) < 0.01


def test_efficiency_above_one_rejected():
    with pytest.raises(calc.CalcError, match="operating point"):
        calc.electric_thruster_efficiency(1.0, 5000, 100)


@pytest.mark.parametrize("bad", [0, -1, math.nan, math.inf, None])
def test_invalid_inputs(bad):
    with pytest.raises(calc.CalcError):
        calc.specific_impulse(bad, 1)
