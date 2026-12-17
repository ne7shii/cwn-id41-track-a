// รายงาน G9 · G10 · G11 ตาม TEST-DATA §3.1 และ REQUIREMENTS BR-G9..G11
import { test } from "node:test";
import assert from "node:assert/strict";
import { libUrl } from "./cases.mjs";

const R = await import(libUrl("report"));

// [รหัส, ok, warn, alert, invalid, error, data-ok-rate, data-alert, data-total]
const CASES = [
  ["TD-G10-1", 51, 22, 0, 0, 0, "69.9", "red", 73],
  ["TD-G10-2", 7, 0, 3, 0, 0, "70.0", "none", 10],
  ["TD-G10-3", 47, 20, 0, 0, 0, "70.1", "none", 67],
  ["TD-G9-1", 7, 0, 3, 5, 2, "70.0", "none", 17],
  ["TD-G9-2", 0, 0, 0, 3, 0, "NA", "none", 3],
  ["TD-G9-3", 7, 9, 0, 0, 0, "43.8", "red", 16],
  ["TD-G9-4", 8, 0, 2, 0, 0, "80.0", "none", 10],
  ["TD-G9-5", 52, 21, 0, 0, 0, "71.2", "none", 73],
];

const statusList = (ok, warn, alert, invalid, error) => [
  ...Array(ok).fill("OK"), ...Array(warn).fill("WARN"), ...Array(alert).fill("ALERT"),
  ...Array(invalid).fill("INVALID"), ...Array(error).fill("ERROR"),
];

for (const [id, ok, warn, alert, invalid, error, rate, color, total] of CASES) {
  test(`${id} → ok_rate ${rate} · ${color} · total ${total}`, () => {
    const items = statusList(ok, warn, alert, invalid, error).map((status) => ({ unit: "U1", status }));
    // รายการที่ยังไม่เสร็จไม่นับ
    items.push({ unit: "U1", status: "QUEUED" }, { unit: "U1", status: "PROCESSING" });
    const [row] = R.buildReport("2026-12-18", items, ["U1"]);
    assert.deepEqual(
      { ok: row.ok, warn: row.warn, alert: row.alert, invalid: row.invalid, error: row.error },
      { ok, warn, alert, invalid, error },
    );
    assert.equal(row.total, total);
    assert.equal(row.okRate.text, rate);
    assert.equal(row.okRate.red ? "red" : "none", color);
  });
}

test("TD-G11-1: CSV หัวคอลัมน์ + U1 + U2 (ว่าง)", () => {
  const items = statusList(7, 0, 3, 5, 2).map((status) => ({ unit: "U1", status }));
  const date = "2026-12-18";
  const csv = R.toCsv(R.buildReport(date, items, ["U1", "U2"]));
  assert.equal(
    csv,
    "date,unit,total,ok,warn,alert,invalid,error,ok_rate\n" +
      "2026-12-18,U1,17,7,0,3,5,2,70.0\n" +
      "2026-12-18,U2,0,0,0,0,0,0,NA\n",
  );
});

test("BR-G9 การปัดครึ่งขึ้นด้วยจำนวนเต็ม", () => {
  assert.equal(R.okRate(1, 15, 0).text, "6.3");   // 6.25
  assert.equal(R.okRate(7, 9, 0).text, "43.8");   // 43.75
  assert.equal(R.okRate(2, 1, 0).text, "66.7");   // 66.666…
  assert.equal(R.okRate(1, 2, 0).text, "33.3");   // 33.333…
  assert.equal(R.okRate(0, 0, 0).text, "NA");
  assert.equal(R.okRate(0, 0, 0).r10, null);
  assert.equal(R.okRate(5, 0, 0).text, "100.0");
  assert.equal(R.okRate(0, 3, 1).text, "0.0");
});

test("สูตร r10 = floor((2000·ok + d) / (2d)) ตรงกับการปัดครึ่งขึ้นจริงทุก ok/d ≤ 200", () => {
  for (let d = 1; d <= 200; d++) {
    for (let ok = 0; ok <= d; ok++) {
      const r = R.okRate(ok, d - ok, 0);
      assert.equal(r.r10, Math.floor((2000 * ok + d) / (2 * d)));
      // เทียบด้วย BigInt: ปัดครึ่งขึ้นของ 1000·ok/d
      const num = 1000n * BigInt(ok), den = BigInt(d);
      const expect = Number((2n * num + den) / (2n * den));
      assert.equal(r.r10, expect, `${ok}/${d}`);
      assert.equal(r.red, r.r10 < 700);
    }
  }
});

test("BR-G10 ขอบสีแดง", () => {
  assert.equal(R.okRate(51, 22, 0).red, true);   // 69.9
  assert.equal(R.okRate(7, 0, 3).red, false);    // 70.0
  assert.equal(R.okRate(47, 20, 0).red, false);  // 70.1
  assert.equal(R.okRate(0, 0, 0).red, false);    // NA
});

test("BR-G9 วันตาม Asia/Bangkok", () => {
  assert.equal(R.bangkokDate(new Date("2026-12-18T16:59:59Z")), "2026-12-18");
  assert.equal(R.bangkokDate(new Date("2026-12-18T17:00:00Z")), "2026-12-19");
  const { start, end } = R.bangkokDayRange("2026-12-19");
  assert.equal(start.toISOString(), "2026-12-18T17:00:00.000Z");
  assert.equal(end.toISOString(), "2026-12-19T17:00:00.000Z");
  assert.throws(() => R.bangkokDayRange("19/12/2026"));
});

test("หน่วยที่ไม่อยู่ใน units ต่อท้ายเรียงชื่อ · CSV escape", () => {
  const rows = R.buildReport("2026-12-18", [{ unit: "U3", status: "OK" }, { unit: "A,1", status: "WARN" }], ["U1"]);
  assert.deepEqual(rows.map((r) => r.unit), ["U1", "A,1", "U3"]);
  assert.equal(R.csvLine(rows[1]), '2026-12-18,"A,1",1,0,1,0,0,0,0.0');
});
