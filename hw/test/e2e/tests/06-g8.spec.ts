import { test, type Rec } from './support/fixture';
import { apiLogin, apiOverride, apiResults, apiSubmit, reset, waitFinalApi, type Item } from './support/api';
import { imgs } from './support/data';
import { closeDialog, login, override, rowOf, rows } from './support/ui';

const SETUP = ['r11_w1_p1_01.jpg', 'r11_w1_p1_02.jpg', 'r11_w1_p1_03.jpg', 'r0_w0_p0_01.jpg'];

/** ข้อมูลตั้งต้นกลุ่ม G8: staff1 ส่ง OK 3 + INVALID 1 → รอสถานะสุดท้าย → P-ID (เก็บ id ก่อนสลับบัญชี) */
async function g8Setup(): Promise<Record<string, number>> {
  await reset();
  const staff = await apiLogin('staff1');
  const r = await apiSubmit(staff, imgs(SETUP));
  if (r.status !== 201) throw new Error(`G8 setup → ${r.status}`);
  const items = await waitFinalApi(staff, 4);
  await staff.dispose();
  return Object.fromEntries(items.map((i) => [i.filename, i.id]));
}

async function reviewerRow(id: number): Promise<Item | undefined> {
  const rv = await apiLogin('reviewer1');
  const it = (await apiResults(rv)).find((i) => i.id === id);
  await rv.dispose();
  return it;
}

/** ปฏิเสธ: HTTP 400 (คำขอจาก UI หรือเรียก API ตรงด้วยคุกกี้ reviewer1 เมื่อหน้าเว็บไม่ส่ง) · override-error · แถวไม่เปลี่ยน */
async function expectReject(rec: Rec, ids: Record<string, number>, item: string, status: string, reason: string, before: string) {
  const { ck } = rec;
  const page = rec.page!;
  const o = await override(page, item, status, reason);
  let http = o.http;
  if (http === null) {
    const rv = await apiLogin('reviewer1');
    http = (await apiOverride(rv, ids[item], status, reason)).status;
    await rv.dispose();
    ck.note('หน้าเว็บไม่ส่งคำขอ → ตรวจ API ตรง (reviewer1)', http);
  }
  ck.eq(`"${reason}" (${[...reason.trim()].length} code point · UTF-16 ${reason.trim().length}) → HTTP`, http, 400);
  ck.ok('override-error มองเห็น', !!o.error, 'มองเห็น', o.error ?? 'ไม่มี');
  await page.waitForTimeout(600);
  await closeDialog(page);
  await page.waitForTimeout(1200);
  const row = rowOf(await rows(page), item) ?? {};
  ck.eq(`แถว ${item} status/original (UI)`, `${row.status}/${row.originalStatus}`, `${before}/${before}`);
  const it = await reviewerRow(ids[item]);
  ck.eq(`แถว ${item} status/modelStatus (API reviewer1)`, `${it?.status}/${it?.modelStatus}`, `${before}/${before}`);
}

async function expectAccept(rec: Rec, ids: Record<string, number>, item: string, status: string, reason: string, original: string) {
  const { ck } = rec;
  const page = rec.page!;
  const o = await override(page, item, status, reason);
  ck.eq(`"${reason}" (${[...reason.trim()].length} code point) → HTTP`, o.http, 200);
  ck.eq('กล่องโต้ตอบปิด', o.dialogOpen, false);
  await page.waitForTimeout(1200);
  const row = rowOf(await rows(page), item) ?? {};
  ck.eq(`แถว ${item} data-status`, row.status, status);
  ck.eq(`แถว ${item} data-original-status`, row.originalStatus, original);
  return row;
}

async function startReviewer(rec: Rec) {
  const page = await rec.start();
  await login(page, 'reviewer1');
  await page.goto('/results');
  await page.locator('[data-testid=result-row]').first().waitFor();
  await page.waitForTimeout(600);
  return page;
}

test('TC-G8-1 G8 เหตุผล 9 ตัว "blurry-09" → ปฏิเสธ', async ({ rec }) => {
  const ids = await g8Setup();
  const page = await startReviewer(rec);
  await expectReject(rec, ids, 'r11_w1_p1_01.jpg', 'WARN', 'blurry-09', 'OK');
  await rec.ck.show(page);
  rec.ck.done();
});

