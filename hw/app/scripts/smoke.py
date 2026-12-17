#!/usr/bin/env python3
"""BloodCount · smoke test for mock mode (B12 · V1–V17 · TEST-DATA §2–§4).

Run it after `cp .env.example .env && docker compose up -d --build` in hw/app/:

    python3 scripts/smoke.py                  # BUG_MODE=0 · every check must pass
    python3 scripts/smoke.py --expect-bug     # BUG_MODE=1 · expects exactly 3 rules wrong (V17)
    python3 scripts/smoke.py --only rules,g3  # run some sections only

Needs Python 3.10+ with `requests`. The script calls POST /api/test/reset, which DELETES all items.
The failover section runs `docker compose stop/start mock-ai-1` from the app folder (skip it with --no-docker).
Exit code 0 = all passed, 1 = something failed. Writes a JSON report with --json PATH.
"""
from __future__ import annotations

import argparse
import json
import os
import struct
import subprocess
import sys
import time
import zlib
from pathlib import Path

import requests

APP_DIR = Path(__file__).resolve().parent.parent
PASSWORD = "Hw-test-pass"
FINAL = {"OK", "WARN", "ALERT", "INVALID", "ERROR"}

# A small but valid baseline JPEG header + EOI is enough: the web checks magic bytes, mock reads only the filename.
JPEG = bytes.fromhex(
    "ffd8ffe000104a46494600010100000100010000"
    "ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432"
    "ffc0000b080001000101011100"
    "ffc4001f0000010501010101010100000000000000000102030405060708090a0b"
    "ffda0008010100003f00d2cf20"
    "ffd9"
)


def png_bytes() -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + b"\xc0\x30\x30" * 64 for _ in range(48))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 64, 48, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


PNG = png_bytes()
GIF = b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;"


def jpg_of_size(n: int) -> bytes:
    return JPEG + b"\x00" * (n - len(JPEG))


# TEST-DATA §2 · (id, filename, expected status)
RULE_CASES = [
    ("TD-R1-1", "r11_w1_p1.jpg", "OK"), ("TD-R1-2", "r11_w2_p1.jpg", "WARN"),
    ("TD-R1-3", "r11_w3_p1.jpg", "ALERT"), ("TD-R1-4", "r11_w4_p1.jpg", "ALERT"),
    ("TD-R2-1", "r11_w1_p3.jpg", "OK"), ("TD-R2-2", "r11_w1_p4.jpg", "WARN"), ("TD-R2-3", "r11_w1_p5.jpg", "WARN"),
    ("TD-R3-1", "r4_w1_p1.jpg", "ALERT"), ("TD-R3-2", "r5_w1_p1.jpg", "WARN"), ("TD-R3-3", "r6_w1_p1.jpg", "WARN"),
    ("TD-R3-4", "r7_w1_p1.jpg", "WARN"), ("TD-R3-5", "r8_w1_p1.jpg", "OK"), ("TD-R3-6", "r9_w1_p1.jpg", "OK"),
    ("TD-R4-1", "r0_w0_p0.jpg", "INVALID"), ("TD-R4-2", "r0_w1_p0.jpg", "ALERT"), ("TD-R4-3", "r0_w1_p1.jpg", "ALERT"),
    ("TD-R4-4", "r37_w1_p1.jpg", "OK"), ("TD-R4-5", "r38_w1_p1.jpg", "OK"), ("TD-R4-6", "r39_w1_p1.jpg", "INVALID"),
    ("TD-PRI-1", "r39_w3_p0.jpg", "INVALID"), ("TD-PRI-2", "r6_w3_p1.jpg", "ALERT"), ("TD-PRI-3", "r6_w1_p4.jpg", "WARN"),
    ("TD-PRI-4", "r11_w3_p4.jpg", "ALERT"), ("TD-PRI-5", "r4_w30_p6.jpg", "ALERT"),
    ("TD-MOCK-1", "slide.jpg", "OK"), ("TD-MOCK-2", "r11_w2_p1_a.jpg", "WARN"), ("TD-MOCK-3", "r11_w1_p4.png", "WARN"),
]
# BUGS-SECRET: BUG_MODE=1 changes exactly these boundary values
BUG_EXPECT = {"TD-R1-2": "ALERT", "TD-R3-2": "ALERT", "TD-MOCK-2": "ALERT"}  # MOCK-2 is r11_w2_p1 again (R1 bug)


