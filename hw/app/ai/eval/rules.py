"""R1–R4 + G7 status rules, ported from web/lib/rules.ts without BUG_MODE.

Scoring always uses the correct thresholds, so this module has no bug switch.
"""

from __future__ import annotations

WBC_WARN_EQ = 2
WBC_ALERT_MIN = 3
PLT_WARN_MIN = 4
RBC_WARN_MAX = 7
RBC_ALERT_BELOW = 5
T_MAX = 40

RANK = {"OK": 0, "WARN": 1, "ALERT": 2, "INVALID": 3}
STATUSES = tuple(RANK)


def max_status(*xs: str) -> str:
    """G7: INVALID > ALERT > WARN > OK. No values gives OK."""
    s = "OK"
    for x in xs:
        if RANK[x] > RANK[s]:
            s = x
    return s


def status_of(c: dict) -> str:
    rbc, wbc, plt = int(c["rbc"]), int(c["wbc"]), int(c["plt"])
    t = rbc + wbc + plt
    if t == 0 or t > T_MAX:                       # R4
        return "INVALID"
    s = "OK"
    if wbc >= WBC_ALERT_MIN:                      # R1
        s = max_status(s, "ALERT")
    elif wbc == WBC_WARN_EQ:
        s = max_status(s, "WARN")
    if plt >= PLT_WARN_MIN:                       # R2
        s = max_status(s, "WARN")
    if rbc < RBC_ALERT_BELOW:                     # R3
        s = max_status(s, "ALERT")
    elif rbc <= RBC_WARN_MAX:
        s = max_status(s, "WARN")
    return s
