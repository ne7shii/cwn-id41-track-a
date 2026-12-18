#!/usr/bin/env node
// แปลงวิดีโอราย TC (VIDEO_DIR/TC-*.webm) → evidence/gif/TC-<รหัส>.gif ด้วย ffmpeg
// เกณฑ์: 10 fps · กว้าง 960 px · ≤ 20 วินาที · ≤ 3 MB ต่อไฟล์
// - วิดีโอยาวเกิน 20 วินาที → เร่งความเร็ว (time-lapse) ให้เหลือ ≤ 19.5 วินาที (ยังเห็นการกระทำและผลครบ)
// - ตัดเฟรมซ้ำ (mpdecimate) แล้วเติมกลับเป็น 10 fps คงที่ · palette 64 สี ไม่ dither
// - ไฟล์ใหญ่เกิน 3 MB → ลดจำนวนสี 48 → 32 → ถ้ายังเกิน ตัดความยาวเหลือ 12 วินาทีท้าย (มีตารางผล) · ไม่ข้าม
// ใช้: node scripts/make-gifs.mjs [--since <ISO>] [TC-...]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(HERE, '../../..');
const E2E_TMP = process.env.E2E_TMP ?? path.join(APP_DIR, '.tmp-D05');
const VIDEO_DIR = process.env.VIDEO_DIR ?? path.join(E2E_TMP, 'videos');
const GIF_DIR = process.env.GIF_DIR ?? path.join(APP_DIR, 'evidence', 'gif');
const MAX_BYTES = 3 * 1024 * 1024;
const MAX_SEC = 20;

function probeDuration(file) {
  try {
    const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim();
    const d = parseFloat(out);
    if (Number.isFinite(d) && d > 0) return d;
  } catch { /* ไม่มี duration ใน header */ }
  // webm ของ Playwright บางไฟล์ไม่มี duration → ถอดทั้งไฟล์แล้วอ่าน time= สุดท้าย
  let log = '';
  try { log = execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "${file}" -f null - 2>&1`]).toString(); } catch (e) { log = String(e.stdout ?? ''); }
  const m = [...log.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].pop();
  return m ? +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]) : 0;
}

function encode(src, dst, { speed, colors, dither, trimTail }) {
  // mpdecimate: ตัดเฟรมที่แทบไม่ต่าง (สัญญาณรบกวนของ VP8) แล้ว fps=10 เติมเฟรมซ้ำให้เวลาเท่าเดิม → GIF เล็กลงมาก
  const pre = ['mpdecimate'];
  if (speed > 1.001) pre.push(`setpts=PTS/${speed.toFixed(4)}`);
  pre.push('fps=10', 'scale=960:-2:flags=lanczos');
  const vf = `${pre.join(',')},split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=full[p];[b][p]paletteuse=dither=${dither}:diff_mode=rectangle`;
  const args = ['-loglevel', 'error', '-y'];
  if (trimTail) args.push('-sseof', `-${trimTail}`);
  args.push('-i', src, '-filter_complex', vf, '-t', String(MAX_SEC - 0.2), '-loop', '0', dst);
  execFileSync('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  return fs.statSync(dst).size;
}

export function makeGif(tc) {
  const src = path.join(VIDEO_DIR, `${tc}.webm`);
  const dst = path.join(GIF_DIR, `${tc}.gif`);
  fs.mkdirSync(GIF_DIR, { recursive: true });
  const dur = probeDuration(src);
  const speed = dur > 19.5 ? dur / 19.5 : 1;
  const levels = [
    { colors: 64, dither: 'none' },
    { colors: 48, dither: 'none' },
    { colors: 32, dither: 'none' },
  ];
  let size = 0;
  let used = null;
  for (const l of levels) {
    size = encode(src, dst, { speed, ...l });
    used = { ...l, speed: +speed.toFixed(3) };
    if (size <= MAX_BYTES) break;
  }
  if (size > MAX_BYTES) {
    // ลดความยาว: เก็บ 12 วินาทีท้ายของวิดีโอ (ช่วงผลที่คาด + ตารางผล) ที่ความเร็วจริง
    size = encode(src, dst, { speed: 1, colors: 32, dither: 'none', trimTail: 12 });
    used = { colors: 32, dither: 'none', speed: 1, trimTail: 12 };
  }
  return { tc, srcSeconds: +dur.toFixed(2), bytes: size, ...used };
}

export function makeAll({ since, only } = {}) {
  if (!fs.existsSync(VIDEO_DIR)) return [];
  const metas = fs
    .readdirSync(VIDEO_DIR)
    .filter((f) => /^TC-.*\.json$/.test(f))
    .map((f) => JSON.parse(fs.readFileSync(path.join(VIDEO_DIR, f), 'utf8')))
    .filter((m) => fs.existsSync(path.join(VIDEO_DIR, `${m.tc}.webm`)))
    .filter((m) => !since || m.at >= since)
    .filter((m) => !only?.length || only.includes(m.tc));
  const out = [];
  for (const m of metas) {
    try { out.push(makeGif(m.tc)); } catch (e) { out.push({ tc: m.tc, error: String(e.message ?? e).slice(0, 300) }); }
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const si = args.indexOf('--since');
  const since = si >= 0 ? args[si + 1] : undefined;
  const only = args.filter((a, i) => /^TC-/.test(a) && args[i - 1] !== '--since');
  const res = makeAll({ since, only });
  for (const r of res) console.log(JSON.stringify(r));
  console.log(`[make-gifs] ${res.length} ไฟล์ → ${GIF_DIR}`);
}
