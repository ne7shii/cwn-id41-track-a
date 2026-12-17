/**
 * web/app/api/batches/validate.ts · ตรวจ G1 · G2 · G3 ก่อนบันทึก (B05 · DESIGN §6.1)
 * ฟังก์ชันบริสุทธิ์ (ไม่แตะฐานข้อมูล) · G6 อยู่ใน lib/dispatcher.ts (enqueueBatch) เพราะต้องอยู่ใน transaction
 *
 * - G1: 1 ≤ n ≤ 30
 * - G2: ทุกไฟล์ขึ้นต้นด้วย FF D8 FF (JPG) หรือ 89 50 4E 47 0D 0A 1A 0A (PNG) · นามสกุล .jpg .jpeg .png · ≤ 5,242,880 ไบต์
 * - G3: ชุดด่วน n ≤ URGENT_MAX (จาก lib/rules.ts) · ข้อความคงที่ไม่เปิดเผยค่าที่ใช้ในโค้ด
 * มีไฟล์ใดผิด → ปฏิเสธทั้งชุด
 */
import { URGENT_MAX } from '../../../lib/rules';

export const MIN_FILES = 1;
export const MAX_FILES = 30;
export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5,242,880
export const ALLOWED_EXT = ['.jpg', '.jpeg', '.png'] as const;

const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export type Upload = { filename: string; bytes: Uint8Array };

export type ValidationResult =
  | { ok: true }
  | { ok: false; rule: 'G1' | 'G2' | 'G3'; error: string; filename?: string };

function startsWith(b: Uint8Array, magic: number[]): boolean {
  if (b.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) if (b[i] !== magic[i]) return false;
  return true;
}

/** ชนิดภาพจาก magic bytes · ไม่ใช่ JPG/PNG → null */
export function sniffImage(bytes: Uint8Array): 'jpeg' | 'png' | null {
  if (startsWith(bytes, JPEG_MAGIC)) return 'jpeg';
  if (startsWith(bytes, PNG_MAGIC)) return 'png';
  return null;
}

/** นามสกุล .jpg .jpeg .png (ไม่สนตัวพิมพ์) */
export function hasAllowedExt(filename: string): boolean {
  const n = filename.toLowerCase();
  return ALLOWED_EXT.some((e) => n.endsWith(e) && n.length > e.length);
}

/** ชื่อไฟล์ที่เก็บ (data-item): ตัด path ที่เบราว์เซอร์บางตัวแนบมา */
export function cleanFilename(name: string): string {
  return (name.split(/[\\/]/).pop() ?? '').trim();
}

/** truthy ของช่อง urgent ในฟอร์ม */
export function parseUrgent(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v !== 'string') return false;
  return ['true', '1', 'on', 'yes'].includes(v.trim().toLowerCase());
}

/** G1 → G2 → G3 ตามลำดับใน DESIGN §6.1 */
export function validateBatch(files: Upload[], urgent: boolean): ValidationResult {
  const n = files.length;
  if (n < MIN_FILES) return { ok: false, rule: 'G1', error: 'กรุณาเลือกภาพอย่างน้อย 1 ภาพ (ชุดละ 1–30 ภาพ)' };
  if (n > MAX_FILES) return { ok: false, rule: 'G1', error: `ส่งได้ชุดละไม่เกิน 30 ภาพ (เลือกมา ${n} ภาพ)` };

  for (const f of files) {
    if (!hasAllowedExt(f.filename) || sniffImage(f.bytes) === null) {
      return {
        ok: false,
        rule: 'G2',
        filename: f.filename,
        error: `ไฟล์ "${f.filename}" ไม่ใช่ภาพ JPG หรือ PNG ทั้งชุดถูกปฏิเสธ`,
      };
    }
    if (f.bytes.byteLength > MAX_FILE_BYTES) {
      return {
        ok: false,
        rule: 'G2',
        filename: f.filename,
        error: `ไฟล์ "${f.filename}" ใหญ่เกิน 5 MB (5,242,880 ไบต์) ทั้งชุดถูกปฏิเสธ`,
      };
    }
  }

  if (urgent && n > URGENT_MAX) return { ok: false, rule: 'G3', error: 'ชุดด่วนส่งได้ไม่เกิน 5 ภาพ' };
  return { ok: true };
}
