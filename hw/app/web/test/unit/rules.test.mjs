// R1–R4 · G7 ตาม TEST-DATA §2 — ผ่านทุกแถวเมื่อ BUG_MODE=0
// เมื่อรันด้วย BUG_MODE=1 จะผิดเฉพาะแถว r11_w2_p1 (TD-R1-2, TD-MOCK-2) และ r5_w1_p1 (TD-R3-2)
import { test } from "node:test";
import assert from "node:assert/strict";
import { RULE_CASES, countsFromName, mockBoxes, libUrl } from "./cases.mjs";

const rules = await import(libUrl("rules"));
const { countAnswer } = await import(libUrl("answer"));

for (const [id, file, expected] of RULE_CASES) {
  test(`${id} ${file} → ${expected}`, () => {
    const c = countsFromName(file);
    // ผ่านเส้นทางจริง: raw.boxes (มีกรอบหลอก) → countAnswer → statusOf
    const ans = countAnswer(mockBoxes(c));
    assert.deepEqual(ans, { rbc: c.rbc, wbc: c.wbc, plt: c.plt });
    assert.equal(rules.statusOf(ans), expected);
  });
}

test("G7 maxStatus: INVALID > ALERT > WARN > OK", () => {
  assert.equal(rules.maxStatus(), "OK");
  assert.equal(rules.maxStatus("WARN", "OK"), "WARN");
  assert.equal(rules.maxStatus("WARN", "ALERT", "OK"), "ALERT");
  assert.equal(rules.maxStatus("ALERT", "INVALID"), "INVALID");
  assert.equal(rules.maxStatus("INVALID", "OK"), "INVALID");
});

test("isStatus / STATUSES", () => {
  assert.deepEqual([...rules.STATUSES], ["OK", "WARN", "ALERT", "INVALID"]);
  for (const s of rules.STATUSES) assert.ok(rules.isStatus(s));
  for (const s of ["ERROR", "QUEUED", "ok", "", null, 3, "toString"]) assert.ok(!rules.isStatus(s));
});

test("ตัวอย่างคำนวณมือ problem.md §6", () => {
  assert.equal(rules.statusOf({ rbc: 12, wbc: 1, plt: 1 }), "OK");
  // ภาพ 2 (เฉลย 9·2·0 → WARN) เป็นค่าขอบ R1 เดียวกับ TD-R1-2 จึงไม่ทดสอบซ้ำที่นี่
  assert.equal(rules.statusOf({ rbc: 8, wbc: 1, plt: 0 }), "OK");
  assert.equal(rules.statusOf({ rbc: 6, wbc: 1, plt: 4 }), "WARN");
  assert.equal(rules.statusOf({ rbc: 7, wbc: 1, plt: 3 }), "WARN");
  assert.equal(rules.statusOf({ rbc: 15, wbc: 1, plt: 2 }), "OK");
  assert.equal(rules.statusOf({ rbc: 15, wbc: 1, plt: 4 }), "WARN");
});
