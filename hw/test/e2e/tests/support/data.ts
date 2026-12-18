import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { FIXTURE_DIR } from './env';

/** ไฟล์สำหรับ setInputFiles / multipart (ชื่อไฟล์คือสิ่งที่ mock ใช้คิดผล · TEST-DATA §1) */
export type FileSpec = { name: string; mimeType: string; buffer: Buffer };

export const SIZE_5MB = 5_242_880;

/** สร้าง fixture จริงด้วย ffmpeg (JPG 64×48 สีเดียว · PNG · GIF จริง · fake.jpg · ไฟล์ขอบ G2) · TEST-PLAN §2.3 */
export function makeFixtures(): Record<string, number> {
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  const ff = (color: string, out: string) => {
    const p = path.join(FIXTURE_DIR, out);
    if (!fs.existsSync(p)) {
      execSync(`ffmpeg -loglevel error -y -f lavfi -i color=c=${color}:s=64x48 -frames:v 1 "${p}"`);
    }
  };
  ff('0xcc3344', 'base.jpg');
  ff('0x3344cc', 'base.png');
  ff('0x33cc44', 'base.gif');
  fs.writeFileSync(path.join(FIXTURE_DIR, 'fake.jpg'), 'this is a text file, not a JPEG image\n');
  const base = fs.readFileSync(path.join(FIXTURE_DIR, 'base.jpg'));
  const pad = (size: number, out: string) => {
    const buf = Buffer.alloc(size, 0);
    base.copy(buf, 0); // JPG ปกติ (จบด้วย FF D9) แล้วต่อ 0x00 จนได้ขนาดพอดี
    fs.writeFileSync(path.join(FIXTURE_DIR, out), buf);
  };
  pad(SIZE_5MB - 1, 'r11_w1_p1_4mb.jpg');
  pad(SIZE_5MB, 'r11_w1_p1_5mb.jpg');
  pad(SIZE_5MB + 1, 'r11_w1_p1_5mb1.jpg');
  const sizes: Record<string, number> = {};
  for (const f of fs.readdirSync(FIXTURE_DIR)) sizes[f] = fs.statSync(path.join(FIXTURE_DIR, f)).size;
  return sizes;
}

const cache: Record<string, Buffer> = {};
function read(file: string): Buffer {
  if (!cache[file]) cache[file] = fs.readFileSync(path.join(FIXTURE_DIR, file));
  return cache[file];
}

/** ไฟล์ภาพตามชื่อ: .png → PNG จริง · .gif → GIF จริง · อื่น ๆ → JPG จริง */
export function img(name: string): FileSpec {
  if (/\.png$/i.test(name)) return { name, mimeType: 'image/png', buffer: read('base.png') };
  if (/\.gif$/i.test(name)) return { name, mimeType: 'image/gif', buffer: read('base.gif') };
  return { name, mimeType: 'image/jpeg', buffer: read('base.jpg') };
}

/** ไฟล์ fixture ที่มีอยู่บนดิสก์ (ไฟล์ขอบ G2 · fake.jpg) ตรวจขนาดก่อนใช้ */
export function fixtureFile(file: string, expectSize?: number, asName = file): FileSpec {
  const p = path.join(FIXTURE_DIR, file);
  const size = fs.statSync(p).size;
  if (expectSize !== undefined && size !== expectSize) throw new Error(`fixture ${file} size ${size} != ${expectSize}`);
  return { name: asName, mimeType: /\.png$/.test(asName) ? 'image/png' : 'image/jpeg', buffer: fs.readFileSync(p) };
}

/** ชื่อไฟล์ซ้ำเติม _NN (≥ 2 หลัก · ≥ 100 รายการใช้ 3 หลัก) · TEST-PLAN §2.2 ข้อ 6 */
export function seqNames(prefix: string, count: number, ext = 'jpg', start = 1, width?: number): string[] {
  const w = width ?? (start + count - 1 >= 100 ? 3 : 2);
  return Array.from({ length: count }, (_, i) => `${prefix}_${String(start + i).padStart(w, '0')}.${ext}`);
}

export const imgs = (names: string[]) => names.map(img);

