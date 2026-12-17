"""Choose one threshold for both checkpoints using only the audited validation set."""

from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

import yaml

if __package__:
    from .bccd import CLASSES, SIZES, SMOKE_SIZES, class_names, read_split, write_json
else:
    from bccd import CLASSES, SIZES, SMOKE_SIZES, class_names, read_split, write_json


def status(counts: Counter) -> str:
    rbc, wbc, plt = counts["rbc"], counts["wbc"], counts["plt"]
    if not 1 <= rbc + wbc + plt <= 40:
        return "INVALID"
    if wbc >= 3 or rbc < 5:
        return "ALERT"
    if wbc == 2 or plt >= 4 or rbc <= 7:
        return "WARN"
    return "OK"


def choose_threshold(detections, truths):
    """Maximize status agreement. Break ties by count error, then lower cutoff."""
    if not truths or len(detections) != len(truths):
        raise ValueError("One prediction list is required for every validation image.")
    scores = []
    for pct in range(10, 91):
        threshold = pct / 100
        matches = error = 0
        for boxes, truth in zip(detections, truths):
            counts = Counter(label for label, conf in boxes if conf >= threshold)
            matches += status(counts) == status(truth)
            error += sum(abs(counts[k] - truth[k]) for k in CLASSES.values())
        scores.append((-matches, error, threshold))
    neg_matches, error, threshold = min(scores)
    return {"conf_threshold": threshold, "val_images": len(truths),
            "status_agreement": round(-100 * neg_matches / len(truths), 1),
            "absolute_count_error": error}


def pick_conf(out: Path, device: str) -> dict:
    import cv2
    from ultralytics import YOLO

    config = json.loads((out / "train-config.json").read_text())
    data = out / "data.yaml"
    names = class_names(data)
    root = Path(yaml.safe_load(data.read_text())["path"])
    size = (SMOKE_SIZES if config.get("smoke") else SIZES)["val"]
    rows, images, truths = read_split(root, "val", names, size)
    if rows != json.loads((out / "split.json").read_text())["val"]:
        raise ValueError("Validation images no longer match split.json.")
    model = YOLO(out / "weights" / "best.pt")
    if model.names != dict(enumerate(names)):
        raise ValueError("Checkpoint class map differs from data.yaml.")
    detections = []
    for i in range(0, len(images), 8):
        batch = [cv2.imread(str(path)) for path in images[i:i + 8]]
        if any(image is None for image in batch):
            raise ValueError("Unreadable validation image.")
        # Mirror the serving worker's inclusive floor and four-decimal raw scores.
        results = model.predict(source=batch, imgsz=config["image_size"], device=device,
                                conf=0.10 - 1e-6, verbose=False, save=False)
        for result in results:
            detections.append([(CLASSES[names[int(cls)]], round(score, 4))
                               for *_, score, cls in result.boxes.data.tolist() if score >= 0.10])
    choice = choose_threshold(detections, truths)
    config["conf_threshold"] = choice["conf_threshold"]
    write_json(out / "train-config.json", config)
    write_json(out / "threshold-validation.json", choice)
    return choice


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path.home() / "hw/results/train")
    parser.add_argument("--device", default="0", help="GPU index or cpu")
    args = parser.parse_args()
    print(json.dumps(pick_conf(args.out.expanduser().resolve(), args.device)))