test('TC-G8-2 G8 เหตุผล 10 ตัว "blurry-010" → รับ · เก็บสถานะเดิม ผู้แก้ เวลา เหตุผล', async ({ rec }) => {
  const { ck } = rec;
  const ids = await g8Setup();
  const page = await startReviewer(rec);
  const t0 = Date.now();
  await expectAccept(rec, ids, 'r11_w1_p1_01.jpg', 'WARN', 'blurry-010', 'OK');
  const it = await reviewerRow(ids['r11_w1_p1_01.jpg']);
  const ov = JSON.stringify(it?.override ?? null);
  ck.eq('API modelStatus (สถานะเดิม)', it?.modelStatus, 'OK');
  ck.ok('API override มีผู้แก้ reviewer1', ov.includes('reviewer1'), 'reviewer1', ov);
  ck.ok('API override มีเหตุผล', ov.includes('blurry-010'), 'blurry-010', ov);
  const times = [...ov.matchAll(/"(\d{4}-\d\d-\d\dT[\d:.]+Z)"/g)].map((m) => Date.parse(m[1]));
  ck.ok('API override มีเวลาแก้ (ISO · ใกล้เวลาทดสอบ ≤ 120 s)', times.some((t) => Math.abs(t - t0) < 120_000), 'มีเวลา', ov);
  ck.ok('API override มีสถานะเดิม OK หรือ modelStatus = OK', /"OK"/.test(ov) || it?.modelStatus === 'OK', 'OK', ov);
  await ck.show(page);
  ck.done();
});

test('TC-G8-3 G8 เหตุผล 11 ตัว "blurry-0011" → รับ ALERT', async ({ rec }) => {
  const ids = await g8Setup();
  const page = await startReviewer(rec);
  await expectAccept(rec, ids, 'r11_w1_p1_02.jpg', 'ALERT', 'blurry-0011', 'OK');
  await rec.ck.show(page);
  rec.ck.done();
});

test('TC-G8-4 G8 เหตุผลไทย 10 code point "ภาพเบลอมาก" → รับ (INVALID → ALERT)', async ({ rec }) => {
  const ids = await g8Setup();
  const page = await startReviewer(rec);
  await expectAccept(rec, ids, 'r0_w0_p0_01.jpg', 'ALERT', 'ภาพเบลอมาก', 'INVALID');
  await rec.ck.show(page);
  rec.ck.done();
});

test('TC-G8-5 G8 เหตุผล 9 ตัว + ช่องว่างหัวท้าย → ปฏิเสธ (นับหลัง trim)', async ({ rec }) => {
  const ids = await g8Setup();
  const page = await startReviewer(rec);
  await expectReject(rec, ids, 'r11_w1_p1_03.jpg', 'WARN', '  abcdefghi  ', 'OK');
  await rec.ck.show(page);
  rec.ck.done();
});

test('TC-G8-6 G8 แก้ผลได้เฉพาะผู้ตรวจทาน (staff1 · admin1 → 403)', async ({ rec }) => {
  const { ck } = rec;
  const ids = await g8Setup();
  const id = ids['r11_w1_p1_01.jpg']; // P-ID จาก staff1 ก่อนสลับ context
  const page = await rec.start();
  await login(page, 'staff1');
  await page.goto('/results');
  await page.locator('[data-testid=result-row]').first().waitFor();
  await page.waitForTimeout(800);
  ck.eq('staff1: จำนวน override-open', await page.locator('[data-testid=override-open]').count(), 0);
  for (const u of ['staff1', 'admin1']) {
    const c = await apiLogin(u);
    const r = await apiOverride(c, id, 'WARN', 'blurry-0010');
    await c.dispose();
    ck.eq(`${u}: POST /api/items/${id}/override {"status":"WARN","reason":"blurry-0010"}`, r.status, 403);
  }
  await login(page, 'reviewer1');
  await page.goto('/results');
  await page.locator('[data-testid=result-row]').first().waitFor();
  await page.waitForTimeout(1000);
  const row = rowOf(await rows(page), 'r11_w1_p1_01.jpg') ?? {};
  ck.eq('reviewer1 ตรวจแถวเดิม status/original', `${row.status}/${row.originalStatus}`, 'OK/OK');
  await ck.show(page);
  ck.done();
});

test('TC-G8-7 G8 นับ code point ภาษาไทย: 9 ตัว "ภาพเบลอมา" ปฏิเสธ → 10 ตัวรับ', async ({ rec }) => {
  const ids = await g8Setup();
  const page = await startReviewer(rec);
  await expectReject(rec, ids, 'r11_w1_p1_01.jpg', 'WARN', 'ภาพเบลอมา', 'OK');
  await expectAccept(rec, ids, 'r11_w1_p1_01.jpg', 'WARN', 'ภาพเบลอมาก', 'OK');
  await rec.ck.show(page);
  rec.ck.done();
});

test('TC-G8-8 G8 นับ code point ไม่ใช่ UTF-16: "abcdefgh😀" ปฏิเสธ → "abcdefgh😀i" รับ', async ({ rec }) => {
  const ids = await g8Setup();
  const page = await startReviewer(rec);
  await expectReject(rec, ids, 'r11_w1_p1_02.jpg', 'ALERT', 'abcdefgh😀', 'OK');
  await expectAccept(rec, ids, 'r11_w1_p1_02.jpg', 'ALERT', 'abcdefgh😀i', 'OK');
  await rec.ck.show(page);
  rec.ck.done();
});
