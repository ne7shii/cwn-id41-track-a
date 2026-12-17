"""Acquire and audit the two permitted splits of Roboflow 100 BCCD v2."""

from __future__ import annotations

import csv
import hashlib
import io
import json
import os
import re
import struct
import tempfile
import time
import zipfile
from collections import Counter
from pathlib import Path

import requests
import yaml

PROJECT = "roboflow-100/bccd-ouzjz"
URL = f"https://universe.roboflow.com/{PROJECT}/dataset/2"
SIZES = {"train": 255, "val": 73}
SMOKE_SIZES = {"train": 8, "val": 2}
CLASSES = {"Platelets": "plt", "RBC": "rbc", "WBC": "wbc"}
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png"}


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_json(path: Path, value) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    tmp.replace(path)


def export_url(session: requests.Session) -> str:
    key = os.environ.get("ROBOFLOW_API_KEY", "").strip()
    if not key:
        raise ValueError("Set ROBOFLOW_API_KEY to download BCCD v2 during setup.")
    for _ in range(60):
        r = session.get(f"https://api.roboflow.com/{PROJECT}/2/yolov8",
                        headers={"Authorization": f"Bearer {key}"}, timeout=30)
        if r.status_code == 202:
            time.sleep(3)
            continue
        r.raise_for_status()
        link = r.json()["export"]["link"]
        if not link.startswith("https://"):
            raise ValueError("Expected an HTTPS Roboflow export URL.")
        return link
    raise TimeoutError("Roboflow did not finish the export. Retry setup.")


def download(root: Path) -> None:
    """Read the ZIP index, then fetch only contiguous runs of allowed members.

    BCCD v2 is a small, ordinary ZIP. Never fall back to downloading the full
    archive if a proxy ignores Range, since that would include test images.
    """
    with requests.Session() as session:
        try:
            link = export_url(session)

            def fetch(span: str) -> bytes:
                headers = {"Range": "bytes=" + span, "Accept-Encoding": "identity"}
                with session.get(link, headers=headers, stream=True, timeout=60) as r:
                    if r.status_code != 206:
                        raise RuntimeError(f"Roboflow ZIP range request returned HTTP {r.status_code}. "
                                           "Use --data-dir with an existing train/valid export.")
                    return r.content

            end = fetch("-22")
            if len(end) != 22 or end[:4] != b"PK\x05\x06" or end[-2:] != b"\x00\x00":
                raise ValueError("Expected a ZIP without a comment.")
            size, offset = struct.unpack_from("<II", end, 12)
            if not 0 < size < size + offset < 128 * 1024 * 1024:
                raise ValueError("Unexpected BCCD v2 ZIP size.")
            buf = io.BytesIO()
            buf.seek(offset)
            buf.write(fetch(f"{offset}-{offset + size - 1}") + end)
            with zipfile.ZipFile(buf) as archive:
                entries = sorted(archive.infolist(), key=lambda item: item.header_offset)
                allowed = re.compile(r"data\.yaml|(?:train|valid)/(?:images/[^/\\]+\.(?:jpe?g|png)|labels/[^/\\]+\.txt)", re.I)
                selected, spans = [], []
                for i, item in enumerate(entries):
                    if not allowed.fullmatch(item.filename):
                        continue
                    start = item.header_offset
                    stop = entries[i + 1].header_offset if i + 1 < len(entries) else offset
                    if spans and spans[-1][1] == start:
                        start = spans.pop()[0]
                    spans.append((start, stop))
                    selected.append(item)
                for start, stop in spans:
                    buf.seek(start)
                    buf.write(fetch(f"{start}-{stop - 1}"))
                root.parent.mkdir(parents=True, exist_ok=True)
                with tempfile.TemporaryDirectory(dir=root.parent) as stage:
                    for item in selected:
                        path = Path(stage) / item.filename
                        path.parent.mkdir(parents=True, exist_ok=True)
                        with path.open("xb") as target:
                            target.write(archive.read(item))
                    if not (Path(stage) / "data.yaml").is_file():
                        raise ValueError("Missing data.yaml in BCCD v2 export.")
                    Path(stage).rename(root)
        except requests.RequestException as exc:
            # An exception from a signed download URL can contain credentials.
            raise RuntimeError(f"Roboflow export failed ({type(exc).__name__}). Check API key/network.") from None


def class_names(path: Path) -> list[str]:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    names = data["names"]
    if isinstance(names, dict):
        names = [name for _, name in sorted((int(i), name) for i, name in names.items())]
        if set(map(int, data["names"])) != {0, 1, 2}:
            raise ValueError("Class IDs must be 0, 1, 2.")
    if len(names) != 3 or set(names) != set(CLASSES) or data.get("nc", 3) != 3:
        raise ValueError(f"Expected Platelets, RBC and WBC, got {names}")
    return names


