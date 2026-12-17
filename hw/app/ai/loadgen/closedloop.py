"""Closed-loop simulated users shared by loadgen.py and failover.py.

User u sends request j with ORDER[(u + j) % len(ORDER)], waits for the answer, then sends the next
one at once (think time 0). Users are spread over a few processes (u % procs) so one Python event
loop does not become the bottleneck at 256 users. Each process has its own keep-alive connections.
"""

from __future__ import annotations

import asyncio
import multiprocessing as mp
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "eval"))

from hwcommon import TAG, iso_ms, item_for, new_session, now_ms, post_detect  # noqa: E402

_G: dict = {}


def _init(order, bodies, url, headers, timeout_s):
    _G.update(order=order, bodies=bodies, url=url, headers=headers, timeout=timeout_s)

    async def warm():  # import aiohttp (~200 ms) and set up a loop now, not at level start
        async with new_session(1):
            pass
    asyncio.run(warm())


def _ping(_):
    return len(_G["order"])


async def _user(session, u: int, end_ms: int, meta: dict) -> list[dict]:
    order, bodies = _G["order"], _G["bodies"]
    recs, j = [], 0
    while now_ms() < end_ms:
        item = item_for(order, u, j)
        r = await post_detect(session, _G["url"], _G["headers"], bodies[item], _G["timeout"])
        recs.append({
            "tag": TAG, **meta, "user": u, "item_id": item,
            "request_id": r["request_id"], "x_upstream": r["x_upstream"],
            "status": r["status"], "error": r["error"],
            "t_start": iso_ms(r["t_start"]),
            "t_first": None if r["t_first"] is None else iso_ms(r["t_first"]),
            "t_end": iso_ms(r["t_end"]),
            "latency_ms": r["t_end"] - r["t_start"],
        })
        j += 1
    return recs


async def _run(users, end_ms, start_ms, meta):
    delay = (start_ms - now_ms()) / 1000 - 0.005
    if delay > 0:
        await asyncio.sleep(delay)
    while now_ms() < start_ms:          # no request before level_start
        await asyncio.sleep(0.0005)
    async with new_session(len(users)) as session:
        parts = await asyncio.gather(*(_user(session, u, end_ms, meta) for u in users))
    return [r for p in parts for r in p]


def _run_users(config, n, run, start_ms, end_ms, users):
    meta = {"config": config, "n": n, "run": run, "level_start": iso_ms(start_ms)}
    return asyncio.run(_run(users, end_ms, start_ms, meta))


class Users:
    """Process pool of user loops. All workers are started and initialised up front."""

    def __init__(self, procs: int, order, bodies, url, headers, timeout_s):
        self.procs = max(1, procs)
        ctx = mp.get_context("spawn")
        self.pool = ctx.Pool(self.procs, initializer=_init, initargs=(order, bodies, url, headers, timeout_s))
        self.pool.map(_ping, range(self.procs), chunksize=1)

    def start(self, config: str, n: int, run: int, start_ms: int, duration_s: float):
        """Schedule n users from start_ms. No new request starts at or after start_ms + duration."""
        k = min(self.procs, n)
        end_ms = start_ms + int(duration_s * 1000)
        return [self.pool.apply_async(_run_users, (config, n, run, start_ms, end_ms,
                                                   [u for u in range(n) if u % k == i]))
                for i in range(k)]

    @staticmethod
    def collect(handles) -> list[dict]:
        recs = [r for h in handles for r in h.get()]
        recs.sort(key=lambda r: (r["t_start"], r["user"]))
        return recs

    def close(self):
        self.pool.close()
        self.pool.join()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, *_):
        if exc_type is not None:
            self.pool.terminate()
            self.pool.join()
        else:
            self.close()


def sleep_until(ms: int) -> None:
    while True:
        left = (ms - now_ms()) / 1000
        if left <= 0:
            return
        time.sleep(min(left, 0.05))
