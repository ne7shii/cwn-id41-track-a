#!/usr/bin/env python3
"""BloodCount serving load test, track A (README-hw · การวัด Serving · problem §8).

Runs on the rented machine against NGINX at http://127.0.0.1:8080 (never an upstream port).
Closed loop, think time 0: user u sends request j with ORDER[(u + j) % len(ORDER)] from hidden_eval/.
Levels N = 1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256 in order, each warm-up 10 s + measure 60 s.
Stops after 2 consecutive levels miss the SLO (p95 latency ≤ 500 ms and error rate < 1 %) or after
the last level. Every request (warm-up and errors included) is appended to loadgen_raw.jsonl; a level
run again for the same config gets run = 2, 3, … (hw_checker uses run 1). summary.json is rebuilt
at the end with summary.py.

  # c1: nginx_c1.conf + run_group.sh 0 1 1 · c2: nginx_c2.conf + run_group.sh 0 1 32 · c3: nginx_gpu.conf + both groups
  AI_API_KEY=... NONCE=... python3 ai/loadgen/loadgen.py --config c1
  AI_API_KEY=... NONCE=... python3 ai/loadgen/loadgen.py --config c3
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "eval"))
sys.path.insert(0, str(HERE))

from closedloop import Users  # noqa: E402
from hwcommon import (BASE_URL, HW_DIR, TIMEOUT_S, auth_header, check_nonce, detect_body,  # noqa: E402
                      die, hidden_items, now_ms, order_ids, read_jsonl, wait_healthy, write_jsonl)
from summary import (MEASURE_S, SLO_P95_MS, WARMUP_S, build, level_stats, print_table,  # noqa: E402
                     serving_dir, write_summary)

LEVELS = (1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256)
CONFIGS = ("c1", "c2", "c3")


def existing_runs(raw: Path) -> Counter:
    """Highest run number already recorded per (config, n)."""
    best: Counter = Counter()
    if raw.exists() or Path(str(raw) + ".gz").exists():
        for r in read_jsonl(raw):
            key = (r["config"], int(r["n"]))
            best[key] = max(best[key], int(r["run"]))
    return best


def prepare(args):
    """ORDER, request bodies, auth header and a ready NGINX. Shared with failover.py."""
    nonce = check_nonce(args.nonce)
    hw_dir = args.hw_dir.expanduser()
    items = hidden_items(args.hidden_dir or hw_dir / "hidden_eval")
    order = order_ids([it.id for it in items], nonce)
    bodies = {it.id: detect_body(it.path, args.model) for it in items}
    headers = auth_header(args.api_key)
    asyncio.run(wait_healthy(args.base_url, headers))
    url = args.base_url.rstrip("/") + "/v1/detect"
    return hw_dir, order, bodies, url, headers


def add_common(ap: argparse.ArgumentParser) -> None:
    ap.add_argument("--base-url", default=BASE_URL, help="NGINX (default %(default)s)")
    ap.add_argument("--api-key", help="default: env AI_API_KEY")
    ap.add_argument("--nonce", help="default: env NONCE")
    ap.add_argument("--hw-dir", type=Path, default=HW_DIR)
    ap.add_argument("--hidden-dir", type=Path, help="default HW_DIR/hidden_eval")
    ap.add_argument("--raw", type=Path, help="default HW_DIR/results/serving/loadgen_raw.jsonl")
    ap.add_argument("--model", choices=("trained", "baseline"), default="trained")
    ap.add_argument("--procs", type=int, default=4, help="client processes for the users (default %(default)s)")
    ap.add_argument("--timeout", type=float, default=TIMEOUT_S)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", required=True, choices=CONFIGS)
    ap.add_argument("--levels", default=",".join(map(str, LEVELS)),
                    help="comma list, in order (default: the full protocol)")
    add_common(ap)
    # Smoke-test knobs only. hw_checker always uses 10 s + 60 s and p95 ≤ 500 ms.
    ap.add_argument("--warmup-s", type=float, default=WARMUP_S, help=argparse.SUPPRESS)
    ap.add_argument("--measure-s", type=float, default=MEASURE_S, help=argparse.SUPPRESS)
    args = ap.parse_args()
    levels = [int(x) for x in args.levels.split(",") if x.strip()]
    if not levels or any(n < 1 for n in levels):
        die("--levels must be positive integers")
    if (args.warmup_s, args.measure_s) != (WARMUP_S, MEASURE_S):
        print(f"WARNING non-protocol durations {args.warmup_s}+{args.measure_s}s (smoke test only)", file=sys.stderr)

    hw_dir, order, bodies, url, headers = prepare(args)
    sdir = serving_dir(hw_dir)
    raw = args.raw or sdir / "loadgen_raw.jsonl"
    runs = existing_runs(raw)
    print(f"loadgen {args.config}: {len(order)} items · levels {levels} · {url} → {raw}", flush=True)

    fails = 0
    with Users(args.procs, order, bodies, url, headers, args.timeout) as users:
        for n in levels:
            run = runs[(args.config, n)] + 1
            start = now_ms() + 500
            handles = users.start(args.config, n, run, start, args.warmup_s + args.measure_s)
            recs = users.collect(handles)
            write_jsonl(raw, recs, mode="a")
            runs[(args.config, n)] = run
            st = level_stats(recs, start, args.warmup_s, args.measure_s)
            ups = Counter(r["x_upstream"] for r in recs if r["status"] == 200)
            print(f"[{args.config}] n={n:<3} run={run} sent={len(recs)} counted={st['requests']} "
                  f"errors={st['errors']} err%={st['error_rate_pct']} rps={st['throughput_rps']} "
                  f"p50={st['p50_ms']} p95={st['p95_ms']} → {'PASS' if st['pass'] else 'FAIL'} "
                  f"· upstreams={len(ups)} {dict(ups.most_common(8))}", flush=True)
            fails = 0 if st["pass"] else fails + 1
            if fails >= 2:
                print(f"[{args.config}] 2 consecutive levels missed the SLO (p95 ≤ {SLO_P95_MS} ms, "
                      f"errors < 1 %) → stop", flush=True)
                break

    summary = build(raw, sdir / "failover_timeline.json", args.warmup_s, args.measure_s)
    out = sdir / "summary.json"
    write_summary(summary, out)
    print_table(summary)
    print(f"wrote {raw} and {out}")


if __name__ == "__main__":
    main()
