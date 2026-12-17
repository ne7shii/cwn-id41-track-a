#!/usr/bin/env python3
"""BloodCount quality evaluation through NGINX (README-hw · การวัดคุณภาพบนชุดวัดผลลับ · problem §6).

Run on the rented machine. Every request goes to http://127.0.0.1:8080/v1/detect (never to an
upstream port), in ORDER, one request per item, 4 in flight, no retry, 60 s timeout.

  python3 ai/eval/eval.py val                      # M3 → ~/hw/results/train/val_predictions.jsonl + SCORE
  python3 ai/eval/eval.py hidden --model baseline  # C2 → ~/hw/results/quality/baseline_predictions.jsonl
  python3 ai/eval/eval.py hidden --model trained   # C2 → ~/hw/results/quality/predictions.jsonl
  python3 ai/eval/eval.py score FILE.jsonl         # schema check + SCORE (lines with truth)
  python3 ai/eval/eval.py selftest                 # §5 boundary table + §6 worked example

Environment: AI_API_KEY (Bearer key NGINX checks) · NONCE (12 chars, required for hidden) · HW_DIR (default ~/hw)
"""

from __future__ import annotations

import argparse
import asyncio
import json
import shutil
import sys
from collections import Counter
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from hwcommon import (BASE_URL, CLASS_MAP, HEX32, HW_DIR, TAG, TIMEOUT_S, Item,  # noqa: E402
                      auth_header, check_nonce, detect_body, die, file_sha256, find_image,
                      hidden_items, iso_ms, new_session, order_ids, parse_ms, post_detect,
                      read_jsonl, wait_healthy, write_jsonl)
from rules import status_of  # noqa: E402

KEYS = ("rbc", "wbc", "plt")
MODELS = ("baseline", "trained")
HIDDEN_FILES = {"baseline": "baseline_predictions.jsonl", "trained": "predictions.jsonl"}


# ---------------------------------------------------------------- answer from raw

def answer_from_raw(raw) -> tuple[dict | None, str | None]:
    """Count boxes with conf >= raw.conf_threshold per class. Ignore the upstream's own answer."""
    if not isinstance(raw, dict):
        return None, "bad_response: raw is not an object"
    thr, boxes = raw.get("conf_threshold"), raw.get("boxes")
    if isinstance(thr, bool) or not isinstance(thr, (int, float)) or not 0.10 <= thr <= 0.90:
        return None, "bad_response: conf_threshold missing or outside 0.10-0.90"
    if not isinstance(boxes, list):
        return None, "bad_response: boxes is not a list"
    counts = dict.fromkeys(KEYS, 0)
    for b in boxes:
        if not isinstance(b, dict) or b.get("cls") not in CLASS_MAP:
            return None, f"bad_response: unknown box {str(b)[:80]}"
        conf = b.get("conf")
        if isinstance(conf, bool) or not isinstance(conf, (int, float)):
            return None, "bad_response: box conf is not a number"
        if conf >= thr:
            counts[CLASS_MAP[b["cls"]]] += 1
    if any(v > 999 for v in counts.values()):
        return None, "bad_response: count above 999"
    return counts, None


# ---------------------------------------------------------------- SCORE (problem §6)

