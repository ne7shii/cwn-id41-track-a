#!/usr/bin/env node
// สร้างตารางผลรายข้อ (Markdown) จากผลดิบ Playwright JSON + gif-check.json
// ใช้: node scripts/make-report.mjs [results.json]  → test/evidence/run/results-table.md + results-summary.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkAll, planIds } from './check-gifs.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(HERE, '../../..');
const RUN_DIR = process.env.RUN_DIR ?? path.join(APP_DIR, 'test', 'evidence', 'run');
const resultsFile = path.resolve(process.argv[2] ?? path.join(RUN_DIR, 'results.json'));

const MIN20 = ['TC-R1-1', 'TC-R1-2', 'TC-R1-3', 'TC-R1-4', 'TC-R2-1', 'TC-R2-2', 'TC-R2-3', 'TC-R3-1', 'TC-R3-2', 'TC-R3-3', 'TC-R3-4', 'TC-R3-5', 'TC-R3-6', 'TC-R4-1', 'TC-R4-2', 'TC-R4-3', 'TC-R4-4', 'TC-R4-5', 'TC-PRI-1', 'TC-MOCK-1'];
const P2 = ['TC-R4-6', 'TC-G7-1', 'TC-G7-2', 'TC-G7-3', 'TC-G7-4', 'TC-MOCK-2', 'TC-MOCK-3', 'TC-ANS-1', 'TC-FO-2', 'TC-STAMP-1', 'TC-API-2', 'TC-API-3', 'TC-NGX-1'];
const isGpu = (tc) => tc.startsWith('TC-GPU-');
const prio = (tc) => (isGpu(tc) ? 'P3' : P2.includes(tc) ? 'P2' : 'P1');
const isG = (tc) => /^TC-G(1|2|3|4|5|6|7|8|9|10|11|12)-\d+$/.test(tc) || tc === 'TC-PRI-1';

