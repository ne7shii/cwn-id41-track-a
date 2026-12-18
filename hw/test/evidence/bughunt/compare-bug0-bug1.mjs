#!/usr/bin/env node
// D06 · เทียบผลรายข้อ BUG_MODE=0 (test/evidence/run/results.json · D05) กับ BUG_MODE=1 (results-bug1.json)
// + รอบรันซ้ำ results-bug1-rerun.json (เฉพาะข้อที่ล้มด้วยสาเหตุจากการตั้งค่ารัน ไม่ใช่จากเว็บ)
// ใช้: node test/evidence/bughunt/compare-bug0-bug1.mjs  → compare-bug0-bug1.json
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUN = path.resolve(HERE, '../run');
const strip = (s) => String(s ?? '').replace(/\x1b\[[0-9;]*m/g, '');

function load(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const m = new Map();
  const walk = (s) => {
    for (const sp of s.specs ?? []) {
      const tc = (sp.title.match(/^(TC-[A-Z0-9]+-\d+)/) || [])[1];
      const r = sp.tests[0].results.at(-1);
      const msg = strip((r?.errors ?? []).map((e) => e.message).join(' | '));
      const lines = msg.split('\n').filter((l) => /^\+\s+"/.test(l)).map((l) => l.replace(/^\+\s+"|",?$/g, ''));
      m.set(tc, { title: sp.title, status: r?.status, durationSec: +((r?.duration ?? 0) / 1000).toFixed(1), mismatches: lines.length ? lines : (msg ? [msg.split('\n')[0]] : []) });
    }
    (s.suites ?? []).forEach(walk);
  };
  j.suites.forEach(walk);
  return { stats: j.stats, map: m };
}

function gifInfo(dir, tc) {
  const f = path.join(dir, `${tc}.gif`);
  if (!fs.existsSync(f)) return null;
  let sec = null;
  try { sec = +(+execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim()).toFixed(1); } catch { /* ignore */ }
  return { file: path.relative(path.resolve(HERE, '../../..'), f), kb: Math.round(fs.statSync(f).size / 1024), sec };
}

const A = load(path.join(RUN, 'results.json'));
const B = load(path.join(HERE, 'results-bug1.json'));
const R = fs.existsSync(path.join(HERE, 'results-bug1-rerun.json')) ? load(path.join(HERE, 'results-bug1-rerun.json')) : { map: new Map() };

const ids = [...new Set([...A.map.keys(), ...B.map.keys()])];
const rows = ids.map((tc) => {
  const a = A.map.get(tc); const b = B.map.get(tc); const r = R.map.get(tc);
  const bugFinal = r ? r.status : b?.status;
  return {
    tc, bug0: a?.status, bug1: b?.status, bug1Rerun: r?.status ?? null, bug1Final: bugFinal,
    passBug0FailBug1: a?.status === 'passed' && bugFinal !== 'passed',
    mismatches: b?.status !== 'passed' ? b?.mismatches : [],
    rerunNote: r ? 'รันซ้ำเดี่ยว (results-bug1-rerun.json)' : null,
    gif: b?.status !== 'passed' ? gifInfo(path.join(HERE, 'gif'), tc) : null,
    gifRerun: r ? gifInfo(path.join(HERE, 'gif-rerun'), tc) : null,
  };
});
const count = (k, v) => rows.filter((x) => x[k] === v).length;
const out = {
  generatedAt: new Date().toISOString(),
  bug0: { file: 'test/evidence/run/results.json', passed: count('bug0', 'passed'), failed: rows.length - count('bug0', 'passed') },
  bug1: { file: 'test/evidence/bughunt/results-bug1.json', passed: count('bug1', 'passed'), failed: rows.length - count('bug1', 'passed'), durationSec: +((B.stats?.duration ?? 0) / 1000).toFixed(1), startTime: B.stats?.startTime },
  bug1Rerun: { file: 'test/evidence/bughunt/results-bug1-rerun.json', tcs: [...R.map.keys()], passed: [...R.map.values()].filter((x) => x.status === 'passed').length },
  failBoth: rows.filter((x) => x.bug0 !== 'passed' && x.bug1Final !== 'passed').map((x) => x.tc),
  failBug1FirstRunOnly: rows.filter((x) => x.bug0 === 'passed' && x.bug1 !== 'passed' && x.bug1Final === 'passed').map((x) => x.tc),
  passBug0FailBug1: rows.filter((x) => x.passBug0FailBug1).map((x) => x.tc),
  rows: rows.filter((x) => x.bug1 !== 'passed' || x.bug0 !== 'passed'),
};
fs.writeFileSync(path.join(HERE, 'compare-bug0-bug1.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ bug0: out.bug0, bug1: out.bug1, rerun: out.bug1Rerun, passBug0FailBug1: out.passBug0FailBug1, failBug1FirstRunOnly: out.failBug1FirstRunOnly, failBoth: out.failBoth }, null, 1));
for (const r of out.rows) console.log(r.tc, r.bug0, r.bug1, r.bug1Rerun ?? '', r.gif ? `${r.gif.kb}KB ${r.gif.sec}s` : 'NOGIF');