def pct1(num: int, den: int):
    """num / den × 100 rounded half-up to 1 decimal. Denominator 0 → None (NA)."""
    if den == 0:
        return None
    q = (Decimal(num) * 100 / Decimal(den)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    return float(q)


def score(pairs) -> dict:
    """pairs = [(answer or None, truth)]. Null answer: status mismatch and 0 for every class."""
    n = len(pairs)
    agree = acc_wbc = 0
    abs_err, tot = Counter(), Counter()
    for ans, truth in pairs:
        got = ans if ans is not None else dict.fromkeys(KEYS, 0)
        if ans is not None and status_of(ans) == status_of(truth):
            agree += 1
        if got["wbc"] == truth["wbc"]:
            acc_wbc += 1
        for k in KEYS:
            abs_err[k] += abs(got[k] - truth[k])
            tot[k] += truth[k]
    return {
        "n": n,
        "status_agreement": pct1(agree, n),
        "wape_rbc": pct1(abs_err["rbc"], tot["rbc"]),
        "wape_wbc": pct1(abs_err["wbc"], tot["wbc"]),
        "wape_plt": pct1(abs_err["plt"], tot["plt"]),
        "acc_wbc": pct1(acc_wbc, n),
        "null_answers": sum(a is None for a, _ in pairs),
    }


# ---------------------------------------------------------------- validation set

def load_names_and_root(data_yaml: Path) -> tuple[list[str], Path | None]:
    text = data_yaml.read_text(encoding="utf-8")
    try:
        import yaml
        data = yaml.safe_load(text)
    except ImportError:  # minimal fallback for the file bccd.py writes
        data, key = {"names": []}, None
        for line in text.splitlines():
            if line.startswith("- ") and key == "names":
                data["names"].append(line[2:].strip().strip("'\""))
            elif ":" in line and not line.startswith(" "):
                key, _, val = line.partition(":")
                key = key.strip()
                if val.strip():
                    data[key] = val.strip().strip("'\"")
    names = data["names"]
    if isinstance(names, dict):
        names = [names[k] for k in sorted(names, key=int)]
    if set(names) != set(CLASS_MAP):
        die(f"{data_yaml}: expected classes {sorted(CLASS_MAP)}, got {names}")
    return list(names), Path(data["path"]) if data.get("path") else None


def val_items(args) -> tuple[list[Item], dict]:
    train_dir = args.hw_dir / "results/train"
    split = json.loads((train_dir / "split.json").read_text())["val"]
    names, root = load_names_and_root(args.data_yaml or train_dir / "data.yaml")
    root = args.data_dir or root
    if root is None:
        die("data.yaml has no path: pass --data-dir")
    folder = root / "valid"
    items, truth = [], {}
    for row in split:
        uid, digest = row["id"], row["sha256"]
        path = find_image(folder / "images", uid)
        if file_sha256(path) != digest:
            die(f"{path} does not match split.json")
        counts = dict.fromkeys(KEYS, 0)
        for line in (folder / "labels" / f"{uid}.txt").read_text(encoding="utf-8").splitlines():
            if line.strip():
                counts[CLASS_MAP[names[int(line.split()[0])]]] += 1
        items.append(Item(uid, path, digest))
        truth[uid] = counts
    return items, truth


# ---------------------------------------------------------------- one pass through NGINX

async def run_pass(items: list[Item], model: str, args, truth: dict | None) -> list[dict]:
    headers = auth_header(args.api_key)
    url = args.base_url.rstrip("/") + "/v1/detect"
    await wait_healthy(args.base_url, headers)
    bodies = [detect_body(it.path, model) for it in items]
    out: list[dict | None] = [None] * len(items)
    next_index = iter(range(len(items)))

    async def worker(session):
        for i in next_index:                      # shared iterator → strict ORDER of sending
            it = items[i]
            rec = await post_detect(session, url, headers, bodies[i], args.timeout)
            raw, answer, error = {}, None, rec["error"]
            if rec["status"] == 200:
                try:
                    obj = json.loads(rec["body"])
                    raw = obj.get("raw") if isinstance(obj, dict) else None
                    answer, error = answer_from_raw(raw)
                    if not isinstance(raw, dict):
                        raw = {}
                except (ValueError, UnicodeDecodeError):
                    error = "bad_response: body is not JSON"
            line = {"tag": TAG, "id": it.id, "model": model,
                    "request_id": rec["request_id"], "x_upstream": rec["x_upstream"],
                    "t_send": iso_ms(rec["t_start"]), "t_recv": iso_ms(rec["t_end"]),
                    "status": rec["status"], "raw": raw, "answer": answer}
            if truth is not None:
                line["truth"] = truth[it.id]
            line["error"] = error
            out[i] = line
            mark = "ok " if error is None else "ERR"
            print(f"  [{model}] {i + 1:>3}/{len(items)} {mark} {it.id} {rec['status']} "
                  f"{rec['x_upstream']} {answer if error is None else error}", flush=True)

    async with new_session(args.concurrency) as session:
        await asyncio.gather(*(worker(session) for _ in range(args.concurrency)))
    return out  # type: ignore[return-value]


def summarise(lines: list[dict]) -> None:
    errs = [ln for ln in lines if ln["error"] is not None]
    thr = {ln["raw"].get("conf_threshold") for ln in lines if ln["answer"] is not None}
    imgsz = {ln["raw"].get("imgsz") for ln in lines if ln["answer"] is not None}
    bad_rid = sum(1 for ln in lines if ln["status"] == 200 and not HEX32.fullmatch(ln["request_id"] or ""))
    ups = Counter(u for ln in lines for u in (ln["x_upstream"] or "").split(", ") if u)
    print(f"  lines={len(lines)} errors={len(errs)} conf_threshold={sorted(thr)} imgsz={sorted(imgsz)} "
          f"upstreams={dict(sorted(ups.items()))}", flush=True)
    if bad_rid:
        print(f"  WARNING {bad_rid} responses without a 32-hex X-Request-Id", file=sys.stderr)
    if len(thr) > 1 or len(imgsz) > 1:
        print("  WARNING conf_threshold/imgsz differ between lines", file=sys.stderr)


def guard(path: Path, force: bool) -> None:
    if path.exists() and not force:
        die(f"{path} exists. Results must not be re-sent; pass --force only for a deliberate rerun.")


# ---------------------------------------------------------------- commands

def cmd_hidden(args) -> None:
    nonce = check_nonce(args.nonce)
    hidden_dir = args.hidden_dir or args.hw_dir / "hidden_eval"
    items = hidden_items(hidden_dir)
    pos = {i: n for n, i in enumerate(order_ids([it.id for it in items], nonce))}
    items.sort(key=lambda it: pos[it.id])
    out_dir = args.out_dir or args.hw_dir / "results/quality"
    models = MODELS if args.model == "both" else (args.model,)
    for m in models:
        guard(out_dir / HIDDEN_FILES[m], args.force)
    out_dir.mkdir(parents=True, exist_ok=True)
    if not (out_dir / "manifest.csv").exists():
        shutil.copyfile(hidden_dir / "manifest.csv", out_dir / "manifest.csv")
    print(f"hidden set: {len(items)} items · ORDER[:3]={[it.id for it in items[:3]]}", flush=True)
    thresholds = set()
    for m in models:          # Baseline first, then the trained model
        lines = asyncio.run(run_pass(items, m, args, None))
        summarise(lines)
        thresholds |= {(ln["raw"].get("conf_threshold"), ln["raw"].get("imgsz")) for ln in lines if ln["answer"]}
        write_jsonl(out_dir / HIDDEN_FILES[m], lines)
        print(f"wrote {out_dir / HIDDEN_FILES[m]}", flush=True)
    if len(thresholds) > 1:
        print(f"WARNING baseline and trained used different conf_threshold/imgsz: {thresholds}", file=sys.stderr)


def cmd_val(args) -> None:
    nonce = check_nonce(args.nonce, required=False)
    items, truth = val_items(args)
    pos = {i: n for n, i in enumerate(order_ids([it.id for it in items], nonce))}
    items.sort(key=lambda it: pos[it.id])
    out = args.out or args.hw_dir / "results/train/val_predictions.jsonl"
    guard(out, args.force)
    models = MODELS if args.model == "both" else (args.model,)
    print(f"validation set: {len(items)} items · models={list(models)}", flush=True)
    lines: list[dict] = []
    for m in models:
        part = asyncio.run(run_pass(items, m, args, truth))
        summarise(part)
        lines += part
    write_jsonl(out, lines)
    print(f"wrote {out}", flush=True)
    result = score_lines(lines)
    print("SCORE " + json.dumps(result, ensure_ascii=False), flush=True)
    score_out = args.score_out or out.with_name("val_scores.json")
    score_out.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {score_out}", flush=True)


def score_lines(lines: list[dict]) -> dict:
    by_model: dict[str, list] = {}
    for ln in lines:
        if ln.get("truth") is not None:
            by_model.setdefault(ln["model"], []).append((ln["answer"], ln["truth"]))
    res = {m: score(p) for m, p in sorted(by_model.items())}
    if "trained" in res and "baseline" in res and None not in (
            res["trained"]["status_agreement"], res["baseline"]["status_agreement"]):
        res["delta_status_agreement"] = round(
            res["trained"]["status_agreement"] - res["baseline"]["status_agreement"], 1)
    return res


def check_schema(lines: list[dict], manifest: Path | None) -> list[str]:
    problems, seen = [], Counter()
    for n, ln in enumerate(lines, 1):
        where = f"line {n} ({ln.get('id')})"
        for k in ("tag", "id", "model", "request_id", "x_upstream", "t_send", "t_recv", "status", "raw", "answer", "error"):
            if k not in ln:
                problems.append(f"{where}: missing {k}")
        if ln.get("tag") != TAG:
            problems.append(f"{where}: tag {ln.get('tag')!r}")
        if ln.get("model") not in MODELS:
            problems.append(f"{where}: model {ln.get('model')!r}")
        seen[(ln.get("model"), ln.get("id"))] += 1
        if not isinstance(ln.get("status"), int) or not isinstance(ln.get("raw"), dict):
            problems.append(f"{where}: status must be int and raw an object")
        for k in ("t_send", "t_recv"):
            try:
                parse_ms(ln.get(k) or "")
            except ValueError:
                problems.append(f"{where}: bad {k}")
        if ln.get("status") == 200 and not HEX32.fullmatch(ln.get("request_id") or ""):
            problems.append(f"{where}: request_id is not 32 hex")
        if (ln.get("answer") is None) == (ln.get("error") is None):
            problems.append(f"{where}: exactly one of answer/error must be null")
        if ln.get("answer") is not None and answer_from_raw(ln.get("raw"))[0] != ln["answer"]:
            problems.append(f"{where}: answer differs from the count over raw.boxes")
    problems += [f"duplicate {m}/{i} ×{c}" for (m, i), c in seen.items() if c > 1]
    if manifest is not None:
        from hwcommon import read_manifest
        ids = {i for i, _ in read_manifest(manifest)}
        for m in {m for m, _ in seen}:
            got = {i for mm, i in seen if mm == m}
            if got != ids:
                problems.append(f"{m}: {len(ids - got)} manifest ids missing, {len(got - ids)} unknown ids")
    return problems


def cmd_score(args) -> None:
    rc = 0
    for f in args.files:
        lines = list(read_jsonl(f))
        problems = check_schema(lines, args.manifest)
        statuses = Counter((ln.get("model"), status_of(ln["answer"]) if ln.get("answer") else "null")
                           for ln in lines)
        print(f"{f}: {len(lines)} lines · errors={sum(ln.get('error') is not None for ln in lines)} "
              f"· status={dict(sorted(statuses.items()))}")
        for p in problems[:50]:
            print(f"  PROBLEM {p}")
        rc |= bool(problems)
        res = score_lines(lines)
        if res:
            print("SCORE " + json.dumps(res, ensure_ascii=False))
    raise SystemExit(1 if rc else 0)


def cmd_selftest(_args) -> None:
    cases = {  # problem §5 boundary table + TC list
        "r11_w1_p1": "OK", "r11_w2_p1": "WARN", "r11_w3_p1": "ALERT", "r11_w4_p1": "ALERT",
        "r11_w1_p3": "OK", "r11_w1_p4": "WARN", "r11_w1_p5": "WARN",
        "r4_w1_p1": "ALERT", "r5_w1_p1": "WARN", "r6_w1_p1": "WARN", "r7_w1_p1": "WARN",
        "r8_w1_p1": "OK", "r9_w1_p1": "OK", "r37_w1_p1": "OK", "r38_w1_p1": "OK", "r39_w1_p1": "INVALID",
        "r0_w0_p0": "INVALID", "r0_w1_p0": "ALERT", "r0_w1_p1": "ALERT", "r39_w3_p0": "INVALID",
        "r6_w3_p1": "ALERT", "r12_w1_p1": "OK",
    }
    for name, want in cases.items():
        r, w, p = (int(x[1:]) for x in name.split("_"))
        got = status_of({"rbc": r, "wbc": w, "plt": p})
        assert got == want, (name, got, want)
    t = lambda r, w, p: {"rbc": r, "wbc": w, "plt": p}  # noqa: E731
    pairs = [(t(11, 1, 1), t(12, 1, 1)), (t(8, 1, 0), t(9, 2, 0)), (t(7, 1, 3), t(6, 1, 4)), (t(15, 1, 4), t(15, 1, 2))]
    got = score(pairs)
    want = {"status_agreement": 50.0, "wape_rbc": 7.1, "wape_wbc": 20.0, "wape_plt": 42.9, "acc_wbc": 75.0}
    assert all(got[k] == v for k, v in want.items()), got
    nul = score([(None, t(12, 1, 1))])
    assert nul["status_agreement"] == 0.0 and nul["acc_wbc"] == 0.0 and nul["wape_rbc"] == 100.0, nul
    raw = {"boxes": [{"cls": "RBC", "conf": 0.25, "xyxy": [0, 0, 1, 1]}, {"cls": "RBC", "conf": 0.2499, "xyxy": [0, 0, 1, 1]},
                     {"cls": "WBC", "conf": 0.9, "xyxy": [0, 0, 1, 1]}, {"cls": "Platelets", "conf": 0.1, "xyxy": [0, 0, 1, 1]}],
           "conf_threshold": 0.25, "imgsz": 640}
    assert answer_from_raw(raw) == ({"rbc": 1, "wbc": 1, "plt": 0}, None)
    assert pct1(1, 8) == 12.5 and pct1(1, 16) == 6.3 and pct1(0, 0) is None
    assert parse_ms(iso_ms(1797562530123)) == 1797562530123 and iso_ms(1797562530123).endswith(".123Z")
    print("selftest ok: R1-R4/G7 boundary table, §6 worked example (50.0 / 7.1 / 20.0 / 42.9 / 75.0), "
          "answer-from-raw cutoff, half-up rounding, ISO ms round-trip")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--base-url", default=BASE_URL, help="NGINX (default %(default)s)")
    common.add_argument("--api-key", help="default: env AI_API_KEY")
    common.add_argument("--nonce", help="default: env NONCE")
    common.add_argument("--hw-dir", type=Path, default=HW_DIR)
    common.add_argument("--model", choices=(*MODELS, "both"), default="both")
    common.add_argument("--concurrency", type=int, default=4, help="requests in flight (spec: 4)")
    common.add_argument("--timeout", type=float, default=TIMEOUT_S)
    common.add_argument("--force", action="store_true", help="overwrite an existing output file")
    sub = ap.add_subparsers(dest="cmd", required=True)
    h = sub.add_parser("hidden", parents=[common], help="hidden_eval → results/quality/*.jsonl")
    h.add_argument("--hidden-dir", type=Path, help="default HW_DIR/hidden_eval")
    h.add_argument("--out-dir", type=Path, help="default HW_DIR/results/quality")
    h.set_defaults(fn=cmd_hidden)
    v = sub.add_parser("val", parents=[common], help="validation → results/train/val_predictions.jsonl + SCORE")
    v.add_argument("--data-yaml", type=Path, help="default HW_DIR/results/train/data.yaml")
    v.add_argument("--data-dir", type=Path, help="dataset root with valid/images, valid/labels (default: data.yaml path)")
    v.add_argument("--out", type=Path)
    v.add_argument("--score-out", type=Path)
    v.set_defaults(fn=cmd_val)
    s = sub.add_parser("score", help="validate schema and SCORE prediction files")
    s.add_argument("files", nargs="+", type=Path)
    s.add_argument("--manifest", type=Path, help="check every manifest id is present once per model")
    s.set_defaults(fn=cmd_score)
    t = sub.add_parser("selftest", help="offline checks of rules and §6 formulas")
    t.set_defaults(fn=cmd_selftest)
    args = ap.parse_args()
    if getattr(args, "hw_dir", None):
        args.hw_dir = args.hw_dir.expanduser()
    args.fn(args)


if __name__ == "__main__":
    main()
