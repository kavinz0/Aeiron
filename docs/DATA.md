# Data method

## What a stored value is

Each value records:

- **parameter** (thrust, specific impulse, mass, power, chamber pressure, efficiency, bypass ratio, pressure ratio, mixture ratio, area ratio, TSFC, BSFC, burn time, Mach, discharge voltage, fan diameter, length)
- **value in SI**, plus the **original value and unit** exactly as the source printed them
- **condition**: sea level, vacuum, altitude, static take-off, maximum with afterburner, maximum dry, cruise, flight, electric operating point, or not specified by the source. Electric values also carry the named operating point.
- **kind**: published (developer, operator or regulator), measured (documented test), reported (secondary source), calculated (by Aerion), estimated, simulated
- **bound** where the source gives one: at most, at least, approximately
- **source** with organization, URL, publication date where stated, and access date

## Confidence grades

Rules are applied from D upwards; the first that matches decides. There is no weighting.

| Grade | Rule |
| --- | --- |
| D | Estimated or simulated, or flagged as doubtful by its own source |
| C | Secondary compilation such as an encyclopedia |
| B | Primary source with an unstated condition (only for condition-sensitive quantities: thrust, Isp, power, efficiency, TSFC, BSFC) or an approximate value; a university reference; or a calculated value |
| A | Primary source (agency, regulator or manufacturer), condition stated or not applicable, not flagged |

A system's overall grade is the best grade that, together with every better grade, covers at least half of its values.

## Calculations

Aerion calculates only from stored inputs at one shared condition:

- Thrust-to-weight: thrust at a stated condition divided by dry engine mass × g₀. Vehicle or loaded masses are never used. Not computed for electric thrusters.
- Propellant mass flow and exhaust velocity: chemical rockets, thrust and Isp at the same condition.
- Electric efficiency η = F·Isp·g₀/(2P) and jet power: only when thrust, Isp and input power share a named operating point. A result above 1 is rejected.

g₀ = 9.80665 m/s². Pound-force, horsepower and psi use their exact definitions.

## Statistics

Category statistics pool only values with the same parameter and condition, and are shown only when three or more systems contribute. Missing values count as unknown, never as zero.

## Known limitations

- 24 systems. No hybrid rocket or ramjet records yet: no source was found that could be verified to the standard above. Both appear as research gaps.
- Several air-breathing and some rocket values come from Wikipedia and are graded C.
- Thrust for the RS-25 is at 109% rated power level; Vulcain 2 thrust is published only as approximately 130 tf.
- 3D models are procedural and show how an architecture works, not the geometry of any specific engine.
- On Vercel without `DATABASE_URL`, data lives in ephemeral `/tmp` storage and imports do not persist.
