"""BloodCount BCCD v2 fine-tuning and recorder evidence generation.

Run --prepare-only in setup, then train with the same path options in train.
--smoke runs one CPU epoch on eight generated training images in isolation.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import random
import shutil
import signal
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

if __package__:
    from .bccd import prepare, sha256, write_json
    from .pick_conf import pick_conf
else:
    from bccd import prepare, sha256, write_json
    from pick_conf import pick_conf

TAG = "hw-41a-ycbr98"
SEED = 1785110214
BASE = "yolo11s.pt"
BASE_SHA256 = "85a76fe86dd8afe384648546b56a7a78580c7cb7b404fc595f97969322d502d5"
HW = Path.home() / "hw"
LR = 0.001
TRAIN_HEADER = "tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb"
VAL_HEADER = "tag,ts_utc,epoch,step,val_loss,val_metric"


def utc() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def pretrained(path: Path) -> None:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://github.com/ultralytics/assets/releases/download/v8.3.0/{BASE}"
        with requests.get(url, timeout=60) as response:
            response.raise_for_status()
            tmp = path.with_suffix(".part")
            tmp.write_bytes(response.content)
        if sha256(tmp) != BASE_SHA256:
            tmp.unlink()
            raise ValueError("Unexpected SHA-256 for downloaded yolo11s.pt.")
        tmp.replace(path)
    if sha256(path) != BASE_SHA256:
        raise ValueError(f"Expected the official Ultralytics v8.3.0 {BASE} at {path}.")


class TrainingLog:
    def __init__(self, out: Path, start: float, train_file, val_file):
        self.out = out
        self.start = self.last_save = start
        self.train = csv.writer(train_file)
        self.val = csv.writer(val_file)
        self.train.writerow(TRAIN_HEADER.split(","))
        self.val.writerow(VAL_HEADER.split(","))
        self.step = self.epoch = self.best_epoch = 0

    def on_train_start(self, trainer):
        import torch

        # Ultralytics may skip corrupt images or repair damaged JPEGs during scanning.
        split = json.loads((self.out / "split.json").read_text())
        for key, loader in (("train", trainer.train_loader), ("val", trainer.test_loader)):
            expected = {row["id"]: row["sha256"] for row in split[key]}
            files = [Path(name) for name in loader.dataset.im_files]
            if len(files) != len(expected) or {p.stem: sha256(p) for p in files} != expected:
                raise ValueError(f"Loaded {key} images differ from the audited split.")

        # on_train_batch_end can fire during accumulation or when AMP skips a step.
        def after_optimizer_step(optimizer, args, kwargs):
            self.step += 1
            loss = trainer.loss_items.detach().sum().item()
            lr = float(optimizer.param_groups[0]["lr"])
            memory = torch.cuda.memory_allocated(trainer.device) if trainer.device.type == "cuda" else 0
            if not math.isfinite(loss):
                raise ValueError("Non-finite training loss.")
            self.train.writerow([TAG, utc(), self.step, trainer.epoch + 1, loss, lr, round(memory / 2**20, 2)])

        trainer.optimizer.register_step_post_hook(after_optimizer_step)

    def on_model_save(self, trainer):
        # After validation and last.pt write, once per epoch (no final_eval repeat).
        self.epoch = trainer.epoch + 1
        metrics = trainer.metrics
        loss = sum(float(metrics[f"val/{k}_loss"]) for k in ("box", "cls", "dfl"))
        metric = float(metrics["metrics/mAP50(B)"])
        if not math.isfinite(loss) or not math.isfinite(metric):
            raise ValueError("Non-finite validation metric.")
        self.val.writerow([TAG, utc(), self.epoch, self.step, loss, metric])
        if self.epoch == 3:
            shutil.copyfile(trainer.last, self.out / "weights/baseline.pt")
        # Match Ultralytics' best.pt overwrite rule, including exact ties.
        if trainer.best_fitness == trainer.fitness:
            self.best_epoch = self.epoch
        now = time.monotonic()
        # Leave time for final validation, threshold selection and file hashes.
        if now - self.start + 1.5 * (now - self.last_save) >= 52 * 60:
            trainer.stop = True
        self.last_save = now


def curves(out: Path) -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    with (out / "train-log.csv").open() as f:
        train = list(csv.DictReader(f))
    with (out / "val-log.csv").open() as f:
        val = list(csv.DictReader(f))
    steps = [int(row["step"]) for row in val]
    fig, (loss, metric) = plt.subplots(2, 1, figsize=(9, 6), sharex=True, layout="constrained")
    loss.plot([int(row["step"]) for row in train], [float(row["train_loss"]) for row in train],
              label="Train", alpha=0.65)
    loss.plot(steps, [float(row["val_loss"]) for row in val], ".-", label="Validation")
    loss.set_ylabel("Box + class + DFL loss")
    loss.legend()
    metric.plot(steps, [float(row["val_metric"]) for row in val], ".-", color="teal")
    metric.set(xlabel="Optimizer step", ylabel="Validation mAP50", ylim=(0, 1.02))
    fig.savefig(out / "curves.png", dpi=140)
    plt.close(fig)


def train(args, start: float) -> None:
    import numpy as np
    import torch
    from ultralytics import YOLO

    out, smoke = args.out, args.smoke
    device = "cpu" if smoke else str(args.device)
    if not smoke and not torch.cuda.is_available():
        raise RuntimeError("Real training requires CUDA. Use --smoke for CPU.")
    random.seed(SEED)
    np.random.seed(SEED)
    torch.manual_seed(SEED)
    if not smoke:
        torch.cuda.manual_seed_all(SEED)
    else:
        torch.set_num_threads(min(4, torch.get_num_threads()))

    config = dict(tag=TAG, base_model=BASE, method="finetune", seed=SEED, epochs=args.epochs,
                  batch_size=args.batch, learning_rate=LR, image_size=args.imgsz, gpus=int(not smoke),
                  optimizer="AdamW", conf_threshold=None, selected_checkpoint="best.pt",
                  selection_metric="validation mAP50-95", smoke=smoke)
    write_json(out / "train-config.json", config)
    weights = out / "weights"
    weights.mkdir(exist_ok=True)
    model = YOLO(args.base)
    # Keep Ultralytics' changing intermediate checkpoints outside the recorder tree.
    with (tempfile.TemporaryDirectory(prefix="bloodcount-") as run,
          (out / "train-log.csv").open("w", newline="", buffering=1) as train_file,
          (out / "val-log.csv").open("w", newline="", buffering=1) as val_file):
        log = TrainingLog(out, start, train_file, val_file)
        model.add_callback("on_train_start", log.on_train_start)
        model.add_callback("on_model_save", log.on_model_save)
        model.train(
            data=str(out / "data.yaml"), device=device, project=run, name="fit",
            epochs=args.epochs, batch=args.batch, nbs=args.batch, imgsz=args.imgsz,
            seed=SEED, deterministic=True, optimizer="AdamW", lr0=LR, warmup_bias_lr=0.0,
            workers=0 if smoke else 4, amp=False, val=True, save=True,  # host fix: AMP gave non-finite val loss at epoch 1 on RTX 3090
            plots=False, patience=0, close_mosaic=min(10, args.epochs // 5),
            cache=False, verbose=False,
        )
        if not log.step or not log.best_epoch or log.epoch < (1 if smoke else 10):
            raise RuntimeError(f"Incomplete training after {log.epoch} epochs and {log.step} steps.")
        shutil.copyfile(model.trainer.best, weights / "best.pt")
    config["epochs"] = log.epoch
    write_json(out / "train-config.json", config)
    print("Selected on validation:", pick_conf(out, device))
    curves(out)
    files = []
    for name in (["best.pt"] if smoke else ["best.pt", "baseline.pt"]):
        path = weights / name
        files.append({"name": name, "sha256": sha256(path), "bytes": path.stat().st_size})
    write_json(out / "model-card.json", dict(tag=TAG, base_model=BASE, best_epoch=log.best_epoch,
               train_seconds=round(time.monotonic() - start, 3), files=files, smoke=smoke))
    print(f"Completed {log.epoch} epochs, {log.step} optimizer steps. Results in {out}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--smoke", action="store_true")
    mode.add_argument("--prepare-only", action="store_true")
    parser.add_argument("--out", type=Path, help="Default ~/hw/results/train or ~/hw/smoke/train")
    parser.add_argument("--data-dir", type=Path, default=HW / "data/bccd-ouzjz-2")
    parser.add_argument("--manifest", type=Path, default=HW / "hidden_eval/manifest.csv",
                        help="Hidden id,sha256 manifest (default ~/hw/hidden_eval/manifest.csv)")
    parser.add_argument("--base", type=Path, default=HW / "models" / BASE)
    parser.add_argument("--epochs", type=int, default=100)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--device", type=int, default=0, help="Single GPU index for real training")
    args = parser.parse_args()
    args.out = (args.out or HW / ("smoke/train" if args.smoke else "results/train")).expanduser().resolve()
    args.base = args.base.expanduser().resolve()
    if args.smoke:
        if args.out == (HW / "results/train").resolve() or (
            (args.out / "split.json").exists() and not (args.out / "fixtures/data.yaml").is_file()
        ):
            parser.error("Choose a separate --out for smoke runs.")
        args.epochs, args.batch, args.imgsz = 1, 4, 128
        args.data_dir, args.manifest = args.out / "fixtures", None
    elif args.epochs < 10 or args.batch < 1 or args.imgsz < 32 or args.imgsz % 32 or args.device < 0:
        parser.error("Use >=10 epochs, positive batch, image size divisible by 32 and one GPU index.")
    elif (args.out / "train-log.csv").exists():
        parser.error("Training log already exists. Select a fresh --out to preserve evidence.")
    else:
        args.manifest = args.manifest.expanduser().resolve()
    start = time.monotonic()
    if not args.prepare_only:
        # Linux watchdog covers setup, blocked batches and final validation too.
        signal.alarm(54 * 60 + 45)
    try:
        prepare(args.data_dir.expanduser().resolve(), args.out, args.manifest, args.smoke)
        pretrained(args.base)
        if args.prepare_only:
            print(f"Setup verified. Training inputs ready at {args.out}")
        else:
            train(args, start)
    finally:
        if not args.prepare_only:
            signal.alarm(0)


if __name__ == "__main__":
    main()
