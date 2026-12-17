// นับ answer จาก raw.boxes · conf >= conf_threshold · ยึดชื่อคลาส (TD-ANS-1)
import { test } from "node:test";
import assert from "node:assert/strict";
import { mockBoxes, libUrl } from "./cases.mjs";

const { countAnswer, tryCountAnswer, classKey, DEFAULT_CONF_THRESHOLD } = await import(libUrl("answer"));
const { statusOf } = await import(libUrl("rules"));

test("TD-ANS-1: r11_w1_p1 มี 16 กรอบ (13 + หลอก 3) → นับ 11·1·1 → OK", () => {
  const raw = mockBoxes({ rbc: 11, wbc: 1, plt: 1 });
  assert.equal(raw.boxes.length, 16);
  const a = countAnswer(raw);
  assert.deepEqual(a, { rbc: 11, wbc: 1, plt: 1 });
  assert.equal(statusOf(a), "OK");
});

test("conf เท่ากับ threshold นับ · ต่ำกว่าไม่นับ", () => {
  const raw = {
    conf_threshold: 0.25,
    boxes: [
      { cls: "RBC", conf: 0.25 },
      { cls: "RBC", conf: 0.2499 },
      { cls: "WBC", conf: 0.2501 },
      { cls: "Platelets", conf: 0.1 },
    ],
  };
  assert.deepEqual(countAnswer(raw), { rbc: 1, wbc: 1, plt: 0 });
});

test("ใช้ raw.conf_threshold · ไม่มี → 0.25 · ส่ง threshold เองได้", () => {
  const boxes = [{ cls: "RBC", conf: 0.3 }, { cls: "RBC", conf: 0.5 }, { cls: "RBC", conf: 0.2 }];
  assert.equal(DEFAULT_CONF_THRESHOLD, 0.25);
  assert.equal(countAnswer({ boxes }).rbc, 2);
  assert.equal(countAnswer({ boxes, conf_threshold: 0.4 }).rbc, 1);
  assert.equal(countAnswer({ boxes, conf_threshold: 0.4 }, 0.1).rbc, 3);
});

test("ยึดชื่อคลาส ไม่ยึดเลขคลาส · ไม่สนตัวพิมพ์ · คลาสอื่นไม่นับ", () => {
  assert.equal(classKey("RBC"), "rbc");
  assert.equal(classKey("WBC"), "wbc");
  assert.equal(classKey("Platelets"), "plt");
  assert.equal(classKey("platelets"), "plt");
  assert.equal(classKey(2), null);
  assert.equal(classKey("cells"), null);
  const raw = { boxes: [{ cls: "cells", conf: 0.9 }, { cls: 0, conf: 0.9 }, { cls: "wbc", conf: 0.9 }] };
  assert.deepEqual(countAnswer(raw), { rbc: 0, wbc: 1, plt: 0 });
});

test("ไม่ใช้ answer ของ upstream", () => {
  const raw = { boxes: [{ cls: "RBC", conf: 0.9 }], answer: { rbc: 99, wbc: 9, plt: 9 } };
  assert.deepEqual(countAnswer(raw), { rbc: 1, wbc: 0, plt: 0 });
});

test("ไม่มีกรอบ → 0·0·0 → INVALID (R4)", () => {
  const a = countAnswer({ boxes: [], conf_threshold: 0.25 });
  assert.deepEqual(a, { rbc: 0, wbc: 0, plt: 0 });
  assert.equal(statusOf(a), "INVALID");
});

test("raw ผิดรูปแบบ → throw / tryCountAnswer คืน null", () => {
  for (const bad of [null, undefined, {}, { boxes: "x" }, 5]) {
    assert.throws(() => countAnswer(bad));
    assert.equal(tryCountAnswer(bad), null);
  }
  assert.deepEqual(countAnswer({ boxes: [null, { cls: "RBC", conf: "x" }, { cls: "RBC", conf: "0.9" }] }),
    { rbc: 1, wbc: 0, plt: 0 });
});