class Smoke:
    def __init__(self, base: str, test_key: str, expect_bug: bool, docker: bool):
        self.base = base.rstrip("/")
        self.test_key = test_key
        self.expect_bug = expect_bug
        self.docker = docker
        self.results: list[dict] = []
        self.s: dict[str, requests.Session] = {}

    # ---------- helpers ----------
    def check(self, cid: str, ok: bool, detail: str = "") -> bool:
        self.results.append({"id": cid, "pass": bool(ok), "detail": detail})
        print(f"[{'PASS' if ok else 'FAIL'}] {cid} {detail}", flush=True)
        return bool(ok)

    def login(self, user: str, password: str = PASSWORD) -> requests.Response:
        sess = requests.Session()
        r = sess.post(f"{self.base}/api/auth/login", json={"username": user, "password": password}, timeout=15)
        if r.status_code == 200:
            self.s[user] = sess
        return r

    def test_api(self, path: str, body: dict | None = None) -> requests.Response:
        r = requests.post(f"{self.base}/api/test/{path}", json=body or {}, headers={"X-Test-Key": self.test_key}, timeout=30)
        r.raise_for_status()
        return r

    def reset(self) -> None:
        self.test_api("reset")

    def pause(self, paused: bool) -> None:
        self.test_api("dispatcher", {"paused": paused})

    def submit(self, files: list[tuple[str, bytes]], urgent: bool = False, user: str = "staff1") -> requests.Response:
        multipart = [("files", (name, data, "image/png" if name.endswith(".png") else "image/jpeg")) for name, data in files]
        data = {"urgent": "true"} if urgent else {}
        if not multipart:  # empty multipart body still needs a part
            return self.s[user].post(f"{self.base}/api/batches", data={"urgent": "true" if urgent else "false"},
                                     files={"_": ("", b"", "application/octet-stream")}, timeout=60)
        return self.s[user].post(f"{self.base}/api/batches", files=multipart, data=data, timeout=60)

    def items(self, user: str = "reviewer1") -> list[dict]:
        r = self.s[user].get(f"{self.base}/api/results", timeout=30)
        r.raise_for_status()
        return r.json()["items"]

    def wait_final(self, ids: set[int], timeout: float = 60.0) -> tuple[dict[int, dict], float]:
        t0 = time.time()
        while True:
            rows = {it["id"]: it for it in self.items() if it["id"] in ids}
            if len(rows) == len(ids) and all(it["status"] in FINAL for it in rows.values()):
                return rows, time.time() - t0
            if time.time() - t0 > timeout:
                return rows, time.time() - t0
            time.sleep(0.5)

    def telemetry(self) -> dict:
        r = self.s["admin1"].get(f"{self.base}/api/telemetry", timeout=30)
        r.raise_for_status()
        return r.json()

    def ids_of(self, r: requests.Response) -> set[int]:
        return {it["id"] for it in r.json().get("items", [])}

    def compose(self, *args: str) -> None:
        subprocess.run(["docker", "compose", *args], cwd=APP_DIR, check=True, capture_output=True)

    # ---------- sections ----------
    def sec_health(self) -> None:
        r = requests.get(f"{self.base}/api/health", timeout=10)
        self.check("V1-health", r.status_code == 200 and r.json() == {"status": "ok"}, f"{r.status_code} {r.text[:40]}")
        r = requests.post(f"{self.base}/api/test/reset", timeout=10)
        self.check("FR-15-no-key-404", r.status_code == 404, f"POST /api/test/reset without key → {r.status_code}")
        html = requests.get(f"{self.base}/login", timeout=10).text
        stamp_ok = 'data-testid="build-stamp"' in html and "hw-41a-ycbr98 · mock" in html
        self.check("FR-13-build-stamp", stamp_ok, "build-stamp on /login")

    def sec_login(self) -> None:
        for u in ("staff1", "staff2", "reviewer1", "admin1"):
            r = self.login(u)
            role = r.json().get("user", {}).get("role") if r.status_code == 200 else None
            self.check(f"LOGIN-{u}", r.status_code == 200, f"{r.status_code} role={role}")
        r = requests.post(f"{self.base}/api/auth/login", json={"username": "staff1", "password": "wrong-pass"}, timeout=10)
        self.check("TD-LOGIN-1", r.status_code == 401, f"wrong-pass → {r.status_code}")

    def sec_rules(self) -> None:
        self.reset()
        sent = {}
        for cid, name, _ in RULE_CASES:
            r = self.submit([(name, PNG if name.endswith(".png") else JPEG)])
            if r.status_code != 201:
                self.check(cid, False, f"submit {name} → {r.status_code} {r.text[:80]}")
                continue
            sent[cid] = next(iter(self.ids_of(r)))
        rows, _ = self.wait_final(set(sent.values()))
        mismatches = []
        for cid, name, want in RULE_CASES:
            if cid not in sent:
                continue
            it = rows.get(sent[cid], {})
            exp = BUG_EXPECT.get(cid, want) if self.expect_bug else want
            got, orig = it.get("status"), it.get("modelStatus")
            ok = got == exp and orig == got
            if self.expect_bug and cid in BUG_EXPECT:
                mismatches.append(f"{name}: {got} (correct {want})")
            self.check(cid, ok, f"{name} → status={got} original={orig} counts={it.get('rbc')}/{it.get('wbc')}/{it.get('plt')} expect={exp}")
        # TD-ANS-1: mock adds 1 decoy box per class at conf 0.12; r11_w1_p1 must count 11/1/1
        it = rows.get(sent.get("TD-R1-1", -1), {})
        self.check("TD-ANS-1", (it.get("rbc"), it.get("wbc"), it.get("plt")) == (11, 1, 1),
                   f"r11_w1_p1 counts={it.get('rbc')}/{it.get('wbc')}/{it.get('plt')} (decoy conf 0.12 not counted)")
        if self.expect_bug:
            print("   BUG_MODE=1 rule differences: " + "; ".join(mismatches))

    def sec_g1g2(self) -> None:
        self.reset()
        before = len(self.items())
        r = self.submit([(f"r11_w1_p1_{i:02d}.jpg", JPEG) for i in range(1, 31)])
        self.check("TD-G1-1", r.status_code == 201, f"30 files → {r.status_code}")
        if r.status_code == 201:
            rows, dt = self.wait_final(self.ids_of(r), 60)
            okc = sum(1 for x in rows.values() if x["status"] == "OK")
            self.check("NFR-06-30-in-60s", okc == 30 and dt <= 60, f"{okc}/30 OK in {dt:.1f}s")
        before = len(self.items())
        r = self.submit([(f"r11_w1_p1_{i:02d}.jpg", JPEG) for i in range(1, 32)])
        self.check("TD-G1-2", r.status_code == 400 and len(self.items()) == before, f"31 files → {r.status_code}")
        r = self.submit([])
        self.check("TD-G1-3", r.status_code == 400 and len(self.items()) == before, f"0 files → {r.status_code}")
        r = self.submit([("r11_w1_p1_5mb.jpg", jpg_of_size(5_242_880))])
        self.check("TD-G2-1", r.status_code == 201, f"5,242,880 B → {r.status_code}")
        r = self.submit([("r11_w1_p1_4mb.jpg", jpg_of_size(5_242_879))])
        self.check("TD-G2-3", r.status_code == 201, f"5,242,879 B → {r.status_code}")
        before = len(self.items())
        r = self.submit([("r11_w1_p1_5mb1.jpg", jpg_of_size(5_242_881)), ("r11_w1_p1_a.jpg", JPEG), ("r11_w1_p1_b.jpg", JPEG)])
        self.check("TD-G2-2", r.status_code == 400 and len(self.items()) == before, f"5,242,881 B + 2 → {r.status_code}")
        r = self.submit([("r11_w1_p1.gif", GIF), ("r11_w1_p1.jpg", JPEG)])
        self.check("TD-G2-4", r.status_code == 400 and len(self.items()) == before, f"gif + jpg → {r.status_code}")
        r = self.submit([("fake.jpg", b"this is not an image\n")])
        self.check("TD-G2-5", r.status_code == 400 and len(self.items()) == before, f"text as .jpg → {r.status_code}")

    def sec_g3(self) -> None:
        self.reset()
        r4 = self.submit([(f"r11_w1_p1_u4_{i}.jpg", JPEG) for i in range(4)], urgent=True)
        self.check("TD-G3-1", r4.status_code == 201, f"urgent 4 → {r4.status_code}")
        r5 = self.submit([(f"r11_w1_p1_u5_{i}.jpg", JPEG) for i in range(5)], urgent=True)
        ids5 = self.ids_of(r5) if r5.status_code == 201 else set()
        urg = [it["urgent"] for it in self.items() if it["id"] in ids5]
        self.check("TD-G3-2", r5.status_code == 201 and len(urg) == 5 and all(urg), f"urgent 5 → {r5.status_code} urgent={urg}")
        before = len(self.items())
        r6 = self.submit([(f"r11_w1_p1_u6_{i}.jpg", JPEG) for i in range(6)], urgent=True)
        after = len(self.items())
        if self.expect_bug:
            self.check("TD-G3-3(bug)", r6.status_code == 201 and after == before + 6,
                       f"BUG_MODE=1 urgent 6 → {r6.status_code} (+{after - before} rows) · correct is 400")
            r7 = self.submit([(f"r11_w1_p1_u7_{i}.jpg", JPEG) for i in range(7)], urgent=True)
            self.check("G3-urgent7", r7.status_code == 400, f"urgent 7 → {r7.status_code}")
        else:
            self.check("TD-G3-3", r6.status_code == 400 and after == before, f"urgent 6 → {r6.status_code} (+{after - before} rows)")

    def _g4(self, cid: str, plan: list[tuple[str, bool, int]], expected: str) -> None:
        self.reset()
        self.pause(True)
        ids: set[int] = set()
        for prefix, urgent, n in plan:
            r = self.submit([(f"r11_w1_p1_{prefix}{i}.jpg", JPEG) for i in range(1, n + 1)], urgent=urgent)
            ids |= self.ids_of(r)
            time.sleep(0.05)  # distinct received_at per batch
        self.pause(False)
        rows, _ = self.wait_final(ids)
        got = "".join("U" if it["urgent"] else "N" for it in sorted(rows.values(), key=lambda x: x["seq"] or 0))
        seqs = sorted(it["seq"] or 0 for it in rows.values())
        self.check(cid, got == expected and seqs == list(range(1, len(ids) + 1)), f"seq 1..{len(ids)} = {got} (expect {expected})")

    def sec_g4(self) -> None:
        # V9 example: normal 10 → urgent 5 → urgent 5
        self._g4("TD-G4-1(V9)", [("n_", False, 10), ("u_a", True, 5), ("u_b", True, 5)], "UUUUNUUUUNUUNNNNNNNN")
        self._g4("TD-G4-2", [("u_a", True, 5), ("u_b", True, 5)], "U" * 10)
        self._g4("TD-G4-3", [("n_", False, 2), ("u_", True, 3)], "UUUNN")

    def sec_g5(self) -> None:
        self.reset()
        r = self.submit([("r11_w2_p1_fail2.jpg", JPEG), ("poison_x.jpg", JPEG), ("r11_w1_p1.jpg", JPEG)])
        rows, dt = self.wait_final(self.ids_of(r))
        by = {it["filename"]: it for it in rows.values()}
        exp = {"r11_w2_p1_fail2.jpg": ("WARN", 3), "poison_x.jpg": ("ERROR", 3), "r11_w1_p1.jpg": ("OK", 1)}
        if self.expect_bug:
            exp["r11_w2_p1_fail2.jpg"] = ("ALERT", 3)
        for name, (st, att) in exp.items():
            it = by.get(name, {})
            self.check(f"TD-G5-1 {name}", (it.get("status"), it.get("attempts")) == (st, att),
                       f"status={it.get('status')} attempts={it.get('attempts')} expect {st}/{att}")

    def _fill(self, n: int) -> None:
        while n > 0:
            k = min(30, n)
            r = self.submit([(f"r11_w1_p1_f{n}_{i}.jpg", JPEG) for i in range(k)])
            assert r.status_code == 201, r.text
            n -= k

    def sec_g6(self) -> None:
        self.reset(); self.pause(True); self._fill(199)
        r = self.submit([("r11_w1_p1_g61.jpg", JPEG)])
        self.check("TD-G6-1", r.status_code == 201 and self.telemetry()["pending"] == 200, f"P=199 +1 → {r.status_code}")
        r = self.submit([("r11_w1_p1_g62.jpg", JPEG)])
        p = self.telemetry()["pending"]
        self.check("TD-G6-2", r.status_code == 429 and r.headers.get("Retry-After") == "60" and p == 200,
                   f"P=200 +1 → {r.status_code} Retry-After={r.headers.get('Retry-After')} P={p}")
        r = self.submit([(f"r11_w1_p1_g64_{i}.jpg", JPEG) for i in range(5)], urgent=True)
        p = self.telemetry()["pending"]
        self.check("TD-G6-4", r.status_code == 201 and p == 200, f"P=200 urgent 5 → {r.status_code} telemetry-pending={p}")
        self.reset(); self.pause(True); self._fill(180)
        r = self.submit([(f"r11_w1_p1_g63_{i}.jpg", JPEG) for i in range(19)])
        self.check("TD-G6-3", r.status_code == 201, f"P=180 +19 → {r.status_code}")
        self.reset(); self.pause(True); self._fill(190)
        r = self.submit([(f"r11_w1_p1_g65_{i}.jpg", JPEG) for i in range(30)])
        self.check("TD-G6-5", r.status_code == 429 and r.headers.get("Retry-After") == "180",
                   f"P=190 +30 → {r.status_code} Retry-After={r.headers.get('Retry-After')}")
        self.reset()

    def sec_g8(self) -> None:
        self.reset()
        r = self.submit([("r11_w1_p1_ov.jpg", JPEG)])
        iid = next(iter(self.ids_of(r)))
        self.wait_final({iid})
        url = f"{self.base}/api/items/{iid}/override"
        rv = self.s["reviewer1"]

        def ov(reason: str, status: str = "WARN", user: str = "reviewer1") -> int:
            return self.s[user].post(url, json={"status": status, "reason": reason}, timeout=15).status_code

        st = lambda: next(it for it in self.items() if it["id"] == iid)  # noqa: E731
        c = ov("blurry-09")
        self.check("TD-G8-1", c == 400 and st()["status"] == "OK", f"9 chars → {c}")
        c = ov("  abcdefghi  ")
        self.check("TD-G8-5", c == 400, f"9 chars after trim → {c}")
        c = ov("blurry-010")
        it = st()
        self.check("TD-G8-2", c == 200 and it["status"] == "WARN" and it["modelStatus"] == "OK", f"10 chars → {c} status={it['status']} original={it['modelStatus']}")
        c = ov("blurry-0011", "ALERT")
        self.check("TD-G8-3", c == 200, f"11 chars → {c}")
        c = ov("ภาพเบลอมาก", "OK")
        self.check("TD-G8-4", c == 200, f"Thai 10 code points → {c}")
        c = ov("blurry-0011", user="staff1")
        self.check("TD-G8-6", c == 403, f"staff1 override → {c}")
        c = ov("blurry-0011", user="admin1")
        self.check("TD-G12-3", c == 403, f"admin1 override → {c}")
        _ = rv

    def _report_case(self, cid: str, plan: list[tuple[str, int]], rate: str, flag: str, total: int | None = None) -> dict:
        self.reset()
        ids: set[int] = set()
        files = [(f"{stem}_{k:03d}.jpg", JPEG) for stem, n in plan for k in range(n)]
        for i in range(0, len(files), 30):
            ids |= self.ids_of(self.submit(files[i:i + 30]))
        self.wait_final(ids, 90)
        rows = self.s["reviewer1"].get(f"{self.base}/api/report", timeout=15).json()["rows"]
        u1 = next(r for r in rows if r["unit"] == "U1")
        ok = u1["okRate"] == rate and u1["flag"] == flag and (total is None or u1["total"] == total)
        self.check(cid, ok, f"U1 ok_rate={u1['okRate']} alert={u1['flag']} total={u1['total']} (expect {rate}/{flag})")
        return u1

    def _override_then_report(self, cid: str, from_status: str, rate: str, flag: str) -> None:
        iid = next(it["id"] for it in self.items() if it["status"] == from_status)
        c = self.s["reviewer1"].post(f"{self.base}/api/items/{iid}/override",
                                     json={"status": "OK", "reason": "reviewed-ok-0001"}, timeout=15).status_code
        u1 = next(r for r in self.s["reviewer1"].get(f"{self.base}/api/report", timeout=15).json()["rows"] if r["unit"] == "U1")
        self.check(cid, c == 200 and u1["okRate"] == rate and u1["flag"] == flag,
                   f"override {from_status}→OK {c} · U1 ok_rate={u1['okRate']} alert={u1['flag']} (expect {rate}/{flag})")

    def sec_report(self) -> None:
        self._report_case("TD-G10-1", [("r11_w1_p1", 51), ("r11_w2_p1", 22)], "69.9", "red")
        self._override_then_report("TD-G9-5", "WARN", "71.2", "none")
        self._report_case("TD-G10-2", [("r11_w1_p1", 7), ("r11_w3_p1", 3)], "70.0", "none")
        self._override_then_report("TD-G9-4", "ALERT", "80.0", "none")
        self._report_case("TD-G10-3", [("r11_w1_p1", 47), ("r5_w1_p1", 20)], "70.1", "none")
        self._report_case("TD-G9-2", [("r0_w0_p0", 3)], "NA", "none")
        self._report_case("TD-G9-3", [("r11_w1_p1", 7), ("r11_w2_p1", 9)], "43.8", "red")
        self._report_case("TD-G9-1", [("r11_w1_p1", 7), ("r11_w3_p1", 3), ("r0_w0_p0", 5), ("poison", 2)], "70.0", "none", 17)
        csv = self.s["reviewer1"].get(f"{self.base}/api/report.csv", timeout=15).text.strip().splitlines()
        today = self.s["reviewer1"].get(f"{self.base}/api/report", timeout=15).json()["date"]
        ok = (csv[0] == "date,unit,total,ok,warn,alert,invalid,error,ok_rate"
              and f"{today},U1,17,7,0,3,5,2,70.0" in csv and f"{today},U2,0,0,0,0,0,0,NA" in csv)
        self.check("TD-G11-1", ok, " | ".join(csv))

    def sec_g12(self) -> None:
        self.reset()
        r = self.submit([("r11_w1_p1_u1.jpg", JPEG)], user="staff1")
        self.submit([("r11_w1_p1_u2.jpg", JPEG)], user="staff2")
        self.wait_final(self.ids_of(r))
        units2 = {it["unit"] for it in self.items("staff2")}
        self.check("TD-G12-1", "U1" not in units2 and units2 == {"U2"}, f"staff2 sees units {sorted(units2)}")
        nr = lambda u, p: self.s[u].get(f"{self.base}{p}", allow_redirects=False, timeout=15)  # noqa: E731
        g = nr("admin1", "/submit")
        c = self.s["admin1"].post(f"{self.base}/api/batches", files=[("files", ("a.jpg", JPEG, "image/jpeg"))], timeout=15).status_code
        self.check("TD-G12-2", g.status_code in (302, 303, 307) and "/login" in g.headers.get("location", "") and c == 403,
                   f"admin1 /submit → {g.status_code} {g.headers.get('location')} · POST /api/batches → {c}")
        g = nr("staff1", "/telemetry")
        self.check("TD-G12-4", g.status_code == 403 or "/login" in g.headers.get("location", ""), f"staff1 /telemetry → {g.status_code}")
        g = nr("staff1", "/report")
        self.check("TD-G12-5", g.status_code == 403 or "/login" in g.headers.get("location", ""), f"staff1 /report → {g.status_code}")
        units = {it["unit"] for it in self.items("reviewer1")}
        html = self.s["reviewer1"].get(f"{self.base}/results", timeout=15).text
        self.check("TD-G12-6", units == {"U1", "U2"} and 'data-testid="override-open"' in html, f"reviewer1 sees {sorted(units)}")
        c = requests.post(f"{self.base}/api/batches", files=[("files", ("a.jpg", JPEG, "image/jpeg"))], timeout=15).status_code
        self.check("G12-anon-401", c == 401, f"anonymous POST /api/batches → {c}")

    def _upstreams(self) -> dict[str, dict]:
        return {u["upstream"].rsplit(":", 1)[-1]: u for u in self.telemetry()["upstreams"]}

    def sec_lb(self) -> None:
        self.reset()
        log = APP_DIR / "logs" / "nginx_access.log"
        r = self.submit([(f"r11_w1_p1_{i:02d}.jpg", JPEG) for i in range(1, 31)])
        rows, _ = self.wait_final(self.ids_of(r))
        ups = self._upstreams()
        both = all(ups.get(p, {}).get("count", 0) > 0 for p in ("8101", "8201"))
        self.check("TD-LB-1(V15)", both and len(ups) == 2, "upstream-row " + ", ".join(f":{p} count={u['count']} {u['state']}" for p, u in sorted(ups.items())))
        text = log.read_text() if log.exists() else ""
        self.check("TD-LB-1-log", ":8101|" in text and ":8201|" in text and "|hw-41a-ycbr98" in text,
                   f"logs/nginx_access.log has :8101 and :8201 ({len(text.splitlines())} lines)")

    def sec_failover(self) -> None:
        if not self.docker:
            print("[SKIP] failover (--no-docker)")
            return
        self.compose("stop", "mock-ai-1")
        try:
            time.sleep(10)
            r = self.submit([(f"r11_w1_p1_fo{i:02d}.jpg", JPEG) for i in range(1, 21)])
            rows, dt = self.wait_final(self.ids_of(r), 90)
            errs = sum(1 for it in rows.values() if it["status"] == "ERROR")
            fin = sum(1 for it in rows.values() if it["status"] in FINAL)
            ups = self._upstreams()
            self.check("TD-FO-1(V16)", fin == 20 and errs == 0, f"mock-ai-1 stopped · 20 items final={fin} ERROR={errs} in {dt:.1f}s")
            self.check("TD-FO-1-down", ups.get("8201", {}).get("state") == "down", f":8201 state={ups.get('8201', {}).get('state')}")
            before = ups.get("8201", {}).get("count", 0)
        finally:
            self.compose("start", "mock-ai-1")
        time.sleep(12)  # nginx fail_timeout=10s before it retries :8201
        r = self.submit([(f"r11_w1_p1_fb{i:02d}.jpg", JPEG) for i in range(1, 31)])
        self.wait_final(self.ids_of(r))
        u = self._upstreams().get("8201", {})
        self.check("TD-FO-2", u.get("state") == "up" and u.get("count", 0) > before, f":8201 state={u.get('state')} count {before}→{u.get('count')}")

    SECTIONS = ["health", "login", "rules", "g1g2", "g3", "g4", "g5", "g6", "g8", "report", "g12", "lb", "failover"]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default=os.environ.get("BASE_URL", "http://127.0.0.1:3430"))
    ap.add_argument("--test-key", default=os.environ.get("TEST_KEY", "hw-test-key"))
    ap.add_argument("--expect-bug", action="store_true", help="BUG_MODE=1 is on: expect exactly the 3 secret bugs")
    ap.add_argument("--no-docker", action="store_true", help="skip failover (docker compose stop/start)")
    ap.add_argument("--only", default="", help="comma list of sections: " + ",".join(Smoke.SECTIONS))
    ap.add_argument("--json", default="", help="write results to this JSON file")
    a = ap.parse_args()

    sm = Smoke(a.base_url, a.test_key, a.expect_bug, not a.no_docker)
    wanted = [x for x in a.only.split(",") if x] or Smoke.SECTIONS
    if "login" not in wanted:
        for u in ("staff1", "staff2", "reviewer1", "admin1"):
            sm.login(u)
    t0 = time.time()
    for name in Smoke.SECTIONS:
        if name in wanted:
            print(f"== {name}", flush=True)
            try:
                getattr(sm, f"sec_{name}")()
            except Exception as e:  # keep going, record the crash
                sm.check(f"{name}-crash", False, repr(e))
    try:
        sm.reset()
    except Exception:
        pass
    fails = [r for r in sm.results if not r["pass"]]
    print(f"\n{len(sm.results) - len(fails)}/{len(sm.results)} passed in {time.time() - t0:.0f}s"
          + (f" · BUG_MODE=1 expected" if a.expect_bug else ""))
    if a.json:
        Path(a.json).write_text(json.dumps({"expect_bug": a.expect_bug, "results": sm.results}, ensure_ascii=False, indent=1))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
