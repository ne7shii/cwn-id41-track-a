#!/usr/bin/env python3
"""Failover test on configuration c3 (README-hw · การวัด Serving · Failover).

N_f = max(1, floor(capacity of c3 × 0.5)) closed-loop users for 90 s, no warm-up (second 0 = t0).
At second 30 every process of the GPU 1 group (ports 82xx) is stopped and stays down until 90 s.
Requests go to loadgen_raw.jsonl with config "failover"; the times go to failover_timeline.json;
summary.json is rebuilt (errors in [0,30) · [30,40) · [40,90) s, pass ⇔ [40,90) has no error).

GPU mode (default): SIGTERM to the process group in $SERVING_DIR/gpu1.pgid (written by
ai/serve/run_group.sh), SIGKILL if a port is still open after 8 s, then after 90 s restart with
`bash ai/serve/run_group.sh 1` (detached, log gpu1_restart.log) unless --no-restart.

  AI_API_KEY=... NONCE=... python3 ai/loadgen/failover.py
  # mock mode (docker compose): --stop-cmd 'docker kill <mock-ai-1>' --restart-cmd 'docker start <mock-ai-1>' \
  #                             --stopped-upstreams mock-ai-1:8201
"""

from __future__ import annotations

import argparse
import json
import os
import signal
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "eval"))
sys.path.insert(0, str(HERE))

from closedloop import Users, sleep_until  # noqa: E402
from hwcommon import TAG, die, iso_ms, now_ms, write_jsonl  # noqa: E402
from loadgen import add_common, existing_runs, prepare  # noqa: E402
from summary import build, print_table, serving_dir, write_summary  # noqa: E402

DURATION_S = 90
STOP_AT_S = 30
GPU1_PORTS = (8201, 8202, 8203, 8204)


def port_open(port: int, host: str = "127.0.0.1") -> bool:
    try:
        with socket.create_connection((host, port), timeout=0.5):
            return True
    except OSError:
        return False


