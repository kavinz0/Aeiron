"""Data confidence: a documented rule, not a score.

Each stored value gets a grade from three observable facts: who
published it, what kind of value it is, and whether its operating
condition is stated. No weighting or averaging is involved.

  A  Primary source (agency, regulator or manufacturer), published or
     measured, condition stated or not applicable, not flagged.
  B  Primary-source value with unstated condition, or a university
     reference page, or an approximate primary value.
  C  Secondary compilation (encyclopedia, press) with no flag.
  D  Estimated or simulated, or the source itself flags the value.
"""
from __future__ import annotations

PRIMARY = {"agency", "regulator", "manufacturer"}
CONDITION_SENSITIVE = {"thrust", "isp", "power", "efficiency", "tsfc", "bsfc"}

RULES = {
    "A": "Primary source (agency, regulator or manufacturer); condition stated; not flagged",
    "B": "Primary source with unstated condition or approximate value, or a university reference",
    "C": "Secondary compilation such as an encyclopedia",
    "D": "Estimated or simulated, or flagged as doubtful by its own source",
}


def grade(parameter: str, kind: str, source_type: str | None, condition: str, flagged: bool, bound: str | None) -> str:
    if flagged or kind in {"estimated", "simulated"}:
        return "D"
    if kind == "calculated":
        return "B"
    if source_type in PRIMARY:
        if bound == "~" or (parameter in CONDITION_SENSITIVE and condition == "unspecified"):
            return "B"
        return "A"
    if source_type == "university":
        return "B"
    return "C"


def summarize(grades: list[str]) -> dict:
    counts = {g: grades.count(g) for g in "ABCD"}
    n = len(grades)
    # The overall label is the grade covering the majority of values, never better than its weakest half.
    overall = None
    if n:
        cum = 0
        for g in "ABCD":
            cum += counts[g]
            if cum * 2 >= n:
                overall = g
                break
    return {"counts": counts, "total": n, "overall": overall}
