// BUG_MODE: รัน rules.ts ในโปรเซสลูกทั้ง 2 โหมด (ผ่านเสมอไม่ว่าโปรเซสแม่ตั้ง BUG_MODE อะไร)
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { RULE_CASES, BUG_ROWS, countsFromName, libUrl } from "./cases.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(here, "../..");

function runChild(bugMode) {
  const script = `
    const r = await import(${JSON.stringify(libUrl("rules"))});
    const rows = JSON.parse(process.argv[1]);
    console.log(JSON.stringify({
      statuses: rows.map((c) => r.statusOf(c)),
      URGENT_MAX: r.URGENT_MAX, WBC_ALERT_MIN: r.WBC_ALERT_MIN, RBC_ALERT_BELOW: r.RBC_ALERT_BELOW,
    }));`;
  const rows = RULE_CASES.map(([, f]) => countsFromName(f));
  const flags = process.execArgv.filter((a) => a.includes("strip-types") || a.includes("transform-types"));
  const out = execFileSync(
    process.execPath,
    [...flags, "--no-warnings", "--input-type=module", "-e", script, JSON.stringify(rows)],
    { env: { ...process.env, BUG_MODE: bugMode }, encoding: "utf8" },
  );
  return JSON.parse(out.trim().split("\n").pop());
}

test("BUG_MODE=0: ทุกแถว TEST-DATA §2 ถูก · URGENT_MAX = 5", () => {
  const r = runChild("0");
  RULE_CASES.forEach(([id, , exp], i) => assert.equal(r.statuses[i], exp, id));
  assert.equal(r.URGENT_MAX, 5);
  assert.equal(r.WBC_ALERT_MIN, 3);
  assert.equal(r.RBC_ALERT_BELOW, 5);
});

test("BUG_MODE=1: ผิดเฉพาะ r11_w2_p1 · r5_w1_p1 · URGENT_MAX = 6", () => {
  const r = runChild("1");
  const wrong = new Set();
  RULE_CASES.forEach(([id, file, exp], i) => {
    const key = countsFromName(file).key;
    if (key in BUG_ROWS) {
      assert.equal(r.statuses[i], BUG_ROWS[key], `${id} ควรผิดเป็น ${BUG_ROWS[key]}`);
      wrong.add(key);
    } else {
      assert.equal(r.statuses[i], exp, `${id} ต้องยังถูก`);
    }
  });
  assert.deepEqual([...wrong].sort(), Object.keys(BUG_ROWS).sort());
  assert.equal(r.URGENT_MAX, 6);
});

test("BUG_MODE ค่าอื่นที่ไม่ใช่ \"1\" = ปกติ", () => {
  for (const v of ["", "true", "2"]) assert.equal(runChild(v).URGENT_MAX, 5, `BUG_MODE=${v}`);
});

test("อ่าน BUG_MODE ที่ web/lib/rules.ts ไฟล์เดียว", () => {
  const skip = new Set(["node_modules", ".next", "test", ".git"]);
  const hits = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      if (skip.has(n) || n.startsWith(".tmp")) continue;
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(c|m)?(t|j)sx?$/.test(n) && readFileSync(p, "utf8").includes("BUG_MODE")) {
        hits.push(path.relative(webDir, p));
      }
    }
  };
  walk(webDir);
  assert.deepEqual(hits, ["lib/rules.ts"]);
  const src = readFileSync(path.join(webDir, "lib/rules.ts"), "utf8");
  assert.equal(src.match(/process\.env\.BUG_MODE/g)?.length, 1);
  assert.match(src, /const BUG = process\.env\.BUG_MODE === "1";/);
});