def hidden_hashes(manifest: Path) -> set[str]:
    ids, hashes = set(), set()
    with manifest.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            uid, digest = row["id"].strip(), row["sha256"].strip().lower()
            if not uid or uid in ids or not re.fullmatch("[a-f0-9]{64}", digest):
                raise ValueError("Invalid id or SHA-256 in hidden manifest.")
            ids.add(uid)
            hashes.add(digest)
    if len(ids) != 36:
        raise ValueError(f"Expected 36 hidden manifest entries, received {len(ids)}.")
    return hashes


def read_split(root: Path, key: str, names: list[str], size: int):
    folder = root / {"train": "train", "val": "valid"}[key]
    images = sorted((folder / "images").iterdir())
    if len(images) != size:
        raise ValueError(f"Expected {size} {key} images, received {len(images)}.")
    rows, truths = [], []
    for image in images:
        if image.suffix.lower() not in IMAGE_SUFFIXES or not image.is_file() or image.is_symlink():
            raise ValueError(f"Unexpected image entry {image}")
        label = folder / "labels" / f"{image.stem}.txt"
        counts = Counter()
        for line in label.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            fields = line.split()
            if len(fields) != 5 or fields[0] not in ("0", "1", "2") or not all(
                0 <= float(value) <= 1 for value in fields[1:]
            ):
                raise ValueError(f"Invalid YOLO detection in {label}")
            counts[CLASSES[names[int(fields[0])]]] += 1
        rows.append({"id": image.stem, "sha256": sha256(image)})
        truths.append(counts)
    return rows, images, truths


def prepare(root: Path, out: Path, manifest: Path | None, smoke: bool) -> None:
    sizes = SMOKE_SIZES if smoke else SIZES
    hidden = hidden_hashes(manifest) if manifest is not None else set()
    if not smoke and not hidden:
        raise ValueError("A hidden manifest is required for real training.")
    if not (root / "data.yaml").exists():
        if smoke:
            make_smoke_data(root)
        else:
            download(root)
    names = class_names(root / "data.yaml")
    split, ids, seen = {}, set(), set()
    source = "Synthetic CPU smoke fixtures only." if smoke else f"[Roboflow 100 BCCD v2]({URL}) · CC BY 4.0"
    card = ["# BloodCount dataset", "", source, "",
            "Official split membership is preserved." if not smoke else "Excluded from submission.",
            "IDs are image filename stems. SHA-256 covers the original image bytes.",
            "Only train and valid are loaded. Validation selects the checkpoint and confidence threshold.",
            "", "| Split | Images | Class | ID | Images containing class | Boxes |",
            "|---|---:|---|---:|---:|---:|"]
    for key, size in sizes.items():
        rows, _, truths = read_split(root, key, names, size)
        for row in rows:
            uid, digest = row["id"], row["sha256"]
            if digest in hidden:
                raise ValueError(f"Hidden manifest overlap in {key} ({uid}).")
            if uid in ids or digest in seen:
                raise ValueError(f"Duplicate image or id in {key} ({uid}).")
            ids.add(uid)
            seen.add(digest)
        split[key] = rows
        for index, name in enumerate(names):
            counts = [t[CLASSES[name]] for t in truths]
            card.append(f"| {key} | {size} | {name} | {index} | {sum(n > 0 for n in counts)} | {sum(counts)} |")
    card += ["", f"Total images: {sum(sizes.values())}."]
    if not smoke:
        card.append("All image hashes checked against the 36-row hidden manifest. No overlap.")
    out.mkdir(parents=True, exist_ok=True)
    # Copy only the class map and the two audited paths into the actual training YAML.
    data = dict(path=str(root), train="train/images", val="valid/images", nc=3, names=names)
    (out / "data.yaml").write_text(yaml.safe_dump(data, sort_keys=False), encoding="utf-8")
    write_json(out / "split.json", split)
    (out / "DATA-CARD.md").write_text("\n".join(card) + "\n", encoding="utf-8")


def make_smoke_data(root: Path) -> None:
    from PIL import Image, ImageDraw

    for key, size in SMOKE_SIZES.items():
        folder = root / ("valid" if key == "val" else key)
        for subdir in ("images", "labels"):
            (folder / subdir).mkdir(parents=True, exist_ok=True)
        for i in range(size):
            uid = f"{key}_{i:02d}"
            image = Image.new("RGB", (128, 128), (230, 215 + i, 220 if key == "val" else 235))
            draw = ImageDraw.Draw(image)
            labels = []
            for c, (r, color) in enumerate([(5, "purple"), (14, "salmon"), (12, "navy")]):
                x, y = 22 + c * 40, 35 + ((i * 7 + c * 18) % 60)
                draw.ellipse((x-r, y-r, x+r, y+r), fill=color)
                labels.append(f"{c} {x/128} {y/128} {r/64} {r/64}")
            image.save(folder / "images" / f"{uid}.jpg")
            (folder / "labels" / f"{uid}.txt").write_text("\n".join(labels) + "\n", encoding="utf-8")
    (root / "data.yaml").write_text(yaml.safe_dump({"names": list(CLASSES)}), encoding="utf-8")
