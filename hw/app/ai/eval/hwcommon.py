"""Shared helpers for ai/eval and ai/loadgen (README-hw · การวัด Serving · predictions schema).

Everything that must agree between eval, loadgen, summary and failover lives here:
nonce → ORDER, millisecond UTC timestamps, the request body, and one HTTP call
that records status / X-Request-Id / X-Upstream exactly as NGINX returned them.
"""

from __future__ import annotations

import asyncio
import base64
import csv
import hashlib
import json
import os
import re
import sys
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

TAG = "hw-41a-ycbr98"
EXPECTED_SEED = 1785110214            # ai/train/train.py SEED = int(sha256(NONCE)[:8], 16)
BASE_URL = "http://127.0.0.1:8080"    # NGINX of system type 3 · never call upstreams directly
TIMEOUT_S = 60.0
HW_DIR = Path(os.environ.get("HW_DIR", Path.home() / "hw"))
IMAGE_SUFFIXES = (".jpg", ".jpeg", ".png", ".JPG", ".JPEG", ".PNG")
CLASS_MAP = {"RBC": "rbc", "WBC": "wbc", "Platelets": "plt"}
HEX32 = re.compile(r"[0-9a-f]{32}")


def die(msg: str) -> None:
    print(f"error: {msg}", file=sys.stderr)
    raise SystemExit(2)


# ---------------------------------------------------------------- nonce / ORDER

def seed_of(nonce: str) -> int:
    return int(hashlib.sha256(nonce.encode()).hexdigest()[:8], 16)


def check_nonce(nonce: str | None, *, required: bool = True) -> str | None:
    nonce = (nonce or os.environ.get("NONCE", "")).strip()
    if not nonce:
        if required:
            die("set NONCE (12 chars a-z0-9 from T0) or pass --nonce")
        return None
    if not re.fullmatch(r"[a-z0-9]{12}", nonce):
        die("NONCE must be 12 characters a-z 0-9")
    if os.environ.get("HW_NONCE_CHECK") == "0":   # mock-mode smoke tests only
        print("WARNING HW_NONCE_CHECK=0: NONCE not checked against tag/SEED (mock test only)", file=sys.stderr)
        return nonce
    if nonce[:6] != TAG.rsplit("-", 1)[1]:
        die(f"NONCE does not match tag {TAG}")
    if seed_of(nonce) != EXPECTED_SEED:
        die(f"SEED of NONCE is {seed_of(nonce)}, expected {EXPECTED_SEED} (train-config seed)")
    return nonce


def order_ids(ids, nonce: str | None) -> list[str]:
    ids = list(ids)
    if nonce is None:
        return sorted(ids)
    return sorted(ids, key=lambda i: hashlib.sha256(f"{nonce}:{i}".encode()).hexdigest())


def item_for(order: list[str], user: int, j: int) -> str:
    """Load test: user u, request j sends ORDER[(u + j) % len(ORDER)]."""
    return order[(user + j) % len(order)]


# ---------------------------------------------------------------- time (integer ms UTC)

EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)
ISO_MS = re.compile(r"(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.(\d{1,6}))?(Z|[+-]00:?00)?")


def now_ms() -> int:
    return int(time.time() * 1000)


def iso_ms(ms: int) -> str:
    dt = EPOCH + timedelta(milliseconds=ms)
    return dt.strftime("%Y-%m-%dT%H:%M:%S") + f".{ms % 1000:03d}Z"


def parse_ms(s: str) -> int:
    m = ISO_MS.fullmatch(s.strip())
    if not m:
        raise ValueError(f"not an ISO 8601 UTC timestamp: {s!r}")
    y, mo, d, h, mi, se, frac, _ = m.groups()
    dt = datetime(int(y), int(mo), int(d), int(h), int(mi), int(se), tzinfo=timezone.utc)
    ms = (dt - EPOCH) // timedelta(milliseconds=1)
    return ms + (int((frac or "0").ljust(3, "0")[:3]))


# ---------------------------------------------------------------- items

@dataclass
class Item:
    id: str
    path: Path
    sha256: str


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def find_image(folder: Path, uid: str) -> Path:
    for suffix in ("",) + IMAGE_SUFFIXES:
        p = folder / f"{uid}{suffix}"
        if p.is_file():
            return p
    die(f"no image for id {uid} in {folder}")
    raise AssertionError


def read_manifest(path: Path) -> list[tuple[str, str]]:
    rows, seen = [], set()
    with path.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            uid, digest = row["id"].strip(), row["sha256"].strip().lower()
            if not uid or uid in seen:
                die(f"empty or duplicate id in {path}: {uid!r}")
            seen.add(uid)
            rows.append((uid, digest))
    if not rows:
        die(f"{path} has no rows")
    return rows


