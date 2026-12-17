/**
 * web/components/server/build-stamp.ts · ข้อความ build-stamp ทุกหน้า (B07 · DESIGN §7.4)
 *
 *   hw-41a-ycbr98 · mock · <git sha 7 ตัว> · 2026-12-19T03:15:30Z        (โหมด GPU ต่อท้าย · vast:<instance id>)
 *
 * แหล่งค่า (ตามลำดับ):
 *  - ป้าย: STUDENT_TAG (ค่าเริ่ม hw-41a-ycbr98)
 *  - โหมด: AI_MODE (ค่าเริ่ม mock)
 *  - sha : GIT_SHA · GIT_COMMIT · SOURCE_COMMIT · NEXT_PUBLIC_GIT_SHA → อ่าน .git จาก cwd ขึ้นไป → ไฟล์ BUILD_SHA / .git-sha ใน cwd → "0000000"
 *  - เวลา: เวลา UTC ปัจจุบันของเซิร์ฟเวอร์ (README §4 · แก้บน host หลัง B12) · buildTime() = BUILD_TIME (ISO) → เวลาแก้ไขของ .next/BUILD_ID → เวลาเริ่ม process (UTC ไม่มีมิลลิวินาที)
 *  - โหมด gpu: ต่อท้าย " · vast:<VAST_INSTANCE_ID>"
 * คำนวณครั้งเดียวต่อ process
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const PROCESS_START = new Date();

function isoNoMs(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function shortSha(s: string | undefined | null): string | null {
  const m = (s ?? '').trim().match(/^[0-9a-f]{7,40}$/i);
  return m ? m[0].slice(0, 7).toLowerCase() : null;
}

function readFile(p: string): string | null {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    return null;
  }
}

/** อ่าน HEAD ของ git จากโฟลเดอร์ dir หรือโฟลเดอร์แม่ (ไม่เรียกโปรแกรม git) */
function shaFromGit(start: string): string | null {
  let dir = start;
  for (let i = 0; i < 8; i++) {
    let gitDir = path.join(dir, '.git');
    if (existsSync(gitDir)) {
      try {
        if (statSync(gitDir).isFile()) {
          const m = (readFile(gitDir) ?? '').match(/^gitdir:\s*(.+)$/m); // worktree / submodule
          if (m) gitDir = path.resolve(dir, m[1].trim());
        }
        const head = (readFile(path.join(gitDir, 'HEAD')) ?? '').trim();
        const ref = head.match(/^ref:\s*(.+)$/)?.[1];
        if (!ref) return shortSha(head);
        const loose = readFile(path.join(gitDir, ref));
        if (loose) return shortSha(loose);
        const packed = readFile(path.join(gitDir, 'packed-refs')) ?? '';
        for (const line of packed.split('\n')) {
          const [sha, name] = line.trim().split(/\s+/);
          if (name === ref) return shortSha(sha);
        }
      } catch {
        return null;
      }
      return null;
    }
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return null;
}

function gitSha(): string {
  const env = process.env;
  for (const v of [env.GIT_SHA, env.GIT_COMMIT, env.SOURCE_COMMIT, env.NEXT_PUBLIC_GIT_SHA]) {
    const s = shortSha(v);
    if (s) return s;
  }
  const cwd = process.cwd();
  return (
    shaFromGit(cwd) ??
    shortSha(readFile(path.join(cwd, 'BUILD_SHA'))) ??
    shortSha(readFile(path.join(cwd, '.git-sha'))) ??
    '0000000'
  );
}

function buildTime(): string {
  const env = process.env.BUILD_TIME;
  if (env) {
    const d = new Date(env);
    if (!Number.isNaN(d.getTime())) return isoNoMs(d);
  }
  try {
    return isoNoMs(statSync(path.join(process.cwd(), '.next', 'BUILD_ID')).mtime);
  } catch {
    return isoNoMs(PROCESS_START);
  }
}

let cachedParts: { head: string; tail: string } | null = null;

/** ส่วนที่คงที่ต่อ process: ป้าย · โหมด · sha และส่วนท้าย vast:<id> (โหมด gpu) */
export function buildStampParts(): { head: string; tail: string } {
  if (cachedParts) return cachedParts;
  const tag = process.env.STUDENT_TAG || 'hw-41a-ycbr98';
  const mode = (process.env.AI_MODE || 'mock').trim() || 'mock';
  const head = [tag, mode, gitSha()].join(' · ');
  const tail = mode === 'gpu' ? ` · vast:${(process.env.VAST_INSTANCE_ID || '').trim()}` : '';
  cachedParts = { head, tail };
  return cachedParts;
}

/** README §4: build-stamp แสดงเวลา UTC ปัจจุบันของเซิร์ฟเวอร์ (ไม่ใช่เวลา build) · buildTime() ยังใช้ได้สำหรับข้อมูลประกอบ */
export function buildStampText(now: Date = new Date()): string {
  const { head, tail } = buildStampParts();
  return `${head} · ${isoNoMs(now)}${tail}`;
}

export { buildTime };
