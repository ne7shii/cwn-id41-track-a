"""BloodCount GPU worker. NGINX authenticates requests on the public port."""

import asyncio
import base64
import binascii
import json
import logging
import math
import os
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from time import perf_counter
from typing import Literal

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, Field

LOG = logging.getLogger("uvicorn.error")
WEIGHTS = {"trained": "best.pt", "baseline": "baseline.pt"}
CLASSES = {"RBC": "rbc", "WBC": "wbc", "Platelets": "plt"}
RAW_MIN = 0.10


class DetectionRequest(BaseModel):
    image_b64: str
    filename: str
    model: Literal["trained", "baseline"] = "trained"
    attempt: int = Field(ge=1, le=3, strict=True)


def decode_image(encoded: str) -> np.ndarray:
    try:
        data = base64.b64decode(encoded, validate=True)
        if data.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")):
            image = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
            if image is not None:
                return image
    except (binascii.Error, ValueError, cv2.error):
        pass
    raise HTTPException(422, "Invalid JPEG or PNG image")


class Detector:
    def __init__(self):
        import torch
        from ultralytics import YOLO

        root = Path(os.getenv("WEIGHTS_DIR", "/root/hw/results/train/weights"))
        config_path = root.parent / "train-config.json"
        config = json.loads(config_path.read_text()) if config_path.is_file() else {}
        self.imgsz = int(os.getenv("IMGSZ", config.get("image_size", 640)))
        self.threshold = float(os.getenv("CONF_THRESHOLD", config.get("conf_threshold", 0.25)))
        if self.imgsz <= 0 or not RAW_MIN <= self.threshold <= 0.90:
            raise ValueError("Expected IMGSZ > 0 and 0.10 <= CONF_THRESHOLD <= 0.90")

        # Each group sees only its own physical GPU, mapped to cuda:0.
        self.device = torch.device(os.getenv("DEVICE", "cuda:0"))
        self.models = {}
        for name, filename in WEIGHTS.items():
            path = root / filename
            if not path.is_file():
                raise FileNotFoundError(path)
            model = YOLO(str(path)).to(self.device)
            if set(model.names.values()) != set(CLASSES):
                raise ValueError(f"Unexpected classes in {path}: {model.names}")
            self.models[name] = model
            # Finish device initialization and warm up both checkpoints before readiness.
            self.predict(name, [np.zeros((self.imgsz, self.imgsz, 3), dtype=np.uint8)])

    def predict(self, name, images):
        start = perf_counter()
        # YOLO uses a strict > cutoff. Apply the inclusive cutoff before rounding below.
        results = self.models[name].predict(
            source=images, imgsz=self.imgsz, conf=RAW_MIN - 1e-6,
            device=self.device, max_det=30000, verbose=False, save=False,
        )
        responses = []
        for result in results:
            boxes = []
            answer = dict.fromkeys(CLASSES.values(), 0)
            # YOLO Results already use original-image xyxy, including for mixed sizes.
            for x1, y1, x2, y2, score, class_id in result.boxes.data.tolist():
                if score < RAW_MIN:
                    continue
                label = result.names[int(class_id)]
                score = round(score, 4)
                boxes.append({"cls": label, "conf": score, "xyxy": [x1, y1, x2, y2]})
                if score >= self.threshold:
                    answer[CLASSES[label]] += 1
            responses.append({
                "model": name,
                "raw": {"boxes": boxes, "conf_threshold": self.threshold, "imgsz": self.imgsz},
                "answer": answer,
                "batch_size": len(images),
            })
        if len(responses) != len(images):
            raise RuntimeError("Unexpected number of YOLO results")
        elapsed = round((perf_counter() - start) * 1000, 3)
        for response in responses:
            response["infer_ms"] = elapsed
        return responses


@dataclass
class Job:
    image: np.ndarray
    enqueued: float
    future: asyncio.Future


async def batch_worker(queue, model, detector, executor, max_batch, max_wait):
    loop = asyncio.get_running_loop()
    while True:
        first = await queue.get()
        batch = [first]
        deadline = first.enqueued + max_wait
        while len(batch) < max_batch:
            if not queue.empty():
                batch.append(queue.get_nowait())
                continue
            remaining = deadline - loop.time()
            if remaining <= 0:
                break
            try:
                batch.append(await asyncio.wait_for(queue.get(), remaining))
            except asyncio.TimeoutError:
                break

        batch = [job for job in batch if not job.future.done()]
        if not batch:
            continue
        try:
            responses = await loop.run_in_executor(
                executor, detector.predict, model, [job.image for job in batch]
            )
            for job, response in zip(batch, responses, strict=True):
                if not job.future.done():
                    job.future.set_result(response)
        except Exception:
            LOG.exception("Inference failed for %s batch", model)
            for job in batch:
                if not job.future.done():
                    job.future.set_exception(HTTPException(500, "Inference failed"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    max_batch = int(os.getenv("MAX_BATCH", "32"))
    max_wait = float(os.getenv("MAX_WAIT_MS", "5")) / 1000
    if max_batch < 1 or not math.isfinite(max_wait) or max_wait < 0:
        raise ValueError("Expected MAX_BATCH >= 1 and finite MAX_WAIT_MS >= 0")
    cv2.setNumThreads(1)
    # Separate queues prevent mixing weights. One GPU thread serializes both predictors.
    with ThreadPoolExecutor(max_workers=1) as executor:
        detector = await asyncio.get_running_loop().run_in_executor(executor, Detector)
        app.state.queues = {name: asyncio.Queue(maxsize=256) for name in WEIGHTS}
        workers = [
            asyncio.create_task(batch_worker(q, name, detector, executor, max_batch, max_wait))
            for name, q in app.state.queues.items()
        ]
        try:
            yield
        finally:
            for worker in workers:
                worker.cancel()
            await asyncio.gather(*workers, return_exceptions=True)


app = FastAPI(lifespan=lifespan)


@app.get("/healthz")
async def health():
    return {"status": "ok", "port": int(os.getenv("PORT", "8101"))}


@app.post("/v1/detect")
async def detect(request: Request, payload: DetectionRequest):
    image = await asyncio.to_thread(decode_image, payload.image_b64)
    loop = asyncio.get_running_loop()
    future = loop.create_future()
    await request.app.state.queues[payload.model].put(Job(image, loop.time(), future))
    return await future
