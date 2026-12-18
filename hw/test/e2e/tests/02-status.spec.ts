import { test, type Rec } from './support/fixture';
import { apiLogin, apiResults, reset } from './support/api';
import { img, TD_STATUS, tdByFile, type Expect } from './support/data';
import { login, rowOf, submit, waitFinal } from './support/ui';

/** P-STATUS(file) + ผลที่คาดร่วมของ §4.A (HTTP 201 · 1 แถว · U1 · ไม่ด่วน · status = original · attempts 1 · seq 1 · rbc/wbc/plt) */
async function pStatus(rec: Rec, e: Expect, extra?: (row: Record<string, string>) => Promise<void>) {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const r = await submit(page, [img(e.file)]);
  ck.eq('POST /api/batches', r.status, 201);
  const list = await waitFinal(page, 1);
  await page.waitForTimeout(700);
  const row = rowOf(list, e.file) ?? {};
  ck.eq('จำนวน result-row', list.length, 1);
  ck.eq('data-item', row.item, e.file);
  ck.eq('data-unit', row.unit, 'U1');
  ck.eq('data-urgent', row.urgent, 'false');
  ck.eq('data-status', row.status, e.status);
  ck.eq('data-original-status', row.originalStatus, e.status);
  ck.eq('data-attempts', row.attempts, '1');
  ck.eq('data-seq', row.seq, '1');
  ck.eq('rbc/wbc/plt (data-*)', `${row.rbc}/${row.wbc}/${row.plt}`, `${e.rbc}/${e.wbc}/${e.plt}`);
  ck.eq('rbc/wbc/plt (ข้อความในเซลล์)', `${row.rbcText}/${row.wbcText}/${row.pltText}`, `${e.rbc}/${e.wbc}/${e.plt}`);
  if (extra) await extra(row);
  await ck.show(page);
  ck.done();
}

const A: [string, string, string][] = [
  ['TC-R1-1', 'r11_w1_p1.jpg', 'R1 wbc = 1 (ต่ำกว่าเส้น 2) → OK'],
  ['TC-R1-2', 'r11_w2_p1.jpg', 'R1 wbc = 2 (เท่ากับเส้น 2) → WARN'],
  ['TC-R1-3', 'r11_w3_p1.jpg', 'R1 wbc = 3 (เท่ากับเส้น 3) → ALERT'],
  ['TC-R1-4', 'r11_w4_p1.jpg', 'R1 wbc = 4 (สูงกว่าเส้น 3) → ALERT'],
  ['TC-R2-1', 'r11_w1_p3.jpg', 'R2 plt = 3 (ต่ำกว่าเส้น 4) → OK'],
  ['TC-R2-2', 'r11_w1_p4.jpg', 'R2 plt = 4 (เท่ากับ) → WARN'],
  ['TC-R2-3', 'r11_w1_p5.jpg', 'R2 plt = 5 (สูงกว่า) → WARN'],
  ['TC-R3-1', 'r4_w1_p1.jpg', 'R3 rbc = 4 (ต่ำกว่าเส้น 5) → ALERT'],
  ['TC-R3-2', 'r5_w1_p1.jpg', 'R3 rbc = 5 (เท่ากับเส้น 5) → WARN'],
  ['TC-R3-3', 'r6_w1_p1.jpg', 'R3 rbc = 6 (สูงกว่าเส้น 5) → WARN'],
  ['TC-R3-4', 'r7_w1_p1.jpg', 'R3 rbc = 7 (ต่ำกว่าเส้น 8) → WARN'],
  ['TC-R3-5', 'r8_w1_p1.jpg', 'R3 rbc = 8 (เท่ากับเส้น 8) → OK'],
  ['TC-R3-6', 'r9_w1_p1.jpg', 'R3 rbc = 9 (สูงกว่าเส้น 8) → OK'],
  ['TC-R4-1', 'r0_w0_p0.jpg', 'R4 T = 0 → INVALID'],
  ['TC-R4-2', 'r0_w1_p0.jpg', 'R4 T = 1 (ไม่ INVALID · R3) → ALERT'],
  ['TC-R4-3', 'r37_w1_p1.jpg', 'R4 T = 39 (ต่ำกว่าเส้น 40) → OK'],
  ['TC-R4-4', 'r38_w1_p1.jpg', 'R4 T = 40 (เท่ากับเส้น) → OK'],
  ['TC-R4-5', 'r39_w1_p1.jpg', 'R4 T = 41 (สูงกว่าเส้น) → INVALID'],
  ['TC-PRI-1', 'r39_w3_p0.jpg', 'G7 INVALID ชนะ ALERT (R4 + R1) → INVALID'],
  ['TC-MOCK-1', 'slide.jpg', 'ชื่อไฟล์ไม่ตรงรูปแบบ → r12_w1_p1 → OK'],
];
for (const [id, file, title] of A) {
  test(`${id} ${title} · ${file}`, async ({ rec }) => pStatus(rec, tdByFile(file)));
}

