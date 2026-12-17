"""Local-only BloodCount monitor. Run on the GPU host."""
import argparse
import csv
import hashlib
import json
import math
import os
import re
import subprocess
import time
from collections import Counter, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

TAG = "hw-41a-ycbr98"
HW = Path(os.getenv("HW_DIR", "~/hw")).expanduser()
REPO = Path.home() / "evidence"
PHASES = "setup train eval serve load failover teardown".split()


def command(*args):
    try:
        return subprocess.check_output(args, text=True, stderr=subprocess.DEVNULL, timeout=2).strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def gpus():
    output = command("nvidia-smi", "--query-gpu=index,utilization.gpu,memory.used,memory.total",
                     "--format=csv,noheader,nounits")
    data = [None, None]
    for row in csv.reader(output.splitlines()):
        try:
            index, util, used, total = map(int, row)
            if index in (0, 1) and 0 <= util <= 100 and 0 <= used <= total:
                data[index] = [util, used, total]
        except ValueError:
            continue
    return data


def series(kind):
    history = deque(maxlen=600)
    try:
        with (HW / f"results/train/{kind}-log.csv").open() as f:
            for row in csv.DictReader(f):
                try:
                    values = [int(row["step"]), int(row["epoch"]), float(row[kind + "_loss"])]
                    if kind == "val":
                        values.append(float(row["val_metric"]))
                    if row["tag"] == TAG and all(map(math.isfinite, values)):
                        history.append(values)
                except (ValueError, TypeError, KeyError, OverflowError):
                    continue
    except OSError:
        pass
    return list(history)


def progress(filename):
    counts = Counter()
    done = errors = 0
    try:
        with (HW / "results/quality" / filename).open() as f:
            for line in f:
                try:
                    row = json.loads(line)
                except ValueError:
                    continue
                if not isinstance(row, dict):
                    continue
                done += 1
                errors += bool(row.get("error"))
                ports = re.findall(r":(8[12]0[1-4])(?=,|$)", str(row.get("x_upstream")))
                if ports:
                    counts[ports[-1]] += 1
    except OSError:
        pass
    return [done, errors, counts]


def snapshot():
    try:
        phase = (HW / "PHASE").read_text().strip()
    except OSError:
        phase = ""
    total = None
    for manifest in ("hidden_eval/manifest.csv", "results/quality/manifest.csv"):
        try:
            with (HW / manifest).open() as f:
                total = sum(1 for _ in csv.DictReader(f))
            break
        except OSError:
            continue
    nonce = os.getenv("NONCE", "")
    sha = command("git", "-C", str(REPO), "rev-parse", "--short", "HEAD")
    gpu = gpus()
    now = time.time()
    elapsed = max(0, now - args.started) if args.started else None
    return dict(tag=TAG, phase=phase if phase in PHASES else "unknown", now=now,
                nonce=nonce if re.fullmatch("ycbr98[a-z0-9]{6}", nonce)
                and hashlib.sha256(nonce.encode()).hexdigest()[:8] == f"{1785110214:08x}" else None,
                sha=sha if re.fullmatch("[a-f0-9]{4,40}", sha) else None,
                gpu=gpu, elapsed=elapsed, rate=args.hourly,
                train=series("train"), val=series("val"), total=total,
                evaluation=[progress("baseline_predictions.jsonl"), progress("predictions.jsonl")])


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/":
            body = Path(__file__).with_name("index.html").read_bytes()
            mime = "text/html"
        elif self.path == "/metrics":
            body = json.dumps(snapshot(), allow_nan=False).encode()
            mime = "application/json"
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hourly", type=float, help="USD/hour for the entire instance")
    parser.add_argument("--started", type=float, help="Rental start as Unix seconds")
    args = parser.parse_args()
    if any(x is not None and (not math.isfinite(x) or x <= 0) for x in vars(args).values()):
        parser.error("Expected positive finite numbers")
    ThreadingHTTPServer(("127.0.0.1", 7860), Handler).serve_forever()
