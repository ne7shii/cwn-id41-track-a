import fs from 'node:fs';
import path from 'node:path';
import { RUN_DIR } from './env';

/** แปลงวิดีโอของรอบนี้เป็น GIF (scripts/make-gifs.mjs) · ปิดได้ด้วย NO_GIF=1 */
export default async function globalTeardown() {
  if (process.env.NO_GIF === '1') return;
  const mod = await import(path.resolve(__dirname, '../../scripts/make-gifs.mjs'));
  const res = mod.makeAll({ since: process.env.E2E_RUN_START });
  const file = path.join(RUN_DIR, process.env.GIF_LOG ?? 'gif-make.json');
  let prev: any[] = [];
  try { prev = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { prev = []; }
  const map = new Map(prev.map((r: any) => [r.tc, r]));
  for (const r of res) map.set(r.tc, r);
  fs.writeFileSync(file, JSON.stringify([...map.values()].sort((a: any, b: any) => a.tc.localeCompare(b.tc)), null, 1));
  // eslint-disable-next-line no-console
  console.log(`[gif] แปลง ${res.length} ไฟล์ · ผิดพลาด ${res.filter((r: any) => r.error).length}`);
}
