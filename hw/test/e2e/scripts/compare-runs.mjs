#!/usr/bin/env node
// EC-8: เทียบผลรายข้อของ 2 รอบ (ผลครั้งแรก retry=0 ของแต่ละรอบ) + นับข้อที่ผ่านเฉพาะเมื่อ retry=1
// ใช้: node scripts/compare-runs.mjs <results-A.json> <results-B.json>  → test/evidence/run/stability.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUN_DIR = path.resolve(HERE, '../../evidence/run');
const [a = path.join(RUN_DIR, 'results.json'), b = path.join(RUN_DIR, 'results-stability.json')] = process.argv.slice(2);

function load(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const m = new Map();
  const walk = (s) => {
    for (const sp of s.specs ?? []) {
      const tc = (sp.title.match(/^(TC-[A-Z0-9]+-\d+)/) || [])[1];
      const rs = sp.tests[0].results;
      m.set(tc, { first: rs[0]?.status, final: rs[rs.length - 1]?.status, attempts: rs.length });
    }
    (s.suites ?? []).forEach(walk);
  };
  j.suites.forEach(walk);
  return m;
}
const A = load(a);
const B = load(b);
const ids = [...new Set([...A.keys(), ...B.keys()])];
const diff = ids.filter((t) => A.get(t)?.first !== B.get(t)?.first);
const passOnRetry = ids.filter((t) => B.get(t)?.first !== 'passed' && B.get(t)?.final === 'passed');
const out = {
  runA: path.basename(a), runB: path.basename(b), total: ids.length,
  sameFirstAttempt: ids.length - diff.length, agreementPct: +(((ids.length - diff.length) / ids.length) * 100).toFixed(1),
  differ: diff.map((t) => ({ tc: t, A: A.get(t)?.first, B: B.get(t)?.first })),
  passOnlyOnRetry: passOnRetry,
};
fs.writeFileSync(path.join(RUN_DIR, 'stability.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