class GpuGroup:
    """Stop/restart the GPU 1 worker group started by ai/serve/run_group.sh."""

    def __init__(self, sdir: Path):
        self.pgid_file = Path(os.environ.get("SERVING_DIR", sdir)) / "gpu1.pgid"
        if not self.pgid_file.is_file():
            die(f"{self.pgid_file} not found: start the GPU 1 group with ai/serve/run_group.sh 1")
        self.pgid = int(self.pgid_file.read_text().strip())
        self.ports = [p for p in GPU1_PORTS if port_open(p)]
        if not self.ports:
            die("no GPU 1 worker port (8201-8204) is listening")
        self.upstreams = [f"127.0.0.1:{p}" for p in self.ports]

    def stop(self) -> None:
        os.killpg(self.pgid, signal.SIGTERM)
        threading.Thread(target=self._watch, daemon=True).start()

    def _watch(self) -> None:
        t0 = time.monotonic()
        while time.monotonic() - t0 < 8:
            if not any(port_open(p) for p in self.ports):
                print(f"  GPU 1 ports closed {time.monotonic() - t0:.1f}s after SIGTERM", flush=True)
                return
            time.sleep(0.2)
        print("  GPU 1 still listening 8 s after SIGTERM → SIGKILL", file=sys.stderr, flush=True)
        try:
            os.killpg(self.pgid, signal.SIGKILL)
        except ProcessLookupError:
            pass

    def wait_gone(self, timeout_s: float = 20) -> None:
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            try:
                os.killpg(self.pgid, 0)
            except ProcessLookupError:
                return
            time.sleep(0.2)
        print(f"WARNING process group {self.pgid} still alive", file=sys.stderr)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--users", type=int, help="default: max(1, floor(c3 capacity × 0.5)) from loadgen_raw.jsonl")
    ap.add_argument("--stop-cmd", help="shell command that stops the GPU 1 group (default: kill its PGID)")
    ap.add_argument("--restart-cmd", help="shell command run after 90 s (default GPU mode: run_group.sh 1)")
    ap.add_argument("--no-restart", action="store_true")
    ap.add_argument("--stopped-upstreams", help="comma list for the timeline (default: open ports 8201-8204)")
    ap.add_argument("--force", action="store_true", help="allow a second failover run")
    add_common(ap)
    ap.add_argument("--duration-s", type=float, default=DURATION_S, help=argparse.SUPPRESS)
    ap.add_argument("--stop-at-s", type=float, default=STOP_AT_S, help=argparse.SUPPRESS)
    args = ap.parse_args()

    sdir = serving_dir(args.hw_dir.expanduser())
    raw = args.raw or sdir / "loadgen_raw.jsonl"
    timeline_path = sdir / "failover_timeline.json"
    runs = existing_runs(raw)
    prior = max((r for (c, _), r in runs.items() if c == "failover"), default=0)
    if (prior or timeline_path.exists()) and not args.force:
        die("a failover run is already recorded; pass --force for a deliberate second run")
    if args.users is None:
        cap = build(raw, None)["c3"]["capacity"]
        args.users = max(1, cap // 2)
        print(f"c3 capacity = {cap} → N_f = {args.users}", flush=True)

    group = None
    if args.stop_cmd:
        upstreams = [u.strip() for u in (args.stopped_upstreams or "").split(",") if u.strip()]
        if not upstreams:
            print("WARNING --stopped-upstreams is empty", file=sys.stderr)
    else:
        group = GpuGroup(sdir)
        upstreams = ([u.strip() for u in args.stopped_upstreams.split(",")]
                     if args.stopped_upstreams else group.upstreams)

    hw_dir, order, bodies, url, headers = prepare(args)
    run = prior + 1
    print(f"failover: {args.users} users · {args.duration_s:g}s · stop {upstreams} at {args.stop_at_s:g}s", flush=True)

    with Users(args.procs, order, bodies, url, headers, args.timeout) as users:
        t0 = now_ms() + 500
        handles = users.start("failover", args.users, run, t0, args.duration_s)
        sleep_until(t0 + int(args.stop_at_s * 1000))
        stop = now_ms()
        if group is not None:
            group.stop()
        else:
            subprocess.Popen(args.stop_cmd, shell=True)
        print(f"  stopped GPU 1 group at +{(stop - t0) / 1000:.3f}s ({iso_ms(stop)})", flush=True)
        recs = users.collect(handles)
    write_jsonl(raw, recs, mode="a")

    sleep_until(t0 + int(args.duration_s * 1000))
    restart = None
    if not args.no_restart and (args.restart_cmd or group is not None):
        if group is not None:
            group.wait_gone()
        cmd = args.restart_cmd or f"exec bash {HERE.parent / 'serve' / 'run_group.sh'} 1"
        log = open(sdir / "gpu1_restart.log", "ab") if group is not None else subprocess.DEVNULL
        restart = now_ms()
        subprocess.Popen(cmd, shell=True, stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                         start_new_session=True)
        print(f"  restart issued at +{(restart - t0) / 1000:.3f}s: {cmd}", flush=True)

    timeline = {
        "tag": TAG,
        "t0_utc": iso_ms(t0),
        "stop_utc": iso_ms(stop),
        "restart_utc": None if restart is None else iso_ms(restart),
        "stopped_upstreams": upstreams,
        "n_users": args.users,
        "run": run,
        "duration_s": args.duration_s,
        "stop_offset_s": round((stop - t0) / 1000, 3),
    }
    timeline_path.parent.mkdir(parents=True, exist_ok=True)
    timeline_path.write_text(json.dumps(timeline, indent=2) + "\n", encoding="utf-8")
    summary = build(raw, timeline_path)
    write_summary(summary, sdir / "summary.json")
    print_table(summary)
    print(f"wrote {timeline_path}, {raw}, {sdir / 'summary.json'}")


if __name__ == "__main__":
    main()
