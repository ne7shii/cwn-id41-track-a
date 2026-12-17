"""Stateless filename-driven detector shared by both mock workers."""

import asyncio
import os
import re
from pathlib import PurePath
from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()
DELAY_MS = int(os.getenv("MOCK_DELAY_MS", "200"))
COUNTS = re.compile(r"^r(\d+)_w(\d+)_p(\d+)")
CLASSES = ("RBC", "WBC", "Platelets")


class DetectionRequest(BaseModel):
    image_b64: str
    filename: str
    model: Literal["trained", "baseline"] = "trained"
    attempt: int = Field(ge=1, le=3, strict=True)


@app.get("/healthz")
async def health():
    return {"status": "ok", "port": int(os.getenv("PORT", "8101"))}


@app.post("/v1/detect")
async def detect(request: DetectionRequest):
    await asyncio.sleep(DELAY_MS / 1000)
    name = request.filename
    if "poison" in name or ("fail2" in name and request.attempt <= 2):
        raise HTTPException(500, "Simulated detection failure")

    match = COUNTS.match(PurePath(name).stem)
    counts = tuple(map(int, match.groups())) if match else (12, 1, 1)
    # Bound allocations from untrusted numeric filename prefixes.
    if sum(counts) > 10000:
        raise HTTPException(422, "Too many mock boxes")

    boxes = []
    for label, count in zip(CLASSES, counts):
        for index in range(count + 1):
            x = len(boxes) % 20 * 32
            y = len(boxes) // 20 % 20 * 32
            boxes.append({
                "cls": label,
                "conf": 0.9 if index < count else 0.12,
                "xyxy": [x, y, x + 24, y + 24],
            })
    return {
        "model": request.model,
        "raw": {"boxes": boxes, "conf_threshold": 0.25, "imgsz": 640},
        "answer": dict(zip(("rbc", "wbc", "plt"), counts)),
        "infer_ms": DELAY_MS,
        "batch_size": 1,
    }
