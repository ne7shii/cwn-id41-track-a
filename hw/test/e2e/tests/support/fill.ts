import type { APIRequestContext } from '@playwright/test';
import { apiLogin, apiSubmit, reset, setPaused, telemetry, waitFinalApi } from './api';
import { imgs, seqNames } from './data';

/** P-FILL(P): reset → staff1 (API) → หยุด Dispatcher → ส่งปกติทีละ 30 จนรวม P (หน่วย U1) → ยืนยัน pending = P (ไม่ resume) */
export async function pFill(P: number, startIdx = 1): Promise<{ staff: APIRequestContext; admin: APIRequestContext; pending: number }> {
  await reset();
  const staff = await apiLogin('staff1');
  const admin = await apiLogin('admin1');
  await setPaused(true);
  await addNormal(staff, P, startIdx);
  const pending = (await telemetry(admin)).pending;
  return { staff, admin, pending };
}
export async function addNormal(staff: APIRequestContext, n: number, startIdx: number) {
  const names = seqNames('r11_w1_p1', n, 'jpg', startIdx, 3);
  for (let i = 0; i < names.length; i += 30) {
    const r = await apiSubmit(staff, imgs(names.slice(i, i + 30)));
    if (r.status !== 201) throw new Error(`P-FILL ชุดที่ ${i / 30 + 1} → ${r.status} ${r.text}`);
  }
}


/**
 * ส่งข้อมูลรายงานของหน่วยเดียว: กลุ่ม [prefix, จำนวน] → ชื่อ prefix_NN (≥ 100 รายการใช้ 3 หลัก) · ส่งปกติเป็นชุด ≤ 30
 * Dispatcher ทำงาน → รอ telemetry-pending < 170 ก่อนชุดถัดไป (X-8) · แล้วรอสถานะสุดท้ายครบ
 */
export async function sendGroups(user: string, groups: [string, number][], opts: { chunks?: number[]; waitFinal?: boolean } = {}) {
  const staff = await apiLogin(user);
  const admin = await apiLogin('admin1');
  const files = groups.flatMap(([p, n]) => imgs(seqNames(p, n)));
  const sizes = opts.chunks ?? [];
  let i = 0;
  let k = 0;
  while (i < files.length) {
    const size = sizes[k++] ?? 30;
    const t0 = Date.now();
    while ((await telemetry(admin)).pending >= 170 && Date.now() - t0 < 90_000) await new Promise((r) => setTimeout(r, 300));
    const r = await apiSubmit(staff, files.slice(i, i + size));
    if (r.status !== 201) throw new Error(`sendGroups ${user} ชุดที่ ${k} → ${r.status} ${r.text}`);
    i += size;
  }
  if (opts.waitFinal !== false) await waitFinalApi(staff, files.length, 180_000);
  await admin.dispose();
  return { staff, count: files.length };
}
