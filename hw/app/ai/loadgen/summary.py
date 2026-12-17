#!/usr/bin/env python3
"""summary.json from loadgen_raw.jsonl only, with the definitions hw_checker uses (README-hw · การวัด Serving).

- counted requests of a level: t_start in [level_start + 10 s, level_start + 70 s)
  (a request that starts inside the window and ends after it still counts)
- error: status != 200 (HTTP error · timeout · cannot connect → status 0)
- error_rate_pct = counted errors / counted × 100
- p95 nearest-rank over counted successes: xs sorted, xs[ceil(0.95 × len(xs)) − 1], latency_ms = t_end − t_start
- throughput_rps = counted successes / 60
- SLO (problem §8): p95 ≤ 500 ms and error rate < 1 %
- capacity = largest n whose first run (run = 1) passed · none → 0
- failover: errors by t_start in [0,30) · [30,40) · [40,90) s from t0; a request that started
  before 30 s but had not finished at stop_utc counts in [30,40) · pass ⇔ errors in [40,90) = 0

  python3 ai/loadgen/summary.py            # ~/hw/results/serving/{loadgen_raw.jsonl,failover_timeline.json} → summary.json
  python3 ai/loadgen/summary.py selftest
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "eval"))

from hwcommon import HW_DIR, TAG, parse_ms, read_jsonl  # noqa: E402

CONFIGS = ("c1", "c2", "c3")
WARMUP_S = 10
MEASURE_S = 60
SLO_P95_MS = 500
SLO_ERROR_PCT = 1.0


def serving_dir(hw_dir: Path) -> Path:
    return hw_dir / "results" / "serving"


def is_error(r: dict) -> bool:
    return r.get("status") != 200 or r.get("error") is not None


def nearest_rank(xs_sorted: list, q: float):
    return xs_sorted[math.ceil(q * len(xs_sorted)) - 1] if xs_sorted else None


def level_stats(rows: list[dict], level_start_ms: int, warmup_s: float = WARMUP_S,
                measure_s: float = MEASURE_S, p95_max: float = SLO_P95_MS) -> dict:
    lo = level_start_ms + int(warmup_s * 1000)
    hi = lo + int(measure_s * 1000)
    counted = [r for r in rows if lo <= parse_ms(r["t_start"]) < hi]
    ok = [r for r in counted if not is_error(r)]
    errors = len(counted) - len(ok)
    lat = sorted(parse_ms(r["t_end"]) - parse_ms(r["t_start"]) for r in ok)
    p95 = nearest_rank(lat, 0.95)
    err_pct = errors / len(counted) * 100 if counted else None
    passed = bool(counted) and p95 is not None and p95 <= p95_max and err_pct < SLO_ERROR_PCT
    return {
        "requests": len(counted),
        "errors": errors,
        "error_rate_pct": None if err_pct is None else round(err_pct, 4),
        "throughput_rps": round(len(ok) / measure_s, 4),
        "p95_ms": p95,
        "p50_ms": nearest_rank(lat, 0.50),
        "pass": passed,
    }


def group_rows(rows) -> dict:
    groups = defaultdict(list)
    for r in rows:
        groups[(r["config"], int(r["n"]), int(r["run"]))].append(r)
    return groups


def config_summary(groups: dict, cfg: str, warmup_s=WARMUP_S, measure_s=MEASURE_S, p95_max=SLO_P95_MS) -> dict:
    levels = []
    for (c, n, run), rows in sorted(groups.items(), key=lambda kv: (kv[0][1], kv[0][2])):
        if c != cfg:
            continue
        ls = min(parse_ms(r["level_start"]) for r in rows)
        st = level_stats(rows, ls, warmup_s, measure_s, p95_max)
        levels.append({"n": n, "run": run, "level_start": min(r["level_start"] for r in rows), **st})
    capacity = max((lv["n"] for lv in levels if lv["run"] == 1 and lv["pass"]), default=0)
    return {"capacity": capacity, "levels": levels}


def failover_stats(rows: list[dict], timeline: dict) -> dict:
    t0, stop = parse_ms(timeline["t0_utc"]), parse_ms(timeline["stop_utc"])
    errors = {"0_30": 0, "30_40": 0, "40_90": 0}
    requests = dict.fromkeys(errors, 0)
    for r in rows:
        rel = parse_ms(r["t_start"]) - t0
        if rel < 0 or rel >= 90_000:
            continue
        if rel < 30_000:
            unfinished = r.get("t_end") is None or parse_ms(r["t_end"]) > stop
            b = "30_40" if unfinished else "0_30"
        elif rel < 40_000:
            b = "30_40"
        else:
            b = "40_90"
        requests[b] += 1
        errors[b] += is_error(r)
    return {
        "n_users": int(timeline["n_users"]),
        "errors_0_30": errors["0_30"],
        "errors_30_40": errors["30_40"],
        "errors_40_90": errors["40_90"],
        "requests_0_30": requests["0_30"],
        "requests_30_40": requests["30_40"],
        "requests_40_90": requests["40_90"],
        "stop_offset_s": round((stop - t0) / 1000, 3),
        "pass": errors["40_90"] == 0,
    }


def build(raw_path: Path, timeline_path: Path | None, warmup_s=WARMUP_S, measure_s=MEASURE_S,
          p95_max=SLO_P95_MS) -> dict:
    rows = list(read_jsonl(raw_path)) if raw_path.exists() or Path(str(raw_path) + ".gz").exists() else []
    groups = group_rows(rows)
    out = {
        "tag": TAG,
        "slo": {"p95_ms": p95_max, "error_rate_pct": SLO_ERROR_PCT,
                "rule": f"p95_ms <= {p95_max:g} and error_rate_pct < {SLO_ERROR_PCT:g}",
                "warmup_s": warmup_s, "measure_s": measure_s, "percentile": "nearest-rank"},
    }
    for cfg in CONFIGS:
        out[cfg] = config_summary(groups, cfg, warmup_s, measure_s, p95_max)
    if timeline_path is not None and timeline_path.exists():
        tl = json.loads(timeline_path.read_text())
        run = int(tl.get("run", 1))
        fo_rows = [r for r in rows if r["config"] == "failover" and int(r["run"]) == run]
        out["failover"] = failover_stats(fo_rows, tl)
    return out


def write_summary(summary: dict, out: Path) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp")
    tmp.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(out)


def print_table(summary: dict) -> None:
    for cfg in CONFIGS:
        s = summary[cfg]
        if not s["levels"]:
            continue
        print(f"{cfg}: capacity={s['capacity']}")
        print(f"  {'n':>4} {'run':>3} {'req':>6} {'err':>4} {'err%':>7} {'rps':>8} {'p50':>6} {'p95':>6}  pass")
        for lv in s["levels"]:
            ep = "-" if lv["error_rate_pct"] is None else f"{lv['error_rate_pct']:.2f}"
            print(f"  {lv['n']:>4} {lv['run']:>3} {lv['requests']:>6} {lv['errors']:>4} {ep:>7} "
                  f"{lv['throughput_rps']:>8.2f} {lv['p50_ms'] if lv['p50_ms'] is not None else '-':>6} "
                  f"{lv['p95_ms'] if lv['p95_ms'] is not None else '-':>6}  {'PASS' if lv['pass'] else 'fail'}")
    if "failover" in summary:
        f = summary["failover"]
        print(f"failover: n_users={f['n_users']} errors [0,30)={f['errors_0_30']} [30,40)={f['errors_30_40']} "
              f"[40,90)={f['errors_40_90']} stop@{f['stop_offset_s']}s → {'PASS' if f['pass'] else 'FAIL'}")


def selftest() -> None:
    from hwcommon import iso_ms
    xs = list(range(1, 21))
    assert nearest_rank(xs, 0.95) == 19 and nearest_rank(xs, 0.05) == 1
    assert nearest_rank([7], 0.95) == 7 and nearest_rank([], 0.95) is None
    ls = 1_800_000_000_000

    def rec(start_off, lat, status=200):
        return {"t_start": iso_ms(ls + start_off), "t_end": iso_ms(ls + start_off + lat), "status": status,
                "error": None if status == 200 else f"http_{status}"}
    rows = [rec(9_999, 1), rec(10_000, 100), rec(69_999, 400), rec(70_000, 1), rec(30_000, 50, 502)]
    st = level_stats(rows, ls)
    assert st["requests"] == 3 and st["errors"] == 1 and st["p95_ms"] == 400, st
    assert abs(st["error_rate_pct"] - 33.3333) < 1e-3 and st["throughput_rps"] == round(2 / 60, 4) and not st["pass"]
    rows = [rec(10_000 + i, 500) for i in range(200)]
    assert level_stats(rows, ls)["pass"] and not level_stats(rows + [rec(10_500, 501)] * 11, ls)["pass"]
    tl = {"t0_utc": iso_ms(ls), "stop_utc": iso_ms(ls + 30_200), "n_users": 4}
    fo = [rec(1_000, 10), rec(29_900, 400), rec(29_900, 400, 502), rec(35_000, 5, 502), rec(45_000, 5)]
    st = failover_stats(fo, tl)
    assert (st["errors_0_30"], st["errors_30_40"], st["errors_40_90"]) == (0, 2, 0) and st["pass"], st
    assert st["requests_0_30"] == 1 and st["requests_30_40"] == 3
    print("selftest ok: nearest-rank (20 values → p95 #19, p5 #1), [10 s, 70 s) window, error rate, "
          "SLO boundary 500 ms / 1 %, failover buckets with in-flight-at-stop rule")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", nargs="?", choices=("build", "selftest"), default="build")
    ap.add_argument("--hw-dir", type=Path, default=HW_DIR)
    ap.add_argument("--raw", type=Path, help="default HW_DIR/results/serving/loadgen_raw.jsonl")
    ap.add_argument("--timeline", type=Path, help="default HW_DIR/results/serving/failover_timeline.json")
    ap.add_argument("--out", type=Path, help="default HW_DIR/results/serving/summary.json")
    ap.add_argument("--warmup-s", type=float, default=WARMUP_S, help=argparse.SUPPRESS)
    ap.add_argument("--measure-s", type=float, default=MEASURE_S, help=argparse.SUPPRESS)
    args = ap.parse_args()
    if args.cmd == "selftest":
        selftest()
        return
    sdir = serving_dir(args.hw_dir.expanduser())
    raw = args.raw or sdir / "loadgen_raw.jsonl"
    summary = build(raw, args.timeline or sdir / "failover_timeline.json", args.warmup_s, args.measure_s)
    out = args.out or sdir / "summary.json"
    write_summary(summary, out)
    print_table(summary)
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