function collect(json) {
  const out = new Map();
  const walk = (s) => {
    for (const sp of s.specs ?? []) {
      const tc = (sp.title.match(/^(TC-[A-Z0-9]+-\d+)/) || [])[1];
      if (!tc) continue;
      const t = sp.tests[0];
      const r = t.results[t.results.length - 1] ?? {};
      let checks = [];
      const a = (r.attachments ?? []).find((x) => x.name === 'checks.json');
      if (a?.body) { try { checks = JSON.parse(Buffer.from(a.body, 'base64').toString('utf8')); } catch { checks = []; } }
      out.set(tc, {
        tc, title: sp.title, file: sp.file, status: r.status ?? 'missing', duration: r.duration ?? 0, retry: r.retry ?? 0,
        startTime: r.startTime, errors: (r.errors ?? []).map((e) => (e.message ?? '').replace(/\u001b\[[0-9;]*m/g, '')),
        checks, notes: (t.annotations ?? r.annotations ?? []).filter((x) => x.type === 'note').map((x) => x.description),
      });
    }
    for (const c of s.suites ?? []) walk(c);
  };
  for (const s of json.suites ?? []) walk(s);
  return out;
}

const json = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));
const res = collect(json);
const gifs = checkAll();
const gmap = new Map(gifs.files.map((g) => [g.tc, g]));
const ids = planIds();
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const mkHead = ['| # | TC | P | ผล | เวลา (s) | GIF | ขนาด GIF (KB) · ยาว (s) | ข้อที่ไม่ตรง (ผลที่คาด ↔ ผลจริง) |', '|---|---|---|---|---|---|---|---|'];
const rows = [];
for (const tc of ids) {
  const r = res.get(tc);
  const g = gmap.get(tc);
  const st = !r ? 'ไม่ได้รัน' : r.status === 'passed' ? 'ผ่าน' : isGpu(tc) && r.checks.some((c) => /รอตรวจ-GPU/.test(c.actual)) ? 'ไม่ผ่าน (รอตรวจ-GPU)' : 'ไม่ผ่าน';
  const bad = r ? r.checks.filter((c) => c.pass === false).map((c) => `${c.label}: คาด ${c.expected} ↔ จริง ${c.actual}`) : [];
  const err = r && r.status !== 'passed' && bad.length === 0 ? (r.errors[0] ?? '').split('\n')[0].slice(0, 160) : '';
  const detail = isGpu(tc) && st.includes('รอตรวจ') ? `ขาดไฟล์: ${r.checks.filter((c) => c.pass === false).map((c) => c.label.replace(/^ไฟล์ /, '').replace(/ \(หรือ \.gz\)$/, '')).join(', ')}` : [...bad, err].filter(Boolean).join(' ; ').slice(0, 400);
  rows.push({ tc, prio: prio(tc), status: r?.status ?? 'missing', st, seconds: r ? +(r.duration / 1000).toFixed(1) : null, gif: g?.exists ? `evidence/gif/${tc}.gif` : null, gifKB: g?.bytes ? Math.round(g.bytes / 1024) : null, gifSec: g?.seconds ?? null, detail, notes: r?.notes ?? [] });
}
const table = (prefix) => {
  const out = [...mkHead];
  let n = 0;
  for (const x of rows) out.push(`| ${++n} | ${x.tc} | ${x.prio} | ${x.st === 'ผ่าน' ? '✅ ผ่าน' : '❌ ' + x.st} | ${x.seconds ?? '—'} | ${x.gif ? `[${x.tc}.gif](${prefix}${x.tc}.gif)` : '—'} | ${x.gif ? `${x.gifKB} · ${x.gifSec}` : '—'} | ${esc(x.detail) || '—'} |`);
  return out.join('\n') + '\n';
};
const pass = (f) => rows.filter((r) => f(r.tc) && r.status === 'passed').length;
const cnt = (f) => rows.filter((r) => f(r.tc)).length;
const summary = {
  resultsFile: path.relative(APP_DIR, resultsFile),
  startTime: json.stats?.startTime, durationSec: json.stats ? +(json.stats.duration / 1000).toFixed(1) : null,
  total: rows.length, passed: pass(() => true), failed: rows.filter((r) => r.status !== 'passed').length,
  EC1: `${pass((t) => MIN20.includes(t))}/${cnt((t) => MIN20.includes(t))}`,
  EC2: `${pass(isG)}/${cnt(isG)}`,
  EC3_all: `${pass(() => true)}/${rows.length}`,
  EC3_P1: `${pass((t) => prio(t) === 'P1')}/${cnt((t) => prio(t) === 'P1')}`,
  mock96: `${pass((t) => !isGpu(t))}/${cnt((t) => !isGpu(t))}`,
  gpu: `${pass(isGpu)}/${cnt(isGpu)}`,
  gif: gifs.summary,
  failedList: rows.filter((r) => r.status !== 'passed').map((r) => ({ tc: r.tc, st: r.st, detail: r.detail })),
};
fs.writeFileSync(path.join(RUN_DIR, 'results-table.md'), table('../../../evidence/gif/'));
// ฝังตารางลง test/TEST-REPORT.md ระหว่าง marker (ถ้ามี) · ลิงก์ GIF สัมพัทธ์จาก test/
const REPORT = path.join(APP_DIR, 'test', 'TEST-REPORT.md');
if (fs.existsSync(REPORT)) {
  const t = fs.readFileSync(REPORT, 'utf8');
  const re = /(<!-- RESULTS-TABLE:BEGIN -->\n)[\s\S]*?(<!-- RESULTS-TABLE:END -->)/;
  if (re.test(t)) fs.writeFileSync(REPORT, t.replace(re, (_, a, b) => a + table('../evidence/gif/') + b));
}
fs.writeFileSync(path.join(RUN_DIR, 'results-summary.json'), JSON.stringify({ summary, rows }, null, 1));
fs.writeFileSync(path.join(RUN_DIR, 'gif-check.json'), JSON.stringify(gifs, null, 1));
console.log(JSON.stringify(summary, null, 1));