def hidden_items(hidden_dir: Path, verify: bool = True) -> list[Item]:
    items = []
    for uid, digest in read_manifest(hidden_dir / "manifest.csv"):
        path = find_image(hidden_dir, uid)
        if verify and file_sha256(path) != digest:
            die(f"sha256 of {path} does not match manifest.csv")
        items.append(Item(uid, path, digest))
    return items


def detect_body(path: Path, model: str = "trained", attempt: int = 1) -> bytes:
    """POST /v1/detect body (DESIGN §5.2). Pre-serialised once per item."""
    data = path.read_bytes()
    return json.dumps({
        "image_b64": base64.b64encode(data).decode("ascii"),
        "filename": path.name,
        "model": model,
        "attempt": attempt,
    }, separators=(",", ":")).encode()


def auth_header(api_key: str | None) -> dict:
    key = (api_key or os.environ.get("AI_API_KEY", "")).strip()
    if not key:
        die("set AI_API_KEY (the Bearer key NGINX checks) or pass --api-key")
    return {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}


# ---------------------------------------------------------------- HTTP

def _aiohttp():
    try:
        import aiohttp
    except ImportError:
        die("aiohttp is missing: pip install -r ai/requirements-eval.txt")
    return aiohttp


def new_session(limit: int):
    aiohttp = _aiohttp()
    # One connection per simulated user. No auto-retry, no decompression surprises.
    conn = aiohttp.TCPConnector(limit=max(1, limit))
    return aiohttp.ClientSession(connector=conn, auto_decompress=False, skip_auto_headers=("User-Agent",),
                                 headers={"User-Agent": "bloodcount-hw-eval"})


async def post_detect(session, url: str, headers: dict, body: bytes, timeout_s: float = TIMEOUT_S) -> dict:
    """Send one request. Never retried. Error <=> status != 200.

    status 0 = could not connect / timeout / connection lost while reading.
    Times are integer UTC ms: t_start before send, t_first at response headers, t_end at last byte
    (or when the error was detected).
    """
    aiohttp = _aiohttp()
    rec = {"status": 0, "request_id": None, "x_upstream": None, "error": None,
           "t_start": now_ms(), "t_first": None, "t_end": None, "body": None}
    try:
        async with session.post(url, data=body, headers=headers, allow_redirects=False,
                                timeout=aiohttp.ClientTimeout(total=timeout_s)) as resp:
            rec["t_first"] = now_ms()
            rec["request_id"] = resp.headers.get("X-Request-Id")
            rec["x_upstream"] = resp.headers.get("X-Upstream")
            status = resp.status
            rec["body"] = await resp.read()
            rec["status"] = status
            if status != 200:
                rec["error"] = f"http_{status}"
    except (asyncio.TimeoutError, TimeoutError):
        rec["status"], rec["error"] = 0, f"timeout_{timeout_s:g}s"
    except aiohttp.ClientConnectorError as exc:
        rec["status"], rec["error"] = 0, f"connect_error: {exc}"[:200]
    except (aiohttp.ClientError, OSError) as exc:
        rec["status"], rec["error"] = 0, f"connection_error: {exc.__class__.__name__}: {exc}"[:200]
    rec["t_end"] = now_ms()
    return rec


async def wait_healthy(base_url: str, headers: dict, wait_s: float = 60.0) -> None:
    """Board note (B06): NGINX may return 502 until upstreams are up. Wait for /healthz 200."""
    deadline = time.monotonic() + wait_s
    last = None
    async with new_session(1) as s:
        while True:
            try:
                async with s.get(base_url.rstrip("/") + "/healthz",
                                 headers={"Authorization": headers["Authorization"]}) as r:
                    await r.read()
                    if r.status == 200:
                        return
                    last = f"HTTP {r.status}"
                    if r.status == 401:
                        die("NGINX answered 401: AI_API_KEY does not match")
            except Exception as exc:  # noqa: BLE001 - report the last reason only
                last = exc.__class__.__name__
            if time.monotonic() > deadline:
                die(f"{base_url}/healthz not ready after {wait_s:.0f}s ({last})")
            await asyncio.sleep(1)


# ---------------------------------------------------------------- jsonl

def write_jsonl(path: Path, rows, mode: str = "w") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open(mode, encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False, separators=(", ", ": ")) + "\n")
        f.flush()
        os.fsync(f.fileno())


def read_jsonl(path: Path):
    import gzip
    if not path.exists() and Path(str(path) + ".gz").exists():
        path = Path(str(path) + ".gz")
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8") as f:
        for n, line in enumerate(f, 1):
            line = line.strip()
            if line:
                try:
                    yield json.loads(line)
                except json.JSONDecodeError as exc:
                    die(f"{path}:{n}: bad JSON ({exc})")