/** สถานะที่คาดตาม TEST-DATA §2 (rbc · wbc · plt · สถานะ) */
export type Expect = { file: string; rbc: number; wbc: number; plt: number; status: string; td: string };
export const TD_STATUS: Expect[] = [
  { td: 'TD-R1-1', file: 'r11_w1_p1.jpg', rbc: 11, wbc: 1, plt: 1, status: 'OK' },
  { td: 'TD-R1-2', file: 'r11_w2_p1.jpg', rbc: 11, wbc: 2, plt: 1, status: 'WARN' },
  { td: 'TD-R1-3', file: 'r11_w3_p1.jpg', rbc: 11, wbc: 3, plt: 1, status: 'ALERT' },
  { td: 'TD-R1-4', file: 'r11_w4_p1.jpg', rbc: 11, wbc: 4, plt: 1, status: 'ALERT' },
  { td: 'TD-R2-1', file: 'r11_w1_p3.jpg', rbc: 11, wbc: 1, plt: 3, status: 'OK' },
  { td: 'TD-R2-2', file: 'r11_w1_p4.jpg', rbc: 11, wbc: 1, plt: 4, status: 'WARN' },
  { td: 'TD-R2-3', file: 'r11_w1_p5.jpg', rbc: 11, wbc: 1, plt: 5, status: 'WARN' },
  { td: 'TD-R3-1', file: 'r4_w1_p1.jpg', rbc: 4, wbc: 1, plt: 1, status: 'ALERT' },
  { td: 'TD-R3-2', file: 'r5_w1_p1.jpg', rbc: 5, wbc: 1, plt: 1, status: 'WARN' },
  { td: 'TD-R3-3', file: 'r6_w1_p1.jpg', rbc: 6, wbc: 1, plt: 1, status: 'WARN' },
  { td: 'TD-R3-4', file: 'r7_w1_p1.jpg', rbc: 7, wbc: 1, plt: 1, status: 'WARN' },
  { td: 'TD-R3-5', file: 'r8_w1_p1.jpg', rbc: 8, wbc: 1, plt: 1, status: 'OK' },
  { td: 'TD-R3-6', file: 'r9_w1_p1.jpg', rbc: 9, wbc: 1, plt: 1, status: 'OK' },
  { td: 'TD-R4-1', file: 'r0_w0_p0.jpg', rbc: 0, wbc: 0, plt: 0, status: 'INVALID' },
  { td: 'TD-R4-2', file: 'r0_w1_p0.jpg', rbc: 0, wbc: 1, plt: 0, status: 'ALERT' },
  { td: 'TD-R4-3', file: 'r0_w1_p1.jpg', rbc: 0, wbc: 1, plt: 1, status: 'ALERT' },
  { td: 'TD-R4-4', file: 'r37_w1_p1.jpg', rbc: 37, wbc: 1, plt: 1, status: 'OK' },
  { td: 'TD-R4-5', file: 'r38_w1_p1.jpg', rbc: 38, wbc: 1, plt: 1, status: 'OK' },
  { td: 'TD-R4-6', file: 'r39_w1_p1.jpg', rbc: 39, wbc: 1, plt: 1, status: 'INVALID' },
  { td: 'TD-PRI-1', file: 'r39_w3_p0.jpg', rbc: 39, wbc: 3, plt: 0, status: 'INVALID' },
  { td: 'TD-PRI-2', file: 'r6_w3_p1.jpg', rbc: 6, wbc: 3, plt: 1, status: 'ALERT' },
  { td: 'TD-PRI-3', file: 'r6_w1_p4.jpg', rbc: 6, wbc: 1, plt: 4, status: 'WARN' },
  { td: 'TD-PRI-4', file: 'r11_w3_p4.jpg', rbc: 11, wbc: 3, plt: 4, status: 'ALERT' },
  { td: 'TD-PRI-5', file: 'r4_w30_p6.jpg', rbc: 4, wbc: 30, plt: 6, status: 'ALERT' },
  { td: 'TD-MOCK-1', file: 'slide.jpg', rbc: 12, wbc: 1, plt: 1, status: 'OK' },
  { td: 'TD-MOCK-2', file: 'r11_w2_p1_a.jpg', rbc: 11, wbc: 2, plt: 1, status: 'WARN' },
  { td: 'TD-MOCK-3', file: 'r11_w1_p4.png', rbc: 11, wbc: 1, plt: 4, status: 'WARN' },
];
export const tdByFile = (file: string) => {
  const e = TD_STATUS.find((t) => t.file === file);
  if (!e) throw new Error(`no TD for ${file}`);
  return e;
};