// §4.B กติกาเสริม R / G7 / mock
const B: [string, string, string][] = [
  ['TC-R4-6', 'r0_w1_p1.jpg', 'R4 เส้นล่าง T = 2 → ALERT (R3) ไม่ใช่ INVALID'],
  ['TC-G7-1', 'r6_w3_p1.jpg', 'G7 ALERT (R1) ชนะ WARN (R3)'],
  ['TC-G7-2', 'r6_w1_p4.jpg', 'G7 WARN หลายข้อ (R2 + R3) ไม่ยกระดับ'],
  ['TC-G7-3', 'r11_w3_p4.jpg', 'G7 ALERT (R1) ชนะ WARN (R2)'],
  ['TC-G7-4', 'r4_w30_p6.jpg', 'G7 T = 40 พอดี + R3 ALERT (ยังไม่ INVALID)'],
  ['TC-MOCK-2', 'r11_w2_p1_a.jpg', 'ชื่อมีข้อความต่อท้าย → WARN 11/2/1'],
  ['TC-MOCK-3', 'r11_w1_p4.png', 'รับภาพ PNG → 201 · WARN 11/1/4'],
];
for (const [id, file, title] of B) {
  test(`${id} ${title} · ${file}`, async ({ rec }) => pStatus(rec, tdByFile(file)));
}

test('TC-ANS-1 เว็บคำนวณ answer จาก raw.boxes (กรอบหลอก conf 0.12 ไม่นับ) · r11_w1_p1.jpg', async ({ rec }) => {
  await pStatus(rec, tdByFile('r11_w1_p1.jpg'), async () => {
    const staff = await apiLogin('staff1');
    const it = (await apiResults(staff)).find((i) => i.filename === 'r11_w1_p1.jpg');
    await staff.dispose();
    rec.ck.eq('GET /api/results rbc/wbc/plt', `${it?.rbc}/${it?.wbc}/${it?.plt}`, '11/1/1');
    rec.ck.ok('ไม่ใช่ 12/2/2 (ถ้านับกรอบหลอก 0.12)', `${it?.rbc}/${it?.wbc}/${it?.plt}` !== '12/2/2', '≠ 12/2/2', `${it?.rbc}/${it?.wbc}/${it?.plt}`);
    rec.ck.note('ข้อจำกัด L-10 (PR-8)', 'ควบคุมคำตอบ mock ไม่ได้ (answer ของ mock = ผลนับ ≥ 0.25) → แยก "นับเอง" กับ "คัดลอก answer" ไม่ได้ · ไม่ได้ทดสอบ conf 0.2499/0.2500/0.2501');
  });
});

test('TC-SWEEP-1 กวาดค่าขอบ 27 ไฟล์ของ TEST-DATA §2 ในชุดเดียว', async ({ rec }) => {
  const { ck } = rec;
  await reset();
  const page = await rec.start();
  await login(page, 'staff1');
  const r = await submit(page, TD_STATUS.map((t) => img(t.file)));
  ck.eq('POST /api/batches (27 ไฟล์)', r.status, 201);
  const list = await waitFinal(page, 27);
  await page.waitForTimeout(800);
  ck.eq('จำนวน result-row', list.length, 27);
  ck.eq('แถว ERROR', list.filter((x) => x.status === 'ERROR').length, 0);
  for (const t of TD_STATUS) {
    const row = rowOf(list, t.file) ?? {};
    ck.eq(`${t.td} ${t.file}`, `${row.status}/${row.originalStatus} ${row.rbc}/${row.wbc}/${row.plt}`, `${t.status}/${t.status} ${t.rbc}/${t.wbc}/${t.plt}`);
  }
  await ck.show(page, { hold: 3000 });
  ck.done();
});
