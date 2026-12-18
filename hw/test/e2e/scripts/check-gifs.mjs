#!/usr/bin/env node
// ตรวจ GIF ทุก TC ตาม TEST-PLAN (EC-7) และเกณฑ์ D4: มีครบทุก TC · 10 fps · กว้าง 960 · ≤ 20 s · ≤ 3 MB · รวม ≤ 60 MB
// ใช้: node scripts/check-gifs.mjs  → พิมพ์สรุป + เขียน test/evidence/run/gif-check.json
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(HERE, '../../..');
const GIF_DIR = process.env.GIF_DIR ?? path.join(APP_DIR, 'evidence', 'gif');
const RUN_DIR = process.env.RUN_DIR ?? path.join(APP_DIR, 'test', 'evidence', 'run');
const PLAN = path.join(APP_DIR, 'test', 'TEST-PLAN.md');
const MAX_FILE = 3 * 1024 * 1024;
const MAX_TOTAL = Number(process.env.GIF_TOTAL_MB ?? 60) * 1024 * 1024;

export function planIds() {
  const t = fs.readFileSync(PLAN, 'utf8');
  return [...new Set([...t.matchAll(/^\| (TC-[A-Z0-9]+-\d+) /gm)].map((m) => m[1]))];
}

export function checkAll() {
  const ids = planIds();
  const out = [];
  let total = 0;
  for (const tc of ids) {
    const f = path.join(GIF_DIR, `${tc}.gif`);
    if (!fs.existsSync(f)) { out.push({ tc, exists: false, ok: false }); continue; }
    const bytes = fs.statSync(f).size;
    total += bytes;
    const pr = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,avg_frame_rate,nb_frames:format=duration', '-of', 'json', f]).toString());
    const s = pr.streams[0];
    const dur = parseFloat(pr.format.duration);
    const fps = s.r_frame_rate;
    const ok = s.width === 960 && fps === '10/1' && dur <= 20 && bytes <= MAX_FILE;
    out.push({ tc, exists: true, file: path.relative(APP_DIR, f), bytes, width: s.width, height: s.height, fps, frames: Number(s.nb_frames) || null, seconds: +dur.toFixed(2), ok });
  }
  const extra = fs.existsSync(GIF_DIR) ? fs.readdirSync(GIF_DIR).filter((f) => f.endsWith('.gif') && !ids.includes(f.replace(/\.gif$/, ''))) : [];
  const summary = {
    planTCs: ids.length,
    gifs: out.filter((o) => o.exists).length,
    allOk: out.filter((o) => o.ok).length,
    missing: out.filter((o) => !o.exists).map((o) => o.tc),
    bad: out.filter((o) => o.exists && !o.ok).map((o) => o.tc),
    extraFiles: extra,
    totalBytes: total,
    totalMB: +(total / 1024 / 1024).toFixed(2),
    totalOk: total <= MAX_TOTAL,
    maxBytes: Math.max(0, ...out.filter((o) => o.exists).map((o) => o.bytes)),
    maxSeconds: Math.max(0, ...out.filter((o) => o.exists).map((o) => o.seconds)),
  };
  return { summary, files: out };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = checkAll();
  fs.mkdirSync(RUN_DIR, { recursive: true });
  fs.writeFileSync(path.join(RUN_DIR, 'gif-check.json'), JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r.summary, null, 1));
  process.exit(r.summary.missing.length || r.summary.bad.length || !r.summary.totalOk ? 1 : 0);
}
